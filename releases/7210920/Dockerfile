FROM node:24-bookworm-slim AS dependencies
WORKDIR /workspace
RUN corepack enable && corepack prepare pnpm@10.26.1 --activate
COPY . .
RUN pnpm install --frozen-lockfile

FROM dependencies AS web-build
ARG VITE_CLERK_PUBLISHABLE_KEY
ENV BASE_PATH=/ \
    NODE_ENV=production \
    PORT=4173 \
    VITE_CLERK_PUBLISHABLE_KEY=${VITE_CLERK_PUBLISHABLE_KEY}
RUN test -n "$VITE_CLERK_PUBLISHABLE_KEY" \
    && pnpm --filter @workspace/fibra run build

FROM dependencies AS api-build
RUN pnpm --filter @workspace/api-server run build

FROM node:24-bookworm-slim AS api
WORKDIR /app
ENV NODE_ENV=production \
    PORT=8080 \
    DB_MIGRATIONS_DIR=/app/migrations
COPY --from=api-build --chown=node:node /workspace/artifacts/api-server/dist ./dist
COPY --from=api-build --chown=node:node /workspace/lib/db/drizzle ./migrations
RUN mkdir -p /app/uploads && chown node:node /app/uploads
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
