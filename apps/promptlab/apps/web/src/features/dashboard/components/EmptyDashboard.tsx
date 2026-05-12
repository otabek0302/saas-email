/**
 * EmptyDashboard — large "connect a mailbox" CTA shown on a fresh workspace.
 *
 * Worker spec §6 (TASK-095): "Empty state on fresh workspace: large
 * 'Connect a mailbox to start extracting' CTA". Distinct from the
 * inbox empty state because it owns the whole viewport, not just one
 * card.
 */
import Link from 'next/link';
import { Mailbox, Sparkles, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function EmptyDashboard() {
  return (
    <section
      aria-label="Get started"
      className="flex flex-col items-center gap-6 rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center"
    >
      <div className="rounded-full bg-primary/10 p-4 text-primary">
        <Mailbox className="h-8 w-8" aria-hidden />
      </div>
      <div className="space-y-2">
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">
          Connect a mailbox to start extracting
        </h2>
        <p className="mx-auto max-w-md text-sm text-muted-foreground">
          PromptLab reads every supplier email and turns it into a clean,
          14-column procurement record — ready to review, confirm and export.
        </p>
      </div>
      <Button asChild size="lg">
        <Link href="/settings/integrations">Connect mailbox</Link>
      </Button>
      <ul className="grid grid-cols-1 gap-3 text-xs text-muted-foreground sm:grid-cols-2">
        <li className="flex items-start gap-2 rounded-md bg-muted/40 p-3 text-left">
          <Sparkles className="mt-0.5 h-4 w-4 text-primary" aria-hidden />
          <span>
            <strong className="block text-foreground">AI extraction</strong>
            14 procurement fields per email, with per-field confidence.
          </span>
        </li>
        <li className="flex items-start gap-2 rounded-md bg-muted/40 p-3 text-left">
          <Zap className="mt-0.5 h-4 w-4 text-primary" aria-hidden />
          <span>
            <strong className="block text-foreground">Live ingestion</strong>
            New emails surface in the inbox within minutes of arrival.
          </span>
        </li>
      </ul>
    </section>
  );
}
