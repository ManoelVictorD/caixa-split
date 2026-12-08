import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp, type BuiltApp } from "../src/server.js";

/**
 * Teste adversário (A21): tenta quebrar a API com entradas hostis e
 * verifica que cada vetor é bloqueado com erro tratado — nunca com crash,
 * 500 sem mensagem ou dado vazado. Nenhum destes vetores pode devolver 201.
 */
let built: BuiltApp;
const KEY = "chave-adversaria";

beforeAll(async () => {
  built = buildApp({
    config: {
      port: 3000,
      host: "127.0.0.1",
      apiKey: KEY,
      apiKeyGenerated: false,
      dbPath: ":memory:",
      taxDataPath: "data/tax-rates.json",
      rateLimitMax: 60,
      rateLimitWindowMs: 60_000,
    },
    inMemoryDb: true,
    disableRateLimit: false,
  });
  await built.app.ready();
});

afterAll(async () => {
  await built.app.close();
});

const headers = { "x-api-key": KEY, "content-type": "application/json" };

async function post(payload: unknown, extraHeaders: Record<string, string> = {}) {
  return built.app.inject({
    method: "POST",
    url: "/v1/simulations",
    headers: { ...headers, ...extraHeaders },
    payload,
  });
}

describe("teste adversário", () => {
  it("sem chave de API → 401; chave errada → 401; sem vazar se a chave existe", async () => {
    const noKey = await built.app.inject({ method: "POST", url: "/v1/simulations", payload: {} });
    expect(noKey.statusCode).toBe(401);
    const wrong = await post({}, { "x-api-key": "errada" });
    expect(wrong.statusCode).toBe(401);
    expect(wrong.body).not.toContain(KEY);
  });

  it("payload gigante (>1 MB) é cortado com 413", async () => {
    const res = await built.app.inject({
      method: "POST",
      url: "/v1/simulations",
      headers,
      payload: "x".repeat(1_100_000),
    });
    expect([400, 413]).toContain(res.statusCode);
  });

  it("mais de 5000 vendas → 400, nunca processamento parcial", async () => {
    const sales = Array.from({ length: 5001 }, () => ({
      date: "2027-08-02",
      amountCents: 1000,
      method: "pix-chave",
    }));
    const res = await post({ phase: "2027-08", sales });
    expect(res.statusCode).toBe(400);
  });

  it("valores extremos e tipos errados → 400 sem crash", async () => {
    const cases: unknown[] = [
      { phase: "2027-08", sales: [{ date: "2027-08-02", amountCents: 1.5, method: "pix-chave" }] },
      { phase: "2027-08", sales: [{ date: "2027-08-02", amountCents: 999_999_999_999_999, method: "pix-chave" }] },
      { phase: "2027-08", sales: [{ date: "2027-08-02", amountCents: 0, method: "pix-chave" }] },
      { phase: "2027-08", sales: [{ date: "2027-08-02", amountCents: 1000, method: "cartao" }] },
      { phase: "2027-08", sales: [{ date: "2027-13-40", amountCents: 1000, method: "pix-chave" }] },
      { phase: "2027-08", sales: [{ date: "2027-08-02", amountCents: 1000, method: "pix-chave", reductionPercent: 50 }] },
      { phase: "2099-01", sales: [{ date: "2027-08-02", amountCents: 1000, method: "pix-chave" }] },
      { phase: "2027-08", sales: "nao-e-array" },
      { phase: "2027-08", sales: [], synthetic: { startDate: "2027-08-02", days: 1, dailySalesAvg: 1, avgSaleCents: 1000, paymentMix: { "pix-chave": 1 }, seed: "x" } },
      { phase: "2027-08", synthetic: { startDate: "2027-08-02", days: 366, dailySalesAvg: 1, avgSaleCents: 1000, paymentMix: { "pix-chave": 1 }, seed: "x" } },
      { phase: "2027-08", synthetic: { startDate: "2027-08-02", days: 1, dailySalesAvg: 1, avgSaleCents: 1000, paymentMix: { "pix-chave": 0.5, ted: 0.4 }, seed: "x" } },
      { phase: "2027-08", creditRate: 1.5, sales: [{ date: "2027-08-02", amountCents: 1000, method: "pix-chave" }] },
      { phase: "2027-08", initialCashCents: -1, sales: [{ date: "2027-08-02", amountCents: 1000, method: "pix-chave" }] },
      { phase: "2027-08", sales: [{ date: "2027-08-02", amountCents: 1000, method: "pix-chave", extra: "injetado" }] },
      { phase: "2027-08", csv: "data,valor_centavos,meio_pagamento\n2027-08-02,1000,pix-chave\n".repeat(6000) },
      null,
      "string",
      42,
    ];
    for (const c of cases) {
      const res = await post(c);
      expect([400, 401, 413]).toContain(res.statusCode);
      expect(res.body).not.toMatch(/stack|node_modules|Error:/i);
    }
  });

  it("injeção via strings (SQL/XSS/path) é tratada como dado inválido", async () => {
    const payloads: unknown[] = [
      { phase: "2027-08'; DROP TABLE simulations; --", sales: [{ date: "2027-08-02", amountCents: 1000, method: "pix-chave" }] },
      { phase: "2027-08", sales: [{ date: "2027-08-02", amountCents: 1000, method: "<script>alert(1)</script>" }] },
      { phase: "2027-08", sales: [{ date: "../../etc/passwd", amountCents: 1000, method: "pix-chave" }] },
      { phase: "2027-08", csv: "data,valor_centavos,meio_pagamento\n2027-08-02,1000,' OR '1'='1" },
    ];
    for (const p of payloads) {
      const res = await post(p);
      expect([400, 401]).toContain(res.statusCode);
    }
    // O banco continua íntegro: health responde e conta simulações.
    const health = await built.app.inject({ method: "GET", url: "/health" });
    expect(health.statusCode).toBe(200);
  });

  it("id de simulação inexistente ou malformado → 404/400 sem vazar", async () => {
    const res = await built.app.inject({
      method: "GET",
      url: "/v1/simulations/00000000-0000-0000-0000-000000000000",
      headers,
    });
    expect(res.statusCode).toBe(404);
    const bad = await built.app.inject({
      method: "GET",
      url: "/v1/simulations/../../etc/passwd",
      headers,
    });
    expect([400, 404]).toContain(bad.statusCode);
    expect(bad.body).not.toMatch(/root:|passwd/i);
  });

  it("paginação fora de faixa → 400; limit absurdo não derruba", async () => {
    const res = await built.app.inject({ method: "GET", url: "/v1/simulations?limit=100000", headers });
    expect(res.statusCode).toBe(400);
  });

  // Por último: o rate limit é por chave e por janela (60/min) — este teste
  // consome a janela inteira, por isso roda depois de todos os outros.
  it("rate limit: rajada de POSTs → 429 com Retry-After", async () => {
    const payload = {
      phase: "2027-08",
      sales: [{ date: "2027-08-02", amountCents: 1000, method: "pix-chave" }],
    };
    let got429 = false;
    for (let i = 0; i < 70; i += 1) {
      const res = await post(payload);
      if (res.statusCode === 429) {
        got429 = true;
        expect(res.headers["retry-after"]).toBeDefined();
        break;
      }
      expect([200, 201]).toContain(res.statusCode);
    }
    expect(got429).toBe(true);
  });
});
