# Runbook de operação: caixa-split

Superfície: API em Node e TypeScript com Fastify (`src/server.ts`, rotas em `src/routes/api.ts`), banco SQLite via better-sqlite3 (`src/db.ts`), painel estático em `src/panel/` e dados tributários versionados em `data/tax-rates.json`. Roda em contêiner pelo `Dockerfile` e `docker-compose.yml`; não há instância pública permanente, então o serviço publicado é a instância que o operador subir.

Este runbook é o procedimento de incidente deste projeto (ESP-20,
observabilidade e incidente). O objetivo de disponibilidade e o
orçamento de erro estão em `docs/SLO.md`; a resposta a incidente de
segurança, quando existir, está em `docs/INCIDENT-RESPONSE.md`.

## Sintomas e primeiros sinais

- API não sobe, sobe e cai, ou `/health` responde mas as rotas `/v1` devolvem 5xx: o liveness não toca o banco, então esse desenho separa processo vivo de banco doente.
- Simulação devolve valor errado de split payment, líquido maior que o bruto ou imposto retido fora da regra da LC 214/2025.
- Erro de autenticação em massa: chave válida recusada ou, pior, rota `/v1` respondendo sem `X-Api-Key`.
- SQLite travado, banco corrompido ou contagem de simulações divergindo entre `GET /v1/health` e o painel.
- Painel em `/panel/` fora do ar ou mostrando dado velho depois de atualizar `data/tax-rates.json`.

## Onde olhar: logs, métricas e health

- Log do processo e do contêiner: a API escreve erro no console do servidor (`src/server.ts`); em operação, `docker compose logs` ou o log do orquestrador usado.
- Health: `GET /health` para liveness e `GET /v1/health` autenticado para a contagem de simulações; divergência entre os dois já é diagnóstico.
- Actions: `ci.yml` (lint, typecheck, cobertura, build, mutação e orçamento de performance) e `frescor-dados.yml` para os dados tributários.
- Local: `npm run test:coverage`, `npm run build` e `npm start` com o banco de teste; nunca depure direto no banco de operação.
- Alerta nunca fecha por silêncio: só fecha com a recuperação
  verificada ao vivo, do mesmo jeito que um usuário veria.

## Diagnóstico passo a passo

1. Chame `/health` e depois uma rota `/v1` autenticada: o primeiro separa processo, o segundo separa banco e autenticação.
2. Se só `/v1` falha, leia o log do servidor no horário da primeira falha e confira o arquivo SQLite, permissão de escrita e espaço em disco.
3. Se o valor erra, reproduza a simulação nos testes de `tests/` com os mesmos dados e confira `data/tax-rates.json` e o frescor dele antes de mexer no motor (`src/engine.ts`).
4. Se a autenticação falha em massa, confira a configuração da chave em `src/config.ts` sem imprimir a chave em log, issue ou chat.
5. Registre HEAD, versão da imagem, horário e primeira resposta errada com o corpo da requisição sem dado sensível.

## Mitigação

- Instância quebrada: volte a imagem ou o commit para a última versão boa pelo rollback abaixo, mantendo o volume do SQLite intacto.
- Valor tributário errado publicado: corrija o dado ou o motor, rode a suíte inteira e registre no CHANGELOG quais simulações foram afetadas.
- Banco suspeito: pare escritas, copie o arquivo SQLite antes de qualquer reparo e só então investigue; nunca apague o banco para a API voltar.
- Contenha antes de corrigir a causa: serviço de pé com a última
  versão boa vale mais que diagnóstico rápido com o serviço fora.

## Rollback

O procedimento completo está em `docs/ROLLBACK.md`. Resumo de
incidente: identifique a última versão boa pelo histórico de
publicações e Releases, volte para ela sem apagar dado local de
usuário, confirme ao vivo como espectador e só então investigue a
versão quebrada fora do ar. Rollback não é correção: a causa volta
como item rastreado com teste de regressão antes de republicar.

## Alerta por taxa de queima do orçamento de erro

SLO vigente em `docs/SLO.md`: 99% em janela móvel de 30 dias, ou
seja, orçamento de erro de 1% das verificações. A taxa de queima é
a taxa de erro observada dividida por 1%: queima de 1x consome o
orçamento exatamente no ritmo do mês; acima disso, o orçamento
acaba antes do fim da janela.

SLI medido: requisições respondidas pela API na instância em operação: sucesso é resposta sem erro 5xx, e `GET /health` é o probe de liveness que não toca o banco de propósito.

| Severidade | Queima | Janela longa | Janela curta | Orçamento consumido | Ação |
|---|---|---|---|---|---|
| Página imediata | 14,4x | 1 h | 5 min | 2% em 1 h | acordar o dono e mitigar agora |
| Página | 6x | 6 h | 30 min | 5% em 6 h | mitigar no mesmo turno |
| Ticket | 3x | 24 h | 2 h | 10% em 24 h | corrigir com prazo no dia seguinte |
| Ticket | 1x | 3 dias | 6 h | 10% em 3 dias | planejar a correção na semana |

A janela curta confirma que a queima continua agora e evita alerta
por um pico já resolvido: as duas janelas precisam estar acima do
limiar ao mesmo tempo. Com SLO de 99%, queima de 14,4x significa
taxa de erro de 14,4% sustentada; 6x significa 6%; 3x significa 3%.

Tradução para a medição real deste projeto: sem instância pública permanente, a taxa de queima vale para a instância em operação e para o probe que o operador apontar para `/health`: com probe de 1 em 1 minuto são cerca de 43200 verificações no mês e o orçamento de 1% tolera cerca de 432 falhas; as janelas da tabela valem como estão, medidas sobre as requisições e probes reais.

Orçamento estourado no mês congela publicação de funcionalidade
nova até a confiabilidade voltar: só entra correção de incidente,
segurança e dado errado, registrada no CHANGELOG.

## Escalação

- Dono do projeto: Manoel Victor Duarte. Incidente de página
  imediata, veredito ou dado errado no ar e suspeita de segurança
  sobem para ele na hora, com sintoma, horário da primeira falha,
  HEAD publicado e o que já foi tentado.
- Quem detectar abre issue no repositório com esses quatro dados e
  mantém a issue como registro único do incidente até o fechamento.
- Suspeita de segurança segue também `SECURITY.md` e, quando
  existir, `docs/INCIDENT-RESPONSE.md`, sem esperar o fim do
  diagnóstico de disponibilidade.

## Pós-incidente

Sem culpa e na mesma passada do fechamento: causa, impacto com
horário de início e fim, orçamento de erro consumido, correção
aplicada, teste de regressão que reprova o defeito antigo e trava
nova no checklist ou no CI quando o defeito puder voltar. O resumo
vai para a issue do incidente e para o CHANGELOG quando o usuário
foi afetado. Se o runbook não cobriu o caso, ele é atualizado no
mesmo commit da correção.
