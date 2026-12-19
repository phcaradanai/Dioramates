/**
 * CLI: extract the localization contract from the source catalog and source code.
 *
 *   node tools/i18n-extract.ts            regenerate src/i18n/keys.generated.ts + extraction snapshot
 *   node tools/i18n-extract.ts --check    exit 1 if keys.generated.ts is out of date
 *
 * The English catalogs under locales/en-US/*.json are the source of truth for the semantic key
 * union used by t(). This tool never edits catalogs or translations; adding a key is a normal
 * catalog edit followed by this command. It also records which keys are referenced literally in
 * runtime source and which keys belong to ID-driven content namespaces (resolved by validation
 * against content definitions rather than by literal t('…') calls).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const LOCALES_DIR = path.join(ROOT, 'locales');
export const SOURCE_LOCALE = 'en-US';
export const GENERATED_KEYS_FILE = path.join(ROOT, 'src', 'i18n', 'keys.generated.ts');
export const EXTRACTED_REPORT_FILE = path.join(ROOT, 'reports', 'production', 'localization', 'extracted-keys.json');

type Json = Record<string, unknown>;

export function readCatalogFile(file: string): { ok: true; value: Record<string, string> } | { ok: false; error: string } {
  let raw: string;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (err) {
    return { ok: false, error: `cannot read ${file}: ${err instanceof Error ? err.message : String(err)}` };
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return { ok: false, error: 'top level must be a JSON object' };
    const out: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed as Json)) {
      if (typeof value !== 'string') return { ok: false, error: `message "${key}" must be a string` };
      out[key] = value;
    }
    return { ok: true, value: out };
  } catch (err) {
    return { ok: false, error: `invalid JSON: ${err instanceof Error ? err.message : String(err)}` };
  }
}

export function sourceLocaleFiles(root: string = ROOT): string[] {
  const dir = path.join(root, 'locales', SOURCE_LOCALE);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isFile() && e.name.endsWith('.json')).map((e) => e.name).sort();
}

export function sourceCatalogKeys(root: string = ROOT): { keys: string[]; errors: string[] } {
  const keys = new Set<string>();
  const errors: string[] = [];
  for (const name of sourceLocaleFiles(root)) {
    const r = readCatalogFile(path.join(root, 'locales', SOURCE_LOCALE, name));
    if (!r.ok) {
      errors.push(`${name}: ${r.error}`);
      continue;
    }
    for (const key of Object.keys(r.value)) {
      if (keys.has(key)) errors.push(`duplicate key across catalogs: ${key} (${name})`);
      keys.add(key);
    }
  }
  return { keys: [...keys].sort(), errors };
}

/** Dynamic key families resolved from stable content IDs rather than literal t('…') calls. */
export const DEFAULT_DYNAMIC_KEY_PREFIXES = [
  'creature.', 'habitat.', 'tile_reward.', 'decor_reward.', 'skin.', 'object.', 'rarity.', 'egg.', 'capsule.', 'tile_unlock.',
  'dialogue.', 'event.', 'celebration.', 'achievement.', 'journal.', 'wish.', 'gacha.', 'reward.', 'format.', 'resource.',
] as const;

function loadDynamicPrefixes(root: string): string[] {
  const cfg = path.join(root, 'locales', 'i18n.config.json');
  try {
    const parsed = JSON.parse(fs.readFileSync(cfg, 'utf8')) as { dynamicKeyPrefixes?: unknown };
    if (Array.isArray(parsed.dynamicKeyPrefixes)) return parsed.dynamicKeyPrefixes.filter((x): x is string => typeof x === 'string');
  } catch {
    /* optional config; defaults apply */
  }
  return [...DEFAULT_DYNAMIC_KEY_PREFIXES];
}

function walk(dir: string, ext: string[]): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'dist-studio' || entry.name === 'release' || entry.name === 'reports' || entry.name === 'assets') continue;
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(p, ext));
    else if (ext.some((e) => entry.name.endsWith(e))) out.push(p);
  }
  return out;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Scan runtime source for literal references to catalog keys. A key counts as used when it appears
 * as a complete quoted/template literal, so `t('ui.x')`, `labelKey: 'ui.x'`, and array tables all
 * register. ID-driven key families are reported separately (their usage is checked against content
 * definitions by i18n:check), and `--unused` reports any other key never referenced in runtime code.
 */
export function scanUsedKeys(keys: readonly string[], options: { root?: string; dynamicPrefixes?: readonly string[] } = {}): {
  used: string[]; dynamic: string[]; unused: string[];
} {
  const root = options.root ?? ROOT;
  const dynamicPrefixes = options.dynamicPrefixes ?? loadDynamicPrefixes(root);
  const files = [...walk(path.join(root, 'src'), ['.ts', '.tsx']), ...walk(path.join(root, 'electron'), ['.cjs', '.js', '.mjs'])];
  // One corpus with a delimiter that cannot be part of a quoted key keeps the scan linear.
  const corpus = files.map((f) => fs.readFileSync(f, 'utf8')).join('\n\u0000\n');
  const used: string[] = [];
  const dynamic: string[] = [];
  const unused: string[] = [];
  for (const key of keys) {
    if (dynamicPrefixes.some((prefix) => key.startsWith(prefix))) {
      dynamic.push(key);
      continue;
    }
    const quoted = new RegExp(`['"\`]${escapeRegExp(key)}['"\`]`);
    if (quoted.test(corpus)) used.push(key);
    else unused.push(key);
  }
  return { used, dynamic, unused };
}

export function renderGeneratedKeys(keys: readonly string[]): string {
  const header = [
    '// AUTO-GENERATED by `npm run i18n:extract` from locales/en-US/*.json. Do not edit by hand.',
    '// This union is the compile-time contract behind t(): a misspelt or retired key fails typecheck.',
    '',
    'export type TranslationKey =',
  ];
  const body = keys.map((key) => `  | '${key.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`);
  return [...header, ...body, '  ;', ''].join('\n');
}

export function extractionSnapshot(root: string = ROOT): {
  sourceLocale: string;
  catalogs: { file: string; keys: number }[];
  totalKeys: number;
  usedLiteralKeys: string[];
  dynamicContentKeys: string[];
  unusedKeys: string[];
  duplicateKeys: string[];
  generatedFile: string;
  generatedUpToDate: boolean;
} {
  const { keys, errors } = sourceCatalogKeys(root);
  const catFiles = sourceLocaleFiles(root).map((file) => {
    const r = readCatalogFile(path.join(root, 'locales', SOURCE_LOCALE, file));
    return { file, keys: r.ok ? Object.keys(r.value).length : 0 };
  });
  const scanned = scanUsedKeys(keys, { root });
  const rendered = renderGeneratedKeys(keys);
  const generatedFile = path.join(root, 'src', 'i18n', 'keys.generated.ts');
  let current = '';
  try {
    current = fs.readFileSync(generatedFile, 'utf8');
  } catch {
    current = '';
  }
  return {
    sourceLocale: SOURCE_LOCALE,
    catalogs: catFiles,
    totalKeys: keys.length,
    usedLiteralKeys: scanned.used,
    dynamicContentKeys: scanned.dynamic,
    unusedKeys: scanned.unused,
    duplicateKeys: errors.filter((e) => e.startsWith('duplicate key')),
    generatedFile: path.relative(root, generatedFile).replace(/\\/g, '/'),
    generatedUpToDate: current === rendered,
  };
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  const check = process.argv.includes('--check');
  const { keys, errors } = sourceCatalogKeys();
  if (errors.length) {
    console.error('i18n:extract — catalog errors:');
    for (const err of errors) console.error(`  - ${err}`);
    process.exit(1);
  }
  const snapshot = extractionSnapshot();
  if (check) {
    if (!snapshot.generatedUpToDate) {
      console.error('i18n:extract --check: src/i18n/keys.generated.ts is out of date. Run `npm run i18n:extract`.');
      process.exit(1);
    }
    if (snapshot.unusedKeys.length) {
      console.error(`i18n:extract --check: ${snapshot.unusedKeys.length} unused key(s) not in a dynamic ID namespace:`);
      for (const key of snapshot.unusedKeys.slice(0, 40)) console.error(`  - ${key}`);
      process.exit(1);
    }
    console.log(`i18n extraction ok — ${keys.length} keys, ${snapshot.usedLiteralKeys.length} literal references, ${snapshot.dynamicContentKeys.length} ID/content-driven`);
  } else {
    fs.mkdirSync(path.dirname(GENERATED_KEYS_FILE), { recursive: true });
    fs.writeFileSync(GENERATED_KEYS_FILE, renderGeneratedKeys(keys), 'utf8');
    fs.mkdirSync(path.dirname(EXTRACTED_REPORT_FILE), { recursive: true });
    const report = extractionSnapshot();
    fs.writeFileSync(EXTRACTED_REPORT_FILE, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`i18n extract — ${keys.length} English keys across ${snapshot.catalogs.length} catalog(s); wrote ${path.relative(ROOT, GENERATED_KEYS_FILE)} and ${path.relative(ROOT, EXTRACTED_REPORT_FILE)}`);
    if (snapshot.unusedKeys.length) console.log(`  note: ${snapshot.unusedKeys.length} key(s) currently unreferenced outside dynamic namespaces: ${snapshot.unusedKeys.slice(0, 8).join(', ')}${snapshot.unusedKeys.length > 8 ? '…' : ''}`);
  }
}
