'use client';

/**
 * Overview surface on /settings/2fa.
 *
 * Two states:
 *  - Disabled: CTA to enroll (links to /settings/2fa/setup)
 *  - Enabled: disable button (requires password + current OTP) +
 *             regenerate-backup-codes button
 *
 * `BackupCodesPanel` is reused as the read-only display when codes are
 * regenerated (one-time view).
 */

import * as React from 'react';
import Link from 'next/link';
import * as Dialog from '@radix-ui/react-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { OtpInput } from './OtpInput';
import { BackupCodesPanel } from './BackupCodesPanel';
import type { SessionUser } from '@/features/auth/api/client';
import {
  useBackupCodesRegenerate,
  useTotpDisable,
} from '@/features/auth/hooks/use-auth';

interface Props {
  user: SessionUser;
}

export function TwoFactorOverview({ user }: Props) {
  const disable = useTotpDisable();
  const regen = useBackupCodesRegenerate();
  const [showDisable, setShowDisable] = React.useState(false);
  const [password, setPassword] = React.useState('');
  const [otp, setOtp] = React.useState('');
  const [disableError, setDisableError] = React.useState<string | null>(null);
  const [newCodes, setNewCodes] = React.useState<string[] | null>(null);

  async function handleDisable(e: React.FormEvent) {
    e.preventDefault();
    setDisableError(null);
    if (!password || otp.length !== 6) {
      setDisableError('Enter your password and 6-digit code.');
      return;
    }
    try {
      await disable.mutateAsync({ password, code: otp });
      setShowDisable(false);
      setPassword('');
      setOtp('');
    } catch (e2) {
      setDisableError(e2 instanceof Error ? e2.message : 'Could not disable 2FA');
    }
  }

  async function handleRegenerate() {
    try {
      const res = await regen.mutateAsync();
      setNewCodes(res.backupCodes);
    } catch {
      /* surface error via mutation state if needed */
    }
  }

  if (!user.twoFactorEnabled) {
    return (
      <div className="flex flex-col gap-4">
        <div className="rounded-md border border-warning/30 bg-warning/5 p-3">
          <p className="text-sm font-semibold text-foreground">
            Two-factor authentication is off.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Add a second step at sign-in to protect your workspace from password leaks.
            Strongly recommended for Owners and Admins.
          </p>
        </div>
        <Button asChild>
          <Link href="/settings/2fa/setup">Enable 2FA</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-md border border-success/30 bg-success/5 p-3">
        <p className="text-sm font-semibold text-foreground">
          Two-factor authentication is on.
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          You'll be asked for a code at every sign-in.
        </p>
      </div>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-foreground">Backup codes</h3>
        <p className="text-xs text-muted-foreground">
          Regenerate if you've used or lost your codes. The old set will stop working
          immediately.
        </p>
        <div>
          <Button variant="outline" onClick={handleRegenerate} disabled={regen.isPending}>
            {regen.isPending ? 'Generating…' : 'Regenerate backup codes'}
          </Button>
        </div>
        {newCodes ? (
          <BackupCodesPanel codes={newCodes} onConfirm={() => setNewCodes(null)} />
        ) : null}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-foreground">Disable 2FA</h3>
        <p className="text-xs text-muted-foreground">
          Removes the second step from sign-in. We don't recommend disabling 2FA.
        </p>
        <div>
          <Button variant="destructive" onClick={() => setShowDisable(true)}>
            Disable 2FA
          </Button>
        </div>
      </section>

      <Dialog.Root open={showDisable} onOpenChange={setShowDisable}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-foreground/40 backdrop-blur-sm" />
          <Dialog.Content
            className="fixed left-1/2 top-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg border border-border bg-card p-6 shadow-lg focus:outline-none"
            aria-describedby="disable-desc"
          >
            <Dialog.Title className="text-lg font-semibold text-foreground">
              Disable two-factor authentication?
            </Dialog.Title>
            <Dialog.Description id="disable-desc" className="mt-2 text-sm text-muted-foreground">
              Confirm with your password and a current 6-digit code. After disabling, sign-in
              will only require your password.
            </Dialog.Description>
            <form onSubmit={handleDisable} noValidate className="mt-4 flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="disable-pwd">Current password</Label>
                <Input
                  id="disable-pwd"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="disable-otp">Current authenticator code</Label>
                <OtpInput id="disable-otp" value={otp} onChange={setOtp} />
              </div>
              {disableError ? (
                <p
                  role="alert"
                  className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
                >
                  {disableError}
                </p>
              ) : null}
              <div className="flex justify-end gap-2">
                <Dialog.Close asChild>
                  <Button type="button" variant="outline">
                    Cancel
                  </Button>
                </Dialog.Close>
                <Button type="submit" variant="destructive" disabled={disable.isPending}>
                  {disable.isPending ? 'Disabling…' : 'Disable 2FA'}
                </Button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
