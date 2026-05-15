# syntax=docker/dockerfile:1.7
#
# Multi-stage build for @promptlab/api.
#
# Stages:
#   deps      — install full workspace deps (dev + prod) for the builder
#   builder   — compile TS, build workspace packages, generate Prisma client,
#               and run `pnpm deploy` to materialize a self-contained
#               prod-only node_modules under /out
#   runner    — final image: dist + deployed prod tree + non-root user
#
# `pnpm deploy --prod` is the right primitive here: it produces a flat,
# self-contained app tree with workspace symlinks resolved and dev deps
# removed — far smaller than the hoisted-store layout used during build.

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
# Deploy a self-contained prod tree to /out. Strips dev deps and resolves
# `workspace:*` references into copied directories so the runtime image
# doesn't need the hoisted .pnpm store.
RUN pnpm --filter @promptlab/api deploy --prod /out

FROM node:20-alpine AS runner
RUN apk add --no-cache tini openssl ca-certificates postgresql-client wget
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=4000

# Deployed app — dist, prisma schema, prod node_modules, package.json.
# `pnpm deploy` placed everything under /out with package-relative paths
# so we can drop it in /app directly. --chown bakes ownership into the
# layer to avoid a duplicate chown layer that would inflate the image.
COPY --chown=node:node --from=builder /out /app
# Bring the compiled JS that lives outside the workspace `files` field.
COPY --chown=node:node --from=builder /repo/apps/api/dist /app/dist
COPY --chown=node:node --from=builder /repo/apps/api/prisma /app/prisma

# Entrypoint helpers — chmod + chown in the same RUN to avoid extra layers.
COPY apps/infra/scripts/migrate.sh /app/migrate.sh
COPY apps/infra/scripts/api-entrypoint.sh /app/api-entrypoint.sh
RUN chmod +x /app/migrate.sh /app/api-entrypoint.sh \
 && chown node:node /app/migrate.sh /app/api-entrypoint.sh

# Drop root. `node` (uid 1000) ships pre-provisioned in node:20-alpine.
USER node

# Healthcheck — used by compose to gate dependent services.
HEALTHCHECK --interval=10s --timeout=3s --retries=10 --start-period=20s \
  CMD wget -qO- http://127.0.0.1:4000/health >/dev/null || exit 1
EXPOSE 4000
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["/app/api-entrypoint.sh"]
