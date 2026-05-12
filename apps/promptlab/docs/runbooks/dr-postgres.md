# Runbook — Postgres Disaster Recovery (PITR)

Owner: DevOps lead (primary on-call covers in absence)
Targets: **RPO 1 hour**, **RTO 4 hours** (SoW Phase 10.7)
Backup source of truth: WAL-G → Backblaze B2 (30 days WAL) + nightly
`pg_dump --format=custom` → B2 (7d rolling, 1st-of-month 1y)

This runbook covers three scenarios:

1. **Logical restore** — recover from latest nightly dump (simplest, ~30
   minutes data loss)
2. **PITR restore** — point-in-time recovery via WAL-G (preferred,
   <1 hour RPO)
3. **Sandbox drill** — non-production restore used weekly to validate
   backups

## Pre-requisites

- SSH access to the VPS (or replacement host) via Tailscale + hardware
  key
- AWS KMS key access (CMK ARN — see `infra/compose/production.yml` env)
- Backblaze B2 application key with read on
  `b2://promptlab-backups-prod/`
- `docker`, `docker compose`, `pg_dump`, `pg_restore`, `wal-g` CLI in
  PATH
- The latest production `docker-compose` file checked out at
  `infra/compose/production.yml`

## Decision tree

```
                ┌── PITR available + WAL fresh ─────────► PITR restore (preferred)
Outage detected ┤
                └── No WAL / corruption suspected ──────► Logical dump restore
```

---

## Scenario A — Logical restore from latest nightly dump

**RPO:** up to 24h (last `pg_dump`)
**RTO target:** ≤ 60 minutes

```bash
# 1. Stop application traffic via Caddy maintenance flag
ssh ops@vps "touch /var/promptlab/maintenance.flag"

# 2. Identify latest dump
b2 ls b2://promptlab-backups-prod/dumps/ \
  --recursive | tail -n 5
# e.g. dumps/2026-05-11-pgdump.tar.zst

# 3. Pull + decrypt (age) the latest dump
LATEST=dumps/2026-05-11-pgdump.tar.zst
b2 download-file-by-name promptlab-backups-prod "$LATEST" /tmp/dump.tar.zst.age
age -d -i /etc/promptlab/age.key -o /tmp/dump.tar.zst /tmp/dump.tar.zst.age
zstd -d /tmp/dump.tar.zst -o /tmp/dump.tar

# 4. Restore to a NEW database, not the live one
docker exec -e PGPASSWORD="$PG_SUPER" promptlab_postgres \
  psql -U postgres -c "CREATE DATABASE promptlab_restore;"

pg_restore --no-owner --no-privileges \
  -h localhost -U postgres -d promptlab_restore \
  /tmp/dump.tar

# 5. Verify integrity
./infra/scripts/smoke-test.sh  # already in repo
psql -U postgres -d promptlab_restore -c \
  "SELECT count(*) FROM extracted_records;"

# 6. Cutover: rename databases atomically
psql -U postgres -c "
  ALTER DATABASE promptlab RENAME TO promptlab_broken_$(date +%s);
  ALTER DATABASE promptlab_restore RENAME TO promptlab;
"

# 7. Run pending migrations on the restored DB
docker compose -f infra/compose/production.yml \
  run --rm api pnpm --filter @promptlab/api prisma:migrate-deploy

# 8. Re-open traffic
ssh ops@vps "rm /var/promptlab/maintenance.flag"
docker compose -f infra/compose/production.yml restart caddy

# 9. Notify: status page incident → resolved
```

## Scenario B — PITR via WAL-G

**RPO:** ≤ 60 seconds (WAL ships every 60s)
**RTO target:** ≤ 4 hours including verification

```bash
# 1. Decide target time. Examples:
#    Restore to just before an accidental DELETE at 14:32:11 UTC:
TARGET="2026-05-12 14:32:00 UTC"

# 2. Provision a fresh Postgres data dir
docker compose -f infra/compose/production.yml \
  stop postgres
docker volume create promptlab_pgdata_restore

# 3. Use wal-g sidecar to fetch the latest base backup
WALG_S3_PREFIX="s3://promptlab-backups-prod/wal-g/" \
  AWS_S3_FORCE_PATH_STYLE=true \
  AWS_ENDPOINT=https://s3.us-west-002.backblazeb2.com \
  wal-g backup-fetch /var/lib/postgresql/data LATEST

# 4. Configure recovery.signal + recovery target
cat > /var/lib/postgresql/data/recovery.signal <<EOF
# (file presence triggers recovery)
EOF
cat >> /var/lib/postgresql/data/postgresql.conf <<EOF
restore_command = 'wal-g wal-fetch %f %p'
recovery_target_time = '$TARGET'
recovery_target_action = 'promote'
EOF

# 5. Start Postgres pointed at the restore volume
docker compose -f infra/compose/production.yml \
  -f infra/compose/restore.yml up -d postgres

# 6. Tail logs until "recovery complete" then promoted
docker compose logs -f postgres | tee /tmp/restore.log
# Look for: "recovery stopping before commit of transaction ..."
# Look for: "database system is ready to accept connections"

# 7. Verify row counts at the target time
psql -h localhost -U postgres -d promptlab \
  -c "SELECT count(*) FROM audit_events
      WHERE created_at <= '$TARGET';"

# 8. Re-point app at restored volume + redeploy
docker compose -f infra/compose/production.yml \
  up -d --force-recreate api web

# 9. Smoke test
./infra/scripts/health-check.sh
./infra/scripts/smoke-test.sh

# 10. Open status page incident → resolved
```

## Scenario C — Sandbox drill (weekly, automated)

Runs every Sunday at 03:00 UTC via cron in `infra/scripts/backup-verify.sh`.

What the drill does:

1. Pulls latest dump from B2
2. Spins up a sandbox Postgres container
3. Restores the dump
4. Runs row-count sanity (must be ≥ last week's count - 1%)
5. Validates the audit-event tail (last event timestamp < 24h old)
6. Posts results to `#ops` Slack channel and writes
   `evidence/quarterly-drill-YYYYqN.md`

A failure pages the on-call (Sev=P1).

## Quarterly full drill (manual)

Every quarter, perform the full **Scenario B** PITR on a staging
mirror. Document the run in the SOC 2 evidence vault under
`CC7-system-operations/quarterly-drill-<Q>.md` with:

- start / end timestamps
- target time chosen
- final row counts vs. expected
- any deviations from this runbook
- signed by DevOps lead + CISO

## Postmortem inputs

After any real-world restore:

1. Within 24h, draft a postmortem in
   `docs/runbooks/postmortems/YYYY-MM-DD-postgres-restore.md`
2. Use the template in [`incident-response.md`](./incident-response.md)
3. Capture RPO + RTO actuals; compare to targets
4. Identify at least one corrective action

## Known pitfalls

- **AWS KMS key access** — if the CMK is revoked, KMS-encrypted columns
  cannot be decrypted. Always restore CMK access **first**.
- **Time zone confusion** — `recovery_target_time` is in UTC; double
  check with `SELECT now() AT TIME ZONE 'UTC';`.
- **Long-running queries** — abort with `pg_terminate_backend()` before
  cutover, otherwise the rename in Scenario A will block.
- **Cloudinary asset links** — restored DB references signed URLs that
  may have expired; trigger a re-sign on first request.
