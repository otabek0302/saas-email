# SOC 2 Type I Control Mapping — PromptLab

Audit window: MVP launch +30 days (Type I = point-in-time design audit)
Audit firm: TBD (shortlist: Drata-recommended, Vanta-recommended, A-LIGN)
Owner: CISO / Security lead (with PM as escalation)

This document maps PromptLab's operational controls to the AICPA Trust
Services Criteria CC1–CC9. Each control includes:

- **Status** — `implemented` / `partial` / `planned`
- **Owner** — primary accountable role
- **Evidence** — where to find the artefact during the audit
- **Test procedure** — how the auditor verifies the control

> Evidence collection guidance lives in
> [`soc2-evidence-collection.md`](./soc2-evidence-collection.md).

---

## CC1 — Control Environment

| #     | Control                                          | Status      | Owner       | Evidence                                                                 |
| ----- | ------------------------------------------------ | ----------- | ----------- | ------------------------------------------------------------------------ |
| CC1.1 | Code of conduct + acceptable-use policy signed   | implemented | People Ops  | `docs/compliance/policies/code-of-conduct.md` + signed acknowledgements  |
| CC1.2 | Org chart and segregation of duties documented   | implemented | Founders    | `docs/compliance/policies/org-structure.md`                              |
| CC1.3 | Background checks before production access       | implemented | People Ops  | HRIS exports of cleared employees                                        |
| CC1.4 | Annual security awareness training               | partial     | Security    | Q1 training records (Vanta / KnowBe4 reports)                            |
| CC1.5 | Performance reviews include security obligations | partial     | People Ops  | Review templates                                                         |

**Test procedure (auditor):** sample 3 employees, verify training and
acknowledgement records.

## CC2 — Communication & Information

| #     | Control                                       | Status      | Owner     | Evidence                                                              |
| ----- | --------------------------------------------- | ----------- | --------- | --------------------------------------------------------------------- |
| CC2.1 | Internal channel for security incidents       | implemented | Security  | Slack `#security` + runbook `docs/runbooks/incident-response.md`      |
| CC2.2 | Customer-facing security page + status page   | implemented | DevRel    | https://trypromptlab.com/security ; https://status.trypromptlab.com   |
| CC2.3 | Confidential data classification + handling   | implemented | Security  | `docs/compliance/data-classification.md`                              |

## CC3 — Risk Assessment

| #     | Control                                       | Status      | Owner    | Evidence                                                       |
| ----- | --------------------------------------------- | ----------- | -------- | -------------------------------------------------------------- |
| CC3.1 | Annual enterprise risk assessment             | implemented | CISO     | `docs/compliance/risk-register.xlsx` (current FY)              |
| CC3.2 | Vendor risk reviewed before onboarding        | implemented | Security | Vendor questionnaires in `docs/compliance/vendors/`            |
| CC3.3 | Change-management risk review for major rels  | implemented | Eng lead | GitHub PR template — security checkbox + reviewer sign-off     |
| CC3.4 | Fraud risk considered (Stripe webhook replay) | implemented | Backend  | Stripe webhook handler with signature + idempotency tests      |

## CC4 — Monitoring Activities

| #     | Control                                  | Status      | Owner   | Evidence                                                                       |
| ----- | ---------------------------------------- | ----------- | ------- | ------------------------------------------------------------------------------ |
| CC4.1 | Continuous monitoring of prod logs       | implemented | DevOps  | Sentry alert rules; Pino → B2 archive; Better Stack uptime checks              |
| CC4.2 | Quarterly internal control review        | planned     | CISO    | Calendar invite Q+1 after audit start                                          |
| CC4.3 | Auto-detection of misconfigurations      | implemented | DevOps  | GitHub Actions `security.yml` (Trivy + ZAP); Dependabot                        |
| CC4.4 | Incident metrics tracked monthly         | planned     | CISO    | `docs/runbooks/incident-metrics.md` (created post-launch)                      |

## CC5 — Control Activities

| #     | Control                                       | Status      | Owner   | Evidence                                                                |
| ----- | --------------------------------------------- | ----------- | ------- | ----------------------------------------------------------------------- |
| CC5.1 | Separation of dev / staging / prod            | implemented | DevOps  | 4 environments per `deliverables/infrastructure/promptlab-infrastructure.html` §1 |
| CC5.2 | Least-privilege IAM (KMS + Postgres roles)    | implemented | DevOps  | `infra/iam/` (planned) + Postgres `\du` snapshot                        |
| CC5.3 | Mandatory PR review + branch protection       | implemented | Eng lead | GitHub branch protection rules export                                  |
| CC5.4 | Automated tests on every PR + main            | implemented | Eng lead | `.github/workflows/ci.yml` + `e2e.yml` run results                       |

## CC6 — Logical & Physical Access Controls

| #     | Control                                                 | Status      | Owner   | Evidence                                                          |
| ----- | ------------------------------------------------------- | ----------- | ------- | ----------------------------------------------------------------- |
| CC6.1 | SSO + MFA on all internal tools                         | implemented | IT      | Google Workspace + Yubikey enrolment records                      |
| CC6.2 | Production SSH gated by Tailscale + hardware key        | implemented | DevOps  | Tailscale ACL config                                              |
| CC6.3 | KMS envelope encryption on sensitive data               | implemented | Backend | KMS CMK ARN; per-table audit of encrypted columns                 |
| CC6.4 | TLS 1.3 on all hosts                                    | implemented | DevOps  | `infra/scripts/health-check.sh --tls` runs nightly                |
| CC6.5 | Onboarding/offboarding checklists                       | implemented | People  | `docs/compliance/onboarding-offboarding-checklist.md`             |
| CC6.6 | Quarterly access review                                 | planned     | Security | Audit log of role grants                                         |
| CC6.7 | Mailbox connector enforces READ-ONLY scopes             | implemented | Backend | Integration tests assert no write methods called                  |

## CC7 — System Operations

| #     | Control                                       | Status      | Owner    | Evidence                                                       |
| ----- | --------------------------------------------- | ----------- | -------- | -------------------------------------------------------------- |
| CC7.1 | Vulnerability scanning on Docker images       | implemented | DevOps   | Nightly Trivy scan (security.yml)                              |
| CC7.2 | Patch management SLA (P0 < 24h, P1 < 7d)     | implemented | Security | Dependabot auto-PRs + tracked in security backlog              |
| CC7.3 | Backup + restore drill quarterly              | implemented | DevOps   | `infra/scripts/backup-verify.sh` cron + drill log              |
| CC7.4 | Documented incident response                  | implemented | Security | `docs/runbooks/incident-response.md`                           |
| CC7.5 | Capacity monitoring                           | implemented | DevOps   | Better Stack metrics + monthly capacity review                 |

## CC8 — Change Management

| #     | Control                                  | Status      | Owner    | Evidence                                                |
| ----- | ---------------------------------------- | ----------- | -------- | ------------------------------------------------------- |
| CC8.1 | Standardised PR + review template        | implemented | Eng lead | `.github/PULL_REQUEST_TEMPLATE.md`                      |
| CC8.2 | Migration policy with explicit approval  | implemented | DevOps   | SoW §8 CI/CD + `infra/scripts/deploy.sh`                |
| CC8.3 | Rollback procedure documented & tested   | implemented | DevOps   | `infra/scripts/rollback.sh` + drill notes               |
| CC8.4 | Customer comms for major changes         | planned     | DevRel   | Status page + changelog                                 |

## CC9 — Risk Mitigation

| #     | Control                                  | Status      | Owner    | Evidence                                                        |
| ----- | ---------------------------------------- | ----------- | -------- | --------------------------------------------------------------- |
| CC9.1 | Cyber insurance policy active            | planned     | Finance  | Insurance certificate                                           |
| CC9.2 | Vendor breach notification clauses       | implemented | Legal    | DPA + MSA templates in `docs/compliance/contracts/`             |
| CC9.3 | Business continuity plan                 | implemented | CISO     | `docs/runbooks/dr-postgres.md` + RPO/RTO targets                 |
| CC9.4 | Pentest engaged before launch            | planned     | Security | `docs/security/pentest-scope.md` + final report                  |

---

## Additional criteria (selected)

PromptLab targets the **Security** trust services principle only for SOC 2
Type I. The following are also tracked for future Type II:

- **Availability** — RPO 1h / RTO 4h tracked in `dr-postgres.md`.
- **Confidentiality** — KMS envelope on all PII + email bodies.
- **Processing Integrity** — `extraction_runs` audit table + per-field
  confidence + record edit log.
- **Privacy** — GDPR Process C (delete) + Right-to-Portability via CSV
  export.

## Audit logistics

| Item                       | Detail                                                   |
| -------------------------- | -------------------------------------------------------- |
| Audit firm                 | TBD (shortlist in this doc preamble)                     |
| Engagement letter signed   | Target: Week 12                                          |
| Evidence collection start  | Week 13                                                  |
| Auditor walkthrough        | Week 14                                                  |
| Report drafted             | Week 16                                                  |
| Report finalised + signed  | Within 4 weeks of launch                                 |
| Re-audit                   | Annually (Type II planned 12 months post Type I report)  |
