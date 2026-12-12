import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";
import { parseSalesCsv } from "../src/csv.js";
import { parseDate } from "../src/dates.js";
import { SyntheticSchema } from "../src/schemas.js";
import { buildApp } from "../src/server.js";
import { TaxDataSchema } from "../src/tax-data.js";
import { readFileSync } from "node:fs";

// Regressões da auditoria 12/12, passadas 3/4 (gaps 1.1–1.4).

describe("gap 1.1 — força bruta na chave de API", () => {
  it("chave de env curta falha fechada no boot; longa é aceita", () => {
    expect(() => loadConfig({ CAIXA_SPLIT_API_KEY: "curta1" })).toThrow(/muito curta/);
    const cfg = loadConfig({ CAIXA_SPLIT_API_KEY: "x".repeat(32) });
    expect(cfg.apiKey).toHaveLength(32);
    expect(cfg.apiKeyGenerated).toBe(false);
  });

  it("falhas repetidas do mesmo IP viram 429 antes da comparação da chave", async () => {
    const built = buildApp({
      config: {
        port: 3000,
        host: "127.0.0.1",
        apiKey: "k".repeat(48),
        apiKeyGenerated: false,
        dbPath: ":memory:",
        taxDataPath: "data/tax-rates.json",
        rateLimitMax: 60,
        rateLimitWindowMs: 60_000,
      },
      inMemoryDb: true,
    });
    await built.app.ready();
    const statuses: number[] = [];
    for (let i = 0; i < 25; i += 1) {
      const res = await built.app.inject({
        method: "GET",
        url: "/v1/tax-rates",
        headers: { "x-api-key": "errada" },
      });
      statuses.push(res.statusCode);
    }
    expect(statuses[0]).toBe(401);
    expect(statuses).toContain(429);
    // Mesmo a chave certa fica barrada enquanto o IP está no castigo.
    const blocked = await built.app.inject({
      method: "GET",
      url: "/v1/tax-rates",
      headers: { "x-api-key": "k".repeat(48) },
    });
    expect(blocked.statusCode).toBe(429);
    expect(blocked.headers["retry-after"]).toBeDefined();
    await built.app.close();
  });
});

describe("gap 1.2 — teto do sintético", () => {
  const base = {
    startDate: "2027-08-02",
    avgSaleCents: 10_000,
    paymentMix: { "pix-chave": 1 },
    seed: "t",
  };
  it("365 dias × 500/dia é rejeitado (furava o teto de 5.000)", () => {
    expect(SyntheticSchema.safeParse({ ...base, days: 365, dailySalesAvg: 500 }).success).toBe(false);
  });
  it("combinação dentro do teto continua aceita", () => {
    expect(SyntheticSchema.safeParse({ ...base, days: 30, dailySalesAvg: 5 }).success).toBe(true);
  });
});

describe("gap 1.3 — eco de erro de CSV truncado e inteiro estrito", () => {
  it("célula gigante não volta inteira na mensagem de erro", () => {
    const csv = `data,valor_centavos,meio_pagamento\n2027-08-02,${"9".repeat(5000)},pix-chave`;
    const { errors } = parseSalesCsv(csv);
    expect(errors).toHaveLength(1);
    expect(errors[0]!.length).toBeLessThan(200);
  });
  it('"1e6" e "0x10" não são valor_centavos válido', () => {
    for (const v of ["1e6", "0x10"]) {
      const { sales, errors } = parseSalesCsv(
        `data,valor_centavos,meio_pagamento\n2027-08-02,${v},pix-chave`,
      );
      expect(sales).toHaveLength(0);
      expect(errors).toHaveLength(1);
    }
  });
});

describe("gap 1.4 — coerência de tax-rates e datas reais", () => {
  const valid = JSON.parse(readFileSync("data/tax-rates.json", "utf8")) as Record<string, unknown>;

  it("arquivo atual continua válido", () => {
    expect(TaxDataSchema.safeParse(valid).success).toBe(true);
  });
  it("cbs2027 + ibs2027 > 1 é rejeitado", () => {
    const bad = structuredClone(valid) as { rates: { cbs2027: number; ibs2027: number } };
    bad.rates.cbs2027 = 0.8;
    bad.rates.ibs2027 = 0.8;
    expect(TaxDataSchema.safeParse(bad).success).toBe(false);
  });
  it("feriado inexistente (2027-02-30) é rejeitado", () => {
    const bad = structuredClone(valid) as { holidays2027: string[] };
    bad.holidays2027 = ["2027-02-30"];
    expect(TaxDataSchema.safeParse(bad).success).toBe(false);
  });
  it("parseDate não rola data inexistente para o mês seguinte", () => {
    expect(parseDate("2027-02-30")).toBeNull();
    expect(parseDate("2027-02-28")).not.toBeNull();
  });
});
