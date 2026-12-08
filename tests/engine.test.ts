import { describe, expect, it } from "vitest";
import {
  generateSyntheticSales,
  simulate,
  type SaleInput,
  type SimulationParams,
} from "../src/engine.js";
import { loadTaxData } from "../src/tax-data.js";

const tax = loadTaxData("data/tax-rates.json");

const params: SimulationParams = {
  phase: "2027-08",
  taxDueDay: 25,
  creditRate: 0,
  initialCashCents: 0,
};

function sale(date: string, amountCents: number, method: SaleInput["method"]): SaleInput {
  return { date, amountCents, method, reductionPercent: 0 };
}

describe("motor de simulação", () => {
  it("retém 11,3% no Pix no dia da venda e zera o gap no vencimento", () => {
    const result = simulate([sale("2027-08-02", 100_000, "pix-chave")], params, tax);
    // 11,3% de R$ 1.000,00 = R$ 113,00 retidos no dia 02/08 (segunda-feira).
    expect(result.totalWithheldCents).toBe(11_300);
    expect(result.totalTaxDueCents).toBe(11_300);
    expect(result.totalRefundedCents).toBe(0);
    expect(result.peakGapCents).toBe(11_300);
    expect(result.peakGapDate).toBe("2027-08-02");
    // Sem split: recebe 100.000 em 02/08 e paga 11.300 em 25/09 (25/09/2027 é sábado → 27/09 segunda).
    const day2 = result.daily.find((d) => d.date === "2027-08-02");
    expect(day2?.balanceNoSplitCents).toBe(100_000);
    expect(day2?.balanceSplitCents).toBe(88_700);
    const dueDay = result.daily.find((d) => d.date === "2027-09-27");
    expect(dueDay?.taxPaidNoSplitCents).toBe(11_300);
    expect(result.finalGapCents).toBe(0);
  });

  it("devolve o excedente em até 3 dias úteis após a apuração (créditos de 20%)", () => {
    const p = { ...params, creditRate: 0.2 };
    const result = simulate([sale("2027-08-02", 100_000, "pix-chave")], p, tax);
    expect(result.totalWithheldCents).toBe(11_300);
    expect(result.totalTaxDueCents).toBe(9_040);
    expect(result.totalRefundedCents).toBe(2_260);
    // Apuração no fim de agosto (31/08 terça) + 3 dias úteis = 03/09 (sexta).
    const refundDay = result.daily.find((d) => d.date === "2027-09-03");
    expect(refundDay?.refundCents).toBe(2_260);
  });

  it("boleto fora da fase 1 não sofre retenção; na fase 2, sofre", () => {
    // Venda em 04/10/2027, dia em que a fase 2 começa: na fase 1 o boleto
    // não está coberto; na fase 2 está coberto e a venda já é posterior ao
    // início da fase (a retenção só vale para vendas a partir do início).
    const sales = [sale("2027-10-04", 100_000, "boleto")];
    const r1 = simulate(sales, params, tax);
    expect(r1.totalWithheldCents).toBe(0);
    expect(r1.uncoveredSalesCount).toBe(1);
    const r2 = simulate(sales, { ...params, phase: "2027-10" }, tax);
    expect(r2.totalWithheldCents).toBe(11_300);
    expect(r2.uncoveredSalesCount).toBe(0);
  });

  it("venda antes do início da fase não sofre retenção", () => {
    const result = simulate([sale("2027-08-01", 100_000, "pix-chave")], params, tax);
    expect(result.totalWithheldCents).toBe(0);
    expect(result.uncoveredSalesCount).toBe(1);
  });

  it("TEF liquida em D+1 dia útil e TED em D+0", () => {
    // 02/08/2027 é segunda-feira.
    const result = simulate(
      [sale("2027-08-02", 100_000, "tef"), sale("2027-08-02", 100_000, "ted")],
      params,
      tax,
    );
    const d2 = result.daily.find((d) => d.date === "2027-08-02");
    const d3 = result.daily.find((d) => d.date === "2027-08-03");
    expect(d2?.receivedNoSplitCents).toBe(100_000); // só a TED
    expect(d3?.receivedNoSplitCents).toBe(100_000); // a TEF
    expect(d2?.receivedSplitCents).toBe(88_700);
    expect(d3?.receivedSplitCents).toBe(88_700);
  });

  it("redução de 60% corta o imposto retido para 40%", () => {
    const result = simulate(
      [{ date: "2027-08-02", amountCents: 100_000, method: "pix-chave", reductionPercent: 60 }],
      params,
      tax,
    );
    expect(result.totalWithheldCents).toBe(4_520); // 11,3% × 40%
  });

  it("gap de capital de giro é o pico da diferença entre os saldos", () => {
    const sales = [
      sale("2027-08-02", 1_000_000, "pix-chave"),
      sale("2027-08-03", 1_000_000, "pix-chave"),
    ];
    const result = simulate(sales, params, tax);
    // Retido: 113.000 em 02/08 e mais 113.000 em 03/08 → pico 226.000.
    expect(result.peakGapCents).toBe(226_000);
    expect(result.peakGapDate).toBe("2027-08-03");
  });

  it("mensal agrega por mês de competência", () => {
    const sales = [
      sale("2027-08-02", 100_000, "pix-chave"),
      sale("2027-09-01", 200_000, "pix-chave"),
    ];
    const result = simulate(sales, params, tax);
    expect(result.monthly).toHaveLength(2);
    expect(result.monthly[0]?.month).toBe("2027-08");
    expect(result.monthly[0]?.grossCents).toBe(100_000);
    expect(result.monthly[1]?.grossCents).toBe(200_000);
    expect(result.monthly[1]?.withheldCents).toBe(22_600);
  });

  it("rejeita fase desconhecida e lista vazia", () => {
    expect(() => simulate([sale("2027-08-02", 100_000, "pix-chave")], { ...params, phase: "2028-01" }, tax)).toThrow();
    expect(() => simulate([], params, tax)).toThrow();
  });

  it("razão sintética é determinística para o mesmo seed", () => {
    const base = {
      startDate: "2027-08-02",
      days: 30,
      dailySalesAvg: 5,
      avgSaleCents: 50_000,
      paymentMix: { "pix-chave": 0.5, ted: 0.5 },
      seed: "teste-deterministico",
    };
    const a = generateSyntheticSales(base);
    const b = generateSyntheticSales(base);
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(0);
    const c = generateSyntheticSales({ ...base, seed: "outro-seed" });
    expect(c).not.toEqual(a);
  });
});
