# OWASP ZAP Baseline — PromptLab

This file documents the **nightly OWASP ZAP baseline scan** that runs from
`.github/workflows/security.yml`. The baseline scan is non-intrusive and is
safe to run against staging on a schedule.

## What the baseline scan does

- Crawls the target URL via spider + AJAX spider
- Runs passive rules (no active attacks)
- Produces a JSON + HTML report
- Fails CI on any **WARN-or-higher finding** that isn't whitelisted

## How CI runs it

The workflow uses the official [zaproxy/action-baseline][zap-action]
GitHub Action:

```yaml
- name: ZAP baseline scan
  uses: zaproxy/action-baseline@v0.12.0
  with:
    target: https://staging.trypromptlab.com
    rules_file_name: .zap/rules.tsv
    cmd_options: '-a -j -m 5 -T 60'
    fail_action: true
```

[zap-action]: https://github.com/zaproxy/action-baseline

## Local run

```bash
docker run --rm -t \
  -v "$(pwd)/.zap":/zap/wrk \
  ghcr.io/zaproxy/zaproxy:stable \
  zap-baseline.py \
    -t https://staging.trypromptlab.com \
    -r zap-report.html \
    -J zap-report.json \
    -c rules.tsv
```

## Suppression policy

Suppress only with documented justification. Add new lines to
`.zap/rules.tsv` (created when CI runs for the first time):

```
# rule_id  threshold  comment
10038      IGNORE     CSP nonce report-uri intentionally external (Sentry)
10110      IGNORE     X-AspNet-Version not applicable; non-.NET stack
```

Every suppression must reference an open issue or compensating control
in `docs/compliance/soc2-evidence-collection.md`.

## Drift response

If the scan starts failing on a previously clean rule:

1. Check `.github/workflows/security.yml` run logs.
2. Reproduce locally.
3. File a P1 issue if the finding is in a release candidate.
4. Fix or suppress with sign-off from the security lead within 48h.

## Full active scan (out of baseline)

The baseline does **not** include active exploits. The quarterly active
scan is scheduled manually:

```bash
docker run --rm -t \
  -v "$(pwd)/.zap":/zap/wrk \
  ghcr.io/zaproxy/zaproxy:stable \
  zap-full-scan.py \
    -t https://staging.trypromptlab.com \
    -r zap-full.html
```

The active scan must run against a **disposable staging snapshot** —
never against production.

## Acceptance gates for launch

- [ ] Nightly baseline passes 7 consecutive nights
- [ ] One full active scan run on staging with zero P0/P1 findings
- [ ] Any P2/P3 deferrals captured in the launch checklist
