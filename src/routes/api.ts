import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { parseSalesCsv } from "../csv.js";
import { type CaixaSplitDb, hashBody } from "../db.js";
import { generateSyntheticSales, simulate, type SimulationResult } from "../engine.js";
import { ApiError } from "../errors.js";
import {
  CreateSimulationSchema,
  ListQuerySchema,
  SimulationIdSchema,
} from "../schemas.js";
import type { TaxData } from "../tax-data.js";

export interface ApiContext {
  db: CaixaSplitDb;
  tax: TaxData;
}

function publicSummary(result: SimulationResult) {
  const { daily, ...rest } = result;
  return { ...rest, dailyPoints: daily.length };
}

export function apiRoutes(app: FastifyInstance, ctx: { ctx: ApiContext }): void {
  const typed = app.withTypeProvider<ZodTypeProvider>();
  const { db, tax } = ctx.ctx;

  typed.get(
    "/v1/health",
    {
      schema: {
        tags: ["sistema"],
        summary: "Saúde do serviço",
        response: {
          200: z.object({
            status: z.string(),
            taxDataVersion: z.string(),
            simulations: z.number(),
          }),
        },
      },
    },
    async () => ({
      status: "ok",
      taxDataVersion: tax.version,
      simulations: db.countSimulations(),
    }),
  );

  typed.get(
    "/v1/tax-rates",
    {
      schema: {
        tags: ["referência"],
        summary: "Alíquotas, fases e meios de pagamento (dados versionados)",
        description:
          "Dados de referência da reforma tributária usados pela simulação. Editáveis em data/tax-rates.json — nunca fixos no código.",
        response: { 200: z.looseObject({}) },
      },
    },
    async () => tax,
  );

  typed.post(
    "/v1/simulations",
    {
      schema: {
        tags: ["simulações"],
        summary: "Simular o caixa com/sem split payment",
        description:
          "Envie a razão de vendas (sales, synthetic ou csv) e receba a simulação dia a dia. Header opcional Idempotency-Key: repetir a mesma chave com o mesmo corpo devolve a mesma simulação, sem reprocessar.",
        body: CreateSimulationSchema,
        response: {
          201: z.looseObject({}),
          200: z.looseObject({}),
        },
      },
    },
    async (request, reply) => {
      const body = request.body;
      const idemKey = request.headers["idempotency-key"];
      const bodyHash = hashBody(body);
      if (typeof idemKey === "string" && idemKey.length > 0 && idemKey.length <= 128) {
        const existing = db.findIdempotent(idemKey, bodyHash);
        if (existing) {
          const row = db.getSimulation(existing);
          if (row) {
            reply.header("X-Idempotent-Replay", "true");
            return reply.code(200).send(JSON.parse(row.result_json) as Record<string, unknown>);
          }
        }
      }

      let sales;
      if (body.sales) {
        sales = body.sales;
      } else if (body.synthetic) {
        sales = generateSyntheticSales(body.synthetic);
      } else if (body.csv) {
        const parsed = parseSalesCsv(body.csv);
        if (parsed.errors.length > 0) {
          throw new ApiError(
            400,
            "csv_invalid",
            `CSV inválido: ${parsed.errors.slice(0, 5).join(" | ")}`,
          );
        }
        if (parsed.sales.length === 0) {
          throw new ApiError(400, "csv_invalid", "CSV sem nenhuma venda válida");
        }
        sales = parsed.sales;
      } else {
        throw new ApiError(400, "bad_request", "Fonte de vendas ausente");
      }

      let result: SimulationResult;
      try {
        result = simulate(
          sales,
          {
            phase: body.phase,
            taxDueDay: body.taxDueDay,
            creditRate: body.creditRate,
            initialCashCents: body.initialCashCents,
          },
          tax,
        );
      } catch (err) {
        throw new ApiError(400, "simulation_error", err instanceof Error ? err.message : "Falha na simulação");
      }

      const id = randomUUID();
      db.insertSimulation({
        id,
        phase: result.phase,
        tax_data_version: result.taxDataVersion,
        sales_count: result.salesCount,
        gross_cents: result.grossCents,
        peak_gap_cents: result.peakGapCents,
        peak_gap_date: result.peakGapDate,
        final_gap_cents: result.finalGapCents,
        total_withheld_cents: result.totalWithheldCents,
        total_refunded_cents: result.totalRefundedCents,
        result_json: JSON.stringify({ id, ...result }),
      });
      if (typeof idemKey === "string" && idemKey.length > 0 && idemKey.length <= 128) {
        db.saveIdempotent(idemKey, bodyHash, id);
      }
      return reply.code(201).send({ id, ...result });
    },
  );

  typed.get(
    "/v1/simulations/:id",
    {
      schema: {
        tags: ["simulações"],
        summary: "Buscar uma simulação pelo id",
        params: SimulationIdSchema,
      },
    },
    async (request) => {
      const row = db.getSimulation(request.params.id);
      if (!row) throw ApiError.notFound("Simulação não encontrada");
      return JSON.parse(row.result_json) as Record<string, unknown>;
    },
  );

  typed.get(
    "/v1/simulations",
    {
      schema: {
        tags: ["simulações"],
        summary: "Listar simulações (resumo, sem a série diária)",
        querystring: ListQuerySchema,
      },
    },
    async (request) => {
      const rows = db.listSimulations(request.query.limit, request.query.offset);
      return {
        total: db.countSimulations(),
        limit: request.query.limit,
        offset: request.query.offset,
        items: rows.map((row) => publicSummary(JSON.parse(row.result_json) as SimulationResult & { id: string })),
      };
    },
  );
}
