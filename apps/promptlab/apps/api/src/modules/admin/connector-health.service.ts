import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConnectorPort } from '@promptlab/ports/connector.js';
import type { SyncPort } from '@promptlab/ports/sync.js';
import type { ConnectorProvider, AccountStatus } from '@promptlab/types';
import { PrismaService } from '../../database/prisma.service.js';
import { CONNECTOR_PORT } from '../connector/adapters/local.js';
import { SYNC_PORT } from '../sync/adapters/local.js';

export interface ConnectorHealthSnapshot {
  provider: ConnectorProvider;
  accountsTotal: number;
  accountsByStatus: Record<AccountStatus, number>;
  syncs24h: {
    completed: number;
    failed: number;
    successRate: number;
    errorRate: number;
  };
  lastFailureAt: Date | null;
}

/**
 * S13 ADMIN — connector + sync health aggregator.
 *
 * Per worker spec, surfaces per-provider success/error rates derived from
 * SyncJob rows over the last 24h. Cross-module reads go through
 * ConnectorPort + SyncPort references (kept for future extraction), but
 * the aggregate join lives here against Prisma directly because there is
 * no port surface for cross-account aggregates (and a dedicated read
 * model would be premature).
 *
 * SECURITY: reveals only counts + provider names. No raw email content
 * or extracted_records.fields are read here.
 */
@Injectable()
export class ConnectorHealthService {
  private readonly logger = new Logger(ConnectorHealthService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(CONNECTOR_PORT) private readonly _connector: ConnectorPort,
    @Inject(SYNC_PORT) private readonly _sync: SyncPort,
  ) {
    // Ports kept for explicit lineage when this module is split out
    // (ConnectorPort will be the source of truth at that point). Today
    // we read from Prisma directly for aggregates.
    void this._connector;
    void this._sync;
  }

  async getHealth(opts: { windowHours?: number } = {}): Promise<{
    generatedAt: string;
    windowHours: number;
    snapshots: ReadonlyArray<ConnectorHealthSnapshot>;
  }> {
    const windowHours = Math.min(Math.max(opts.windowHours ?? 24, 1), 168);
    const windowStart = new Date(Date.now() - windowHours * 60 * 60 * 1000);
    const providers: ConnectorProvider[] = ['gmail', 'microsoft365', 'imap'];

    const snapshots = await Promise.all(
      providers.map((provider) => this.snapshotFor(provider, windowStart)),
    );

    return {
      generatedAt: new Date().toISOString(),
      windowHours,
      snapshots,
    };
  }

  private async snapshotFor(
    provider: ConnectorProvider,
    windowStart: Date,
  ): Promise<ConnectorHealthSnapshot> {
    // Account-status breakdown.
    const byStatus = await this.prisma.emailAccount.groupBy({
      by: ['status'],
      where: { provider },
      _count: { _all: true },
    });
    const accountsByStatus = makeStatusMap(byStatus);
    const accountsTotal = Object.values(accountsByStatus).reduce((a, b) => a + b, 0);

    // Sync job stats in window. Filter on the account.provider via join.
    const accountRows = await this.prisma.emailAccount.findMany({
      where: { provider },
      select: { id: true },
    });
    type AccountIdRow = { id: string };
    const accountIds = accountRows.map((a: AccountIdRow) => a.id);

    if (accountIds.length === 0) {
      return {
        provider,
        accountsTotal,
        accountsByStatus,
        syncs24h: { completed: 0, failed: 0, successRate: 0, errorRate: 0 },
        lastFailureAt: null,
      };
    }

    const jobsAggregate = await this.prisma.syncJob.groupBy({
      by: ['status'],
      where: {
        accountId: { in: accountIds },
        startedAt: { gte: windowStart },
      },
      _count: { _all: true },
    });
    let completed = 0;
    let failed = 0;
    for (const row of jobsAggregate) {
      if (row.status === 'completed') completed = row._count._all;
      if (row.status === 'failed') failed = row._count._all;
    }
    const totalTerminal = completed + failed;
    const successRate = totalTerminal === 0 ? 0 : completed / totalTerminal;
    const errorRate = totalTerminal === 0 ? 0 : failed / totalTerminal;

    const lastFailure = await this.prisma.syncJob.findFirst({
      where: { accountId: { in: accountIds }, status: 'failed' },
      orderBy: { startedAt: 'desc' },
      select: { startedAt: true },
    });

    return {
      provider,
      accountsTotal,
      accountsByStatus,
      syncs24h: {
        completed,
        failed,
        successRate: round4(successRate),
        errorRate: round4(errorRate),
      },
      lastFailureAt: lastFailure?.startedAt ?? null,
    };
  }
}

function makeStatusMap(
  rows: ReadonlyArray<{ status: AccountStatus; _count: { _all: number } }>,
): Record<AccountStatus, number> {
  const base: Record<AccountStatus, number> = {
    connecting: 0,
    active: 0,
    paused: 0,
    error: 0,
    revoked: 0,
    deleted: 0,
  };
  for (const r of rows) {
    base[r.status] = r._count._all;
  }
  return base;
}

function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}
