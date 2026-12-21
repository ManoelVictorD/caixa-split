# Produto — caixa-split — Simulador de caixa com split payment

Simulador de caixa com split payment da reforma tributária — veja o rombo dia a dia antes de 2027.

## Persona
Quem sente a dor que este projeto resolve, no contexto de uso real
descrito no README. Sem persona inventada além do uso documentado.

## Métrica de sucesso
A tarefa principal conclui sem erro e sem vazamento: suíte verde,
console limpo, demonstração abrindo e fluxo principal executável de
ponta a ponta por um usuário novo seguindo o "Como usar".

## Critérios de aceite
- Fluxo principal funciona como documentado, com estados de erro claros.
- Nenhum dado sai do dispositivo/serviço sem necessidade declarada
  (ver PRIVACY.md quando aplicável).
- Acessível por teclado, com foco visível e movimento reduzido.
- Regressão coberta por teste automatizado no CI.

## Árvore de oportunidade e solução (OST)

Método de Teresa Torres (Product Talk), registrado em 2026-12-21 na
passada ESP-01. A North Star já declarada neste documento é a tarefa
principal concluir sem erro e sem vazamento; aqui ela se mede, como
definição registrada e sem telemetria, por simulações completas com
gap de capital de giro calculado em teste e pela suíte verde no CI.
Nenhuma razão de vendas enviada é coletada para medir uso.

Resultado mensurável buscado: a empresa B2B enxerga, dia a dia e antes
de agosto de 2027, quanto caixa some com o split payment, qual o pico
do gap de capital de giro e em que data ele acontece, para negociar
limite com calma em vez de descobrir na urgência.

Oportunidades do cliente, derivadas da dor documentada no README:

1. Calculadora de imposto mostra o tributo por operação, mas ninguém
   simula o caixa dia a dia com a retenção na liquidação.
2. O rombo aparece quando o caixa aperta, tarde para negociar capital
   de giro em boas condições.
3. Fase, meio de pagamento e devolução de excedente mudam o resultado,
   e planilha manual erra justamente nessas combinações.

Soluções comparadas para a oportunidade principal (a primeira):

| Solução | Como atacaria | Decisão e motivo |
|---|---|---|
| Simulador de caixa com série diária, gap, excedente e impacto mês a mês (adotada) | Recebe razão de vendas em JSON ou CSV, ou gera razão sintética, e aplica fase, meio de pagamento e premissas editáveis versionadas | Adotada: responde à pergunta de caixa, não só à de imposto, com premissa explícita e editável em data/tax-rates.json |
| Planilha modelo distribuída para preenchimento manual | Fórmulas prontas para a empresa adaptar | Descartada: cada adaptação quebra uma premissa sem aviso, e fase por meio de pagamento vira gambiarra |
| Módulo dentro de ERP ou de contabilidade | Simulação acoplada ao sistema que já emite nota | Descartada como produto: depende de integração e de fornecedor; a API REST deixa esse caminho aberto para quem quiser embutir |

Teste de suposição antes da próxima evolução: a suposição mais arriscada
é que o pico do gap, com data, é o número que destrava a conversa com o
banco e com o contador. Antes de ampliar meios de pagamento ou fases,
apresentar a simulação de uma razão sintética a contadores e gestores
financeiros e registrar se eles apontam o gap como decisão acionável.
Limiar declarado como hipótese, antes do teste: pelo menos 7 de 10
participantes dizem, sem indução, quanto de limite negociariam e até
quando, usando o pico e a data mostrados. Abaixo disso, revê-se a
apresentação do gap antes de adicionar regra nova.

## Classificação de Kano das funcionalidades

Método de Kano e outros (1984), baseline A158. Origem: hipótese
registrada com evidência do README e do motor real, sem amostra de
empresas; coeficientes só com amostra futura. Regra de decisão:
obrigatória incompleta reprova o lançamento; indiferente e reversa não
entram sem justificativa registrada. O aviso de que simulador não é
consultoria tributária acompanha qualquer lançamento.

| Funcionalidade | Classe | Justificativa |
|---|---|---|
| Série diária de saldo com e sem split, por fase e meio de pagamento | Obrigatória | É a pergunta que o produto existe para responder |
| Premissas editáveis e versionadas, nada fixo no código, com fonte legal citada | Obrigatória | Alíquota e prazo mudam; premissa escondida transformaria simulação em afirmação falsa |
| Gap de capital de giro com pico e data | Desempenho | Quanto mais preciso o pico, melhor a negociação de limite |
| Devolução de excedente em até 3 dias úteis após a apuração no modelo | Desempenho | O retorno do excedente muda o tamanho real do rombo |
| Razão sintética gerada para testar sem expor vendas reais | Atrativa | Quem não quer subir a razão verdadeira ainda assim enxerga o efeito |
| Painel web com gráfico dia a dia servido pela própria API | Atrativa | Gestor que esperava só API ganha leitura visual imediata |
| Integração com PSP real para reter de verdade | Reversa | Sairia de simulação para operação financeira regulada, fora do escopo declarado; fora |
| Emissão de nota fiscal e apuração oficial | Indiferente | É trabalho do ERP e do contador; não melhora a decisão de caixa simulada |
