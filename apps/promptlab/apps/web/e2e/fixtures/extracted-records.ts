/**
 * Sample extracted-record fixtures.
 *
 * Each record covers all 14 worker-spec columns from SoW §S10 in the order
 * the data table renders them:
 *   1. Status
 *   2. Date received
 *   3. Supplier
 *   4. Product / SKU
 *   5. Quantity
 *   6. Unit price
 *   7. Total
 *   8. Currency
 *   9. Delivery type (Incoterm)
 *  10. Lead time
 *  11. Payment terms
 *  12. Payment method
 *  13. Attachments
 *  14. Confidence
 *
 * Confidence scores intentionally span needs-review (<0.90) and auto-confirm
 * (≥0.90) buckets so the same dataset exercises both F2 phases.
 */

export const EXTRACTED_RECORD_COLUMNS = [
  'status',
  'date_received',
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
  'attachments',
  'confidence',
] as const;

export type ExtractedRecordColumn = (typeof EXTRACTED_RECORD_COLUMNS)[number];

export const COLUMN_LABELS: Readonly<Record<ExtractedRecordColumn, string>> = {
  status: 'Status',
  date_received: 'Date received',
  supplier: 'Supplier',
  product_or_sku: 'Product / SKU',
  quantity: 'Quantity',
  unit_price: 'Unit price',
  total: 'Total',
  currency: 'Currency',
  delivery_type: 'Delivery type',
  lead_time: 'Lead time',
  payment_terms: 'Payment terms',
  payment_method: 'Payment method',
  attachments: 'Attachments',
  confidence: 'Confidence score',
};

export const INCOTERMS = ['FOB', 'CIF', 'EXW', 'DDP', 'DAP', 'FCA'] as const;
export const PAYMENT_METHODS = [
  'T/T',
  'SWIFT',
  'LC',
  'ACH',
  'PayPal',
  'other',
] as const;
export const CURRENCIES = ['USD', 'EUR', 'GBP', 'CNY', 'JPY'] as const;

export interface RecordFixture {
  readonly status: 'needs-review' | 'confirmed' | 'rejected';
  readonly fields: Record<ExtractedRecordColumn, unknown>;
  readonly confidence: Record<string, number>;
}

interface BuildOptions {
  readonly index: number;
  readonly status?: 'needs-review' | 'confirmed' | 'rejected';
  readonly overrides?: Partial<Record<ExtractedRecordColumn, unknown>>;
}

export function buildExtractedRecord(opts: BuildOptions): RecordFixture {
  const i = opts.index;
  const status = opts.status ?? (i % 3 === 0 ? 'confirmed' : 'needs-review');
  const qty = 100 + i * 25;
  const unitPrice = 12.5 + i * 1.75;
  const total = +(qty * unitPrice).toFixed(2);
  const baseDate = new Date('2026-04-01T09:30:00Z');
  baseDate.setUTCDate(baseDate.getUTCDate() + i);

  const baseConfidence = status === 'confirmed' ? 0.94 : 0.74;

  return {
    status,
    fields: {
      status,
      date_received: baseDate.toISOString(),
      supplier: `Acme Supplies Co. #${i + 1}`,
      product_or_sku: `SKU-${1000 + i}`,
      quantity: qty,
      unit_price: unitPrice,
      total,
      currency: CURRENCIES[i % CURRENCIES.length],
      delivery_type: INCOTERMS[i % INCOTERMS.length],
      lead_time: `${2 + (i % 6)} weeks`,
      payment_terms:
        i % 2 === 0 ? '30% advance, 70% on BL' : 'Net 30 days from invoice',
      payment_method: PAYMENT_METHODS[i % PAYMENT_METHODS.length],
      attachments:
        i % 4 === 0
          ? [{ filename: `quote-${i}.pdf`, sizeBytes: 28_193 }]
          : [],
      confidence: { overall: baseConfidence },
      ...opts.overrides,
    },
    confidence: {
      supplier: baseConfidence,
      product_or_sku: baseConfidence - 0.05,
      quantity: baseConfidence + 0.02,
      unit_price: baseConfidence,
      total: baseConfidence,
      currency: 0.99,
      delivery_type: baseConfidence - 0.1,
      lead_time: baseConfidence - 0.08,
      payment_terms: baseConfidence - 0.12,
      payment_method: baseConfidence - 0.03,
      overall: baseConfidence,
    },
  };
}

export function buildExtractedRecordBatch(count: number): RecordFixture[] {
  return Array.from({ length: count }, (_, i) =>
    buildExtractedRecord({ index: i }),
  );
}
