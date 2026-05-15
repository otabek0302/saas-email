'use client';

/**
 * TOTP / backup-code challenge during sign-in.
 *
 * Receives `challengeToken` from /signin (stored in URL query). Two modes:
 * - Authenticator app: 6-digit OTP
 * - Backup code: 14-char hyphenated string
 * On success → redirect to `?next=` or `/dashboard`.
 */

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { OtpInput } from './OtpInput';
import { useTotpChallenge } from '@/features/auth/hooks/use-auth';
import { setTokens } from '@/features/auth/api/token-store';

interface Props {
 challengeToken: string | null;
 next?: string;
}

type Mode = 'otp' | 'backup';

export function TotpChallenge({ challengeToken, next }: Props) {
 const router = useRouter();
 const challenge = useTotpChallenge();
 const [mode, setMode] = React.useState<Mode>('otp');
 const [code, setCode] = React.useState('');
 const [backup, setBackup] = React.useState('');
 const [submitError, setSubmitError] = React.useState<string | null>(null);

 if (!challengeToken) {
 return (
 <div className="rounded-md border border-destructive/30 bg-destructive/5 p-4">
 <p className="text-sm font-medium text-destructive">
 Missing challenge token. Start sign-in again.
 </p>
 <Button asChild className="mt-3" variant="outline">
 <Link href="/sign-in">Back to sign in</Link>
 </Button>
 </div>
 );
 }

 async function submit(e?: React.FormEvent) {
 e?.preventDefault();
 setSubmitError(null);
 const submission = mode === 'otp' ? code : backup.trim().toUpperCase();
 if (mode === 'otp' && submission.length !== 6) {
 setSubmitError('Enter all 6 digits');
 return;
 }
 if (mode === 'backup' && submission.length < 10) {
 setSubmitError('Enter a complete backup code');
 return;
 }
 try {
 const result = await challenge.mutateAsync({ challengeToken: challengeToken as string, code: submission });
 if (result.tokens) {
 setTokens(result.tokens);
 }
 router.push(next && next.startsWith('/') ? next : '/dashboard');
 } catch (e2) {
 setSubmitError(e2 instanceof Error ? e2.message : 'Verification failed');
 }
 }

 return (
 <form onSubmit={submit} noValidate className="flex flex-col gap-5">
 <div role="tablist" aria-label="2FA verification method" className="flex gap-1 rounded-md bg-muted p-1">
 <button
 type="button"
 role="tab"
 aria-selected={mode === 'otp'}
 onClick={() => setMode('otp')}
 className={
 mode === 'otp'
 ? 'flex-1 rounded-sm bg-background px-3 py-1.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
 : 'flex-1 rounded-sm px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
 }
 >
 Authenticator app
 </button>
 <button
 type="button"
 role="tab"
 aria-selected={mode === 'backup'}
 onClick={() => setMode('backup')}
 className={
 mode === 'backup'
 ? 'flex-1 rounded-sm bg-background px-3 py-1.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
 : 'flex-1 rounded-sm px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
 }
 >
 Backup code
 </button>
 </div>

 {mode === 'otp' ? (
 <div className="flex flex-col gap-2">
 <Label htmlFor="totp-code">Enter the 6-digit code from your authenticator app</Label>
 <OtpInput
 id="totp-code"
 value={code}
 onChange={setCode}
 autoFocus
 hasError={Boolean(submitError)}
 />
 </div>
 ) : (
 <div className="flex flex-col gap-2">
 <Label htmlFor="backup-code">Backup code</Label>
 <Input
 id="backup-code"
 type="text"
 inputMode="text"
 autoComplete="one-time-code"
 placeholder="XXXX-XXXX-XXXX"
 value={backup}
 onChange={(e) => setBackup(e.target.value)}
 className="font-mono uppercase tracking-widest"
 aria-invalid={Boolean(submitError) || undefined}
 autoFocus
 />
 <p className="text-xs text-muted-foreground">
 Each backup code can be used only once.
 </p>
 </div>
 )}

 {submitError ? (
 <p
 role="alert"
 className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
 >
 {submitError}
 </p>
 ) : null}

 <Button type="submit" size="lg" disabled={challenge.isPending}>
 {challenge.isPending ? 'Verifying…' : 'Verify and sign in'}
 </Button>
 <p className="text-center text-xs text-muted-foreground">
 Lost access?{' '}
 <Link href="/support" className="text-primary underline-offset-4 hover:underline">
 Contact support
 </Link>
 .
 </p>
 </form>
 );
}
