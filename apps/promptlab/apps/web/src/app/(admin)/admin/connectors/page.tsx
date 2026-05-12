'use client';

import { Plug } from 'lucide-react';
import { ConnectorHealthGrid } from '@/features/admin/components/ConnectorHealthGrid';

/**
 * /admin/connectors — TR-SCR-40 (TASK-113).
 *
 * Per-provider health view (Gmail, Microsoft 365, IMAP) with success rate,
 * error count, average latency, and accounts in error state.
 */
export default function AdminConnectorsPage() {
  return (
    <main className="container mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 lg:px-8">
      <header className="space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
          /admin · connectors
        </p>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          <Plug className="h-6 w-6 text-primary" />
          Connector health
        </h1>
        <p className="text-sm text-muted-foreground">
          Provider-level health rollup. Refreshes every 60s. Cards flip to
          a destructive state when success rate dips below 95%.
        </p>
      </header>

      <ConnectorHealthGrid />

      <section className="rounded-lg border bg-card p-4 text-xs text-muted-foreground">
        <p className="font-medium text-foreground">Read-only contract</p>
        <p className="mt-1">
          PromptLab requests <code>readonly</code> scopes from all
          providers. We never send mail, never modify labels, never delete
          messages. OAuth tokens are stored in KMS-wrapped envelopes (see
          TASK-060 / TASK-061).
        </p>
      </section>
    </main>
  );
}
