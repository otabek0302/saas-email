'use client';

/**
 * Connected-account row (TASK-063).
 *
 * Renders the "Connected as user@example.com · Last sync 2 min ago"
 * affordance from worker spec §3 verbatim. Used in the integrations list
 * for each currently-connected account.
 */
import Link from 'next/link';
import { formatDistanceToNow, parseISO } from 'date-fns';
import { ChevronRight, Mail, Building, Server } from 'lucide-react';

import { cn } from '@/shared/lib/utils';
import type { ConnectorProvider, EmailAccount } from '../types';

import { AccountStatusBadge } from './AccountStatusBadge';

interface AccountRowProps {
 account: EmailAccount;
 className?: string;
}

const PROVIDER_META: Record<
 ConnectorProvider,
 { label: string; icon: typeof Mail; tone: string }
> = {
 gmail: { label: 'Gmail', icon: Mail, tone: 'text-[#EA4335]' },
 microsoft365: { label: 'Microsoft 365', icon: Building, tone: 'text-[#0078D4]' },
 imap: { label: 'IMAP', icon: Server, tone: 'text-foreground' },
};

const DEFAULT_META = {
 label: 'Unknown',
 icon: Server,
 tone: 'text-muted-foreground',
} as const;

export function AccountRow({ account, className }: AccountRowProps) {
 const meta = PROVIDER_META[account.provider] ?? DEFAULT_META;
 const Icon = meta.icon;
 const syncLabel = account.last_sync_at
 ? `Last sync ${formatDistanceToNow(parseISO(account.last_sync_at), { addSuffix: true })}`
 : 'Never synced yet';

 return (
 <Link
 href={`/settings/integrations/${account.id}`}
 className={cn(
 'flex items-center gap-4 rounded-lg border bg-card p-4 transition hover:border-primary/40 hover:focus:outline-none focus-visible:ring-2 focus-visible:ring-ring',
 className,
 )}
 >
 <span
 className={cn(
 'flex h-10 w-10 items-center justify-center rounded-lg bg-muted',
 meta.tone,
 )}
 aria-hidden
 >
 <Icon className="h-5 w-5" />
 </span>

 <div className="flex flex-1 flex-col gap-0.5">
 <p className="text-sm font-medium text-foreground">
 Connected as <span className="font-mono">{account.email}</span>
 </p>
 <p className="text-xs text-muted-foreground">
 {meta.label} · {syncLabel}
 </p>
 </div>

 <AccountStatusBadge status={account.status} />
 <ChevronRight aria-hidden className="h-4 w-4 text-muted-foreground" />
 </Link>
 );
}
