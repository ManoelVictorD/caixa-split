# Plano de resposta a incidente — caixa-split

> Documento curto (baseline A26/A64): quem age, como conter, prazo, como
> comunicar e como registrar. Vale para vulnerabilidade no código, segredo
> vazado, dependência comprometida ou site fora do ar. Exercício tabletop
> simulado registrado em 13/12/2026 (fechamento da auditoria integral);
> próximo exercício trimestral até 2027-03-13.

## 1. Quem age

- **Responsável:** Manoel Victor Duarte (mantenedor do repositório).
- **Canal de reporte:** ver `SECURITY.md` (reporte privado; nunca issue
  pública para vulnerabilidade). Voz/vídeo/rosto não autenticam pedido
  sensível (deepfake — baseline A63): confirmar por canal conhecido.

## 2. Como conter (por tipo)

| Cenário | Contenção imediata |
|---|---|
| Segredo commitado | Revogar/rotacionar **antes** de apagar do histórico; verificar secret scanning + Gitleaks + TruffleHog |
| Dependência vulnerável/maliciosa | Fixar versão corrigida ou remover; match no CISA KEV = correção imediata (A60) |
| Action de CI comprometida | Voltar ao SHA anterior no `actions.lock`; revisar runs afetados; rotacionar segredos se houve exfiltração |
| Site/Pages comprometido ou fora do ar | Reverter o deploy (commit anterior), conferir CSP/security.txt e o console silencioso (A39) |
| Conta GitHub suspeita | Revogar tokens/sessões, revisar acessos e commits recentes, ativar passkey |

## 3. Prazos

- **Crítico (exploração ativa ou segredo vazado):** contenção em até 24 h.
- **Alto:** correção em até 7 dias. **Médio/baixo:** próximo ciclo, com
  registro no THREAT-MODEL.

## 4. Como comunicar

- Usuários: issue/Release notes no GitHub com o que houve, o que foi feito
  e o que cada um deve fazer. Se houver dado pessoal envolvido, avaliar
  comunicação à ANPD e aos titulares conforme a LGPD (ver THREAT-MODEL).

## 5. Como registrar

- Post-mortem curto (o que houve, causa raiz, correção, teste de regressão
  que impede a volta — A69, lição para a baseline) e THREAT-MODEL atualizado
  na mesma passada (baseline viva). MTTD/MTTR registrados quando houver
  incidente real ou simulado (A64).

## Comando de incidente (ESP-10, 2026-12-25)

O caixa-split simula, dia a dia, quanto do caixa some quando o split
payment retém IBS e CBS na liquidação. Incidente, aqui, é número de
retenção errado orientando decisão de capital de giro, chave de API
exposta ou a API do simulador fora do ar para quem integrou. A razão de
vendas enviada é processada em memória e descartada; o que persiste no
SQLite é só o resumo agregado, e é esse resumo que pode ficar
contaminado por um cálculo defeituoso. Papéis nomeados seguem o Google
SRE Workbook.

Abre-se o incidente quando um caso conhecido de conferência diverge do
esperado em qualquer fase ou meio de pagamento, quando respostas de erro
da API sobem de forma sustentada para requisições válidas, quando
tentativas com chave errada se repetem em rajada, ou quando chega relato
para victorduarterabelo@gmail.com com o assunto
`[caixa-split] vulnerabilidade`. Erro de cálculo confirmado não espera
janela de manutenção: ele contamina simulação nova a cada chamada.

Quem comanda é Manoel Victor Duarte: só ele autoriza revogar a chave,
derrubar o serviço, apagar resumos agregados contaminados ou declarar o
fim. Operações executa, com o mantenedor e apoio da Pôti, parando o
contêiner ou revertendo para a imagem e o commit íntegros anteriores,
trocando a variável de ambiente da `X-Api-Key` e rodando a suíte que
cobre retenção, excedente e gap antes de reabrir. Comunicação avisa quem
relatou em até cinco dias úteis, com correção crítica em até 24 horas
após a confirmação, e diz com todas as letras quais simulações da
janela afetada devem ser refeitas, lembrando que o simulador é
informativo e não substitui o contador da empresa.

A reversão tem três provas, não uma: caso de conferência fechando no
centavo, chave antiga recusada e chave nova aceita, e resumo agregado
regravado sem o período defeituoso ou marcado como descartado. Sem as
três, o serviço não volta a ser apresentado como confiável.

Documento vivo do estado: nota única com o sintoma, a fase e o meio de
pagamento afetados, horários, HEAD e imagem envolvidos, decisão do
comandante, destino dado aos resumos do SQLite e as três provas acima,
atualizada a cada mudança até o encerramento pelo comandante.
