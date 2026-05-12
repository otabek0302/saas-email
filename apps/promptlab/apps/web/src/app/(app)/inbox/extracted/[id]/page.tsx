/**
 * /inbox/extracted/:id — deep-link to a record's side panel (TASK-094).
 *
 * Redirects to `/inbox/extracted?selected=:id` so the index page renders
 * the list + side panel as a single integrated view. This keeps the
 * panel a sibling of the table (no UI duplication) while still allowing
 * direct, shareable URLs to a specific record.
 *
 * NOTE: We deliberately avoid a parallel/intercepting-route variant here.
 * Both UX choices were considered; redirect → query-param is the simplest
 * shape that satisfies "deep-linkable" and "click-away-to-close" without
 * fighting the Next.js router cache.
 */
import { redirect } from 'next/navigation';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function RecordDetailDeepLinkPage({ params }: PageProps) {
  const { id } = await params;
  redirect(`/inbox/extracted?selected=${encodeURIComponent(id)}`);
}
