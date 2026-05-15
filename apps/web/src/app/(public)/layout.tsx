import * as React from 'react';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages } from 'next-intl/server';
import { AppShellProviders } from '@/shared/components/app-shell-providers';
import { PublicHeader } from '@/features/marketing/components/PublicHeader';
import { LocaleSwitcher } from '@/shared/components/locale-switcher';

/**
 * Force every public route to render dynamically. Without this Next.js
 * may statically prerender marketing pages at build time, snapshotting
 * the default (EN) locale and ignoring the `promptlab_locale` cookie at
 * request time. With `force-dynamic` the layout (and all child pages)
 * are rendered on every request, so `getLocale()` actually reads the
 * cookie and the LocaleSwitcher can flip languages.
 */
export const dynamic = 'force-dynamic';

/**
 * Public shell.
 *
 * The {@link PublicHeader} is a client component that auto-hides itself
 * on auth routes (/signin, /signup, /forgot-password, /reset-password,
 * /verify-email, /invite/*). Marketing pages mount their own Footer
 * inside page.tsx so we don't duplicate the chrome here.
 *
 * The {@link LocaleSwitcher} is pinned to the top-right of the viewport
 * so it stays visible even on auth routes (where {@link PublicHeader}
 * intentionally renders nothing). It writes the `promptlab_locale`
 * cookie and triggers a `router.refresh()` so the next-intl request
 * config picks up the new locale.
 */
export default async function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getLocale();
  const messages = await getMessages();

  return (
    <AppShellProviders>
      <NextIntlClientProvider locale={locale} messages={messages}>
        <div className="flex min-h-screen flex-col bg-background">
          <PublicHeader />
          <div className="pointer-events-none fixed right-4 top-3 z-50 flex items-center gap-2">
            <div className="pointer-events-auto">
              <LocaleSwitcher />
            </div>
          </div>
          <main className="flex-1">{children}</main>
        </div>
      </NextIntlClientProvider>
    </AppShellProviders>
  );
}
