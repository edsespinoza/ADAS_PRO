# Builder em Debian (glibc) — o pacote npm `deno` (devDependency, só p/ testes)
# lança "Musl is not supported" em imagens Alpine.
FROM node:20-slim AS builder
WORKDIR /app

# Variáveis necessárias para o build estático (geração de supabase-config/CSP).
# Passe via --build-arg ou docker compose build.args; evite bakear segredos reais.
ARG SUPABASE_URL=""
ARG SUPABASE_ANON_KEY=""
ARG DEMO_ENABLED="false"
ARG SITE_URL="https://adaspro.com.br"
ENV SUPABASE_URL=${SUPABASE_URL} \
    SUPABASE_ANON_KEY=${SUPABASE_ANON_KEY} \
    DEMO_ENABLED=${DEMO_ENABLED} \
    SITE_URL=${SITE_URL}

COPY package.json package-lock.json* ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.27-alpine AS runner
COPY --from=builder /app /usr/share/nginx/html
# Usa o nginx.conf regenerado no build (CSP/hashes sincronizados com os artefatos gerados).
COPY --from=builder /app/nginx.conf /etc/nginx/conf.d/default.conf
# Remove artefatos sensíveis/não públicos que podem ter sido copiados do builder.
# Mantém apenas o necessário para servir o site estático e APIs estáticas.
RUN rm -rf \
      /usr/share/nginx/html/.env \
      /usr/share/nginx/html/.env.local \
      /usr/share/nginx/html/.env.* \
      /usr/share/nginx/html/node_modules \
      /usr/share/nginx/html/supabase \
      /usr/share/nginx/html/sql \
      /usr/share/nginx/html/tests \
      /usr/share/nginx/html/scripts \
      /usr/share/nginx/html/mcp-servers \
      /usr/share/nginx/html/memory \
      /usr/share/nginx/html/security \
      /usr/share/nginx/html/.git \
      /usr/share/nginx/html/.vercel \
      /usr/share/nginx/html/.claude \
      /usr/share/nginx/html/.augment \
      /usr/share/nginx/html/.agents \
      /usr/share/nginx/html/token_ \
      /usr/share/nginx/html/docker-compose*.yml \
      /usr/share/nginx/html/Dockerfile \
      /usr/share/nginx/html/opencode.json \
      /usr/share/nginx/html/package*.json \
      /usr/share/nginx/html/tsconfig.json \
      /usr/share/nginx/html/deno.lock \
      /usr/share/nginx/html/skills-lock.json \
      /usr/share/nginx/html/mcp-manager.sh \
    && find /usr/share/nginx/html -maxdepth 1 -type f -name '*.md' -delete \
    && touch /var/run/nginx.pid \
    && chown -R nginx:nginx /usr/share/nginx/html /var/cache/nginx /var/run/nginx.pid
USER nginx
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/ >/dev/null 2>&1 || exit 1
CMD ["nginx", "-g", "daemon off;"]
