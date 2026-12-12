import {
  addBusinessDays,
  addDays,
  daysBetween,
  formatDate,
  monthKey,
  nextBusinessDay,
  parseDate,
} from "./dates.js";
import type { TaxData } from "./tax-data.js";

/**
 * Motor de simulação de caixa com split payment.
 *
 * Modelo (premissas documentadas em data/tax-rates.json e no README):
 * - Imposto por venda = valor bruto × (CBS + IBS) × (1 − redução). Dinheiro
 *   sempre em centavos inteiros; arredondamento por venda (Math.round).
 * - SEM split: a empresa recebe o bruto na liquidação do meio de pagamento
 *   e paga o imposto do mês no dia de vencimento da guia (taxDueDay do mês
 *   seguinte, rolado para o próximo dia útil).
 * - COM split: o PSP retém o imposto na liquidação (só para meios cobertos
 *   pela fase e vendas a partir do início da fase); a empresa recebe o
 *   líquido. O imposto devido do mês é o retido × (1 − crédito): o excedente
 *   (créditos sobre compras) volta em até `refundBusinessDays` dias úteis
 *   após o fim do mês (apuração).
 * - O "gap de capital de giro" é a maior diferença diária entre o saldo
 *   acumulado sem split e com split: é o caixa extra que a empresa precisa
 *   ter para atravessar o período com split.
 */

export type PaymentMethod =
  | "pix-chave"
  | "pix-qr-estatico"
  | "ted"
  | "tef"
  | "boleto"
  | "pix-dinamico"
  | "pix-automatico";

export interface SaleInput {
  date: string;
  amountCents: number;
  method: PaymentMethod;
  reductionPercent?: 0 | 30 | 60;
}

export interface SimulationParams {
  phase: string;
  taxDueDay: number;
  /** Fração do imposto compensada por créditos sobre compras (0–0,9). */
  creditRate: number;
  initialCashCents: number;
}

export interface DailyPoint {
  date: string;
  receivedNoSplitCents: number;
  taxPaidNoSplitCents: number;
  receivedSplitCents: number;
  refundCents: number;
  balanceNoSplitCents: number;
  balanceSplitCents: number;
  gapCents: number;
}

export interface MonthlyImpact {
  month: string;
  grossCents: number;
  withheldCents: number;
  taxDueCents: number;
  refundedCents: number;
  receivedNoSplitCents: number;
  receivedSplitCents: number;
  gapEndOfMonthCents: number;
}

export interface SimulationResult {
  taxDataVersion: string;
  phase: string;
  phaseLabel: string;
  params: SimulationParams;
  salesCount: number;
  uncoveredSalesCount: number;
  uncoveredSalesCents: number;
  grossCents: number;
  totalWithheldCents: number;
  totalTaxDueCents: number;
  totalRefundedCents: number;
  peakGapCents: number;
  peakGapDate: string;
  finalGapCents: number;
  finalBalanceNoSplitCents: number;
  finalBalanceSplitCents: number;
  /** Dias em que o saldo com split fica abaixo do saldo inicial (caixa no vermelho relativo). */
  daysBelowInitialCash: number;
  daily: DailyPoint[];
  monthly: MonthlyImpact[];
  assumptions: string[];
}

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** PRNG determinístico (mulberry32) — mesmo seed, mesma razão sintética. */
export function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SyntheticParams {
  startDate: string;
  days: number;
  dailySalesAvg: number;
  avgSaleCents: number;
  paymentMix: Partial<Record<PaymentMethod, number>>;
  seed: string;
}

const ALL_METHODS: PaymentMethod[] = [
  "pix-chave",
  "pix-qr-estatico",
  "ted",
  "tef",
  "boleto",
  "pix-dinamico",
  "pix-automatico",
];

export function generateSyntheticSales(params: SyntheticParams): SaleInput[] {
  // Defesa em profundidade (gap 1.2): mesmo fora do schema, o pior caso
  // (1,5× a média por dia) não pode passar do teto de 5.000 vendas.
  if (params.days * Math.max(1, Math.round(params.dailySalesAvg * 1.5)) > 5000) {
    throw new Error("synthetic excede o teto de 5000 vendas por simulação");
  }
  const rand = mulberry32(hashSeed(params.seed));
  const start = parseDate(params.startDate);
  if (!start) throw new Error("startDate inválida");
  const entries = Object.entries(params.paymentMix) as [PaymentMethod, number][];
  const totalWeight = entries.reduce((s, [, w]) => s + w, 0);
  const cumulative: [PaymentMethod, number][] = [];
  let acc = 0;
  for (const [method, w] of entries) {
    acc += w / totalWeight;
    cumulative.push([method, acc]);
  }
  const pickMethod = (): PaymentMethod => {
    const r = rand();
    for (const [m, threshold] of cumulative) if (r <= threshold) return m;
    return cumulative[cumulative.length - 1]?.[0] ?? "pix-chave";
  };
  const sales: SaleInput[] = [];
  for (let d = 0; d < params.days; d += 1) {
    const date = formatDate(addDays(start, d));
    const count = Math.max(
      1,
      Math.round(params.dailySalesAvg + (rand() * 2 - 1) * params.dailySalesAvg * 0.5),
    );
    for (let i = 0; i < count; i += 1) {
      const amount = Math.max(
        100,
        Math.round(params.avgSaleCents * (0.5 + rand())),
      );
      sales.push({ date, amountCents: amount, method: pickMethod(), reductionPercent: 0 });
    }
  }
  return sales;
}

export function simulate(
  sales: SaleInput[],
  params: SimulationParams,
  tax: TaxData,
): SimulationResult {
  const phase = tax.phases[params.phase];
  if (!phase) throw new Error(`Fase desconhecida: ${params.phase}`);
  const holidays = new Set(tax.holidays2027);
  const phaseStart = parseDate(phase.startDate);
  if (!phaseStart) throw new Error("startDate da fase inválido");
  const coveredMethods = new Set(phase.methods);
  const baseRate = tax.rates.cbs2027 + tax.rates.ibs2027;

  interface EnrichedSale {
    saleDate: Date;
    settlementDate: Date;
    amountCents: number;
    splitCents: number;
    splitApplies: boolean;
  }

  const enriched: EnrichedSale[] = [];
  let grossCents = 0;
  let uncoveredSalesCount = 0;
  let uncoveredSalesCents = 0;

  for (const sale of sales) {
    const saleDate = parseDate(sale.date);
    if (!saleDate) throw new Error(`Data de venda inválida: ${sale.date}`);
    const methodInfo = tax.methods[sale.method];
    if (!methodInfo) throw new Error(`Meio de pagamento desconhecido: ${sale.method}`);
    const reduction = tax.reductions[String(sale.reductionPercent ?? 0)] ?? 0;
    const splitCents = Math.round(sale.amountCents * baseRate * (1 - reduction));
    const splitApplies = coveredMethods.has(sale.method) && saleDate >= phaseStart;
    const settlementDate = addBusinessDays(saleDate, methodInfo.settlementBusinessDays, holidays);
    enriched.push({ saleDate, settlementDate, amountCents: sale.amountCents, splitCents, splitApplies });
    grossCents += sale.amountCents;
    if (!splitApplies) {
      uncoveredSalesCount += 1;
      uncoveredSalesCents += sale.amountCents;
    }
  }

  if (enriched.length === 0) throw new Error("Nenhuma venda para simular");

  // Imposto devido por mês (competência) + excedente a devolver.
  const months = new Map<string, { withheld: number; due: number; refund: number; refundDate: Date }>();
  for (const s of enriched) {
    const key = monthKey(s.saleDate);
    const entry = months.get(key) ?? { withheld: 0, due: 0, refund: 0, refundDate: new Date(0) };
    if (s.splitApplies) entry.withheld += s.splitCents;
    months.set(key, entry);
  }
  for (const [key, entry] of months) {
    const [year, month] = key.split("-").map(Number);
    const due = Math.round(entry.withheld * (1 - params.creditRate));
    entry.due = due;
    entry.refund = entry.withheld - due;
    // Apuração no fim do mês: devolução até refundBusinessDays dias úteis depois.
    const lastDay = new Date(Date.UTC(year, month, 0));
    entry.refundDate = addBusinessDays(lastDay, tax.refundBusinessDays, holidays);
  }

  // Eventos diários.
  const events = new Map<string, { inNoSplit: number; taxOut: number; inSplit: number; refund: number }>();
  const touch = (d: Date) => {
    const k = formatDate(d);
    const e = events.get(k) ?? { inNoSplit: 0, taxOut: 0, inSplit: 0, refund: 0 };
    events.set(k, e);
    return e;
  };
  for (const s of enriched) {
    const e = touch(s.settlementDate);
    e.inNoSplit += s.amountCents;
    e.inSplit += s.splitApplies ? s.amountCents - s.splitCents : s.amountCents;
  }
  for (const [key, entry] of months) {
    if (entry.due <= 0) continue;
    const [year, month] = key.split("-").map(Number);
    // Vencimento: taxDueDay do mês seguinte, rolado para o próximo dia útil.
    const dueDate = nextBusinessDay(new Date(Date.UTC(year, month, params.taxDueDay)), holidays);
    touch(dueDate).taxOut += entry.due;
    if (entry.refund > 0) touch(entry.refundDate).refund += entry.refund;
  }

  const allDates = [...events.keys()].sort();
  const first = parseDate(allDates[0] ?? "") ?? new Date();
  const last = parseDate(allDates[allDates.length - 1] ?? "") ?? new Date();
  const totalDays = daysBetween(first, last);

  const daily: DailyPoint[] = [];
  let balNoSplit = params.initialCashCents;
  let balSplit = params.initialCashCents;
  let peakGapCents = 0;
  let peakGapDate = formatDate(first);
  let daysBelowInitialCash = 0;
  let totalWithheldCents = 0;
  let totalTaxDueCents = 0;
  let totalRefundedCents = 0;
  for (const entry of months.values()) {
    totalWithheldCents += entry.withheld;
    totalTaxDueCents += entry.due;
    totalRefundedCents += entry.refund;
  }

  const monthlyByKey = new Map<string, MonthlyImpact>();
  for (let i = 0; i <= totalDays; i += 1) {
    const d = addDays(first, i);
    const k = formatDate(d);
    const e = events.get(k) ?? { inNoSplit: 0, taxOut: 0, inSplit: 0, refund: 0 };
    balNoSplit += e.inNoSplit - e.taxOut;
    balSplit += e.inSplit + e.refund;
    const gap = balNoSplit - balSplit;
    if (gap > peakGapCents) {
      peakGapCents = gap;
      peakGapDate = k;
    }
    if (balSplit < params.initialCashCents) daysBelowInitialCash += 1;
    daily.push({
      date: k,
      receivedNoSplitCents: e.inNoSplit,
      taxPaidNoSplitCents: e.taxOut,
      receivedSplitCents: e.inSplit,
      refundCents: e.refund,
      balanceNoSplitCents: balNoSplit,
      balanceSplitCents: balSplit,
      gapCents: gap,
    });
  }

  // Impacto mês a mês (por mês de competência da venda).
  for (const [key, entry] of [...months.entries()].sort()) {
    const monthSales = enriched.filter((s) => monthKey(s.saleDate) === key);
    const gross = monthSales.reduce((s, x) => s + x.amountCents, 0);
    const receivedNoSplit = monthSales.reduce((s, x) => s + x.amountCents, 0);
    const receivedSplit = monthSales.reduce(
      (s, x) => s + (x.splitApplies ? x.amountCents - x.splitCents : x.amountCents),
      0,
    );
    const lastDayOfMonth = daily.filter((p) => p.date.startsWith(key)).pop();
    monthlyByKey.set(key, {
      month: key,
      grossCents: gross,
      withheldCents: entry.withheld,
      taxDueCents: entry.due,
      refundedCents: entry.refund,
      receivedNoSplitCents: receivedNoSplit,
      receivedSplitCents: receivedSplit,
      gapEndOfMonthCents: lastDayOfMonth ? lastDayOfMonth.gapCents : 0,
    });
  }

  return {
    taxDataVersion: tax.version,
    phase: params.phase,
    phaseLabel: phase.label,
    params,
    salesCount: enriched.length,
    uncoveredSalesCount,
    uncoveredSalesCents,
    grossCents,
    totalWithheldCents,
    totalTaxDueCents,
    totalRefundedCents,
    peakGapCents,
    peakGapDate,
    finalGapCents: daily[daily.length - 1]?.gapCents ?? 0,
    finalBalanceNoSplitCents: balNoSplit,
    finalBalanceSplitCents: balSplit,
    daysBelowInitialCash,
    daily,
    monthly: [...monthlyByKey.values()],
    assumptions: [
      `Alíquota aplicada: CBS ${(tax.rates.cbs2027 * 100).toFixed(1)}% + IBS ${(tax.rates.ibs2027 * 100).toFixed(1)}% = ${(baseRate * 100).toFixed(1)}% sobre o valor bruto, com redução por venda quando informada (dados versionados em data/tax-rates.json, v${tax.version}).`,
      `Fase ${phase.label}: ${phase.scope}. Meios cobertos: ${phase.methods.map((m) => tax.methods[m]?.label ?? m).join(", ")}. Vendas por meios fora da fase ou antes de ${phase.startDate} não sofrem retenção na simulação.`,
      `Liquidação por meio de pagamento em dias úteis (premissa editável em data/tax-rates.json): ${ALL_METHODS.map((m) => `${tax.methods[m]?.label ?? m}: ${tax.methods[m]?.settlementBusinessDays ?? "?"}d`).join("; ")}.`,
      `Sem split, o imposto do mês vence no dia ${params.taxDueDay} do mês seguinte (próximo dia útil). Com split, o imposto é retido na liquidação e o excedente (créditos de ${(params.creditRate * 100).toFixed(0)}% sobre o imposto) volta em até ${tax.refundBusinessDays} dias úteis após a apuração mensal.`,
      "Simulador informativo — não é consultoria tributária. Confirme com o seu contador.",
    ],
  };
}
