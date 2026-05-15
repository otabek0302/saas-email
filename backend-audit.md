# Backend audit (2026-05-15)

Read-only audit of `/Users/fenix_systems/Desktop/saas-email/apps/api/src` plus
related `packages/ports/src` and `apps/api/prisma/`. Scope: every `.ts` file
excluding `*.spec.ts` / `*.test.ts`.

The codebase currently typechecks. The findings below are problems that
typechecking cannot see: dead exports, stale comments referencing removed
features, schema rows nobody reads, and a couple of small contract drifts.

---

## Critical — broken or about-to-break

(Items that will block typecheck OR will cause a runtime error.)

### apps/api/src/modules/payment/service.ts
- Lines 166–174: `@OnEvent(EVENT_NAMES.WORKSPACE_SEAT_ADDED)` and
  `@OnEvent(EVENT_NAMES.WORKSPACE_SEAT_REMOVED)` register `onSeatAdded` /
  `onSeatRemoved` listeners. Workspace member/invite mutations were stripped
  (`listMembers/updateMemberRole/removeMember` no longer have callers, no
  service code emits SEAT_ADDED / SEAT_REMOVED). These handlers will never
  fire. They also pull in `syncSeatCount` which is otherwise only reachable
  via `PaymentPortImpl.updateSeatCount` (also unused — see below).
  → Remove the two `@OnEvent` listeners, drop `syncSeatCount`, and delete
  `PaymentPortImpl.updateSeatCount` + the matching `PaymentPort.updateSeatCount`
  method. The DB trigger in `00004_seat_count_trigger` already keeps
  `subscriptions.seat_count` aligned for the (no-longer-existing) member
  flow.

### apps/api/src/modules/identity/oauth.service.ts (entire file)
- `OAuthService` is exported but NOT registered in `identity.module.ts`
  (the module only wires `IdentityRepository`, `IdentityService`, the
  controllers, and `IDENTITY_PORT`). Nest will throw at first injection
  attempt if anything DI-resolves `OAuthService`. The actual OAuth flow
  used by the handlers is `IdentityService.startGoogleOAuth` /
  `completeGoogleOAuth` (different shape).
  → Delete `oauth.service.ts` (and `adapters/google-oauth.ts` — see below).

### apps/api/src/modules/identity/adapters/google-oauth.ts (entire file)
- `GoogleOAuthAdapter` is consumed ONLY by the unwired `OAuthService` above.
  Not provided in `IdentityModule`. Dead injection target.
  → Delete with `oauth.service.ts`.

### apps/api/src/modules/data/handlers.ts
- `confirm` / `reject` flow (lines 91–104): controller passes `userId` via
  `readUserId` (raw header read at line 179) but `readUserId` here reads
  `x-user-id` directly with no JWT fallback. The dashboard/extraction-ai
  handlers do the same. Combined with the global onRequest hook in
  `server.ts` that decodes a Bearer JWT into `x-user-id`, this works today.
  But it means `confirm`/`reject` (and all data, dashboard, extraction-ai
  endpoints) BYPASS auth in NODE_ENV=production whenever the caller has
  forged the header without a Bearer token, because `readUserId` here only
  rejects the empty string — there is no Bearer-token requirement.
  → Align with the `connector/handlers.ts` / `identity/handlers.ts` /
  `sync/handlers.ts` shape (read Bearer JWT first, only fall back to
  `x-user-id` when NODE_ENV !== 'production'). Files affected: data,
  dashboard, extraction-ai, export.

---

## High — dead code that's safe to delete

(Unused exports, stale comments, dead imports that typecheck currently
passes.)

### packages/ports/src/audit.ts (entire file)
- `AuditPort` and `AuditWrite` are exported via `packages/ports/src/index.ts`
  but no module in `apps/api/src` imports them. The audit service module
  was already deleted.
  → Delete the file and its export line in `packages/ports/src/index.ts`
  (`export type { AuditPort } from './audit.js';`).

### apps/api/src/modules/identity/repository.ts
- Lines 68–86: `findTwoFactorByUserId`, `upsertTwoFactor`, `deleteTwoFactor`
  — no consumer. The 2FA stub methods were removed from the service per the
  changelog.
  → Drop the methods. The `TwoFactorSettings` Prisma model can stay
  (data may exist in the DB) but consider archival once you're sure nothing
  reads it (see schema-drift section below).
- Lines 44–48: `findActiveSession` — no consumer (only `findSessionByRefreshHash`
  is used).
  → Drop.

### apps/api/src/modules/identity/events.ts (entire file)
- `IDENTITY_EVENTS`, `UserSignedUpPayload`, `EmailVerifiedPayload`,
  `PasswordResetRequestedPayload` — none of these are imported anywhere
  (service.ts emits via `EVENT_NAMES.AUTH_*` directly).
  → Delete the file.

### apps/api/src/modules/identity/handlers.ts
- Line 28: `TODO(prod): 2FA guard on sensitive actions (password change,
  account delete).` — 2FA was removed; this TODO is permanently stale.
- Lines 257–273: `readSessionId` is defined but never called inside the
  module. Search-confirmed no external use.
  → Delete the TODO comment and the `readSessionId` function.

### apps/api/src/modules/identity/service.ts
- Line 34: docstring says "2FA via TOTP (RFC 6238) — see totp.service.ts."
  `totp.service.ts` does not exist; 2FA was removed.
- Lines 503–506: docstring "Public so subscribing services (oauth, totp)
  can issue tokens after their own challenge completes." — oauth.service.ts
  is the unwired/dead one above; totp.service.ts never existed.
  → Update comments.

### apps/api/src/modules/identity/adapters/local.ts
- `IDENTITY_PORT` Symbol is exported and bound in `IdentityModule.providers`,
  but no other module injects `IDENTITY_PORT` anywhere (only
  `PAYMENT_PORT`, `WORKSPACE_PORT`, `CONNECTOR_PORT`, `DATA_PORT` are
  cross-imported). The whole `localIdentityAdapter` + `IDENTITY_PORT`
  binding is currently dead.
  → Leave the symbol for future use, but at minimum drop it from
  `IdentityModule.exports` if no module needs it. Same applies to the other
  unused PORT exports below.

### apps/api/src/modules/notification/notification.module.ts + adapters/local.ts
- `NOTIFICATION_PORT` Symbol is bound and exported, but nothing injects it
  outside this module (all callers use `NotificationService` directly).
  → Drop the `useFactory` provider + `NOTIFICATION_PORT` from `exports`.

### apps/api/src/modules/notification/gateway.ts (entire file)
- `NotificationsGateway` is registered as a provider but only contains a
  TODO comment block. No `@WebSocketGateway` decorator, no handlers, no
  consumer. The "online/WebSocket sync" feature was removed per the
  changelog; the file documents an unimplemented WS surface.
  → Delete the file and remove `NotificationsGateway` from
  `notification.module.ts` providers.

### apps/api/src/modules/notification/handlers.ts
- Line 24: `TODO(prod): rate-limit guard on POST + use real AuthGuard.`
  Throttler is wired globally; AuthGuard is via JWT in server.ts.
  → Refine or remove the TODO.

### apps/api/src/modules/notification/events.ts
- `NOTIFICATION_EVENTS` / `NotificationCreatedPayload` /
  `NotificationReadPayload` / `NotificationEventName` — no consumer (these
  events are never emitted anywhere). The file's docstring says the WS
  gateway listens, but the gateway is empty.
  → Drop the event constants + payload interfaces. `TEMPLATE_IDS` and
  `TemplateId` are used and must stay.

### apps/api/src/modules/workspace/repository.ts
- Lines 70–105: `listMembers`, `updateMemberRole`, `removeMember` — no
  consumer.
- Lines 115–128: `createInvite`, `findInviteByTokenHash`,
  `markInviteAccepted` — no consumer (invite feature deleted).
  → Drop all five methods. `findMember`, `addMember`, and
  `countActiveMembers` are still used by `WorkspaceService.getMembership`
  / `countActiveSeats` and the auto-signup hook.

### apps/api/src/modules/workspace/events.ts
- Lines 13–15: `SEAT_INVITED`, `SEAT_ADDED`, `SEAT_REMOVED` in
  `WORKSPACE_EVENTS` — never emitted by any code path (member/invite
  features stripped).
- Line 17: `RESTORED: EVENT_NAMES.WORKSPACE_RESTORED` — never emitted.
- Lines 30–62: `WorkspaceSeatInvitedPayload`, `WorkspaceSeatAddedPayload`,
  `WorkspaceSeatRemovedPayload`, `WorkspaceRestoredPayload` — no imports.
  → Trim `WORKSPACE_EVENTS` to `{ CREATED, DELETED }` and drop the four
  unused payload interfaces. Note: this lets you also drop
  `WORKSPACE_SEAT_INVITED / SEAT_ADDED / SEAT_REMOVED / WORKSPACE_RESTORED`
  from `packages/events/src/index.ts` (consumers gone).

### apps/api/src/modules/workspace/port.ts
- Line 22: `// TODO(prod):�� add WorkspaceService.getBySlug() once route
  handlers need it.` — the comment contains a UTF-8 replacement char `��`
  (corrupted character pair after `TODO(prod):`). Same pattern repeats in
  `payment.module.ts:25`, `payment/webhook.handler.ts:43,47`,
  `payment/dunning.service.ts:19,27`, `payment/trial.service.ts:139,198`.
  → Fix the corrupted unicode (or just delete the TODOs — see Medium
  section).

### apps/api/src/modules/connector/events.ts
- Lines 18–21: `ACCOUNT_REVOKED`, `ACCOUNT_DELETED`, `ACCOUNT_RESTORED` —
  never emitted by `ConnectorService` (only `ACCOUNT_CONNECTED` and
  `ACCOUNT_DISCONNECTED`). Sync module also never listens for them despite
  the docstring claiming so.
- Lines 39–66: `AccountRevokedPayload`, `AccountDisconnectedPayload`
  (wrong shape — service emits an extended payload inline at service.ts:332),
  `AccountDeletedPayload`, `AccountRestoredPayload` — orphan types.
  → Trim `CONNECTOR_EVENTS` and the payload interfaces to the two events
  that actually fire. Drop the dead names from `packages/events/src/index.ts`
  if no consumer remains.

### apps/api/src/modules/connector/repository.ts
- Lines 105–110: `listConsents` — never called.
  → Drop.

### apps/api/src/modules/connector/service.ts
- Line 407: `userId: 'unknown', // TODO(prod): pull from auth context` —
  inside `reauth` which is reached from a handler that has `readUserId(req)`
  in scope; the user id should be threaded through. Either fix or document
  why "unknown" is the deliberate behavior.

### apps/api/src/modules/sync/events.ts
- Line 10: `Frontend WS — receives ACCOUNT_SYNC_PROGRESS via SyncGateway` —
  `SyncGateway` was deleted per the changelog. The events are still emitted
  by the backfill processor and consumed by the AI parse processor; only
  the WS-fanout consumer is gone.
  → Update the docstring.

### apps/api/src/modules/sync/attachment.uploader.ts (entire file)
- `AttachmentUploader` is registered in `SyncModule` but the only call site
  in `backfill.processor.ts:566` is `void this.attachments;` — explicitly
  documented as "Reference unused dep so DI doesn't complain in tests."
  All three methods (`upload`, `deleteForWorkspace`, `deleteForRawEmail`)
  are pure stubs that log and return nothing useful. Attachment binaries
  are NOT uploaded today; metadata is stored on `raw_emails.attachments`
  JSON via `persistRawEmail`.
  → Either delete the file + remove from `SyncModule` providers + remove
  the constructor injection in `BackfillProcessor`, OR mark the constructor
  param `private readonly attachments?` and remove the `void this.attachments`
  line. The S12 export module uses `CloudinaryUploader` separately for
  finished-export uploads; no overlap.

### apps/api/src/modules/sync/service.ts
- Lines 144–153: `pauseAccount` / `resumeAccount` — both contain `TODO(prod):
  also pause BullMQ queue / re-enqueue paused jobs`. Wired through
  `SyncPort`, but `SYNC_PORT` symbol is not injected by any other module
  (see PORT discussion below). These methods are reachable only through the
  dead port surface.

### apps/api/src/modules/sync/adapters/local.ts + sync.module.ts
- `SYNC_PORT` exported but no other module imports it. Same dead-port
  pattern as `IDENTITY_PORT` / `NOTIFICATION_PORT` / `EXTRACTION_PORT`
  / `EXPORT_PORT`. The `localSyncAdapter` wrapper exists to satisfy a
  consumer that no longer exists.
  → Consider dropping the port export + factory if the workers don't need
  port-level abstraction. (Or leave for future S10 / S13 wiring — but
  document that fact.)

### apps/api/src/modules/sync/repository.ts
- Lines 54–59: `setStatus` — never called (callers use `updateJob` with a
  status object).
  → Drop.
- Lines 28–33: `findLatestActiveForAccount` — called once from
  `SyncService.enqueueBackfill` and `enqueueBackfillFull`. Keep.

### apps/api/src/modules/sync/raw-email.repository.ts
- Lines 43–51: `setAiParseStatus` — never called (AI parse processor uses
  `prisma.rawEmail.update` directly at ai-parse.processor.ts:298,402).
  Should either route through this helper or drop it.
- Lines 53–60: `listForAccount` — never called.
- Lines 62–64: `countForAccount` — never called.
- Lines 66–71: `deleteExpired` — never called (no retention cron is wired).
  → Drop the four unused methods, or wire `setAiParseStatus` through the
  processor (cleaner).

### apps/api/src/modules/extraction-ai/service.ts
- Lines 60–93: `enqueue` and `reparse` ExtractionPort methods are stubs
  with `TODO(prod)` for the real path. They write a synthetic row with a
  zero-uuid workspaceId. `EXTRACTION_PORT` is not injected anywhere outside
  the extraction-ai module, so these stubs never run.
  → Either implement, or remove the port surface + delete these methods.
  Real work happens in `AiParseProcessor`.
- Line 71: `this.logger.warn('enqueue stub for raw_email=...')` and
  Line 159: `this.logger.log('runRule stub (TASK-081): ...')` — explicit
  stub markers visible at runtime.

### apps/api/src/modules/extraction-ai/repository.ts
- Lines 73–78: `listRunsForEmail` — never called.
  → Drop.

### apps/api/src/modules/payment/repository.ts
- Lines 50–72: `listInvoices`, `upsertInvoice` — `listInvoices` is used by
  the `/billing/invoices` controller path. `upsertInvoice` is never called
  (webhook handler is stub-only).
  → Keep `listInvoices`, drop `upsertInvoice` or wire it from the webhook
  handler.

### apps/api/src/modules/payment/dunning.service.ts (entire file)
- `DunningService.sweepPastDue` is a stub returning `{ scanned: 0 }`. Never
  called. The class is registered in `PaymentModule.providers` but unused.
  Has corrupted unicode `��` at lines 19 and 27.
  → Either delete the file + remove from providers, or implement.

### apps/api/src/modules/payment/webhook.handler.ts
- Lines 43–50: `TODO(prod): implement idempotency check` and `route by
  event.type` — webhook is a no-op other than signature verification.
  Currently advertised by the route but is not wired into any state
  transitions. Corrupted unicode at lines 43, 47.

### apps/api/src/modules/payment/port.ts (PaymentPortImpl)
- Lines 32–34: `updateSeatCount` — only reachable via the unused
  `PaymentPort.updateSeatCount` (no caller). Tied to the dead seat-add /
  seat-remove listeners in `service.ts`.
  → Drop the method, drop the matching port-interface method in
  `packages/ports/src/payment.ts` (line 22).

### apps/api/src/modules/export/handlers.ts
- Line 13: `Plan` import is consumed only inside `resolvePlan`. Fine.
- Lines 71–74: when `export_.get(id)` returns null the handler throws
  `UnauthorizedException({ code: 'EXPORT_NOT_FOUND', message: 'Export not
  found' })`. UnauthorizedException maps to 401 — the correct status code
  for `EXPORT_NOT_FOUND` is 404 (`NotFoundException`).
  → Replace with `NotFoundException`.

### apps/api/src/modules/export/cloudinary.uploader.ts
- Stub returns `https://res.cloudinary.com/_stub/...` URLs. Documented but
  worth surfacing — exports created in this state will never be downloadable
  in production until TASK-100 lands.

### apps/api/src/modules/export/expiry.cron.ts
- `ExpiryCron.sweep()` exists but no `@Cron` decorator or scheduler hooks
  it up. Documented as TASK-102 pending. Registered as a provider for DI;
  consumers do not exist.
  → Either remove from providers until scheduled, or wire `@nestjs/schedule`.

### apps/api/src/modules/export/export.processor.ts
- `ExportProcessor` is registered as a provider but has no `@Processor`
  decorator (commented as "BullMQ worker stub. Wired by compose-root via
  @nestjs/bullmq. We define the processor only; the actual `@Processor`
  ... happen in TASK-100"). The class is therefore dead: no BullMQ wiring
  exists in `ExportModule` (which does NOT call `BullModule.registerQueue`
  for 'exports'). `ExportService.createWithPlanGate` logs "export queued"
  but never actually enqueues anything.
  → This is a known gap (TASK-100), but worth surfacing: every
  `POST /api/exports` creates a Prisma row with `status='queued'` that no
  worker will ever pick up. Either land the queue or change the API to
  fail explicitly until exports are wired.

### apps/api/src/modules/data/handlers.ts
- Lines 24–26: `TODO(prod): replace header-based auth stubs with the JWT
  AuthGuard from S1 once it lands. Same TODO applies across all modules.
  TODO(prod): role guard — Member role gets restrictToConfirmed=true.` —
  partially stale: S1 JWT auth is wired via the global onRequest hook.
  → Tighten or remove TODOs to reflect what's actually missing
  (a Nest guard vs the current header-driven flow).

### apps/api/src/modules/data/bulk.service.ts
- Lines 66–72: `TODO(prod): inject ExtractionPort and call
  extractionPort.reparse(recordId).` — the reparse path silently treats
  every record as "succeeded" without actually re-parsing. UI consumers
  will believe the reparse worked.

### apps/api/src/modules/data/side-panel.service.ts
- Lines 57–59: `TODO(prod): inject SyncPort and call getRawEmail(record.rawEmailId)
  returning decrypted preview + attachment metadata. Stubbed for now.` —
  `sourceEmail` is always `null` in the response, which means the side
  panel never shows the source email body.

### apps/api/src/modules/data/search.service.ts
- Line 90: `TODO(prod): supplier/currency facets via raw query against fields
  JSONB`. The function returns empty arrays for `bySupplier` / `byCurrency`.
- Lines 38–63: empty-query fallback returns `{ rows: [], total: 0 }` even
  when there are records with the given status. UX-wise this means the
  search endpoint with empty `query` returns nothing even if 1000 records
  exist. Worth a comment-vs-behavior reconciliation.

---

## Medium — TODO markers for completed work, stale comments

### apps/api/src/modules/payment/payment.module.ts
- Lines 16–20: doc lists subscriptions that no longer exist:
  `workspace.seat.added → Stripe quantity sync (PaymentService)` and
  `workspace.seat.removed → ...`. Seat events are not fired anywhere.
- Lines 25–26: `TODO(prod):�� register BullMQ Processor for trial-sweep
  cron and dunning cron when @nestjs/bull integration lands.` — module
  already imports `BullModule` indirectly; cron registration is what's
  missing. Corrupted unicode `��`.

### apps/api/src/modules/payment/trial.service.ts
- Lines 33–56: `TODO(LOCKDOWN) — Spec step 8 enforcement policy` — long
  TODO referencing TASK-021 (workspace middleware). The `plan_status` claim
  is already in the JWT (see identity/service.ts), but no handler reads it.
  Keep or move to a planning doc.
- Line 139: `TODO(prod):�� register as BullMQ cron (every 15 minutes).` —
  same corrupted unicode pattern.
- Line 198: same TODO pattern.

### apps/api/src/modules/payment/handlers.ts
- Lines 13: `(TODO(prod)). For now read directly from header.` — relevant
  comment but no actionable target task ref. The workspace middleware was
  the unblocker; the `plan_status` JWT claim makes the header read mostly
  redundant.
- Lines 25–58: defensive trial-stub fallback for "workspace middleware
  hasn't populated the header yet (TASK-021 still pending)" — TASK-021 is
  effectively done (JWT plan_status, env-driven CORS/throttler). Update
  comment.

### apps/api/src/modules/workspace/handlers.ts
- Lines 25–26: `Auth + workspace-membership middleware are TODO(prod):
  handlers read x-user-id header as a stand-in until S1 IDENTITY ships
  JWT guards.` — JWT is shipping via server.ts onRequest hook; the
  `x-user-id` header value is set there from a verified Bearer token.
  Update the comment so it doesn't suggest the auth is missing.

### apps/api/src/modules/notification/service.ts
- Lines 143, 151: `TODO(prod): persist preferences (workspace_user_preferences
  table)` and `upsert preferences row, validate values`. The preferences
  endpoints return constants on every call — every workspace will see the
  default and any update is silently dropped. Surface this clearly to web
  or implement.

### apps/api/src/modules/sync/handlers.ts
- Line 27: `TODO(prod): AuthGuard + workspace membership guard.` —
  `readUserId` reads from the JWT-decoded `Authorization: Bearer` header
  via `verifyAccessToken`. Header-bypass only in non-prod. Comment is
  partially stale.

### apps/api/src/modules/connector/handlers.ts
- Lines 33–36: `External dependency: AuthGuard + workspace membership
  guard from S1 identity (TASK-010..014). Currently uses header-based stubs
  read in helpers below. External dependency: 2FA guard from S1 identity
  on DELETE /accounts/:id.` — 2FA was removed; that line is permanently
  stale.
- Line 298: similar "shared AuthGuard utility from S1 identity replaces
  these header-based stubs" comment.

### apps/api/src/modules/extraction-ai/handlers.ts
- Line 31: `TODO(prod): replace header-based auth with JWT guard.` — same
  pattern.

### apps/api/src/modules/extraction-ai/ai-parse.processor.ts
- Lines 466–476: two `TODO(SCHEMA)` markers about `(account_id,
  provider_message_id)` unique index and missing `internet_message_id` /
  `has_attachments` columns. Both have been the schema reality for months;
  these are tech-debt notes that the current code lives with.

### apps/api/src/modules/sync/backfill.processor.ts
- Lines 38, 466–474: same `TODO(SCHEMA)` markers; keep as long-form notes.

### apps/api/src/server.ts
- Line 25–27: comment mentions `2fa/enroll` as one of the routes whose empty
  bodies require the addContentTypeParser hack. 2FA was removed; no
  `/2fa/enroll` endpoint exists anymore. Doc-only.
- Line 127: `console.error('[promptlab/api] fatal:', err);` — only fires
  when the Pino logger is not yet wired (bootstrap failure). Likely the one
  legitimate `console.error` you want to keep. Surfacing it for the audit
  scan: the eslint-disable is present.

### apps/api/prisma/seed.ts
- Lines 17, 74, 80: `console.warn`, `console.log`, `console.error`. This is
  a CLI seed script, not application source, so the Pino requirement
  arguably doesn't apply — but worth flagging since it was in the audit
  brief.

### apps/api/src/modules/identity/service.ts
- Lines 345, 422, 552: literal IP fallback `ip: '0.0.0.0'` for password-reset
  / email-verify rows. Acceptable as a placeholder but worth promoting to a
  named constant or removing the column dependency.

---

## Low — schema / migration concerns

### Migrations
- `apps/api/prisma/migrations/00002_audit_immutability_trigger/migration.sql`
  uses `DROP TRIGGER IF EXISTS` + `CREATE TRIGGER` (idempotent). Functions
  use `CREATE OR REPLACE FUNCTION` (idempotent). PASS.
- `apps/api/prisma/migrations/00003_tsvector_trigger/migration.sql` uses
  `DROP TRIGGER IF EXISTS` + `CREATE TRIGGER`, `CREATE INDEX IF NOT EXISTS`,
  `CREATE OR REPLACE FUNCTION`. PASS.
- `apps/api/prisma/migrations/00004_seat_count_trigger/migration.sql` uses
  `DROP TRIGGER IF EXISTS` + `CREATE TRIGGER`, `CREATE OR REPLACE FUNCTION`.
  PASS.
- All three SQL migrations are idempotent as advertised.

### Schema drift — fields with no readers/writers

These Prisma fields appear orphaned (model defined, no app-layer usage):

- `User.twoFactorEnabled` (column `two_factor_enabled`): only read inside
  `identity/service.ts:toPortUser` to populate `IdentityPort.IdentityUser`,
  but nothing in the API reacts to it (the field is purely informational).
  Same for `IdentityUser.twoFactorEnabled` in `packages/ports/src/identity.ts`.
  → Either drop the column + port field, or document why it's still
  exposed.

- `User.twoFactorSettings` relation + the entire `TwoFactorSettings` model
  (table `two_factor_settings`): no service code reads or writes the rows
  now that the 2FA stubs were removed. The migration that creates the table
  still ships, so existing DBs have an empty table.
  → Mark for deprecation. A follow-up migration can `DROP TABLE` after
  confirming no historical row needs preserving.

- `Workspace.members` (table `workspace_members`): still queried via
  `findMember` (membership check) and `addMember` (auto-signup hook). Used.
- `Workspace.invites` relation + `SeatInvite` model: NO code path reads or
  writes the table. Invites were removed. Trigger
  `00004_seat_count_trigger` still references `workspace_members` (fine)
  but the SeatInvite table is dead.
  → Plan a deprecation migration to drop the table; remove the relation
  from `Workspace`.

- `Subscription.seatCount`: written by `PaymentService.syncSeatCount`
  (which is reachable only via dead listeners — see Critical/Payment
  section) and read by `PaymentPortImpl.toSnapshot`,
  `DashboardService` (indirectly), and the checkout flow (writes
  `seatCount: input.seatCount` on Subscription creation). For the
  single-user model the value will always be 1 (default). Consider whether
  it carries useful information any more.

- `Subscription.trialExtensionUsed`: written / read by `TrialService` on
  account-connect extension. Stays alive only if the trial-extension flow
  still fires; needs verification.

- `FeatureFlag` + `FeatureFlagAssignment` models: NEVER queried. Seed file
  inserts 5 flags, no read path. The admin module was deleted.
  → Plan a deprecation migration to drop both tables (and remove the
  `FeatureFlagScope` enum). Or wire a feature-flag read API.

- `AuditEvent` model: no Prisma access in the audit module is also gone;
  nothing in `apps/api/src` reads or writes this table. The
  `00002_audit_immutability_trigger` keeps the table append-only, but the
  table itself is currently inert.
  → Either restore audit write paths (write at each port boundary) or
  deprecate the table + trigger together.

- `ProviderConsent` rows are written by `ConnectorRepository.recordConsent`
  (called from `ConnectorService.handleOAuthCallback` and `connectImap`).
  `listConsents` is never called — see High section. Writes-only is fine
  for a compliance/audit table, but no read path means we can't surface
  consent history.

### packages/events/src/index.ts (not read directly but referenced)
- `WORKSPACE_SEAT_INVITED`, `WORKSPACE_SEAT_ADDED`, `WORKSPACE_SEAT_REMOVED`,
  `WORKSPACE_RESTORED`, `ACCOUNT_REVOKED`, `ACCOUNT_DELETED`,
  `ACCOUNT_RESTORED` — no producer in the API. If the events package is
  the single source of truth, prune these.

---

## Cross-cutting notes

1. **Port symbols that no one imports.** Five module ports
   (`IDENTITY_PORT`, `NOTIFICATION_PORT`, `SYNC_PORT`, `EXTRACTION_PORT`,
   `EXPORT_PORT`) are bound via `useFactory` and listed in module exports
   but never `@Inject(...)`'d outside their own module. The other four
   (`PAYMENT_PORT`, `WORKSPACE_PORT`, `CONNECTOR_PORT`, `DATA_PORT`) are
   used. The unused five add weight (extra adapter wrappers, extra Symbol
   indirection) for no current benefit.
   → Decision: keep all ports for forward compatibility, OR drop the unused
   five. Document the chosen direction.

2. **Read header `x-user-id` shape vs Bearer JWT.** Five handler files
   define their own `readUserId(req)` with subtly different bypass rules
   (data, dashboard, extraction-ai, export use bare header reads; identity,
   sync, connector verify JWT first). Consolidate into a single
   `shared/auth.helper.ts` to avoid drift and to make the production-mode
   security invariant uniform.

3. **`console.*` in `src/`**: exactly one occurrence (`server.ts:127`),
   guarded by an eslint-disable, and gated on "Pino logger not yet wired."
   This is acceptable.

4. **Corrupted comment unicode `��`** appears in 8 files. Most likely a
   bad copy-paste from a different encoding. Pure cosmetic but worth fixing
   in a single sweep:
   - `workspace/port.ts:22`
   - `payment/payment.module.ts:25`
   - `payment/webhook.handler.ts:43, 47`
   - `payment/dunning.service.ts:19, 27`
   - `payment/trial.service.ts:139, 198`

5. **Web-search defaults.** `Data search` returns empty rows when the
   query string is empty; the UI almost certainly has a "Search" mode and
   a "List" mode and the empty-query case may simply be the UI bug. Worth
   confirming with the web-side handler call sites.

---

## Files audited

apps/api/src/app.module.ts
apps/api/src/server.ts
apps/api/src/database/database.module.ts
apps/api/src/database/prisma.service.ts
apps/api/src/shared/api-error.filter.ts
apps/api/src/shared/env.validator.ts
apps/api/src/shared/health.controller.ts
apps/api/src/shared/pino-logger.service.ts
apps/api/src/shared/request-id.ts

apps/api/src/modules/identity/identity.module.ts
apps/api/src/modules/identity/handlers.ts
apps/api/src/modules/identity/service.ts
apps/api/src/modules/identity/repository.ts
apps/api/src/modules/identity/jwt.util.ts
apps/api/src/modules/identity/argon2.util.ts
apps/api/src/modules/identity/token-hash.util.ts
apps/api/src/modules/identity/events.ts
apps/api/src/modules/identity/port.ts
apps/api/src/modules/identity/oauth.service.ts
apps/api/src/modules/identity/adapters/local.ts
apps/api/src/modules/identity/adapters/google-oauth.ts

apps/api/src/modules/notification/notification.module.ts
apps/api/src/modules/notification/handlers.ts
apps/api/src/modules/notification/service.ts
apps/api/src/modules/notification/repository.ts
apps/api/src/modules/notification/events.ts
apps/api/src/modules/notification/gateway.ts
apps/api/src/modules/notification/port.ts
apps/api/src/modules/notification/adapters/local.ts

apps/api/src/modules/workspace/workspace.module.ts
apps/api/src/modules/workspace/handlers.ts
apps/api/src/modules/workspace/service.ts
apps/api/src/modules/workspace/repository.ts
apps/api/src/modules/workspace/events.ts
apps/api/src/modules/workspace/port.ts
apps/api/src/modules/workspace/slug.util.ts
apps/api/src/modules/workspace/adapters/local.ts

apps/api/src/modules/payment/payment.module.ts
apps/api/src/modules/payment/handlers.ts
apps/api/src/modules/payment/service.ts
apps/api/src/modules/payment/trial.service.ts
apps/api/src/modules/payment/dunning.service.ts
apps/api/src/modules/payment/repository.ts
apps/api/src/modules/payment/events.ts
apps/api/src/modules/payment/port.ts
apps/api/src/modules/payment/stripe.adapter.ts
apps/api/src/modules/payment/webhook.handler.ts
apps/api/src/modules/payment/adapters/local.ts

apps/api/src/modules/connector/connector.module.ts
apps/api/src/modules/connector/handlers.ts
apps/api/src/modules/connector/service.ts
apps/api/src/modules/connector/repository.ts
apps/api/src/modules/connector/events.ts
apps/api/src/modules/connector/port.ts
apps/api/src/modules/connector/kms.adapter.ts
apps/api/src/modules/connector/adapters/local.ts
apps/api/src/modules/connector/adapters/gmail.adapter.ts
apps/api/src/modules/connector/adapters/microsoft-graph.adapter.ts
apps/api/src/modules/connector/adapters/imap.adapter.ts

apps/api/src/modules/sync/sync.module.ts
apps/api/src/modules/sync/handlers.ts
apps/api/src/modules/sync/service.ts
apps/api/src/modules/sync/repository.ts
apps/api/src/modules/sync/raw-email.repository.ts
apps/api/src/modules/sync/backfill.processor.ts
apps/api/src/modules/sync/cursor.util.ts
apps/api/src/modules/sync/attachment.uploader.ts
apps/api/src/modules/sync/events.ts
apps/api/src/modules/sync/port.ts
apps/api/src/modules/sync/adapters/local.ts

apps/api/src/modules/extraction-ai/extraction-ai.module.ts
apps/api/src/modules/extraction-ai/handlers.ts
apps/api/src/modules/extraction-ai/service.ts
apps/api/src/modules/extraction-ai/repository.ts
apps/api/src/modules/extraction-ai/ai-parse.processor.ts
apps/api/src/modules/extraction-ai/confidence.calculator.ts
apps/api/src/modules/extraction-ai/cost-cap.service.ts
apps/api/src/modules/extraction-ai/reparse.service.ts
apps/api/src/modules/extraction-ai/events.ts
apps/api/src/modules/extraction-ai/port.ts
apps/api/src/modules/extraction-ai/adapters/local.ts
apps/api/src/modules/extraction-ai/adapters/gemini.adapter.ts
apps/api/src/modules/extraction-ai/adapters/groq.adapter.ts
apps/api/src/modules/extraction-ai/adapters/types.ts
apps/api/src/modules/extraction-ai/prompts/system-prompt.ts
apps/api/src/modules/extraction-ai/prompts/user-prompt.ts

apps/api/src/modules/data/data.module.ts
apps/api/src/modules/data/handlers.ts
apps/api/src/modules/data/service.ts
apps/api/src/modules/data/repository.ts
apps/api/src/modules/data/events.ts
apps/api/src/modules/data/port.ts
apps/api/src/modules/data/status.service.ts
apps/api/src/modules/data/search.service.ts
apps/api/src/modules/data/field-edit.service.ts
apps/api/src/modules/data/side-panel.service.ts
apps/api/src/modules/data/bulk.service.ts
apps/api/src/modules/data/adapters/local.ts

apps/api/src/modules/export/export.module.ts
apps/api/src/modules/export/handlers.ts
apps/api/src/modules/export/service.ts
apps/api/src/modules/export/repository.ts
apps/api/src/modules/export/events.ts
apps/api/src/modules/export/port.ts
apps/api/src/modules/export/export.processor.ts
apps/api/src/modules/export/expiry.cron.ts
apps/api/src/modules/export/cloudinary.uploader.ts
apps/api/src/modules/export/writers/csv.writer.ts
apps/api/src/modules/export/writers/xlsx.writer.ts
apps/api/src/modules/export/writers/json.writer.ts
apps/api/src/modules/export/writers/zip.writer.ts
apps/api/src/modules/export/adapters/local.ts

apps/api/src/modules/dashboard/dashboard.module.ts
apps/api/src/modules/dashboard/dashboard.controller.ts
apps/api/src/modules/dashboard/dashboard.service.ts

packages/ports/src/index.ts
packages/ports/src/audit.ts
packages/ports/src/identity.ts
packages/ports/src/workspace.ts
packages/ports/src/notification.ts
packages/ports/src/payment.ts
packages/ports/src/connector.ts
packages/ports/src/sync.ts
packages/ports/src/extraction.ts
packages/ports/src/data.ts
packages/ports/src/export.ts

apps/api/prisma/schema.prisma
apps/api/prisma/migrations/00002_audit_immutability_trigger/migration.sql
apps/api/prisma/migrations/00003_tsvector_trigger/migration.sql
apps/api/prisma/migrations/00004_seat_count_trigger/migration.sql
