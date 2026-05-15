'use client';

/**
 * Inline "Didn't get it? Resend" affordance for the /sent-success page when
 * the user landed there from signup (reason=verify).
 *
 * The resend endpoint is authenticated — it reads identity from the JWT that
 * signup wrote via `setTokens()` before redirecting. The `email` prop is for
 * display only; the backend ignores it.
 */

import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { useResendVerification } from '@/features/auth/hooks/use-auth';

interface Props {
  email: string | null;
}

export function ResendVerificationInline({ email }: Props) {
  const resend = useResendVerification();
  const [status, setStatus] = React.useState<'idle' | 'sent' | 'failed'>('idle');

  async function handleResend() {
    setStatus('idle');
    try {
      await resend.mutateAsync(email ?? '');
      setStatus('sent');
    } catch {
      setStatus('failed');
    }
  }

  return (
    <div className="flex flex-col gap-2 border-t border-border pt-3">
      <p className="text-xs text-muted-foreground">
        Didn’t get the email?{' '}
        <button
          type="button"
          onClick={handleResend}
          disabled={resend.isPending}
          className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline disabled:opacity-60 disabled:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
        >
          {resend.isPending ? (
            <>
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
              Sending…
            </>
          ) : (
            'Resend it'
          )}
        </button>
      </p>
      {status === 'sent' ? (
        <p className="text-xs text-success" role="status">
          Sent. Give it a minute, then check spam if it still isn’t there.
        </p>
      ) : null}
      {status === 'failed' ? (
        <p className="text-xs text-destructive" role="alert">
          Couldn’t resend right now. Try again in a minute.
        </p>
      ) : null}
    </div>
  );
}
