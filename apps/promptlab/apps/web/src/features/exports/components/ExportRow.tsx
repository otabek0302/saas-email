'use client';

/**
 * Single export row (TASK-101).
 *
 * Columns per worker spec: format / size / status / expires_at. Download
 * button is rendered only when status==='ready' AND not expired.
 */
import { format as formatDate, parseISO } from 'date-fns';
import { Download } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/shared/lib/utils';

import type { ExportRecord } from '../types';
import { ExportStatusBadge } from './ExportStatusBadge';

interface ExportRowProps {
  record: ExportRecord;
  className?: string;
}

function formatSize(bytes: number | null): string {
  if (bytes == null) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isExpired(record: ExportRecord): boolean {
  if (record.status === 'expired') return true;
  if (!record.expires_at) return false;
  return parseISO(record.expires_at).getTime() < Date.now();
}

export function ExportRow({ record, className }: ExportRowProps) {
  const expired = isExpired(record);
  const downloadable = record.status === 'ready' && !expired && record.file_url;

  return (
    <tr
      className={cn(
        'group divide-y border-b transition-colors hover:bg-muted/30',
        className,
      )}
    >
      <td className="px-4 py-3 align-middle">
        <div className="flex flex-col gap-0.5">
          <span className="font-mono text-xs font-medium uppercase text-foreground">
            {record.format}
          </span>
          <span className="font-mono text-[10px] text-muted-foreground">
            {record.id}
          </span>
        </div>
      </td>
      <td className="px-4 py-3 align-middle text-sm text-foreground">
        {formatSize(record.file_size_bytes)}
        {record.record_count != null ? (
          <span className="ml-1 text-xs text-muted-foreground">
            ({record.record_count.toLocaleString()} rows)
          </span>
        ) : null}
      </td>
      <td className="px-4 py-3 align-middle">
        <ExportStatusBadge status={expired ? 'expired' : record.status} />
        {record.error_message ? (
          <p className="mt-1 text-xs text-destructive">{record.error_message}</p>
        ) : null}
      </td>
      <td className="px-4 py-3 align-middle text-sm text-muted-foreground">
        {record.expires_at
          ? formatDate(parseISO(record.expires_at), 'yyyy-MM-dd')
          : '—'}
      </td>
      <td className="px-4 py-3 align-middle text-right">
        {downloadable ? (
          <Button asChild size="sm" variant="outline">
            <a
              href={record.file_url ?? '#'}
              download
              aria-label={`Download ${record.format.toUpperCase()} export ${record.id}`}
            >
              <Download className="h-4 w-4" /> Download
            </a>
          </Button>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )}
      </td>
    </tr>
  );
}
