'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  Ban,
  CheckCircle2,
  KeyRound,
  Loader2,
  ShieldOff,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  useAdminUserDetail,
  useAdminUserResetPassword,
  useAdminUserSuspend,
  useAdminUserUnsuspend,
} from '../hooks/use-admin-users';
import { TypedConfirmInput } from '@/features/admin/components/TypedConfirmInput';

interface UserDetailCardProps {
  userId: string;
  /**
   * Set when the `compliance_investigation` feature flag is active for the
   * current admin. When false, the "Raw extracted data" tab is suppressed.
   * Hard contract from TASK-113.
   */
  complianceInvestigation: boolean;
}

export function UserDetailCard({
  userId,
  complianceInvestigation,
}: UserDetailCardProps) {
  const router = useRouter();
  const { data: user, isLoading } = useAdminUserDetail(userId);
  const suspendMut = useAdminUserSuspend();
  const unsuspendMut = useAdminUserUnsuspend();
  const resetMut = useAdminUserResetPassword();

  const [suspendOpen, setSuspendOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [reason, setReason] = React.useState('');
  const [confirmText, setConfirmText] = React.useState('');

  if (isLoading) {
    return (
      <Card className="p-12 text-center">
        <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
      </Card>
    );
  }

  if (!user) {
    return (
      <Card className="p-12 text-center text-sm text-muted-foreground">
        User not found.
      </Card>
    );
  }

  const handleResetPassword = async () => {
    const result = await resetMut.mutateAsync(user.id);
    if (typeof window !== 'undefined') {
      window.prompt('Reset link generated. Copy and send to the user:', result.link);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-start justify-between space-y-0">
          <div className="space-y-1">
            <CardTitle className="text-lg">{user.fullName}</CardTitle>
            <p className="text-sm text-muted-foreground">{user.email}</p>
            <p className="font-mono text-[10px] text-muted-foreground">{user.id}</p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <Badge variant={user.status === 'active' ? 'success' : 'destructive'}>
              {user.status}
            </Badge>
            <Badge variant="outline">{user.role}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                Created
              </dt>
              <dd className="font-mono">
                {new Date(user.createdAt).toLocaleString()}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                Last sign-in
              </dt>
              <dd className="font-mono">
                {user.lastSignInAt
                  ? new Date(user.lastSignInAt).toLocaleString()
                  : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                Two-factor
              </dt>
              <dd>
                {user.totpEnabled ? (
                  <Badge variant="success">Enabled</Badge>
                ) : (
                  <Badge variant="secondary">Disabled</Badge>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                Workspaces
              </dt>
              <dd className="font-mono">{user.workspaceIds.length}</dd>
            </div>
          </dl>

          <Separator />

          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Memberships
            </h3>
            <ul className="space-y-1.5">
              {user.memberships.map((m) => (
                <li
                  key={m.workspaceId}
                  className="flex items-center justify-between rounded-md border bg-background p-2 text-sm"
                >
                  <span className="font-medium">{m.workspaceName}</span>
                  <span className="flex items-center gap-2">
                    <Badge variant="outline" className="text-[10px]">
                      {m.role}
                    </Badge>
                    <Badge variant="secondary" className="text-[10px]">
                      {m.seatStatus}
                    </Badge>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Admin actions
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {user.status === 'suspended' ? (
            <Button
              variant="default"
              onClick={() => unsuspendMut.mutate(user.id)}
              disabled={unsuspendMut.isPending}
            >
              <CheckCircle2 className="h-4 w-4" />
              Unsuspend
            </Button>
          ) : (
            <Button
              variant="outline"
              onClick={() => setSuspendOpen(true)}
              disabled={user.status !== 'active'}
            >
              <Ban className="h-4 w-4" />
              Suspend
            </Button>
          )}

          <Button
            variant="outline"
            onClick={handleResetPassword}
            disabled={resetMut.isPending}
          >
            <KeyRound className="h-4 w-4" />
            Reset password
          </Button>

          <Button variant="destructive" onClick={() => setDeleteOpen(true)}>
            <ShieldOff className="h-4 w-4" />
            Delete user
          </Button>
        </CardContent>
      </Card>

      {!complianceInvestigation && (
        <Card className="border-dashed">
          <CardContent className="p-4 text-xs text-muted-foreground">
            <p className="font-medium">Raw extracted data — hidden</p>
            <p className="mt-1">
              Admins cannot view a user&apos;s raw extracted records without
              an active <code className="rounded bg-muted px-1">compliance_investigation</code> feature flag (audit-logged when enabled).
            </p>
          </CardContent>
        </Card>
      )}

      {/* Suspend dialog */}
      <Dialog open={suspendOpen} onOpenChange={setSuspendOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Suspend user</DialogTitle>
            <DialogDescription>
              The user will be signed out and blocked from signing back in.
              All workspace memberships are paused. Action appears in the
              audit log.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="suspend-reason">Reason</Label>
            <Textarea
              id="suspend-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. terms-of-service violation; ticket #1234"
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setSuspendOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={reason.trim().length < 5 || suspendMut.isPending}
              onClick={async () => {
                await suspendMut.mutateAsync({ id: user.id, reason });
                setSuspendOpen(false);
                setReason('');
              }}
            >
              {suspendMut.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Suspend
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete dialog */}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete user account</DialogTitle>
            <DialogDescription>
              Soft-delete the user. Their data enters a 7-day grace period and
              can be restored. Owner-only workspaces will be scheduled for
              cascade deletion.
            </DialogDescription>
          </DialogHeader>
          <TypedConfirmInput
            expected={user.email}
            value={confirmText}
            onValueChange={setConfirmText}
            label={`Type the user's email (${user.email}) to confirm`}
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={confirmText !== user.email}
              onClick={async () => {
                // Hits the same soft-delete endpoint as the user-initiated flow.
                await fetch(`/api/admin/users/${user.id}/deletion`, {
                  method: 'POST',
                  credentials: 'include',
                }).catch(() => {});
                setDeleteOpen(false);
                router.push('/admin/users');
              }}
            >
              Delete user
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
