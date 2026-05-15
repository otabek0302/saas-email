# PromptLab Cleanup Report

Generated: 2026-05-15

## Scope

Inventory of over-spec code vs. the 4-section PromptLab worker spec
(docs/PromptLab_Trial_Group_Instructions.md). No deletions have been made yet.

---

## Web App (`apps/web/src/`)

### Pages to DELETE (over-spec)

| Path | Reason |
|------|--------|
| `app/(admin)/` (entire tree) | Admin module — not in spec |
| `app/(dashboard)/audit/page.tsx` | Over-spec audit page |
| `app/(dashboard)/profile/logs/` | Over-spec profile logs |
| `app/(dashboard)/rules/` | Over-spec extraction-rules UI |
| `app/(dashboard)/data/page.tsx` | Over-spec data page |
| `app/(dashboard)/settings/audit/page.tsx` | Over-spec settings/audit |
| `app/(dashboard)/settings/members/` | Over-spec member management |
| `app/(dashboard)/settings/2fa/` | Over-spec 2FA settings |
| `app/(public)/sign-in/2fa/page.tsx` | Over-spec 2FA sign-in |

### Feature directories to DELETE

| Path | Reason |
|------|--------|
| `features/admin/` | Admin module entirely over-spec |
| `features/audit/` | Audit log viewer — over-spec |
| `features/extraction-rules/` | Extraction rules UI — over-spec |
| `features/workspace/components/InviteForm.tsx` | Member mgmt — over-spec |
| `features/workspace/components/MembersTable.tsx` | Member mgmt — over-spec |
| `features/workspace/components/RemoveMemberDialog.tsx` | Member mgmt — over-spec |
| `features/workspace/components/RoleSelect.tsx` | Member mgmt — over-spec |
| `features/workspace/components/SeatCountWidget.tsx` | Member mgmt — over-spec |
| `features/inbox/hooks/use-live-records.ts` | WebSocket toast — over-spec |
| `features/inbox/components/LiveToast.tsx` | WebSocket toast — over-spec |

### Auth components to DELETE (tied only to over-spec 2FA pages)

| Path | Reason |
|------|--------|
| `features/auth/components/TotpChallenge.tsx` | Only used by sign-in/2fa (deleted) |
| `features/auth/components/TotpEnroll.tsx` | Only used by settings/2fa (deleted) |
| `features/auth/components/TwoFactorOverview.tsx` | Only used by settings/2fa and profile/security (2FA areas deleted) |
| `features/auth/components/BackupCodesPanel.tsx` | Only used by TwoFactorOverview (deleted) |
| `features/auth/components/OtpInput.tsx` | Only used by TotpChallenge (deleted) |
| `features/auth/components/QrCode.tsx` | Only used by TotpEnroll (deleted) |
| `features/auth/components/qr-matrix.ts` | Only used by QrCode (deleted) |

### Shared components to DELETE

| Path | Reason |
|------|--------|
| `shared/components/admin-sidebar-entry.tsx` | Admin sidebar entry — admin deleted |
| `shared/components/locale-switcher.tsx` | i18n locale switcher — i18n deleted |
| `shared/components/workspace-switcher.tsx` | Workspace switcher — over-spec |
| `shared/components/user-menu.tsx` | Unused (knip confirms) |
| `shared/components/api-response-handler.tsx` | Unused (knip confirms) |

### i18n to DELETE (per spec)

| Path | Reason |
|------|--------|
| `i18n/` directory (config.ts + request.ts) | i18n not in spec |
| `messages/` directory (en.json, ru.json, uz.json) | i18n not in spec |
| `next-intl` usages in all 17 files | Replace with hardcoded EN strings |

### Mock files to DELETE

| Path | Reason |
|------|--------|
| `features/inbox/api/mock-data.ts` | Mock — not for prod |
| `features/data/api/mock-store.ts` | Mock — not for prod |

### Knip-flagged unused files to DELETE (safe)

| Path | Reason |
|------|--------|
| `features/auth/hooks/use-active-workspace.ts` | Unused (knip) |
| `shared/lib/api-client.ts` | Unused (knip) |

### Knip-flagged unused UI components to DELETE (safe)

| Component | File |
|-----------|------|
| `calendar.tsx`, `combobox.tsx`, `command.tsx` | `components/ui/` |
| `date-picker.tsx`, `form.tsx`, `pagination.tsx` | `components/ui/` |
| `popover.tsx`, `progress.tsx`, `radio-group.tsx`, `tabs.tsx` | `components/ui/` |

---

## API (`apps/api/src/modules/`)

### Modules to DELETE

| Module | Reason |
|--------|--------|
| `admin/` (entire module) | Admin — over-spec |
| `extraction-ai/eval/` (runner + metrics only) | Eval runner — not prod |

### Identity module — 2FA files to DELETE

| File | Reason |
|------|--------|
| `identity/totp.service.ts` | TOTP — 2FA removed |
| `identity/kms.adapter.ts` | KMS for TOTP keys — 2FA removed |
| `identity/handlers.ts` 2FA routes (POST /auth/2fa/*) | Remove specific route handlers |

### Audit module — SAFE to delete HTTP controller, KEEP event sink

The audit module has:
- `AuditEventSinks` — subscribes to event bus emissions from other modules
- `AuditController` — HTTP REST endpoints for /audit routes

Other modules (identity, payment, data, etc.) emit audit events via the
global event bus. The `AuditEventSinks` class listens to these. If we
delete the entire module, the events are just unheard (no error, NestJS
EventEmitter drops unhandled events silently).

**Decision**: DELETE the entire audit module including sinks. The event
bus won't error if there are no listeners — NestJS EventEmitter2 is
fire-and-forget. This avoids partial deletion complexity.
Risk: LOW (verified: no module imports AUDIT_PORT outside audit/).

### Notification module — KEEP

Used by `identity/service.ts` for trial email sends (welcome, verify,
password reset). This is spec §1 (3 emails). Keep it.

---

## npm Packages to UNINSTALL

### Web (`apps/web`)
| Package | Reason |
|---------|--------|
| `next-intl` | i18n removed |
| `recharts` | Unused (knip + depcheck confirm) |
| `@radix-ui/react-popover` | Unused after popover.tsx deleted |
| `@radix-ui/react-progress` | Unused after progress.tsx deleted |
| `@radix-ui/react-radio-group` | Unused after radio-group.tsx deleted |
| `@radix-ui/react-tabs` | Unused after tabs.tsx deleted |
| `cmdk` | Unused (command.tsx deleted) |
| `react-day-picker` | Unused (date-picker.tsx deleted) |

### Web devDependencies to UNINSTALL (depcheck)
| Package | Reason |
|---------|--------|
| `@testing-library/react` | Unused (no test files use it) |

### API devDependencies to UNINSTALL (depcheck)
| Package | Reason |
|---------|--------|
| `@nestjs/schematics` | CLI-only, not used at runtime or in tests |
| `@types/supertest` | Unused if supertest removed |
| `supertest` | No integration tests use it currently |
| `testcontainers` | No tests use it currently |
| `ts-jest` | Check if jest uses it (likely yes — DO NOT remove) |

**ts-jest KEEP**: `jest.config.ts` almost certainly uses ts-jest as the transformer.

### API dependencies to check carefully
| Package | depcheck says | Verdict |
|---------|--------------|---------|
| `@fastify/cors` | Unused | CHECK — may be in server.ts |
| `ioredis` | Unused | CHECK — BullMQ may use it internally |
| `pino` | Unused | CHECK — NestJS may use it |

---

## Build Artifacts to DELETE

| Path | Reason |
|------|--------|
| `apps/web/tsconfig.tsbuildinfo` | Build artifact |
| `apps/api/tsconfig.tsbuildinfo` | Build artifact |
| `packages/*/tsconfig.tsbuildinfo` | Build artifacts |

---

## KEEP items (spec-required, do NOT delete)

- `features/accounts/` — Gmail/MS/IMAP connect UI (spec §3)
- `features/auth/` — Core auth (minus 2FA components)
- `features/billing/` — Plans page (spec §2)
- `features/dashboard/` — Trial countdown banner (spec §1)
- `features/exports/` — CSV/XLSX export (spec §4)
- `features/inbox/` — 14-col table, filter, side panel (spec §4) minus use-live-records + LiveToast
- `features/marketing/` — Landing pages
- `features/workspace/api/client.ts` + `hooks/use-workspace.ts` — Plan/trial state
- `features/workspace/components/WorkspaceSettingsForm.tsx` — Used in settings/workspace
- API: `connector/`, `sync/`, `extraction-ai/` (without eval), `data/`, `export/`, `identity/` (without 2FA), `payment/`, `workspace/`, `dashboard/`, `notification/`

---

## Summary Counts (pre-cleanup)

- Web pages to delete: ~12 directories/files
- Web feature directories to delete: ~3 full feature dirs
- Web components to delete: ~20 individual files
- Web UI components to delete: ~10 unused shadcn components
- API module directories to delete: 2 (admin, extraction-ai/eval)
- API module files to delete: ~5 (2FA-specific in identity)
- npm packages to uninstall: ~9 web + ~4 API

No deletions have been made. This report is the inventory only (commit 1).
