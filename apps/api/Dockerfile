# syntax=docker/dockerfile:1.7
FROM node:20-alpine AS deps
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY packages/ports/package.json packages/ports/
COPY packages/events/package.json packages/events/
COPY packages/types/package.json packages/types/
RUN pnpm install --frozen-lockfile

FROM node:20-alpine AS builder
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate
WORKDIR /repo
COPY --from=deps /repo/node_modules ./node_modules
COPY --from=deps /repo/apps/api/node_modules ./apps/api/node_modules
COPY --from=deps /repo/packages ./packages
COPY . .
RUN pnpm --filter @promptlab/types build
RUN pnpm --filter @promptlab/events build
RUN pnpm --filter @promptlab/ports build
RUN pnpm --filter @promptlab/api prisma:generate
RUN pnpm --filter @promptlab/api build

FROM node:20-alpine AS runner
RUN apk add --no-cache tini openssl ca-certificates postgresql-client wget
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=4000
COPY --from=builder /repo/apps/api/dist ./dist
COPY --from=builder /repo/apps/api/package.json ./
COPY --from=builder /repo/apps/api/prisma ./prisma
# Copy the entire workspace node_modules so pnpm symlinks resolve.
# This is needed because apps/api/node_modules is a directory of symlinks
# pointing into the hoisted /repo/node_modules/.pnpm/ store.
COPY --from=builder /repo/node_modules /repo/node_modules
COPY --from=builder /repo/apps/api/node_modules /repo/apps/api/node_modules
COPY --from=builder /repo/packages /repo/packages
RUN ln -s /repo/apps/api/node_modules ./node_modules
# migrate.sh — DB schema sync + raw-SQL trigger application.
# Invoked by api-entrypoint.sh on container boot. Idempotent.
COPY apps/infra/scripts/migrate.sh /app/migrate.sh
COPY apps/infra/scripts/api-entrypoint.sh /app/api-entrypoint.sh
RUN chmod +x /app/migrate.sh /app/api-entrypoint.sh
# Healthcheck — used by compose to gate dependent services.
HEALTHCHECK --interval=10s --timeout=3s --retries=10 --start-period=20s \
  CMD wget -qO- http://127.0.0.1:4000/health >/dev/null || exit 1
EXPOSE 4000
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["/app/api-entrypoint.sh"]
