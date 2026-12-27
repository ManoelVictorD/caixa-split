# SLO e recuperação — caixa-split — Simulador de caixa com split payment

- **Objetivo:** demonstração/serviço disponível e íntegro; orçamento
  de erro mensal de 1% das verificações de uptime (quando há uptime).
- **Detecção:** workflow de uptime/console do CI; falha abre alerta e
  só fecha com recuperação verificada, nunca por silêncio.
- **Recuperação:** rollback pela release anterior (docs/ROLLBACK.md);
  dado local do usuário não é tocado pela recuperação.
- **Revisão:** SLO e orçamento revistos a cada rotação de especialistas.

## Quando chamar uma pessoa (2026-12-27)

Este simulador nao tem workflow de uptime proprio; o sinal que chama
uma pessoa vem do CI e de relato de uso. O criterio e: simulacao de
split payment devolvendo divisao errada entre fornecedor e fisco, com
correcao possivel na hora (reverter a regra de aliquota ou a release) e
decisao de preco sendo tomada sobre o numero errado. Erro cosmetico do
painel ou falha de verificacao visual espera o horario comercial.
