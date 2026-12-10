// A46 — fuzzing do parser de CSV de vendas (fast-check) (baseline v2.9).
//
// O alvo é `parseSalesCsv` (src/csv.ts): lê o CSV que o usuário envia
// (entrada não confiável — upload de arquivo). O fuzzer exige que ele
// NUNCA lance exceção e sempre devolva `{ sales, errors }`, com cada venda
// dentro das faixas documentadas (data 2027–2033, valor 100–10^12, meio
// válido). Linhas com forma válida têm que ser aceitas.
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { parseSalesCsv } from '../src/csv';

const RUNS = Number(process.env.FUZZ_RUNS ?? 1000);

const METHODS = [
  'pix-chave',
  'pix-qr-estatico',
  'ted',
  'tef',
  'boleto',
  'pix-dinamico',
  'pix-automatico',
] as const;

const validRowArb = fc.record({
  date: fc
    .tuple(
      fc.integer({ min: 2027, max: 2033 }),
      fc.integer({ min: 1, max: 12 }),
      fc.integer({ min: 1, max: 28 }),
    )
    .map(([y, m, d]) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`),
  amountCents: fc.integer({ min: 100, max: 1_000_000_000 }),
  method: fc.constantFrom(...METHODS),
  reductionPercent: fc.constantFrom(0, 30, 60),
});

function assertInvariants(result: ReturnType<typeof parseSalesCsv>): void {
  expect(Array.isArray(result.sales)).toBe(true);
  expect(Array.isArray(result.errors)).toBe(true);
  for (const sale of result.sales) {
    expect(sale.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(sale.date >= '2027-01-01' && sale.date <= '2033-12-31').toBe(true);
    expect(Number.isInteger(sale.amountCents)).toBe(true);
    expect(sale.amountCents).toBeGreaterThanOrEqual(100);
    expect(sale.amountCents).toBeLessThanOrEqual(1_000_000_000_000);
    expect(METHODS).toContain(sale.method);
    expect([0, 30, 60]).toContain(sale.reductionPercent);
  }
}

describe('fuzz: parseSalesCsv', () => {
  it('nunca lança exceção em texto arbitrário', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 2000 }), (raw) => {
        assertInvariants(parseSalesCsv(raw));
      }),
      { numRuns: RUNS },
    );
  });

  it('aceita CSVs com linhas válidas', () => {
    fc.assert(
      fc.property(fc.array(validRowArb, { minLength: 1, maxLength: 10 }), (rows) => {
        const text = [
          'data,valor_centavos,meio_pagamento,reducao_percentual',
          ...rows.map(
            (r) => `${r.date},${r.amountCents},${r.method},${r.reductionPercent}`,
          ),
        ].join('\n');
        const result = parseSalesCsv(text);
        assertInvariants(result);
        expect(result.sales).toHaveLength(rows.length);
        expect(result.errors).toHaveLength(0);
      }),
      { numRuns: RUNS },
    );
  });
});
