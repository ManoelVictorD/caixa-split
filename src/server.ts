import fastifyHelmet from "@fastify/helmet";
import fastifyStatic from "@fastify/static";
import fastifySwagger from "@fastify/swagger";
import Fastify, { type FastifyInstance } from "fastify";
import {
  hasZodFastifySchemaValidationErrors,
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from "fastify-type-provider-zod";
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { timingSafeEqual } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

function resolveTaxDataPath(configPath: string): string {
  // 1) caminho explícito por env; 2) data/ na raiz do projeto (dev e Docker
  //    quando copiado); 3) data/ junto ao build (postbuild copia para dist/).
  const candidates = [
    configPath,
    join(__dirname, "..", "data", "tax-rates.json"),
    join(__dirname, "data", "tax-rates.json"),
  ];
  for (const c of candidates) if (existsSync(c)) return c;
  throw new Error(`Arquivo de alíquotas não encontrado: ${candidates.join(", ")}`);
}
import { API_KEY_MIN_LENGTH, loadConfig, type AppConfig } from "./config.js";
import { CaixaSplitDb } from "./db.js";
import { ApiError } from "./errors.js";
import { apiRoutes } from "./routes/api.js";
import { loadTaxData, type TaxData } from "./tax-data.js";

export interface BuildAppOptions {
  config?: AppConfig;
  inMemoryDb?: boolean;
  disableRateLimit?: boolean;
}

export interface BuiltApp {
  app: FastifyInstance;
  config: AppConfig;
  db: CaixaSplitDb;
  tax: TaxData;
}

const __dirname = dirname(fileURLToPath(import.meta.url));

/** Rate limit simples em memória (janela fixa por chave de API). */
function createRateLimiter(max: number, windowMs: number) {
  const hits = new Map<string, { count: number; windowStart: number }>();
  return (key: string): boolean => {
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || now - entry.windowStart >= windowMs) {
      // A21 (passada 3, 11/12/2026): o Map nunca expirava entradas — uma
      // chave por tentativa de login crescia o Map sem limite. Ao abrir
      // uma janela nova, podam-se as entradas expiradas (defesa em
      // profundidade; o hook de auth já barra chaves inválidas antes).
      for (const [k, v] of hits) {
        if (now - v.windowStart >= windowMs) hits.delete(k);
      }
      hits.set(key, { count: 1, windowStart: now });
      return true;
    }
    entry.count += 1;
    return entry.count <= max;
  };
}

/**
 * Comparação de segredo em tempo constante (CWE-208): `!==` vaza o
 * prefixo correto pelo tempo de resposta. timingSafeEqual exige buffers
 * de mesmo tamanho — comprimento diferente já é "não autorizado".
 */
function apiKeyMatches(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Limitador de FALHAS de autenticação por IP (auditoria 12/12, passadas
 * 3/4, gap 1.1): o hook de auth rodava antes do rate limit por chave, então
 * chave errada nunca contava — força bruta ilimitada. Aqui só falhas contam:
 * após `maxFailures` na janela, o IP recebe 429 antes mesmo da comparação da
 * chave. Sucesso limpa o contador do IP. Entradas expiradas são podadas e o
 * mapa tem teto (o IP mais antigo sai) para não crescer sem limite.
 */
function createAuthFailureLimiter(maxFailures: number, windowMs: number) {
  const MAX_ENTRIES = 10_000;
  const failures = new Map<string, { count: number; windowStart: number }>();
  const prune = (now: number): void => {
    for (const [k, v] of failures) {
      if (now - v.windowStart >= windowMs) failures.delete(k);
    }
  };
  return {
    isBlocked(key: string): boolean {
      const now = Date.now();
      const entry = failures.get(key);
      if (!entry) return false;
      if (now - entry.windowStart >= windowMs) {
        failures.delete(key);
        return false;
      }
      return entry.count >= maxFailures;
    },
    recordFailure(key: string): void {
      const now = Date.now();
      prune(now);
      const entry = failures.get(key);
      if (!entry) {
        if (failures.size >= MAX_ENTRIES) {
          const oldest = failures.keys().next().value;
          if (oldest !== undefined) failures.delete(oldest);
        }
        failures.set(key, { count: 1, windowStart: now });
        return;
      }
      entry.count += 1;
    },
    recordSuccess(key: string): void {
      failures.delete(key);
    },
  };
}

/** Caminho do arquivo da chave gerada (ao lado do banco, fora do Git). */
export function apiKeyFilePath(dbPath: string): string {
  return join(dirname(resolve(dbPath)), ".api-key");
}

/**
 * Resolve a chave de API gerada: se já existe arquivo, reutiliza a chave
 * guardada (o boot não muda a chave a cada reinício); se não existe, grava
 * a chave gerada com modo 0600. Com `:memory:` não há arquivo — a chave é
 * efêmera do processo. A chave NUNCA é devolvida para log: quem chama loga
 * só o caminho do arquivo (A11).
 *
 * Sem "check-then-use" (CodeQL js/file-system-race): nunca se testa a
 * existência antes de ler/escrever. A leitura é direta (ENOENT = não
 * existe) e a criação usa a flag "wx" (atômica — falha com EEXIST se
 * outro processo criar o arquivo entre a leitura e a escrita; nesse
 * caso a chave dele é relida). Um arquivo vazio (crash anterior) é
 * removido e recriado — nunca há chave válida para ser sobrescrita.
 */
export function resolveGeneratedApiKey(config: AppConfig): {
  apiKey: string;
  keyPath: string | null;
} {
  if (!config.apiKeyGenerated) return { apiKey: config.apiKey, keyPath: null };
  if (config.dbPath === ":memory:") return { apiKey: config.apiKey, keyPath: null };
  const keyPath = apiKeyFilePath(config.dbPath);
  mkdirSync(dirname(keyPath), { recursive: true });
  let stored = "";
  try {
    stored = readFileSync(keyPath, "utf8").trim();
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }
  if (stored !== "") {
    if (stored.length < API_KEY_MIN_LENGTH) {
      throw new Error(
        `Chave guardada em ${keyPath} é curta demais (mínimo ${API_KEY_MIN_LENGTH} caracteres). ` +
          "Apague o arquivo para gerar uma chave nova no próximo boot.",
      );
    }
    return { apiKey: stored, keyPath };
  }
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      writeFileSync(keyPath, config.apiKey + "\n", { mode: 0o600, flag: "wx" });
      return { apiKey: config.apiKey, keyPath };
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
      const race = readFileSync(keyPath, "utf8").trim();
      if (race.length >= API_KEY_MIN_LENGTH) return { apiKey: race, keyPath };
      if (race !== "") {
        throw new Error(
          `Chave guardada em ${keyPath} é curta demais (mínimo ${API_KEY_MIN_LENGTH} caracteres).`,
          { cause: err },
        );
      }
      unlinkSync(keyPath);
    }
  }
  writeFileSync(keyPath, config.apiKey + "\n", { mode: 0o600, flag: "wx" });
  return { apiKey: config.apiKey, keyPath };
}

export function buildApp(options: BuildAppOptions = {}): BuiltApp {
  const config = options.config ?? loadConfig();
  const tax = loadTaxData(resolveTaxDataPath(config.taxDataPath));
  const db = new CaixaSplitDb(options.inMemoryDb ? ":memory:" : config.dbPath);

  const app = Fastify({
    logger: false,
    bodyLimit: 1_048_576, // 1 MB — A20: limite de payload
    connectionTimeout: 30_000,
    requestTimeout: 30_000,
  }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  // Security headers (A7): CSP restritiva, sem unsafe-inline/unsafe-eval.
  // O painel usa só arquivos estáticos próprios (sem CDN, sem inline).
  void app.register(fastifyHelmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", "data:"],
        connectSrc: ["'self'"],
        fontSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
    // A7: X-Frame-Options DENY (o padrão do Helmet é SAMEORIGIN).
    frameguard: { action: "deny" },
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: { policy: "same-origin" },
    referrerPolicy: { policy: "no-referrer" },
  });

  // OpenAPI 3.1 gerado a partir dos esquemas Zod das rotas.
  void app.register(fastifySwagger, {
    openapi: {
      openapi: "3.1.0",
      info: {
        title: "caixa-split",
        version: "1.0.0",
        description:
          "Simulador de caixa com split payment da reforma tributária (LC 214/2025). " +
          "Mostra dia a dia quanto de caixa a empresa precisa antes do split chegar. " +
          "Simulador informativo, não é consultoria tributária. Confirme com o seu contador.",
      },
      servers: [{ url: `http://localhost:${config.port}`, description: "Local" }],
      components: {
        securitySchemes: {
          apiKey: {
            type: "apiKey",
            name: "X-Api-Key",
            in: "header",
            description: "Chave de API (CAIXA_SPLIT_API_KEY; gerada no primeiro boot se ausente).",
          },
        },
      },
      security: [{ apiKey: [] }],
    },
    transform: jsonSchemaTransform,
  });

  // Painel web (estático, sem build).
  void app.register(fastifyStatic, {
    root: join(__dirname, "panel"),
    prefix: "/panel/",
    decorateReply: false,
  });

  app.get("/", async (_request, reply) => reply.redirect("/panel/"));
  app.get("/openapi.json", async () => app.swagger());

  // Liveness puro: NÃO toca o banco — um health check não pode depender
  // do componente cuja saúde ele verifica (se o SQLite travar, o /health
  // continua respondendo) e não pode fazer acesso a banco sem rate limit
  // (CodeQL js/missing-rate-limiting sinalizava o countSimulations aqui).
  // A contagem de simulações continua em GET /v1/health (autenticado e
  // sob rate limit).
  app.get("/health", async () => ({
    status: "ok",
    taxDataVersion: tax.version,
  }));

  // ---- autenticação: X-Api-Key em tudo sob /v1 (exceto /health) -----------
  // Gap 1.1 (auditoria 12/12): o limitador de falhas por IP roda ANTES da
  // comparação da chave — tentativa errada conta e, estourado o orçamento
  // (20 falhas/janela), o IP recebe 429 sem nem comparar a chave.
  const authFailures = options.disableRateLimit
    ? null
    : createAuthFailureLimiter(20, config.rateLimitWindowMs);
  app.addHook("onRequest", async (request, reply) => {
    if (!request.url.startsWith("/v1/")) return;
    if (request.url === "/v1/health" || request.url.startsWith("/v1/health?")) return;
    const ip = request.ip;
    if (authFailures?.isBlocked(ip)) {
      reply.header("Retry-After", String(Math.ceil(config.rateLimitWindowMs / 1000)));
      throw ApiError.tooManyRequests(
        "Muitas tentativas de autenticação falhas; tente novamente mais tarde",
      );
    }
    const apiKey = request.headers["x-api-key"];
    if (typeof apiKey !== "string" || !apiKeyMatches(apiKey, config.apiKey)) {
      authFailures?.recordFailure(ip);
      throw ApiError.unauthorized();
    }
    authFailures?.recordSuccess(ip);
  });

  // ---- rate limit: tudo sob /v1 (exceto /health), 60/min por chave (B8) --
  // Antes cobria só POST /v1/simulations; GET /v1/simulations[/:id] e
  // GET /v1/tax-rates também acessam o banco/dados e ficavam sem limite
  // (CodeQL js/missing-rate-limiting). /v1/health fica fora: é o endpoint
  // de uptime e já é barato (só uma contagem).
  const allowApi = options.disableRateLimit
    ? () => true
    : createRateLimiter(config.rateLimitMax, config.rateLimitWindowMs);
  app.addHook("onRequest", async (request, reply) => {
    if (!request.url.startsWith("/v1/")) return;
    if (request.url === "/v1/health" || request.url.startsWith("/v1/health?")) return;
    const key = String(request.headers["x-api-key"] ?? "anonymous");
    if (!allowApi(key)) {
      reply.header("Retry-After", "60");
      throw ApiError.tooManyRequests("Limite de 60 requisições por minuto atingido");
    }
  });

  // ---- 404 genérico: nunca ecoar o caminho pedido (A8) --------------------
  app.setNotFoundHandler((_request, reply) => {
    reply.code(404).send({
      error: "not_found",
      message: "Recurso não encontrado",
      statusCode: 404,
    });
  });

  // ---- erros: nunca vazar detalhe interno (A8) ------------------------------
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof ApiError) {
      return reply.code(error.statusCode).send({
        error: error.code,
        message: error.message,
        statusCode: error.statusCode,
      });
    }
    if (hasZodFastifySchemaValidationErrors(error)) {
      const details = error.validation.map((v) => v.message).join("; ");
      return reply.code(400).send({
        error: "validation_error",
        message: `Entrada inválida: ${details}`,
        statusCode: 400,
      });
    }
    // Log interno só com metadados — nunca o corpo da requisição.
    console.error(
      `[caixa-split] erro interno: ${error instanceof Error ? error.message : String(error)}`,
    );
    const maybe = error as { statusCode?: unknown };
    const statusCode =
      typeof maybe.statusCode === "number" && maybe.statusCode >= 400 && maybe.statusCode < 600
        ? maybe.statusCode
        : 500;
    return reply.code(statusCode).send({
      error: "internal_error",
      message: "Erro interno do servidor",
      statusCode,
    });
  });

  void app.register(apiRoutes, { ctx: { db, tax } });

  app.addHook("onClose", async () => {
    db.close();
  });

  return { app, config, db, tax };
}

async function main(): Promise<void> {
  const config = loadConfig();
  const { apiKey, keyPath } = resolveGeneratedApiKey(config);
  const { app, tax } = buildApp({ config: { ...config, apiKey } });
  await app.listen({ host: config.host, port: config.port });
  console.info(`[caixa-split] ouvindo em ${config.host}:${config.port}`);
  console.info("[caixa-split] painel: /panel/ | OpenAPI: /openapi.json | saúde: /health");
  console.info(`[caixa-split] dados tributários: v${tax.version} (data/tax-rates.json)`);
  if (config.apiKeyGenerated && keyPath !== null) {
    // A11 — o VALOR da chave nunca vai para o log; só o caminho do arquivo.
    console.info(
      `[caixa-split] X-Api-Key gerada em ${keyPath} (modo 0600, reutilizada nos próximos boots). Leia o arquivo para obter a chave — ela não é impressa aqui.`,
    );
  }
  console.info(
    "[caixa-split] AVISO: simulador informativo — não é consultoria tributária. Confirme com o seu contador.",
  );
}

const isDirectRun =
  process.argv[1] !== undefined &&
  (import.meta.url.endsWith(process.argv[1]) ||
    process.argv[1].endsWith("server.ts") ||
    process.argv[1].endsWith("server.js"));
if (isDirectRun) {
  main().catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
}
