# syntax=docker/dockerfile:1

FROM node:24-bookworm-slim AS dependencies
WORKDIR /workspace
RUN corepack enable && corepack prepare pnpm@10.26.1 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY artifacts/api-server/package.json ./artifacts/api-server/package.json
COPY artifacts/fibra/package.json ./artifacts/fibra/package.json
COPY artifacts/mockup-sandbox/package.json ./artifacts/mockup-sandbox/package.json
COPY lib/api-client-react/package.json ./lib/api-client-react/package.json
COPY lib/api-spec/package.json ./lib/api-spec/package.json
COPY lib/api-zod/package.json ./lib/api-zod/package.json
COPY lib/db/package.json ./lib/db/package.json
COPY scripts/package.json ./scripts/package.json
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

COPY . .

FROM dependencies AS web-build
ENV BASE_PATH=/ \
    NODE_ENV=production \
    PORT=4173
RUN pnpm --filter @workspace/fibra run build

FROM dependencies AS api-build
RUN pnpm --filter @workspace/api-server run build

FROM node:24-bookworm-slim AS api
WORKDIR /app
ENV NODE_ENV=production \
    PORT=8080 \
    DB_MIGRATIONS_DIR=/app/migrations
COPY --from=api-build --chown=node:node /workspace/artifacts/api-server/dist ./dist
COPY --from=api-build --chown=node:node /workspace/lib/db/drizzle ./migrations
USER node
EXPOSE 8080
CMD ["node", "/app/dist/index.mjs"]

FROM node:24-bookworm-slim AS web
WORKDIR /app
ENV NODE_ENV=production \
    PORT=8081
COPY --from=web-build --chown=node:node /workspace/artifacts/fibra/dist/public ./public
COPY --chown=node:node artifacts/fibra/server.mjs ./server.mjs
USER node
EXPOSE 8081
CMD ["node", "server.mjs"]
