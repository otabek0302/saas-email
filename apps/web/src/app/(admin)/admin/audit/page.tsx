'use client';

import * as React from 'react';
import { AdminPageHeader } from '@/features/admin/components/admin-page-header';
import { useAdminAudit } from '@/features/admin/hooks/use-admin';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';

const PAGE_SIZE = 50;

/**
 * System-wide audit log feed. Distinct from `/audit` and `/profile/logs`
 * which scope to the signed-in user or workspace — this page surfaces
 * the unfiltered cross-tenant stream that platform admins need.
 *
 * Filters are intentionally minimal: action key + actor id. The audit
 * service already supports cursor pagination, but for the admin feed
 * we use page-based navigation to match the rest of the admin shell.
 */
export default function AdminAuditPage(): React.JSX.Element {
  const [action, setAction] = React.useState('');
  const [actorId, setActorId] = React.useState('');
  const [page, setPage] = React.useState(0);

  const query = useAdminAudit({
    page,
    limit: PAGE_SIZE,
    ...(action.trim() ? { action: action.trim() } : {}),
    ...(actorId.trim() ? { actorId: actorId.trim() } : {}),
  });

  const totalPages = query.data
    ? Math.max(1, Math.ceil(query.data.total / PAGE_SIZE))
    : 1;

  return (
    <section className="mx-auto w-full max-w-6xl">
      <AdminPageHeader
        title="System audit log"
        subtitle="Every recorded administrative action across all tenants."
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input
          placeholder="Action (e.g. admin.user.suspended)"
          value={action}
          onChange={(event) => setAction(event.target.value)}
          className="max-w-xs"
        />
        <Input
          placeholder="Actor id"
          value={actorId}
          onChange={(event) => setActorId(event.target.value)}
          className="max-w-xs"
        />
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setAction('');
            setActorId('');
            setPage(0);
          }}
        >
          Clear
        </Button>
      </div>

      <div className="rounded-md border border-border/60">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Timestamp</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Actor</TableHead>
              <TableHead>Target</TableHead>
              <TableHead>IP</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {query.isLoading ? (
              Array.from({ length: 8 }).map((_, idx) => (
                <TableRow key={idx}>
                  <TableCell colSpan={5}>
                    <Skeleton className="h-4 w-full" />
                  </TableCell>
                </TableRow>
              ))
            ) : (query.data?.items ?? []).length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                  No audit entries match the current filters.
                </TableCell>
              </TableRow>
            ) : (
              query.data!.items.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {new Date(entry.createdAt).toLocaleString()}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{entry.action}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {entry.actorType}
                    {entry.actorId ? `:${entry.actorId.slice(0, 8)}` : ''}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {entry.targetType}
                    {entry.targetId ? `:${entry.targetId.slice(0, 8)}` : ''}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {entry.ip ?? '—'}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
        <span>{query.data ? `${query.data.total} total` : '—'}</span>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={page === 0 || query.isLoading}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
          >
            Previous
          </Button>
          <span>
            Page {page + 1} of {totalPages}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={page + 1 >= totalPages || query.isLoading}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      </div>

      {query.isError ? (
        <p
          className="mt-6 rounded-md border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
          role="alert"
        >
          Could not load audit feed.
        </p>
      ) : null}
    </section>
  );
}
