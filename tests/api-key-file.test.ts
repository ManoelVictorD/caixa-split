// A11 — a chave de API gerada nunca é impressa no log: ela é persistida
// em arquivo 0600 ao lado do banco e reutilizada nos boots seguintes.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { resolveGeneratedApiKey, type AppConfig } from "../src/server.js";

function makeConfig(dbPath: string, apiKey: string): AppConfig {
  return {
    port: 3000,
    host: "127.0.0.1",
    dbPath,
    apiKey,
    apiKeyGenerated: true,
    taxDataPath: "data/tax-rates.json",
    rateLimitMax: 60,
    rateLimitWindowMs: 60_000,
  };
}

describe("resolveGeneratedApiKey (A11)", () => {
  it("persiste a chave gerada em arquivo 0600 ao lado do banco", () => {
    const dir = mkdtempSync(join(tmpdir(), "caixa-split-key-"));
    const dbPath = join(dir, "caixa-split.db");
    const key = randomBytes(24).toString("hex");
    const { apiKey, keyPath } = resolveGeneratedApiKey(makeConfig(dbPath, key));
    expect(apiKey).toBe(key);
    expect(keyPath).toBe(join(dir, ".api-key"));
    expect(existsSync(keyPath!)).toBe(true);
    expect(readFileSync(keyPath!, "utf8").trim()).toBe(key);
    expect(statSync(keyPath!).mode & 0o777).toBe(0o600);
  });

  it("reutiliza a chave guardada no segundo boot (não muda a cada boot)", () => {
    const dir = mkdtempSync(join(tmpdir(), "caixa-split-key-"));
    const dbPath = join(dir, "caixa-split.db");
    const first = resolveGeneratedApiKey(makeConfig(dbPath, randomBytes(24).toString("hex")));
    const second = resolveGeneratedApiKey(makeConfig(dbPath, randomBytes(24).toString("hex")));
    expect(second.apiKey).toBe(first.apiKey);
    expect(second.keyPath).toBe(first.keyPath);
  });

  it("com chave de ambiente não cria arquivo (apiKeyGenerated=false)", () => {
    const dir = mkdtempSync(join(tmpdir(), "caixa-split-key-"));
    const dbPath = join(dir, "caixa-split.db");
    const cfg = makeConfig(dbPath, "chave-do-ambiente");
    cfg.apiKeyGenerated = false;
    const { apiKey, keyPath } = resolveGeneratedApiKey(cfg);
    expect(apiKey).toBe("chave-do-ambiente");
    expect(keyPath).toBeNull();
    expect(existsSync(join(dir, ".api-key"))).toBe(false);
  });

  it("com :memory: não cria arquivo (chave efêmera do processo)", () => {
    const { apiKey, keyPath } = resolveGeneratedApiKey(makeConfig(":memory:", "efemera"));
    expect(apiKey).toBe("efemera");
    expect(keyPath).toBeNull();
  });
});
