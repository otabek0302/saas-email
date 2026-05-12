# SOC 2 Evidence Collection — PromptLab

Companion to [`soc2-type1-controls.md`](./soc2-type1-controls.md). This
document tells engineers and operators **what evidence to capture, when,
and where to store it** so the auditor never has to chase us.

Evidence vault root: a private GitHub repo `promptlab/soc2-evidence`
(restricted, MFA-required). Mirror to encrypted Backblaze B2 bucket
`b2://promptlab-soc2-evidence/` monthly.

## Folder layout (single source of truth)

```
soc2-evidence/
├── CC1-control-environment/
│   ├── code-of-conduct/             ← signed PDFs per employee, dated
│   ├── org-chart/                   ← annual snapshot + history
│   ├── background-checks/           ← Checkr / Sterling reports
│   ├── training-records/            ← KnowBe4 / Vanta exports
│   └── README.md                    ← what auditor expects to find
├── CC2-communication/
├── CC3-risk-assessment/
├── CC4-monitoring/
├── CC5-control-activities/
├── CC6-access-controls/
├── CC7-system-operations/
├── CC8-change-management/
├── CC9-risk-mitigation/
└── _quarterly-reviews/              ← signed-off summary every 90d
```

Every folder has a README that lists the expected artefacts and refresh
cadence.

## Per-control evidence sources

### CC1 Control environment
- **Acknowledgement PDFs** — exported from HRIS quarterly
- **Org chart** — Notion/Drive screenshot on first of every quarter
- **Training records** — Vanta/KnowBe4 CSV export monthly

### CC2 Communication
- **Slack `#security` channel export** — quarterly Slack DLP export
- **Status page incident history** — Better Stack JSON export monthly
- **Security page** — Wayback Machine snapshot + git history of the
  marketing repo

### CC3 Risk assessment
- **Risk register** — owned by CISO; tracked in `docs/compliance/risk-register.xlsx`
- **Vendor questionnaires** — one PDF per vendor in `vendors/`
- **PR template screenshots** — security-checkbox proof

### CC4 Monitoring
- **Sentry alert rules** — export via Sentry API every 30 days
- **Trivy scan results** — `.github/workflows/security.yml` artefacts
- **Better Stack uptime CSV** — monthly export

### CC5 Control activities
- **Environment matrix** — DNS records snapshot + screenshot of
  Cloudflare zones
- **IAM policies** — export of AWS IAM, GitHub team membership, Postgres
  `\du` output, BullMQ admin RBAC
- **Branch protection** — GitHub API JSON snapshot

### CC6 Access controls
- **SSO logs** — Google Workspace login audit export (90 days rolling)
- **MFA enforcement** — Yubikey enrolment screenshot
- **Tailscale ACL** — git history of `tailscale-acl.json`
- **TLS certificate chain** — Caddy logs + cron job output from
  `infra/scripts/health-check.sh --tls`
- **Mailbox-readonly proof** — integration test outputs in CI run logs

### CC7 System operations
- **Backup verification** — `infra/scripts/backup-verify.sh` cron log
- **Quarterly restore drill** — Markdown report `quarterly-drill-<Qx>.md`
  signed by DevOps lead
- **Patch SLA** — Dependabot PR closed-by-date report
- **Incident postmortems** — every P0/P1 incident in `_postmortems/`

### CC8 Change management
- **PR review records** — GitHub PR list with reviewer/required-check
  metadata (export via gh CLI monthly)
- **Migration approvals** — GitHub comment trail attached to each
  destructive migration PR
- **Rollback drill** — `infra/scripts/rollback.sh` test outputs in
  `quarterly-rollback-<Qx>.md`

### CC9 Risk mitigation
- **Cyber insurance certificate** — copy from broker, refreshed annually
- **DPA / MSA templates** — git history of `docs/compliance/contracts/`
- **DR runbook** — `docs/runbooks/dr-postgres.md` + drill logs
- **Pentest report** — final firm-issued PDF + remediation evidence

## Capture cadence

| Frequency  | Action                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------ |
| Continuous | CI/CD artefacts auto-retained 90 days (extend to 1 year via `.github/workflows/security.yml`) |
| Daily      | Pino logs archived to B2 (`b2://promptlab-logs/`)                                          |
| Weekly     | Trivy + ZAP baseline reports persisted to evidence repo                                    |
| Monthly    | Vendor list refresh; access-review reminder to admins                                      |
| Quarterly  | Restore drill; rollback drill; access review sign-off; control owner attestation           |
| Annually   | Risk register refresh; KMS rotation review; training refresh                               |

## Engineer onboarding (evidence cheat sheet)

When you make a change that touches a control:

1. Update the control row in `soc2-type1-controls.md` if status changes.
2. Drop the new evidence in the matching `CCx-...` folder.
3. Note it in the PR description with a link to evidence path.
4. If you removed evidence, log it in `_quarterly-reviews/removed.md`.

## Audit timeline

| Week  | Activity                                          |
| ----- | ------------------------------------------------- |
| W12   | Sign engagement letter                            |
| W13   | Evidence freeze — auditor walkthrough kickoff     |
| W14   | Auditor sample testing                            |
| W15   | Management response to findings                   |
| W16   | Draft Type I report                               |
| W17   | Sign-off + report issuance                        |
| +12mo | Begin Type II evidence collection (rolling 12mo)  |
