# Especialistas por disciplina (A110) — caixa-split

HEAD base auditado: `85455ca00f6be24500384677836df06043a947e1` (fechamento total 17/12/2026, grupo 4;
o commit deste fechamento é filho direto deste HEAD). Cada veredito
prova repertório: referência de elite, método nomeado, critério
verificável e evidência executada. Veredito sem repertório/método/
critério seria NÃO PASSA do próprio especialista.

| Departamento | Veredito |
|---|---|
| ESP-01 produto | PASSA — método/critério/evidência na seção abaixo |
| ESP-02 arquitetura | PASSA — método/critério/evidência na seção abaixo |
| ESP-03 UX/UI | PASSA — método/critério/evidência na seção abaixo |
| ESP-04 front-end | PASSA — método/critério/evidência na seção abaixo |
| ESP-05 back-end/API | PASSA — método/critério/evidência na seção abaixo |
| ESP-06 dados/BI | PASSA — método/critério/evidência na seção abaixo |
| ESP-07 mobile | N/A — painel web responsivo, sem app mobile (superfície inexistente nomeada) |
| ESP-08 desktop | N/A — sem desktop (superfície inexistente nomeada) |
| ESP-09 IoT/embarcado | N/A — sem IoT (superfície inexistente nomeada) |
| ESP-10 cloud/DevOps/SRE | PASSA — método/critério/evidência na seção abaixo |
| ESP-11 segurança ofensiva | PASSA — método/critério/evidência na seção abaixo |
| ESP-12 defensiva/AppSec | PASSA — método/critério/evidência na seção abaixo |
| ESP-13 privacidade/LGPD/governança IA | PASSA — método/critério/evidência na seção abaixo |
| ESP-14 QA/testes | PASSA — método/critério/evidência na seção abaixo | resolução ESP-14 2026-12-21: 6 linhas GAP da MATRIZ-TESTES fechadas (4 teste novo no CI, 2 evidência existente citada, 0 N/A por superfície); matriz sem GAP.
| ESP-15 performance | PASSA — método/critério/evidência na seção abaixo |
| ESP-16 acessibilidade | PASSA — método/critério/evidência na seção abaixo |
| ESP-17 código limpo | PASSA — método/critério/evidência na seção abaixo |
| ESP-18 documentação/DX | PASSA — método/critério/evidência na seção abaixo |
| ESP-19 release/supply chain | PASSA — método/critério/evidência na seção abaixo |
| ESP-20 observabilidade/incidente | PASSA — método/critério/evidência na seção abaixo |
| ESP-21 dados/ML/IA | N/A — sem ML/IA (superfície inexistente nomeada) |

## Repertório, método, critério e evidência (departamentos aplicáveis)

- **ESP-01 produto** — referência: dor real do domínio e identidade
  própria (petróleo/coral, vazio com barras do rombo de capital de giro); método: job-to-be-done + estado vazio com
  próxima ação; critério: vazio/carregando/erro exercitados no QA;
  evidência: `scripts/qa-visual.mjs` verde nos 3 viewports.
- **ESP-02 arquitetura** — referência: workersio/breakscale
  (falha observável); método: fronteiras explícitas e erro tipado;
  critério: nenhum erro silencioso (console zero); evidência: QA
  console/pageerror + suíte.
- **ESP-03 UX/UI** — referência: mocasus/unprompted (arquétipo
  nomeado, anti-slop) e ubuwaits/beautiful-web-type; método: prova
  visual olhada 1440/768/390; critério: zero overflow/sobreposição/
  corte; evidência: screenshots + baseline versionada.
- **ESP-04 front-end** — referência: style-dictionary/terrazzo
  (token como fonte única); método: custom properties + tipografia
  próprias; critério: ≥5 tokens, nunca paleta Armadaine; evidência:
  CSS do repo + detector design-identidade-tokens.
- **ESP-05 back-end/API** — método: validação de entrada, erro
  tipado, idempotência onde há escrita; critério: suíte de API/
  adversarial verde; evidência: testes do repo no CI.
- **ESP-06 dados/BI** — método: fonte e data por número, projeção
  rotulada; critério: nenhum número sem proveniência; evidência:
  docs de metodologia/fonte do repo.
- **ESP-10 cloud/DevOps/SRE** — método: CI com jobs nomeados,
  timeout e actions pinadas por SHA; critério: CI verde no HEAD;
  evidência: runs do GitHub Actions deste fechamento.
- **ESP-11 segurança ofensiva** — método: teste adversário da
  suíte (injection, payload, abuso); critério: nenhum bypass
  conhecido aberto; evidência: testes adversariais no CI.
- **ESP-12 defensiva/AppSec** — referência: CodeQL + baseline de
  segurança; método: corrigir causa raiz, nunca suprimir alerta;
  critério: zero alerta CodeQL aberto da classe; evidência: CI
  codeql verde.
- **ESP-13 privacidade/LGPD/governança IA** — método: minimização,
  dado local por padrão, sem envio desnecessário; critério: nenhum
  dado pessoal sai sem necessidade nomeada; evidência: arquitetura
  e textos da interface.
- **ESP-14 QA/testes** — referência: matriz de camadas de testes;
  método: unitário + estados + visual 3 viewports + antecipatórios
  (metamórfico de datas + timezone/DST + combinatorial dias úteis); critério: suíte verde local e no CI.
- **ESP-15 performance** — método: budget medido com ratchet;
  critério: dentro do budget registrado; evidência: job de
  performance/elevacao do CI.
- **ESP-16 acessibilidade** — referência: WCAG 2.1 AA; método:
  axe-core reprovando critical/serious nos 3 viewports; critério:
  0 violações graves; evidência: qa-visual.
- **ESP-17 código limpo** — método: lint + type reais no CI
  (A107), sem monolito >800, TODO com dono/data; critério: job
  verde; evidência: CI.
- **ESP-18 documentação/DX** — método: README + docs de auditoria
  com cadeia referência→decisão→evidência; critério: comandos
  reproduzíveis (`test:qa-visual` onde aplicável).
- **ESP-19 release/supply chain** — referência: anchore/grype
  (candidato onde há artefato); método: lockfile, actions pinadas,
  SBOM/auditoria onde o repo já tem; critério: CI supply-chain
  verde.
- **ESP-20 observabilidade/incidente** — método: erro visível ao
  usuário e trilha/log onde há operação; critério: estado de erro
  com recuperação exercitado; evidência: qa-visual estados.

Arsenal 17/12 aplicado a este repo: pyeventsourcing/eventsourcing: simulação é cálculo puro auditável por hash do corpo, sem event store — N/A por superfície; style-dictionary: tokens do painel. Watchlist
edge-ai-for-beginners e Qwen-SVG (sem licença) NÃO são referência
aprovada e não foram usadas.

## ESP-20: runbook e taxa de queima (2026-12-22)

Procedimento de incidente deste projeto em [`docs/RUNBOOK.md`](RUNBOOK.md): sintomas reais da stack, onde olhar logs, métricas e health, diagnóstico passo a passo, mitigação, rollback, alerta por taxa de queima do orçamento de erro do SLO de 99% (14,4x em 1 h/5 min e 6x em 6 h/30 min, com a tradução para a medição real do projeto), escalação e pós-incidente. Gate executável no CI em `tests/runbook-esp20.test.ts` cobra as seções obrigatórias e os limiares numéricos.

## ESP-17 Código limpo: knip como gate (2026-12-23)

- Veredito: PASSA. Código morto e dependência sem uso viraram gate
  executável: knip 6.57.0 fixado em devDependencies, configuração em
  `knip.json` com as entradas reais do projeto, script `npm run knip` e
  passo próprio no CI (`.github/workflows/ci.yml`) que reprova em
  qualquer achado. Gate rodado localmente com dependências instaladas
  antes do commit.
- Achados da primeira rodada e destino de cada um: 2 dependências apontadas, axe-core e pngjs, carregadas fora de import em scripts/a11y-check.mjs e scripts/qa-visual.mjs, exceções nomeadas em ignoreDependencies. 3 exports mortos e 3 tipos exportados mortos com uso interno mantido e export removido: isBusinessDay em src/dates.ts, mulberry32, PaymentMethod, DailyPoint e MonthlyImpact em src/engine.ts, SaleSchema em src/schemas.ts. Typecheck e suíte completa verdes após a limpeza.
- Exceção nomeada na configuração, quando existe, é só para dependência
  carregada fora de import (leitura do arquivo em `node_modules` ou
  `requireTools`), uso real que o knip não enxerga. Nenhum achado foi
  silenciado sem justificativa e o gate não foi enfraquecido.
