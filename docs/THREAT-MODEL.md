# Modelo de Ameaças — caixa-split

> Categoria do projeto (baseline v2.2): **API sem dado de usuário** — vale a seção 1 + B3, B5, B8, B9, B10. B1/B2/B4/B6/B7 são N/A (não há conta, banco de usuário nem dado pessoal persistido — ver justificativas abaixo). B13 é N/A (não há pagamento real — o projeto simula pagamentos). B14–B31 são N/A (sem Supabase, sem sessão, sem upload, sem PWA, sem feature flag — ver tabela completa abaixo).
>
> **Auditoria 08/12/2026 — correções aplicadas:** (1) a chave de API gerada
> NUNCA mais é impressa no log (A11): ela é persistida em arquivo 0600
> (`<dir-do-db>/.api-key`, fora do Git) e reutilizada nos boots seguintes
> (`src/server.ts: resolveGeneratedApiKey`, testado em
> `tests/api-key-file.test.ts`); (2) CodeQL `security-extended` adicionado
> ao CI (job `codeql`); (3) Semgrep instalado por pin de versão exato
> (`pipx install semgrep==1.188.0` — o hash pinning via PyPI foi tentado
> e REVERTIDO: o semgrep 1.188.0 exige `mcp==1.29.0` exato e o arquivo
> `.github/semgrep-requirements.txt` criou 6 alertas do Dependabot, 1
> HIGH (GHSA-qx49-fqc8-xw99), sem correção possível); (4) job zizmor no
> CI (A34); (5) `CODEOWNERS` com o diretório de workflows;
> (6) `.gitleaks.toml` e `.dockerignore` criados; (7)
> `persist-credentials: false` em todos os checkouts do CI.
>
> **Auditoria dupla 08/12/2026 (2ª passada) — CodeQL corrigido:** (1)
> `js/remote-property-injection` em `src/csv.ts`: o cabeçalho do CSV
> (dado de usuário) só entra no objeto se for coluna conhecida
> (allowlist) e o objeto tem protótipo nulo; (2) `js/file-system-race`
> em `src/server.ts`: `resolveGeneratedApiKey` sem `existsSync`
> (leitura direta + criação atômica com flag `wx` e releitura em
> `EEXIST`); (3) `js/clear-text-storage-of-sensitive-data` no painel:
> a chave fica só em memória (campo do formulário), nunca em
> `localStorage`; (4) `js/missing-rate-limiting`: o rate limit (60/min
> por chave) passou a cobrir todas as rotas `/v1` com acesso a dados,
> exceto `/v1/health` (uptime, barato); o `/health` raiz deixou de
> consultar o banco (liveness puro: status + versão dos dados — a
> contagem de simulações continua em `/v1/health`).
>
> **Scorecard (disposições, verificadas em 08/12/2026):** `Vulnerabilities`
> — os 6 alertas do Dependabot criados pelo `semgrep-requirements.txt`
> somem com a remoção do arquivo (nesta auditoria); `PinnedDependencies`
> — o sub-item "pipCommand not pinned by hash" é LIMITAÇÃO CONHECIDA:
> hash pinning no PyPI é incompatível com os pins exatos do próprio
> semgrep (`mcp==1.29.0`); a mitigação é o pin de versão exato
> (`semgrep==1.188.0`, sem range) — o instalador do CI nunca entra no
> artefato publicado; `SAST` — o Scorecard não detecta o Semgrep via
> pip; corrigido com o job CodeQL (A19); `CodeReview` 0 — conflito
> direto com A15 (branch protection SEM exigir PR, decisão explícita da
> baseline): a baseline prevalece; `Maintained` 0 — baseado em tempo
> (só passa ~90 dias após a criação, ~08/03/2027);
> `CIIBestPractices` 0 — exige autocertificação do Manoel em
> bestpractices.coreinfrastructure.org (pendente dele); `Fuzzing` 0 —
> sem fuzzer integrado; os testes de propriedade com `fast-check`
> (invariantes do `simulate()`) cobrem a mesma classe de defeito por
> amostragem de entradas aleatórias.
>
> **A5 — padrões não-provedor + validity checks: NÃO DISPONÍVEL
> (plataforma).** Verificado em 08/12/2026 por API (PATCH 422/200 sem
> efeito) e pela interface web (sessão ManoelVictorD): as opções NÃO
> EXISTEM nas configurações do repositório — o GitHub só as oferece
> para repositórios de ORGANIZAÇÃO no plano Team com Secret Protection;
> este repo é de conta pessoal. NÃO tentar ligar por nenhuma rota.
> Compensação vigente: Gitleaks no CI (histórico completo) já varre
> segredos genéricos; secret scanning + push protection estão ativos.
> Ligá-las exigiria transferir o repo para uma organização no GitHub
> Team (plano pago — decisão do Manoel).
>
> **A28 — monitoramento:** sem deploy público ainda; `/health` existe para
> uptime check quando houver deploy.

## Ativos ("joias da coroa")

| Ativo | Valor | Onde vive |
|---|---|---|
| Chave de API (`CAIXA_SPLIT_API_KEY`) | Acesso total à API de simulação | Variável de ambiente; nunca no código |
| Banco SQLite (`caixa-split.db`) | Histórico de simulações (resumos agregados, sem dado pessoal) | Volume Docker / `./data/` local |
| Arquivo `data/tax-rates.json` | Premissas tributárias da simulação | Versionado no repo (dado público de referência) |

## Atores e vetores

| Ator | Vetor | Controle |
|---|---|---|
| Atacante externo sem chave | Chamar `/v1/*` sem `X-Api-Key` | 401 em tudo sob `/v1` (exceto `/health`); teste adversário cobre |
| Atacante com chave vazada | Abuso da API (DoS, custo de CPU) | Rate limit 60/min por chave em TODAS as rotas `/v1` (exceto `/health`) + 429; payload 1 MB; timeout 30 s; rotação da chave documentada |
| Atacante com entrada maliciosa | Injeção (SQL/XSS), payload gigante, 5001+ vendas, tipos errados | Zod em tudo; prepared statements em tudo; sem concatenação de SQL; sem renderização de dado de usuário no painel (só texto via `textContent`); teste adversário com 20+ vetores |
| Atacante via dependência | Vulnerabilidade em dependência direta/transitiva | npm audit HIGH/CRITICAL bloqueante + Trivy (imagem e fs) + Dependabot alerts/security updates |
| Atacante via supply chain de CI | Action comprometida por tag mutável | Actions fixadas por SHA (A17) + `actions.lock` verificado no CI (A34); `permissions: contents: read` mínimas (A23); dependency review em PRs |
| Atacante via segredo commitado | Chave de API no histórico do Git | Gitleaks bloqueante (histórico completo) + secret scanning + push protection |
| Usuário legítimo | Erro de digitação, CSV malformado, fase errada | Erros 400 com mensagem e linha do CSV; nunca crash (A10); idempotência por chave |
| Operador | Alíquota desatualizada (Senado ainda não fixou; MP do Seletivo pendente) | Alíquotas em arquivo versionado editável, com fonte e data; `GET /v1/tax-rates` expõe a versão; aviso no painel e no README |

## Mapa OWASP (Top 10:2025 web + API Top 10:2023)

| Categoria | Cobertura neste projeto |
|---|---|
| A01 Broken Access Control / API1 BOLA | Sem dado por usuário; chave de API única; sem IDOR (ids são UUIDs opacos, sem dono) |
| A02 Security Misconfiguration | Helmet (CSP/HSTS/nosniff/frame-ancestors); Docker não-root; sem segredo em imagem |
| A03 Supply Chain Failures | Lockfile versionado; npm audit + Trivy + Dependabot; Actions por SHA + `actions.lock`; SBOM CycloneDX gerado no CI (job `docker`) e publicado como artefato |
| A04 Cryptographic Failures | TLS é do ambiente de deploy (documentado); chave gerada com `randomBytes(24)`; hash SHA-256 do corpo p/ idempotência |
| A05 Injection | Zod + prepared statements; sem SQL concatenado; sem execução de dado de usuário |
| A06 Insecure Design | Rate limit, payload limit, timeout, idempotência, append-only |
| A07 Authentication Failures | Chave de API por header; sem senha; sem sessão; bloqueio por rate limit |
| A08 Software/Data Integrity | Lockfile; SBOM (P2); sem desserialização de dado não confiável |
| A09 Logging/Alerting Failures | Logs sem dado sensível; erros genéricos; CI verde como alerta |
| A10 Mishandling of Exceptional Conditions | **Falha fechada:** erro de validação → 400; erro interno → 500 genérico; nunca libera por erro |

## Exceções registradas

### Correções aplicadas na construção (08/12/2026, antes do push inicial)

| Correção | Detalhe |
|---|---|
| SHAs inválidos no CI (A17) | `trivy-action@a9c7b0f0…` e `codeql-action/upload-sarif@bf58c2ac…` retornavam HTTP 422 na API do GitHub (commit inexistente) — o CI falharia. Trocados pelos SHAs verificados `ed142fd0…` (v0.36.0) e `915412ff…` (v4.39.5). |
| `actions.lock` ausente (A34) | Criado `.github/workflows/actions.lock` (adaptado do fila-tarefas, com os SHAs verificados acima) + job `lockfile` no CI (`gh actions-lock --verify`). Validado localmente com `gh actions-lock --verify-local`: "All 2 workflows have complete lockfile coverage". |
| Node 20 no CI/Docker (A32) | CI usava `node-version: 20` e o Dockerfile `node:20-bookworm-slim` — abaixo do patch vigente (≥ 24.22.3). Subidos para `24.22.3` no CI, `engines: >=24.22.3` no `package.json` e `node:24.22.3-bookworm-slim@sha256:873f58…` no Dockerfile. |
| `.gitignore` excluía `data/` (ADR-3 quebrado) | `data/tax-rates.json` (alíquotas versionadas) não entraria no push. Corrigido para `data/*` + `!data/tax-rates.json` (verificado com `git check-ignore` + `git status`). |
| Painel com identidade errada | O painel usava roxo/menta (`#4c1d95`/`#34d399`). Retemado para a identidade própria: azul-petróleo `#0C4A6E`, areia `#F1F5F9`, coral `#E4572E` (CSS + gráficos em canvas). |
| `openapi.json` ausente | Não existia arquivo estático. Gerado do servidor (`app.swagger()`) e versionado na raiz; coerente com as 4 rotas. |
| Testes falhando (9/33) | Causa raiz: schemas de resposta em JSON Schema puro — o serializer do `fastify-type-provider-zod` exige schemas Zod (500 em todo POST). Trocados por `z.object`/`z.looseObject`; `X-Frame-Options` era `SAMEORIGIN` (Helmet padrão) → `DENY`; 404 padrão ecoava o caminho pedido → handler genérico; `SaleSchema` passou a `.strict()` (campo extra era aceito); teste do boleto usava venda anterior ao início da fase 2 (data corrigida para 04/10/2027). Após a correção: 34/34 passando. |
| CSV sem rejeição de fórmula | O parser não rejeitava células começando com `=`, `+`, `@` (injeção de CSV). Rejeição adicionada em `src/csv.ts` + teste. |

### Limitação registrada (não é gap de código)

| Item | Status | Prazo / gatilho |
|---|---|---|
| Build Docker local não executado | A VM de construção não tem `docker` instalado — o `docker build` + Trivy da imagem só rodam no CI (job `docker`). O Dockerfile foi revisado (multi-stage, não-root, sem segredo, base pinada por digest). Se o job `docker` falhar no primeiro CI, corrigir antes de qualquer release. | Primeiro run do CI no main |
| `npm audit` local não executado (A2) | O endpoint do registry (`registry.npmjs.org`) dá timeout nesta VM — falha de rede do ambiente, não do projeto. Checagem alternativa feita em 08/12/2026 via GitHub Advisory Database (GHSA) para as 13 dependências diretas (prod + dev): nenhuma HIGH/CRITICAL afeta a versão instalada no lockfile (ex.: fastify 5.12.8 acima de todos os patches ≤ 5.12.2; zod 4.6.7 acima do patch 4.6.6; vitest 4.1.12 acima dos patches 4.1.0/3.0.5). Dependências transitivas NÃO foram cobertas por essa checagem — a verificação autoritativa é o job `audit` do CI no GitHub (`npm audit --audit-level=high` bloqueante) + Dependabot alerts. Se o job `audit` falhar no primeiro CI, corrigir antes de qualquer release. | Primeiro run do CI no main |
| `/tmp` da VM lotado durante a construção | O tmpfs de 512 MB encheu (builds de outros projetos do lote na mesma VM) e derrubou os testes com `ENOSPC` — não é defeito do projeto. Liberado o cache de compilação do Node (regenerável) e os testes voltaram a passar 34/34. Se voltar a lotar, limpar `/tmp` antes de rodar a suíte. | — |
| A25 SBOM na release | P2 — SBOM CycloneDX já é gerado no CI e publicado como artefato; anexar à release quando houver a primeira release versionada (v1.0.0) | Primeira release |
| A26 Plano de resposta | P2 — coberto no SECURITY.md (seção "Resposta a incidente") | — |
| A28 Monitoramento | P2 — sem deploy público ainda; `/health` existe para uptime check | Quando houver deploy público, ligar uptime check no `/health` |
| A18 Scorecard | P2 — workflow `scorecard.yml` criado; pontuação a acompanhar após o primeiro run | Primeira run no main |

## Itens N/A (com motivo)

| Item | Motivo |
|---|---|
| B1 Autenticação forte (senha/MFA) | Não há conta de usuário — só chave de API de servidor. Não há o que autenticar por senha. |
| B2 RLS | Não há banco multiusuário — SQLite local, sem dado por usuário. |
| B4 Criptografia em repouso (campo) | Não há campo sensível — só resumos agregados de simulação, sem dado pessoal. |
| B6 Audit logging | Não há ação de usuário para auditar; simulações são append-only com `created_at`. |
| B7 LGPD | Não há dado pessoal coletado (a razão de vendas é descartada após o processamento). |
| B11 Upload | Não há upload de arquivo — o CSV chega como campo JSON (máx. 200 KB, validado). |
| B12 Backup | O banco é local e recriável (as simulações podem ser refeitas); documentar backup do volume no deploy. |
| B13 Pagamentos | Não há pagamento real — simulação apenas. |
| B14–B29 (Supabase) | Não há Supabase neste projeto. |
| B30 Validação do ambiente | Validação de ambiente documentada no CI (Node 24.24.0, Python 3.12 para o Semgrep com hashes pinados); sem variável de ambiente obrigatória além da chave de API (gerada se ausente). |
| B31 Feature flags | Não há feature flag — nenhuma funcionalidade é ligada/desligada por flag. |

## Correção — baseline v2.7 (2026-12-10, auditoria dupla)

- **A32 (Node 24.22.3 → 24.24.0):** `Dockerfile` com `node:24.24.0-bookworm-slim` fixado por digest nos dois estágios (`sha256:115c0283…`, verificado na API do Docker Hub em 10/12/2026); CI (`node-version: 24.24.0`), `engines` (`>=24.24.0` em `package.json` + lockfile) e README atualizados. Release de segurança de 09/dez/2026 (17 CVEs) — mínimos vigentes Node ≥ 22.24.0 / 24.24.0 / 26.15.0.

## Canary token (A49) — plantado 11/12/2026

- **URL:** https://canarytokens.com/images/articles/egi5z9nan7ihn5qcfctw9im5w/payments.js — alerta para victorduarterabelo@gmail.com. Tipo URL (nunca credencial): se a URL for acessada, um alerta vai para o e-mail de monitoramento.
- **Nunca canary do tipo credencial:** tripularia o A1 (Gitleaks) e enfraqueceria a detecção de segredos reais.

## Correções — auditoria 12/12, passadas 3/4 (frente 1, subconjunto B)

- **Gap 1.1 (importante):** limitador de falhas de autenticação por IP antes da
  comparação da chave (20 falhas/janela → 429 com `Retry-After`; sucesso limpa o
  contador; mapa com poda e teto de entradas). `CAIXA_SPLIT_API_KEY` de env com
  menos de 32 caracteres falha fechada no boot; chave guardada em `.api-key`
  curta demais também barra o boot com instrução de apagar o arquivo.
- **Gap 1.2 (melhoria):** sintético com teto real de 5.000 vendas no pior caso
  (schema + guarda no motor).
- **Gap 1.3 (melhoria):** eco de célula truncado a 40 caracteres nos erros de
  CSV; `valor_centavos`/`reducao_percentual` só dígitos (`1e6`/`0x10` rejeitados);
  célula começando com `-` também é tratada como fórmula suspeita.
- **Gap 1.4 (melhoria):** `tax-rates.json` exige CBS+IBS ≤ 1 (e o par de teste) e
  datas reais (round-trip) em `updatedAt`, `startDate` das fases e feriados;
  `parseDate` rejeita data inexistente em vez de rolar para o mês seguinte.

## Canônico

O modelo canônico é o `THREAT-MODEL.md` da raiz (com a seção de catálogo A57–A64). Este arquivo é histórico detalhado; em divergência, vale a raiz.
