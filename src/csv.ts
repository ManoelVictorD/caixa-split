import type { SaleInput } from "./engine.js";
import { PaymentMethodSchema } from "./schemas.js";

/**
 * Parser de CSV da razão de vendas — sem dependência externa, estrito e
 * à prova de dado ruim: linha malformada vira erro listado (nunca crash).
 *
 * Formato aceito (cabeçalho obrigatório, separador `,` ou `;`):
 *   data,valor_centavos,meio_pagamento[,reducao_percentual]
 * Ex.: 2027-08-02,150000,pix-chave,0
 * `valor_centavos` é inteiro; `meio_pagamento` é um dos meios do schema;
 * `reducao_percentual` é 0, 30 ou 60 (opcional, padrão 0).
 */

export interface CsvParseResult {
  sales: SaleInput[];
  errors: string[];
}

const HEADER_ALIASES: Record<string, string> = {
  data: "date",
  date: "date",
  valor_centavos: "amountCents",
  valor: "amountCents",
  amount_cents: "amountCents",
  meio_pagamento: "method",
  meio: "method",
  payment_method: "method",
  reducao_percentual: "reductionPercent",
  reducao: "reductionPercent",
  reduction_percent: "reductionPercent",
};

/** Eco truncado nas mensagens de erro (gap 1.3): nunca devolver a célula inteira. */
function eco(value: string): string {
  return value.length > 40 ? `${value.slice(0, 40)}…` : value;
}

export function parseSalesCsv(text: string): CsvParseResult {
  const sales: SaleInput[] = [];
  const errors: string[] = [];
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const nonEmpty = lines.filter((l) => l.trim() !== "");
  if (nonEmpty.length === 0) return { sales, errors: ["CSV vazio"] };
  if (nonEmpty.length > 5001) {
    return { sales, errors: ["CSV com mais de 5000 vendas (limite por simulação)"] };
  }
  const headerLine = nonEmpty[0] ?? "";
  const sep = headerLine.includes(";") && !headerLine.includes(",") ? ";" : ",";
  const rawHeaders = headerLine.split(sep).map((h) => h.trim().toLowerCase());
  const headers = rawHeaders.map((h) => HEADER_ALIASES[h] ?? h);
  const required = ["date", "amountCents", "method"];
  for (const r of required) {
    if (!headers.includes(r)) errors.push(`Cabeçalho sem a coluna obrigatória "${r}"`);
  }
  if (errors.length > 0) return { sales, errors };

  for (let i = 1; i < nonEmpty.length; i += 1) {
    const lineNo = i + 1;
    const cells = (nonEmpty[i] ?? "").split(sep).map((c) => c.trim());
    // Rejeição de fórmula/conteúdo malicioso (injeção de CSV): nenhuma
    // célula pode começar com =, +, @, -, tab ou CR — o CSV aqui é só dado,
    // nunca é executado nem exportado para planilha sem neutralizar.
    let formulaSuspeita = false;
    for (const cell of cells) {
      if (/^[=+@\t\r-]/.test(cell)) {
        errors.push(`Linha ${lineNo}: conteúdo suspeito (fórmula) em "${cell.slice(0, 20)}"`);
        formulaSuspeita = true;
      }
    }
    if (formulaSuspeita) continue;
    // A21 — o cabeçalho vem do CSV (dado de usuário): só colunas conhecidas
    // entram no objeto (allowlist) e o objeto tem protótipo nulo — um
    // cabeçalho "__proto__" ou "constructor" nunca polui o protótipo
    // (CodeQL js/remote-property-injection). Colunas desconhecidas são
    // ignoradas; as obrigatórias já foram validadas acima.
    const COLUNAS_CONHECIDAS = new Set(["date", "amountCents", "method", "reductionPercent"]);
    const row: Record<string, string> = Object.create(null);
    headers.forEach((h, idx) => {
      if (COLUNAS_CONHECIDAS.has(h)) row[h] = cells[idx] ?? "";
    });
    const date = row.date ?? "";
    // A21 (passada 4, 11/12/2026): `new Date("2027-02-30T00:00:00Z")` NÃO
    // é NaN — o Date rola para 2027-03-02 e a data inexistente entrava
    // como venda válida. A checagem de ida-e-volta (round-trip) rejeita
    // dia/mês inexistente (2027-02-30, 2027-13-01).
    const parsedDate = new Date(`${date}T00:00:00Z`);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      Number.isNaN(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== date
    ) {
      errors.push(`Linha ${lineNo}: data inválida "${eco(date)}"`);
      continue;
    }
    if (date < "2027-01-01" || date > "2033-12-31") {
      errors.push(`Linha ${lineNo}: data fora do intervalo 2027–2033`);
      continue;
    }
    // Só dígitos: Number() aceitava "1e6" e "0x10" como inteiro válido.
    const amount = /^\d+$/.test(row.amountCents ?? "") ? Number(row.amountCents) : Number.NaN;
    if (!Number.isInteger(amount) || amount < 100 || amount > 1_000_000_000_000) {
      errors.push(`Linha ${lineNo}: valor_centavos inválido "${eco(row.amountCents ?? "")}"`);
      continue;
    }
    const method = PaymentMethodSchema.safeParse(row.method);
    if (!method.success) {
      errors.push(`Linha ${lineNo}: meio_pagamento inválido "${eco(row.method ?? "")}"`);
      continue;
    }
    let reductionPercent: 0 | 30 | 60 = 0;
    if (row.reductionPercent !== undefined && row.reductionPercent !== "") {
      const r = /^\d+$/.test(row.reductionPercent) ? Number(row.reductionPercent) : Number.NaN;
      if (r !== 0 && r !== 30 && r !== 60) {
        errors.push(`Linha ${lineNo}: reducao_percentual inválida "${eco(row.reductionPercent)}" (use 0, 30 ou 60)`);
        continue;
      }
      reductionPercent = r as 0 | 30 | 60;
    }
    sales.push({ date, amountCents: amount, method: method.data, reductionPercent });
    if (errors.length > 50) {
      errors.push("Muitos erros — corrigir as primeiras linhas e reenviar");
      break;
    }
  }
  return { sales, errors };
}
