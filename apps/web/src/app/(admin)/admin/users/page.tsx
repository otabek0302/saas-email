'use client';

import * as React from 'react';
import Link from 'next/link';
import { AdminPageHeader } from '@/features/admin/components/admin-page-header';
import {
  useAdminUsers,
  useSuspendUser,
  useUnsuspendUser,
} from '@/features/admin/hooks/use-admin';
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
 * Admin users list — paginated table with search and inline
 * suspend/unsuspend actions. Falls back to a skeleton table while
 * loading and surfaces fetch errors inline.
 */
export default function AdminUsersListPage(): React.JSX.Element {
  const [search, setSearch] = React.useState('');
  const [debounced, setDebounced] = React.useState('');
  const [page, setPage] = React.useState(0);

  React.useEffect(() => {
    const handle = setTimeout(() => setDebounced(search.trim()), 250);
    return () => clearTimeout(handle);
  }, [search]);

  React.useEffect(() => {
    // Reset to first page whenever search changes — the previous page
    // index would point at a slice of a different dataset.
    setPage(0);
  }, [debounced]);

  const query = useAdminUsers({
    page,
    limit: PAGE_SIZE,
    ...(debounced ? { search: debounced } : {}),
  });

  const suspend = useSuspendUser();
  const unsuspend = useUnsuspendUser();

  const totalPages = query.data
    ? Math.max(1, Math.ceil(query.data.total / PAGE_SIZE))
    : 1;

  return (
    <section className="mx-auto w-full max-w-6xl">
      <AdminPageHeader
        title="Users"
        subtitle="Platform-wide user list. Suspending revokes login until restored."
      />

      <div className="mb-4 flex items-center gap-2">
        <Input
          type="search"
          placeholder="Search by email or name"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="max-w-sm"
        />
      </div>

      <div className="rounded-md border border-border/60">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Email</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {query.isLoading ? (
              Array.from({ length: 6 }).map((_, idx) => (
                <TableRow key={idx}>
                  <TableCell>
                    <Skeleton className="h-4 w-48" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-32" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-16" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-16" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="ml-auto h-8 w-20" />
                  </TableCell>
                </TableRow>
              ))
            ) : (query.data?.items ?? []).length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                  No users match the current filters.
                </TableCell>
              </TableRow>
            ) : (
              query.data!.items.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>
                    <Link
                      href={`/admin/users/${u.id}`}
                      className="font-medium text-foreground underline-offset-4 hover:underline"
                    >
                      {u.email}
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {[u.firstName, u.lastName].filter(Boolean).join(' ') || '—'}
                  </TableCell>
                  <TableCell>
                    <Badge variant={u.role === 'USER' ? 'secondary' : 'default'}>
                      {u.role}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={u.status === 'active' ? 'outline' : 'destructive'}
                    >
                      {u.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    {u.status === 'suspended' ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={unsuspend.isPending}
                        onClick={() => unsuspend.mutate(u.id)}
                      >
                        Unsuspend
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={suspend.isPending}
                        onClick={() => suspend.mutate(u.id)}
                      >
                        Suspend
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
        <span>
          {query.data ? `${query.data.total} total` : '—'}
        </span>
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
          Could not load user list.
        </p>
      ) : null}
    </section>
  );
}
