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
      <main className="container mx-auto flex min-h-[50vh] flex-col items-center justify-center gap-4 px-4 py-12 text-center">
        <h1 className="text-2xl font-semibold text-foreground">
          Pick a provider to continue
        </h1>
        <p className="max-w-md text-sm text-muted-foreground">
          We need to know which mailbox type you&apos;re connecting before we
          can show the right flow.
        </p>
        <Button asChild>
          <Link href="/settings/integrations">← Back to providers</Link>
        </Button>
      </main>
    );
  }

  return (
    <main className="container mx-auto flex flex-col gap-8 px-4 py-10">
      <ConnectFlow provider={providerRaw} />
    </main>
  );
}

export default function ConnectMailboxPage() {
  return (
    <Suspense fallback={<main className="container mx-auto px-4 py-10" />}>
      <ConnectMailboxInner />
    </Suspense>
  );
}
