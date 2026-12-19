/**
 * Public localization API for DIORAMATES runtime code (desktop player, desktop host page).
 *
 * Pure, offline and synchronous: catalogs are bundled JSON, the default locale is English, no
 * initialization is needed before pure view-model helpers call t(). Language changes emit a
 * synchronous notification so visible UI can re-render copy in place without touching the world,
 * save, renderer, physics or simulation.
 */
import { LocalizationService, type LocalizationDiagnostic, type LocalizationDiagnosticReason, type MessageParams, type MessageParamValue, type ResolvedMessage } from './core.ts';
import { BUNDLED_MESSAGES } from './catalogs.ts';
import {
  DEFAULT_LOCALE, FALLBACK_LOCALE, LOCALE_IDS, SUPPORTED_LOCALES, detectSystemLocale, localeDefinition, localeForTag, resolveInitialLocale, type LocaleDefinition, type LocaleId,
} from './locales.ts';
import type { TranslationKey } from './keys.generated.ts';

export type { TranslationKey } from './keys.generated.ts';
export type { LocaleDefinition, LocaleId } from './locales.ts';
export type { LocalizationDiagnostic, LocalizationDiagnosticReason, MessageParams, MessageParamValue, ResolvedMessage } from './core.ts';
export {
  DEFAULT_LOCALE, FALLBACK_LOCALE, LOCALE_IDS, SUPPORTED_LOCALES, detectSystemLocale, localeDefinition, localeForTag, resolveInitialLocale,
};

const IS_DEV = (() => {
  try {
    return Boolean((import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV);
  } catch {
    return false;
  }
})();

/** The application-wide service. Tests may construct their own LocalizationService for isolation. */
export const localization = new LocalizationService({
  defaultLocale: DEFAULT_LOCALE,
  supportedLocales: LOCALE_IDS,
  messages: BUNDLED_MESSAGES,
  debug: IS_DEV,
});

/** Translate a semantic key with named parameters and ICU plural/select branches. */
export function t(key: TranslationKey, params: MessageParams = {}, locale?: LocaleId): string {
  return localization.translate(key, params, locale);
}

export function getLocale(): LocaleId {
  return localization.locale as LocaleId;
}

/**
 * Activate a locale immediately. Unknown tags fall back to English; an unsupported/empty value
 * resolves to the default rather than throwing. Listeners fire synchronously once per change.
 */
export function setLocale(tag: string | null | undefined): LocaleId {
  return localization.setLocale(tag) as LocaleId;
}

/** Subscribe to language switches for reactive copy updates. Returns an unsubscribe function. */
export function subscribeLocale(listener: (locale: LocaleId) => void): () => void {
  return localization.subscribe((locale) => listener(locale as LocaleId));
}

/** Current locale's endonym (ภาษาไทย / English), or another supported locale's endonym. */
export function localeNativeName(locale: LocaleId | string = getLocale()): string {
  return localeDefinition(locale).nativeName;
}

export function localeDirection(locale: LocaleId | string = getLocale()): 'ltr' | 'rtl' {
  return localeDefinition(locale).direction;
}

export function formatNumber(value: number, options: Intl.NumberFormatOptions = {}): string {
  return localization.formatNumber(value, options);
}

export function formatCompactNumber(value: number): string {
  return localization.formatCompactNumber(value);
}

/** Format a fraction as a localised percentage (0.55 → 55%). */
export function formatPercent(fraction: number, digits = 0): string {
  return localization.formatPercent(fraction, digits);
}

export function formatCurrency(amount: number, currency: string, options: Intl.NumberFormatOptions = {}): string {
  return localization.formatCurrency(amount, currency, options);
}

export function formatList(items: readonly string[], options: Intl.ListFormatOptions = {}): string {
  return localization.formatList(items, options);
}

export function formatDuration(seconds: number, style: 'compact' | 'long' = 'compact'): string {
  return localization.formatDuration(seconds, style);
}

export function formatTime(value: Date | number, options: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' }): string {
  return localization.formatTime(value, options);
}

export function formatDate(value: Date | number, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }): string {
  return localization.formatDate(value, options);
}

export function formatDateTime(value: Date | number, options: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' }): string {
  return localization.formatDateTime(value, options);
}

/** Today, 9:12 AM / Yesterday, 9:12 AM / Dec 3 — localised, never built from concatenated translated fragments. */
export function formatRelativeDay(value: Date | number, now: Date | number = Date.now()): string {
  return localization.formatRelativeDay(value, now);
}

export type ResourceId = 'dew' | 'stardust' | 'ticket' | 'wish';

/**
 * Localised resource counter sentence (number + unit, including plural agreement). For compact
 * labels pass `{compact:true}` (e.g. 12.3k dew); full precision uses locale group separators.
 */
export function formatResource(amount: number, resource: ResourceId, options: { compact?: boolean } = {}): string {
  return localization.formatResource(amount, resource, options);
}

/** Developer/diagnostic helpers (never rendered to players). */
export function getLocalizationDiagnostics(): LocalizationDiagnostic[] {
  return localization.getDiagnostics();
}

export function clearLocalizationDiagnostics(): void {
  localization.clearDiagnostics();
}

export function localizationCacheStats(): { parsed: number; rendered: number; diagnostics: number } {
  return localization.cacheStats();
}

export function isSupportedLocale(tag: unknown): tag is LocaleId {
  return localeForTag(tag) !== null;
}

export function getLocaleDefinition(locale: LocaleId | string = getLocale()): LocaleDefinition {
  return localeDefinition(locale);
}

/** Re-exported for tests that want an isolated engine with synthetic catalogs. */
export { LocalizationService } from './core.ts';
