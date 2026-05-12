#!/usr/bin/env bash
# Weekly automated backup verification.
#
# Spins a disposable sandbox Postgres container, restores the latest
# pg_dump from B2, runs integrity checks, and posts the result to Slack.
#
# Cron schedule (see ops cron):
#   0 3 * * 0 /opt/promptlab/infra/scripts/backup-verify.sh
#
# Required env:
#   B2_APPLICATION_KEY_ID, B2_APPLICATION_KEY, B2_BUCKET
#   AGE_KEY_FILE
#   SLACK_WEBHOOK_URL  — optional; posts the result if set
#
# Exit codes:
#   0 — verification passed
#   1 — verification failed (Slack notified + non-zero exit)

set -Eeuo pipefail
trap 'echo "[backup-verify] FAILED at line $LINENO" >&2' ERR

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

WORKDIR="$(mktemp -d)"
trap 'rm -rf "$WORKDIR"' EXIT

SANDBOX_NAME="promptlab_backup_verify_$(date +%s)"
LOGFILE="$WORKDIR/restore.log"

cleanup_sandbox() {
  docker rm -f "$SANDBOX_NAME" >/dev/null 2>&1 || true
}
trap 'cleanup_sandbox; rm -rf "$WORKDIR"' EXIT

post_slack() {
  local emoji="$1" text="$2"
  if [[ -n "${SLACK_WEBHOOK_URL:-}" ]]; then
    curl -fsS -X POST -H 'content-type: application/json' \
      -d "$(jq -n --arg t "$emoji $text" '{text:$t}')" \
      "$SLACK_WEBHOOK_URL" >/dev/null || true
  fi
}

echo "[backup-verify] $(date -u +%FT%TZ) sandbox=$SANDBOX_NAME"

# 1. Spin sandbox Postgres
echo "[backup-verify] starting sandbox postgres..."
docker run -d --name "$SANDBOX_NAME" \
  -e POSTGRES_PASSWORD=verify \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_DB=postgres \
  postgres:16-alpine >/dev/null

# Wait for ready
for i in $(seq 1 30); do
  if docker exec "$SANDBOX_NAME" pg_isready -U postgres >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

# 2. Restore latest dump (re-use restore script in --logical mode)
PG_SUPERUSER_PASSWORD=verify \
  SANDBOX_DB=verify_db \
  PGHOST=127.0.0.1 \
  PGPORT="$(docker port "$SANDBOX_NAME" 5432/tcp | awk -F: '{print $2}')" \
  "$REPO_ROOT/infra/scripts/restore-from-b2.sh" --logical \
  > "$LOGFILE" 2>&1 || {
    post_slack ":rotating_light:" "PromptLab weekly backup verify FAILED: see $LOGFILE"
    cat "$LOGFILE" >&2
    exit 1
  }

# 3. Row-count sanity
ROWCOUNT="$(docker exec -e PGPASSWORD=verify "$SANDBOX_NAME" \
  psql -U postgres -d verify_db -t \
  -c "SELECT count(*) FROM extracted_records;" 2>/dev/null | tr -d ' \n' || echo 0)"

# 4. Audit-tail freshness: last audit event must be within last 25h
LAST_AUDIT_AGE_HOURS="$(docker exec -e PGPASSWORD=verify "$SANDBOX_NAME" \
  psql -U postgres -d verify_db -t \
  -c "SELECT EXTRACT(EPOCH FROM (now() - max(created_at))) / 3600
      FROM audit_events;" 2>/dev/null | tr -d ' \n' || echo 999)"

# 5. Decide pass / fail
PASS=1
if [[ "$ROWCOUNT" -lt 1 ]]; then
  PASS=0
  REASON="row count is zero"
fi
if [[ "${LAST_AUDIT_AGE_HOURS%%.*}" -gt 25 ]]; then
  PASS=0
  REASON="${REASON:-} audit_events tail older than 25h (=${LAST_AUDIT_AGE_HOURS}h)"
fi

# 6. Write evidence log
EVIDENCE_DIR="${EVIDENCE_DIR:-/var/promptlab/evidence/backup-verify}"
mkdir -p "$EVIDENCE_DIR"
EVIDENCE_FILE="$EVIDENCE_DIR/$(date -u +%Y-%m-%d).md"
{
  echo "# Backup verify — $(date -u +%FT%TZ)"
  echo
  echo "- sandbox: $SANDBOX_NAME"
  echo "- extracted_records count: $ROWCOUNT"
  echo "- last audit age (hours): $LAST_AUDIT_AGE_HOURS"
  echo "- pass: $PASS"
  echo "- reason: ${REASON:-OK}"
} > "$EVIDENCE_FILE"

if [[ $PASS -eq 1 ]]; then
  post_slack ":white_check_mark:" "PromptLab weekly backup verify OK (records=$ROWCOUNT, audit age=${LAST_AUDIT_AGE_HOURS}h)"
  echo "[backup-verify] OK"
  exit 0
else
  post_slack ":rotating_light:" "PromptLab weekly backup verify FAILED: $REASON"
  echo "[backup-verify] FAIL: $REASON" >&2
  exit 1
fi
