'use client';

/**
 * Settings → Integrations index (TASK-063).
 *
 * Layout pattern follows Attio / Reevo / Spiro: a hero with provider grid
 * (3 dedicated cards, one per provider) at the top, connected accounts
 * list below. Each provider card is a SEPARATE component file — there is
 * no `.map()` over a static providers array (worker spec §3 HARD CONTRACT).
 */
import { Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { AccountRow, ProviderGrid } from '@/features/accounts/components';
import { useAccounts } from '@/features/accounts/hooks/use-accounts';

export default function IntegrationsPage() {
  const { data, isLoading, isError, error, refetch } = useAccounts();

  return (
    <main className="container mx-auto flex flex-col gap-10 px-4 py-10">
      <header className="flex flex-col gap-3">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
          /settings/integrations
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">
          Mailbox integrations
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Connect Gmail, Microsoft 365, or any IMAP mailbox. We pull mail
          read-only, parse the procurement-relevant emails, and surface them
          in your inbox. Add as many mailboxes as your plan allows.
        </p>
      </header>

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold text-foreground">
          Add a new mailbox
        </h2>
        <ProviderGrid accounts={data ?? []} />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold text-foreground">
          Connected mailboxes
        </h2>

        {isLoading ? (
          <div className="flex items-center justify-center rounded-lg border border-dashed p-12">
            <Loader2
              className="h-5 w-5 animate-spin text-muted-foreground"
              aria-label="Loading"
            />
          </div>
        ) : isError ? (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
            <p className="text-sm text-destructive">
              {(error as Error | undefined)?.message ??
                'Could not load connected mailboxes.'}
            </p>
            <Button type="button" variant="outline" size="sm" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : !data || data.length === 0 ? (
          <p className="rounded-lg border border-dashed p-12 text-center text-sm text-muted-foreground">
            No mailboxes connected yet. Pick a provider above to get started.
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {data.map((account) => (
              <AccountRow key={account.id} account={account} />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
