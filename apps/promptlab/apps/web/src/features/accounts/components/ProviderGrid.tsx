'use client';

/**
 * Provider grid wrapper (TASK-063).
 *
 * Hosts the 3 dedicated provider cards (Gmail / Microsoft 365 / IMAP).
 * No `.map()` over a providers array — each card is explicit per worker
 * spec §3 HARD CONTRACT.
 */
import type { EmailAccount } from '../types';

import { GmailProviderCard } from './GmailProviderCard';
import { ImapProviderCard } from './ImapProviderCard';
import { Microsoft365ProviderCard } from './Microsoft365ProviderCard';

interface ProviderGridProps {
  accounts: ReadonlyArray<EmailAccount>;
}

export function ProviderGrid({ accounts }: ProviderGridProps) {
  const hasGmail = accounts.some((a) => a.provider === 'gmail');
  const hasMicrosoft = accounts.some((a) => a.provider === 'microsoft365');
  const hasImap = accounts.some((a) => a.provider === 'imap');

  return (
    <section
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
      aria-label="Email providers"
    >
      <GmailProviderCard isConnected={hasGmail} />
      <Microsoft365ProviderCard isConnected={hasMicrosoft} />
      <ImapProviderCard isConnected={hasImap} />
    </section>
  );
}
