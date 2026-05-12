#!/usr/bin/env bash
# Restore Postgres from Backblaze B2 backups.
#
# Two modes:
#   --logical  : restore from the latest nightly pg_dump (default, faster)
#   --pitr     : point-in-time recovery via WAL-G (requires WAL+base backups)
#
# Usage:
#   ./infra/scripts/restore-from-b2.sh --logical
#   ./infra/scripts/restore-from-b2.sh --pitr "2026-05-12 14:32:00 UTC"
#
# Required env:
#   B2_APPLICATION_KEY_ID, B2_APPLICATION_KEY  — Backblaze credentials
#   B2_BUCKET              — e.g. promptlab-backups-prod
#   AGE_KEY_FILE           — path to age private key for decrypting dumps
#   PG_SUPERUSER_PASSWORD  — Postgres superuser password
#   WALG_S3_PREFIX         — for --pitr (S3-compatible URL to wal-g prefix)
#
# Post-restore: runs smoke-test.sh against the restored database.

set -Eeuo pipefail
trap 'echo "[restore] FAILED at line $LINENO" >&2' ERR

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

MODE=""
TARGET_TIME=""
SANDBOX_DB="${SANDBOX_DB:-promptlab_restore}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --logical) MODE=logical; shift ;;
    --pitr)
      MODE=pitr
      TARGET_TIME="${2:-}"
      shift 2 || true ;;
    --sandbox-db)
      SANDBOX_DB="${2:?--sandbox-db requires a value}"
      shift 2 ;;
    *) echo "[restore] unknown arg: $1" >&2; exit 64 ;;
  esac
done

MODE="${MODE:-logical}"

require() {
  local var="$1"
  if [[ -z "${!var:-}" ]]; then
    echo "[restore] missing env: $var" >&2
    exit 64
  fi
}

require B2_APPLICATION_KEY_ID
require B2_APPLICATION_KEY
require B2_BUCKET
require AGE_KEY_FILE
require PG_SUPERUSER_PASSWORD

if [[ "$MODE" == "pitr" ]]; then
  require WALG_S3_PREFIX
  [[ -n "$TARGET_TIME" ]] || { echo "[restore] --pitr requires target time" >&2; exit 64; }
fi

# 1. Authenticate to B2
echo "[restore] (1/6) Authenticating to Backblaze B2..."
b2 authorize-account "$B2_APPLICATION_KEY_ID" "$B2_APPLICATION_KEY"

if [[ "$MODE" == "logical" ]]; then
  echo "[restore] (2/6) Logical restore from latest pg_dump..."

  # 2a. Find latest dump
  LATEST="$(b2 ls "b2://${B2_BUCKET}/dumps/" \
              | sort | tail -n1)"
  [[ -n "$LATEST" ]] || { echo "[restore] no dumps found" >&2; exit 70; }
  echo "[restore] latest dump: $LATEST"

  WORKDIR="$(mktemp -d)"
  trap 'rm -rf "$WORKDIR"' EXIT

  # 2b. Download + decrypt + decompress
  b2 download-file-by-name "$B2_BUCKET" "$LATEST" "$WORKDIR/dump.tar.zst.age"
  age -d -i "$AGE_KEY_FILE" -o "$WORKDIR/dump.tar.zst" "$WORKDIR/dump.tar.zst.age"
  zstd -d "$WORKDIR/dump.tar.zst" -o "$WORKDIR/dump.tar"

  # 2c. Create sandbox DB
  PGPASSWORD="$PG_SUPERUSER_PASSWORD" psql -U postgres -h localhost \
    -c "DROP DATABASE IF EXISTS $SANDBOX_DB;"
  PGPASSWORD="$PG_SUPERUSER_PASSWORD" psql -U postgres -h localhost \
    -c "CREATE DATABASE $SANDBOX_DB;"

  # 2d. Restore
  echo "[restore] (3/6) pg_restore into $SANDBOX_DB..."
  PGPASSWORD="$PG_SUPERUSER_PASSWORD" pg_restore --no-owner --no-privileges \
    -h localhost -U postgres -d "$SANDBOX_DB" \
    --jobs=4 \
    "$WORKDIR/dump.tar"

elif [[ "$MODE" == "pitr" ]]; then
  echo "[restore] (2/6) PITR restore via wal-g, target = $TARGET_TIME"

  RESTORE_DIR="${RESTORE_DIR:-/var/lib/postgresql/restore}"
  rm -rf "$RESTORE_DIR" && mkdir -p "$RESTORE_DIR"

  echo "[restore] (3/6) Fetching latest base backup..."
  WALG_S3_PREFIX="$WALG_S3_PREFIX" \
    wal-g backup-fetch "$RESTORE_DIR" LATEST

  cat > "$RESTORE_DIR/recovery.signal" <<EOF
# wal-g PITR signal
EOF
  cat >> "$RESTORE_DIR/postgresql.conf" <<EOF
restore_command = 'wal-g wal-fetch %f %p'
recovery_target_time = '$TARGET_TIME'
recovery_target_action = 'promote'
EOF

  echo "[restore] base backup ready at $RESTORE_DIR"
  echo "[restore] start Postgres pointed at this dir + wait for promotion"
fi

# 3. Smoke test
echo "[restore] (4/6) Smoke testing..."
if [[ -x "$REPO_ROOT/infra/scripts/smoke-test.sh" ]]; then
  "$REPO_ROOT/infra/scripts/smoke-test.sh" || {
    echo "[restore] smoke test failed" >&2
    exit 71
  }
fi

# 4. Row-count sanity
echo "[restore] (5/6) Row counts..."
PGPASSWORD="$PG_SUPERUSER_PASSWORD" psql -U postgres -h localhost -d "$SANDBOX_DB" \
  -c "SELECT
        (SELECT count(*) FROM workspaces) AS workspaces,
        (SELECT count(*) FROM users) AS users,
        (SELECT count(*) FROM extracted_records) AS records,
        (SELECT count(*) FROM audit_events) AS audit_events;" || true

# 5. Done
echo "[restore] (6/6) Done — sandbox database: $SANDBOX_DB"
echo "[restore] NEXT: review row counts, then rename to cutover (see docs/runbooks/dr-postgres.md)"
