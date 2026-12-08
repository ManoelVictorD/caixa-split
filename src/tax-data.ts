import { readFileSync } from "node:fs";
import { z } from "zod";

export const TaxDataSchema = z.object({
  version: z.string().min(1).max(32),
  updatedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  source: z.string().max(2000),
  disclaimer: z.string().max(500),
  rates: z.object({
    cbs2027: z.number().min(0).max(1),
    ibs2027: z.number().min(0).max(1),
    test2026: z.object({ cbs: z.number().min(0).max(1), ibs: z.number().min(0).max(1) }),
  }),
  reductions: z.record(z.string(), z.number().min(0).max(1)),
  phases: z.record(
    z.string(),
    z.object({
      label: z.string().min(1).max(200),
      startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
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
  holidays2027: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(40),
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
