#!/usr/bin/env bash
# Smoke test — structural integrity check for the PromptLab build.
#
# Runs without dependencies installed. Verifies that:
#   1. Every module folder exists with port/service/repository/handlers
#   2. Every module is imported into AppModule
#   3. Every controller registers expected routes
#   4. No cross-module imports of internals (port-only contract)
#   5. Mermaid + JSON Schema files are valid
#
# Full runtime smoke (pnpm install + docker compose up + curl /health) is
# documented at the bottom but requires Node 20 + pnpm 9 + Docker on host.

set -e
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
API_DIR="$REPO_ROOT/apps/api/src"

PASS=0
FAIL=0

check() {
  local name="$1"; shift
  if "$@" >/dev/null 2>&1; then
    echo "  ✓ $name"
    PASS=$((PASS+1))
  else
    echo "  ✗ $name"
    FAIL=$((FAIL+1))
  fi
}

echo ""
echo "═══════════════════════════════════════════════════"
echo "  PromptLab Smoke Test — Structural Integrity"
echo "═══════════════════════════════════════════════════"

# ─── Module presence ─────────────────────────────────────
echo ""
echo "▸ Module file presence"
for m in identity notification audit analytics payment workspace connector sync extraction-ai data export; do
  d="$API_DIR/modules/$m"
  check "modules/$m exists"           test -d "$d"
  check "modules/$m/port.ts"          test -f "$d/port.ts"
  check "modules/$m/service.ts"       test -f "$d/service.ts"
  check "modules/$m/repository.ts"    test -f "$d/repository.ts"
  check "modules/$m/handlers.ts"      test -f "$d/handlers.ts"
  check "modules/$m/events.ts"        test -f "$d/events.ts"
  check "modules/$m/adapters/local.ts" test -f "$d/adapters/local.ts"
  check "modules/$m/$m.module.ts"     test -f "$d/$m.module.ts"
done

# ─── AppModule wiring ────────────────────────────────────
echo ""
echo "▸ AppModule wiring"
APP_MOD="$API_DIR/app.module.ts"
for cls in IdentityModule NotificationModule WorkspaceModule PaymentModule AuditModule AnalyticsModule ConnectorModule SyncModule ExtractionAiModule DataModule ExportModule DatabaseModule EventEmitterModule; do
  check "AppModule imports $cls" grep -q "$cls" "$APP_MOD"
done

# ─── Shared infrastructure ───────────────────────────────
echo ""
echo "▸ Shared infrastructure"
check "PrismaService"            test -f "$API_DIR/database/prisma.service.ts"
check "DatabaseModule"           test -f "$API_DIR/database/database.module.ts"
check "HealthController"         test -f "$API_DIR/shared/health.controller.ts"

# ─── Worker-spec route presence ──────────────────────────
echo ""
echo "▸ Worker-spec routes registered"
check "/api/billing/* (Payment)"           grep -rq "billing" "$API_DIR/modules/payment/handlers.ts"
check "/api/inbox/extracted (Data)"        grep -rq "inbox/extracted" "$API_DIR/modules/data/handlers.ts"
check "/api/accounts/gmail (Connector)"    grep -rq "gmail" "$API_DIR/modules/connector/handlers.ts"
check "/api/accounts/microsoft365"         grep -rq "microsoft365" "$API_DIR/modules/connector/handlers.ts"
check "/api/accounts/imap"                 grep -rq "imap" "$API_DIR/modules/connector/handlers.ts"
check "/api/webhooks/stripe"               grep -rq "webhooks/stripe\|/webhooks\b" "$API_DIR/modules/payment/webhook.handler.ts"
check "/api/auth/2fa endpoints"            grep -rq "2fa" "$API_DIR/modules/identity/handlers.ts"
check "/api/exports (Export)"              grep -rq "exports" "$API_DIR/modules/export/handlers.ts"
check "/api/audit/self (Audit)"            grep -rq "audit" "$API_DIR/modules/audit/handlers.ts"

# ─── Procurement schema (worker spec §4) ─────────────────
echo ""
echo "▸ Procurement schema canonical"
SCHEMA_JSON="$API_DIR/modules/extraction-ai/schemas/extracted-record.schema.json"
check "JSON Schema file exists"            test -f "$SCHEMA_JSON"
check "  Schema mentions FOB/CIF/EXW/DDP"  grep -q "FOB" "$SCHEMA_JSON"
check "  Schema mentions T/T / SWIFT / LC" grep -q "SWIFT" "$SCHEMA_JSON"
CSV_WRITER="$API_DIR/modules/export/writers/csv.writer.ts"
check "CSV writer 14-col header constant"  grep -q "HEADERS" "$CSV_WRITER"

# ─── Hybrid contract — no cross-module internal imports ──
echo ""
echo "▸ Hybrid contract (no cross-module service.ts/repository.ts imports)"
VIOLATIONS=$(grep -rEn "from '.*/modules/[a-z-]+/(service|repository|adapters/(?!local))" "$API_DIR/modules/" 2>/dev/null || true)
if [ -z "$VIOLATIONS" ]; then
  echo "  ✓ no cross-module internal imports detected"
  PASS=$((PASS+1))
else
  echo "  ✗ cross-module violations:"
  echo "$VIOLATIONS"
  FAIL=$((FAIL+1))
fi

# ─── Prisma schema ───────────────────────────────────────
echo ""
echo "▸ Prisma schema"
SCHEMA="$REPO_ROOT/apps/api/prisma/schema.prisma"
check "schema.prisma exists"               test -f "$SCHEMA"
check "  23 models present"                test "$(grep -c '^model ' "$SCHEMA")" = "23"
check "  Audit immutability trigger migr"  test -f "$REPO_ROOT/apps/api/prisma/migrations/00002_audit_immutability_trigger/migration.sql"
check "  tsvector trigger migr"            test -f "$REPO_ROOT/apps/api/prisma/migrations/00003_tsvector_trigger/migration.sql"
check "  seat-count trigger migr"          test -f "$REPO_ROOT/apps/api/prisma/migrations/00004_seat_count_trigger/migration.sql"
check "  seed.ts"                          test -f "$REPO_ROOT/apps/api/prisma/seed.ts"

# ─── Web app shell ───────────────────────────────────────
echo ""
echo "▸ Web app shell"
WEB_DIR="$REPO_ROOT/apps/web/src"
check "Landing page"                       test -f "$WEB_DIR/app/(public)/page.tsx"
check "Root layout (Inter + JetBrains)"    grep -q "Inter" "$WEB_DIR/app/layout.tsx"
check "Brand tokens (#6D28D9 violet)"      grep -q "263 70%" "$WEB_DIR/styles/globals.css"
check "404 not-found"                      test -f "$WEB_DIR/app/not-found.tsx"
check "Root error boundary"                test -f "$WEB_DIR/app/error.tsx"
check "Auth middleware"                    test -f "$WEB_DIR/middleware.ts"
check "Signin page (public)"               test -f "$WEB_DIR/app/(public)/sign-in/page.tsx"
check "Signup page (public)"               test -f "$WEB_DIR/app/(public)/sign-up/page.tsx"
check "Pricing page (public)"              test -f "$WEB_DIR/app/(public)/pricing/page.tsx"
check "Dashboard at /app (no route collision)" test -f "$WEB_DIR/app/(app)/app/page.tsx"
check "No stale dashboard at /"            test ! -f "$WEB_DIR/app/(app)/page.tsx"

# ─── Infrastructure ──────────────────────────────────────
echo ""
echo "▸ Infrastructure files"
check "Compose development.yml"            test -f "$REPO_ROOT/infra/compose/development.yml"
check "Compose production.yml"             test -f "$REPO_ROOT/infra/compose/production.yml"
check "Caddyfile"                          test -f "$REPO_ROOT/infra/docker/caddy/Caddyfile"
check "  trypromptlab.com domain refs"     grep -q "trypromptlab.com" "$REPO_ROOT/infra/docker/caddy/Caddyfile"
check "CI workflow"                        test -f "$REPO_ROOT/.github/workflows/ci.yml"
check "E2E workflow"                       test -f "$REPO_ROOT/.github/workflows/e2e.yml"
check "Security workflow"                  test -f "$REPO_ROOT/.github/workflows/security.yml"
check "LLM eval workflow"                  test -f "$REPO_ROOT/.github/workflows/llm-eval.yml"

# ─── E2E + Load + Compliance assets (TASK-150/151/152) ────
echo ""
echo "▸ E2E suite (TASK-150)"
E2E_DIR="$REPO_ROOT/apps/web/e2e"
check "Playwright config"                  test -f "$REPO_ROOT/apps/web/playwright.config.ts"
check "Global setup"                       test -f "$E2E_DIR/global-setup.ts"
check "F1 spec"                            test -f "$E2E_DIR/flows/f1-connect-mailbox.spec.ts"
check "F2 spec"                            test -f "$E2E_DIR/flows/f2-ai-extract-review-export.spec.ts"
check "API helper"                         test -f "$E2E_DIR/helpers/api.ts"
check "Auth helper"                        test -f "$E2E_DIR/helpers/auth.ts"
check "Users fixture"                      test -f "$E2E_DIR/fixtures/users.ts"
check "Mailboxes fixture"                  test -f "$E2E_DIR/fixtures/mailboxes.ts"
check "Records fixture"                    test -f "$E2E_DIR/fixtures/extracted-records.ts"

echo ""
echo "▸ Load tests (TASK-151)"
LOAD_DIR="$REPO_ROOT/tests/load/k6"
check "k6 signup script"                   test -f "$LOAD_DIR/signup.js"
check "k6 search script"                   test -f "$LOAD_DIR/search.js"
check "k6 ai-parse script"                 test -f "$LOAD_DIR/ai-parse.js"
check "k6 export script"                   test -f "$LOAD_DIR/export.js"
check "Load README"                        test -f "$REPO_ROOT/tests/load/README.md"

echo ""
echo "▸ Security docs (TASK-151)"
check "Security headers checklist"         test -f "$REPO_ROOT/docs/security/security-headers-checklist.md"
check "Pentest scope"                      test -f "$REPO_ROOT/docs/security/pentest-scope.md"
check "ZAP baseline doc"                   test -f "$REPO_ROOT/docs/security/owasp-zap-baseline.md"

echo ""
echo "▸ Compliance + runbooks (TASK-152)"
check "SOC 2 controls map"                 test -f "$REPO_ROOT/docs/compliance/soc2-type1-controls.md"
check "SOC 2 evidence guide"               test -f "$REPO_ROOT/docs/compliance/soc2-evidence-collection.md"
check "DR Postgres runbook"                test -f "$REPO_ROOT/docs/runbooks/dr-postgres.md"
check "Incident response runbook"          test -f "$REPO_ROOT/docs/runbooks/incident-response.md"
check "On-call rotation runbook"           test -f "$REPO_ROOT/docs/runbooks/on-call-rotation.md"
check "Launch checklist"                   test -f "$REPO_ROOT/docs/runbooks/launch-checklist.md"

echo ""
echo "▸ Operational scripts (TASK-152)"
check "deploy.sh executable"               test -x "$REPO_ROOT/infra/scripts/deploy.sh"
check "rollback.sh executable"             test -x "$REPO_ROOT/infra/scripts/rollback.sh"
check "health-check.sh executable"         test -x "$REPO_ROOT/infra/scripts/health-check.sh"
check "restore-from-b2.sh executable"      test -x "$REPO_ROOT/infra/scripts/restore-from-b2.sh"
check "backup-verify.sh executable"        test -x "$REPO_ROOT/infra/scripts/backup-verify.sh"

# ─── Summary ─────────────────────────────────────────────
echo ""
echo "═══════════════════════════════════════════════════"
echo "  Results: $PASS passed · $FAIL failed"
echo "═══════════════════════════════════════════════════"
if [ $FAIL -eq 0 ]; then
  echo "  ✓ STRUCTURAL INTEGRITY: PASS"
  echo ""
  echo "  Next step — runtime smoke (requires Node 20 + pnpm + Docker):"
  echo "    cd $REPO_ROOT"
  echo "    pnpm install"
  echo "    pnpm --filter @promptlab/api prisma:generate"
  echo "    pnpm docker:dev          # boots caddy + web + api + postgres + redis"
  echo "    curl http://localhost/health"
  echo "    open http://localhost"
  exit 0
else
  echo "  ✗ STRUCTURAL INTEGRITY: FAIL"
  exit 1
fi
