/**
 * /app/inbox — redirect helper to the canonical /app/inbox/extracted.
 *
 * The sidebar nav links to /app/inbox (parent) for brevity. We forward
 * to /app/inbox/extracted which is where the 14-column extracted-records
 * surface lives (TASK-093).
 */
import { redirect } from 'next/navigation';

export default function InboxIndexPage() {
  redirect('/inbox/extracted');
}
