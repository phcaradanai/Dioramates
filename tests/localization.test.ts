/**
 * Localization engine + bundled catalog contract (lead-owned).
 *
 * Node/Vitest-native: no Electron, no browser, no network. Proves Thai and English resolution,
 * reactive switching, first-launch preference detection, fallback safety, named interpolation,
 * locale-aware pluralization, number/currency/resource/date/duration formatting, Unicode/String
 * handling and save-data independence. Real-renderer visual verification lives in the Electron
 * evidence report; this file is the pure contract.
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  LocalizationService, SUPPORTED_LOCALES, clearLocalizationDiagnostics, detectSystemLocale, formatCompactNumber, formatCurrency, formatDate, formatDateTime,
  formatDuration, formatList, formatNumber, formatPercent, formatRelativeDay, formatResource, formatTime, getLocale, getLocalizationDiagnostics,
  localizationCacheStats, localeNativeName, resolveInitialLocale, setLocale, subscribeLocale, t, type TranslationKey,
} from '../src/i18n/index.ts';
import { SAFE_FALLBACKS, messageBranchSkeleton, messageParameterNames, normalizeLocaleTag, parseMessage } from '../src/i18n/core.ts';
import { newSave, parseSave } from '../src/core/economy.ts';
import { loadContent } from './helpers.ts';

const EN = 'en-US';
const TH = 'th-TH';
const reset = (): void => {
  setLocale(EN);
  clearLocalizationDiagnostics();
};

afterEach(() => reset());

describe('locale configuration and preference resolution', () => {
  it('lists Thai and English with native endonyms in display order', () => {
    expect(SUPPORTED_LOCALES.map((l) => l.id)).toEqual(['th-TH', 'en-US']);
    expect(SUPPORTED_LOCALES.map((l) => l.nativeName)).toEqual(['ภาษาไทย', 'English']);
    expect(localeNativeName('th-TH')).toBe('ภาษาไทย');
    expect(localeNativeName('en-US')).toBe('English');
  });

  it('detects Thai systems as Thai and defaults everything else to English', () => {
    expect(detectSystemLocale(['th-TH', 'en-US'])).toBe('th-TH');
    expect(detectSystemLocale(['th'])).toBe('th-TH');
    expect(detectSystemLocale('th_TH')).toBe('th-TH');
    expect(detectSystemLocale(['en-GB', 'th-TH'])).toBe('en-US');
    expect(detectSystemLocale(['fr-FR', 'de-DE'])).toBe('en-US');
    expect(detectSystemLocale([])).toBe('en-US');
  });

  it('saved preference wins over the system; invalid preferences fall back to system detection', () => {
    expect(resolveInitialLocale('th-TH', ['en-US'])).toBe('th-TH');
    expect(resolveInitialLocale('en-US', ['th-TH'])).toBe('en-US');
    expect(resolveInitialLocale('th', ['en-US'])).toBe('th-TH');
    expect(resolveInitialLocale('fr-FR', ['th-TH'])).toBe('th-TH');
    expect(resolveInitialLocale(undefined, ['en-US'])).toBe('en-US');
    expect(resolveInitialLocale(null, ['th-TH'])).toBe('th-TH');
    expect(resolveInitialLocale({ language: 'th-TH' }, ['en-US'])).toBe('en-US');
  });

  it('normalises BCP-47-ish tags without depending on casing or underscores', () => {
    expect(normalizeLocaleTag('TH_th')).toBe('th-th');
    expect(normalizeLocaleTag(' en-US ')).toBe('en-us');
  });
});

describe('Thai and English catalog resolution', () => {
  it('resolves English by default before any init call', () => {
    expect(getLocale()).toBe(EN);
    expect(t('resource.dew.name')).toBe('Dewdrop');
    expect(t('format.duration.compact.hours_minutes', { hours: 1, minutes: '05' })).toBe('1h 05m');
  });

  it('resolves Thai with real UTF-8 text for the same semantic keys', () => {
    const active = setLocale(TH);
    expect(active).toBe(TH);
    expect(getLocale()).toBe(TH);
    expect(t('resource.dew.name')).toBe('หยาดน้ำค้าง');
    expect(t('resource.stardust.amount', { amount: 25 })).toBe('25 ฝุ่นดาว');
    expect(t('format.duration.compact.hours_minutes', { hours: 1, minutes: '05' })).toBe('1 ชม. 05 น.');
    expect(t('format.relative.today', { time: '09:12' })).toBe('วันนี้ 09:12');
    // No missing key, no raw dotted identifiers, no square placeholder glyphs.
    expect(t('resource.dew.name')).not.toContain('resource.');
    expect(t('resource.dew.name')).not.toContain('□');
    expect(getLocalizationDiagnostics()).toEqual([]);
  });

  it('switches reactively: subscribers run once per real change, can unsubscribe, and switching back is immediate', () => {
    const seen: string[] = [];
    const off = subscribeLocale((locale) => seen.push(locale));
    expect(setLocale(TH)).toBe(TH);
    expect(t('format.rate.per_minute', { rate: '8.4' })).toBe('+8.4/นาที');
    expect(setLocale(TH)).toBe(TH); // no-op: no second notification
    expect(setLocale(EN)).toBe(EN);
    expect(t('format.rate.per_minute', { rate: '8.4' })).toBe('+8.4/min');
    expect(seen).toEqual([TH, EN]);
    off();
    setLocale(TH);
    expect(seen).toEqual([TH, EN]); // unsubscribed
  });

  it('treats unknown active tags as the safe English default instead of throwing', () => {
    setLocale(TH);
    expect(setLocale('fr-FR')).toBe(EN);
    expect(setLocale(undefined)).toBe(EN);
    expect(getLocale()).toBe(EN);
  });

  it('looks up an explicit locale without depending on the active one', () => {
    setLocale(EN);
    expect(t('resource.stardust.name', {}, TH)).toBe('ฝุ่นดาว');
    expect(t('resource.stardust.name', {}, EN)).toBe('Stardust');
    expect(getLocale()).toBe(EN);
  });
});

describe('fallback chains and missing-translation diagnostics', () => {
  const service = () =>
    new LocalizationService({
      defaultLocale: EN,
      supportedLocales: [TH, EN],
      messages: {
        [EN]: {
          'ui.present.enOnly': 'English fallback text',
          'ui.present.both': '{name} has {count, plural, one {# petal} other {# petals}}',
          'ui.present.thaiOnly': 'This is only in English',
          'ui.broken': '{count, plural, one {# thing}',
        },
        [TH]: {
          'ui.present.both': '{name} มีกลีบดอก {count} กลีบ',
          'ui.present.thaiOnly': 'ข้อความภาษาไทยเท่านั้น',
        },
      },
      debug: false,
    });

  it('falls back requested locale → English → safe friendly sentence, never a raw key', () => {
    const s = service();
    expect(s.translate('ui.present.both', { name: 'Sprig', count: 2 }, TH)).toBe('Sprig มีกลีบดอก 2 กลีบ');
    expect(s.translate('ui.present.enOnly', {}, TH)).toBe('English fallback text');
    const missingTh = s.resolve('ui.does.not.exist', {}, TH);
    expect(missingTh.text).toBe(SAFE_FALLBACKS.th);
    expect(missingTh.locale).toBeNull();
    expect(missingTh.fallback).toBe(true);
    expect(missingTh.text).not.toContain('ui.');
    expect(missingTh.text).not.toContain('does.not.exist');
    const missingEn = s.resolve('ui.does.not.exist', {}, EN);
    expect(missingEn.text).toBe(SAFE_FALLBACKS.en);
    expect(missingEn.text).not.toContain('ui.');
  });

  it('records bounded missing-key and missing-parameter diagnostics, with dev logging optional', () => {
    const s = service();
    s.translate('ui.missing.one', {}, TH);
    s.translate('ui.missing.one', {}, TH);
    s.translate('ui.present.both', { name: 'Sprig' }, TH); // count missing
    const diags = s.getDiagnostics();
    // The second identical call is served from the rendered-result cache, so the diagnostic is
    // recorded once rather than spamming on every repaint.
    expect(diags.filter((d) => d.reason === 'missing-message' && d.key === 'ui.missing.one')).toHaveLength(1);
    expect(diags.some((d) => d.reason === 'missing-parameter' && d.key === 'ui.present.both' && d.detail === 'count')).toBe(true);
    s.clearDiagnostics();
    expect(s.getDiagnostics()).toEqual([]);
  });

  it('never throws on malformed ICU or a missing parameter; falls through to the English catalog or safe sentence', () => {
    const s = service();
    expect(() => s.translate('ui.broken', { count: 1 }, EN)).not.toThrow();
    const text = s.resolve('ui.broken', { count: 1 }, EN).text;
    expect(text === SAFE_FALLBACKS.en || text.includes('thing')).toBe(true);
    const missingParam = s.translate('ui.present.both', { count: 2 }, EN);
    expect(missingParam).toBe(' has 2 petals'); // missing {name} omitted, no crash, diagnostic recorded
    expect(s.getDiagnostics().some((d) => d.reason === 'missing-parameter' && d.detail === 'name')).toBe(true);
  });

  it('bounds diagnostics and caches parsed and rendered results (no catalog re-parse per call)', () => {
    const s = new LocalizationService({
      defaultLocale: EN,
      supportedLocales: [EN],
      messages: { [EN]: { 'ui.greeting': 'Hello {name}', 'ui.items': '{count, plural, one {# item} other {# items}}' } },
      debug: false,
      maxDiagnostics: 3,
      maxRenderedCache: 4,
    });
    expect(s.translate('ui.greeting', { name: 'Sprig' })).toBe('Hello Sprig');
    expect(s.translate('ui.greeting', { name: 'Sprig' })).toBe('Hello Sprig');
    expect(s.cacheStats()).toMatchObject({ parsed: 1, rendered: 1 });
    expect(s.translate('ui.greeting', { name: 'Clover' })).toBe('Hello Clover');
    expect(s.cacheStats().parsed).toBe(1); // parsed once per locale+key, not per call/param
    for (let i = 0; i < 6; i++) s.translate(`ui.none.${i}`);
    expect(s.getDiagnostics().length).toBeLessThanOrEqual(3);
    for (let i = 0; i < 8; i++) s.translate('ui.items', { count: i });
    expect(s.cacheStats().rendered).toBeLessThanOrEqual(4);
  });
});

describe('named parameters, ICU plural and select', () => {
  const service = () =>
    new LocalizationService({
      defaultLocale: EN,
      supportedLocales: [TH, EN],
      messages: {
        [EN]: {
          'ui.greeting': 'Hello, {name}! Welcome back, {name}.',
          'ui.eggs': '{count, plural, =0 {No eggs waiting} one {# egg is waiting} other {# eggs are waiting}}',
          'ui.friends': '{count, plural, offset:1 =0 {No one came} =1 {{name} came alone} one {{name} came with # friend} other {{name} came with # friends}}',
          'ui.planner': '{who, select, thai {Reached Thai} english {Reached English} other {Reached another language}}',
          'ui.combo': '{count, plural, one {# creature in {habitat}} other {# creatures in {habitat}}}',
        },
        [TH]: {
          'ui.greeting': 'สวัสดี {name}! ยินดีต้อนรับกลับมา {name}',
          'ui.eggs': 'มีไข่รออยู่ {count} ฟอง',
          'ui.friends': '{name} มากับเพื่อนอีก {count} คน',
          'ui.planner': '{who, select, thai {ถึงภาษาไทยแล้ว} english {ถึงภาษาอังกฤษแล้ว} other {ถึงภาษาอื่นแล้ว}}',
          'ui.combo': 'มีสิ่งมีชีวิต {count} ตัวใน{habitat}',
        },
      },
      debug: false,
    });

  it('interpolates named parameters in any order and repeats them naturally', () => {
    const s = service();
    expect(s.translate('ui.greeting', { name: 'Sprig' })).toBe('Hello, Sprig! Welcome back, Sprig.');
    expect(s.translate('ui.greeting', { name: 'Sprig' }, TH)).toBe('สวัสดี Sprig! ยินดีต้อนรับกลับมา Sprig');
    expect(s.translate('ui.greeting', { name: 'Clover' }, TH)).toBe('สวัสดี Clover! ยินดีต้อนรับกลับมา Clover');
  });

  it('selects locale-aware plural categories and formats the count with the locale', () => {
    const s = service();
    expect(s.translate('ui.eggs', { count: 0 })).toBe('No eggs waiting');
    expect(s.translate('ui.eggs', { count: 1 })).toBe('1 egg is waiting');
    expect(s.translate('ui.eggs', { count: 2 })).toBe('2 eggs are waiting');
    expect(s.translate('ui.eggs', { count: 1234 })).toBe('1,234 eggs are waiting');
    // Thai has only the "other" plural category; one natural sentence covers every count.
    expect(s.translate('ui.eggs', { count: 1 }, TH)).toBe('มีไข่รออยู่ 1 ฟอง');
    expect(s.translate('ui.eggs', { count: 3 }, TH)).toBe('มีไข่รออยู่ 3 ฟอง');
  });

  it('supports exact matches, offset and nested parameters inside branches', () => {
    const s = service();
    expect(s.translate('ui.friends', { count: 0, name: 'Sprig' })).toBe('No one came');
    expect(s.translate('ui.friends', { count: 1, name: 'Sprig' })).toBe('Sprig came alone');
    expect(s.translate('ui.friends', { count: 2, name: 'Sprig' })).toBe('Sprig came with 1 friend');
    expect(s.translate('ui.friends', { count: 3, name: 'Sprig' })).toBe('Sprig came with 2 friends');
    expect(s.translate('ui.friends', { count: 4, name: 'Sprig' }, TH)).toBe('Sprig มากับเพื่อนอีก 4 คน');
    expect(s.translate('ui.combo', { count: 1, habitat: 'Forest' })).toBe('1 creature in Forest');
    expect(s.translate('ui.combo', { count: 2, habitat: 'ป่า' }, TH)).toBe('มีสิ่งมีชีวิต 2 ตัวในป่า');
  });

  it('supports select branches for exact values and other; branch bodies are parsed by the same grammar', () => {
    const s = service();
    expect(s.translate('ui.planner', { who: 'thai' })).toBe('Reached Thai');
    expect(s.translate('ui.planner', { who: 'thai' }, TH)).toBe('ถึงภาษาไทยแล้ว');
    expect(s.translate('ui.planner', { who: 'english' })).toBe('Reached English');
    expect(s.translate('ui.planner', { who: 'klingon' })).toBe('Reached another language');
  });

  it('extracts parameters and branch skeleton for validation', () => {
    expect(messageParameterNames('Hello {name}, you have {count, plural, one {# egg} other {# eggs}}')).toEqual(['count', 'name']);
    expect(messageParameterNames('{who, select, thai {สวัสดี {name}} other {hello}}')).toEqual(['name', 'who']);
    expect(messageBranchSkeleton('{count, plural, one {# egg} other {# eggs}}')).toEqual(['plural:count:one|other']);
    expect(parseMessage('{count, plural, one {# egg} other {# eggs}}').error).toBeUndefined();
    expect(parseMessage('{count, plural, one {# egg}').error).toBeTruthy();
  });
});

describe('locale-aware formatting', () => {
  it('formats numbers, compact numbers and percentages with Intl for the active locale', () => {
    setLocale(EN);
    expect(formatNumber(12345)).toBe('12,345');
    expect(formatCompactNumber(9999)).toBe('9999');
    expect(formatCompactNumber(12345)).toBe('12.3k');
    expect(formatCompactNumber(1200000)).toBe('1.2m');
    expect(formatPercent(0.55)).toBe('55%');
    setLocale(TH);
    expect(formatNumber(12345)).toBe(new Intl.NumberFormat('th-TH').format(12345));
    expect(formatNumber(12345)).toBe('12,345');
    expect(formatCompactNumber(12345)).toContain('12.3');
    expect(formatPercent(0.55)).toBe(new Intl.NumberFormat('th-TH', { style: 'percent' }).format(0.55));
  });

  it('formats integer currency codes and resource counters with localized units', () => {
    setLocale(EN);
    expect(formatCurrency(12.5, 'USD')).toBe(new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(12.5));
    expect(formatResource(40, 'dew')).toBe('40 dew');
    expect(formatResource(12345, 'dew', { compact: true })).toBe('12.3k dew');
    expect(formatResource(1, 'ticket')).toBe('1 wish ticket');
    expect(formatResource(3, 'ticket')).toBe('3 wish tickets');
    setLocale(TH);
    expect(formatResource(40, 'dew')).toBe('40 หยาดน้ำค้าง');
    expect(formatResource(25, 'stardust')).toBe('25 ฝุ่นดาว');
    expect(formatResource(2, 'ticket')).toBe('2 ตั๋วขอพร');
  });

  it('formats durations compactly and in natural long units using locale plural rules', () => {
    setLocale(EN);
    expect(formatDuration(0, 'compact')).toBe('0s');
    expect(formatDuration(45.9, 'compact')).toBe('45s');
    expect(formatDuration(720, 'compact')).toBe('12m');
    expect(formatDuration(3900, 'compact')).toBe('1h 05m');
    expect(formatDuration(60, 'long')).toBe('1 minute');
    expect(formatDuration(120, 'long')).toBe('2 minutes');
    expect(formatDuration(3900, 'long')).toBe('1 hour 5 min');
    expect(formatDuration(90000, 'long')).toBe('1 day 1 h');
    expect(formatDuration(172800, 'long')).toBe('2 days');
    setLocale(TH);
    expect(formatDuration(45, 'compact')).toBe('45 วิ');
    expect(formatDuration(3900, 'compact')).toBe('1 ชม. 05 น.');
    expect(formatDuration(120, 'long')).toBe('2 นาที');
    expect(formatDuration(3900, 'long')).toBe('1 ชั่วโมง 5 นาที');
    expect(formatDuration(90000, 'long')).toBe('1 วัน 1 ชั่วโมง');
  });

  it('formats dates, times, relative days and lists using the active locale', () => {
    const at = new Date(2026, 11, 18, 9, 12, 0);
    const now = new Date(2026, 11, 18, 15, 0, 0);
    setLocale(EN);
    expect(formatTime(at)).toBe('9:12 AM');
    expect(formatRelativeDay(at, now)).toBe('Today, 9:12 AM');
    expect(formatRelativeDay(new Date(2026, 11, 17, 9, 12), now)).toBe('Yesterday, 9:12 AM');
    expect(formatRelativeDay(new Date(2026, 11, 3, 9, 12), now)).toBe('Dec 3');
    expect(formatDate(at, { month: 'short', day: 'numeric' })).toBe('Dec 18');
    expect(formatDateTime(at, { dateStyle: 'medium', timeStyle: 'short' })).toContain('Dec 18, 2026');
    expect(formatList(['Sprig', 'Clover'])).toBe('Sprig and Clover');
    expect(formatList(['Sprig', 'Clover', 'Pip'])).toBe('Sprig, Clover, and Pip');
    setLocale(TH);
    expect(formatTime(at)).toBe(new Intl.DateTimeFormat('th-TH', { hour: 'numeric', minute: '2-digit' }).format(at));
    expect(formatRelativeDay(at, now)).toContain('วันนี้');
    expect(formatRelativeDay(at, now)).toContain(formatTime(at));
    expect(formatRelativeDay(new Date(2026, 11, 17, 9, 12), now)).toContain('เมื่อวาน');
    expect(formatList(['Sprig', 'Clover'])).toBe(new Intl.ListFormat('th-TH', { style: 'long', type: 'conjunction' }).format(['Sprig', 'Clover']));
  });
});

describe('Unicode, UTF-8 and mixed Thai/English text', () => {
  it('preserves Thai combining marks, tone marks and mixed names through interpolation', () => {
    const s = new LocalizationService({
      defaultLocale: EN,
      supportedLocales: [TH, EN],
      messages: { [TH]: { 'ui.mixed': 'สวัสดี {name}! คุณมี {count} หยาดน้ำค้าง และ {english} ด้วย' }, [EN]: { 'ui.mixed': 'Hi {name}, {count} dew and {english}' } },
      debug: false,
    });
    const name = 'เจ้าตัวน้อย';
    const out = s.translate('ui.mixed', { name, count: 3, english: 'Sprig' }, TH);
    expect(out).toBe('สวัสดี เจ้าตัวน้อย! คุณมี 3 หยาดน้ำค้าง และ Sprig ด้วย');
    expect(out.normalize('NFC')).toBe(out);
    expect((out as unknown as { isWellFormed?: () => boolean }).isWellFormed?.() ?? true).toBe(true);
    expect(out).toMatch(/\p{M}/u); // Thai tone marks are combining marks, preserved not dropped
    expect(Array.from(out).join('')).toBe(out); // Unicode-safe round trip, no replacement characters
    expect(out).not.toContain('\uFFFD');
    expect(out).toContain('Sprig');
    expect(name).toBe('เจ้าตัวน้อย');
  });

  it('handles emoji/grapheme-safe interpolation without splitting code points', () => {
    setLocale(EN);
    expect(t('format.duration.long.seconds', { seconds: 1 })).toBe('1 second');
    const s = new LocalizationService({ defaultLocale: EN, supportedLocales: [EN], messages: { [EN]: { 'ui.hi': 'Hi {name} 🌿' } } });
    const out = s.translate('ui.hi', { name: 'Sprig' });
    expect(out).toBe('Hi Sprig 🌿');
    expect(Array.from(out).at(-1)).toBe('🌿');
  });
});

describe('save-data independence and preference persistence', () => {
  it('switching language never mutates or serializes into gameplay save data', () => {
    const c = loadContent();
    const save = newSave(1_700_000_000_000);
    // A little real progress in the save: owning eggs/creatures/settings must survive untouched.
    save.creatures.push({ id: 'c1', species: 'curlet', variant: 'CUR-001', rarity: 'common', name: 'Sprig', spawnTile: c.scene.tiles[0]?.id ?? '', isNew: true, active: true, skinId: null });
    save.points = 1234.5;
    save.settings.sound = false;
    const before = JSON.stringify(save);
    setLocale(TH);
    expect(getLocale()).toBe(TH);
    setLocale(EN);
    const after = JSON.stringify(save);
    expect(after).toBe(before);
    expect(Object.keys(save)).not.toContain('language');
    expect(Object.keys(save.settings)).not.toContain('language');
    const round = parseSave(JSON.parse(before));
    expect(round).not.toBeNull();
    expect(round!.creatures[0]!.name).toBe('Sprig');
    expect(round!.points).toBe(1234.5);
  });

  it('persists the player preference in shell settings separate from the save, restoring the same language', () => {
    const save = newSave(1_700_000_000_000);
    const saveBefore = JSON.stringify(save);
    const shellSettings: Record<string, unknown> = { language: 'en-US', clickThrough: 'smart' };
    // The language selector updates only the shell-settings object; main.ts persists it.
    setLocale(TH);
    shellSettings.language = getLocale();
    expect(JSON.stringify(shellSettings)).toContain('"language":"th-TH"');
    expect(JSON.stringify(save)).toBe(saveBefore);
    // Next launch: persisted preference is restored even on an English system.
    const restored = resolveInitialLocale(shellSettings.language, ['en-US']);
    expect(restored).toBe(TH);
    setLocale(restored);
    expect(getLocale()).toBe(TH);
    // Save state still parses and keeps its progress.
    expect(parseSave(JSON.parse(saveBefore))?.version).toBe(save.version);
  });

  it('reports cache stats without leaking diagnostics into production copy', () => {
    expect(t('resource.dew.name')).toBe('Dewdrop');
    const stats = localizationCacheStats();
    expect(stats.parsed).toBeGreaterThan(0);
    expect(stats.rendered).toBeGreaterThan(0);
    expect(Number.isFinite(stats.diagnostics)).toBe(true);
  });
});
