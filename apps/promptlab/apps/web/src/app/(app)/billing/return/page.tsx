'use client';

import * as React from 'react';
import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { usePlan } from '@/features/billing/hooks/use-plan';

function BillingReturnInner() {
  const params = useSearchParams();
  const status = params.get('status') ?? (params.get('session_id') ? 'success' : 'success');
  const sessionId = params.get('session_id');
  const isMock = params.get('mock') === '1';

  const { isFetching, refetch } = usePlan();

  React.useEffect(() => {
    if (status === 'success') {
      refetch();
    }
  }, [status, refetch]);

  if (status === 'cancel') {
    return (
      <main className="container mx-auto flex min-h-[60vh] flex-col items-center justify-center gap-6 px-4 py-12 text-center">
        <XCircle className="h-12 w-12 text-muted-foreground" aria-hidden />
        <h1 className="text-2xl font-semibold text-foreground">
          Checkout cancelled
        </h1>
        <p className="max-w-md text-sm text-muted-foreground">
          No payment was taken. You can pick a different plan whenever
          you&apos;re ready.
        </p>
        <Button asChild>
          <Link href="/billing">← Back to plans</Link>
        </Button>
      </main>
    );
  }

  return (
    <main className="container mx-auto flex min-h-[60vh] flex-col items-center justify-center gap-6 px-4 py-12 text-center">
      <CheckCircle2 className="h-12 w-12 text-success" aria-hidden />
      <h1 className="text-2xl font-semibold text-foreground">
        You&apos;re subscribed
      </h1>
      <p className="max-w-md text-sm text-muted-foreground">
        {isMock
          ? 'Mock checkout completed — flip NEXT_PUBLIC_USE_MOCK_BILLING=false to test the real Stripe flow.'
          : 'Thanks! Your subscription is active. We’ve sent a receipt to the email on file.'}
        {sessionId ? (
          <span className="mt-2 block font-mono text-[10px] text-muted-foreground/70">
            Session: {sessionId}
          </span>
        ) : null}
      </p>

      <div className="flex items-center gap-3">
        <Button asChild>
          <Link href="/billing">Go to billing</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/">Open dashboard</Link>
        </Button>
      </div>

      {isFetching ? (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3 w-3 animate-spin" /> Refreshing your plan…
        </p>
      ) : null}
    </main>
  );
}

export default function BillingReturnPage() {
  return (
    <Suspense fallback={<main className="container mx-auto px-4 py-10" />}>
      <BillingReturnInner />
    </Suspense>
  );
}
