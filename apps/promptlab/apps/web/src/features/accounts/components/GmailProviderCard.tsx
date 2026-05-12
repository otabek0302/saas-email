'use client';

/**
 * Gmail provider card (TASK-063).
 *
 * Self-contained per worker spec §3 HARD CONTRACT: provider cards are NOT
 * iterated from a static list. Visual pattern follows Attio / Reevo / Spiro.
 */
import Link from 'next/link';
import { Mail } from 'lucide-react';

import { Button } from '@/components/ui/button';

interface GmailProviderCardProps {
 isConnected?: boolean;
}

export function GmailProviderCard({ isConnected = false }: GmailProviderCardProps) {
 return (
 <article className="flex flex-col gap-4 rounded-xl border bg-card p-5 transition">
 <header className="flex items-start justify-between gap-3">
 <span
 aria-hidden
 className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#EA4335]/10 text-[#EA4335]"
 >
 <Mail className="h-5 w-5" />
 </span>
 {isConnected ? (
 <span className="rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-success">
 Connected
 </span>
 ) : null}
 </header>

 <div className="flex flex-col gap-1">
 <h3 className="text-base font-semibold text-foreground">Gmail</h3>
 <p className="text-sm text-muted-foreground">
 Google Workspace and personal Gmail accounts. OAuth 2.0 with
 read-only Gmail scope.
 </p>
 </div>

 <Button asChild variant={isConnected ? 'outline' : 'default'} className="w-full">
 <Link href="/settings/integrations/connect?provider=gmail">
 {isConnected ? 'Add another Gmail' : 'Connect Gmail'}
 </Link>
 </Button>
 </article>
 );
}
