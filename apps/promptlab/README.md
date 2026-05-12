# PromptLab

AI-powered email parsing platform for procurement teams. Connect Gmail / Microsoft 365 / IMAP mailboxes, let an LLM extract structured supplier data (POs, RFQs, invoices) with confidence scoring, review the extracted records, and export to CSV / XLSX.

> **Tagline:** AI-parsed supplier emails, ready to ship.

This is the generated code repo. The source specs (Brief, SoW, Architecture, Database, Infrastructure) live in the sibling `../agentic-workflow/deliverables/` repo.

---

## Stack

- **Frontend:** Next.js 15 (App Router) · TypeScript · shadcn/ui + Tailwind · Inter + JetBrains Mono
- **Backend:** NestJS 10 on Fastify · TypeScript · Prisma 5 · BullMQ on Redis
- **DB:** PostgreSQL 16 (Docker, on-VPS; WAL-G PITR to Backblaze B2)
- **Cache + queues:** Redis 7 (Docker, AOF on)
- **LLM:** OpenAI `gpt-4o-mini` (default) · Anthropic Claude Haiku 4.5 (alternative)
- **Payments:** Stripe Checkout + per-seat Enterprise subscriptions
- **Mailbox connectors:** Gmail API readonly · Microsoft 365 Graph (`Mail.Read`) · Generic IMAP
- **Object storage:** Cloudinary (attachments + exports)
- **Secret vault:** AWS KMS (envelope encryption)
- **Edge:** Cloudflare (CDN+WAF+DNS) + Caddy on VPS (TLS)
- **Hosting:** Single VPS (Ubuntu 24.04) running Docker Compose

## Architecture

**Hybrid modular monolith with extraction-ready boundaries.** Each service module lives under `apps/api/src/modules/<svc>/` with a `port.ts` interface, no cross-module FKs, Kafka-shaped event names emitted via in-process EventEmitter today.

Service inventory (13 modules):

| ID | Service | MVP |
|---|---|---|
| S1 | IDENTITY-SERVICE | ✓ |
| S2 | NOTIFICATION-SERVICE | ✓ |
| S3 | MESSAGES-SERVICE | deferred |
| S4 | AUDIT-SERVICE | ✓ |
| S5 | ANALYTICS-SERVICE | ✓ |
| S6 | PAYMENT-SERVICE | ✓ |
| S7 | WORKSPACE-SERVICE | ✓ |
| S8 | CONNECTOR-SERVICE | ✓ |
| S9 | SYNC-SERVICE | ✓ |
| S10 | EXTRACTION-AI-SERVICE | ✓ |
| S11 | DATA-SERVICE | ✓ |
| S12 | EXPORT-SERVICE | ✓ |
| S13 | ADMIN-SERVICE | ✓ |

## Quickstart

```bash
# Prereqs: Node 20+, pnpm 9+, Docker, Docker Compose v2
pnpm install
cp .env.example .env  # then fill in your values

# Start the full stack (caddy + web + api + postgres + redis):
pnpm docker:dev

# Or run apps directly without Docker:
pnpm dev
```

Web: http://localhost:3000 · API: http://localhost:4000 · Caddy front: http://localhost

## Repository layout

```
promptlab/
├── apps/
│   ├── api/                  NestJS modular monolith (S1-S13)
│   └── web/                  Next.js 15 App Router
├── services/                 empty (extraction-ready slot)
├── packages/
│   ├── ports/                Cross-module port interfaces
│   ├── events/               Kafka-shaped event schemas
│   └── types/                Shared TS types + enums
└── infra/
    ├── compose/              Docker Compose files (dev/staging/prod)
    ├── docker/               Caddy + Postgres + Redis Dockerfiles
    ├── scripts/              deploy/health/restore scripts
    └── environments/         per-env env files
```

## Source specifications

| Doc | Location |
|---|---|
| Project Brief | `../../agentic-workflow/deliverables/brief/promptlab-brief.html` |
| Scope of Work | `../../agentic-workflow/deliverables/scope-of-work/promptlab-sow.html` |
| System Architecture | `../../agentic-workflow/deliverables/architecture/promptlab-architecture.html` |
| Database Diagram | `../../agentic-workflow/deliverables/database/promptlab-database.html` |
| Infrastructure | `../../agentic-workflow/deliverables/infrastructure/promptlab-infrastructure.html` |
| Structured scope | `../../agentic-workflow/state/SCOPE.md` |
| Task graph | `../../agentic-workflow/state/TASKS.md` |
| Stack guidance | `../../agentic-workflow/memory/STACK-GUIDANCE.md` |

## License

Proprietary — © 2026 PromptLab.
