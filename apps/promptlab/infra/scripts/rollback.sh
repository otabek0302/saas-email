#!/usr/bin/env bash
# PromptLab production rollback.
#
# Re-runs deploy.sh with the previously deployed image tag. The previous
# tag is recorded by deploy.sh in /var/promptlab/previous-tag.
#
# Usage:
#   ./infra/scripts/rollback.sh                  # rollback to previous tag
#   ./infra/scripts/rollback.sh v1.2.2           # rollback to explicit tag
#
# After rollback, run infra/scripts/health-check.sh --strict to confirm.

set -Eeuo pipefail
trap 'echo "[rollback] FAILED at line $LINENO" >&2' ERR

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

ENVIRONMENT="${DEPLOY_ENV:-production}"
TARGET_TAG="${1:-}"

if [[ -z "$TARGET_TAG" ]]; then
  if [[ -f /var/promptlab/previous-tag ]]; then
    TARGET_TAG="$(cat /var/promptlab/previous-tag)"
  else
    echo "[rollback] no previous tag recorded; pass tag explicitly: $0 <tag>" >&2
    exit 64
  fi
fi

CURRENT_TAG=""
if [[ -f /var/promptlab/current-tag ]]; then
  CURRENT_TAG="$(cat /var/promptlab/current-tag)"
fi

if [[ "$TARGET_TAG" == "$CURRENT_TAG" ]]; then
  echo "[rollback] target tag $TARGET_TAG is already current — nothing to do" >&2
  exit 0
fi

echo "[rollback] ====================================="
echo "[rollback] current : $CURRENT_TAG"
echo "[rollback] target  : $TARGET_TAG"
echo "[rollback] env     : $ENVIRONMENT"
echo "[rollback] ====================================="

# Confirm prompt unless --yes
if [[ "${ROLLBACK_YES:-}" != "1" && "${1:-}" != "--yes" ]]; then
  read -r -p "Proceed with rollback? [yes/NO] " ans
  if [[ "$ans" != "yes" ]]; then
    echo "[rollback] aborted by user" >&2
    exit 1
  fi
fi

# Reuse deploy.sh — it handles pull + restart + health
exec "$REPO_ROOT/infra/scripts/deploy.sh" "$ENVIRONMENT" "$TARGET_TAG"
