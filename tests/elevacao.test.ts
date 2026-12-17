// elevacao.test.ts — onda 2 (16/12/2026): innerHTML fora do painel,
// frescor das alíquotas, snapshot do núcleo e performance do motor.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { generateSyntheticSales, simulate } from "../src/engine.js";
import { loadTaxData } from "../src/tax-data.js";

const tax = loadTaxData("data/tax-rates.json");

describe("elevação onda 2", () => {
  it("painel sem innerHTML (DOM/textContent apenas)", () => {
    const app = readFileSync("src/panel/app.js", "utf8");
    expect(app).not.toContain("innerHTML");
  });
  it("frescor: alíquotas revisadas há no máximo 180 dias", () => {
    const idade = (Date.now() - Date.parse(tax.updatedAt)) / 86400000;
    expect(idade).toBeGreaterThanOrEqual(0);
    expect(idade).toBeLessThanOrEqual(180);
  });
  it("snapshot determinístico do núcleo", () => {
    const res = simulate(
      [{ date: "2027-08-02", amountCents: 100_000, method: "pix-chave", reductionPercent: 0 }],
      { phase: "2027-08", taxDueDay: 25, creditRate: 0, initialCashCents: 0 }, tax);
    expect({ retido: res.totalWithheldCents, devido: res.totalTaxDueCents,
      gap: res.peakGapCents, gapData: res.peakGapDate }).toMatchSnapshot();
  });
  it("teto de vendas sintéticas barra explosão (mata mutante)", () => {
    expect(() => generateSyntheticSales({ days: 365, dailySalesAvg: 100, avgSaleCents: 1000,
      startDate: "2027-08-02", seed: "x", paymentMix: { "pix-chave": 1 } })).toThrow(/5000/);
  });
  it("performance: 200 simulações bem abaixo de 2s", () => {
    const t0 = performance.now();
    for (let i = 0; i < 200; i++) simulate(
      [{ date: "2027-08-02", amountCents: 100_000, method: "pix-chave", reductionPercent: 0 }],
      { phase: "2027-08", taxDueDay: 25, creditRate: 0, initialCashCents: 0 }, tax);
    expect(performance.now() - t0).toBeLessThan(2000);
  });
});

describe("auditoria especializada 17/12/2026 — regressões reais", () => {
  it("resultados ocultos antes de rodar (.results display flex vencia o hidden)", () => {
    const css = readFileSync("src/panel/styles.css", "utf8");
    expect(css).toContain(".results[hidden]");
  });
  it("canvas mensal responsivo (overflow de 181px no tablet)", () => {
    const css = readFileSync("src/panel/styles.css", "utf8");
    expect(css).toContain("#monthlyChart");
  });
  it("região rolável da tabela focável por teclado (axe serious)", () => {
    const html = readFileSync("src/panel/index.html", "utf8");
    expect(html).toContain('class="table-wrap" tabindex="0"');
  });
  it("AUD-09 cético 17/12: select da fase sem corte de rótulo (campo largo + opção curta)", () => {
    const html = readFileSync("src/panel/index.html", "utf8");
    const css = readFileSync("src/panel/styles.css", "utf8");
    expect(html).toContain('class="field field-wide"');
    expect(css).toContain(".field-wide { grid-column: 1 / -1; }");
    for (const m of html.matchAll(/<option value="2027-\d+">([^<]+)<\/option>/g)) {
      expect(m[1].length, m[1]).toBeLessThanOrEqual(38);
    }
  });
});
