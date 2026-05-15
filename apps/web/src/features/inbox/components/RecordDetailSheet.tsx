'use client';

/**
 * RecordDetailSheet — right-side detail panel (TASK-094).
 *
 * Worker spec §4: shadcn/ui Sheet from right, 60vw desktop, full-screen
 * mobile. Renders sanitized source email + editable extracted fields
 * with per-field confidence + attachments + action bar.
 */
import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import { cn } from '@/shared/lib/utils';
import {
  getExtractedById,
  updateExtracted,
  bulkAction,
} from '../api/client';
import type { BulkAction, ExtractedRecord } from '../types';
import { StatusBadge } from '@/shared/components/status-badge';
import { SourceEmailRenderer } from './SourceEmailRenderer';
import { EditableField } from './EditableField';
import { ConfidenceBadge } from './ConfidenceBadge';
import { ActionBar } from './ActionBar';

interface RecordDetailSheetProps {
  recordId: string | null;
  onClose: () => void;
}

export function RecordDetailSheet({ recordId, onClose }: RecordDetailSheetProps) {
  const open = recordId != null;
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ['inbox', 'extracted', 'detail', recordId],
    queryFn: () => getExtractedById(recordId!),
    enabled: open,
  });

  const mutation = useMutation({
    mutationFn: (patch: Partial<ExtractedRecord>) =>
      updateExtracted(recordId!, patch),
    onSuccess: (next) => {
      qc.setQueryData(['inbox', 'extracted', 'detail', recordId], next);
      qc.invalidateQueries({ queryKey: ['inbox', 'extracted'] });
    },
  });

  const actionMutation = useMutation({
    mutationFn: (action: BulkAction) => bulkAction([recordId!], action),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['inbox', 'extracted'] });
    },
  });

  const record = query.data;

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent
        side="right"
        className={cn(
          // 60vw desktop, full-screen mobile per worker spec.
          'flex w-screen max-w-none flex-col gap-0 overflow-hidden p-0 sm:w-[60vw] sm:max-w-[60vw]',
        )}
      >
        <header className="flex-shrink-0 border-b border-border bg-card px-6 py-4">
          <SheetTitle className="text-base font-semibold">
            {record ? record.supplier : 'Record'}
          </SheetTitle>
          {record && (
            <SheetDescription asChild>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <StatusBadge status={record.status} />
                <span>· {record.account_label}</span>
                <span>· {record.id}</span>
              </div>
            </SheetDescription>
          )}
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {query.isLoading && (
            <div className="flex items-center justify-center py-16 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          )}
          {query.error && (
            <p
              role="alert"
              className="rounded-md bg-destructive/10 p-3 text-sm text-destructive"
            >
              Failed to load record: {String(query.error)}
            </p>
          )}
          {record && (
            <RecordDetailBody
              record={record}
              onPatch={(patch) => mutation.mutate(patch)}
              saving={mutation.isPending}
            />
          )}
        </div>

        {record && (
          <ActionBar
            currentStatus={record.status}
            busy={actionMutation.isPending}
            onAction={(action) => actionMutation.mutate(action)}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

interface RecordDetailBodyProps {
  record: ExtractedRecord;
  onPatch: (patch: Partial<ExtractedRecord>) => void;
  saving: boolean;
}

function RecordDetailBody({ record, onPatch, saving }: RecordDetailBodyProps) {
  // local mirror so onBlur saves snapshot, parent owns truth
  const [draft, setDraft] = useState(record);
  useEffect(() => setDraft(record), [record.id, record.updated_at]); // re-sync after server confirms

  function commit(patch: Partial<ExtractedRecord>) {
    const next = { ...draft, ...patch };
    setDraft(next);
    onPatch(patch);
  }

  return (
    <div className="space-y-6">
      <section
        aria-label="Extracted fields"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2"
      >
        <EditableField
          label="Supplier"
          value={draft.supplier}
          confidence={draft.confidence.supplier}
          onChange={(v) => commit({ supplier: v })}
        />
        <EditableField
          label="Product / SKU"
          value={draft.product_or_sku}
          confidence={draft.confidence.product_or_sku}
          onChange={(v) => commit({ product_or_sku: v })}
        />
        <EditableField
          label="Quantity"
          type="number"
          value={draft.quantity}
          confidence={draft.confidence.quantity}
          onChange={(v) => commit({ quantity: v ? Number(v) : null })}
        />
        <EditableField
          label="Unit price"
          type="number"
          value={draft.unit_price}
          confidence={draft.confidence.unit_price}
          onChange={(v) => commit({ unit_price: v ? Number(v) : null })}
        />
        <EditableField
          label="Total"
          type="number"
          value={draft.total}
          confidence={draft.confidence.total}
          onChange={(v) => commit({ total: v ? Number(v) : null })}
        />
        <EditableField
          label="Currency"
          value={draft.currency}
          confidence={draft.confidence.currency}
          onChange={(v) => commit({ currency: v || null })}
        />
        <EditableField
          label="Delivery (Incoterm)"
          value={draft.delivery_type}
          confidence={draft.confidence.delivery_type}
          onChange={(v) =>
            commit({
              delivery_type: (v
                ? v.toUpperCase()
                : null) as ExtractedRecord['delivery_type'],
            })
          }
        />
        <EditableField
          label="Lead time"
          value={draft.lead_time}
          confidence={draft.confidence.lead_time}
          onChange={(v) => commit({ lead_time: v || null })}
        />
        <EditableField
          label="Payment terms"
          value={draft.payment_terms}
          confidence={draft.confidence.payment_terms}
          onChange={(v) => commit({ payment_terms: v || null })}
          className="sm:col-span-2"
        />
        <EditableField
          label="Payment method"
          value={draft.payment_method}
          confidence={draft.confidence.payment_method}
          onChange={(v) =>
            commit({
              payment_method: (v ||
                null) as ExtractedRecord['payment_method'],
            })
          }
        />
      </section>

      <section aria-label="Attachments" className="space-y-2">
        <h3 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Attachments
        </h3>
        {(record.attachments ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">No attachments.</p>
        ) : (
          <ul className="divide-y divide-border rounded-md border border-border">
            {(record.attachments ?? []).map((att) => (
              <li
                key={att.url}
                className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground">
                    {att.filename}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {att.mime} · {formatBytes(att.size)}
                  </p>
                </div>
                <a
                  href={att.url}
                  download
                  className="text-xs font-medium text-primary underline-offset-4 hover:underline"
                >
                  Download
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Source email">
        <h3 className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Source email
        </h3>
        <SourceEmailRenderer email={record.source_email} />
      </section>

      <section aria-label="Confidence breakdown" className="space-y-2">
        <h3 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Per-field confidence
        </h3>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {Object.entries(record.confidence ?? {}).map(([field, score]) => (
            <li
              key={field}
              className="flex items-center justify-between gap-3 rounded-md bg-muted/40 px-3 py-1.5 text-xs"
            >
              <span className="capitalize text-muted-foreground">
                {field.replaceAll('_', ' ')}
              </span>
              <ConfidenceBadge score={score} />
            </li>
          ))}
        </ul>
      </section>

      <p className="text-right text-[11px] text-muted-foreground">
        {saving ? 'Saving…' : `LLM: ${record.llm_provider}`}
      </p>
    </div>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
