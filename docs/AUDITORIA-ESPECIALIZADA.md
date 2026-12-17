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
