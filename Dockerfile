# ---- build the web app ----
FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run typecheck && npx vite build

# ---- runtime ----
FROM node:24-alpine
# DATABASE_URL (Postgres) must be provided at run time; it is never baked into the image.
ENV NODE_ENV=production PORT=8787
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && npm install --no-save tsx && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY server ./server
COPY src/shared ./src/shared
COPY src/types.ts ./src/types.ts
USER node
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- "http://localhost:${PORT}/api/health" || exit 1
CMD ["npx", "tsx", "server/src/index.ts"]
