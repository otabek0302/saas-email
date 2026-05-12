#!/usr/bin/env bash
# PromptLab production deploy via Docker Compose.
#
# Pulls the requested image tag for each service, runs migrations,
# and starts the stack with rolling restarts.
#
# Usage:
#   ./infra/scripts/deploy.sh <environment> <tag>
#   ./infra/scripts/deploy.sh production v1.2.3
#   ./infra/scripts/deploy.sh staging   $(git rev-parse --short HEAD)
#
# Required env (sourced from /etc/promptlab/deploy.env on the VPS):
#   REGISTRY            — container registry host (e.g. ghcr.io)
#   IMAGE_NAMESPACE     — owner/repo prefix (e.g. promptlab)
#   COMPOSE_FILE        — full path to production compose file
#   DEPLOY_ENV          — "production" / "staging"
#
# Idempotent. Safe to re-run.

set -Eeuo pipefail
trap 'echo "[deploy] FAILED at line $LINENO" >&2' ERR

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

ENVIRONMENT="${1:-${DEPLOY_ENV:-production}}"
TAG="${2:-}"

if [[ -z "$TAG" ]]; then
  echo "Usage: $0 <environment> <tag>" >&2
  exit 64
fi

# Load env from /etc/promptlab/deploy.env if present (production VPS),
# otherwise expect inline env from CI runner.
if [[ -f /etc/promptlab/deploy.env ]]; then
  # shellcheck disable=SC1091
  source /etc/promptlab/deploy.env
fi

REGISTRY="${REGISTRY:-ghcr.io}"
IMAGE_NAMESPACE="${IMAGE_NAMESPACE:-promptlab}"
COMPOSE_FILE="${COMPOSE_FILE:-$REPO_ROOT/infra/compose/${ENVIRONMENT}.yml}"

if [[ ! -f "$COMPOSE_FILE" ]]; then
  echo "[deploy] compose file not found: $COMPOSE_FILE" >&2
  exit 66
fi

# Record the deploy intent for rollback.sh
PREVIOUS_TAG_FILE=/var/promptlab/current-tag
if [[ -f "$PREVIOUS_TAG_FILE" ]]; then
  PREVIOUS_TAG="$(cat "$PREVIOUS_TAG_FILE")"
  echo "$PREVIOUS_TAG" > /var/promptlab/previous-tag
  echo "[deploy] previous tag saved: $PREVIOUS_TAG"
fi

echo "[deploy] ====================================="
echo "[deploy] environment : $ENVIRONMENT"
echo "[deploy] tag         : $TAG"
echo "[deploy] compose     : $COMPOSE_FILE"
echo "[deploy] ====================================="

# 1. Export the image tags so docker-compose substitution works
export PROMPTLAB_API_IMAGE="${REGISTRY}/${IMAGE_NAMESPACE}/api:${TAG}"
export PROMPTLAB_WEB_IMAGE="${REGISTRY}/${IMAGE_NAMESPACE}/web:${TAG}"
export PROMPTLAB_TAG="$TAG"

# 2. Pull
echo "[deploy] (1/6) Pulling images..."
docker compose -f "$COMPOSE_FILE" pull

# 3. Pre-deploy migrations
echo "[deploy] (2/6) Running migrations..."
docker compose -f "$COMPOSE_FILE" run --rm \
  -e PROMPTLAB_MIGRATION_ONLY=1 \
  api pnpm --filter @promptlab/api prisma:migrate-deploy

# 4. Bring stack up with rolling restart
echo "[deploy] (3/6) Restarting services..."
docker compose -f "$COMPOSE_FILE" up -d --remove-orphans

# 5. Wait for health
echo "[deploy] (4/6) Waiting for /health..."
HEALTH_URL="${HEALTH_URL:-http://localhost:4000/health}"
DEADLINE=$((SECONDS + 120))
while [[ $SECONDS -lt $DEADLINE ]]; do
  if curl -fsS "$HEALTH_URL" >/dev/null 2>&1; then
    echo "[deploy] healthy"
    break
  fi
  sleep 2
done
if ! curl -fsS "$HEALTH_URL" >/dev/null 2>&1; then
  echo "[deploy] /health never returned 200 — aborting" >&2
  exit 70
fi

# 6. Smoke test
echo "[deploy] (5/6) Smoke test..."
if [[ -x "$REPO_ROOT/infra/scripts/smoke-test.sh" ]]; then
  "$REPO_ROOT/infra/scripts/smoke-test.sh" || {
    echo "[deploy] smoke test failed — consider running rollback.sh" >&2
    exit 71
  }
fi

# 7. Record current tag for rollback
echo "$TAG" > "$PREVIOUS_TAG_FILE"
echo "[deploy] (6/6) Recorded current tag: $TAG"

echo "[deploy] OK — environment=$ENVIRONMENT tag=$TAG"
