// Testes antecipatórios (A109): metamórfico + timezone/DST.
import { describe, expect, it } from "vitest";
import { addBusinessDays, addDays, daysBetween, formatDate, parseDate } from "../src/dates";

describe("antecipatorios: metamorfico de datas", () => {
  it("somar e subtrair o mesmo n volta ao dia original (metamorfico)", () => {
    const base = parseDate("2027-08-02")!;
    for (const n of [1, 7, 30, 365]) {
      expect(formatDate(addDays(addDays(base, n), -n))).toBe("2027-08-02");
      expect(daysBetween(base, addDays(base, n))).toBe(n);
    }
  });
  it("addBusinessDays nunca cai em fim de semana (combinatorial)", () => {
    const feriados = new Set<string>();
    for (let n = 0; n <= 14; n += 1) {
      const d = addBusinessDays(parseDate("2027-08-02")!, n, feriados);
      expect([0, 6]).not.toContain(d.getUTCDay());
    }
  });
});

describe("antecipatorios: timezone/DST", () => {
  it("parse/format roundtrip estável em datas de virada de DST", () => {
    for (const s of ["2026-10-18", "2027-02-21", "2027-12-31", "2028-02-29"]) {
      expect(formatDate(parseDate(s)!)).toBe(s);
    }
  });
});
