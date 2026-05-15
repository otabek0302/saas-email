import { Injectable } from '@nestjs/common';
import { Readable } from 'node:stream';
import type { ExtractedRecordRef } from '@promptlab/ports/data.js';

/**
 * S12 EXPORT-SERVICE — streaming JSON writer.
 *
 * Worker spec §4 (extended): machine-readable export for downstream
 * pipelines (ERP/MES ingest, BI tools). Emits a pretty-printed JSON
 * array. Streamed so we never materialize the whole result set in memory:
 *
 *   [
 *     {"id":"rec-1", ...},
 *     {"id":"rec-2", ...}
 *   ]
 *
 * Each record is serialized with 2-space indent and emitted one-at-a-time.
 * Commas + newlines are inserted between records so the final document is
 * a valid JSON array. The upstream `DataPort.streamForExport` is keyset-
 * paginated, so memory stays O(batch_size) ≈ 500 rows.
 *
 * Schema: we emit the public-facing record shape — id + workspaceId +
 * status + fields + confidence + createdAt. Internal cursors are not
 * leaked.
 */
@Injectable()
export class JsonWriter {
  /**
   * Returns a Readable stream emitting JSON text chunks. The caller pipes
   * this into a multipart upload to Cloudinary.
   */
  stream(source: AsyncIterable<ExtractedRecordRef>): Readable {
    async function* generate(): AsyncGenerator<string> {
      yield '[\n';
      let first = true;
      for await (const r of source) {
        const view = toPublicView(r);
        const json = JSON.stringify(view, null, 2)
          .split('\n')
          .map((line) => '  ' + line)
          .join('\n');
        if (first) {
          yield json;
          first = false;
        } else {
          yield ',\n' + json;
        }
      }
      yield '\n]\n';
    }
    return Readable.from(generate());
  }
}

interface PublicRecordView {
  id: string;
  workspaceId: string;
  rawEmailId: string;
  extractionRunId: string;
  status: ExtractedRecordRef['status'];
  fields: ExtractedRecordRef['fields'];
  confidence: Record<string, number>;
  confidenceScore: number;
  createdAt: string;
}

function toPublicView(r: ExtractedRecordRef): PublicRecordView {
  const confidenceValues = Object.values(r.confidence ?? {});
  const score =
    confidenceValues.length > 0 ? Math.min(...confidenceValues) : 0;
  return {
    id: r.id,
    workspaceId: r.workspaceId,
    rawEmailId: r.rawEmailId,
    extractionRunId: r.extractionRunId,
    status: r.status,
    fields: r.fields,
    confidence: r.confidence,
    confidenceScore: Number(score.toFixed(2)),
    createdAt: r.createdAt.toISOString(),
  };
}
