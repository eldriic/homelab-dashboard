FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
# une seule dépendance, version figée + intégrité du lockfile, sans scripts d'installation
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY lib.js server.js things.js settings.js projets.js ./
COPY --chmod=755 docker-entrypoint.sh /usr/local/bin/
COPY public ./public
COPY config ./config
ENV NODE_ENV=production \
    PORT=3000 \
    DATA_DIR=/data \
    CONFIG_FILE=/config/accueil.json \
    TZ=Europe/Paris \
    USE_BUILTIN_RIPGREP=0
# Avancement : git (copie des dépôts) et Claude Code en CLI (version figée), lancés par le serveur à 9 h
RUN apk add --no-cache tzdata git ripgrep su-exec \
 && npm install -g @anthropic-ai/claude-code@2.1.334 && npm cache clean --force \
 && claude --version \
 && mkdir -p /data && chown node:node /data
# root au démarrage seulement : l'entrypoint corrige les droits de /data puis passe à « node »
EXPOSE 3000
HEALTHCHECK --interval=60s --timeout=5s CMD wget -qO- http://127.0.0.1:3000/healthz || exit 1
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "server.js"]
