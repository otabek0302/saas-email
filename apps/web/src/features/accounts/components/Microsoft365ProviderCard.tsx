'use client';

/**
 * Microsoft 365 provider card (TASK-063).
 *
 * Self-contained per worker spec §3 HARD CONTRACT.
 */
import Link from 'next/link';
import { Building } from 'lucide-react';

import { Button } from '@/components/ui/button';

interface Microsoft365ProviderCardProps {
 isConnected?: boolean;
}

export function Microsoft365ProviderCard({
 isConnected = false,
}: Microsoft365ProviderCardProps) {
 return (
 <article className="flex flex-col gap-3 rounded-lg border bg-card p-4">
 <header className="flex items-start justify-between gap-3">
 <span
 aria-hidden
 className="flex h-8 w-8 items-center justify-center rounded-md border text-muted-foreground"
 >
 <Building className="h-4 w-4" />
 </span>
 {isConnected ? (
 <span className="inline-flex items-center gap-1 text-[11px] font-medium text-success">
 <span className="h-1.5 w-1.5 rounded-full bg-success" /> Connected
 </span>
 ) : null}
 </header>

 <div className="flex flex-col gap-0.5">
 <h3 className="text-sm font-semibold text-foreground">Microsoft 365</h3>
 <p className="text-xs text-muted-foreground">
 Outlook, Exchange Online, Office 365. Microsoft Graph Mail.Read.
 </p>
 </div>

 <Button asChild variant={isConnected ? 'outline' : 'default'} size="sm" className="w-full">
 <Link href="/integrations/connect?provider=microsoft365">
 {isConnected ? 'Add another Microsoft 365' : 'Connect Microsoft 365'}
 </Link>
 </Button>
 </article>
 );
}
