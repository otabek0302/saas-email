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
 <article className="flex flex-col gap-3 rounded-lg border bg-card p-4">
 <header className="flex items-start justify-between gap-3">
 <span
 aria-hidden
 className="flex h-8 w-8 items-center justify-center rounded-md border text-muted-foreground"
 >
 <Mail className="h-4 w-4" />
 </span>
 {isConnected ? (
 <span className="inline-flex items-center gap-1 text-[11px] font-medium text-success">
 <span className="h-1.5 w-1.5 rounded-full bg-success" /> Connected
 </span>
 ) : null}
 </header>

 <div className="flex flex-col gap-0.5">
 <h3 className="text-sm font-semibold text-foreground">Gmail</h3>
 <p className="text-xs text-muted-foreground">
 Google Workspace and personal Gmail. OAuth 2.0 read-only scope.
 </p>
 </div>

 <Button asChild variant={isConnected ? 'outline' : 'default'} size="sm" className="w-full">
 <Link href="/integrations/connect?provider=gmail">
 {isConnected ? 'Add another Gmail' : 'Connect Gmail'}
 </Link>
 </Button>
 </article>
 );
}
