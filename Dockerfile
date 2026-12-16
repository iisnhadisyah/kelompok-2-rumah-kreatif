
# Tahap 1: Dependency
FROM node:20-alpine AS dependencies

WORKDIR /app

COPY aplikasi/package*.json ./

RUN npm ci --omit=dev


# Tahap 2: Produksi
FROM node:20-alpine AS production

ENV NODE_ENV=production
ENV APP_PORT=4002
ENV APP_HOST=0.0.0.0

WORKDIR /app

COPY --from=dependencies /app/node_modules ./node_modules
COPY --chown=node:node aplikasi/package*.json ./
COPY --chown=node:node aplikasi/server.js ./server.js
COPY --chown=node:node aplikasi/config ./config
COPY --chown=node:node aplikasi/database ./database
COPY --chown=node:node aplikasi/lib/auth.js ./lib/auth.js
COPY --chown=node:node aplikasi/public ./public
COPY --chown=node:node aplikasi/data ./data

RUN chown -R node:node /app

USER node

EXPOSE 4002

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4002/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["npm", "start"]
