/**
 * Electron shell (CJS) localization contract: the tray menu + native dialogs use the same
 * canonical locale configuration and catalog files as the renderer, offline and with a safe
 * fallback for unknown keys. No Electron process is required for these pure checks.
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../tools/i18n-extract.ts';

const require = createRequire(import.meta.url);
const { createShellI18n, loadLocaleConfig } = require('../electron/i18n.cjs') as {
  createShellI18n: (options: { localesDir?: string; savedLanguage?: string; systemLanguage?: string | string[] }) => {
    locale: string;
    locales: { id: string; nativeName: string; englishName: string }[];
    match: (tag: unknown) => string | null;
    detectSystem: (tags?: string | string[]) => string;
    setLocale: (tag: unknown, system?: string | string[]) => string;
    has: (key: string) => boolean;
    t: (key: string, params?: Record<string, string | number>) => string;
  };
  loadLocaleConfig: (dir: string) => { defaultLocale: string; locales: { id: string; nativeName: string }[] };
};

const localesDir = path.join(ROOT, 'locales');
const en = JSON.parse(fs.readFileSync(path.join(localesDir, 'en-US', 'shell.json'), 'utf8')) as Record<string, string>;
const th = JSON.parse(fs.readFileSync(path.join(localesDir, 'th-TH', 'shell.json'), 'utf8')) as Record<string, string>;

describe('Electron shell i18n', () => {
  it('reads the same canonical locale configuration as the renderer', () => {
    const cfg = loadLocaleConfig(localesDir);
    expect(cfg.defaultLocale).toBe('en-US');
    expect(cfg.locales.map((l) => [l.id, l.nativeName])).toEqual([['th-TH', 'ภาษาไทย'], ['en-US', 'English']]);
  });

  it('defaults to English and detects a Thai system without any renderer', () => {
    const enShell = createShellI18n({ localesDir, systemLanguage: ['en-US'] });
    expect(enShell.locale).toBe('en-US');
    expect(enShell.t('shell.tray.hide')).toBe('Hide');
    expect(enShell.t('shell.window.preset_with_size', { label: 'Mini', width: 480, height: 460 })).toBe('Mini (480 × 460)');
    const thShell = createShellI18n({ localesDir, systemLanguage: ['th-TH', 'en-US'] });
    expect(thShell.locale).toBe('th-TH');
    expect(thShell.t('shell.tray.hide')).not.toBe('Hide');
    expect(thShell.t('shell.tray.hide')).toMatch(/[\u0E00-\u0E7F]/);
    expect(thShell.t('shell.window.preset_with_size', { label: 'Mini', width: 480, height: 460 })).toContain('Mini (480 × 460)');
  });

  it('restores a saved shell language over the system language', () => {
    expect(createShellI18n({ localesDir, savedLanguage: 'en-US', systemLanguage: ['th-TH'] }).locale).toBe('en-US');
    expect(createShellI18n({ localesDir, savedLanguage: 'th-TH', systemLanguage: ['en-US'] }).locale).toBe('th-TH');
    expect(createShellI18n({ localesDir, savedLanguage: 'th', systemLanguage: ['en-US'] }).locale).toBe('th-TH');
    expect(createShellI18n({ localesDir, savedLanguage: 'fr-FR', systemLanguage: ['th-TH'] }).locale).toBe('th-TH');
  });

  it('switches tray/dialog copy at runtime and returns endonyms in native form', () => {
    const s = createShellI18n({ localesDir, systemLanguage: ['en-US'] });
    expect(s.locales.map((l) => l.nativeName)).toEqual(['ภาษาไทย', 'English']);
    const hideEn = s.t('shell.tray.hide');
    expect(s.setLocale('th-TH')).toBe('th-TH');
    expect(s.t('shell.tray.hide')).not.toBe(hideEn);
    expect(s.has('shell.tray.quit')).toBe(true);
    expect(s.setLocale('en-US')).toBe('en-US');
    expect(s.t('shell.tray.hide')).toBe(hideEn);
  });

  it('keeps full English/Thai shell parity and every tray label translatable', () => {
    expect(Object.keys(th).sort()).toEqual(Object.keys(en).sort());
    for (const key of Object.keys(en)) {
      const brandOnly = /^(?:shell\.(?:app\.name|tray\.tooltip))$/.test(key);
      const templateOnly = /^\{[a-z]+\}/.test(en[key]!);
      if (!brandOnly && !templateOnly) expect(th[key], key).not.toBe(en[key]);
      if (!brandOnly && !templateOnly) expect(th[key], key).toMatch(/[\u0E00-\u0E7F]/); // every shell message has natural Thai copy (brand names are inside sentences)
    }
    // Tray menus must not silently fall back to English content labels for the known scenes/backdrops/presets/tiers.
    for (const id of ['forest-glade', 'moonbell-springs', 'sakura-retreat', 'autumn-hollow', 'coral-lagoon', 'frostveil-village', 'sunbloom-desert']) expect(en[`shell.habitat.${id}.name`], id).toBeTruthy();
    for (const id of ['transparent', 'sky', 'navy', 'pink', 'cream']) expect(th[`shell.backdrop.${id}`], id).toBeTruthy();
    for (const id of ['mini', 'standard', 'max']) expect(th[`shell.window.${id}.label`], id).toBeTruthy();
    for (const id of ['auto', 'eco', 'low', 'medium', 'high']) expect(th[`shell.quality.${id}`], id).toBeTruthy();
    for (const id of ['diorama', 'cozy', 'creature']) expect(th[`shell.view.${id}`], id).toBeTruthy();
  });

  it('falls back to English for a missing Thai key and to a friendly safe sentence for a missing key — never the raw key', () => {
    const s = createShellI18n({ localesDir, systemLanguage: ['th-TH'] });
    // Remove a Thai value from an in-memory clone of the fixture catalog by using a temp locales dir.
    const tmp = path.join(ROOT, 'reports', 'tmp', `shell-i18n-test-${process.pid}-${Date.now()}`);
    fs.mkdirSync(path.join(tmp, 'th-TH'), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'en-US'), { recursive: true });
    fs.copyFileSync(path.join(localesDir, 'locales.json'), path.join(tmp, 'locales.json'));
    fs.writeFileSync(path.join(tmp, 'en-US', 'shell.json'), JSON.stringify({ 'shell.test.onlyEn': 'English only', 'shell.test.params': 'Hello {name}' }), 'utf8');
    fs.writeFileSync(path.join(tmp, 'th-TH', 'shell.json'), JSON.stringify({}), 'utf8');
    try {
      const t = createShellI18n({ localesDir: tmp, systemLanguage: ['th-TH'] });
      expect(t.t('shell.test.onlyEn')).toBe('English only');
      expect(t.t('shell.test.params', { name: 'Sprig' })).toBe('Hello Sprig');
      const missing = t.t('shell.test.nowhere');
      expect(missing).not.toContain('shell.test.nowhere');
      expect(missing).not.toContain('shell.');
      expect(missing).toMatch(/[\u0E00-\u0E7F]/); // Thai safe sentence
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
