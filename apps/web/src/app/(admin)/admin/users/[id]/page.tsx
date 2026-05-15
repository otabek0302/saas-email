'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { PLANS, type Plan } from '@promptlab/types';
import { AdminPageHeader } from '@/features/admin/components/admin-page-header';
import {
  useAdminUser,
  useDeleteUser,
  useSuspendUser,
  useUnsuspendUser,
  useUpdateUserPlan,
} from '@/features/admin/hooks/use-admin';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';

/**
 * Admin user detail — read-only identity attributes plus CRUD:
 *  - Suspend / unsuspend (status)
 *  - Change plan (mutates the user's owned workspace + matching subscription)
 *  - Soft delete (status=deleted; sessions revoked; redirects to list)
 *
 * Mutations invalidate the matching list query so the breadcrumb back to
 * /admin/users reflects fresh state.
 */
export default function AdminUserDetailPage(): React.JSX.Element {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const userId = typeof params?.id === 'string' ? params.id : '';
  const { data, isLoading, isError } = useAdminUser(userId);
  const suspend = useSuspendUser();
  const unsuspend = useUnsuspendUser();
  const updatePlan = useUpdateUserPlan();
  const deleteUser = useDeleteUser();

  const noWorkspace = data ? data.ownedWorkspaceId === null : false;

  function handlePlanChange(next: string) {
    if (!data) return;
    if (!isPlan(next)) return;
    if (next === data.plan) return;
    updatePlan.mutate({ id: data.id, plan: next });
  }

  function handleDelete() {
    if (!data) return;
    deleteUser.mutate(data.id, {
      onSuccess: () => router.push('/admin/users'),
    });
  }

  return (
    <section className="mx-auto w-full max-w-3xl">
      <AdminPageHeader
        title="User detail"
        subtitle={
          <Link
            href="/admin/users"
            className="text-xs text-muted-foreground underline-offset-4 hover:underline"
          >
            ← Back to all users
          </Link>
        }
        actions={
          data ? (
            <div className="flex items-center gap-2">
              {data.status === 'suspended' ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={unsuspend.isPending}
                  onClick={() => unsuspend.mutate(data.id)}
                >
                  Unsuspend
                </Button>
              ) : data.status === 'active' ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={suspend.isPending}
                  onClick={() => suspend.mutate(data.id)}
                >
                  Suspend
                </Button>
              ) : null}
              {data.status !== 'deleted' ? (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button size="sm" variant="destructive" disabled={deleteUser.isPending}>
                      Delete
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete this user?</AlertDialogTitle>
                      <AlertDialogDescription>
                        This soft-deletes <span className="font-medium">{data.email}</span>, revokes
                        their sessions, and archives their owned workspace. The record stays in the
                        database for audit references and can be restored by support.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={handleDelete}
                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                      >
                        Delete user
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              ) : null}
            </div>
          ) : null
        }
      />

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-16 w-full" />
          ))}
        </div>
      ) : isError || !data ? (
        <p
          className="rounded-md border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
          role="alert"
        >
          Could not load this user.
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Email" value={data.email} />
            <Field
              label="Name"
              value={[data.firstName, data.lastName].filter(Boolean).join(' ') || '—'}
            />
            <Field label="Role" value={<Badge>{data.role}</Badge>} />
            <Field
              label="Status"
              value={
                <Badge variant={data.status === 'active' ? 'outline' : 'destructive'}>
                  {data.status}
                </Badge>
              }
            />
            <Field
              label="Email verified"
              value={data.emailVerifiedAt ? 'Yes' : 'No'}
            />
            <Field label="2FA" value={data.twoFactorEnabled ? 'Enabled' : 'Disabled'} />
            <Field label="Language" value={data.language} />
            <Field
              label="Created"
              value={new Date(data.createdAt).toLocaleString()}
            />
          </dl>

          <div className="mt-6 rounded-md border border-border/60 bg-card/30 p-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Plan
                </p>
                <p className="mt-1 text-sm text-foreground">
                  {data.plan ? (
                    <Badge variant="outline">{data.plan}</Badge>
                  ) : (
                    <span className="text-muted-foreground">No owned workspace</span>
                  )}
                </p>
                {updatePlan.isError ? (
                  <p className="mt-2 text-xs text-destructive" role="alert">
                    {updatePlan.error?.message ?? 'Failed to update plan'}
                  </p>
                ) : null}
              </div>
              <div className="w-48">
                <Select
                  value={data.plan ?? undefined}
                  onValueChange={handlePlanChange}
                  disabled={noWorkspace || updatePlan.isPending}
                >
                  <SelectTrigger aria-label="Change plan">
                    <SelectValue placeholder="Change plan…" />
                  </SelectTrigger>
                  <SelectContent>
                    {PLANS.map((p) => (
                      <SelectItem key={p} value={p}>
                        {p}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {noWorkspace ? (
                  <p className="mt-2 text-[11px] text-muted-foreground">
                    This user has no owned workspace, so no plan can be set.
                  </p>
                ) : null}
              </div>
            </div>
          </div>

          {deleteUser.isError ? (
            <p className="mt-4 text-xs text-destructive" role="alert">
              {deleteUser.error?.message ?? 'Failed to delete user'}
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}

function isPlan(value: string): value is Plan {
  return (PLANS as ReadonlyArray<string>).includes(value);
}

interface FieldProps {
  label: string;
  value: React.ReactNode;
}

function Field({ label, value }: FieldProps) {
  return (
    <div className="flex flex-col gap-1 rounded-md border border-border/60 bg-card/30 p-3">
      <dt className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </dt>
      <dd className="text-sm text-foreground">{value}</dd>
    </div>
  );
}
