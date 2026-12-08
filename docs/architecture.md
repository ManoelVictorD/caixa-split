# Arquitetura — caixa-split

> Método em 4 passos do system-design-primer (donnemartin/system-design-primer, arsenal): requisitos → escala → APIs/modelo de dados → componentes. Referências de segurança: OWASP CheatSheetSeries (autenticação, XSS, SQL injection, logging, CSP) e how-to-secure-anything (modelagem de ameaças) — ver `THREAT-MODEL.md`.

## Decisões (ADRs)

### ADR-1 — Monólito modular (não microsserviços)
Um único processo Fastify com módulos separados (motor, rotas, persistência, painel). O produto é uma API + painel para um único domínio (simulação de caixa); microsserviços seriam sobre-engenharia sem nenhum usuário ainda.

### ADR-2 — Motor puro, sem I/O
`engine.ts` é função pura: recebe vendas + parâmetros + dados tributários e devolve o resultado. Sem banco, sem rede, sem relógio — por isso é testável em milissegundos e o mesmo motor serve à API e a futuros CLIs.

### ADR-3 — Alíquotas como dados versionados, nunca no código
`data/tax-rates.json` (schema validado por Zod em `tax-data.ts`) carrega alíquotas, fases, meios de pagamento, prazos de liquidação e feriados. A lei muda — o arquivo muda, o código não. A versão dos dados vai em toda resposta (`taxDataVersion`) e em `GET /v1/tax-rates`.

### ADR-4 — Dinheiro em centavos inteiros
Nenhum float em valores de R$. Arredondamento por venda (`Math.round`) — documentado como premissa; o arredondamento por operação é o que o PSP faz na retenção.

### ADR-5 — SQLite local, append-only
Simulações nunca são editadas nem apagadas pela API. A razão de vendas não é persistida (só o resumo agregado) — privacidade por desenho e LGPD N/A.

### ADR-6 — Idempotência por chave
`Idempotency-Key` + hash SHA-256 do corpo: repetir a mesma chave com o mesmo corpo devolve a simulação original (200 + `X-Idempotent-Replay: true`). Chave com corpo diferente é tratada como nova simulação (a chave só vale para o corpo que a criou).

### ADR-7 — Painel sem build e sem CDN
HTML/CSS/JS estáticos servidos pela API, sem dependência externa — por isso a CSP pode ser restritiva (`default-src 'self'`, sem `unsafe-inline`) e não há SRI para gerenciar.

## Fluxo de uma simulação

1. `POST /v1/simulations` → auth (`X-Api-Key`) → rate limit → validação Zod (1 fonte de vendas: `sales`, `synthetic` ou `csv`).
2. CSV é parseado por `csv.ts` (erros por linha, máx. 50 listados); sintético é gerado por PRNG com seed (`mulberry32` — determinístico).
3. `engine.simulate()` enriquece cada venda (imposto, liquidação em dias úteis, aplica/não-aplica split por fase e meio), agrega por mês de competência (imposto devido + excedente + data de devolução) e constrói a série diária.
4. Resultado persistido (resumo + JSON completo) e devolvido com 201.

## Modelo de dados (SQLite)

- `simulations`: id (UUID), phase, tax_data_version, sales_count, gross_cents, peak_gap_cents, peak_gap_date, final_gap_cents, total_withheld_cents, total_refunded_cents, result_json, created_at.
- `idempotency`: key, body_hash, simulation_id (FK), created_at.

## Limites

- Máx. 5000 vendas por simulação; janela sintética máx. 365 dias; datas 2027–2033; payload 1 MB; CSV 200 KB.
- Série diária: 1 ponto por dia do primeiro evento ao último (vencimento/devolução) — no máx. ~410 pontos.

## Validação da dor (seção 8 de conhecimento-engenharia.md)

Ver README ("A dor (validada — 6 perguntas)"): quem paga, qual dor, o que usam hoje, quanto vale, por que agora, por que este projeto. Conclusão: dor real, sem concorrente direto (calculadoras mostram o imposto; nenhuma simula o caixa com split).
