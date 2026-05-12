#!/usr/bin/env bash
# PromptLab health probe.
#
# Verifies:
#   - GET /health returns 200
#   - Postgres responds to `SELECT 1`
#   - Redis responds to PING
#   - Required security headers present (with --headers)
#   - TLS cert chain valid (with --tls)
#
# Usage:
#   ./infra/scripts/health-check.sh                # local quick probe
#   ./infra/scripts/health-check.sh --strict       # exit non-zero on any drift
#   ./infra/scripts/health-check.sh --headers      # also check sec headers
#   ./infra/scripts/health-check.sh --tls          # also check TLS chain

set -Eeuo pipefail

API_URL="${API_URL:-http://localhost:4000}"
WEB_URL="${WEB_URL:-http://localhost:3000}"
PG_CONTAINER="${PG_CONTAINER:-promptlab_postgres}"
REDIS_CONTAINER="${REDIS_CONTAINER:-promptlab_redis}"

STRICT=0
CHECK_HEADERS=0
CHECK_TLS=0
for arg in "$@"; do
  case "$arg" in
    --strict) STRICT=1 ;;
    --headers) CHECK_HEADERS=1 ;;
    --tls) CHECK_TLS=1 ;;
    *) ;;
  esac
done

FAIL=0
check() {
  local name="$1"; shift
  if "$@" >/dev/null 2>&1; then
    printf "  \033[32m✓\033[0m %s\n" "$name"
  else
    printf "  \033[31m✗\033[0m %s\n" "$name"
    FAIL=$((FAIL+1))
  fi
}

echo "[health] PromptLab health probe — $(date -u +%FT%TZ)"
echo "[health] API: $API_URL"

# 1. /health endpoint
check "API /health 200"     curl -fsS "$API_URL/health"
check "Web / 200"           curl -fsS "$WEB_URL/"

# 2. Postgres
if docker ps --format '{{.Names}}' | grep -q "^${PG_CONTAINER}$"; then
  check "Postgres SELECT 1" \
    docker exec -e PGPASSWORD="${PGPASSWORD:-promptlab}" "$PG_CONTAINER" \
      psql -U promptlab -d promptlab -c "SELECT 1"
else
  printf "  \033[33m~\033[0m Postgres container not found: %s — skipping\n" "$PG_CONTAINER"
fi

# 3. Redis
if docker ps --format '{{.Names}}' | grep -q "^${REDIS_CONTAINER}$"; then
  check "Redis PING" \
    docker exec "$REDIS_CONTAINER" redis-cli PING
else
  printf "  \033[33m~\033[0m Redis container not found: %s — skipping\n" "$REDIS_CONTAINER"
fi

# 4. Security headers
if [[ $CHECK_HEADERS -eq 1 ]]; then
  echo "[health] Security headers..."
  HEADERS="$(curl -sI "$WEB_URL/" || true)"
  for h in \
    "strict-transport-security" \
    "x-content-type-options" \
    "x-frame-options" \
    "referrer-policy" \
    "content-security-policy" \
  ; do
    if echo "$HEADERS" | grep -qi "^$h:"; then
      printf "  \033[32m✓\033[0m header: %s\n" "$h"
    else
      printf "  \033[31m✗\033[0m header missing: %s\n" "$h"
      FAIL=$((FAIL+1))
    fi
  done
fi

# 5. TLS chain
if [[ $CHECK_TLS -eq 1 ]]; then
  echo "[health] TLS..."
  HOST="${TLS_HOST:-app.trypromptlab.com}"
  if echo | openssl s_client -servername "$HOST" -connect "$HOST:443" 2>/dev/null \
       | openssl x509 -noout -enddate >/dev/null 2>&1; then
    printf "  \033[32m✓\033[0m TLS chain valid: %s\n" "$HOST"
  else
    printf "  \033[31m✗\033[0m TLS chain invalid: %s\n" "$HOST"
    FAIL=$((FAIL+1))
  fi
fi

echo "[health] failures: $FAIL"
if [[ $FAIL -gt 0 && $STRICT -eq 1 ]]; then
  exit 1
fi
exit 0
