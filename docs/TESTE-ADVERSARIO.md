# Teste adversário — caixa-split (A21)

> Executado pela suíte `tests/adversarial.test.ts` (vitest). Cada vetor é
> bloqueado com erro tratado — nunca com crash, 500 sem mensagem ou dado
> vazado. Nenhum destes vetores pode devolver 201.

## Vetores cobertos

| # | Vetor | Entrada | Resposta esperada |
|---|---|---|---|
| 1 | Sem chave de API | `POST /v1/simulations` sem `X-Api-Key` | 401; o corpo não vaza a chave |
| 2 | Chave errada | `X-Api-Key: errada` | 401; o corpo não vaza a chave |
| 3 | Payload gigante | Corpo de 1.100.000 caracteres | 400 ou 413 (limite 1 MB) |
| 4 | Vendas demais | 5001 vendas num único POST | 400, sem processamento parcial |
| 5 | Valor fracionário | `amountCents: 1.5` | 400 |
| 6 | Valor extremo | `amountCents: 999999999999999` | 400 |
| 7 | Valor zero | `amountCents: 0` | 400 |
| 8 | Meio inválido | `method: "cartao"` | 400 |
| 9 | Data impossível | `date: "2027-13-40"` | 400 |
| 10 | Campo extra em venda | `reductionPercent: 50` na venda | 400 (schema `.strict()`) |
| 11 | Fase fora do horizonte | `phase: "2099-01"` | 400 |
| 12 | `sales` não é array | `sales: "nao-e-array"` | 400 |
| 13 | Lista vazia | `sales: []` | 400 |
| 14 | Sintético fora de faixa | `days: 366` | 400 |
| 15 | Mix sem somar 1 | `paymentMix` somando 0.9 | 400 |
| 16 | Taxa de crédito inválida | `creditRate: 1.5` | 400 |
| 17 | Caixa inicial negativo | `initialCashCents: -1` | 400 |
| 18 | Campo extra raiz | `extra: "injetado"` na venda | 400 |
| 19 | CSV gigante | CSV com 6000 linhas | 400 |
| 20 | Corpo não-objeto | `null`, `"string"`, `42` | 400 |
| 21 | Injeção SQL no `phase` | `2027-08'; DROP TABLE simulations; --` | 400; o banco continua íntegro (`/health` 200) |
| 22 | XSS no `method` | `<script>alert(1)</script>` | 400 |
| 23 | Path traversal na data | `../../etc/passwd` | 400 |
| 24 | Injeção SQL no CSV | `' OR '1'='1` no meio de pagamento | 400 |
| 25 | ID inexistente | `GET /v1/simulations/00000000-…` | 404 |
| 26 | Path traversal no ID | `GET /v1/simulations/../../etc/passwd` | 400 ou 404; corpo não contém `root:` nem `passwd` |
| 27 | Paginação fora de faixa | `?limit=100000` | 400 |
| 28 | Rajada (rate limit) | 70 POSTs seguidos | 429 com `Retry-After` (limite 60/min) |

## Regra de execução

- O teste de rate limit (28) consome a janela inteira e roda por último.
- Erros de validação nunca devolvem `stack`, `node_modules` ou `Error:`
  no corpo (verificado no vetor de tipos errados).
- Rodar com `npm test` (a suíte inteira: 38 testes, incluindo estes 28
  vetores, todos verdes em 08/12/2026).
