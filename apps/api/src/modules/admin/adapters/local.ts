import { Injectable } from '@nestjs/common';
import { AdminService } from '../service.js';
import { BillingOpsService } from '../billing-ops.service.js';
import { ConnectorHealthService } from '../connector-health.service.js';

/**
 * S13 ADMIN-SERVICE — local in-process facade.
 *
 * Admin has no cross-module port today (it is itself a consumer-only
 * service: identity, workspace, payment, audit are the ports it
 * depends on, not provides). This adapter exists for symmetry with
 * other modules and to give compose-root a single binding when this
 * module is later extracted to its own deployable.
 *
 * If a future module needs to call admin operations programmatically
 * (e.g. an automated abuse-response bot), promote this surface into
 * `packages/ports/admin.ts`.
 */
@Injectable()
export class LocalAdminAdapter {
  constructor(
    public readonly admin: AdminService,
    public readonly billingOps: BillingOpsService,
    public readonly connectorHealth: ConnectorHealthService,
  ) {}
}

export const ADMIN_PORT = Symbol.for('AdminPort');
