'use client';

/**
 * Multi-step connect wizard (TASK-063).
 *
 * Worker spec §3 step order:
 *   provider selector → OAuth (Gmail/MS) or IMAP form → scope review →
 *   BACKFILL_WINDOW picker (30/90/180) → READY
 *
 * Since the provider is normally chosen on the previous screen (Provider
 * grid card → /integrations/connect?provider=X), this component
 * accepts the provider as a prop and starts at the "configure" step.
 */
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';

import { Button } from '@/components/ui/button';

import { useConnectImap, useConnectOAuth } from '../hooks/use-accounts';
import type {
  BackfillWindow,
  ConnectorProvider,
  ImapConnectInput,
} from '../types';

import { BackfillWindowPicker } from './BackfillWindowPicker';
import { ImapForm } from './ImapForm';
import { OauthScopeReview } from './OauthScopeReview';

interface ConnectFlowProps {
  provider: ConnectorProvider;
}

type Step = 'review' | 'backfill' | 'submit' | 'done';

export function ConnectFlow({ provider }: ConnectFlowProps) {
  const router = useRouter();
  const qc = useQueryClient();
  const [step, setStep] = React.useState<Step>('review');
  const [backfill, setBackfill] = React.useState<BackfillWindow>(90);
  const [serverError, setServerError] = React.useState<string | null>(null);

  const oauth = useConnectOAuth();
  const imap = useConnectImap();

  const handleOauthLaunch = async () => {
    if (provider !== 'gmail' && provider !== 'microsoft365') return;
    setServerError(null);
    try {
      const authorizeUrl = await oauth.mutateAsync({
        provider,
        backfill_window: backfill,
      });
      // Mock-mode authorize URLs are same-origin (e.g.
      // `/integrations?mock_oauth=gmail`). Real provider URLs
      // (https://accounts.google…) are handled by `redirectToAuthorize`
      // inside the hook — the page is gone before we reach here.
      if (typeof authorizeUrl === 'string' && authorizeUrl.startsWith('/')) {
        await qc.invalidateQueries({ queryKey: ['accounts'] });
        // Read the newly-appended account from the mock store so we can
        // route the user to its detail page. The mock OAuth helper
        // appends one account on every call.
        const { listAccounts } = await import('../api/client');
        const all = await listAccounts();
        const justAdded = all
          .filter((a) => a.provider === provider)
          .sort(
            (a, b) =>
              Date.parse(b.created_at) - Date.parse(a.created_at),
          )[0];
        setStep('done');
        setTimeout(
          () =>
            router.push(
              justAdded ? `/integrations/${justAdded.id}` : '/integrations',
            ),
          1200,
        );
      }
    } catch (e) {
      setServerError((e as Error).message ?? 'OAuth launch failed');
    }
  };

  const handleImapSubmit = async (input: ImapConnectInput) => {
    setServerError(null);
    try {
      const account = await imap.mutateAsync(input);
      setStep('done');
      // After the backfill kick-off, route to the new account detail page.
      setTimeout(() => router.push(`/integrations/${account.id}`), 800);
    } catch (e) {
      setServerError((e as Error).message ?? 'Could not connect mailbox');
    }
  };

  const providerLabel = (() => {
    if (provider === 'gmail') return 'Gmail';
    if (provider === 'microsoft365') return 'Microsoft 365';
    return 'IMAP mailbox';
  })();

  return (
    <section className="flex flex-col gap-6">
      <header className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
            Connect {providerLabel}
          </p>
          <h1 className="text-2xl font-semibold text-foreground">
            {step === 'done' ? 'Connection initiated' : `Step ${stepNumber(step)} of 2`}
          </h1>
        </div>
        <Button asChild variant="ghost" size="sm">
          <a href="/integrations">
            <ArrowLeft className="h-4 w-4" /> Cancel
          </a>
        </Button>
      </header>

      {step === 'review' ? (
        <>
          {provider === 'imap' ? (
            <section className="rounded-xl border bg-card p-5">
              <h2 className="text-base font-semibold text-foreground">
                IMAP credentials
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                We&apos;ll use these read-only credentials to fetch and parse
                supplier mail. Encrypted at rest with envelope encryption.
              </p>
            </section>
          ) : (
            <OauthScopeReview provider={provider} />
          )}

          <Button
            type="button"
            onClick={() => setStep('backfill')}
            className="self-start"
          >
            Continue
          </Button>
        </>
      ) : null}

      {step === 'backfill' ? (
        <>
          <BackfillWindowPicker value={backfill} onChange={setBackfill} />

          {provider === 'imap' ? (
            <ImapForm
              backfillWindow={backfill}
              onSubmit={handleImapSubmit}
              isSubmitting={imap.isPending}
              serverError={serverError}
            />
          ) : (
            <div className="flex flex-col gap-3">
              {serverError ? (
                <p className="text-xs text-destructive" role="alert">
                  {serverError}
                </p>
              ) : null}
              <Button
                type="button"
                onClick={handleOauthLaunch}
                disabled={oauth.isPending}
                className="self-start"
              >
                {oauth.isPending ? 'Redirecting…' : `Authorize with ${providerLabel}`}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setStep('review')}
                className="self-start"
              >
                ← Review permissions
              </Button>
            </div>
          )}
        </>
      ) : null}

      {step === 'done' ? (
        <section className="flex flex-col items-center gap-3 rounded-xl border bg-card p-8 text-center">
          <CheckCircle2 className="h-10 w-10 text-success" aria-hidden />
          <h2 className="text-lg font-semibold text-foreground">
            Mailbox connected — backfill started
          </h2>
          <p className="max-w-md text-sm text-muted-foreground">
            We&apos;re fetching the last {backfill} days of mail and parsing
            them in the background. You can track progress on the account
            page.
          </p>
        </section>
      ) : null}
    </section>
  );
}

function stepNumber(step: Step): number {
  if (step === 'review') return 1;
  if (step === 'backfill') return 2;
  return 2;
}
