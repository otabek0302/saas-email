/**
 * Mock data for the extracted-records inbox.
 *
 * Used until the API agent ships /v1/extracted endpoints. Deterministic
 * (seeded by index) so the UI is testable and demo-friendly.
 */
import type {
  ExtractedFilters,
  ExtractedRecord,
  PaginatedExtracted,
} from '../types';
import type { Incoterm, PaymentMethod, RecordStatus } from '@promptlab/types';

const SUPPLIERS = [
  'Shenzhen Optics Co., Ltd.',
  'Acme Industrial Supply',
  'Global Components LLC',
  'Pacific Trading Group',
  'Eastern Manufacturing',
  'NorthBay Logistics',
  'BlueStone Materials',
  'SilverChip Electronics',
] as const;

const SKUS = [
  'OPT-LENS-50MM',
  'BOLT-M8-100PK',
  'CHIP-STM32-F4',
  'CASE-ALU-200X150',
  'CABLE-USB-C-2M',
  'SENSOR-IMU-9DOF',
  'PCB-4LAYER-100MM',
  'BATT-LIPO-3000MAH',
] as const;

const CURRENCIES = ['USD', 'EUR', 'CNY', 'GBP'] as const;
const INCOTERMS_LIST: Incoterm[] = ['FOB', 'CIF', 'EXW', 'DDP', 'DAP'];
const PAYMENT_METHODS_LIST: PaymentMethod[] = [
  'T/T',
  'SWIFT',
  'LC',
  'ACH',
  'PayPal',
];
const PAYMENT_TERMS = [
  '30% advance, 70% on BL',
  'Net 30',
  '50/50',
  '100% upfront',
  'Net 60',
  '20% deposit, balance on shipment',
] as const;
const STATUSES: RecordStatus[] = ['needs-review', 'confirmed', 'rejected'];

function seededFloat(seed: number): number {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

function pick<T>(arr: readonly T[], seed: number): T {
  return arr[Math.floor(seededFloat(seed) * arr.length) % arr.length]!;
}

function buildRecord(i: number): ExtractedRecord {
  const supplier = pick(SUPPLIERS, i);
  const sku = pick(SKUS, i + 7);
  const status = pick(STATUSES, i + 3);
  const qty = Math.floor(seededFloat(i + 11) * 1000) + 10;
  const unit = Number((seededFloat(i + 17) * 250 + 1.5).toFixed(2));
  const total = Number((qty * unit).toFixed(2));
  const currency = pick(CURRENCIES, i + 19);
  const incoterm = pick(INCOTERMS_LIST, i + 23);
  const paymentMethod = pick(PAYMENT_METHODS_LIST, i + 29);
  const paymentTerms = pick(PAYMENT_TERMS, i + 31);
  const leadDays = Math.floor(seededFloat(i + 37) * 90) + 5;
  const dateReceived = new Date(Date.now() - i * 1000 * 60 * 60 * 6);
  const baseConfidence = 0.55 + seededFloat(i + 41) * 0.4;

  return {
    id: `rec_${String(i).padStart(6, '0')}`,
    account_id: `acct_${(i % 3) + 1}`,
    account_label: ['ops@acme.com (Gmail)', 'sales@acme.com (M365)', 'procurement@acme.com (IMAP)'][
      i % 3
    ]!,
    status,
    date_received: dateReceived.toISOString(),
    supplier,
    product_or_sku: sku,
    quantity: qty,
    unit_price: unit,
    total,
    currency,
    delivery_type: incoterm,
    lead_time: `${leadDays} days`,
    payment_terms: paymentTerms,
    payment_method: paymentMethod,
    attachments:
      i % 4 === 0
        ? []
        : [
            {
              filename: `quote-${i}.pdf`,
              mime: 'application/pdf',
              size: 184_512 + i * 1024,
              url: `/mock/attachments/quote-${i}.pdf`,
            },
            ...(i % 5 === 0
              ? [
                  {
                    filename: `specs-${i}.xlsx`,
                    mime:
                      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                    size: 92_408,
                    url: `/mock/attachments/specs-${i}.xlsx`,
                  },
                ]
              : []),
          ],
    confidence: {
      supplier: clamp(baseConfidence + 0.1),
      product_or_sku: clamp(baseConfidence + 0.05),
      quantity: clamp(baseConfidence + 0.15),
      unit_price: clamp(baseConfidence),
      total: clamp(baseConfidence + 0.05),
      currency: clamp(baseConfidence + 0.2),
      delivery_type: clamp(baseConfidence - 0.1),
      lead_time: clamp(baseConfidence - 0.05),
      payment_terms: clamp(baseConfidence - 0.15),
      payment_method: clamp(baseConfidence - 0.1),
    },
    source_email: {
      message_id: `<msg-${i}@mail.example.com>`,
      subject: `RE: ${sku} — quote for ${qty} units`,
      from: `${supplier.toLowerCase().split(' ')[0]}@supplier.example.com`,
      to: ['procurement@acme.com'],
      received_at: dateReceived.toISOString(),
      body_html: `<p>Dear team,</p><p>Please find attached our quote for <strong>${qty}× ${sku}</strong> at ${currency} ${unit.toFixed(2)}/unit.</p><p>Total: <strong>${currency} ${total.toFixed(2)}</strong>. Incoterm: ${incoterm}. Lead time: ${leadDays} days. Payment: ${paymentTerms} via ${paymentMethod}.</p><p>Best regards,<br/>${supplier}</p>`,
      body_text: `Quote for ${qty}× ${sku} at ${currency} ${unit.toFixed(2)}/unit. Total ${currency} ${total.toFixed(2)}.`,
    },
    created_at: dateReceived.toISOString(),
    updated_at: dateReceived.toISOString(),
    llm_provider: 'gemini-flash',
  };
}

function clamp(n: number): number {
  return Math.max(0, Math.min(1, Number(n.toFixed(2))));
}

// Inbox starts EMPTY for new accounts. The previous 87-record fixture
// looked like real data leaking into every brand-new workspace. The mock
// pool stays available as a function for E2E suites that explicitly want
// fixtures (call `buildSampleRecords(n)`), but normal app traffic gets
// an empty list until a real mailbox is connected and sync produces rows.
const ALL_RECORDS: ExtractedRecord[] = [];

/** Build a fresh batch of N fixture records — only used by E2E + storybooks. */
export function buildSampleRecords(n: number): ExtractedRecord[] {
  return Array.from({ length: n }, (_, i) => buildRecord(i));
}

export async function buildMockRecords(
  filters: ExtractedFilters,
): Promise<PaginatedExtracted> {
  let records = [...ALL_RECORDS];

  if (filters.supplier) {
    const needle = filters.supplier.toLowerCase();
    records = records.filter((r) => r.supplier.toLowerCase().includes(needle));
  }
  if (filters.status?.length) {
    const allowed = new Set(filters.status);
    records = records.filter((r) => allowed.has(r.status));
  }
  if (filters.date_from) {
    const from = Date.parse(filters.date_from);
    records = records.filter((r) => Date.parse(r.date_received) >= from);
  }
  if (filters.date_to) {
    const to = Date.parse(filters.date_to);
    records = records.filter((r) => Date.parse(r.date_received) <= to);
  }
  if (filters.confidence_min != null) {
    records = records.filter(
      (r) => averageConfidence(r.confidence) >= filters.confidence_min!,
    );
  }
  if (filters.confidence_max != null) {
    records = records.filter(
      (r) => averageConfidence(r.confidence) <= filters.confidence_max!,
    );
  }

  const sort = filters.sort ?? 'newest';
  records = records.sort((a, b) => {
    if (sort === 'newest')
      return Date.parse(b.date_received) - Date.parse(a.date_received);
    if (sort === 'oldest')
      return Date.parse(a.date_received) - Date.parse(b.date_received);
    if (sort === 'confidence-asc')
      return averageConfidence(a.confidence) - averageConfidence(b.confidence);
    return averageConfidence(b.confidence) - averageConfidence(a.confidence);
  });

  const page = filters.page ?? 1;
  const limit = filters.limit ?? 50;
  const start = (page - 1) * limit;
  return {
    records: records.slice(start, start + limit),
    total: records.length,
    page,
    limit,
  };
}

export function averageConfidence(confidence: Record<string, number>): number {
  const values = Object.values(confidence);
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}
