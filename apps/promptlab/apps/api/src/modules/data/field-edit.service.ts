import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { ExtractedFields } from '@promptlab/types';
import { DataRepository } from './repository.js';

const EDITABLE_FIELDS: Array<keyof ExtractedFields> = [
  'supplier',
  'product_or_sku',
  'quantity',
  'unit_price',
  'total',
  'currency',
  'delivery_type',
  'lead_time',
  'payment_terms',
  'payment_method',
];

export interface FieldEditInput {
  recordId: string;
  actorUserId: string;
  patch: Partial<Record<keyof ExtractedFields, unknown>>;
}

/**
 * S11 DATA-SERVICE — inline field edits.
 *
 * Every patched field writes ONE `record_field_edits` row (per-row audit
 * trail per worker spec §4 — never a single batch row).
 *
 * Reviewer + Admin + Owner can edit; Member cannot. Role check is enforced
 * in `handlers.ts` via guard. This service trusts its caller.
 */
@Injectable()
export class FieldEditService {
  constructor(private readonly repo: DataRepository) {}

  async edit(input: FieldEditInput): Promise<ExtractedFields> {
    const record = await this.repo.findById(input.recordId);
    if (!record) {
      throw new NotFoundException({ code: 'RECORD_NOT_FOUND', message: 'Record not found' });
    }

    const currentFields = record.fields as unknown as ExtractedFields;
    const next: ExtractedFields = { ...currentFields };

    for (const [key, newValue] of Object.entries(input.patch)) {
      if (!EDITABLE_FIELDS.includes(key as keyof ExtractedFields)) {
        throw new BadRequestException({
          code: 'FIELD_NOT_EDITABLE',
          message: `Field '${key}' cannot be edited via inline patch`,
        });
      }
      const oldValue = (currentFields as unknown as Record<string, unknown>)[key];
      if (oldValue === newValue) continue; // skip no-op writes

      // Per-field audit row — never batched per worker §4
      await this.repo.createFieldEdit({
        recordId: input.recordId,
        fieldName: key,
        oldValue: oldValue as never,
        newValue: newValue as never,
        actorUserId: input.actorUserId,
      });
      (next as unknown as Record<string, unknown>)[key] = newValue;
    }

    await this.repo.update(input.recordId, { fields: next as never });
    return next;
  }
}
