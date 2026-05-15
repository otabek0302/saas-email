/**
 * i18n configuration — supported locales for the PromptLab web app.
 *
 * EN is the primary locale and the fallback when the cookie is missing,
 * malformed, or carries an unknown value. RU + UZ are the supported
 * additional locales (Uzbek uses Latin script, not Cyrillic).
 *
 * Routing is intentionally NOT prefixed with `/[locale]/`. The choice
 * is persisted in the `promptlab_locale` cookie so it does not conflict
 * with the route structure other agents are concurrently editing.
 */

export const locales = ['en', 'ru', 'uz'] as const;

export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = 'en';

export const LOCALE_COOKIE = 'promptlab_locale';

export const LOCALE_LABELS: Record<Locale, { name: string; flag: string }> = {
  en: { name: 'English', flag: '🇬🇧' },
  ru: { name: 'Русский', flag: '🇷🇺' },
  uz: { name: 'O‘zbekcha', flag: '🇺🇿' },
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (locales as readonly string[]).includes(value);
}
