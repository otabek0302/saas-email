'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { ConnectFlow } from '@/features/accounts/components';
import type { ConnectorProvider } from '@/features/accounts/types';

const ALLOWED: ReadonlyArray<ConnectorProvider> = ['gmail', 'microsoft365', 'imap'];

function isProvider(v: string | null): v is ConnectorProvider {
  return v != null && (ALLOWED as ReadonlyArray<string>).includes(v);
}

function ConnectMailboxInner() {
  const params = useSearchParams();
  const providerRaw = params.get('provider');

  if (!isProvider(providerRaw)) {
    return (
      <main className="flex w-full max-w-6xl flex-col items-start gap-4 px-6 py-6 text-left lg:px-10">
        <h1 className="text-2xl font-semibold text-foreground">
          Pick a provider to continue
        </h1>
        <p className="max-w-md text-sm text-muted-foreground">
          We need to know which mailbox type you&apos;re connecting before we
          can show the right flow.
        </p>
        <Button asChild>
          <Link href="/integrations">← Back to providers</Link>
        </Button>
      </main>
    );
  }

  return (
    <main className="flex w-full max-w-6xl flex-col gap-8 px-6 py-6 lg:px-10">
      <ConnectFlow provider={providerRaw} />
    </main>
  );
}

export default function ConnectMailboxPage() {
  return (
    <Suspense fallback={<main className="w-full max-w-6xl px-6 py-6 lg:px-10" />}>
      <ConnectMailboxInner />
    </Suspense>
  );
}
