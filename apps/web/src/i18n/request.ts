/**
 * next-intl server-side request config.
 *
 * Reads the chosen locale from the `promptlab_locale` cookie (set by the
 * LocaleSwitcher client component). Falls back to {@link defaultLocale}
 * when the cookie is missing or carries an unsupported value.
 *
 * Message JSONs live in `apps/web/messages/<locale>.json` and are imported
 * dynamically so unused locales are not bundled into every request.
 */

import { cookies } from 'next/headers';
import { getRequestConfig } from 'next-intl/server';
import { defaultLocale, isLocale, LOCALE_COOKIE, type Locale } from './config';

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const cookieValue = cookieStore.get(LOCALE_COOKIE)?.value;
  const locale: Locale = isLocale(cookieValue) ? cookieValue : defaultLocale;

  const messages = (await import(`../../messages/${locale}.json`)).default;

  return {
    locale,
    messages,
  };
});
