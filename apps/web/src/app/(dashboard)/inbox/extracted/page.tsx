/**
 * /inbox/extracted — THE core UI surface (TASK-093).
 *
 * Server component shell that mounts the client InboxExtractedView,
 * itself responsible for filters, the 14-column table, bulk toolbar,
 * live updates and the deep-linked side panel.
 *
 * Providers come from (app)/layout.tsx via <AppShellProviders/>.
 *
 * Role-aware: Member sees confirmed-only. TODO(auth-handoff): read
 * workspace role from session and pass `restrictToConfirmed=true` when
 * role === 'workspace_member'.
 */
import type { Metadata } from 'next';
import { InboxExtractedView } from '@/features/inbox/components/InboxExtractedView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Inbox · Extracted records',
};

export default function InboxExtractedPage() {
  const restrictToConfirmed = false;

  return <InboxExtractedView restrictToConfirmed={restrictToConfirmed} />;
}
