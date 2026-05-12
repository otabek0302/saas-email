import { CsvWriter } from './writers/csv.writer.js';
import type { ExtractedRecordRef } from '@promptlab/ports/data.js';

/**
 * S12 EXPORT-SERVICE — CSV writer worker-spec §4 column contract.
 *
 * Wider Cloudinary + queue integration coverage lands in TASK-100.
 */
async function collect(stream: NodeJS.ReadableStream): Promise<string> {
  let out = '';
  for await (const chunk of stream as AsyncIterable<Buffer | string>) {
    out += typeof chunk === 'string' ? chunk : chunk.toString('utf8');
  }
  return out;
}

async function* source(rows: ExtractedRecordRef[]): AsyncIterable<ExtractedRecordRef> {
  for (const r of rows) yield r;
}

describe('CsvWriter (worker-spec §4 column contract)', () => {
  const writer = new CsvWriter();

  const record: ExtractedRecordRef = {
    id: 'rec-1',
    workspaceId: 'ws-1',
    rawEmailId: 'email-1',
    extractionRunId: 'run-1',
    status: 'confirmed',
    fields: {
      status: 'confirmed',
      date_received: '2026-01-01T00:00:00Z',
      supplier: 'Acme, Inc.',
      product_or_sku: 'SKU-1\nSKU-2',
      quantity: 100,
      unit_price: 12.5,
      total: 1250,
      currency: 'USD',
      delivery_type: 'FOB',
      lead_time: '14 days',
      payment_terms: '30% advance, 70% on BL',
      payment_method: 'T/T',
      attachments: [
        { filename: 'po.pdf', mime: 'application/pdf', size: 1, url: 'x' },
      ],
      confidence: {
        supplier: 0.95, product_or_sku: 0.9, quantity: 0.95, unit_price: 0.95,
        total: 0.95, currency: 0.99, delivery_type: 0.92, lead_time: 0.91,
        payment_terms: 0.93, payment_method: 0.94,
      },
    },
    confidence: {
      supplier: 0.95, product_or_sku: 0.9, quantity: 0.95, unit_price: 0.95,
      total: 0.95, currency: 0.99, delivery_type: 0.92, lead_time: 0.91,
      payment_terms: 0.93, payment_method: 0.94,
    },
    createdAt: new Date('2026-01-01T00:00:00Z'),
  };

  it('emits the 14 canonical headers in order', async () => {
    const out = await collect(writer.stream(source([record])));
    const headerLine = out.split('\n')[0];
    expect(headerLine).toBe(
      'Status,Date received,Supplier,Product/SKU,Quantity,Unit price,Total,Currency,Delivery type,Lead time,Payment terms,Payment method,Attachments,Confidence score',
    );
  });

  it('quotes fields containing commas, newlines, or quotes (RFC 4180)', async () => {
    const out = await collect(writer.stream(source([record])));
    expect(out).toContain('"Acme, Inc."'); // comma → wrapped
    expect(out).toContain('"SKU-1\nSKU-2"'); // newline → wrapped
    expect(out).toContain('"30% advance, 70% on BL"');
  });

  it('emits min(confidence) as the confidence score column', async () => {
    const out = await collect(writer.stream(source([record])));
    expect(out.trim().split('\n')[1]!.split(',').pop()).toBe('0.90');
  });

  it('handles null numeric fields as empty cells', async () => {
    const nullRecord: ExtractedRecordRef = {
      ...record,
      fields: {
        ...record.fields,
        quantity: null,
        unit_price: null,
        total: null,
        currency: null,
        delivery_type: null,
        lead_time: null,
        payment_terms: null,
        payment_method: null,
      },
    };
    const out = await collect(writer.stream(source([nullRecord])));
    const dataLine = out.split('\n')[1]!;
    // confirmed, date, supplier, sku, [4 empties], [4 more empties], attachments, score
    expect(dataLine.split(',').slice(4, 8).every((c) => c === '')).toBe(true);
  });
});
