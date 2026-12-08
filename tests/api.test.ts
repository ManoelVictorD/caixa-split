import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp, type BuiltApp } from "../src/server.js";

let built: BuiltApp;
const KEY = "chave-de-teste-caixa-split";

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
    disableRateLimit: true,
  });
  await built.app.ready();
});

afterAll(async () => {
  await built.app.close();
});

const headers = { "x-api-key": KEY, "content-type": "application/json" };

describe("API", () => {
  it("GET /health é público e informa a versão dos dados", async () => {
    const res = await built.app.inject({ method: "GET", url: "/health" });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { status: string; taxDataVersion: string };
    expect(body.status).toBe("ok");
    expect(body.taxDataVersion).toBe("2027.1");
  });

  it("GET /v1/tax-rates exige chave de API", async () => {
    const res = await built.app.inject({ method: "GET", url: "/v1/tax-rates" });
    expect(res.statusCode).toBe(401);
    expect(res.json()).not.toHaveProperty("rates");
  });

  it("POST /v1/simulations com sales devolve 201 e persiste", async () => {
    const res = await built.app.inject({
      method: "POST",
      url: "/v1/simulations",
      headers,
      payload: {
        phase: "2027-08",
        sales: [
          { date: "2027-08-02", amountCents: 100_000, method: "pix-chave" },
          { date: "2027-08-03", amountCents: 50_000, method: "ted" },
        ],
      },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json() as { id: string; peakGapCents: number; daily: unknown[] };
    expect(body.id).toBeDefined();
    expect(body.peakGapCents).toBe(16_950);
    expect(body.daily.length).toBeGreaterThan(30);

    const get = await built.app.inject({
      method: "GET",
      url: `/v1/simulations/${body.id}`,
      headers,
    });
    expect(get.statusCode).toBe(200);
    expect((get.json() as { id: string }).id).toBe(body.id);
  });

  it("POST com synthetic é determinístico", async () => {
    const payload = {
      phase: "2027-08",
      synthetic: {
        startDate: "2027-08-02",
        days: 10,
        dailySalesAvg: 3,
        avgSaleCents: 20_000,
        paymentMix: { "pix-chave": 1 },
        seed: "api-teste",
      },
    };
    const a = await built.app.inject({ method: "POST", url: "/v1/simulations", headers, payload });
    const b = await built.app.inject({ method: "POST", url: "/v1/simulations", headers, payload });
    expect(a.statusCode).toBe(201);
    expect(b.statusCode).toBe(201);
    expect((a.json() as { grossCents: number }).grossCents).toBe(
      (b.json() as { grossCents: number }).grossCents,
    );
  });

  it("Idempotency-Key: mesmo corpo devolve a mesma simulação sem reprocessar", async () => {
    const payload = {
      phase: "2027-08",
      sales: [{ date: "2027-08-02", amountCents: 10_000, method: "pix-chave" }],
    };
    const h = { ...headers, "idempotency-key": "chave-unica-123" };
    const a = await built.app.inject({ method: "POST", url: "/v1/simulations", headers: h, payload });
    const b = await built.app.inject({ method: "POST", url: "/v1/simulations", headers: h, payload });
    expect(a.statusCode).toBe(201);
    expect(b.statusCode).toBe(200);
    expect(b.headers["x-idempotent-replay"]).toBe("true");
    expect((a.json() as { id: string }).id).toBe((b.json() as { id: string }).id);
  });

  it("GET /v1/simulations lista resumos (sem a série diária)", async () => {
    const res = await built.app.inject({ method: "GET", url: "/v1/simulations?limit=5", headers });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { total: number; items: { daily?: unknown; dailyPoints: number }[] };
    expect(body.total).toBeGreaterThanOrEqual(3);
    expect(body.items[0]).not.toHaveProperty("daily");
    expect(body.items[0]?.dailyPoints).toBeGreaterThan(0);
  });

  it("GET /openapi.json expõe o contrato OpenAPI", async () => {
    const res = await built.app.inject({ method: "GET", url: "/openapi.json" });
    expect(res.statusCode).toBe(200);
    expect((res.json() as { openapi: string }).openapi).toBe("3.1.0");
  });

  it("GET /panel/ serve o painel com o aviso ao contador", async () => {
    const res = await built.app.inject({ method: "GET", url: "/panel/" });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain("confirme com o seu contador");
    expect(res.body).toContain("caixa-split");
  });

  it("headers de segurança estão presentes", async () => {
    const res = await built.app.inject({ method: "GET", url: "/health" });
    expect(res.headers["content-security-policy"]).toContain("default-src 'self'");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-frame-options"]).toBe("DENY");
    expect(res.headers["strict-transport-security"]).toBeDefined();
  });

  it("erro de validação não vaza detalhe interno", async () => {
    const res = await built.app.inject({
      method: "POST",
      url: "/v1/simulations",
      headers,
      payload: { phase: "2027-08", sales: [{ date: "2020-01-01", amountCents: -5, method: "pix" }] },
    });
    expect(res.statusCode).toBe(400);
    expect(res.body).not.toMatch(/stack|node_modules|\/home\//i);
  });
});
