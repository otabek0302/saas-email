'use client';

import * as React from 'react';
import Link from 'next/link';
import { Loader2, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAdminWorkspaces } from '../hooks/use-admin-users';

const ALL = '__all__';

const STATUS_VARIANT = {
  active: 'success',
  trial: 'default',
  past_due: 'warning',
  suspended: 'destructive',
  deleting: 'destructive',
} as const;

const formatEur = (n: number): string =>
  new Intl.NumberFormat('en-IE', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(n);

export function WorkspacesTable() {
  const [params, setParams] = React.useState<{
    q?: string;
    plan?: string;
    status?: string;
    page?: number;
    pageSize?: number;
  }>({ page: 0, pageSize: 25 });

  const { data, isLoading, isFetching } = useAdminWorkspaces(params);
  const workspaces = data?.workspaces ?? [];
  const total = data?.total ?? 0;
  const pageSize = params.pageSize ?? 25;
  const page = params.page ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const update = (patch: Partial<typeof params>) =>
    setParams((prev) => ({ ...prev, ...patch, page: 0 }));

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-1.5">
          <Label htmlFor="ws-search" className="text-xs">Search</Label>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="ws-search"
              placeholder="Workspace name or id"
              value={params.q ?? ''}
              onChange={(e) => update({ q: e.target.value })}
              className="pl-8"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs">Plan</Label>
          <Select
            value={params.plan ?? ALL}
            onValueChange={(v) => update({ plan: v === ALL ? undefined : v })}
          >
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All plans</SelectItem>
              <SelectItem value="free">Free</SelectItem>
              <SelectItem value="pro">Pro</SelectItem>
              <SelectItem value="enterprise">Enterprise</SelectItem>
              <SelectItem value="custom">Custom</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs">Status</Label>
          <Select
            value={params.status ?? ALL}
            onValueChange={(v) => update({ status: v === ALL ? undefined : v })}
          >
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All statuses</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="trial">Trial</SelectItem>
              <SelectItem value="past_due">Past due</SelectItem>
              <SelectItem value="suspended">Suspended</SelectItem>
              <SelectItem value="deleting">Deleting</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Workspace</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead>Seats</TableHead>
              <TableHead>MRR</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Created</TableHead>
              <TableHead className="w-8" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={7} className="py-12 text-center text-sm text-muted-foreground">
                  <Loader2 className="mx-auto h-4 w-4 animate-spin" />
                </TableCell>
              </TableRow>
            ) : workspaces.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-12 text-center text-sm text-muted-foreground">
                  No workspaces match.
                </TableCell>
              </TableRow>
            ) : (
              workspaces.map((w) => (
                <TableRow key={w.id}>
                  <TableCell>
                    <Link
                      href={`/admin/workspaces/${w.id}`}
                      className="font-medium hover:underline"
                    >
                      {w.name}
                    </Link>
                    <p className="font-mono text-[10px] text-muted-foreground">{w.id}</p>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-[10px] uppercase">
                      {w.plan}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {w.seatCount} / {w.seatLimit}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{formatEur(w.mrrEur)}</TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[w.status]} className="text-[10px]">
                      {w.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {new Date(w.createdAt).toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    <Button variant="ghost" size="sm" asChild>
                      <Link href={`/admin/workspaces/${w.id}`}>Open</Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">
          {isFetching && <Loader2 className="mr-1 inline h-3 w-3 animate-spin" />}
          {workspaces.length} of {total.toLocaleString()} · page {page + 1} of {totalPages}
        </span>
        <div className="flex gap-1">
          <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setParams({ ...params, page: page - 1 })}>
            Prev
          </Button>
          <Button variant="outline" size="sm" disabled={page >= totalPages - 1} onClick={() => setParams({ ...params, page: page + 1 })}>
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}
