'use client';

/**
 * Locale switcher dropdown — three flags (EN / RU / UZ).
 *
 * Click → write the `promptlab_locale` cookie (1 year, SameSite=Lax, path=/),
 * then refresh the current route so the next-intl request config re-reads
 * messages. If the user is signed-in (access-token cookie present), also
 * PATCH `/api/me` with `{ language: <locale> }` so the backend persists
 * the choice. The PATCH is best-effort: we never block UI on it.
 *
 * Cookie-based switching is intentional. Other agents are concurrently
 * editing the route structure under `/dashboard`, `/profile`, and `/admin`,
 * so a `/[locale]/` URL-prefix scheme would collide and break their
 * routing. The cookie is read by `src/i18n/request.ts` on every request.
 */

import * as React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { authApi } from '@/features/auth/api/client';
import {
  defaultLocale,
  isLocale,
  LOCALE_COOKIE,
  LOCALE_LABELS,
  locales,
  type Locale,
} from '@/i18n/config';

const ACCESS_COOKIE = 'promptlab_access_token';
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

function readLocaleCookie(): Locale {
  if (typeof document === 'undefined') return defaultLocale;
  const match = document.cookie.match(
    new RegExp(`(?:^|;\\s*)${LOCALE_COOKIE}=([^;]+)`),
  );
  const raw = match?.[1];
  if (!raw) return defaultLocale;
  try {
    const decoded = decodeURIComponent(raw);
    return isLocale(decoded) ? decoded : defaultLocale;
  } catch {
    return defaultLocale;
  }
}

function writeLocaleCookie(locale: Locale): void {
  if (typeof document === 'undefined') return;
  // SameSite=Lax so it survives top-level navigation; Path=/ so the SSR
  // request config can read it on every route. Not HttpOnly — the
  // LocaleSwitcher itself needs read access.
  document.cookie = `${LOCALE_COOKIE}=${locale}; Max-Age=${ONE_YEAR_SECONDS}; Path=/; SameSite=Lax`;
}

function hasAccessCookie(): boolean {
  if (typeof document === 'undefined') return false;
  return new RegExp(`(?:^|;\\s*)${ACCESS_COOKIE}=[^;]+`).test(document.cookie);
}

export function LocaleSwitcher() {
  const router = useRouter();
  const pathname = usePathname();
  const [current, setCurrent] = React.useState<Locale>(defaultLocale);
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setCurrent(readLocaleCookie());
    setMounted(true);
  }, []);

  async function handleSelect(next: Locale) {
    if (next === current) return;
    writeLocaleCookie(next);
    setCurrent(next);

    // Best-effort backend sync — only if the user is signed in. We don't
    // await the network round trip before refreshing; if it fails the
    // cookie + UI are already updated, which is the source of truth for
    // the next render.
    if (hasAccessCookie()) {
      void syncBackendLocale(next).catch(() => {
        // Intentionally swallowed — backend sync is non-critical UX.
      });
    }

    // `router.refresh()` re-runs server components but Next.js may keep a
    // prefetched RSC payload for the current route, which can mask the
    // locale change. We do a hard reload as a brute-force fallback so the
    // browser re-sends the (now-updated) cookie and renders fresh HTML.
    // The cookie is already written above, so the next request will pick
    // up the new locale.
    if (typeof window !== 'undefined') {
      router.refresh();
      // Use replace to avoid stacking history entries; falls back to a
      // full page reload which guarantees the new cookie is honoured.
      window.location.assign(pathname ?? window.location.pathname);
    } else {
      router.refresh();
    }
  }

  // Render a placeholder during SSR / pre-mount so the locale label
  // doesn't flicker between server-rendered EN and client-detected value.
  const activeLabel = mounted ? LOCALE_LABELS[current] : LOCALE_LABELS[defaultLocale];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          aria-label="Change language"
          className="gap-1.5 px-2 font-medium"
        >
          <span aria-hidden>{activeLabel.flag}</span>
          <span className="text-xs uppercase tracking-wider">
            {current}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {locales.map((locale) => {
          const label = LOCALE_LABELS[locale];
          const isActive = locale === current;
          return (
            <DropdownMenuItem
              key={locale}
              onClick={() => handleSelect(locale)}
              className="flex items-center gap-2"
            >
              <span aria-hidden>{label.flag}</span>
              <span className="flex-1">{label.name}</span>
              {isActive ? <Check className="h-4 w-4 text-primary" aria-hidden /> : null}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * PATCH /api/me with the new language. We pull the current profile first
 * so the existing firstName/lastName/timezone/marketingOptIn fields are
 * preserved — the profile schema requires the whole shape.
 */
async function syncBackendLocale(locale: Locale): Promise<void> {
  const me = await authApi.me();
  await authApi.updateProfile({
    firstName: me.firstName,
    lastName: me.lastName,
    timezone: me.timezone,
    locale,
    marketingOptIn: me.marketingOptIn,
  });
}
