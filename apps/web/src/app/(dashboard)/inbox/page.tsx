/**
 * /inbox — redirect helper to the canonical /inbox/extracted.
 *
 * The sidebar nav links to /inbox (parent) for brevity. We forward
 * to /inbox/extracted which is where the 14-column extracted-records
 * surface lives (TASK-093).
 */
import { redirect } from 'next/navigation';

export default function InboxIndexPage() {
  redirect('/inbox/extracted');
}
