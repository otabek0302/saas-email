# PromptLab

AI-powered email parsing platform for procurement teams. Connect Gmail / Microsoft 365 / IMAP, let AI extract supplier data (POs, RFQs, invoices) with confidence scoring, review, and export to CSV / XLSX.

---

## Quickstart (worker)

```bash
git clone <repo-url> saas-email
cd saas-email

# 1. Get the env file (one of):
cp .env.example .env                # use defaults (stub mode)
# OR drop the shared .env you received into this folder

# 2. Bring up the stack (first run: ~5-10 min build)
docker compose up -d

# 3. Open the app
open http://localhost              # marketing site via Caddy
open http://localhost:3000         # web direct (no Caddy)
```

After signing up (email/password or "Continue with Google"), you'll land on an empty workspace ready for your first mailbox connection.

---

## What runs

| Container | Purpose | Port |
|---|---|---|
| `promptlab-postgres-1` | Postgres 16 — schema, records, audit | 5432 |
| `promptlab-redis-1` | Redis 7 — cache + BullMQ queues | 6379 |
| `promptlab-migrate-1` | One-shot — applies Prisma schema + trigger SQL | (exits 0) |
| `promptlab-api-1` | NestJS API on Fastify | 4000 |
| `promptlab-web-1` | Next.js 15 web (marketing + dashboard) | 3000 |
| `promptlab-caddy-1` | Reverse proxy — fronts web + api | 80 / 443 |

---

## What works out of the box

Runs in a **mock + real hybrid mode**: every screen is clickable end-to-end without external keys; flip the relevant env var(s) to swap each surface to its live integration.

- ✅ Marketing pages: `/`, `/pricing`, `/features`, `/security`, `/privacy`, `/terms`, `/contact`
- ✅ Sign-up: name + email + password (show/hide toggle). Workspace auto-created server-side.
- ✅ Sign-in: email + password (show/hide toggle), refresh-token rotation, JWT
- ✅ "Continue with Google" — real OAuth Authorization Code flow when `GOOGLE_OAUTH_*` env vars are set
- ✅ Dashboard at `/dashboard` — workspace overview
- ✅ Inbox: `/dashboard/inbox/extracted` — 14-column procurement table, filters, side panel, bulk Confirm / Reject / Re-parse
- ✅ Exports: `/dashboard/exports` — CSV / XLSX generation
- ✅ Settings: `/dashboard/settings` — workspace, members, 2FA, password, audit
- ✅ Profile: `/profile` — view / edit / password / security
- ✅ Settings → Integrations: Gmail / Microsoft 365 / Custom IMAP cards. Runs in **mock mode** by default so the flow is fully clickable. Set `NEXT_PUBLIC_USE_MOCK_ACCOUNTS=false` and configure the OAuth client IDs to use real mailbox OAuth.
- ✅ 2FA enrollment (TOTP)
- ✅ Audit log (`audit_events` table, append-only via DB trigger)
- ✅ 3-day trial on signup; Stripe checkout for Pro

## What is stubbed without external keys

Open `.env` — anything left empty falls back to a safe stub:

| Service | Empty = | Fill to enable |
|---|---|---|
| `LLM_PROVIDER=stub` | Mock 14-column JSON returned per email | Set to `gemini` + add `GEMINI_API_KEY` (free at https://aistudio.google.com) |
| `STRIPE_SECRET_KEY=` | Stub checkout, UI still renders | Add `sk_test_...` from https://dashboard.stripe.com/test/apikeys |
| `STRIPE_WEBHOOK_SECRET=` | No post-payment activation | See **Stripe webhooks** below |
| `RESEND_API_KEY=` | Trial emails log to `docker logs api` | Sign up at https://resend.com (3,000 emails/mo free) |
| `GOOGLE_OAUTH_*` empty | "Sign in with Google" button hidden | Create OAuth app at https://console.cloud.google.com |
| `GMAIL_OAUTH_*` empty | Gmail mailbox connect disabled | Same Google Cloud project + Gmail API enabled |
| `MICROSOFT_OAUTH_*` empty | Microsoft 365 connect disabled | App registration at https://portal.azure.com |

LLM provider is **Gemini-only** (OpenAI and Anthropic were intentionally removed to keep the stack on a free tier).

---

## Stripe webhooks (only if testing payment flow end-to-end)

**Webhook secrets are per-machine.** Each developer who wants to test the full webhook flow runs the Stripe CLI locally.

```bash
# Install (macOS)
brew install stripe/stripe-cli/stripe

# Sign in to Stripe test mode (opens browser)
stripe login

# Forward Stripe events to your local API
stripe listen --forward-to http://localhost:4000/webhooks/stripe
```

The CLI prints:
```
Ready! Your webhook signing secret is whsec_...
```

Paste **that** `whsec_...` into **your local `.env`** (not the shared one in git):

```
STRIPE_WEBHOOK_SECRET=whsec_...
```

Restart the api: `docker compose restart api`. While `stripe listen` is running, webhook events flow.

The API listens for 4 events:
- `checkout.session.completed` — activate Pro after first payment
- `invoice.paid` — extend subscription period on renewal
- `invoice.payment_failed` — mark past_due, eventually downgrade
- `customer.subscription.deleted` — force downgrade

If `STRIPE_WEBHOOK_SECRET` is empty, the UI still works: you can click "Upgrade to Pro" → Stripe Checkout opens → pay with test card `4242 4242 4242 4242`. The post-payment plan activation just won't fire automatically (it would in production with a real webhook URL).

---

## Generate fresh secrets

Don't ship the dev placeholders to production:

```bash
openssl rand -base64 48   # use for JWT_SECRET
openssl rand -base64 48   # use for KMS_KEK (different value)
```

Paste into `.env`. They're required to be 32+ chars.

---

## Common commands

```bash
# Stack lifecycle
docker compose up -d                # start everything
docker compose down                 # stop, keep data
docker compose down -v              # stop, WIPE postgres data
docker compose restart api          # restart just the api after env change
docker compose logs -f api          # follow api logs (useful for trial emails when RESEND empty)

# Database
docker exec -it promptlab-postgres-1 psql -U promptlab -d promptlab

# Inspect your data
docker exec -i promptlab-postgres-1 psql -U promptlab -d promptlab <<'SQL'
SELECT email FROM users;
SELECT name, plan FROM workspaces;
SELECT status, fields->>'supplier' FROM extracted_records LIMIT 10;
SQL
```

---

## Spec

See [`PromptLab_Trial_Group_Instructions.md`](./PromptLab_Trial_Group_Instructions.md) at the repo root.
