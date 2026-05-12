#!/bin/sh
# PromptLab demo seed — one-shot service.
#
# Calls the live API to create:
#   1. demo user  (demo@promptlab.local / Demo123!)
#   2. their default workspace
#   3. ~5 sample extracted_records so /inbox/extracted isn't empty
#
# Using the public signup endpoint guarantees password hashing,
# audit events, analytics fact-rows all fire the same way they
# would for a real user.
#
# Idempotent: 409 EMAIL_TAKEN on re-run is OK.

set -e

API="${API_URL:-http://api:4000}"
EMAIL="${SEED_EMAIL:-demo@promptlab.local}"
PASSWORD="${SEED_PASSWORD:-Demo123!}"
WORKSPACE="${SEED_WORKSPACE:-Demo Workspace}"

echo "[seed] Waiting for API at $API ..."
for i in $(seq 1 60); do
  CODE=$(wget -q -O - --server-response "$API/health" 2>&1 | grep -E "HTTP/" | tail -1 | awk '{print $2}')
  if [ "$CODE" = "200" ]; then
    echo "[seed] API ready."
    break
  fi
  sleep 2
done
if [ "$CODE" != "200" ]; then
  echo "[seed] API did not come up in time — skipping seed."
  exit 0
fi

echo "[seed] Creating demo user ($EMAIL) ..."
BODY=$(cat <<EOF
{"email":"$EMAIL","password":"$PASSWORD","name":"Demo User","workspaceName":"$WORKSPACE"}
EOF
)
RESP=$(wget -q -O - --header="Content-Type: application/json" --post-data="$BODY" "$API/api/auth/signup" 2>&1 || true)
case "$RESP" in
  *'"success":true'*) echo "[seed] Demo user created." ;;
  *EMAIL_TAKEN*)      echo "[seed] Demo user already exists — skipping." ;;
  *)                  echo "[seed] Signup response: $RESP" ;;
esac

# Sign in to fetch a JWT for record seeding (optional — keep simple)
TOKEN=$(wget -q -O - --header="Content-Type: application/json" \
  --post-data="{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}" \
  "$API/api/auth/signin" 2>&1 | sed -nE 's/.*"accessToken":"([^"]+)".*/\1/p')

if [ -z "$TOKEN" ]; then
  echo "[seed] Could not obtain demo token — skipping record seed."
  exit 0
fi
echo "[seed] Demo token acquired."

# Record seed via SQL is faster + avoids 4-fk chain via HTTP.
# We use the migrate container's psql tooling via the API container —
# fall back to silent skip if psql not available here.
if command -v psql >/dev/null 2>&1; then
  WS_ID=$(psql "$DATABASE_URL" -tA -c \
    "SELECT id FROM workspaces WHERE owner_user_id=(SELECT id FROM users WHERE email='$EMAIL') LIMIT 1")
  EXISTING=$(psql "$DATABASE_URL" -tA -c \
    "SELECT count(*) FROM extracted_records WHERE workspace_id='$WS_ID'")
  if [ -n "$WS_ID" ] && [ "$EXISTING" = "0" ]; then
    echo "[seed] Inserting sample extracted_records into workspace $WS_ID ..."

    # Write a static SQL template to a temp file so the shell does NOT
    # expand the PL/pgSQL `$$` delimiter or jsonb values.
    cat > /tmp/seed-records.sql <<'SQL'
\set ws :ws_id
INSERT INTO email_accounts (id, workspace_id, provider, email, backfill_window_days, status, updated_at)
  VALUES ('aaaaaaaa-0000-0000-0000-000000000001', :'ws', 'imap', 'demo@imap.example.com', 30, 'active', now());

INSERT INTO raw_emails (id, workspace_id, account_id, provider_message_id, subject, from_email, received_at)
  VALUES ('bbbbbbbb-0000-0000-0000-000000000001', :'ws', 'aaaaaaaa-0000-0000-0000-000000000001',
          'msg-seed-1', 'Acme Q3 Quote', 'sales@acme.example', now() - interval '2 hours');

INSERT INTO extraction_runs (id, workspace_id, raw_email_id, provider, status, model_version)
  VALUES ('cccccccc-0000-0000-0000-000000000001', :'ws', 'bbbbbbbb-0000-0000-0000-000000000001',
          'openai_gpt4o_mini', 'succeeded', 'gpt-4o-mini-seed');

INSERT INTO extracted_records (id, workspace_id, raw_email_id, extraction_run_id, status, fields, confidence) VALUES
  (gen_random_uuid(), :'ws', 'bbbbbbbb-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000001', 'confirmed',
   '{"supplier":"Acme Industries","product":"Widget XL","quantity":500,"unitPrice":2.50,"currency":"USD","incoterm":"FOB","paymentTerms":"T/T","paymentSchedule":"30% advance, 70% on BL","leadTime":"60 days","total":1250.00,"validity":"30 days","moq":100,"attachments":[]}'::jsonb,
   '{"supplier":0.98,"product":0.95,"quantity":0.99,"unitPrice":0.97,"incoterm":0.92}'::jsonb),
  (gen_random_uuid(), :'ws', 'bbbbbbbb-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000001', 'needs_review',
   '{"supplier":"Beta Supplies","product":"Bolt M8","quantity":10000,"unitPrice":0.18,"currency":"EUR","incoterm":"CIF","paymentTerms":"SWIFT","paymentSchedule":"50% advance","leadTime":"45 days","total":1800.00,"attachments":[]}'::jsonb,
   '{"supplier":0.7,"product":0.62,"quantity":0.81,"unitPrice":0.55,"incoterm":0.84}'::jsonb),
  (gen_random_uuid(), :'ws', 'bbbbbbbb-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000001', 'confirmed',
   '{"supplier":"Gamma Ltd","product":"Steel Bar 12mm","quantity":2000,"unitPrice":4.80,"currency":"USD","incoterm":"EXW","paymentTerms":"L/C","paymentSchedule":"100% on shipment","leadTime":"28 days","total":9600.00,"attachments":[]}'::jsonb,
   '{"supplier":0.92,"product":0.94}'::jsonb),
  (gen_random_uuid(), :'ws', 'bbbbbbbb-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000001', 'needs_review',
   '{"supplier":"Delta Mfg","product":"Bearing 6204","quantity":750,"unitPrice":1.10,"currency":"USD","incoterm":"DDP","paymentTerms":"T/T","leadTime":"21 days"}'::jsonb,
   '{"supplier":0.45,"product":0.60}'::jsonb),
  (gen_random_uuid(), :'ws', 'bbbbbbbb-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000001', 'confirmed',
   '{"supplier":"Epsilon Co","product":"Aluminum Sheet 2mm","quantity":300,"unitPrice":15.40,"currency":"EUR","incoterm":"FCA","paymentTerms":"T/T","paymentSchedule":"30% advance, 70% on BL","leadTime":"35 days","total":4620.00,"attachments":[]}'::jsonb,
   '{"supplier":0.95,"product":0.93,"unitPrice":0.97}'::jsonb);
SQL

    psql "$DATABASE_URL" -v ws_id="$WS_ID" -f /tmp/seed-records.sql >/dev/null 2>&1 \
      && echo "[seed] 5 sample records inserted." \
      || echo "[seed] WARN: record insert failed; check via psql"
  else
    echo "[seed] Records already present or workspace missing — skipping."
  fi
fi

echo "[seed] Done. Sign in as $EMAIL / $PASSWORD"
