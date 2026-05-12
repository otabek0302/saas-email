'use client';

/**
 * Generic IMAP provider card (TASK-063).
 *
 * Self-contained per worker spec §3 HARD CONTRACT.
 */
import Link from 'next/link';
import { Server } from 'lucide-react';

import { Button } from '@/components/ui/button';

interface ImapProviderCardProps {
 isConnected?: boolean;
}

export function ImapProviderCard({ isConnected = false }: ImapProviderCardProps) {
 return (
 <article className="flex flex-col gap-4 rounded-xl border bg-card p-5 transition">
 <header className="flex items-start justify-between gap-3">
 <span
 aria-hidden
 className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted text-foreground"
 >
 <Server className="h-5 w-5" />
 </span>
 {isConnected ? (
 <span className="rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-success">
 Connected
 </span>
 ) : null}
 </header>

 <div className="flex flex-col gap-1">
 <h3 className="text-base font-semibold text-foreground">Generic IMAP</h3>
 <p className="text-sm text-muted-foreground">
 Any IMAP-capable mailbox (Fastmail, Zoho, on-prem Exchange,
 self-hosted). Username + password or app-specific token.
 </p>
 </div>

 <Button asChild variant={isConnected ? 'outline' : 'default'} className="w-full">
 <Link href="/settings/integrations/connect?provider=imap">
 {isConnected ? 'Add another IMAP' : 'Connect IMAP'}
 </Link>
 </Button>
 </article>
 );
}
