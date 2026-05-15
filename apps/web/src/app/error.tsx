'use client';

import { useEffect } from 'react';

/**
 * Root error boundary.
 * Catches uncaught client-side errors anywhere in the app tree.
 */
export default function GlobalError({
 error,
 reset,
}: {
 error: Error & { digest?: string };
 reset: () => void;
}) {
 useEffect(() => {
 // TODO(observability): wire Sentry.captureException(error) when Sentry SDK is added
 // eslint-disable-next-line no-console
 console.error('[promptlab/web] uncaught error', error);
 }, [error]);

 // Linear-style: small, centered card. No huge headings. One small button.
 return (
 <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 py-12 text-center">
 <p className="text-[11px] font-medium uppercase tracking-wider text-destructive">
 Something went wrong
 </p>
 <h1 className="text-2xl font-semibold tracking-tight text-foreground">
 We hit an unexpected error
 </h1>
 <p className="max-w-md text-sm text-muted-foreground">
 The error has been logged. You can try the action again, or come back later.
 </p>
 {error.digest ? (
 <p className="font-mono text-xs text-muted-foreground">
 ref: {error.digest}
 </p>
 ) : null}
 <button
 type="button"
 onClick={reset}
 className="mt-2 inline-flex h-9 items-center rounded-md bg-primary px-3.5 text-sm font-medium text-primary-foreground transition hover:bg-primary/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
 >
 Try again
 </button>
 </main>
 );
}
