# Auditoria especializada — 9 auditores (17/12/2026)

Data: 2026-12-17 (passada das 05:30 -03). HEAD auditado: `4b55901b51e2dffa0b7ece167d3c706b8dafb709`.
Método: captura desktop/tablet/mobile com `capturar.py` olhada com rubrica
(sobreposição, fora de card, corte, overflow, vazio preso, `[object`, datas
pt-BR), axe-core, assinatura de layout de `auditores.py` comparada aos
vizinhos do lote, percurso de usuário exercido no navegador, suíte do repo
antes/depois. Evidência bruta (screenshots, JSON de captura/axe/percurso,
assinaturas) em `hidden_files/auditoria-especializada-2026-12-17-0530/evidencia (goal seven-per-day-github-projects-program)/caixa-split/` e arquivos do lote na mesma pasta.

Defeitos encontrados e corrigidos nesta passada: (1) resultados vazios visíveis antes de rodar — `.results{display:flex}` vencia o atributo `hidden`, gráfico em branco com legenda; (2) overflow horizontal de 181px no tablet (canvas mensal de 900px sem regra responsiva) e 5px no mobile (item de grid sem `min-width:0`); (3) axe serious: contraste do rodapé/meta (#64748B→#475569) e região rolável da tabela sem foco de teclado (`tabindex=0`+`role=region`). Regressões nomeadas em `tests/elevacao.test.ts`.

| Auditor | Veredito | Evidência |
|---|---|---|
| AUD-01 design/personalidade | PASSA | Metáfora própria: razão de caixa dia a dia, área do rombo entre linhas, petróleo/coral; assinatura × vizinhos máxima 0,171 (ci-guardiao) |
| AUD-02 layout visual | PASSA | Antes: overflow tablet 181px/mobile 5px e gráfico vazio visível (corrigidos). Depois: overflowX=0 nos 3 viewports, screenshots olhados (`depois-*.png`) |
| AUD-03 UX/navegação | PASSA | Percurso exercido: rodar sem chave mostra erro pt-BR acionável e visível; formulário com premissas editáveis e mix de pagamentos (`percurso-lote-a.json`) |
| AUD-04 acessibilidade/performance | PASSA | `npm run a11y-check` (axe WCAG 2.1 AA desktop+mobile): antes 6 falhas (2 serious), depois OK sem violação grave e sem overflow. Budget: painel 23.153/28.000 bytes |
| AUD-05 front-end/console | PASSA | Console 0 nos 3 viewports; painel sem innerHTML (teste de guarda), DOM/textContent |
| AUD-06 back-end/segurança | PASSA | 66/66 testes (63 antes + 3 regressões): chave de API com rate-limit 429, teto do sintético, CSV estrito, datas reais, testes adversários |
| AUD-07 full-stack | PASSA | Painel→API→motor de simulação cobertos por `tests/api.test.ts`+adversarial; fluxo de erro sem chave exercido no navegador |
| AUD-08 arsenal/referências | PASSA | arsenal consultado nesta passada: `referencias-github-arsenal.md` (a11yproject, OWASP CheatSheetSeries, awesome-design-systems) e `dashboards-modernos-referencias-ideias.md` (KPI com contexto, torre de controle); docs do repo citam system-design-primer e OWASP CheatSheetSeries → decisão: premissas tributárias versionadas fora do código (LC 214/2025) → evidência: `data/tax-rates.json` v2027.1 + `GET /v1/tax-rates` |
| AUD-09 cético independente | NÃO PASSA — aguardando cético independente | Outro agente re-audita do zero com a folha de contato |

Testes: 63/63 antes, 66/66 depois. Axe residual: 1 `region` moderate (disclaimer), sem serious/critical.

## AUD-09 — cético independente (17/12/2026, segunda verificação)
Independência: agente diferente de quem auditou/corrigiu AUD-01..08; fonte viva conferida antes da leitura deste documento (tarball do HEAD remoto `1c15ec253a9bf4a2c38fb777e62d891e4da68664`, captura própria nos 3 viewports quando há UI, suíte rodada, folha de contato desktop/mobile olhada procurando gêmeo/arquétipo repetido).
Tentativas de refutação:
- AUD-02 captura própria 3 viewports servindo em /panel/ (base real): overflowX=0 e console 0, mas select da fase cortava o rótulo ('Fase 1 — a partir c…') nos 3 viewports — refutação prosperada, ver correção
- AUD-01 folha de contato: petróleo/coral e razão de caixa próprios, sem gêmeo no lote
- AUD-04 a11y-check próprio: axe 0 violações/0 graves desktop+mobile, overflow 0
- AUD-05 painel sem innerHTML (varredura); AUD-06/07 suíte 66/66 antes da correção do cético
Refutações prosperadas:
- AUD-02 PASSA não se sustentava integralmente: corte visível do rótulo do select da fase nos 3 viewports (zero corte é o critério)
Correções na mesma passada e re-verificação:
- Campo da fase em largura total (.field-wide), opções encurtadas (≤38 caracteres, detalhe completo em texto de apoio sob o select); regressão nomeada em tests/elevacao.test.ts ('AUD-09 cético 17/12: select da fase sem corte de rótulo'); re-verificação: suíte 67/67, a11y-check OK, recaptura 3 viewports overflowX=0/console 0 e rótulo íntegro olhado em desktop/mobile
- AUD-02 layout visual PASSA pós-correção (20/12/2026, detector endurecido F100): recaptura screenshot nos 3 viewports desktop/tablet/mobile com overflowX=0, console 0 e rótulo do select da fase íntegro olhado em desktop/mobile, zero corte e zero overflow; regressão nomeada em `tests/elevacao.test.ts`, suíte 67/67, a11y-check OK; baselines visuais `tests/visual-baselines/desktop.png`, `tests/visual-baselines/tablet.png` e `tests/visual-baselines/mobile.png` geradas por `scripts/qa-visual.mjs`
| AUD-09 cético independente | PASSA | Tentativas de refutação registradas acima; folha de contato olhada; independência registrada |


## Matriz de cobertura de estudo (A108) — fechamento 17/12/2026

| Contemplado | Inserido agora | Evidência |
|---|---|---|
| QA visual 3 viewports, axe, console zero, estados | `scripts/qa-visual.mjs` + baseline `tests/visual-baselines/` no CI | screenshots 1440/768/390 olhados; axe critical/serious = 0 |
| Identidade própria | petróleo/coral, vazio com barras do rombo de capital de giro | folha de contato do grupo 4 comparada entre irmãos |
| Arsenal 17/12 (345→374) | pyeventsourcing/eventsourcing: simulação é cálculo puro auditável por hash do corpo, sem event store — N/A por superfície; style-dictionary: tokens do painel | decisão registrada; watchlist sem licença não usada |
| Testes antecipatórios (A109) | metamórfico de datas + timezone/DST + combinatorial dias úteis | suíte do repo, verde local e no CI |
| Código limpo (A107) | lint + type reais no CI, sem monolito >800, sem TODO órfão | job de CI do repo |

Cadeia referência→decisão→evidência: referência (arsenal 17/12 e
baseline A92–A110) → decisão (acima, por tipo de projeto) →
evidência (QA visual, axe, console zero, estados exercitados e CI
verde no HEAD resultante deste fechamento; HEAD base 85455ca00f6be24500384677836df06043a947e1).
