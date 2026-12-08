// Testes de propriedade (fast-check): invariantes do motor de simulação.
// Entradas aleatórias válidas nunca podem quebrar uma invariante contábil.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  simulate,
  type SaleInput,
  type SimulationParams,
} from "../src/engine.js";
import { loadTaxData } from "../src/tax-data.js";

const tax = loadTaxData("data/tax-rates.json");

const METHODS: SaleInput["method"][] = [
  "pix-chave",
  "pix-qr-estatico",
  "ted",
  "tef",
  "boleto",
  "pix-dinamico",
  "pix-automatico",
];

const saleArb = fc.record({
  date: fc.integer({ min: 1, max: 28 }).map((d) => `2027-08-${String(d).padStart(2, "0")}`),
  amountCents: fc.integer({ min: 1, max: 10_000_000 }),
  method: fc.constantFrom(...METHODS),
  reductionPercent: fc.constantFrom(0, 30, 60) as fc.Arbitrary<0 | 30 | 60>,
});

const paramsArb = fc.record({
  phase: fc.constantFrom("2027-08", "2027-10"),
  taxDueDay: fc.integer({ min: 1, max: 28 }),
  creditRate: fc.integer({ min: 0, max: 90 }).map((n) => n / 100),
  initialCashCents: fc.integer({ min: 0, max: 1_000_000 }),
});

describe("propriedades do motor de simulação", () => {
  it("invariantes contábeis valem para qualquer entrada válida", () => {
    fc.assert(
      fc.property(fc.array(saleArb, { minLength: 1, maxLength: 20 }), paramsArb, (sales, params) => {
        const result = simulate(sales, params as SimulationParams, tax);
        const gross = sales.reduce((acc, s) => acc + s.amountCents, 0);

        // 1. O bruto é a soma das vendas; a contagem confere.
        expect(result.grossCents).toBe(gross);
        expect(result.salesCount).toBe(sales.length);

        // 2. O imposto retido nunca passa do bruto (alíquota ≤ 11,3%).
        expect(result.totalWithheldCents).toBeGreaterThanOrEqual(0);
        expect(result.totalWithheldCents).toBeLessThanOrEqual(gross);

        // 3. Com crédito, o devido é menor ou igual ao retido; o reembolso
        //    é a diferença (arredondamento por mês: tolerância de 1 centavo
        //    por mês com movimento).
        expect(result.totalTaxDueCents).toBeLessThanOrEqual(result.totalWithheldCents);
        expect(result.totalRefundedCents).toBeGreaterThanOrEqual(0);
        expect(result.totalRefundedCents).toBeLessThanOrEqual(result.totalWithheldCents);
        expect(
          Math.abs(
            result.totalWithheldCents - result.totalTaxDueCents - result.totalRefundedCents,
          ),
        ).toBeLessThanOrEqual(Math.max(1, result.monthly.length));

        // 4. O gap diário é a diferença dos saldos; o pico é o máximo.
        for (const day of result.daily) {
          expect(day.gapCents).toBe(day.balanceNoSplitCents - day.balanceSplitCents);
          expect(day.gapCents).toBeGreaterThanOrEqual(0);
        }
        expect(result.peakGapCents).toBe(
          result.daily.reduce((m, d) => Math.max(m, d.gapCents), 0),
        );
        expect(result.finalGapCents).toBe(
          result.finalBalanceNoSplitCents - result.finalBalanceSplitCents,
        );

        // 5. A soma mensal do bruto confere com o total.
        expect(result.monthly.reduce((acc, m) => acc + m.grossCents, 0)).toBe(gross);
      }),
      { numRuns: 200 },
    );
  });

  it("o motor é determinístico: mesma entrada, mesmo resultado", () => {
    fc.assert(
      fc.property(fc.array(saleArb, { minLength: 1, maxLength: 20 }), paramsArb, (sales, params) => {
        const a = simulate(sales, params as SimulationParams, tax);
        const b = simulate(sales, params as SimulationParams, tax);
        expect(a).toEqual(b);
      }),
      { numRuns: 50 },
    );
  });
});
