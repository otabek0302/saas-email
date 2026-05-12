'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';

const STORAGE_KEY = 'plab.cookie.consent';

type ConsentValue = 'accepted' | 'rejected' | null;

const readConsent = (): ConsentValue => {
  if (typeof window === 'undefined') return null;
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === 'accepted' || value === 'rejected' ? value : null;
  } catch {
    return null;
  }
};

const writeConsent = (value: 'accepted' | 'rejected') => {
  try {
    window.localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // localStorage may be unavailable (private browsing). Banner stays
    // closed for the session — that's acceptable: no analytics fire
    // until consent is granted.
  }
};

/**
 * GDPR cookie banner.
 *
 * Acceptance (TASK-140): "Cookie banner (GDPR-compliant; basic
 * accept/reject)". Renders only when no prior consent is stored. Choice
 * persists in localStorage and is read at every page load.
 *
 * The actual analytics scripts read consent via the same key and skip
 * loading when value is 'rejected' or null. Owned by /features
 * tracking task — banner just persists the choice.
 */
export function CookieBanner() {
  const [consent, setConsent] = React.useState<ConsentValue>(null);
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
    setConsent(readConsent());
  }, []);

  if (!mounted || consent !== null) return null;

  const set = (value: 'accepted' | 'rejected') => {
    writeConsent(value);
    setConsent(value);
  };

  return (
    <div
      role="dialog"
      aria-label="Cookie consent"
      className="fixed inset-x-0 bottom-0 z-50 border-t bg-card/95 backdrop-blur"
    >
      <div className="container mx-auto flex max-w-5xl flex-col gap-3 px-4 py-4 text-sm sm:flex-row sm:items-center sm:justify-between lg:px-8">
        <p className="text-muted-foreground">
          We use a small set of strictly-necessary cookies for sign-in and
          a single analytics cookie to understand which pages help people.
          You can reject analytics — the product still works.
        </p>
        <div className="flex shrink-0 gap-2">
          <Button size="sm" variant="ghost" onClick={() => set('rejected')}>
            Reject analytics
          </Button>
          <Button size="sm" onClick={() => set('accepted')}>
            Accept all
          </Button>
        </div>
      </div>
    </div>
  );
}
