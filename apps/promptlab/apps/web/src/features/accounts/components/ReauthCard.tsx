'use client';

/**
 * Re-auth required card (TASK-063).
 *
 * Surfaced on the account detail page when the OAuth refresh token has
 * been revoked or expired. One-click resumes the original connect flow.
 */
import { AlertTriangle, Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';

interface ReauthCardProps {
  email: string;
  onReauth: () => void;
  isPending?: boolean;
  errorMessage?: string | null;
}

export function ReauthCard({
  email,
  onReauth,
  isPending = false,
  errorMessage = null,
}: ReauthCardProps) {
  return (
    <aside
      className="flex items-start gap-3 rounded-lg border border-warning/40 bg-warning/5 p-4"
      role="alert"
    >
      <AlertTriangle
        className="mt-0.5 h-5 w-5 shrink-0 text-warning"
        aria-hidden
      />
      <div className="flex flex-1 flex-col gap-2">
        <div>
          <p className="text-sm font-medium text-foreground">
            We&apos;ve lost access to {email}
          </p>
          <p className="text-xs text-muted-foreground">
            {errorMessage ??
              'The mailbox provider revoked our refresh token. Re-authorize to resume sync.'}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onReauth}
          disabled={isPending}
          className="self-start"
        >
          {isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Redirecting…
            </>
          ) : (
            'Re-authorize'
          )}
        </Button>
      </div>
    </aside>
  );
}
