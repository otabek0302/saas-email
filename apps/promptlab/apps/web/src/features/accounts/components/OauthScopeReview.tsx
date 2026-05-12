'use client';

/**
 * OAuth scope review (TASK-063).
 *
 * Shown after the provider is picked but BEFORE we redirect to the OAuth
 * authorize URL. Lets the buyer see exactly what we'll read on their
 * mailbox — Stripe-like trust-building step.
 */
import { Lock, ShieldCheck } from 'lucide-react';

import type { ConnectorProvider } from '../types';

interface OauthScopeReviewProps {
  provider: Exclude<ConnectorProvider, 'imap'>;
}

const SCOPES: Record<
  'gmail' | 'microsoft365',
  ReadonlyArray<{ scope: string; description: string }>
> = {
  gmail: [
    {
      scope: 'gmail.readonly',
      description:
        'Read your Gmail messages and metadata. We never modify, send, or delete mail.',
    },
    {
      scope: 'userinfo.email',
      description: 'Read your primary email address to identify the account.',
    },
  ],
  microsoft365: [
    {
      scope: 'Mail.Read',
      description:
        'Read your Outlook messages and metadata. We never modify, send, or delete mail.',
    },
    {
      scope: 'User.Read',
      description: 'Read your name and primary email to identify the account.',
    },
    {
      scope: 'offline_access',
      description:
        'Refresh tokens silently so syncs continue without re-prompting.',
    },
  ],
};

export function OauthScopeReview({ provider }: OauthScopeReviewProps) {
  const items = SCOPES[provider] ?? [];
  return (
    <section
      className="flex flex-col gap-4 rounded-xl border bg-card p-5"
      aria-label="Permissions review"
    >
      <header className="flex items-center gap-2 text-foreground">
        <ShieldCheck className="h-5 w-5 text-primary" aria-hidden />
        <h2 className="text-base font-semibold">Permissions PromptLab requests</h2>
      </header>

      <ul className="flex flex-col gap-3">
        {items.map((item) => (
          <li key={item.scope} className="flex items-start gap-3">
            <Lock
              className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
              aria-hidden
            />
            <div className="flex flex-col">
              <code className="font-mono text-xs text-foreground">
                {item.scope}
              </code>
              <p className="text-sm text-muted-foreground">{item.description}</p>
            </div>
          </li>
        ))}
      </ul>

      <p className="rounded-md border border-dashed border-muted-foreground/30 p-3 text-xs text-muted-foreground">
        Tokens are stored encrypted at rest. You can revoke access at any time
        from this screen or your provider&apos;s admin panel.
      </p>
    </section>
  );
}
