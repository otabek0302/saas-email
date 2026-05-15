/**
 * @promptlab/ports — cross-module port interfaces.
 *
 * Modules in apps/api/src/modules/<svc>/ import ONLY from here for
 * cross-module access. Never import another module's service.ts /
 * repository.ts / internals — that breaks the hybrid architecture
 * contract.
 *
 * Each service exports exactly one port interface. Concrete
 * implementations are wired via DI providers in each module's
 * *.module.ts file.
 */

export type { IdentityPort } from './identity.js';
export type { NotificationPort } from './notification.js';
export type { AuditPort } from './audit.js';
export type { PaymentPort, SubscriptionSnapshot } from './payment.js';
export type { WorkspacePort, WorkspaceSummary, MembershipCheck } from './workspace.js';
export type { ConnectorPort } from './connector.js';
export type { SyncPort } from './sync.js';
export type { ExtractionPort } from './extraction.js';
export type { DataPort } from './data.js';
export type { ExportPort } from './export.js';
