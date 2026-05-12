# Pre-Launch Checklist — PromptLab MVP

Owner: Founders + Eng lead + CISO (joint sign-off required)
Source: SoW §10.10 (21 items) + Verification gate (E2E + load + sec) = **22 items**
Last reviewed: TBD

This is the launch gate. Every line item must be checked off and signed
in `state/SESSION-STATE.md` before promoting `staging` → `production`.

Each item names an **owner**, the **evidence path** (relative to this
repo or the SOC 2 evidence vault), and the **verification command** or
review step.

| #  | Item                                                                                 | Owner       | Evidence                                                                       |
| -- | ------------------------------------------------------------------------------------ | ----------- | ------------------------------------------------------------------------------ |
| 1  | Domain `trypromptlab.com` registered + DNS configured                                 | DevOps      | Cloudflare zone export → `evidence/CC5/dns-snapshot.json`                      |
| 2  | DKIM + SPF + DMARC configured for `mail.trypromptlab.com`                             | DevOps      | `dig TXT mail.trypromptlab.com` output + `evidence/CC5/email-auth.txt`         |
| 3  | Logo / wordmark finalized; favicon + OG images                                        | Design      | Files in `apps/web/public/brand/`                                              |
| 4  | Stripe products + prices (Free €0, Pro €15/€150, Enterprise €99/€990) created         | Finance     | Stripe dashboard screenshot + `evidence/CC8/stripe-prices.png`                 |
| 5  | Stripe webhook endpoint + signing secret stored                                       | Backend     | `infra/compose/production.yml` env + KMS audit log                             |
| 6  | Stripe Tax decision (on / off) finalized                                              | Finance     | Decision record in `state/SESSION-STATE.md`                                    |
| 7  | Gmail OAuth app verified                                                              | Backend     | Google CASA letter / verification email in `evidence/CC5/gmail-verified.pdf`   |
| 8  | Microsoft Graph app verified (publisher verification + permissions)                   | Backend     | Microsoft Partner Center letter `evidence/CC5/msgraph-verified.pdf`            |
| 9  | Google signin OAuth app configured                                                    | Backend     | OAuth client ID in production secrets                                          |
| 10 | Resend (or Postmark) sender domain verified                                           | Backend     | Resend dashboard screenshot `evidence/CC5/resend-verified.png`                 |
| 11 | Sentry projects + alerts                                                              | DevOps      | Sentry org / project list export                                               |
| 12 | AWS KMS key + rotation                                                                | DevOps      | CMK ARN + `aws kms describe-key` output                                        |
| 13 | Production VPS provisioned; Docker Compose stack deployed; Caddy TLS verified         | DevOps      | `infra/scripts/health-check.sh --strict` log + cert chain                       |
| 14 | Backblaze B2 bucket + lifecycle rules                                                 | DevOps      | B2 console screenshot + lifecycle JSON `evidence/CC7/b2-lifecycle.json`        |
| 15 | Restore drill on staging completed                                                    | DevOps      | `evidence/CC7/quarterly-drill-2026Q2.md` signed                                |
| 16 | On-call rotation + status page (Better Stack)                                         | Eng manager | `docs/runbooks/on-call-rotation.md` filled with names; Better Stack page live  |
| 17 | Support email `support@trypromptlab.com` routing                                      | Support     | Test email round-trip evidence `evidence/CC2/support-routing-test.eml`         |
| 18 | Sales email `sales@trypromptlab.com` (Custom CTA target)                              | Sales       | Test email round-trip evidence `evidence/CC2/sales-routing-test.eml`           |
| 19 | SOC 2 Type I evidence collection started                                              | CISO        | `docs/compliance/soc2-evidence-collection.md` updated; engagement letter signed |
| 20 | LLM provider final choice + per-workspace cost cap defaults set                       | Backend     | `feature_flags` table snapshot + cost cap config in `evidence/CC9/llm-config.json` |
| 21 | Pentest engaged                                                                       | Security    | Engagement letter + `docs/security/pentest-scope.md` shared with firm          |
| 22 | E2E (F1/F2/F3) + k6 load thresholds + ZAP baseline + Trivy all green on last main commit | Eng lead | `.github/workflows/{ci,e2e,security}.yml` run links pinned in the cutover ticket |

## Sign-off

The cutover MR/PR template must include:

```
## Pre-launch checklist verified

Verified by:
- [ ] @founders
- [ ] @eng-lead
- [ ] @ciso

Each of the 22 items above has linked evidence. RPO 1h / RTO 4h
re-confirmed against `docs/runbooks/dr-postgres.md`. Rollback path
re-tested.
```

## Cutover sequence

1. Tag a release (`v1.0.0`) on `main`.
2. Run `.github/workflows/e2e.yml` + `security.yml` against staging.
3. Confirm load thresholds with `tests/load/k6/*` against staging.
4. Run `infra/scripts/backup-verify.sh` one more time.
5. Run `infra/scripts/deploy.sh production v1.0.0`.
6. Run `infra/scripts/health-check.sh --strict` from off-VPS.
7. Open the production status page + announce "Live".

If anything fails: `infra/scripts/rollback.sh` (re-deploys previous
image tag).
