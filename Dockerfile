FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
# une seule dépendance, version figée + intégrité du lockfile, sans scripts d'installation
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY lib.js server.js things.js settings.js ./
COPY public ./public
COPY config ./config
ENV NODE_ENV=production \
    PORT=3000 \
    DATA_DIR=/data \
    CONFIG_FILE=/config/accueil.json \
    TZ=Europe/Paris
RUN apk add --no-cache tzdata && mkdir -p /data && chown node:node /data
USER node
EXPOSE 3000
HEALTHCHECK --interval=60s --timeout=5s CMD wget -qO- http://127.0.0.1:3000/healthz || exit 1
CMD ["node", "server.js"]
