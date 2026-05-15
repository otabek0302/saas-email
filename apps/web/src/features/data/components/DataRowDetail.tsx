'use client';

/**
 * DataRowDetail — right-side Sheet that shows the source email + the
 * structured fields we extracted, with inline tag and notes editing.
 *
 * Loads via TanStack Query (`useDataDetail`); patches via `useUpdateData`.
 */
import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet';
import { cn } from '@/shared/lib/utils';
import { useDataDetail, useUpdateData } from '../hooks/use-data';
import type { DataRecord, DataRecordType } from '../types';
import { TagsCell } from './TagsCell';

interface DataRowDetailProps {
  recordId: string | null;
  onClose: () => void;
}

const TYPE_LABEL: Record<DataRecordType, string> = {
  contact: 'Contact',
  invoice: 'Invoice',
  attachment: 'Attachment',
  other: 'Other',
};

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}

export function DataRowDetail({ recordId, onClose }: DataRowDetailProps) {
  const open = recordId != null;
  const query = useDataDetail(recordId);
  const mutation = useUpdateData(recordId);

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent
        side="right"
        className={cn(
          'flex w-screen max-w-none flex-col gap-0 overflow-hidden p-0 sm:w-[60vw] sm:max-w-[60vw]',
        )}
      >
        <header className="flex-shrink-0 border-b border-border bg-card px-6 py-4">
          <SheetTitle className="text-base font-semibold">
            {query.data ? query.data.subject || '(no subject)' : 'Record'}
          </SheetTitle>
          {query.data && (
            <SheetDescription asChild>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <Badge variant="outline">{TYPE_LABEL[query.data.type]}</Badge>
                <span>·</span>
                <span>
                  {query.data.from_name || query.data.from_address}
                </span>
                <span>·</span>
                <span>{formatDateTime(query.data.date_received)}</span>
              </div>
            </SheetDescription>
          )}
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {query.isLoading && (
            <div className="flex items-center justify-center py-16 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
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
          {query.data && (
            <DetailBody
              record={query.data}
              onPatchTags={(tags) => mutation.mutate({ tags })}
              onPatchNotes={(notes) => mutation.mutate({ notes })}
              saving={mutation.isPending}
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

interface DetailBodyProps {
  record: DataRecord;
  onPatchTags: (tags: string[]) => void;
  onPatchNotes: (notes: string | null) => void;
  saving: boolean;
}

function DetailBody({
  record,
  onPatchTags,
  onPatchNotes,
  saving,
}: DetailBodyProps) {
  const [notesDraft, setNotesDraft] = useState(record.notes ?? '');

  useEffect(() => {
    setNotesDraft(record.notes ?? '');
  }, [record.id, record.updated_at]);

  function commitNotes() {
    const next = notesDraft.trim() || null;
    if (next === (record.notes ?? null)) return;
    onPatchNotes(next);
  }

  const structuredEntries = Object.entries(record.fields ?? {});

  return (
    <div className="space-y-6">
      <section aria-label="Source email" className="space-y-2">
        <h3 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Source email
        </h3>
        <dl className="grid grid-cols-[120px_1fr] gap-y-1 text-sm">
          <dt className="text-muted-foreground">From</dt>
          <dd className="text-foreground">
            {record.from_name
              ? `${record.from_name} <${record.from_address}>`
              : record.from_address}
          </dd>
          <dt className="text-muted-foreground">Received</dt>
          <dd className="text-foreground">
            {formatDateTime(record.date_received)}
          </dd>
          <dt className="text-muted-foreground">Subject</dt>
          <dd className="text-foreground">{record.subject || '(no subject)'}</dd>
        </dl>
        {record.body_preview && (
          <div className="rounded-md border border-border bg-muted/30 p-3 text-sm text-foreground">
            {record.body_preview}
          </div>
        )}
      </section>

      {structuredEntries.length > 0 && (
        <section aria-label="Extracted fields" className="space-y-2">
          <h3 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Extracted fields
          </h3>
          <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {structuredEntries.map(([key, value]) => (
              <div
                key={key}
                className="flex flex-col gap-0.5 rounded-md border border-border bg-card px-3 py-2"
              >
                <dt className="text-xs uppercase tracking-wider text-muted-foreground">
                  {key.replaceAll('_', ' ')}
                </dt>
                <dd className="text-sm text-foreground">
                  {value == null ? '—' : String(value)}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {record.attachments.length > 0 && (
        <section aria-label="Attachments" className="space-y-2">
          <h3 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Attachments
          </h3>
          <ul className="divide-y divide-border rounded-md border border-border">
            {record.attachments.map((att) => (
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
        </section>
      )}

      <section aria-label="Tags" className="space-y-2">
        <h3 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Tags
        </h3>
        <TagsCell tags={record.tags} editable onChange={onPatchTags} />
      </section>

      <section aria-label="Notes" className="space-y-2">
        <h3 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Notes
        </h3>
        <Textarea
          value={notesDraft}
          onChange={(e) => setNotesDraft(e.target.value)}
          onBlur={commitNotes}
          placeholder="Add a note about this record…"
          rows={4}
        />
      </section>

      <p className="text-right text-[11px] text-muted-foreground">
        {saving ? 'Saving…' : `Record · ${record.id}`}
      </p>
    </div>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
