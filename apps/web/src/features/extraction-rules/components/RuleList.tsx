'use client';

/**
 * RuleList — the table on /rules.
 *
 * Columns: name + dataTypes + last-run + status badge.
 * Row actions: "Run" → POST /run (stub returns 202; optimistic toast).
 *
 * Backend reality (today):
 *  - `runRule` is a no-op stub in apps/api/src/modules/extraction-ai/service.ts
 *    that returns `{ enqueued: 0 }`. We surface this as a "queued" pending
 *    toast so the UI is honest about the BullMQ wiring being out of scope.
 */
import * as React from 'react';
import {
  Filter as FilterIcon,
  Loader2,
  PlayCircle,
  Trash2,
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { toast } from '@/shared/components/toaster';
import {
  useArchiveRule,
  useRules,
  useRunRule,
} from '../hooks/use-rules';
import type { ExtractionRule, ExtractionRuleStatus } from '../types';

export interface RuleListProps {
  onCreateClick?: () => void;
}

export function RuleList({ onCreateClick }: RuleListProps) {
  const { data, isLoading, isError, error, refetch } = useRules();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center rounded-lg border border-dashed p-12">
        <Loader2
          className="h-5 w-5 animate-spin text-muted-foreground"
          aria-label="Loading rules"
        />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
        <p className="text-sm text-destructive">
          {(error as Error | undefined)?.message ?? 'Could not load rules.'}
        </p>
        <Button type="button" variant="outline" size="sm" onClick={() => refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  if (!data || data.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-12 text-center">
        <FilterIcon className="h-6 w-6 text-muted-foreground" aria-hidden />
        <div className="flex flex-col gap-1">
          <p className="text-sm font-medium text-foreground">No rules yet</p>
          <p className="text-sm text-muted-foreground">
            Create a rule to start extracting structured data from your inbox.
          </p>
        </div>
        {onCreateClick ? (
          <Button type="button" size="sm" onClick={onCreateClick}>
            + New rule
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border">
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-2 text-left font-medium">
              Name
            </th>
            <th scope="col" className="px-4 py-2 text-left font-medium">
              Data types
            </th>
            <th scope="col" className="px-4 py-2 text-left font-medium">
              Created
            </th>
            <th scope="col" className="px-4 py-2 text-left font-medium">
              Status
            </th>
            <th scope="col" className="px-4 py-2 text-right font-medium">
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="bg-card">
          {data.map((rule) => (
            <RuleRow key={rule.id} rule={rule} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RuleRow({ rule }: { rule: ExtractionRule }) {
  const run = useRunRule();
  const archive = useArchiveRule();

  const handleRun = async () => {
    // Optimistic toast — backend currently returns 202 with `enqueued: 0`
    // because the BullMQ ai-parse queue isn't wired. Show pending state
    // anyway so the user sees feedback; once the worker ships, the
    // useRuleRuns poller will flip status badges live.
    const tId = toast.loading('Queuing extraction…');
    try {
      const result = await run.mutateAsync({ id: rule.id });
      if (result.enqueued > 0) {
        toast.success(
          `Extraction queued for ${result.enqueued} message${result.enqueued === 1 ? '' : 's'}.`,
          { id: tId },
        );
      } else {
        toast.message('Extraction queued — pending worker availability.', {
          id: tId,
          description: 'No messages were enqueued yet.',
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Run failed';
      toast.error(message, { id: tId });
    }
  };

  const handleArchive = async () => {
    if (!window.confirm(`Archive "${rule.name}"? Past runs stay accessible.`)) {
      return;
    }
    try {
      await archive.mutateAsync(rule.id);
      toast.success('Rule archived');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Archive failed';
      toast.error(message);
    }
  };

  return (
    <tr className="border-t">
      <td className="px-4 py-3 align-top">
        <div className="flex flex-col">
          <span className="font-medium text-foreground">{rule.name}</span>
          <span className="text-xs text-muted-foreground">
            v{rule.version}
          </span>
        </div>
      </td>
      <td className="px-4 py-3 align-top">
        <div className="flex flex-wrap gap-1">
          {rule.dataTypes.length === 0 ? (
            <span className="text-xs text-muted-foreground">—</span>
          ) : (
            rule.dataTypes.map((dt) => (
              <Badge key={dt} variant="outline" className="text-xs">
                {dt}
              </Badge>
            ))
          )}
        </div>
      </td>
      <td className="px-4 py-3 align-top text-muted-foreground">
        {rule.createdAt
          ? `${formatDistanceToNow(new Date(rule.createdAt))} ago`
          : '—'}
      </td>
      <td className="px-4 py-3 align-top">
        <StatusBadge status={rule.status} pending={run.isPending} />
      </td>
      <td className="px-4 py-3 align-top">
        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRun}
            disabled={run.isPending || rule.status !== 'active'}
          >
            {run.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <PlayCircle className="h-4 w-4" aria-hidden />
            )}
            Run
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleArchive}
            disabled={archive.isPending || rule.status !== 'active'}
            aria-label={`Archive ${rule.name}`}
          >
            <Trash2 className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      </td>
    </tr>
  );
}

function StatusBadge({
  status,
  pending,
}: {
  status: ExtractionRuleStatus;
  pending: boolean;
}) {
  if (pending) {
    return <Badge variant="warning">Queuing…</Badge>;
  }
  if (status === 'archived') {
    return <Badge variant="secondary">Archived</Badge>;
  }
  return <Badge variant="success">Active</Badge>;
}
