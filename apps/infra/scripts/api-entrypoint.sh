#!/bin/sh
# PromptLab API entrypoint.
#
# Runs schema sync (`migrate.sh`) once at boot, then exec's the Node
# server. This collapses the previous one-shot `migrate` compose
# service into the API container's startup — fewer moving parts in
# `docker compose ps`, and the user can't see a confusing "migrate
# (exited 0)" row sitting alongside healthy services.
#
# Idempotent: `prisma db push` no-ops when the schema is in sync, and
# the trigger SQL files all `CREATE OR REPLACE` so re-runs are safe.

set -e

/app/migrate.sh

exec node /app/dist/apps/api/src/server.js
