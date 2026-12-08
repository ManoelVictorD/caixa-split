# syntax=docker/dockerfile:1
# Multi-stage: build com TypeScript + compilação nativa do better-sqlite3,
# runtime mínimo, usuário não-root.
# Imagem base pinada por digest (A17/A32): Node 24.22.3-bookworm-slim.
# A tag aponta sempre para a mesma imagem, então o build de hoje é igual
# ao build de amanhã. Digest verificado no Docker Hub em 08/12/2026.
FROM node:24.22.3-bookworm-slim@sha256:873f586f3794f52281bd039bf02c048a0be08fde619338f9941bad1eb6b34530 AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
COPY data/tax-rates.json ./data/tax-rates.json
RUN npm run build && npm prune --omit=dev

# better-sqlite3 não tem prebuilt para todo alvo: o build stage instala as
# ferramentas de compilação (python3/make/g++) e compila o módulo nativo;
# o runtime só copia o node_modules já compilado e podado (sem dev deps).
FROM node:24.22.3-bookworm-slim@sha256:873f586f3794f52281bd039bf02c048a0be08fde619338f9941bad1eb6b34530 AS runtime
ENV NODE_ENV=production
WORKDIR /app
# Atualiza os pacotes Debian e remove o npm/npx do runtime: o npm embarcado
# traz dependências com HIGH/CRITICAL e não é necessário em runtime.
RUN apt-get update && apt-get upgrade -y && rm -rf /var/lib/apt/lists/* \
  && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
RUN groupadd -r caixasplit && useradd -r -g caixasplit caixasplit \
  && mkdir -p /app/data /app/tax-data && chown caixasplit:caixasplit /app/data /app/tax-data
COPY package.json package-lock.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/data/tax-rates.json ./tax-data/tax-rates.json
ENV CAIXA_SPLIT_TAX_DATA=/app/tax-data/tax-rates.json
ENV CAIXA_SPLIT_DB_PATH=/app/data/caixa-split.db
USER caixasplit
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/health').then(r=>{process.exit(r.ok?0:1)}).catch(()=>process.exit(1))"
CMD ["node", "dist/server.js"]
