// Regressões auditoria 13/12 (grupo A): escuta em todas as interfaces
// por padrão em http, parseIntEnv frouxo e texto do painel mentindo
// sobre onde a chave fica.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";

const CHAVE = "x".repeat(32);

describe("HOST loopback por padrão (13/12)", () => {
  it("sem HOST, escuta só em 127.0.0.1; HOST explícito é respeitado", () => {
    expect(loadConfig({ CAIXA_SPLIT_API_KEY: CHAVE }).host).toBe("127.0.0.1");
    expect(loadConfig({ CAIXA_SPLIT_API_KEY: CHAVE, HOST: "0.0.0.0" }).host).toBe("0.0.0.0");
    expect(loadConfig({ CAIXA_SPLIT_API_KEY: CHAVE, HOST: "  " }).host).toBe("127.0.0.1");
  });
  it("compose publica só em loopback e Dockerfile fixa HOST interno", () => {
    const compose = readFileSync(new URL("../docker-compose.yml", import.meta.url), "utf-8");
    expect(compose).toContain('"127.0.0.1:3000:3000"');
    expect(compose).not.toContain('- "3000:3000"');
    const dockerfile = readFileSync(new URL("../Dockerfile", import.meta.url), "utf-8");
    expect(dockerfile).toContain("ENV HOST=0.0.0.0");
  });
});

describe("parseIntEnv estrito e com faixa (13/12)", () => {
  it("PORT=3000abc não vira 3000 em silêncio", () => {
    expect(() => loadConfig({ CAIXA_SPLIT_API_KEY: CHAVE, PORT: "3000abc" })).toThrow(/PORT/);
  });
  it("porta gigante falha no boot com erro claro", () => {
    expect(() => loadConfig({ CAIXA_SPLIT_API_KEY: CHAVE, PORT: "99999999999999999999" })).toThrow(/faixa/);
    expect(() => loadConfig({ CAIXA_SPLIT_API_KEY: CHAVE, PORT: "65536" })).toThrow(/faixa/);
    expect(loadConfig({ CAIXA_SPLIT_API_KEY: CHAVE, PORT: "65535" }).port).toBe(65535);
  });
  it("rate limits também têm teto", () => {
    expect(() => loadConfig({ CAIXA_SPLIT_API_KEY: CHAVE, CAIXA_SPLIT_RATE_LIMIT_MAX: "999999999" })).toThrow(/faixa/);
    expect(() => loadConfig({ CAIXA_SPLIT_API_KEY: CHAVE, CAIXA_SPLIT_RATE_LIMIT_WINDOW_MS: "1.5" })).toThrow(/inválida/);
  });
});

describe("texto do painel (13/12)", () => {
  it("não promete localStorage: a chave fica na memória da aba", () => {
    const html = readFileSync(new URL("../src/panel/index.html", import.meta.url), "utf-8");
    expect(html).not.toContain("localStorage");
    expect(html).toContain("memória desta aba");
  });
});
