# Política de Segurança — caixa-split

## Como reportar uma vulnerabilidade

Abra uma issue privada no repositório ou envie e-mail para **victorduarterabelo@gmail.com** com o assunto `[caixa-split] vulnerabilidade`. Prazo de resposta: **até 5 dias úteis**; correção de item crítico (P0): **até 24h** após a confirmação. Não divulgue a vulnerabilidade publicamente antes da correção.

## O que o projeto faz com dados

- **Não coleta dado pessoal.** A razão de vendas enviada à API é processada em memória e descartada; só o **resumo agregado** da simulação (totais, gap, série diária de saldos) é persistido no SQLite.
- **Não há conta de usuário nem login.** A única credencial é a chave de API do servidor (`X-Api-Key`), que vive em variável de ambiente e nunca é commitada.
- **Não há integração com PSP, banco ou contabilidade.** O projeto é um simulador offline por desenho.

## Controles implementados

- Chave de API obrigatória em `/v1`; gerada no boot se ausente; persistida em arquivo 0600 (`<dir-do-db>/.api-key`, fora do Git) e reutilizada nos boots seguintes — o valor NUNCA é impresso no log (A11).
- Validação de entrada com Zod em todos os endpoints (tipos, faixas, tamanhos, datas).
- Limite de payload 1 MB; timeout de 30 s; rate limit 60/min por chave com `Retry-After`.
- Security headers via Helmet (CSP restritiva sem `unsafe-inline`, HSTS, nosniff, frame-ancestors none).
- Erros genéricos ao cliente; logs sem dados sensíveis e sem corpo de requisição.
- Idempotência por `Idempotency-Key`; persistência append-only (simulações nunca são editadas nem apagadas pela API).
- CI bloqueante: Gitleaks (histórico completo), npm audit HIGH/CRITICAL, Semgrep ERROR com SARIF, Trivy (imagem + filesystem), dependency review em PRs, Actions fixadas por SHA com `actions.lock` verificado no CI, SBOM CycloneDX da imagem como artefato.
- Docker: imagem multi-stage, usuário não-root, sem segredo em layer, sem npm no runtime.

## Resposta a incidente

1. **Conter:** revogar/rotacionar a chave de API afetada (`CAIXA_SPLIT_API_KEY`); derrubar o container se houver exploração ativa.
2. **Erradicar:** corrigir a causa (código, dependência ou configuração) e rodar a suíte completa + teste adversário.
3. **Recuperar:** novo deploy com a correção; validar o CI verde no main.
4. **Comunicar:** quem usa a instância afetada é avisado pelo canal usado para o reporte.
5. **Registrar:** post-mortem curto no `THREAT-MODEL.md` (o que aconteceu, o que mudou, gatilho de revisita).

Ver `docs/THREAT-MODEL.md` para o modelo de ameaças completo.
