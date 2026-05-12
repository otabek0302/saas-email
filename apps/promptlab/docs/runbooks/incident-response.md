# Runbook — Incident Response

Owner: Security lead (incident commander rotates with on-call)
Pager: Better Stack → PagerDuty-compatible webhook
Status page: https://status.trypromptlab.com (Better Stack)

This runbook defines how PromptLab responds to operational incidents,
including severity classification, communications templates, and the
post-mortem process.

## Severity matrix

| Severity | Definition                                                                                         | Response time | Examples                                                          |
| -------- | -------------------------------------------------------------------------------------------------- | ------------- | ----------------------------------------------------------------- |
| **P0**   | Data loss, security breach, or full production outage affecting all customers                      | Immediate (page) | DB unavailable; confirmed data leak; widespread auth failure       |
| **P1**   | Major degraded functionality affecting many customers or a critical single tenant                  | ≤ 15 minutes  | OAuth login broken; AI parser stalled > 30min; export queue stuck |
| **P2**   | Minor degraded functionality; workaround available                                                 | Next business day | Slow search on large workspaces; flaky UI on Safari               |
| **P3**   | Cosmetic or low-impact issue                                                                       | Backlog       | Typo; broken non-critical analytics link                          |

Promotion / demotion is at the **incident commander's discretion** based
on impact. Default to higher severity when in doubt.

## Roles during an active incident

| Role                 | Owner                | Responsibilities                                                                |
| -------------------- | -------------------- | ------------------------------------------------------------------------------- |
| Incident Commander   | First responder on-call | Decisions; status page; bridges between roles                                |
| Operations           | Backend / DevOps engineer | Diagnosis + mitigation + restore                                            |
| Communications       | DevRel / PM          | Status page updates; customer email; Slack updates                              |
| Scribe               | Anyone on bridge     | Timeline in `#incident-YYYY-MM-DD-<slug>`; ports to postmortem after            |
| Customer support     | Support lead         | Triage inbound tickets; share canned response                                   |

If only one person is on-call, they wear all hats — escalate to the
backup as soon as practical.

## Detection sources

- Sentry alerts (auto-create P1 incident at >100 error/min)
- Better Stack uptime checks (auto-create P0 incident on apex outage)
- Customer report via support@trypromptlab.com
- Internal monitoring (queue depth, CPU > 90%, disk > 85%)
- Trivy / ZAP scan failures (security incident path)

## First 15 minutes (the runbook)

1. **Acknowledge the page** in Better Stack.
2. **Spin up incident channel** in Slack:
   `#incident-YYYY-MM-DD-<short-desc>` and pin
3. **Set status page incident** if customer-facing — start at
   "Investigating".
4. **Confirm scope**: how many customers? Which services? Which
   environment?
5. **Capture evidence early** — Sentry link, log snippets, screenshots,
   `/health` output. Paste into the incident channel for the scribe.
6. **Decide severity** and broadcast.
7. **Page communications role** if customer impact is non-trivial.
8. **Mitigate** — use the relevant per-service runbook:
   - DB: `dr-postgres.md`
   - Auth: `runbooks/auth-incident.md` (planned)
   - Worker / queue: drain + restart procedure in this file (below)
9. **Update status page** every 30 minutes (or sooner on state change).
10. **Resolve** the status page when restored; keep the channel open
    until the postmortem is published.

## Worker / queue stall mitigation

If BullMQ workers are stuck (sync / ai-parse / export):

```bash
# 1. Check queue depth
docker exec promptlab_api node -e \
  "require('bullmq').Queue.prototype" # see admin script

# 2. Inspect failing jobs
curl -H "x-admin-token: $ADMIN_TOKEN" \
  https://api.trypromptlab.com/internal/queues/ai-parse/failed

# 3. Drain + restart
docker compose -f infra/compose/production.yml \
  restart api  # PM2 cycles workers gracefully

# 4. If LLM quota — switch to fallback provider
# Toggle flag via admin UI or:
curl -X POST -H "x-admin-token: $ADMIN_TOKEN" \
  https://api.trypromptlab.com/internal/feature-flags \
  -d '{"key":"llm.provider","value":"anthropic"}'
```

## Communications templates

### Status page (P0 / P1)

```
[INVESTIGATING] We are investigating reports of [symptom] affecting
[scope]. Updates every 15 minutes.

[IDENTIFIED] We have identified the cause as [brief, customer-facing].
Working on remediation.

[MONITORING] A fix has been deployed. Monitoring for regressions.

[RESOLVED] The incident is resolved. A postmortem will be published
within 5 business days.
```

### Customer email (P0 with data risk only)

```
Subject: PromptLab service incident — <date>

Hi {{name}},

Between {{start}} UTC and {{end}} UTC PromptLab experienced an
incident affecting {{scope}}. We've completed remediation and your
service is fully restored.

What happened: {{plain-english cause}}
Customer impact: {{specific impact}}
What we did: {{action}}
What we're doing next: {{prevention}}

A full postmortem will be published at {{url}} within 5 business days.
If you have any questions, reply to this email.

The PromptLab team
```

### Internal Slack handoff

```
:rotating_light: Incident handoff (P{{sev}}) — {{title}}
Channel: #incident-...
Commander: @prev   →   @next
Status: {{current state}}
Open actions:
  • {{action 1}}
  • {{action 2}}
Next sync: {{time}}
```

## Postmortem template

File at `docs/runbooks/postmortems/YYYY-MM-DD-<slug>.md`.

```markdown
# Postmortem — {{title}}

| Field                | Value                                            |
| -------------------- | ------------------------------------------------ |
| Severity             | P0 / P1 / P2                                     |
| Duration             | YYYY-MM-DD HH:MM UTC → YYYY-MM-DD HH:MM UTC      |
| Customers impacted   | Count + tier breakdown                           |
| Detection source     | Sentry / Better Stack / Customer report          |
| Incident commander   | Name                                             |
| Postmortem owner     | Name                                             |
| RPO actual / target  | X min / 60 min                                   |
| RTO actual / target  | X min / 240 min                                  |

## Summary
Plain-English description (2-3 sentences).

## Timeline (UTC)
- HH:MM — Detection
- HH:MM — Acknowledgement
- HH:MM — Mitigation started
- HH:MM — Customer impact ceased
- HH:MM — Fully resolved

## Root cause
What broke. Be specific. Include code/commit/config references.

## What went well
- ...

## What went poorly
- ...

## Action items
| #   | Action                              | Owner     | Due        | Status   |
| --- | ----------------------------------- | --------- | ---------- | -------- |
| 1   | ...                                 | @owner    | YYYY-MM-DD | open     |

## Lessons learned
Bullet list of takeaways for the team. Aim for systemic, not blame.

## Customer comms log
- Initial status: HH:MM
- Updates: HH:MM, HH:MM, HH:MM
- Resolution: HH:MM
- Customer email sent: HH:MM (if applicable)
```

## Cadence

- Weekly: on-call hands off via the [`on-call-rotation`](./on-call-rotation.md) runbook
- Monthly: incident review meeting — review all P0/P1 incidents
- Quarterly: severity-matrix calibration; runbook gap review
- Annual: tabletop exercise (simulate a P0)
