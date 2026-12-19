/**
 * Locale configuration for DIORAMATES. The canonical list lives in `locales/locales.json` so the
 * renderer bundle and the Electron shell (CJS) read the same source. Adding a language means:
 *   1. add `locales/<id>/*.json` catalogs mirroring every English namespace;
 *   2. add one entry to `locales/locales.json` (id, native name, Intl tag, direction);
 *   3. run `npm run i18n:check` and `npm run i18n:report`.
 * No gameplay, engine, settings or shell code changes. Native names are always shown in their own
 * language (ภาษาไทย, English), never translated.
 */
import config from '../../locales/locales.json';

export interface LocaleDefinition {
  readonly id: string;
  /** Endonym shown in the language selector. */
  readonly nativeName: string;
  /** English name for diagnostics/Studio. */
  readonly englishName: string;
  /** BCP-47 tag handed to Intl formatters. */
  readonly intlLocale: string;
  readonly direction: 'ltr' | 'rtl';
}

export type LocaleId = string;

/** Display order in Settings: Thai first, then English (the default fallback). */
export const SUPPORTED_LOCALES: readonly LocaleDefinition[] = Object.freeze(
  (config.locales as LocaleDefinition[]).map((locale) => Object.freeze({ ...locale })),
);

export const DEFAULT_LOCALE: LocaleId = config.defaultLocale;
export const FALLBACK_LOCALE: LocaleId = config.fallbackLocale;
export const LOCALE_IDS: readonly LocaleId[] = Object.freeze(SUPPORTED_LOCALES.map((locale) => locale.id));

const canonical = (tag: unknown): string => String(tag ?? '').trim().replace(/_/g, '-').toLowerCase();

/** Match a preference tag to a supported locale: exact tag first, then same language. */
export function localeForTag(tag: unknown): LocaleId | null {
  const wanted = canonical(tag);
  if (!wanted) return null;
  const exact = SUPPORTED_LOCALES.find((locale) => locale.id.toLowerCase() === wanted);
  if (exact) return exact.id;
  const base = wanted.split('-')[0];
  const sameLanguage = SUPPORTED_LOCALES.find((locale) => locale.id.toLowerCase().split('-')[0] === base);
  return sameLanguage?.id ?? null;
}

export function localeDefinition(id: LocaleId | string): LocaleDefinition {
  return SUPPORTED_LOCALES.find((locale) => locale.id === id) ?? SUPPORTED_LOCALES.find((locale) => locale.id === DEFAULT_LOCALE)!;
}

/** The first preferred system language we support wins; otherwise English is the default. */
export function detectSystemLocale(languages?: readonly string[] | string | null): LocaleId {
  let prefs: readonly string[];
  if (typeof languages === 'string') prefs = [languages];
  else if (Array.isArray(languages)) prefs = languages;
  else if (typeof navigator !== 'undefined') {
    const nav = navigator as Navigator & { languages?: readonly string[] };
    prefs = nav.languages?.length ? nav.languages : nav.language ? [nav.language] : [];
  } else prefs = [];
  for (const tag of prefs) {
    const match = localeForTag(tag);
    if (match) return match;
  }
  return DEFAULT_LOCALE;
}

/**
 * Saved player preference (shell settings `language`) wins when it names a supported locale;
 * otherwise detect the system language on first launch. Thai systems get Thai, everything else
 * falls back to English.
 */
export function resolveInitialLocale(savedPreference: unknown, systemLanguages?: readonly string[] | string | null): LocaleId {
  return localeForTag(savedPreference) ?? detectSystemLocale(systemLanguages);
}
