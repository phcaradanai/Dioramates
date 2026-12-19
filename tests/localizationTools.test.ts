/**
 * Localization tooling contract (lead-owned): duplicate-key detection, ICU/parameter validation,
 * legitimate identical-value policy, hardcoded-English heuristic, and an end-to-end audit against
 * a synthetic project that proves the quality gates fail closed on missing/untranslated/extra keys.
 */
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ROOT } from '../tools/i18n-extract.ts';
import {
  findDuplicateJsonKeys, isLegitimateIdentical, loadI18nConfig, runLocalizationAudit, scanHardcodedUiText, validateMessageTemplate, type LocalizationAudit,
} from '../tools/i18n-check.ts';

const tmpDirs: string[] = [];
function makeRoot(): string {
  const dir = path.join(ROOT, 'reports', 'tmp', `i18n-tools-test-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  fs.mkdirSync(dir, { recursive: true });
  tmpDirs.push(dir);
  return dir;
}
function write(file: string, value: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof value === 'string' ? value : `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}
afterEach(() => {
  for (const dir of tmpDirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      /* best-effort test cleanup under reports/tmp */
    }
  }
});

const EN = {
  'ui.hello': 'Hello {name}!',
  'ui.eggs': '{count, plural, one {# egg is waiting} other {# eggs are waiting}}',
  'content.curlet.name': 'Curlet',
  'content.curlet.description': 'A plodding pear-shaped forest sprite.',
};
const TH = {
  'ui.hello': 'สวัสดี {name}!',
  'ui.eggs': 'มีไข่รออยู่ {count} ฟอง',
  'content.curlet.name': 'Curlet',
  'content.curlet.description': 'สิ่งมีชีวิตทรงลูกแพร์ผู้ร่าเริงจากป่า',
};

function makeProject(overrides: { en?: Record<string, string>; th?: Record<string, string>; files?: Record<string, string | null>; config?: Record<string, unknown> } = {}): string {
  const root = makeRoot();
  write(path.join(root, 'locales', 'locales.json'), {
    defaultLocale: 'en-US', fallbackLocale: 'en-US',
    locales: [{ id: 'th-TH', nativeName: 'ภาษาไทย', englishName: 'Thai', intlLocale: 'th-TH', direction: 'ltr' }, { id: 'en-US', nativeName: 'English', englishName: 'English', intlLocale: 'en-US', direction: 'ltr' }],
  });
  write(path.join(root, 'locales', 'i18n.config.json'), {
    sourceLocale: 'en-US', requiredLocales: ['en-US', 'th-TH'], dynamicKeyPrefixes: ['content.'], hardcodedUiFiles: [], hardcodedUiAllowedTexts: [],
    ...overrides.config,
  });
  write(path.join(root, 'locales', 'en-US', 'ui.json'), overrides.en ?? EN);
  write(path.join(root, 'locales', 'th-TH', 'ui.json'), overrides.th ?? TH);
  write(path.join(root, 'src', 'demo.ts'), "import { t } from './i18n/index.ts';\nexport const hi = (name: string) => t('ui.hello', { name });\nexport const eggs = (count: number) => t('ui.eggs', { count });\n");
  for (const [rel, content] of Object.entries(overrides.files ?? {})) {
    const abs = path.join(root, rel);
    if (content === null) fs.rmSync(abs, { force: true });
    else write(abs, content);
  }
  return root;
}

function codes(a: LocalizationAudit, code: string): string[] {
  return a.findings.filter((f) => f.code === code).map((f) => `${f.locale ?? ''}:${f.key ?? ''}:${f.message}`);
}

describe('duplicate-key detection', () => {
  it('finds duplicate keys inside flat and nested JSON objects before JSON.parse hides them', () => {
    expect(findDuplicateJsonKeys('{"a":"1","b":"2","a":"3"}')).toEqual(['a']);
    expect(findDuplicateJsonKeys('{"outer":{"x":"1","y":"2","x":"3"},"arr":[{"k":1,"k":2}],"z":"\\"}"}')).toEqual(['x', 'k']);
    expect(findDuplicateJsonKeys('{"a":"{not a key}","b":"ok"}')).toEqual([]);
  });
});

describe('ICU / parameter validation', () => {
  it('accepts English one+other plural, Thai other-only plural, placeholders and select', () => {
    const en = validateMessageTemplate('ui.eggs', EN['ui.eggs'], true);
    expect(en.issues).toEqual([]);
    expect(en.params).toEqual(['count']);
    expect(en.hasPlural).toBe(true);
    const th = validateMessageTemplate('ui.eggs', TH['ui.eggs'], false);
    expect(th.issues).toEqual([]);
    expect(th.params).toEqual(['count']);
    expect(th.hasPlural).toBe(false);
    expect(validateMessageTemplate('ui.hello', 'Hi {name}, {name}', true).params).toEqual(['name']);
    expect(validateMessageTemplate('ui.sel', '{who, select, thai {ไทย} other {อื่น}}', false).issues).toEqual([]);
  });

  it('flags missing other branches, missing English one branches, invalid plural selectors and malformed ICU', () => {
    // A plural without "other" is malformed ICU at parse time (reported as invalid-plural-selector);
    // a syntactically complete plural lacking another required branch is reported specifically.
    expect(validateMessageTemplate('x', '{n, plural, one {# a}}', true).issues.map((i) => i.code)).toContain('invalid-plural-selector');
    expect(validateMessageTemplate('x', '{n, plural, other {# a}}', true).issues.map((i) => i.code)).toContain('missing-plural-one');
    // Non-source locales may omit "one" (Thai has only the "other" category); English source may not.
    expect(validateMessageTemplate('x', '{n, plural, one {# a} other {# b}}', false).issues).toEqual([]);
    expect(validateMessageTemplate('x', '{n, plural, singular {# a} other {# b}}', true).issues.map((i) => i.code)).toContain('invalid-plural-selector');
    expect(validateMessageTemplate('x', '{who, select, a {A}}', true).issues.map((i) => i.code)).toContain('missing-select-other');
    expect(validateMessageTemplate('x', '{n, plural, one {# a}', true).issues.some((i) => i.detail.includes('malformed'))).toBe(true);
  });
});

describe('legitimate identical-to-English policy', () => {
  const cfg = { allowIdenticalKeys: ['ui.allow'], allowIdenticalPatterns: ['^brand\\.'] };
  it('allows brand/canonical names, acronyms, placeholder-only templates and explicit allowlists', () => {
    expect(isLegitimateIdentical('Curlet', 'content.curlet.name', cfg)).toBe(true);
    expect(isLegitimateIdentical('Dioramates', 'shell.app.name', cfg)).toBe(true);
    expect(isLegitimateIdentical('FPS', 'ui.fps', cfg)).toBe(true);
    expect(isLegitimateIdentical('{name} · {rarity}', 'ui.hud.toast.reward', cfg)).toBe(true);
    expect(isLegitimateIdentical('—', 'ui.dash', cfg)).toBe(true);
    expect(isLegitimateIdentical('Anything', 'ui.allow', cfg)).toBe(true);
    expect(isLegitimateIdentical('Anything', 'brand.tagline', cfg)).toBe(true);
  });
  it('flags untranslated words and sentences', () => {
    expect(isLegitimateIdentical('Save', 'ui.common.save', cfg)).toBe(false);
    expect(isLegitimateIdentical('Welcome back!', 'ui.hud.welcome', cfg)).toBe(false);
    expect(isLegitimateIdentical('Curlet and friends', 'content.curlet.tagline', cfg)).toBe(false);
    expect(isLegitimateIdentical('Auto (adaptive)', 'ui.quality.auto', cfg)).toBe(false);
  });
});

describe('hardcoded-English heuristic', () => {
  it('flags sentence-like literals in player UI source, skips technical identifiers/comments, and respects reviewed allowlist', () => {
    const root = makeRoot();
    write(path.join(root, 'src', 'ui.ts'), [
      "// Old comment: This is not rendered copy and must not be flagged.",
      "const okClass = 'pb-row pb-grow';",
      "const okPath = './player/index.ts';",
      "const okUrl = 'https://example.test/a b';",
      "const okDeveloper = 'save recovery gate active';",
      "const okError = 'Invalid state'; throw new Error('Invalid state');",
      "const okBrand = 'Dioramates';",
      "const bad1 = 'Tap to hatch';",
      "const bad2 = `The garden is ${ready ? 'drinking it up' : 'resting'} tonight`;",
      "const escaped = 'It\\'s a cosy afternoon';",
      "toast('A fresh garden is ready');",
    ].join('\n'));
    write(path.join(root, 'src', 'allowed.ts'), "const ok = 'Dioramates · cozy desktop garden';\nconst favicon = 'Dioramates';\n");
    const config = { hardcodedUiFiles: ['src/ui.ts', 'src/allowed.ts'], hardcodedUiAllowedTexts: ['Dioramates · cozy desktop garden'] };
    const hits = scanHardcodedUiText(config, root);
    const phrases = hits.map((h) => h.phrase);
    expect(phrases).toContain('Tap to hatch');
    expect(phrases).toContain('It\'s a cosy afternoon');
    expect(phrases).toContain('A fresh garden is ready');
    expect(phrases.join(' ')).toContain('The garden is');
    expect(phrases.join(' ')).not.toContain('pb-row');
    expect(phrases.join(' ')).not.toContain('save recovery gate active');
    expect(phrases.join(' ')).not.toContain('Invalid state');
    expect(hits.some((h) => h.file === 'src/allowed.ts' && h.phrase.includes('Dioramates · cozy'))).toBe(false);
  });
});

describe('end-to-end audit on a synthetic project', () => {
  it('passes a complete project, allowing only the justified identical canonical name', async () => {
    const root = makeProject();
    const a = await runLocalizationAudit({ root, now: '2026-01-01T00:00:00.000Z' });
    expect(a.errors).toEqual([]);
    expect(a.ok).toBe(true);
    expect(a.locales.map((l) => [l.locale, l.translatedKeys, l.keys, l.coverage])).toEqual([['en-US', 4, 4, 100], ['th-TH', 4, 4, 100]]);
    expect(a.locales.find((l) => l.locale === 'th-TH')!.identicalKeys).toBe(1); // Curlet
    expect(a.content.metadataKeyReferences).toBe(0);
  });

  it('fails the gate when Thai is missing a key, a catalog is missing, or the locale files are incomplete', async () => {
    const root = makeProject({ th: { ...TH, 'ui.eggs': undefined as unknown as string } });
    // JSON.stringify omits undefined; rebuild file without the key explicitly.
    write(path.join(root, 'locales', 'th-TH', 'ui.json'), { 'ui.hello': TH['ui.hello'], 'content.curlet.name': TH['content.curlet.name'], 'content.curlet.description': TH['content.curlet.description'] });
    const a = await runLocalizationAudit({ root });
    expect(a.ok).toBe(false);
    expect(codes(a, 'missing-translation').some((m) => m.includes('ui.eggs'))).toBe(true);
    expect(a.locales.find((l) => l.locale === 'th-TH')!.coverage).toBeLessThan(100);
    // en-US is complete by definition; Thai missing one key shows 75%.
    expect(a.locales.find((l) => l.locale === 'th-TH')!.coverage).toBe(75);

    const root2 = makeProject();
    fs.rmSync(path.join(root2, 'locales', 'th-TH', 'ui.json'));
    const b = await runLocalizationAudit({ root: root2 });
    expect(b.ok).toBe(false);
    expect(codes(b, 'locale-missing').length).toBeGreaterThan(0);
  });

  it('fails on untranslated English left in Thai, extra keys, extra catalogs and empty messages', async () => {
    const root = makeProject({ th: { ...TH, 'ui.hello': EN['ui.hello'], 'content.curlet.description': '   ', 'ui.extra': 'เพิ่มเติม' } });
    write(path.join(root, 'locales', 'th-TH', 'extra.json'), { 'ui.other': 'อื่น' });
    const a = await runLocalizationAudit({ root });
    expect(a.ok).toBe(false);
    expect(codes(a, 'untranslated-identical').some((m) => m.includes('ui.hello'))).toBe(true);
    expect(codes(a, 'empty-message').some((m) => m.includes('content.curlet.description'))).toBe(true);
    expect(codes(a, 'extra-translation').some((m) => m.includes('ui.extra'))).toBe(true);
    expect(codes(a, 'extra-translation').some((m) => m.includes('ui.other'))).toBe(true);
    expect(codes(a, 'catalog-extra').length).toBeGreaterThan(0);
  });

  it('fails on duplicate JSON keys, bad parameter parity, malformed ICU and untranslated placeholders', async () => {
    const root = makeProject({ th: { ...TH, 'ui.hello': 'สวัสดี {nombre}!' } });
    // Duplicate raw key: edit the raw file directly.
    const file = path.join(root, 'locales', 'en-US', 'ui.json');
    const raw = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(file, raw.replace(/"ui\.hello": "Hello \{name\}!"/, '"ui.hello": "Hello {name}!",\n  "ui.hello": "Hello again {name}!"'), 'utf8');
    const a = await runLocalizationAudit({ root });
    expect(a.ok).toBe(false);
    expect(codes(a, 'duplicate-key-in-file').length).toBeGreaterThan(0);
    expect(codes(a, 'parameter-missing').some((m) => m.includes('ui.hello'))).toBe(true);
    expect(codes(a, 'parameter-extra').some((m) => m.includes('ui.hello'))).toBe(true);
  });

  it('fails when a t() call references a key absent from the catalog, or a static catalog key is unused', async () => {
    const root = makeProject({ en: { ...EN, 'ui.retired': 'Retired copy' } });
    write(path.join(root, 'src', 'demo.ts'), "import { t } from './i18n/index.ts';\nexport const hi = (name: string) => t('ui.hello', { name });\nexport const eggs = (count: number) => t('ui.eggs', { count });\nexport const typo = () => t('ui.not.a.real.key');\n");
    const a = await runLocalizationAudit({ root });
    expect(a.ok).toBe(false);
    expect(codes(a, 'referenced-key-unknown').some((m) => m.includes('ui.not.a.real.key'))).toBe(true);
    expect(codes(a, 'unused-key').some((m) => m.includes('ui.retired'))).toBe(true);
  });

  it('verifies content metadata localization references against every locale', async () => {
    const root = makeProject();
    write(path.join(root, 'content', 'collection.json'), {
      meta: { title: 'Test' },
      habitats: { forest: { label: 'Forest', nameKey: 'content.curlet.name' } },
    });
    const good = await runLocalizationAudit({ root });
    expect(good.ok).toBe(true);
    expect(good.content.metadataKeyReferences).toBe(1);
    expect(good.content.referencedKeys).toBe(1);
    write(path.join(root, 'content', 'collection.json'), {
      meta: { title: 'Test' },
      habitats: { forest: { label: 'Forest', nameKey: 'habitat.forest.name' } },
    });
    const bad = await runLocalizationAudit({ root });
    expect(bad.ok).toBe(false);
    expect(codes(bad, 'content-key-missing').some((m) => m.includes('habitat.forest.name'))).toBe(true);
  });

  it('loads the real project allowlist configuration in a valid shape', () => {
    const cfg = loadI18nConfig(ROOT);
    expect(cfg.sourceLocale).toBe('en-US');
    expect(cfg.requiredLocales).toEqual(expect.arrayContaining(['en-US', 'th-TH']));
    expect(cfg.dynamicKeyPrefixes).toEqual(expect.arrayContaining(['creature.', 'habitat.', 'dialogue.', 'event.', 'achievement.', 'ui.'.replace('ui.', 'shell.')]));
  });
});
