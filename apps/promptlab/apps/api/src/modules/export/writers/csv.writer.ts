import { Injectable } from '@nestjs/common';
import { Readable } from 'node:stream';
import type { ExtractedRecordRef } from '@promptlab/ports/data.js';

/**
 * S12 EXPORT-SERVICE — streaming CSV writer.
 *
 * Worker spec §4 hard contract: the 14 columns are CANONICAL. We emit the
 * header verbatim so downstream tooling (Excel, Sheets, Power Query) can
 * key on column position.
 *
 * Streaming: yields rows one-at-a-time so we never load the whole result
 * set into memory. The upstream `DataPort.streamForExport` is also keyset-
 * paginated, so memory is O(batch_size) ≈ 500 rows.
 *
 * RFC 4180 quoting: any field containing `,`, `"`, `\n`, or `\r` is
 * wrapped in `"` with inner `"` doubled.
 */
@Injectable()
export class CsvWriter {
  /** Worker spec §4 canonical column order. */
  static readonly HEADERS = [
    'Status',
    'Date received',
    'Supplier',
    'Product/SKU',
    'Quantity',
    'Unit price',
    'Total',
    'Currency',
    'Delivery type',
    'Lead time',
    'Payment terms',
    'Payment method',
    'Attachments',
    'Confidence score',
  ] as const;

  /**
   * Returns a Readable stream emitting CSV text chunks. The caller pipes
   * this into a multipart upload to Cloudinary.
   */
  stream(source: AsyncIterable<ExtractedRecordRef>): Readable {
    const headers = CsvWriter.HEADERS;
    async function* generate(): AsyncGenerator<string> {
      yield headers.join(',') + '\n';
      for await (const r of source) {
        const f = r.fields;
        const overall = Math.min(...Object.values(r.confidence ?? { _: 0 }));
        const cols = [
          r.status,
          f.date_received,
          f.supplier,
          f.product_or_sku,
          numOrEmpty(f.quantity),
          numOrEmpty(f.unit_price),
          numOrEmpty(f.total),
          f.currency ?? '',
          f.delivery_type ?? '',
          f.lead_time ?? '',
          f.payment_terms ?? '',
          f.payment_method ?? '',
          (f.attachments ?? []).map((a) => a.filename).join('; '),
          overall.toFixed(2),
        ];
        yield cols.map(escapeCsv).join(',') + '\n';
      }
    }
    return Readable.from(generate());
  }
}

function numOrEmpty(n: number | null | undefined): string {
  return n == null ? '' : String(n);
}

function escapeCsv(value: unknown): string {
  if (value == null) return '';
  const s = typeof value === 'string' ? value : String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}
