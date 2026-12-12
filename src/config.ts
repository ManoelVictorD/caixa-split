import { randomBytes } from "node:crypto";

/**
 * Configuração por variáveis de ambiente. Falha fechada: sem
 * CAIXA_SPLIT_API_KEY, a chave é gerada no primeiro boot e persistida num
 * arquivo com modo 0600 ao lado do banco (`.api-key`) — a chave NUNCA é
 * impressa no log (A11) e é reutilizada nos boots seguintes. Em produção,
 * fixe CAIXA_SPLIT_API_KEY no ambiente.
 */
export interface AppConfig {
  port: number;
  host: string;
  apiKey: string;
  apiKeyGenerated: boolean;
  dbPath: string;
  taxDataPath: string;
  rateLimitMax: number;
  rateLimitWindowMs: number;
}

function parseIntEnv(env: NodeJS.ProcessEnv, name: string, fallback: number): number {
  const raw = env[name];
  if (raw === undefined || raw === "") return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (Number.isNaN(parsed) || parsed <= 0) {
    throw new Error(`Variável ${name} inválida: "${raw}" (esperado inteiro positivo)`);
  }
  return parsed;
}

/** Comprimento mínimo da chave de API (auditoria 12/12, passadas 3/4, gap 1.1). */
export const API_KEY_MIN_LENGTH = 32;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const apiKeyFromEnv = env.CAIXA_SPLIT_API_KEY?.trim();
  if (
    apiKeyFromEnv !== undefined &&
    apiKeyFromEnv !== "" &&
    apiKeyFromEnv.length < API_KEY_MIN_LENGTH
  ) {
    // Falha fechada no boot: chave curta é adivinhável por força bruta.
    throw new Error(
      `CAIXA_SPLIT_API_KEY muito curta: mínimo de ${API_KEY_MIN_LENGTH} caracteres ` +
        `(gere uma com: openssl rand -hex 24)`,
    );
  }
  const apiKey = apiKeyFromEnv !== undefined && apiKeyFromEnv !== "" ? apiKeyFromEnv : randomBytes(24).toString("hex");
  return {
    port: parseIntEnv(env, "PORT", 3000),
    host: env.HOST ?? "0.0.0.0",
    apiKey,
    apiKeyGenerated: apiKeyFromEnv === undefined || apiKeyFromEnv === "",
    dbPath: env.CAIXA_SPLIT_DB_PATH ?? "./data/caixa-split.db",
    taxDataPath: env.CAIXA_SPLIT_TAX_DATA ?? "./data/tax-rates.json",
    rateLimitMax: parseIntEnv(env, "CAIXA_SPLIT_RATE_LIMIT_MAX", 60),
    rateLimitWindowMs: parseIntEnv(env, "CAIXA_SPLIT_RATE_LIMIT_WINDOW_MS", 60_000),
  };
}
