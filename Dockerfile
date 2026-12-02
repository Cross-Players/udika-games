FROM node:22-alpine AS punch-calm-builder
WORKDIR /build
RUN apk add --no-cache zip
COPY games/punch-calm/package.json games/punch-calm/package-lock.json ./
RUN npm ci
COPY games/punch-calm ./
ARG PUNCH_CALM_BASE=/punch-calm/
ARG PUNCH_CALM_SITE_URL=https://games.udika.com.vn/punch-calm
ARG PUNCH_CALM_COMMIT=bddc1a9
ENV VITE_BASE=${PUNCH_CALM_BASE}
ENV VITE_SITE_URL=${PUNCH_CALM_SITE_URL}
ENV PC_COMMIT=${PUNCH_CALM_COMMIT}
RUN node scripts/prepare-assets.mjs --event \
  && npx tsc --noEmit \
  && npx vite build --base ${PUNCH_CALM_BASE} \
  && node scripts/build-sw.mjs dist \
  && node scripts/check-base.mjs dist ${PUNCH_CALM_BASE} \
  && node scripts/package-web.mjs ${PUNCH_CALM_BASE}

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000 DATA_DIR=/app/data
COPY package.json ./
COPY server.js ./
COPY src ./src
COPY public ./public
COPY games/punch-calm/server ./games/punch-calm/server
COPY --from=punch-calm-builder /build/dist ./public/punch-calm
RUN mkdir -p /app/data && chown -R node:node /app/data
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -qO- http://127.0.0.1:3000/api/health >/dev/null || exit 1
CMD ["node", "server.js"]
