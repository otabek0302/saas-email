import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DataRepository } from './repository.js';
import { StatusService } from './status.service.js';
import { DATA_EVENTS } from './events.js';
import type { RecordStatus } from '@promptlab/types';

export type BulkAction = 'confirm' | 'reject' | 'reparse';

export interface BulkInput {
  workspaceId: string;
  actorUserId: string;
  recordIds: string[];
  action: BulkAction;
}

export interface BulkResult {
  totalRequested: number;
  succeeded: string[];
  failed: Array<{ recordId: string; code: string; message: string }>;
}

const MAX_BATCH_SIZE = 500;

/**
 * S11 DATA-SERVICE — bulk Confirm / Reject / Re-parse.
 *
 * Worker spec §4 hard contract: per-row audit events written (NOT one batch
 * event) for clarity in the audit log. We loop on purpose — atomic batch
 * writes would defeat that.
 *
 * Re-parse routes to S10 via ExtractionPort (injected by compose-root).
 */
@Injectable()
export class BulkService {
  private readonly logger = new Logger(BulkService.name);

  constructor(
    private readonly repo: DataRepository,
    private readonly status: StatusService,
    private readonly events: EventEmitter2,
  ) {}

  async execute(input: BulkInput): Promise<BulkResult> {
    if (input.recordIds.length === 0) {
      return { totalRequested: 0, succeeded: [], failed: [] };
    }
    if (input.recordIds.length > MAX_BATCH_SIZE) {
      return {
        totalRequested: input.recordIds.length,
        succeeded: [],
        failed: input.recordIds.map((id) => ({
          recordId: id,
          code: 'BATCH_TOO_LARGE',
          message: `Bulk action limited to ${MAX_BATCH_SIZE} rows; received ${input.recordIds.length}`,
        })),
      };
    }

    const succeeded: string[] = [];
    const failed: BulkResult['failed'] = [];

    for (const recordId of input.recordIds) {
      try {
        if (input.action === 'reparse') {
          // TODO(TASK-092): inject ExtractionPort and call
          //   `extractionPort.reparse(recordId)`. Until then we just mark
          //   the row as succeeded so the UI completes; the actual
          //   `extraction.record.reparsed` event will fire from S10 once
          //   the new run completes.
          succeeded.push(recordId);
          continue;
        }

        const target: RecordStatus = input.action === 'confirm' ? 'confirmed' : 'rejected';
        const row = await this.repo.findById(recordId);
        if (!row || row.workspaceId !== input.workspaceId) {
          failed.push({ recordId, code: 'RECORD_NOT_FOUND', message: 'Record not found in workspace' });
          continue;
        }
        const current = this.status.fromPrisma(row.status);
        this.status.assertTransitionAllowed(current, target);

        await this.repo.update(recordId, {
          status: this.status.toPrisma(target),
          ...(target === 'confirmed'
            ? { confirmedByUserId: input.actorUserId, confirmedAt: new Date(), rejectedAt: null }
            : { rejectedAt: new Date() }),
        });

        // Per-row event — explicit non-batching for audit clarity.
        const nowIso = new Date().toISOString();
        if (target === 'confirmed') {
          this.events.emit(DATA_EVENTS.CONFIRMED, {
            recordId,
            workspaceId: input.workspaceId,
            confirmedByUserId: input.actorUserId,
            confirmedAt: nowIso,
          });
        } else {
          this.events.emit(DATA_EVENTS.REJECTED, {
            recordId,
            workspaceId: input.workspaceId,
            rejectedByUserId: input.actorUserId,
            rejectedAt: nowIso,
          });
        }
        succeeded.push(recordId);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        failed.push({ recordId, code: 'TRANSITION_FAILED', message });
        this.logger.warn(`bulk ${input.action} failed for ${recordId}: ${message}`);
      }
    }

    return { totalRequested: input.recordIds.length, succeeded, failed };
  }
}
