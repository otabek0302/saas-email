'use client';

/**
 * TOTP enrollment wizard (TASK-014).
 *
 * Three steps:
 *   1. Start         → fetch secret + otpauth URI; show QR code + manual secret
 *   2. Verify        → user types a 6-digit code from their authenticator app
 *   3. Backup codes  → one-time display, copy/download/print, confirm
 *
 * On completion (`onDone`) the parent (settings/2fa/setup/page) navigates
 * back to /settings/2fa. Re-fetching breaks the contract — the secret is
 * single-use, so we keep it in component state.
 */

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { OtpInput } from './OtpInput';
import { QrCode } from './QrCode';
import { BackupCodesPanel } from './BackupCodesPanel';
import {
  useTotpEnrollConfirm,
  useTotpEnrollStart,
} from '@/features/auth/hooks/use-auth';

type Step = 'start' | 'verify' | 'backup' | 'error';

interface EnrolledPayload {
  otpauthUri: string;
  secret: string;
  backupCodes: string[];
}

export function TotpEnroll() {
  const router = useRouter();
  const start = useTotpEnrollStart();
  const confirm = useTotpEnrollConfirm();

  const [step, setStep] = React.useState<Step>('start');
  const [data, setData] = React.useState<EnrolledPayload | null>(null);
  const [code, setCode] = React.useState('');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  // Kick off enroll exactly once on mount.
  const fired = React.useRef(false);
  React.useEffect(() => {
    if (fired.current) return;
    fired.current = true;
    start
      .mutateAsync()
      .then((res) => {
        setData({
          otpauthUri: res.otpauthUri,
          secret: res.secret,
          backupCodes: res.backupCodes,
        });
        setStep('verify');
      })
      .catch((e: Error) => {
        setErrorMsg(e.message);
        setStep('error');
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    if (code.length !== 6) {
      setErrorMsg('Enter all 6 digits');
      return;
    }
    try {
      await confirm.mutateAsync(code);
      setStep('backup');
    } catch (e2) {
      setErrorMsg(e2 instanceof Error ? e2.message : 'Invalid code');
    }
  }

  if (step === 'start') {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Generating secret…
      </p>
    );
  }

  if (step === 'error') {
    return (
      <div className="rounded-md border border-destructive/30 bg-destructive/5 p-4">
        <p className="text-sm font-medium text-destructive">Could not start 2FA setup.</p>
        <p className="mt-1 text-xs text-muted-foreground">{errorMsg ?? 'Try again later.'}</p>
        <Button className="mt-3" variant="outline" onClick={() => router.push('/settings/2fa')}>
          Back to 2FA settings
        </Button>
      </div>
    );
  }

  if (step === 'verify' && data) {
    return (
      <form onSubmit={handleVerify} noValidate className="flex flex-col gap-6">
        <div className="flex flex-col items-start gap-6 sm:flex-row">
          <QrCode text={data.otpauthUri} size={200} label="Scan with your authenticator app" />
          <div className="flex flex-col gap-3 text-sm">
            <p className="font-medium text-foreground">
              1. Scan the QR with your authenticator
            </p>
            <p className="text-muted-foreground">
              Works with Google Authenticator, 1Password, Authy, Bitwarden, etc.
            </p>
            <p className="font-medium text-foreground">Or enter this secret manually:</p>
            <code className="block rounded-md bg-muted px-3 py-2 font-mono text-xs select-all break-all">
              {data.secret}
            </code>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="enroll-otp">2. Enter the 6-digit code from your app</Label>
          <OtpInput
            id="enroll-otp"
            value={code}
            onChange={setCode}
            autoFocus
            hasError={Boolean(errorMsg)}
          />
        </div>

        {errorMsg ? (
          <p
            role="alert"
            className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
          >
            {errorMsg}
          </p>
        ) : null}

        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => router.push('/settings/2fa')}>
            Cancel
          </Button>
          <Button type="submit" disabled={confirm.isPending}>
            {confirm.isPending ? 'Verifying…' : 'Verify & continue'}
          </Button>
        </div>
      </form>
    );
  }

  if (step === 'backup' && data) {
    return (
      <div className="flex flex-col gap-4">
        <div className="rounded-md border border-success/30 bg-success/5 px-3 py-2">
          <p className="text-sm font-medium text-foreground">
            2FA is now enabled on your account.
          </p>
        </div>
        <BackupCodesPanel
          codes={data.backupCodes}
          confirmLabel="I have copied or downloaded these codes"
          onConfirm={() => router.push('/settings/2fa')}
        />
      </div>
    );
  }

  return null;
}
