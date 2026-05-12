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
 <article className="flex flex-col gap-4 rounded-xl border bg-card p-5 transition">
 <header className="flex items-start justify-between gap-3">
 <span
 aria-hidden
 className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0078D4]/10 text-[#0078D4]"
 >
 <Building className="h-5 w-5" />
 </span>
 {isConnected ? (
 <span className="rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-success">
 Connected
 </span>
 ) : null}
 </header>

 <div className="flex flex-col gap-1">
 <h3 className="text-base font-semibold text-foreground">Microsoft 365</h3>
 <p className="text-sm text-muted-foreground">
 Outlook, Exchange Online, and Office 365 mailboxes. Microsoft Graph
 API with Mail.Read scope.
 </p>
 </div>

 <Button asChild variant={isConnected ? 'outline' : 'default'} className="w-full">
 <Link href="/settings/integrations/connect?provider=microsoft365">
 {isConnected ? 'Add another Microsoft 365' : 'Connect Microsoft 365'}
 </Link>
 </Button>
 </article>
 );
}
