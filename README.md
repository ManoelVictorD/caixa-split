# caixa-split — Simulador de caixa com split payment

> **Simulador informativo — não é consultoria tributária. Confirme com o seu contador.**

O split payment (LC 214/2025, arts. 31 a 35) tira o imposto do caixa **no dia do pagamento**: a partir de 02/08/2027 (facultativo, B2B), o PSP retém IBS e CBS na liquidação e o vendedor recebe só o líquido. Acaba o "empréstimo" do imposto até o vencimento da guia — e ninguém enxerga esse rombo dia a dia.

O **caixa-split** é o único simulador de caixa com split payment: você envia a razão de vendas (JSON/CSV) ou gera uma razão sintética, e ele mostra, dia a dia, quanto de caixa some com o split, qual o gap de capital de giro, quanto volta de excedente e o impacto mês a mês — antes de 2027 chegar.

## Captura de tela

![Captura de tela da interface do projeto](tests/visual-baselines/desktop.png)

## A dor (validada — 6 perguntas)

1. **Quem paga?** Empresas B2B do regime regular (Lucro Real/Presumido) e contadores/ERPs que atendem essas empresas.
2. **Qual dor?** O imposto deixa de passar pelo caixa no dia do pagamento; a empresa só descobre o rombo quando o caixa aperta — tarde demais para negociar capital de giro.
3. **O que usam hoje?** Calculadoras de imposto (mostram o imposto por operação) e planilhas manuais. Nenhuma simula o caixa com split, dia a dia, por meio de pagamento e fase.
4. **Quanto vale resolver?** O gap de capital de giro é o valor exato que a empresa precisa ter em caixa (ou em limite) para atravessar o período — saber isso antes de agosto/2027 vale o custo de uma linha de crédito negociada com calma, não na urgência.
5. **Por que agora?** O split entra em 02/08/2027 e amplia em 04/10/2027; os testes de integração PSP × plataforma pública começaram em 15/10/2026. Quem planejar em 2026 chega pronto.
6. **Por que este projeto?** É o único simulador de caixa com split — por meio de pagamento, por fase, com devolução de excedente e dados para gráfico.

## Como funciona

```
razão de vendas (JSON/CSV/sintética)
        │
        ▼
  motor de simulação ──► série diária (saldo com/sem split)
        │                    gap de capital de giro (pico + data)
        │                    imposto retido, devido e devolvido
        ▼                    impacto mês a mês
  API REST + painel web (gráfico dia a dia)
```

**Modelo (premissas documentadas e editáveis em `data/tax-rates.json`):**

| Item | Regra |
|---|---|
| Alíquota | CBS 11,2% + IBS 0,1% = **11,3%** sobre o valor bruto, com redução por venda (0/30/60%) |
| Fase 1 — 02/08/2027 | Facultativo, B2B: Pix com chave, Pix QR estático, TED, TEF |
| Fase 2 — 04/10/2027 | Ampliação: + boleto, Pix QR dinâmico, Pix Automático |
| Sem split | Recebe o bruto na liquidação; paga o imposto do mês no dia 25 do mês seguinte (próximo dia útil) |
| Com split | PSP retém o imposto na liquidação (só meios cobertos pela fase); recebe o líquido |
| Excedente | Imposto devido = retido × (1 − créditos sobre compras); o excedente volta em até **3 dias úteis** após a apuração mensal |
| Liquidação | Pix/TED/Pix dinâmico/Pix Automático: D+0; TEF e boleto: D+1 dia útil (premissa editável) |
| Gap de capital de giro | Maior diferença diária entre o saldo acumulado sem split e com split |

**Fontes:** LC 214/2025, LC 227/2026, Acórdão TCU 2933/2026. Alíquotas e prazos mudam — o arquivo `data/tax-rates.json` é versionado (`v2027.1`) e editável; **nada é fixo no código**. A API expõe os dados vigentes em `GET /v1/tax-rates`.

## O que NÃO faz

- Não integra com PSP real nem com contabilidade/ERP.
- Não emite nota fiscal nem apura imposto de verdade — a apuração real é do contador/ERP.
- Não dá consultoria tributária: informa, com premissas explícitas, para planejar o caixa.

## Stack

Node 24.24.0+ + Fastify 5 + TypeScript + SQLite (better-sqlite3) + Zod + Vitest + Docker Compose + GitHub Actions. Painel web estático (sem build, sem CDN) servido pela própria API.

## Como rodar

```bash
# 1) Instalar e rodar em desenvolvimento
npm ci
npm run dev            # http://localhost:3000 (painel em /panel/)

# 2) Ou com Docker
docker compose up --build
```

No primeiro boot o servidor gera uma **chave de API** e a imprime **uma vez** no log — guarde-a. Para fixá-la, crie um `.env` a partir de `.env.example` com `CAIXA_SPLIT_API_KEY`. O painel pede a chave e a guarda só no seu navegador.

```bash
# 3) Simular via API (exporte a chave antes: export CAIXA_SPLIT_API_KEY=...)
curl -X POST http://localhost:3000/v1/simulations \
  -H "X-Api-Key: $CAIXA_SPLIT_API_KEY" -H "Content-Type: application/json" \
  -d '{
    "phase": "2027-08",
    "creditRate": 0.2,
    "initialCashCents": 5000000,
    "synthetic": {
      "startDate": "2027-08-02", "days": 90, "dailySalesAvg": 8,
      "avgSaleCents": 85000, "seed": "exemplo",
      "paymentMix": { "pix-chave": 0.35, "pix-qr-estatico": 0.15, "ted": 0.1, "tef": 0.15, "boleto": 0.15, "pix-dinamico": 0.05, "pix-automatico": 0.05 }
    }
  }'
```

Também é possível enviar `sales` (array) ou `csv` (texto, cabeçalho `data,valor_centavos,meio_pagamento[,reducao_percentual]`, máx. 5000 linhas). O header opcional `Idempotency-Key` faz a mesma chave + mesmo corpo devolver a mesma simulação, sem reprocessar.

## Endpoints

| Método | Rota | Descrição |
|---|---|---|
| GET | `/health` | Saúde do serviço (público) |
| GET | `/v1/tax-rates` | Alíquotas, fases e meios (dados versionados) |
| POST | `/v1/simulations` | Simular (sales, synthetic ou csv) |
| GET | `/v1/simulations/:id` | Buscar uma simulação |
| GET | `/v1/simulations` | Listar simulações (resumo, paginado) |
| GET | `/openapi.json` | Contrato OpenAPI 3.1 |
| GET | `/panel/` | Painel web |

## Como testar

```bash
npm test        # Vitest: motor, API, CSV e teste adversário
npm run lint    # ESLint
npm run typecheck
npm run build
```

## Segurança

- Autenticação por chave de API (`X-Api-Key`) em tudo sob `/v1` (exceto `/health`); chave gerada no boot, persistida em arquivo 0600 ao lado do banco, nunca commitada e nunca impressa no log.
- Validação de entrada em tudo (Zod): tipos, faixas, tamanhos, datas 2027–2033, máx. 5000 vendas.
- Limite de payload 1 MB, timeout 30 s, rate limit 60 simulações/min por chave (429 + `Retry-After`).
- Security headers (Helmet): CSP restritiva sem `unsafe-inline`, HSTS, `nosniff`, `frame-ancestors 'none'`.
- Erros genéricos ao cliente (sem stack trace nem caminho interno); logs sem dados sensíveis.
- Idempotência por chave (nunca processa a mesma operação 2×); simulações append-only no SQLite.
- CI bloqueante: Gitleaks (histórico completo), `npm audit --audit-level=high`, Semgrep (ERROR) com SARIF no code scanning, Trivy na imagem e no filesystem, dependency review em PRs, Actions fixadas por SHA.
- Sem segredo no código; sem dado pessoal persistido (a razão de vendas é processada e descartada — só o resumo agregado é guardado). Ver `SECURITY.md` e `docs/THREAT-MODEL.md`.

## Estrutura

```
src/
  server.ts        boot + headers + auth + rate limit + erros
  routes/api.ts    endpoints REST
  engine.ts        motor de simulação (puro, testável)
  dates.ts         dias úteis/feriados (UTC)
  csv.ts           parser estrito da razão em CSV
  schemas.ts       validação Zod (fonte única de verdade)
  tax-data.ts      carregamento validado de data/tax-rates.json
  db.ts            SQLite (simulações + idempotência)
  panel/           painel web (HTML/CSS/JS, sem build)
data/tax-rates.json  alíquotas, fases, meios, feriados — versionado
tests/             engine, API, CSV, adversário
docs/architecture.md
```

## Roadmap

- [ ] Importação de razão real via upload de arquivo (multipart, com validação por conteúdo)
- [ ] Cenários comparativos lado a lado (fase 1 vs. fase 2; crédito 0% vs. 20%)
- [ ] Exportação do relatório em PDF/CSV
- [ ] Atualização de `data/tax-rates.json` quando o Senado fixar a alíquota e quando houver norma sobre a obrigatoriedade de 2028

## Licença

MIT — ver `LICENSE`.

## Canário de detecção (A49)

Este repositório tem um canário de detecção (tripwire) plantado: https://canarytokens.com/feedback/about/e8f3umn4a6dresa7xf17omrov/post.jsp

Se essa URL for acessada, um alerta é disparado para o mantenedor — é o alarme de que alguém está sondando o repositório. Não acesse a URL do canário.


Matriz de camadas de testes (baseline A65): [docs/MATRIZ-TESTES.md](docs/MATRIZ-TESTES.md).

## Como usar

```bash
npm ci --ignore-scripts
npm start
npm run dev
```

Testes: rode a suíte do repositório antes de qualquer mudança (comando no `package.json`/CI). Contribuição: veja `CONTRIBUTING.md`.
