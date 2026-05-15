/**
 * Mock store for the generic /data view.
 *
 * Schema gap: backend has no generic `email_entities` table yet
 * (`extracted_records` is procurement-only). Until then, this store keeps
 * a sessionStorage-persisted record list so user-driven edits (tags,
 * notes) survive a page refresh during a demo. Starts empty — matches the
 * inbox "no mailbox connected" empty state.
 */
import type {
  DataFacets,
  DataFilters,
  DataPatch,
  DataRecord,
  DataRecordType,
  PaginatedData,
} from '../types';

const STORAGE_KEY = 'promptlab_mock_data_records';

function read(): DataRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as DataRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function write(records: DataRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    // sessionStorage may be unavailable (private mode); silently no-op
  }
}

function passesFilters(r: DataRecord, f: DataFilters): boolean {
  if (f.q) {
    const needle = f.q.toLowerCase();
    const hay = `${r.subject} ${r.body_preview}`.toLowerCase();
    if (!hay.includes(needle)) return false;
  }
  if (f.sender) {
    if (!r.from_address.toLowerCase().includes(f.sender.toLowerCase())) {
      return false;
    }
  }
  if (f.type?.length) {
    if (!f.type.includes(r.type)) return false;
  }
  if (f.date_from) {
    if (Date.parse(r.date_received) < Date.parse(f.date_from)) return false;
  }
  if (f.date_to) {
    if (Date.parse(r.date_received) > Date.parse(f.date_to)) return false;
  }
  if (f.amount_min != null || f.amount_max != null) {
    const amt = typeof r.fields.amount === 'number' ? r.fields.amount : null;
    if (amt == null) return false;
    if (f.amount_min != null && amt < f.amount_min) return false;
    if (f.amount_max != null && amt > f.amount_max) return false;
  }
  if (f.tags?.length) {
    const tagSet = new Set(r.tags);
    if (!f.tags.every((t) => tagSet.has(t))) return false;
  }
  return true;
}

function buildFacets(records: DataRecord[]): DataFacets {
  const senders = new Map<string, number>();
  const tags = new Map<string, number>();
  const types = new Map<DataRecordType, number>();
  for (const r of records) {
    senders.set(r.from_address, (senders.get(r.from_address) ?? 0) + 1);
    types.set(r.type, (types.get(r.type) ?? 0) + 1);
    for (const t of r.tags) {
      tags.set(t, (tags.get(t) ?? 0) + 1);
    }
  }
  const toSorted = <K>(m: Map<K, number>) =>
    Array.from(m.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count);
  return {
    senders: toSorted(senders),
    tags: toSorted(tags),
    types: toSorted(types),
  };
}

export function mockList(filters: DataFilters): PaginatedData {
  const all = read();
  const matching = all.filter((r) => passesFilters(r, filters));
  const sort = filters.sort ?? 'newest';
  matching.sort((a, b) =>
    sort === 'newest'
      ? Date.parse(b.date_received) - Date.parse(a.date_received)
      : Date.parse(a.date_received) - Date.parse(b.date_received),
  );
  const page = filters.page ?? 1;
  const limit = filters.limit ?? 50;
  const start = (page - 1) * limit;
  return {
    records: matching.slice(start, start + limit),
    facets: buildFacets(all),
    total: matching.length,
    page,
    limit,
  };
}

export function mockGet(id: string): DataRecord | null {
  return read().find((r) => r.id === id) ?? null;
}

export function mockPatch(id: string, patch: DataPatch): DataRecord {
  const all = read();
  const idx = all.findIndex((r) => r.id === id);
  if (idx < 0) {
    throw new Error(`Record ${id} not found`);
  }
  const current = all[idx]!;
  const next: DataRecord = {
    ...current,
    ...(patch.tags !== undefined ? { tags: patch.tags } : {}),
    ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
    ...(patch.type !== undefined ? { type: patch.type } : {}),
    ...(patch.fields !== undefined
      ? { fields: { ...current.fields, ...patch.fields } }
      : {}),
    updated_at: new Date().toISOString(),
  };
  const out = [...all.slice(0, idx), next, ...all.slice(idx + 1)];
  write(out);
  return next;
}
