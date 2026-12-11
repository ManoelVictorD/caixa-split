import { describe, expect, it } from "vitest";
import { parseSalesCsv } from "../src/csv.js";

describe("parser de CSV", () => {
  it("aceita vírgula e ponto-e-vírgula, com redução opcional", () => {
    const csv = [
      "data,valor_centavos,meio_pagamento,reducao_percentual",
      "2027-08-02,150000,pix-chave,0",
      "2027-08-03,42000,ted,30",
    ].join("\n");
    const { sales, errors } = parseSalesCsv(csv);
    expect(errors).toEqual([]);
    expect(sales).toHaveLength(2);
    expect(sales[1]?.reductionPercent).toBe(30);
  });

  it("aceita cabeçalho com ; e aliases em inglês", () => {
    const csv = "date;amount_cents;payment_method\n2027-08-02;100000;boleto";
    const { sales, errors } = parseSalesCsv(csv);
    expect(errors).toEqual([]);
    expect(sales[0]?.method).toBe("boleto");
  });

  it("lista erros por linha sem quebrar", () => {
    const csv = [
      "data,valor_centavos,meio_pagamento",
      "2027-08-02,150000,pix-chave",
      "02/08/2027,100000,pix-chave",
      "2027-08-03,abc,ted",
      "2027-08-03,5000,cartao",
      "2026-12-31,5000,ted",
    ].join("\n");
    const { sales, errors } = parseSalesCsv(csv);
    expect(sales).toHaveLength(1);
    expect(errors).toHaveLength(4);
    expect(errors[0]).toContain("Linha 3");
    expect(errors[1]).toContain("Linha 4");
    expect(errors[2]).toContain("Linha 5");
    expect(errors[3]).toContain("Linha 6");
  });

  it("rejeita data inexistente (2027-02-30, mês 13) — A21 11/12/2026", () => {
    // `new Date("2027-02-30T00:00:00Z")` rola para 2027-03-02 sem ser NaN;
    // sem o round-trip a data inexistente entrava como venda válida.
    const csv = [
      "data,valor_centavos,meio_pagamento",
      "2027-02-30,150000,pix-chave",
      "2027-13-01,150000,pix-chave",
      "2027-02-28,150000,pix-chave",
    ].join("\n");
    const { sales, errors } = parseSalesCsv(csv);
    expect(sales).toHaveLength(1);
    expect(sales[0]?.date).toBe("2027-02-28");
    expect(errors).toHaveLength(2);
    expect(errors.join(" ")).toMatch(/data inválida/);
  });

  it("rejeita CSV vazio, sem cabeçalho obrigatório e com mais de 5000 linhas", () => {
    expect(parseSalesCsv("").errors).toContain("CSV vazio");
    expect(parseSalesCsv("foo,bar\n1,2").errors.length).toBeGreaterThan(0);
    const big = ["data,valor_centavos,meio_pagamento", ...Array.from({ length: 5001 }, () => "2027-08-02,1000,pix-chave")].join("\n");
    expect(parseSalesCsv(big).errors[0]).toContain("5000");
  });

  it("rejeita célula com fórmula (injeção de CSV)", () => {
    const csv = [
      "data,valor_centavos,meio_pagamento",
      "2027-08-02,150000,pix-chave",
      "2027-08-03,=1+1,ted",
      "2027-08-04,5000,@SUM(A1:A2)",
    ].join("\n");
    const { sales, errors } = parseSalesCsv(csv);
    expect(sales).toHaveLength(1);
    expect(errors).toHaveLength(2);
    expect(errors[0]).toContain("fórmula");
    expect(errors[1]).toContain("fórmula");
  });

  it("ignora BOM e linhas em branco", () => {
    const csv = "\uFEFFdata,valor_centavos,meio_pagamento\n\n2027-08-02,100000,pix-chave\n";
    const { sales, errors } = parseSalesCsv(csv);
    expect(errors).toEqual([]);
    expect(sales).toHaveLength(1);
  });

  it("cabeçalho __proto__/constructor não polui o protótipo (A21)", () => {
    const csv = [
      "data,valor_centavos,meio_pagamento,__proto__,constructor",
      "2027-08-02,100000,pix-chave,poluido,poluido",
    ].join("\n");
    const { sales, errors } = parseSalesCsv(csv);
    expect(errors).toEqual([]);
    expect(sales).toHaveLength(1);
    expect(sales[0]?.method).toBe("pix-chave");
    expect(({} as Record<string, unknown>)["poluido"]).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call({}, "poluido")).toBe(false);
  });
});
