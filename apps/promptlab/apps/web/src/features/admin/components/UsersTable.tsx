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
import { useAdminUsers, type UserListParams } from '../hooks/use-admin-users';

const ALL = '__all__';

const STATUS_VARIANT = {
  active: 'success',
  suspended: 'destructive',
  pending: 'warning',
  deleted: 'secondary',
} as const;

export function UsersTable() {
  const [params, setParams] = React.useState<UserListParams>({
    page: 0,
    pageSize: 25,
  });

  const { data, isLoading, isFetching } = useAdminUsers(params);
  const users = data?.users ?? [];
  const total = data?.total ?? 0;
  const pageSize = params.pageSize ?? 25;
  const page = params.page ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const update = (patch: Partial<UserListParams>) =>
    setParams((prev) => ({ ...prev, ...patch, page: 0 }));

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-1.5">
          <Label htmlFor="user-search" className="text-xs">
            Search
          </Label>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="user-search"
              placeholder="Email, name, or user id"
              value={params.q ?? ''}
              onChange={(e) => update({ q: e.target.value })}
              className="pl-8"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs">Role</Label>
          <Select
            value={params.role ?? ALL}
            onValueChange={(v) =>
              update({
                role: v === ALL ? undefined : (v as UserListParams['role']),
              })
            }
          >
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All roles</SelectItem>
              <SelectItem value="OWNER">Owner</SelectItem>
              <SelectItem value="ADMIN">Admin</SelectItem>
              <SelectItem value="REVIEWER">Reviewer</SelectItem>
              <SelectItem value="MEMBER">Member</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs">Status</Label>
          <Select
            value={params.status ?? ALL}
            onValueChange={(v) =>
              update({
                status: v === ALL ? undefined : (v as UserListParams['status']),
              })
            }
          >
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All statuses</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="suspended">Suspended</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="deleted">Deleted</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Email</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>2FA</TableHead>
              <TableHead>Last sign-in</TableHead>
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
            ) : users.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-12 text-center text-sm text-muted-foreground">
                  No users match.
                </TableCell>
              </TableRow>
            ) : (
              users.map((user) => (
                <TableRow key={user.id}>
                  <TableCell>
                    <Link
                      href={`/admin/users/${user.id}`}
                      className="font-medium text-foreground hover:underline"
                    >
                      {user.email}
                    </Link>
                    <p className="font-mono text-[10px] text-muted-foreground">{user.id}</p>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-[10px]">
                      {user.role}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[user.status]} className="text-[10px]">
                      {user.status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {user.totpEnabled ? (
                      <Badge variant="success" className="text-[10px]">on</Badge>
                    ) : (
                      <Badge variant="secondary" className="text-[10px]">off</Badge>
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {user.lastSignInAt
                      ? new Date(user.lastSignInAt).toLocaleString()
                      : '—'}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {new Date(user.createdAt).toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    <Button variant="ghost" size="sm" asChild>
                      <Link href={`/admin/users/${user.id}`}>Open</Link>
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
          {users.length} of {total.toLocaleString()} users · page {page + 1} of{' '}
          {totalPages}
        </span>
        <div className="flex gap-1">
          <Button
            variant="outline"
            size="sm"
            disabled={page === 0}
            onClick={() => setParams({ ...params, page: page - 1 })}
          >
            Prev
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages - 1}
            onClick={() => setParams({ ...params, page: page + 1 })}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}
