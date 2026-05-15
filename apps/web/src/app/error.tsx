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

 return (
 <main className="container mx-auto flex min-h-screen flex-col items-center justify-center gap-6 px-6 py-24 text-center">
 <p className="font-mono text-xs uppercase tracking-widest text-destructive">
 Something went wrong
 </p>
 <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
 We hit an unexpected error
 </h1>
 <p className="max-w-md text-base text-muted-foreground">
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
 className="rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
 >
 Try again
 </button>
 </main>
 );
}
