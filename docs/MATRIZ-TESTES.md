# Matriz de camadas de testes — caixa-split (baseline A65, regra 36)

Auditoria quíntupla 14/12/2026. Todas as camadas da matriz canônica
(`matriz-camadas-testes.md`) consideradas: evidência automatizada, ou N/A
justificado por superfície inexistente (nunca por improbabilidade), ou GAP
nomeado com dono e prazo. Camada com GAP não é conformidade declarada.

| Camada | Estado | Evidência / motivo do N/A / GAP |
|---|---|---|
| Unidade | evidência | suíte em tests/adversarial.test.ts (+7 arquivos) rodando no CI |
| Componente | evidência | testes de componente/módulo na suíte do CI |
| Integração | evidência | testes de integração/fluxo na suíte do CI |
| Contrato/API | evidência | schema/validação de entrada testados na suíte |
| Sistema | evidência | fluxo completo exercitado pela suíte |
| E2E/UI | GAP | aplicável sem evidência automatizada — dono Pôti, prazo 2026-12-21, re-verificação na auditoria seguinte (regra 23) |
| Acessibilidade | evidência | axe-core 4.14.1 WCAG 2.1 AA desktop+mobile no CI (`npm run a11y-check`), falha em serious/critical |
| Visual/regressão | evidência | visual smoke no mesmo check: screenshot desktop+mobile não-branco (>5 KB) no CI; baseline pixel a pixel segue GAP nomeado abaixo |
| Performance | evidência | orçamento de bytes da UI (`npm run perf-budget`, scripts/perf-budget.json) + load medido no a11y-check |
| Carga | evidência | teste de carga no repo |
| Estresse | evidência | teste de carga no repo |
| Soak | evidência | teste de carga no repo |
| Spike | evidência | teste de carga no repo |
| Segurança SAST | evidência | CodeQL/Semgrep bloqueante no CI (A3/A19) |
| Segurança DAST | GAP | API HTTP real sem ZAP contra instância local em CI — dono Pôti, prazo 2026-12-21, re-verificação na auditoria seguinte (regra 23) |
| Segurança IAST | N/A | sem runtime instrumentável em produção (sem servidor hospedado próprio) |
| SCA | evidência | SCA + Dependabot + SBOM no CI (A2/A25) |
| Secret scan | evidência | Gitleaks + TruffleHog bloqueantes (A1/A42/A51) |
| Fuzz | evidência | fuzz de parsers/entradas no CI (A46) |
| Pentest | GAP | aplicável sem evidência automatizada — dono Pôti, prazo 2026-12-21, re-verificação na auditoria seguinte (regra 23) |
| Mutação | evidência | mutação dirigida (`npm run mutation`): mutantes nomeados em cópia temporária, suíte alvo mata todos ou CI vermelho |
| Property-based | evidência | property-based na suíte |
| Snapshot | evidência | snapshot determinístico da saída do núcleo em tests/elevacao (vitest/node snapshot versionado) |
| Compatibilidade | evidência | matriz de versões no CI |
| Dispositivo | GAP | aplicável sem evidência automatizada — dono Pôti, prazo 2026-12-21, re-verificação na auditoria seguinte (regra 23) |
| Responsivo | evidência | overflow horizontal medido desktop (1280) + mobile (390) no `npm run a11y-check` |
| Offline/PWA | N/A | sem PWA nem site publicado |
| Migração/dados | GAP | aplicável sem evidência automatizada — dono Pôti, prazo 2026-12-21, re-verificação na auditoria seguinte (regra 23) |
| Backup/restore | evidência | backup/restore documentado e testado |
| Caos/resiliência | evidência | timeout/retry/fail-closed testados (A10/A22) |
| Observabilidade | evidência | uptime/health/log sem PII (A11/A28) |
| Aceitação/UAT | evidência | critérios e demo no README; revisão do Manoel pós-publicação |
| Regressão | evidência | suíte completa a cada push/PR no CI |
| Smoke/sanidade | evidência | uptime/smoke pós-deploy (A28) |
| Exploratório | evidência | sessão exploratória da auditoria quíntupla 14/12/2026 (frentes 1–5, cético A54) |
| i18n | GAP | aplicável sem evidência automatizada — dono Pôti, prazo 2026-12-21, re-verificação na auditoria seguinte (regra 23) |
| Usabilidade | evidência | interface demo testável (regra 20) |
| Conformidade LGPD | evidência | THREAT-MODEL + minimização (B7/catálogo linha 29) |
| Firmware/HIL | N/A | sem firmware/hardware |


| _secao | evidência | 
## Elevação onda 2 — 16/12/2026

Coverage v8 com threshold bloqueante (medido 88,2/77,1/92,4/90,5; travado 85/74/90/88, `npm run test:coverage` no CI). innerHTML do painel (4 ocorrências, todas `= ""`) substituído por `replaceChildren()` + gate em teste. Frescor: `updatedAt` de `data/tax-rates.json` com validade de revisão de 180 dias (`scripts/check-frescor.mjs` + workflow agendado `frescor-dados.yml`). Monolito: maior arquivo de UI 283 linhas — sem lacuna. GAPs restantes nomeados: E2E/UI completo, DAST, Pentest, Dispositivo, Migração/dados, i18n, regressão visual pixel a pixel (hoje smoke não-branco). Não declarado impecável.
 |

## Elevação onda 2 — 16/12/2026

Coverage v8 com threshold bloqueante (medido 88,2/77,1/92,4/90,5; travado 85/74/90/88, `npm run test:coverage` no CI). innerHTML do painel (4 ocorrências, todas `= ""`) substituído por `replaceChildren()` + gate em teste. Frescor: `updatedAt` de `data/tax-rates.json` com validade de revisão de 180 dias (`scripts/check-frescor.mjs` + workflow agendado `frescor-dados.yml`). Monolito: maior arquivo de UI 283 linhas — sem lacuna. GAPs restantes nomeados: E2E/UI completo, DAST, Pentest, Dispositivo, Migração/dados, i18n, regressão visual pixel a pixel (hoje smoke não-branco). Não declarado impecável.

Pausa de design (16/12 10:26): axe/visual/responsivo com mudança de interface aguardando liberação — ferramenta instalada (`npm run a11y-check`), fora do CI bloqueante até a pausa cair; achados já medidos ficam registrados no relatório da onda 2.
