// ESP-14 (2026-12-25): tabela de decisao da cobertura de metodo por
// fase do split payment. Condicoes: fase conhecida ou desconhecida e
// metodo coberto ou nao coberto na fase. Colunas viaveis: metodo
// coberto retendo, metodo nao coberto sem retencao, fase desconhecida
// recusada. Cobertura: 3 de 3. Os dados vem de data/tax-rates.json,
// os mesmos da suite existente.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { simulate } from "../src/engine.js";

const tax = JSON.parse(readFileSync("data/tax-rates.json", "utf8"));
const faseId = Object.keys(tax.phases)[0];
const fase = tax.phases[faseId];
const venda = (method: string) => [{
  date: fase.startDate, method, amountCents: 100_000,
}];

describe("tabela de decisao: simulate por fase e metodo", () => {
  it("metodo coberto na fase sofre retencao do split", () => {
    const r = simulate(venda(fase.methods[0]) as never,
      { phase: faseId, taxDueDay: 25, creditRate: 0, initialCashCents: 0 } as never, tax);
    expect(r.totalWithheldCents).toBeGreaterThan(0);
  });
  it("fase desconhecida e recusada, nunca simulada no escuro", () => {
    expect(() => simulate(venda(fase.methods[0]) as never,
      { phase: "fase-que-nao-existe", taxDueDay: 25, creditRate: 0, initialCashCents: 0 } as never, tax)).toThrow();
  });
  it("metodo fora da fase nao inventa retencao maior que a do coberto", () => {
    const todos = Object.keys(tax.methods);
    const fora = todos.find((m) => !fase.methods.includes(m));
    if (!fora) return; // fase cobre todos: coluna inviavel declarada
    const rFora = simulate(venda(fora) as never, { phase: faseId, taxDueDay: 25, creditRate: 0, initialCashCents: 0 } as never, tax);
    const rDentro = simulate(venda(fase.methods[0]) as never,
      { phase: faseId, taxDueDay: 25, creditRate: 0, initialCashCents: 0 } as never, tax);
    expect(rFora.totalWithheldCents).toBe(0);
    expect(rDentro.totalWithheldCents).toBeGreaterThan(0);
  });
});
