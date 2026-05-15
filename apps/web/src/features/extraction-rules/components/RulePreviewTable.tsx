'use client';

/**
 * Displays the sample rows returned by POST /extractions/rules/:id/preview.
 *
 * Backend returns `{ ruleId, matched, sample: [{ rawEmailId, ...optional }] }`.
 * Today's stub returns an empty `sample` array — we surface that as a
 * "no matches" empty state rather than failing silently.
 */
import { CheckCircle2, Inbox } from 'lucide-react';
import type { RulePreviewResult } from '../types';

export interface RulePreviewTableProps {
  result: RulePreviewResult | null;
  isLoading: boolean;
  error: string | null;
}

export function RulePreviewTable({
  result,
  isLoading,
  error,
}: RulePreviewTableProps) {
  if (isLoading) {
    return (
      <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
        Running preview against your inbox…
      </div>
    );
  }
  if (error) {
    return (
      <div className="rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
        {error}
      </div>
    );
  }
  if (!result) return null;

  if (result.sample.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
        <Inbox className="h-6 w-6" aria-hidden />
        <p>
          {result.matched > 0
            ? `${result.matched} message${result.matched === 1 ? '' : 's'} matched — preview rows not yet wired (see TASK-081).`
            : 'No messages matched these filters in the sample window.'}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <CheckCircle2 className="h-4 w-4 text-success" aria-hidden />
        Matched <span className="font-medium text-foreground">{result.matched}</span> messages —
        showing {result.sample.length} sample{result.sample.length === 1 ? '' : 's'}.
      </div>
      <div className="overflow-hidden rounded-md border">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-2 text-left font-medium">
                Email ID
              </th>
              <th scope="col" className="px-3 py-2 text-left font-medium">
                Subject
              </th>
              <th scope="col" className="px-3 py-2 text-left font-medium">
                From
              </th>
              <th scope="col" className="px-3 py-2 text-left font-medium">
                Received
              </th>
            </tr>
          </thead>
          <tbody className="bg-card">
            {result.sample.map((row) => (
              <tr key={row.rawEmailId} className="border-t">
                <td className="px-3 py-2 font-mono text-xs text-muted-foreground">
                  {row.rawEmailId.slice(0, 8)}…
                </td>
                <td className="px-3 py-2 text-foreground">
                  {row.subject ?? <span className="text-muted-foreground">—</span>}
                </td>
                <td className="px-3 py-2 text-muted-foreground">
                  {row.from ?? '—'}
                </td>
                <td className="px-3 py-2 text-muted-foreground">
                  {row.receivedAt
                    ? new Date(row.receivedAt).toLocaleString()
                    : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
