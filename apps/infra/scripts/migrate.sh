#!/bin/sh
# PromptLab DB migrator — one-shot service.
#
# Runs inside `promptlab-dev-api:latest` (same image as the API).
# 1. Sync Prisma schema → DB (creates tables, enums, indexes).
# 2. Apply raw-SQL trigger migrations that `prisma db push` skips
#    (audit-immutability, tsvector-fts, seat-count, analytics-MVs).
#
# Idempotent: re-running is safe.

set -e

echo "[migrate] Waiting for Postgres at $DATABASE_URL ..."
PGHOST=$(echo "$DATABASE_URL" | sed -E 's|.*@([^:/]+).*|\1|')
PGPORT=$(echo "$DATABASE_URL" | sed -E 's|.*:([0-9]+)/.*|\1|')
PGUSER=$(echo "$DATABASE_URL" | sed -E 's|.*//([^:]+):.*|\1|')
until pg_isready -h "$PGHOST" -p "${PGPORT:-5432}" -U "$PGUSER" >/dev/null 2>&1; do
  sleep 1
done
echo "[migrate] Postgres ready."

cd /app
echo "[migrate] prisma db push (schema sync) ..."
./node_modules/.bin/prisma db push --schema /app/prisma/schema.prisma --skip-generate --accept-data-loss

echo "[migrate] Applying raw-SQL trigger / MV migrations ..."
for m in /app/prisma/migrations/*/migration.sql; do
  name=$(basename "$(dirname "$m")")
  echo "[migrate]   → $name"
  # IF NOT EXISTS / OR REPLACE keep these idempotent.
  # Suppress non-fatal warnings (e.g. trigger already exists).
  psql "$DATABASE_URL" -v ON_ERROR_STOP=0 -q -f "$m" 2>&1 | grep -vE "^(NOTICE|INSERT|REFRESH|CREATE|DROP|UPDATE|DELETE|SET|BEGIN|COMMIT|\s*$)" || true
done

echo "[migrate] Done."
