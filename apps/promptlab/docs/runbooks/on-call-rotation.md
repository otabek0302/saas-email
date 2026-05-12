# Runbook — On-Call Rotation

Owner: Engineering manager (with security lead consulted on changes)
Tooling: Better Stack on-call + Slack `#ops` + shared Google Calendar
Compensation: per the on-call policy in `docs/compliance/policies/oncall.md`

This runbook defines the on-call schedule, escalation chain, handoff
ritual, and tooling for the PromptLab MVP. At launch we run a **two-tier
rotation**: primary + backup, both engineers.

## Schedule

- **Rotation length:** 1 calendar week, Monday 09:00 UTC → following
  Monday 09:00 UTC.
- **Minimum two engineers** active in the rotation at all times.
- **Coverage:** 24×7 for P0; 24×7 best-effort for P1; business hours for
  P2/P3.
- **Holiday handling:** swap is required at least 7 days in advance.
  Use the on-call channel + shared calendar.

Initial roster (TBD at hire):

| Week    | Primary           | Backup            |
| ------- | ----------------- | ----------------- |
| W of -1 | TBD (Eng lead)    | TBD (Backend #2)  |
| W of  0 | TBD (Backend #2)  | TBD (DevOps lead) |
| W of +1 | TBD (DevOps lead) | TBD (Eng lead)    |

Refresh the table monthly in this file.

## Escalation chain

```
Pager (Better Stack)
     │
     ▼
Primary on-call ─── ack within 5 min ───┐
     │                                  │
     │ no ack at 5 min                  │
     ▼                                  │
Backup on-call ─── ack within 5 min ────┤
     │                                  │
     │ no ack at 10 min                 │
     ▼                                  │
Engineering manager                     │
     │                                  │
     │ no ack at 15 min                 │
     ▼                                  ▼
CTO                          Incident commander declared
```

For **security incidents**, the chain runs in parallel:

```
Better Stack alert ──► Primary on-call
              └─────► Security lead (always paged on suspected breach)
              └─────► CISO (if data exfil or KMS event)
```

## Acknowledgement & response targets

| Severity | Ack target | Response target | Update cadence       |
| -------- | ---------- | --------------- | -------------------- |
| P0       | 5 min      | 15 min          | every 15 min         |
| P1       | 15 min     | 60 min          | every 30 min         |
| P2       | 4h         | 1 business day  | once daily           |
| P3       | 1 business day | Backlog     | on update            |

## Handoff ritual (Monday 09:00 UTC)

Outgoing primary posts a handoff message in `#ops`:

```
:wave: On-call handoff for week of YYYY-MM-DD

Outgoing primary: @prev
Incoming primary: @next
Outgoing backup:  @prev-backup
Incoming backup:  @next-backup

Open incidents:
  • PM-1234 — ...  (state)

Open follow-ups:
  • Postmortem PM-1233 action #2 due Wed
  • Database vacuum spike on weekend — keep an eye on it

Risky changes shipped:
  • Stripe webhook retry logic (PR #2103) — monitor for replay errors
  • Backfill window default 90→180d for Pro plan (PR #2107)

Heads-up:
  • Audit firm starts walkthrough Thursday 14:00 UTC
  • Stripe price update goes live Friday

Acknowledged-by-next: @next
```

The incoming primary must acknowledge within 30 minutes of the handoff
post.

## Tooling setup checklist (per on-call)

- [ ] Better Stack mobile app installed + push notifications enabled
- [ ] Test page received successfully
- [ ] Slack mobile notifications enabled for `#ops` and `#incident-*`
- [ ] VPN / Tailscale on personal device
- [ ] SSH config + hardware key working from primary device
- [ ] AWS console access works (KMS + IAM)
- [ ] GitHub mobile app for PR review during incidents
- [ ] Status page admin login tested
- [ ] Runbooks bookmarked: `dr-postgres.md`, `incident-response.md`

## On-call do's and don'ts

**Do:**

- Acknowledge the page even if you're not at a keyboard — buys time.
- Escalate early if you're unsure.
- Update the status page early and often.
- Open the incident channel and invite the right people.
- Keep notes — the scribe will thank you in the postmortem.

**Don't:**

- Make code changes alone during a P0/P1 — pair with someone.
- Skip the status page update because "it's almost fixed".
- Disable a flapping alert without filing a follow-up issue.
- Wait for permission to declare an incident.

## Drills & simulations

- **Monthly** chaos drill: a randomly chosen incident scenario (e.g.,
  Postgres OOM, Stripe webhook signing key rotation). Run in 30 minutes
  on staging.
- **Quarterly** P0 tabletop with all engineers and product.
- **Annually** full DR drill (see `dr-postgres.md`).

## Compensation & limits

- Max 1 week / engineer / month (no back-to-back rotations).
- Pager pay applied per the on-call policy.
- If primary is paged more than 3 times in a single off-hours night,
  shift to backup for the rest of the night.
- Mandatory recovery: take next morning off after any night-time P0/P1
  page lasting > 60 minutes.
