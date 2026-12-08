# Telas do sistema (build de produção ligado à API em /api) servidas pelo Caddy, que também
# cuida do HTTPS automático e repassa /api para o backend (EST-04).
FROM node:24-alpine AS telas
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build:api

FROM caddy:2-alpine
COPY infra/web/Caddyfile /etc/caddy/Caddyfile
COPY --from=telas /app/dist /srv
