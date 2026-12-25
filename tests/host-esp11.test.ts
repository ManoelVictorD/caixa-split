// ESP-11 (2026-12-25): injecao no cabecalho Host (OWASP WSTG-INPV-17).
// Host forjado nao pode ser refletido no corpo nem nos cabecalhos, nem
// mudar o comportamento da rota publica de saude.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp, type BuiltApp } from "../src/server.js";

let built: BuiltApp;
beforeAll(async () => {
  built = buildApp({
    config: {
      port: 3000, host: "127.0.0.1", apiKey: "chave-de-teste-host-esp11",
      apiKeyGenerated: false, dbPath: ":memory:",
      taxDataPath: "data/tax-rates.json",
      rateLimitMax: 60, rateLimitWindowMs: 60_000,
    },
    inMemoryDb: true, disableRateLimit: true,
  });
  await built.app.ready();
});
afterAll(async () => { await built.app.close(); });

describe("ESP-11: Host forjado", () => {
  it("nao e refletido e nao muda a resposta de /health", async () => {
    const normal = await built.app.inject({ method: "GET", url: "/health" });
    const forjado = await built.app.inject({
      method: "GET", url: "/health",
      headers: { host: "host-forjado.example" },
    });
    expect(forjado.statusCode).toBe(normal.statusCode);
    expect(forjado.body).not.toContain("host-forjado.example");
    expect(JSON.stringify(forjado.headers)).not.toContain("host-forjado.example");
  });
});
