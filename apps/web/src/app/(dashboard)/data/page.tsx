/**
 * /data — generic email data view (replaces the procurement-specific
 * /inbox/extracted surface for the post-pivot product).
 *
 * Server component shell: mounts the client DataView, which owns
 * filters, table, selection, and the side-panel detail Sheet.
 */
import type { Metadata } from 'next';
import { DataView } from '@/features/data/components/DataView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Data · PromptLab',
};

export default function DataPage() {
  return <DataView />;
}
