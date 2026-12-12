import { readFileSync } from "node:fs";
import { z } from "zod";

/** Data real (round-trip): "2027-02-30" não pode rolar para março (gap 1.4). */
const realDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const d = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
  }, "data inexistente no calendário");

export const TaxDataSchema = z.object({
  version: z.string().min(1).max(32),
  updatedAt: realDate,
  source: z.string().max(2000),
  disclaimer: z.string().max(500),
  rates: z
    .object({
      cbs2027: z.number().min(0).max(1),
      ibs2027: z.number().min(0).max(1),
      test2026: z.object({ cbs: z.number().min(0).max(1), ibs: z.number().min(0).max(1) }),
    })
    // Coerência (gap 1.4): CBS+IBS não podem passar de 100% da venda —
    // senão a retenção supera a venda e o líquido fica negativo.
    .refine((r) => r.cbs2027 + r.ibs2027 <= 1, "cbs2027 + ibs2027 não pode passar de 1")
    .refine((r) => r.test2026.cbs + r.test2026.ibs <= 1, "test2026 cbs + ibs não pode passar de 1"),
  reductions: z.record(z.string(), z.number().min(0).max(1)),
  phases: z.record(
    z.string(),
    z.object({
      label: z.string().min(1).max(200),
      startDate: realDate,
      scope: z.string().max(200),
      mandatory: z.boolean(),
      methods: z.array(z.string().min(1)).min(1).max(20),
    }),
  ),
  methods: z.record(
    z.string(),
    z.object({
      label: z.string().min(1).max(120),
      settlementBusinessDays: z.number().int().min(0).max(10),
      description: z.string().max(500),
    }),
  ),
  taxDueDay: z.number().int().min(1).max(28),
  refundBusinessDays: z.number().int().min(0).max(10),
  holidays2027: z.array(realDate).max(40),
  notes: z.array(z.string().max(1000)).max(20),
});

export type TaxData = z.infer<typeof TaxDataSchema>;

export function loadTaxData(path: string): TaxData {
  const raw = readFileSync(path, "utf-8");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    throw new Error(`Arquivo de alíquotas inválido (JSON malformado): ${path}`);
  }
  const result = TaxDataSchema.safeParse(parsed);
  if (!result.success) {
    throw new Error(`Arquivo de alíquotas inválido: ${result.error.issues.map((i) => i.message).join("; ")}`);
  }
  return result.data;
}
