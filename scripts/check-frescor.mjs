// check-frescor.mjs — elevação onda 2: alíquotas versionadas vencem.
// updatedAt de data/tax-rates.json com mais de 180 dias (ou futuro) falha:
// revisar na fonte oficial e atualizar o arquivo, nunca exibir velho.
import { readFileSync } from "node:fs";
const tax = JSON.parse(readFileSync(new URL("../data/tax-rates.json", import.meta.url), "utf8"));
const idadeDias = (Date.now() - Date.parse(tax.updatedAt)) / 86400000;
console.log(`tax-rates v${tax.version} updatedAt=${tax.updatedAt} idade=${idadeDias.toFixed(0)}d (limite 180d)`);
if (!(idadeDias >= 0 && idadeDias <= 180)) { console.error("FRESCOR VENCIDO: revisar alíquotas na fonte oficial."); process.exit(1); }
console.log("OK: dados dentro da validade de revisão.");
