'use client';

import * as React from 'react';
import { AdminPageHeader } from '@/features/admin/components/admin-page-header';
import { useAdminWorkspaces } from '@/features/admin/hooks/use-admin';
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
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';

const PAGE_SIZE = 25;

/**
 * Workspaces administration list. Read-only for now — mutations land in
 * a follow-up ticket once workspace-lifecycle endpoints are formalised.
 */
export default function AdminWorkspacesPage(): React.JSX.Element {
  const [search, setSearch] = React.useState('');
  const [debounced, setDebounced] = React.useState('');
  const [page, setPage] = React.useState(0);

  React.useEffect(() => {
    const handle = setTimeout(() => setDebounced(search.trim()), 250);
    return () => clearTimeout(handle);
  }, [search]);

  React.useEffect(() => {
    setPage(0);
  }, [debounced]);

  const query = useAdminWorkspaces({
    page,
    limit: PAGE_SIZE,
    ...(debounced ? { search: debounced } : {}),
  });

  const totalPages = query.data
    ? Math.max(1, Math.ceil(query.data.total / PAGE_SIZE))
    : 1;

  return (
    <section className="mx-auto w-full max-w-6xl">
      <AdminPageHeader
        title="Workspaces"
        subtitle="Every tenant on the platform with its current plan."
      />

      <div className="mb-4 flex items-center gap-2">
        <Input
          type="search"
          placeholder="Search by name or slug"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="max-w-sm"
        />
      </div>

      <div className="rounded-md border border-border/60">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Slug</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead>Created</TableHead>
              <TableHead>State</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {query.isLoading ? (
              Array.from({ length: 6 }).map((_, idx) => (
                <TableRow key={idx}>
                  <TableCell>
                    <Skeleton className="h-4 w-40" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-24" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-12" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-32" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-16" />
                  </TableCell>
                </TableRow>
              ))
            ) : (query.data?.items ?? []).length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                  No workspaces match the current filters.
                </TableCell>
              </TableRow>
            ) : (
              query.data!.items.map((w) => (
                <TableRow key={w.id}>
                  <TableCell className="font-medium text-foreground">{w.name}</TableCell>
                  <TableCell className="text-muted-foreground">{w.slug}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{w.plan}</Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {new Date(w.createdAt).toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    <Badge variant={w.deletedAt ? 'destructive' : 'outline'}>
                      {w.deletedAt ? 'deleted' : 'active'}
                    </Badge>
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
          Could not load workspaces.
        </p>
      ) : null}
    </section>
  );
}
