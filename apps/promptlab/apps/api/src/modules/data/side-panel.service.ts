import { Injectable, NotFoundException } from '@nestjs/common';
import type { ExtractedFields } from '@promptlab/types';
import { DataRepository } from './repository.js';
import { StatusService } from './status.service.js';

export interface SidePanelView {
  record: {
    id: string;
    workspaceId: string;
    status: string;
    fields: ExtractedFields;
    confidence: Record<string, number>;
    createdAt: Date;
    confirmedAt: Date | null;
    rejectedAt: Date | null;
  };
  sourceEmail: {
    id: string;
    subject: string | null;
    fromEmail: string;
    receivedAt: Date;
    /** body is decrypted lazily by S9 SyncPort.fetchEmailBody — stubbed */
    bodyPreview: string | null;
    attachments: Array<{ filename: string; mime: string; size: number; url: string }>;
  } | null;
  editHistory: Array<{
    fieldName: string;
    oldValue: unknown;
    newValue: unknown;
    actorUserId: string;
    editedAt: Date;
  }>;
}

/**
 * S11 DATA-SERVICE — side panel composition for the UI.
 *
 * Pulls record + edit history from S11 tables. The source email body lives
 * in S9 (raw_emails, encrypted) — fetched through SyncPort, NOT a SQL join,
 * per hybrid contract.
 */
@Injectable()
export class SidePanelService {
  constructor(
    private readonly repo: DataRepository,
    private readonly status: StatusService,
  ) {}

  async getForRecord(recordId: string): Promise<SidePanelView> {
    const record = await this.repo.findById(recordId);
    if (!record) {
      throw new NotFoundException({ code: 'RECORD_NOT_FOUND', message: 'Record not found' });
    }

    const edits = await this.repo.listFieldEdits(recordId);

    // TODO(TASK-090): inject SyncPort and call `getRawEmail(record.rawEmailId)`
    // returning decrypted preview + attachment metadata. Stubbed for now.
    const sourceEmail = null;

    return {
      record: {
        id: record.id,
        workspaceId: record.workspaceId,
        status: this.status.fromPrisma(record.status),
        fields: record.fields as unknown as ExtractedFields,
        confidence: record.confidence as unknown as Record<string, number>,
        createdAt: record.createdAt,
        confirmedAt: record.confirmedAt,
        rejectedAt: record.rejectedAt,
      },
      sourceEmail,
      editHistory: edits.map((e) => ({
        fieldName: e.fieldName,
        oldValue: e.oldValue,
        newValue: e.newValue,
        actorUserId: e.actorUserId,
        editedAt: e.editedAt,
      })),
    };
  }
}
