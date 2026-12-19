/**
 * CLI + reusable audit: localization quality gate for DIORAMATES.
 *
 *   node tools/i18n-check.ts             human-readable report; exit 1 on any error
 *   node tools/i18n-check.ts --json      machine-readable audit
 *
 * What it enforces (see docs/localization/LOCALIZATION_STANDARD.md):
 *  - locale configuration + required catalogs exist for every configured language;
 *  - catalog JSON is valid UTF-8/Unicode (NFC) with no duplicate keys (raw JSON or across files);
 *  - complete parity: every English key has a non-empty translation in every required locale and
 *    no locale invents extra keys/files;
 *  - identical-to-English values are flagged unless they are legitimate brand/canonical/acronym
 *    exceptions (or explicitly allowlisted in locales/i18n.config.json);
 *  - interpolation parameters match across locales; ICU messages parse, every plural/select has an
 *    "other" branch, plural selectors are valid and at least one source plural uses "one"/"other";
 *  - keys referenced literally by t()/tr() exist; non-ID-driven catalog keys are actually used;
 *  - content localization keys referenced from content metadata exist in every locale;
 *  - player-facing UI source contains no unapproved hardcoded English text (heuristic scan with a
 *    reviewed allowlist for brand/technical literals).
 *
 * Note: automated parity is not human linguistic or visual approval. The report distinguishes
 * automated checks from the Thai review record and the screenshot evidence.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseMessage, type MessageNode } from '../src/i18n/core.ts';
import { ROOT, extractionSnapshot, scanUsedKeys, sourceCatalogKeys, sourceLocaleFiles, readCatalogFile } from './i18n-extract.ts';

type Severity = 'error' | 'warning';
export interface Finding {
  severity: Severity;
  code: string;
  message: string;
  key?: string;
  locale?: string;
  file?: string;
}

interface I18nConfig {
  sourceLocale?: string;
  requiredLocales?: string[];
  dynamicKeyPrefixes?: string[];
  allowIdenticalKeys?: string[];
  allowIdenticalPatterns?: string[];
  hardcodedUiFiles?: string[];
  hardcodedUiAllowedTexts?: string[];
  hardcodedUiIgnoreFiles?: string[];
  hardcodedUiIgnoreLinePatterns?: string[];
}

interface CatalogEntry {
  file: string;
  value: string;
}

export interface LocaleAudit {
  locale: string;
  nativeName: string;
  files: { file: string; keys: number }[];
  keys: number;
  translatedKeys: number;
  missingKeys: number;
  identicalKeys: number;
  pluralMessages: number;
  selectMessages: number;
  coverage: number;
}

export interface LocalizationAudit {
  ok: boolean;
  generatedAt: string;
  sourceLocale: string;
  requiredLocales: string[];
  locales: LocaleAudit[];
  totals: { keys: number; catalogs: number; contentReferences: number; contentKeys: number };
  errors: Finding[];
  warnings: Finding[];
  findings: Finding[];
  usedLiteralKeys: string[];
  dynamicKeys: string[];
  unusedKeys: string[];
  content: { metadataKeyReferences: number; referencedKeys: number; validationReferences: number; missingKeyReferences: Finding[] };
  hardcoded: { file: string; line: number; text: string; phrase: string }[];
}

const KEY_RE = /^[a-z][A-Za-z0-9_]*(?:\.[a-z0-9][A-Za-z0-9_-]*)+$/;
const PLURAL_SELECTOR_RE = /^(?:zero|one|two|few|many|other|=\d+)$/;

export function loadI18nConfig(root: string = ROOT): Required<Pick<I18nConfig, 'sourceLocale' | 'requiredLocales' | 'dynamicKeyPrefixes' | 'allowIdenticalKeys' | 'allowIdenticalPatterns' | 'hardcodedUiFiles' | 'hardcodedUiAllowedTexts'>> & I18nConfig {
  let raw: I18nConfig = {};
  try {
    raw = JSON.parse(fs.readFileSync(path.join(root, 'locales', 'i18n.config.json'), 'utf8')) as I18nConfig;
  } catch {
    /* defaults below */
  }
  return {
    sourceLocale: raw.sourceLocale ?? 'en-US',
    requiredLocales: raw.requiredLocales ?? [raw.sourceLocale ?? 'en-US'],
    dynamicKeyPrefixes: raw.dynamicKeyPrefixes ?? [],
    allowIdenticalKeys: raw.allowIdenticalKeys ?? [],
    allowIdenticalPatterns: raw.allowIdenticalPatterns ?? [],
    hardcodedUiFiles: raw.hardcodedUiFiles ?? [],
    hardcodedUiAllowedTexts: raw.hardcodedUiAllowedTexts ?? [],
    hardcodedUiIgnoreFiles: raw.hardcodedUiIgnoreFiles ?? [],
    hardcodedUiIgnoreLinePatterns: raw.hardcodedUiIgnoreLinePatterns ?? [],
    ...raw,
  };
}

export function loadLocaleConfig(root: string = ROOT): { defaultLocale: string; fallbackLocale: string; locales: { id: string; nativeName: string; englishName?: string; intlLocale?: string; direction?: string }[] } {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(root, 'locales', 'locales.json'), 'utf8')) as { defaultLocale?: string; fallbackLocale?: string; locales?: { id: string; nativeName: string }[] };
    return { defaultLocale: raw.defaultLocale ?? 'en-US', fallbackLocale: raw.fallbackLocale ?? 'en-US', locales: Array.isArray(raw.locales) ? raw.locales : [] };
  } catch {
    return { defaultLocale: 'en-US', fallbackLocale: 'en-US', locales: [{ id: 'en-US', nativeName: 'English' }] };
  }
}

/** Raw JSON duplicate-key detection (JSON.parse silently keeps the last duplicate). */
export function findDuplicateJsonKeys(raw: string): string[] {
  let i = 0;
  const duplicates: string[] = [];
  const n = raw.length;
  const ws = (): void => {
    while (i < n && /[\s\uFEFF]/.test(raw[i]!)) i++;
  };
  const readString = (): string => {
    const start = i;
    i++; // opening quote
    while (i < n) {
      const ch = raw[i++]!;
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === '"') break;
    }
    return JSON.parse(raw.slice(start, i)) as string;
  };
  const skipString = (): void => {
    i++;
    while (i < n) {
      const ch = raw[i++]!;
      if (ch === '\\') i++;
      else if (ch === '"') break;
    }
  };
  const parseValue = (): void => {
    ws();
    const ch = raw[i];
    if (ch === '{') {
      i++;
      ws();
      if (raw[i] === '}') {
        i++;
        return;
      }
      const seen = new Set<string>();
      for (;;) {
        ws();
        if (raw[i] !== '"') throw new Error('invalid object key');
        const key = readString();
        if (seen.has(key)) duplicates.push(key);
        else seen.add(key);
        ws();
        if (raw[i] !== ':') throw new Error('missing colon');
        i++;
        parseValue();
        ws();
        if (raw[i] === ',') {
          i++;
          continue;
        }
        if (raw[i] === '}') {
          i++;
          return;
        }
        throw new Error('invalid object');
      }
    }
    if (ch === '[') {
      i++;
      ws();
      if (raw[i] === ']') {
        i++;
        return;
      }
      for (;;) {
        parseValue();
        ws();
        if (raw[i] === ',') {
          i++;
          continue;
        }
        if (raw[i] === ']') {
          i++;
          return;
        }
        throw new Error('invalid array');
      }
    }
    if (ch === '"') {
      skipString();
      return;
    }
    while (i < n && !/[\s,\]}]/.test(raw[i]!)) i++;
  };
  ws();
  parseValue();
  return duplicates;
}

function isWellFormed(text: string): boolean {
  const fn = (text as unknown as { isWellFormed?: () => boolean }).isWellFormed;
  if (typeof fn === 'function') return fn.call(text);
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(i + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
      i++;
    } else if (code >= 0xdc00 && code <= 0xdfff) return false;
  }
  return true;
}

const BRAND_WORDS = ['Dioramates', 'DIORAMATES', 'Curlet', 'Pipkin', 'Puddlim', 'Cinderpuff', 'Nimbus', 'Noctule', 'Grubbin', 'FPS', 'GPU', 'CPU', 'RAM', 'HUD', 'USB', 'WASM', 'Electron', 'Windows', 'Ctrl', 'Shift', 'Alt', 'Esc', 'Enter', 'Tab', 'Space'];

/**
 * A value identical to English is legitimate only when nothing translatable remains once
 * placeholders, canonical identities/brands and all-caps technical acronyms are removed. This
 * lets "Dioramates", "FPS" or a bare "Curlet" pass while catching "Save", "Not found" etc.
 */
export function isLegitimateIdentical(value: string, key: string, config: Pick<I18nConfig, 'allowIdenticalKeys' | 'allowIdenticalPatterns'>): boolean {
  if ((config.allowIdenticalKeys ?? []).includes(key)) return true;
  for (const pattern of config.allowIdenticalPatterns ?? []) {
    try {
      if (new RegExp(pattern).test(key)) return true;
    } catch {
      /* an invalid allow pattern is reported separately */
    }
  }
  let rest = value.replace(/\{[A-Za-z_][A-Za-z0-9_]*\}/g, ' ');
  for (const word of BRAND_WORDS) rest = rest.replace(new RegExp(`\\b${word}\\b`, 'g'), ' ');
  rest = rest.replace(/\b[A-Z]{2,}\b/g, ' ');
  return !/\p{L}/u.test(rest);
}

interface MessageAstIssue {
  code: 'invalid-plural-selector' | 'missing-select-other' | 'missing-plural-other' | 'missing-plural-one';
  detail: string;
}

function walkMessageAst(nodes: readonly MessageNode[], path: string, issues: MessageAstIssue[], isSource: boolean): void {
  for (const node of nodes) {
    if (typeof node === 'string' || node.type === 'param') continue;
    if (node.type === 'plural') {
      if (!Object.hasOwn(node.options, 'other')) issues.push({ code: 'missing-plural-other', detail: `${path}${node.name} plural has no "other" branch` });
      if (isSource && !Object.hasOwn(node.options, 'one')) issues.push({ code: 'missing-plural-one', detail: `${path}${node.name} source plural has no "one" branch` });
      for (const selector of Object.keys(node.options)) {
        if (!PLURAL_SELECTOR_RE.test(selector)) issues.push({ code: 'invalid-plural-selector', detail: `${path}${node.name} plural selector "${selector}" is not zero/one/two/few/many/other/=N` });
      }
      for (const [selector, body] of Object.entries(node.options)) walkMessageAst(body, `${path}${node.name}=${selector}/`, issues, isSource);
    } else {
      if (!Object.hasOwn(node.options, 'other')) issues.push({ code: 'missing-select-other', detail: `${path}${node.name} select has no "other" branch` });
      for (const [selector, body] of Object.entries(node.options)) walkMessageAst(body, `${path}${node.name}=${selector}/`, issues, isSource);
    }
  }
}

export function validateMessageTemplate(key: string, template: string, isSource: boolean): { params: string[]; issues: MessageAstIssue[]; hasPlural: boolean; hasSelect: boolean } {
  const parsed = parseMessage(template);
  const issues: MessageAstIssue[] = [];
  if (parsed.error) issues.push({ code: 'invalid-plural-selector', detail: `malformed ICU message: ${parsed.error}` });
  else walkMessageAst(parsed.nodes, '', issues, isSource);
  const names = new Set<string>();
  let hasPlural = false;
  let hasSelect = false;
  const walk = (nodes: readonly MessageNode[]): void => {
    for (const node of nodes) {
      if (typeof node === 'string') continue;
      if (node.type === 'param') {
        if (node.name !== '__hash__') names.add(node.name);
      } else {
        names.add(node.name);
        if (node.type === 'plural') hasPlural = true;
        else hasSelect = true;
        for (const body of Object.values(node.options)) walk(body);
      }
    }
  };
  walk(parsed.nodes);
  return { params: [...names].sort(), issues, hasPlural, hasSelect };
}

// ───────────────────────────────────────────── UI hardcoded-English scan

interface RuntimeString {
  value: string;
  line: number;
  kind: 'string' | 'template';
  lineText: string;
}

function decodeEscape(source: string, i: number): { text: string; next: number } {
  const ch = source[i] ?? '';
  if (ch === 'n') return { text: '\n', next: i + 1 };
  if (ch === 'r') return { text: '\r', next: i + 1 };
  if (ch === 't') return { text: '\t', next: i + 1 };
  if (ch === 'u') {
    if (source[i + 1] === '{') {
      const close = source.indexOf('}', i + 2);
      if (close > 0) {
        const code = Number.parseInt(source.slice(i + 2, close), 16);
        if (Number.isFinite(code)) return { text: String.fromCodePoint(code), next: close + 1 };
      }
    }
    const code = Number.parseInt(source.slice(i + 1, i + 5), 16);
    if (Number.isFinite(code)) return { text: String.fromCharCode(code), next: i + 5 };
  }
  return { text: ch, next: i + 1 };
}

/** Lightweight JS/TS lexer that returns quoted literals (comments skipped). Used only for the UI copy audit. */
export function extractRuntimeStrings(source: string): RuntimeString[] {
  const out: RuntimeString[] = [];
  let i = 0;
  let line = 1;
  const n = source.length;
  const lineTextAt = (ln: number): string => source.split('\n')[ln - 1] ?? '';
  while (i < n) {
    const ch = source[i]!;
    if (ch === '/' && source[i + 1] === '/') {
      while (i < n && source[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && source[i + 1] === '*') {
      i += 2;
      while (i < n && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] === '\n') line++;
        i++;
      }
      i += 2;
      continue;
    }
    if (ch === "'" || ch === '"') {
      const quote = ch;
      const startLine = line;
      i++;
      let value = '';
      while (i < n) {
        const c = source[i++]!;
        if (c === '\\') {
          const dec = decodeEscape(source, i);
          value += dec.text;
          i = dec.next;
        } else if (c === quote) break;
        else {
          if (c === '\n') line++;
          value += c;
        }
      }
      out.push({ value, line: startLine, kind: 'string', lineText: lineTextAt(startLine) });
      continue;
    }
    if (ch === '`') {
      const startLine = line;
      i++;
      let value = '';
      while (i < n) {
        const c = source[i++]!;
        if (c === '\\') {
          const dec = decodeEscape(source, i);
          value += dec.text;
          i = dec.next;
        } else if (c === '`') break;
        else {
          if (c === '\n') line++;
          value += c;
        }
      }
      out.push({ value, line: startLine, kind: 'template', lineText: lineTextAt(startLine) });
      continue;
    }
    if (ch === '\n') line++;
    i++;
  }
  return out;
}

function stripTemplateExpressions(text: string): string {
  let out = '';
  let i = 0;
  while (i < text.length) {
    if (text[i] === '$' && text[i + 1] === '{') {
      let depth = 1;
      i += 2;
      while (i < text.length && depth > 0) {
        const ch = text[i]!;
        if (ch === "'" || ch === '"' || ch === '`') {
          const quote = ch;
          i++;
          while (i < text.length) {
            if (text[i] === '\\') i += 2;
            else if (text[i] === quote) {
              i++;
              break;
            } else i++;
          }
          continue;
        }
        if (ch === '{') depth++;
        else if (ch === '}') depth--;
        i++;
      }
      out += ' ';
    } else {
      out += text[i]!;
      i++;
    }
  }
  return out;
}

const SENTENCE_RE = /\b[A-Z][A-Za-z’']*(?:[ \t]+[A-Za-z][A-Za-z’']*){1,}[.!?…]?/g;
const DEVELOPER_CONTEXT_RE = /\b(?:console\.|startupLog\.|throw new Error|new Error\(|TODO|FIXME)\b/;

/**
 * Heuristic untranslated player-facing copy detector. Extracts literals from the configured UI
 * source files and flags sentence-like English capitalised phrases not on the reviewed allowlist
 * and not in developer-only contexts. Combined with the 100% key-parity gate and the manual Thai
 * review, this catches copy added outside the catalogs. It deliberately does not flag technical
 * identifiers, CSS classes, SVG paths or single-word tokens; the allowlist is reviewed with the
 * localization PR.
 */
export function scanHardcodedUiText(config: I18nConfig = loadI18nConfig(), root: string = ROOT): { file: string; line: number; text: string; phrase: string }[] {
  const allowed = new Set((config.hardcodedUiAllowedTexts ?? []).map((s) => s.trim()));
  const ignoreLinePatterns: RegExp[] = [];
  for (const pattern of config.hardcodedUiIgnoreLinePatterns ?? []) {
    try {
      ignoreLinePatterns.push(new RegExp(pattern));
    } catch {
      /* invalid optional patterns simply do not apply; config validation can be tightened separately */
    }
  }
  const out: { file: string; line: number; text: string; phrase: string }[] = [];
  for (const rel of config.hardcodedUiFiles ?? []) {
    const abs = path.join(root, rel);
    if (!fs.existsSync(abs)) continue;
    const source = fs.readFileSync(abs, 'utf8');
    for (const item of extractRuntimeStrings(source)) {
      if (DEVELOPER_CONTEXT_RE.test(item.lineText)) continue;
      // Reviewed developer-only automation/report lines (e.g. Electron selftest scripts and metrics
      // notes) are not player-facing. The patterns live in the reviewed i18n config, scoped to the
      // listed UI files, and only suppress literals on matching source lines.
      if (ignoreLinePatterns.some((re) => re.test(item.lineText))) continue;
      const raw = item.kind === 'template' ? stripTemplateExpressions(item.value) : item.value;
      // Import paths, URLs, data URLs, selectors and CSS declarations are technical, not copy.
      if (/^(?:\.{0,2}\/|https?:|data:|pb:\/\/|\.pb-|#|\$|--)/.test(raw.trim())) continue;
      if (/[{};=<>]\s*[a-z-]+\s*:/.test(raw) && !/\s[A-Z][a-z]+\s/.test(raw)) continue;
      const phrases = raw.match(SENTENCE_RE) ?? [];
      for (const phrase of phrases) {
        const clean = phrase.replace(/\s+/g, ' ').trim();
        // Need at least two natural words; require a lowercase letter after the first word.
        if (clean.replace(/[^A-Za-z]/g, '').length < 6) continue;
        if (allowed.has(clean) || allowed.has(raw.trim())) continue;
        // Common technical phrases: CSS/HTML/SVG declarations and identifiers are not copy.
        if (/^(?:aria-|data-|class|style|viewBox|xmlns|stroke|fill|font|width|height|path|svg)/.test(clean)) continue;
        out.push({ file: rel, line: item.line, text: item.value.replace(/\s+/g, ' ').trim().slice(0, 180), phrase: clean });
      }
    }
  }
  return out;
}

// ───────────────────────────────────────────── content metadata key references

function walkJson(value: unknown, visitor: (holder: Record<string, unknown>, key: string, value: string, path: string) => void, trail = ''): void {
  if (Array.isArray(value)) {
    value.forEach((entry, index) => walkJson(entry, visitor, `${trail}[${index}]`));
    return;
  }
  if (!value || typeof value !== 'object') return;
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (typeof v === 'string') visitor(value as Record<string, unknown>, k, v, trail ? `${trail}.${k}` : k);
    else walkJson(v, visitor, trail ? `${trail}.${k}` : k);
  }
}

const LOCALIZATION_REF_FIELD_RE = /^(?:nameKey|descriptionKey|titleKey|textKey|summaryKey|labelKey|blurbKey|lineKey|toastKey|entryKey)$/;

function readContentMetadataReferences(root: string): { refs: { key: string; path: string; file: string }[]; errors: string[] } {
  const refs: { key: string; path: string; file: string }[] = [];
  const errors: string[] = [];
  const contentDir = path.join(root, 'content');
  const walkDir = (dir: string): void => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) walkDir(p);
      else if (entry.name.endsWith('.json')) {
        const rel = path.relative(root, p).replace(/\\/g, '/');
        try {
          const parsed = JSON.parse(fs.readFileSync(p, 'utf8')) as unknown;
          walkJson(parsed, (_holder, field, value, trail) => {
            if (!LOCALIZATION_REF_FIELD_RE.test(field)) return;
            if (!KEY_RE.test(value)) {
              errors.push(`${rel}: ${trail} = "${value}" is not a valid semantic translation key`);
              return;
            }
            refs.push({ key: value, path: trail, file: rel });
          });
        } catch (err) {
          errors.push(`${rel}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    }
  };
  walkDir(contentDir);
  return { refs, errors };
}

// ───────────────────────────────────────────── audit

interface CatalogRead {
  locale: string;
  files: string[];
  entries: Map<string, CatalogEntry>;
  rawByFile: Map<string, string>;
  fileKeyCounts: Map<string, number>;
  findings: Finding[];
}

function readLocaleCatalogs(root: string, locale: string, sourceLocale: string): CatalogRead {
  const dir = path.join(root, 'locales', locale);
  const files = fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isFile() && e.name.endsWith('.json')).map((e) => e.name).sort() : [];
  const entries = new Map<string, CatalogEntry>();
  const rawByFile = new Map<string, string>();
  const fileKeyCounts = new Map<string, number>();
  const findings: Finding[] = [];
  if (!files.length) {
    findings.push({ severity: 'error', code: 'locale-missing', locale, message: `no catalog directory or JSON catalogs found for ${locale} (expected ${path.relative(root, dir).replace(/\\/g, '/')}/*.json)` });
    return { locale, files, entries, rawByFile, fileKeyCounts, findings };
  }
  for (const file of files) {
    const abs = path.join(dir, file);
    const rel = path.relative(root, abs).replace(/\\/g, '/');
    let raw = '';
    try {
      raw = fs.readFileSync(abs, 'utf8').replace(/^\uFEFF/, '');
    } catch (err) {
      findings.push({ severity: 'error', code: 'catalog-unreadable', locale, file: rel, message: `cannot read catalog: ${err instanceof Error ? err.message : String(err)}` });
      continue;
    }
    rawByFile.set(file, raw);
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      findings.push({ severity: 'error', code: 'invalid-json', locale, file: rel, message: `invalid JSON: ${err instanceof Error ? err.message : String(err)}` });
      continue;
    }
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      findings.push({ severity: 'error', code: 'catalog-shape', locale, file: rel, message: 'catalog top level must be a flat JSON object of key → message' });
      continue;
    }
    try {
      for (const duplicate of findDuplicateJsonKeys(raw)) {
        findings.push({ severity: 'error', code: 'duplicate-key-in-file', locale, file: rel, key: duplicate, message: `duplicate key "${duplicate}" appears more than once in ${file} (JSON.parse would silently keep the last one)` });
      }
    } catch (err) {
      findings.push({ severity: 'error', code: 'invalid-json', locale, file: rel, message: `duplicate-key scan failed: ${err instanceof Error ? err.message : String(err)}` });
    }
    let count = 0;
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      count++;
      if (typeof value !== 'string') {
        findings.push({ severity: 'error', code: 'message-not-string', locale, file: rel, key, message: `message "${key}" must be a string` });
        continue;
      }
      if (!KEY_RE.test(key)) {
        findings.push({ severity: 'error', code: 'invalid-key', locale, file: rel, key, message: `key "${key}" is not a flat semantic dotted key (lowercase/camel segments separated by dots)` });
      }
      if (entries.has(key)) {
        findings.push({ severity: 'error', code: 'duplicate-key', locale, file: rel, key, message: `key "${key}" is also defined in ${entries.get(key)!.file}; keys must be unique across catalogs` });
      } else {
        entries.set(key, { file, value });
      }
      if (!value.trim()) findings.push({ severity: 'error', code: 'empty-message', locale, file: rel, key, message: 'message is empty or whitespace only' });
      else if (value !== value.trim()) findings.push({ severity: 'error', code: 'message-whitespace', locale, file: rel, key, message: `message "${key}" must not start or end with whitespace` });
      if (!isWellFormed(value)) findings.push({ severity: 'error', code: 'invalid-unicode', locale, file: rel, key, message: 'message contains an unpaired UTF-16 surrogate' });
      else if (value.normalize('NFC') !== value) findings.push({ severity: 'warning', code: 'not-nfc', locale, file: rel, key, message: 'message is not NFC-normalised Unicode' });
      if (/\u0000/.test(value)) findings.push({ severity: 'error', code: 'null-byte', locale, file: rel, key, message: 'message contains a NUL character' });
    }
    fileKeyCounts.set(file, count);
  }
  return { locale, files, entries, rawByFile, fileKeyCounts, findings };
}

interface ContentValidationHook {
  (root: string, messages: Record<string, Record<string, string>>, findings: Finding[]): { checked: boolean; references?: number; error?: string };
}

/** Optional node-safe content validator supplied by src/i18n/content-validation.ts (dynamic import keeps tools independent). */
async function runContentValidator(root: string, messages: Record<string, Record<string, string>>, findings: Finding[], report: LocalizationAudit): Promise<void> {
  const candidates = ['src/i18n/content-validation.ts', 'src/i18n/content-validation.js'];
  for (const rel of candidates) {
    const abs = path.join(root, rel);
    if (!fs.existsSync(abs)) continue;
    try {
      const mod = (await import(pathToFileURL(abs).href)) as Record<string, unknown>;
      const fn = (mod.validateContentLocalization ?? mod.validateContentLocalizationFiles) as ((...args: unknown[]) => unknown) | undefined;
      if (typeof fn !== 'function') {
        findings.push({ severity: 'warning', code: 'content-validator-export', file: rel, message: 'content validator module found but no validateContentLocalization export; generic metadata reference checks only' });
        return;
      }
      const result = (await fn({ root, locales: report.locales.map((l) => l.locale), messages })) as unknown;
      if (result && typeof result === 'object') {
        const r = result as { ok?: boolean; errors?: { path?: string; message?: string; key?: string; code?: string }[]; references?: number; findings?: Finding[] };
        for (const f of r.findings ?? []) findings.push(f);
        for (const e of r.errors ?? []) findings.push({ severity: 'error', code: e.code ?? 'content-localization', key: e.key, message: `${e.path ? `${e.path}: ` : ''}${e.message ?? 'invalid content localization'}` });
        if (typeof r.references === 'number') report.content.validationReferences = r.references;
      }
      return;
    } catch (err) {
      findings.push({ severity: 'error', code: 'content-validator-failed', file: rel, message: `content localization validator failed to load/run: ${err instanceof Error ? err.stack ?? err.message : String(err)}` });
      return;
    }
  }
}

export async function runLocalizationAudit(options: { root?: string; now?: string } = {}): Promise<LocalizationAudit> {
  const root = options.root ?? ROOT;
  const config = loadI18nConfig(root);
  const localeConfig = loadLocaleConfig(root);
  const sourceLocale = config.sourceLocale;
  const requiredLocales = [...new Set(config.requiredLocales)];
  const findings: Finding[] = [];
  const push = (severity: Severity, code: string, message: string, extra: Omit<Finding, 'severity' | 'code' | 'message'> = {}): void => {
    findings.push({ severity, code, message, ...extra });
  };

  // locale configuration sanity
  if (!localeConfig.locales.some((l) => l.id === sourceLocale)) push('error', 'locale-config', `locales/locales.json does not list the source locale ${sourceLocale}`);
  if (!requiredLocales.includes(sourceLocale)) push('error', 'locale-config', `requiredLocales in locales/i18n.config.json must include the source locale ${sourceLocale}`);
  for (const loc of requiredLocales) {
    const def = localeConfig.locales.find((l) => l.id === loc);
    if (!def) push('error', 'locale-config', `required locale ${loc} is missing from locales/locales.json`);
    else if (!def.nativeName || !def.nativeName.trim()) push('error', 'locale-config', `locale ${loc} has no nativeName; the language selector must show endonyms`);
  }
  for (const loc of localeConfig.locales) {
    if (!requiredLocales.includes(loc.id)) push('warning', 'locale-config', `locale ${loc.id} is configured in locales/locales.json but not listed in requiredLocales`);
  }
  try {
    const localeDirs = fs.existsSync(path.join(root, 'locales')) ? fs.readdirSync(path.join(root, 'locales'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort() : [];
    for (const dir of localeDirs) {
      if (!localeConfig.locales.some((l) => l.id === dir)) push('error', 'locale-unconfigured', `locales/${dir}/ exists but ${dir} is not configured in locales/locales.json`);
    }
  } catch {
    /* handled by missing locale below */
  }
  for (const pattern of config.allowIdenticalPatterns) {
    try {
      new RegExp(pattern);
    } catch {
      push('error', 'config', `allowIdenticalPatterns entry "${pattern}" is not a valid regular expression`);
    }
  }

  // read catalogs
  const catalogs = new Map<string, CatalogRead>();
  for (const locale of [...new Set([...requiredLocales, ...localeConfig.locales.map((l) => l.id)])]) {
    const read = readLocaleCatalogs(root, locale, sourceLocale);
    catalogs.set(locale, read);
    for (const f of read.findings) {
      f.severity = f.severity === 'error' && (f.code === 'not-nfc') ? 'warning' : f.severity;
      findings.push(f);
    }
  }
  const source = catalogs.get(sourceLocale);
  if (!source) throw new Error(`source locale ${sourceLocale} not readable`);
  const sourceKeys = [...source.entries.keys()].sort();
  const sourceFiles = [...source.files].sort();

  // message template validation + parity
  const messagesByLocale: Record<string, Record<string, string>> = {};
  for (const [locale, read] of catalogs) {
    const plain: Record<string, string> = {};
    for (const [key, entry] of read.entries) plain[key] = entry.value;
    messagesByLocale[locale] = plain;
  }
  const processed = new Map<string, { params: string[]; hasPlural: boolean; hasSelect: boolean }>();
  for (const key of sourceKeys) {
    const entry = source.entries.get(key)!;
    const file = path.join('locales', sourceLocale, entry.file).replace(/\\/g, '/');
    const result = validateMessageTemplate(key, entry.value, true);
    processed.set(`${sourceLocale}:${key}`, result);
    for (const issue of result.issues) push('error', `icu-${issue.code}`, `${key}: ${issue.detail}`, { key, locale: sourceLocale, file });
    // placeholder parity + untranslated checks
    for (const locale of requiredLocales) {
      if (locale === sourceLocale) continue;
      const read = catalogs.get(locale)!;
      const other = read.entries.get(key);
      if (!other) continue; // missing-key reported below
      const r = validateMessageTemplate(key, other.value, false);
      processed.set(`${locale}:${key}`, r);
      for (const issue of r.issues) push('error', `icu-${issue.code}`, `${key}: ${issue.detail}`, { key, locale, file: path.join('locales', locale, other.file).replace(/\\/g, '/') });
      const missing = result.params.filter((p) => !r.params.includes(p));
      const extra = r.params.filter((p) => !result.params.includes(p));
      if (missing.length) push('error', 'parameter-missing', `${key}: ${locale} message is missing interpolation parameter(s) ${missing.map((p) => `{${p}}`).join(', ')} present in ${sourceLocale}`, { key, locale });
      if (extra.length) push('error', 'parameter-extra', `${key}: ${locale} message uses parameter(s) ${extra.map((p) => `{${p}}`).join(', ')} not present in ${sourceLocale}`, { key, locale });
      if (other.value === entry.value && !isLegitimateIdentical(other.value, key, config)) {
        push('error', 'untranslated-identical', `${key}: ${locale} value is identical to ${sourceLocale} English: "${entry.value.slice(0, 100)}${entry.value.length > 100 ? '…' : ''}" (translate it or explicitly allowlist a brand/canonical exception)`, { key, locale });
      }
    }
  }
  // Non-source locales: validate any extra keys too (reported as extra below) and parse ICU for diagnostics.
  for (const locale of requiredLocales) {
    if (locale === sourceLocale) continue;
    const read = catalogs.get(locale)!;
    for (const file of sourceFiles) {
      if (read.files.length && !read.files.includes(file)) push('error', 'catalog-missing', `${locale} is missing catalog ${file} (${sourceFiles.length} expected namespaces)`, { locale, file: `locales/${locale}/${file}` });
    }
    if (!read.files.length) continue;
    for (const file of read.files) if (!sourceFiles.includes(file)) push('error', 'catalog-extra', `${locale} has unexpected catalog ${file}; every catalog must mirror ${sourceLocale}`, { locale, file: `locales/${locale}/${file}` });
    const missingKeys = sourceKeys.filter((k) => !read.entries.has(k));
    const extraKeys = [...read.entries.keys()].filter((k) => !source.entries.has(k)).sort();
    for (const key of missingKeys) push('error', 'missing-translation', `${locale} is missing translation for ${key}`, { key, locale });
    for (const key of extraKeys) push('error', 'extra-translation', `${locale} defines ${key} which does not exist in ${sourceLocale}`, { key, locale, file: path.join('locales', locale, read.entries.get(key)!.file).replace(/\\/g, '/') });
    for (const key of extraKeys) {
      const entry = read.entries.get(key)!;
      const r = validateMessageTemplate(key, entry.value, false);
      for (const issue of r.issues) push('error', `icu-${issue.code}`, `${key}: ${issue.detail}`, { key, locale, file: path.join('locales', locale, entry.file).replace(/\\/g, '/') });
    }
  }

  // used / dynamic / unused keys
  const scan = scanUsedKeys(sourceKeys, { root, dynamicPrefixes: config.dynamicKeyPrefixes });
  for (const key of scan.unused) {
    push('error', 'unused-key', `catalog key "${key}" is not referenced by runtime source or an ID-driven content namespace — remove it or reference it via t()`);
  }
  // literal t()/tr() call references must exist
  const runtimeFiles = [...walkDirFiles(path.join(root, 'src'), ['.ts', '.tsx']), ...walkDirFiles(path.join(root, 'electron'), ['.cjs', '.js', '.mjs'])];
  const referencedCallKeys = new Set<string>();
  const callRe = /\b(?:t|tr)\(\s*['"]([A-Za-z0-9_.-]+)['"]/g;
  for (const file of runtimeFiles) {
    const rel = path.relative(root, file).replace(/\\/g, '/');
    if (rel === 'src/i18n/core.ts' || rel === 'src/i18n/index.ts') continue;
    const text = fs.readFileSync(file, 'utf8');
    for (const m of text.matchAll(callRe)) {
      const key = m[1]!;
      if (!key.includes('.')) continue;
      referencedCallKeys.add(key);
      if (!source.entries.has(key)) push('error', 'referenced-key-unknown', `source references translation key "${key}" via t()/tr() but it is not defined in ${sourceLocale}`, { key, file: rel });
    }
  }
  for (const key of scan.used) {
    if (!referencedCallKeys.has(key) && !(config.dynamicKeyPrefixes ?? []).some((p) => key.startsWith(p))) {
      // A literal reference outside t() can be legitimate (e.g. key passed through a helper table);
      // it's already counted as used. Nothing to report.
    }
  }

  // content metadata key references (generic)
  const content = { metadataKeyReferences: 0, referencedKeys: 0, validationReferences: 0, missingKeyReferences: [] as Finding[] };
  const metaRefs = readContentMetadataReferences(root);
  content.metadataKeyReferences = metaRefs.refs.length;
  content.validationReferences = 0;
  for (const err of metaRefs.errors) push('error', 'content-metadata-key-invalid', err);
  const uniqueRefs = new Set<string>();
  for (const ref of metaRefs.refs) {
    uniqueRefs.add(ref.key);
    for (const locale of requiredLocales) {
      if (!catalogs.get(locale)?.entries.has(ref.key)) {
        const f: Finding = { severity: 'error', code: 'content-key-missing', key: ref.key, locale, file: ref.file, message: `${ref.file} ${ref.path} references ${ref.key}, which is missing from the ${locale} catalog` };
        content.missingKeyReferences.push(f);
        findings.push(f);
      }
    }
  }
  content.referencedKeys = uniqueRefs.size;

  // hardcoded English heuristic
  const hardcoded = scanHardcodedUiText(config, root);
  for (const hit of hardcoded) push('error', 'hardcoded-ui-text', `possible untranslated player-facing text in ${hit.file}:${hit.line}: "${hit.phrase}" — move it into a catalog and call t() (or explicitly allowlist a brand/technical literal)`, { file: hit.file });

  const locales: LocaleAudit[] = [];
  for (const locale of requiredLocales) {
    const read = catalogs.get(locale)!;
    const def = localeConfig.locales.find((l) => l.id === locale);
    let translated = 0;
    let identical = 0;
    let plural = 0;
    let select = 0;
    for (const key of sourceKeys) {
      const entry = read.entries.get(key);
      if (entry && entry.value.trim()) translated++;
      if (entry && source.entries.get(key)?.value === entry.value) identical++;
      const p = processed.get(`${locale}:${key}`);
      if (p?.hasPlural) plural++;
      if (p?.hasSelect) select++;
    }
    const total = sourceKeys.length;
    locales.push({
      locale,
      nativeName: def?.nativeName ?? locale,
      files: read.files.map((file) => ({ file, keys: read.fileKeyCounts.get(file) ?? 0 })),
      keys: total,
      translatedKeys: translated,
      missingKeys: Math.max(0, total - translated),
      identicalKeys: identical,
      pluralMessages: plural,
      selectMessages: select,
      coverage: total ? Math.round((translated / total) * 10_000) / 100 : 100,
    });
  }

  // optional richer content validator (trial IDs, gameplay metadata, coverage counts)
  const report: LocalizationAudit = {
    ok: true,
    generatedAt: options.now ?? new Date().toISOString(),
    sourceLocale,
    requiredLocales,
    locales,
    totals: { keys: sourceKeys.length, catalogs: sourceFiles.length, contentReferences: content.referencedKeys, contentKeys: 0 },
    errors: [],
    warnings: [],
    findings,
    usedLiteralKeys: scan.used,
    dynamicKeys: scan.dynamic,
    unusedKeys: scan.unused,
    content,
    hardcoded,
  };
  // content validator is optional until the content tracks land; avoid dynamic import noise when absent.
  const validatorPath = path.join(root, 'src', 'i18n', 'content-validation.ts');
  if (fs.existsSync(validatorPath)) await runContentValidator(root, messagesByLocale, findings, report);
  report.totals.contentKeys = report.content.validationReferences;
  report.errors = findings.filter((f) => f.severity === 'error');
  report.warnings = findings.filter((f) => f.severity === 'warning');
  report.ok = report.errors.length === 0;
  report.generatedAt = options.now ?? new Date().toISOString();
  return report;
}

function walkDirFiles(dir: string, exts: string[]): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkDirFiles(p, exts));
    else if (exts.some((e) => entry.name.endsWith(e))) out.push(p);
  }
  return out;
}

function summarize(a: LocalizationAudit): string {
  const lines: string[] = [];
  lines.push(`i18n check — ${a.ok ? 'PASS' : 'FAIL'}`);
  lines.push(`  source: ${a.sourceLocale} · ${a.totals.keys} keys in ${a.totals.catalogs} namespaces · required: ${a.requiredLocales.join(', ')}`);
  for (const l of a.locales) lines.push(`  ${l.locale.padEnd(6)} ${l.nativeName.padEnd(8)} ${l.translatedKeys}/${l.keys} keys (${l.coverage.toFixed(2)}%) · ${l.files.length} catalogs · ${l.pluralMessages} plural, ${l.selectMessages} select`);
  lines.push(`  references: ${a.usedLiteralKeys.length} literal keys, ${a.dynamicKeys.length} ID/content-driven keys, ${a.content.metadataKeyReferences} content metadata refs (${a.content.referencedKeys} unique); unused: ${a.unusedKeys.length}; hardcoded UI hits: ${a.hardcoded.length}`);
  if (a.errors.length) {
    lines.push(`  errors (${a.errors.length}):`);
    const shown = a.errors.slice(0, 80);
    for (const f of shown) lines.push(`    [${f.code}] ${f.message}`);
    if (a.errors.length > shown.length) lines.push(`    … ${a.errors.length - shown.length} more (use --json for full list)`);
  }
  if (a.warnings.length) {
    lines.push(`  warnings (${a.warnings.length}):`);
    for (const f of a.warnings.slice(0, 20)) lines.push(`    [${f.code}] ${f.message}`);
  }
  return lines.join('\n');
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  const asJson = process.argv.includes('--json');
  const audit = await runLocalizationAudit();
  if (asJson) console.log(JSON.stringify(audit, null, 2));
  else console.log(summarize(audit));
  if (!audit.ok) process.exit(1);
}
