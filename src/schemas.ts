import { z } from "zod";

/**
 * Esquemas Zod v4 — fonte única de verdade para validação, tipos e OpenAPI.
 * Dinheiro sempre em centavos inteiros. Nenhum float em valores de R$.
 * Limites: no máximo 5000 vendas por simulação; janela máxima de 365 dias.
 */

export const PaymentMethodSchema = z.enum([
  "pix-chave",
  "pix-qr-estatico",
  "ted",
  "tef",
  "boleto",
  "pix-dinamico",
  "pix-automatico",
]);

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "data deve ser YYYY-MM-DD")
  .refine((v) => {
    const d = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
  }, "data inválida")
  .refine((v) => v >= "2027-01-01" && v <= "2033-12-31", "data fora do intervalo 2027–2033");

export const SaleSchema = z
  .object({
    date: isoDate.describe("Data da venda (YYYY-MM-DD)"),
    amountCents: z
      .int("amountCents deve ser um inteiro (centavos)")
      .min(100, "amountCents mínimo é 100 (R$ 1,00)")
      .max(1_000_000_000_000, "amountCents excede o máximo permitido"),
    method: PaymentMethodSchema,
    reductionPercent: z.union([z.literal(0), z.literal(30), z.literal(60)]).optional().default(0),
  })
  .strict();

export const SyntheticSchema = z
  .object({
    startDate: isoDate,
    days: z.int().min(1).max(365),
    dailySalesAvg: z.number().min(0.5).max(500),
    avgSaleCents: z.int().min(100).max(1_000_000_000),
    paymentMix: z
      .record(z.string(), z.number().min(0).max(1))
      .refine((mix) => {
        const keys = Object.keys(mix);
        const total = Object.values(mix).reduce((s, v) => s + v, 0);
        return keys.length >= 1 && keys.length <= 7 && total > 0.99 && total < 1.01;
      }, "paymentMix deve somar 1,0 e conter só meios válidos")
      .refine((mix) =>
        Object.keys(mix).every((k) => PaymentMethodSchema.safeParse(k).success),
      "paymentMix contém meio de pagamento inválido"),
    seed: z.string().trim().min(1).max(64).default("caixa-split"),
  })
  .strict()
  // Gap 1.2 (auditoria 12/12): o teto declarado é 5.000 vendas, mas
  // days=365 × dailySalesAvg=500 gerava até ~273 mil (contagem diária até
  // 1,5× a média). O pior caso tem que caber no teto.
  .refine(
    (v) => v.days * Math.max(1, Math.round(v.dailySalesAvg * 1.5)) <= 5000,
    "synthetic excede o teto de 5000 vendas por simulação (reduza days ou dailySalesAvg)",
  );

export const CreateSimulationSchema = z
  .object({
    phase: z.enum(["2027-08", "2027-10"]).describe("Fase do split payment"),
    taxDueDay: z.int().min(1).max(28).optional().default(25),
    creditRate: z.number().min(0).max(0.9).optional().default(0),
    initialCashCents: z.int().min(0).max(1_000_000_000_000).optional().default(0),
    sales: z.array(SaleSchema).min(1).max(5000).optional(),
    synthetic: SyntheticSchema.optional(),
    csv: z.string().max(200_000, "CSV com no máximo 200 KB").optional(),
  })
  .strict()
  .refine(
    (v) => [v.sales, v.synthetic, v.csv].filter((x) => x !== undefined).length === 1,
    "Informe exatamente UMA fonte de vendas: sales, synthetic ou csv",
  );

export const SimulationIdSchema = z.object({
  id: z.string().regex(/^[a-z0-9]{8}-[a-z0-9-]+$/, "id inválido").max(64),
});

export const ListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  offset: z.coerce.number().int().min(0).max(100000).optional().default(0),
});
