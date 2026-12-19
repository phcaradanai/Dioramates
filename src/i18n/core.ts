/**
 * DIORAMATES localization engine — pure, renderer-independent, dependency-free.
 *
 * The engine knows nothing about React, Three.js, Rapier, the DOM, Electron or the game
 * simulation. It resolves semantic keys against locale catalogs in a deterministic fallback
 * chain, interpolates named parameters, evaluates locale-aware ICU plural/select branches,
 * records missing-translation diagnostics and caches parsed messages. Formatting helpers use
 * the platform's Intl implementations with the active locale.
 *
 * Adding a language is a catalog + locale-configuration concern; no gameplay or engine code
 * changes are required. Unknown keys never throw: runtime resolution falls back to the default
 * locale and finally to a safe player-facing sentence (never the raw key).
 */

export type MessageParamValue = string | number;
export type MessageParams = Record<string, MessageParamValue>;

export type LocalizationDiagnosticReason = 'missing-message' | 'missing-parameter' | 'malformed-message';

export interface LocalizationDiagnostic {
  /** Semantic key being resolved. */
  key: string;
  /** Locale that was asked for. */
  requestedLocale: string;
  /** Locale where the problem was found (may be the fallback locale). */
  locale: string;
  reason: LocalizationDiagnosticReason;
  detail?: string;
}

export interface LocalizationServiceOptions {
  /** Locale used for first launch when nothing else is chosen and as the final catalog fallback. */
  defaultLocale: string;
  /** Every locale the engine may activate. Tags are canonical BCP-47-ish ids such as en-US or th-TH. */
  supportedLocales: readonly string[];
  /** locale id → flat semantic key → message template. */
  messages: Readonly<Record<string, Readonly<Record<string, string>>>>;
  /** Safe player-facing sentences by language (or full locale), used only when no catalog has the key. */
  safeFallbacks?: Readonly<Record<string, string>>;
  /** When true (development), record and log missing keys/parameters once. Production still records bounded diagnostics silently. */
  debug?: boolean;
  logger?: (message: string) => void;
  maxDiagnostics?: number;
  maxRenderedCache?: number;
  maxParsedCache?: number;
}

export interface ResolvedMessage {
  text: string;
  /** Locale whose catalog supplied the message; null when the safe fallback was used. */
  locale: string | null;
  fallback: boolean;
}

/**
 * Safe, friendly last resort. These sentences never contain a key, an identifier or a stack trace.
 * They are constants rather than catalog lookups so a broken catalog cannot recurse into itself.
 */
export const SAFE_FALLBACKS: Readonly<Record<string, string>> = Object.freeze({
  en: 'Something cosy is on its way.',
  th: 'มีอะไรน่ารัก ๆ กำลังจะมาถึงนะ',
});

const DEFAULT_SAFE_FALLBACK = SAFE_FALLBACKS.en!;
const ASCII_LETTER = /[A-Za-z]/;

function canonicalTag(tag: string): string {
  return String(tag ?? '').trim().replace(/_/g, '-').toLowerCase();
}

function primaryLanguage(tag: string): string {
  return canonicalTag(tag).split('-')[0] ?? '';
}

/** Normalise a BCP-47-ish language tag; `th`, `th_TH`, `TH-th` → `th-th` for comparison. */
export function normalizeLocaleTag(tag: string | null | undefined): string {
  return canonicalTag(tag ?? '');
}

/**
 * Pick the best supported locale for a tag, or null when the engine has no catalog for it.
 * Exact tags win; then a same-language locale (th → th-TH, en-GB → en-US).
 */
export function matchSupportedLocale(tag: string | null | undefined, supported: readonly string[]): string | null {
  const wanted = canonicalTag(tag ?? '');
  if (!wanted) return null;
  const exact = supported.find((locale) => canonicalTag(locale) === wanted);
  if (exact) return exact;
  const base = primaryLanguage(wanted);
  if (!base) return null;
  return supported.find((locale) => primaryLanguage(locale) === base) ?? null;
}

// ───────────────────────────────────────────── tiny ICU-lite message parser
//
// Supported syntax (deliberately small, validated by tools/i18n-check.ts):
//   {name}                                      named parameter
//   {count, plural, offset:1 =0 {…} one {# …} other {# …}}   locale-aware plural branch
//   {choice, select, rain {…} snow {…} other {…}}            exact-value select branch
// Inside a plural branch `#` is replaced with the locale-formatted count (minus offset).
// Branch bodies may contain further parameters, selects and plurals. Apostrophe quoting is not
// part of the supported syntax; messages never need literal braces.

export type MessageNode =
  | string
  | { type: 'param'; name: string }
  | { type: 'plural'; name: string; offset: number; options: Record<string, MessageNode[]> }
  | { type: 'select'; name: string; options: Record<string, MessageNode[]> };

export interface ParseResult {
  nodes: MessageNode[];
  error?: string;
}

class MessageParser {
  private readonly src: string;
  private i = 0;
  constructor(src: string) {
    this.src = src;
  }

  parse(): MessageNode[] {
    return this.parseNodes(false, false);
  }

  private parseNodes(inPlural: boolean, stopAtBrace: boolean): MessageNode[] {
    const out: MessageNode[] = [];
    let text = '';
    const flush = (): void => {
      if (text) {
        out.push(text);
        text = '';
      }
    };
    while (this.i < this.src.length) {
      const ch = this.src[this.i]!;
      if (ch === '}' && stopAtBrace) break;
      if (ch === '{') {
        flush();
        out.push(this.parseBrace(inPlural));
        continue;
      }
      if (ch === '#') {
        // `#` is only special directly inside plural branches. Nested braces (parameters,
        // selects, nested plurals) are consumed by recursive parseBrace calls.
        if (inPlural) {
          flush();
          out.push({ type: 'param', name: '__hash__' });
        } else text += ch;
        this.i++;
        continue;
      }
      // A bare `}` outside a branch is ordinary text in this tiny grammar; validation flags it.
      text += ch;
      this.i++;
    }
    flush();
    return out;
  }

  private ws(): void {
    while (this.i < this.src.length && /\s/.test(this.src[this.i]!)) this.i++;
  }

  private parseBrace(inPlural: boolean): MessageNode {
    // consumes '{'
    this.i++;
    this.ws();
    let name = '';
    while (this.i < this.src.length && !/[,}\s]/.test(this.src[this.i]!)) name += this.src[this.i++]!;
    this.ws();
    if (this.src[this.i] === '}') {
      this.i++;
      if (!name) throw new Error('empty placeholder');
      return { type: 'param', name };
    }
    if (this.src[this.i] !== ',') throw new Error(`expected "," after {${name}`);
    this.i++;
    this.ws();
    let kind = '';
    while (this.i < this.src.length && !/[,}\s]/.test(this.src[this.i]!)) kind += this.src[this.i++]!;
    if (kind !== 'plural' && kind !== 'select') throw new Error(`unsupported formatter "${kind}"`);
    this.ws();
    if (this.src[this.i] !== ',') throw new Error(`expected "," after ${kind}`);
    this.i++;
    this.ws();
    const options: Record<string, MessageNode[]> = {};
    let offset = 0;
    for (;;) {
      this.ws();
      if (this.i >= this.src.length) throw new Error('unterminated branch');
      if (this.src[this.i] === '}') {
        this.i++;
        break;
      }
      // comma separators between branches are optional, but tolerated
      if (this.src[this.i] === ',') {
        this.i++;
        continue;
      }
      if (kind === 'plural' && this.src.startsWith('offset:', this.i)) {
        this.i += 'offset:'.length;
        this.ws();
        let num = '';
        while (this.i < this.src.length && /[0-9]/.test(this.src[this.i]!)) num += this.src[this.i++]!;
        if (!num) throw new Error('offset needs a non-negative integer');
        offset = Number(num);
        continue;
      }
      let selector = '';
      while (this.i < this.src.length && !/[\s{]/.test(this.src[this.i]!)) selector += this.src[this.i++]!;
      if (!selector) throw new Error(`expected a ${kind} selector`);
      this.ws();
      if (this.src[this.i] !== '{') throw new Error(`expected "{" after ${kind} selector "${selector}"`);
      this.i++;
      const branch = this.parseNodes(kind === 'plural', true);
      if (this.src[this.i] !== '}') throw new Error(`missing "}" after ${kind} branch "${selector}"`);
      this.i++;
      if (Object.hasOwn(options, selector)) throw new Error(`duplicate ${kind} selector "${selector}"`);
      options[selector] = branch;
    }
    if (!Object.keys(options).length) throw new Error(`${kind} needs at least one branch`);
    if (kind === 'plural' && !Object.hasOwn(options, 'other')) throw new Error('plural needs an "other" branch');
    if (kind === 'plural') return { type: 'plural', name, offset, options };
    return { type: 'select', name, options };
  }
}

/** Parse a message template. Never throws: malformed syntax returns the raw text as one literal node plus `error`. */
export function parseMessage(template: string): ParseResult {
  try {
    return { nodes: new MessageParser(template).parse() };
  } catch (err) {
    return { nodes: [template], error: err instanceof Error ? err.message : String(err) };
  }
}

function collectParamNames(nodes: readonly MessageNode[], out: Set<string>): void {
  for (const node of nodes) {
    if (typeof node === 'string') continue;
    if (node.type === 'param') {
      if (node.name !== '__hash__') out.add(node.name);
    } else {
      out.add(node.name);
      for (const body of Object.values(node.options)) collectParamNames(body, out);
    }
  }
}

/** Every parameter name a template references (used by catalog validation and tests). */
export function messageParameterNames(template: string): string[] {
  const parsed = parseMessage(template);
  const names = new Set<string>();
  collectParamNames(parsed.nodes, names);
  return [...names].sort();
}

/** Branch selectors for a template; validator compares the plural/select skeleton across locales. */
export function messageBranchSkeleton(template: string): string[] {
  const parsed = parseMessage(template);
  const out: string[] = [];
  const walk = (nodes: readonly MessageNode[], path: string): void => {
    for (const node of nodes) {
      if (typeof node === 'string') continue;
      if (node.type === 'param') continue;
      const selectors = Object.keys(node.options).sort().join('|');
      out.push(`${path}${node.type}:${node.name}:${selectors}`);
      for (const [selector, body] of Object.entries(node.options)) walk(body, `${path}${node.name}=${selector}/`);
    }
  };
  walk(parsed.nodes, '');
  return out;
}

export interface RenderOptions {
  locale: string;
  requestedLocale: string;
  formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
  onDiagnostic: (reason: LocalizationDiagnosticReason, detail: string) => void;
  /** Called at most once per distinct problem during this render. */
  seen: Set<string>;
}

const HASH_PARAM = '__hash__';

function lookupParam(params: MessageParams, name: string): MessageParamValue | undefined {
  return Object.hasOwn(params, name) ? params[name] : undefined;
}

/** Render parsed nodes for one locale. Pure aside from diagnostic callbacks. */
export function renderMessageNodes(nodes: readonly MessageNode[], params: MessageParams, opts: RenderOptions): string {
  let out = '';
  const note = (reason: LocalizationDiagnosticReason, detail: string): void => {
    const sig = `${reason}:${detail}`;
    if (opts.seen.has(sig)) return;
    opts.seen.add(sig);
    opts.onDiagnostic(reason, detail);
  };
  for (const node of nodes) {
    if (typeof node === 'string') {
      out += node;
      continue;
    }
    if (node.type === 'param') {
      if (node.name === HASH_PARAM) {
        // A stray `#` outside a plural count: validation catches it; render it as plain text.
        out += '#';
        continue;
      }
      const value = lookupParam(params, node.name);
      if (value === undefined) {
        note('missing-parameter', node.name);
        continue;
      }
      out += typeof value === 'number' && Number.isFinite(value) ? opts.formatNumber(value) : String(value);
      continue;
    }
    if (node.type === 'plural') {
      const raw = lookupParam(params, node.name);
      const count = typeof raw === 'number' ? raw : Number(raw);
      if (raw === undefined || !Number.isFinite(count)) {
        note('missing-parameter', node.name);
        continue;
      }
      const adjusted = count - node.offset;
      const plural = new Intl.PluralRules(opts.locale);
      const exact = `=${count}`;
      const branch = node.options[exact] ?? node.options[plural.select(adjusted)] ?? node.options.other;
      if (!branch) {
        note('malformed-message', `plural ${node.name} has no usable branch`);
        continue;
      }
      const hashParams: MessageParams = { ...params, [HASH_PARAM]: adjusted };
      out += renderWithHash(branch, hashParams, opts, opts.formatNumber(adjusted));
      continue;
    }
    if (node.type === 'select') {
      const raw = lookupParam(params, node.name);
      if (raw === undefined) {
        note('missing-parameter', node.name);
        continue;
      }
      const branch = node.options[String(raw)] ?? node.options.other;
      if (!branch) {
        note('malformed-message', `select ${node.name} has no "other" branch`);
        continue;
      }
      out += renderMessageNodes(branch, params, opts);
    }
  }
  return out;
}

/** Render a plural branch where `#` is the pre-formatted count. Uses the same recursive walker. */
function renderWithHash(nodes: readonly MessageNode[], params: MessageParams, opts: RenderOptions, hashText: string): string {
  let out = '';
  for (const node of nodes) {
    if (typeof node === 'string') out += node;
    else if (node.type === 'param') {
      if (node.name === HASH_PARAM) out += hashText;
      else {
        const value = lookupParam(params, node.name);
        if (value === undefined) {
          const sig = `missing-parameter:${node.name}`;
          if (!opts.seen.has(sig)) {
            opts.seen.add(sig);
            opts.onDiagnostic('missing-parameter', node.name);
          }
        } else out += typeof value === 'number' && Number.isFinite(value) ? opts.formatNumber(value) : String(value);
      }
    } else if (node.type === 'plural') {
      const raw = lookupParam(params, node.name);
      const count = typeof raw === 'number' ? raw : Number(raw);
      if (raw === undefined || !Number.isFinite(count)) {
        const sig = `missing-parameter:${node.name}`;
        if (!opts.seen.has(sig)) {
          opts.seen.add(sig);
          opts.onDiagnostic('missing-parameter', node.name);
        }
        continue;
      }
      const adjusted = count - node.offset;
      const branch = node.options[`=${count}`] ?? node.options[new Intl.PluralRules(opts.locale).select(adjusted)] ?? node.options.other;
      if (branch) out += renderWithHash(branch, { ...params, [HASH_PARAM]: adjusted }, opts, opts.formatNumber(adjusted));
    } else {
      const raw = lookupParam(params, node.name);
      if (raw === undefined) {
        const sig = `missing-parameter:${node.name}`;
        if (!opts.seen.has(sig)) {
          opts.seen.add(sig);
          opts.onDiagnostic('missing-parameter', node.name);
        }
        continue;
      }
      const branch = node.options[String(raw)] ?? node.options.other;
      if (branch) out += renderWithHash(branch, params, opts, hashText);
    }
  }
  return out;
}

// ───────────────────────────────────────────── service

export class LocalizationService {
  private readonly options: LocalizationServiceOptions;
  private readonly supported: string[];
  private readonly defaultLocale: string;
  private readonly messages: Record<string, Record<string, string>>;
  private currentLocale: string;
  private readonly listeners = new Set<(locale: string) => void>();
  private readonly diagnostics: LocalizationDiagnostic[] = [];
  private readonly loggedDiagnostics = new Set<string>();
  private readonly parsedCache = new Map<string, MessageNode[]>();
  private readonly renderedCache = new Map<string, string>();
  private readonly debug: boolean;

  constructor(options: LocalizationServiceOptions) {
    if (!options.supportedLocales.length) throw new Error('localization needs at least one supported locale');
    this.options = options;
    this.supported = [...options.supportedLocales];
    this.defaultLocale = matchSupportedLocale(options.defaultLocale, this.supported) ?? this.supported[0]!;
    this.currentLocale = this.defaultLocale;
    this.messages = {};
    for (const locale of this.supported) {
      const source = options.messages[locale] ?? {};
      const clean: Record<string, string> = {};
      for (const [key, value] of Object.entries(source)) if (typeof value === 'string') clean[key] = value;
      this.messages[locale] = clean;
    }
    this.debug = options.debug === true;
  }

  get locale(): string {
    return this.currentLocale;
  }

  get defaultLocaleId(): string {
    return this.defaultLocale;
  }

  get supportedLocaleIds(): readonly string[] {
    return this.supported;
  }

  /** Resolve an arbitrary tag to a supported canonical locale, or null when unsupported. */
  match(tag: string | null | undefined): string | null {
    return matchSupportedLocale(tag, this.supported);
  }

  /** Activate a locale. Unsupported tags fall back to the default locale; returns the active locale. */
  setLocale(tag: string | null | undefined): string {
    const next = this.match(tag) ?? this.defaultLocale;
    if (next !== this.currentLocale) {
      this.currentLocale = next;
      for (const listener of [...this.listeners]) {
        try {
          listener(next);
        } catch (err) {
          if (this.debug) this.log(`[i18n] locale listener failed: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    }
    return this.currentLocale;
  }

  /** Subscribe to language switches. Returns an unsubscribe function. Listeners run synchronously after the locale changes. */
  subscribe(listener: (locale: string) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Deterministic fallback chain for a requested locale:
   * requested catalog → same-language catalog (if another region exists) → default locale.
   * The safe sentence is appended only if every catalog misses.
   */
  fallbackChain(locale: string): string[] {
    const canonical = this.match(locale) ?? this.defaultLocale;
    const chain: string[] = [canonical];
    const base = primaryLanguage(canonical);
    for (const other of this.supported) {
      if (other !== canonical && primaryLanguage(other) === base) chain.push(other);
    }
    if (!chain.includes(this.defaultLocale)) chain.push(this.defaultLocale);
    return chain;
  }

  private safeFallback(locale: string): string {
    const table = this.options.safeFallbacks ?? SAFE_FALLBACKS;
    const full = table[locale];
    if (full) return full;
    const base = primaryLanguage(locale);
    return table[base] ?? table.en ?? DEFAULT_SAFE_FALLBACK;
  }

  private recordDiagnostic(diag: LocalizationDiagnostic): void {
    const max = this.options.maxDiagnostics ?? 200;
    if (this.diagnostics.length >= max) {
      // Keep the newest unique problems bounded; replace the oldest slot silently.
      this.diagnostics.shift();
    }
    this.diagnostics.push(diag);
    if (!this.debug) return;
    const sig = `${diag.requestedLocale}|${diag.key}|${diag.reason}|${diag.locale}|${diag.detail ?? ''}`;
    if (this.loggedDiagnostics.has(sig)) return;
    this.loggedDiagnostics.add(sig);
    this.log(`[i18n] ${diag.reason} for "${diag.key}" (requested ${diag.requestedLocale}, locale ${diag.locale})${diag.detail ? `: ${diag.detail}` : ''} — using safe fallback.`);
  }

  private log(message: string): void {
    if (this.options.logger) this.options.logger(message);
    else if (this.debug && typeof console !== 'undefined') console.warn(message);
  }

  hasMessage(key: string, locale?: string): boolean {
    const tag = this.match(locale) ?? this.currentLocale;
    return Object.hasOwn(this.messages[tag] ?? {}, key);
  }

  /** Raw catalog value (for validation/tools); does not resolve fallbacks. */
  rawMessage(key: string, locale?: string): string | undefined {
    const tag = this.match(locale) ?? this.currentLocale;
    const table = this.messages[tag];
    return table && Object.hasOwn(table, key) ? table[key] : undefined;
  }

  private parsed(locale: string, key: string, template: string): MessageNode[] {
    const cacheKey = `${locale}\u0000${key}`;
    const hit = this.parsedCache.get(cacheKey);
    if (hit) return hit;
    const parsed = parseMessage(template);
    if (parsed.error) {
      this.recordDiagnostic({ key, requestedLocale: locale, locale, reason: 'malformed-message', detail: parsed.error });
    }
    const max = this.options.maxParsedCache ?? 4096;
    if (this.parsedCache.size >= max) {
      const oldest = this.parsedCache.keys().next().value;
      if (oldest !== undefined) this.parsedCache.delete(oldest);
    }
    this.parsedCache.set(cacheKey, parsed.nodes);
    return parsed.nodes;
  }

  private cacheRendered(cacheKey: string, text: string): void {
    const max = this.options.maxRenderedCache ?? 2048;
    if (this.renderedCache.size >= max && !this.renderedCache.has(cacheKey)) {
      const oldest = this.renderedCache.keys().next().value;
      if (oldest !== undefined) this.renderedCache.delete(oldest);
    }
    this.renderedCache.set(cacheKey, text);
  }

  /**
   * Resolve a key for an explicit locale (defaults to the active locale), returning the chosen
   * catalog locale and whether a fallback supplied the text. Never throws.
   */
  resolve(key: string, params: MessageParams = {}, locale?: string): ResolvedMessage {
    const requested = this.match(locale) ?? this.currentLocale;
    const chain = this.fallbackChain(requested);
    for (const candidate of chain) {
      const table = this.messages[candidate];
      if (!table || !Object.hasOwn(table, key)) continue;
      const template = table[key]!;
      let rendered: string;
      try {
        const nodes = this.parsed(candidate, key, template);
        const seen = new Set<string>();
        rendered = renderMessageNodes(nodes, params, {
          locale: candidate,
          requestedLocale: requested,
          formatNumber: (value, options) => this.formatNumber(value, options, candidate),
          seen,
          onDiagnostic: (reason, detail) => this.recordDiagnostic({ key, requestedLocale: requested, locale: candidate, reason, detail }),
        });
      } catch (err) {
        // Defensive: a malformed message must never crash gameplay; fall through to the next catalog.
        this.recordDiagnostic({ key, requestedLocale: requested, locale: candidate, reason: 'malformed-message', detail: err instanceof Error ? err.message : String(err) });
        continue;
      }
      return { text: rendered, locale: candidate, fallback: candidate !== requested };
    }
    this.recordDiagnostic({ key, requestedLocale: requested, locale: requested, reason: 'missing-message' });
    return { text: this.safeFallback(requested), locale: null, fallback: true };
  }

  /**
   * Translate a semantic key. Results (including plural/select and formatted numbers) are cached
   * by locale + key + parameter values so repeated panel paints do not re-parse templates.
   * Missing keys fall back to English and then to a safe friendly sentence; raw keys never ship.
   */
  translate(key: string, params: MessageParams = {}, locale?: string): string {
    const requested = this.match(locale) ?? this.currentLocale;
    // Build a stable cache signature; parameter order in the object must not matter.
    let sig = '';
    const names = Object.keys(params).sort();
    for (const name of names) {
      const value = params[name];
      sig += `${name}\u001f${typeof value === 'number' ? `n:${value}` : `s:${value}`}\u001e`;
    }
    const cacheKey = `${requested}\u0000${key}\u0000${sig}`;
    const hit = this.renderedCache.get(cacheKey);
    if (hit !== undefined) return hit;
    const resolved = this.resolve(key, params, requested);
    this.cacheRendered(cacheKey, resolved.text);
    return resolved.text;
  }

  /** Bounded copy of runtime missing/malformed diagnostics collected so far. */
  getDiagnostics(): LocalizationDiagnostic[] {
    return this.diagnostics.map((d) => ({ ...d }));
  }

  clearDiagnostics(): void {
    this.diagnostics.length = 0;
    this.loggedDiagnostics.clear();
  }

  /** Cache statistics for performance evidence/tests. */
  cacheStats(): { parsed: number; rendered: number; diagnostics: number } {
    return { parsed: this.parsedCache.size, rendered: this.renderedCache.size, diagnostics: this.diagnostics.length };
  }

  // ───────────────────────────────────────────── locale-aware formatting

  formatNumber(value: number, options: Intl.NumberFormatOptions = {}, locale?: string): string {
    const tag = this.match(locale) ?? this.currentLocale;
    const safe = Number.isFinite(value) ? value : 0;
    try {
      return new Intl.NumberFormat(tag, options).format(safe);
    } catch {
      return String(safe);
    }
  }

  /** Compact display number (12,345 → 12.3k in English; localized suffix in other locales). */
  formatCompactNumber(value: number, locale?: string): string {
    const tag = this.match(locale) ?? this.currentLocale;
    const safe = Number.isFinite(value) ? value : 0;
    const abs = Math.abs(safe);
    try {
      if (abs < 10000) return this.formatNumber(safe, { maximumFractionDigits: 0, useGrouping: false }, tag);
      const text = new Intl.NumberFormat(tag, { notation: 'compact', compactDisplay: 'short', maximumFractionDigits: 1 }).format(safe);
      // The game's established compact style is lowercase k/m for Latin suffixes; Intl emits K/M.
      return primaryLanguage(tag) === 'en' ? text.replace(/([0-9])K$/u, '$1k').replace(/([0-9])M$/u, '$1m') : text;
    } catch {
      return String(safe);
    }
  }

  /** Format a fraction (0.55 → 55% in English). Uses the active locale's percent pattern. */
  formatPercent(fraction: number, digits = 0, locale?: string): string {
    const tag = this.match(locale) ?? this.currentLocale;
    const safe = Number.isFinite(fraction) ? fraction : 0;
    try {
      return new Intl.NumberFormat(tag, { style: 'percent', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(safe);
    } catch {
      return `${Math.round(safe * 100)}%`;
    }
  }

  /** Currency formatting for ISO codes (e.g. USD/THB) using Intl. Resource counters use formatResource. */
  formatCurrency(amount: number, currency: string, options: Intl.NumberFormatOptions = {}, locale?: string): string {
    const tag = this.match(locale) ?? this.currentLocale;
    const safe = Number.isFinite(amount) ? amount : 0;
    try {
      return new Intl.NumberFormat(tag, { style: 'currency', currency, ...options }).format(safe);
    } catch {
      return `${this.formatNumber(safe, {}, tag)} ${currency}`;
    }
  }

  formatList(items: readonly string[], options: Intl.ListFormatOptions = {}, locale?: string): string {
    const tag = this.match(locale) ?? this.currentLocale;
    const clean = items.map((item) => String(item));
    if (!clean.length) return '';
    try {
      return new Intl.ListFormat(tag, { style: 'long', type: 'conjunction', ...options }).format(clean);
    } catch {
      return clean.join(', ');
    }
  }

  formatTime(value: Date | number, options: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' }, locale?: string): string {
    const tag = this.match(locale) ?? this.currentLocale;
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    try {
      return new Intl.DateTimeFormat(tag, options).format(date);
    } catch {
      return '';
    }
  }

  formatDate(value: Date | number, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }, locale?: string): string {
    const tag = this.match(locale) ?? this.currentLocale;
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    try {
      return new Intl.DateTimeFormat(tag, options).format(date);
    } catch {
      return '';
    }
  }

  formatDateTime(value: Date | number, options: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' }, locale?: string): string {
    return this.formatTime(value, options, locale);
  }

  /** "Today, 9:12 AM" / "Yesterday, 9:12 AM" / "Dec 3" — localized by Intl + catalog templates. */
  formatRelativeDay(value: Date | number, now: Date | number = Date.now(), locale?: string): string {
    const tag = this.match(locale) ?? this.currentLocale;
    const date = value instanceof Date ? value : new Date(value);
    const ref = now instanceof Date ? now : new Date(now);
    if (Number.isNaN(date.getTime()) || Number.isNaN(ref.getTime())) return '';
    const dayOf = (d: Date): number => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    const diff = Math.round((dayOf(ref) - dayOf(date)) / 86_400_000);
    if (diff === 0) return this.translate('format.relative.today', { time: this.formatTime(date, { hour: 'numeric', minute: '2-digit' }, tag) }, tag);
    if (diff === 1) return this.translate('format.relative.yesterday', { time: this.formatTime(date, { hour: 'numeric', minute: '2-digit' }, tag) }, tag);
    return this.formatDate(date, { month: 'short', day: 'numeric' }, tag);
  }

  /**
   * Duration formatting. `compact` mirrors the game's countdown pills (45s / 12m / 1h 05m);
   * `long` writes natural units with locale-aware plural rules. Both derive their words from
   * format.duration.* catalog entries, so a new language supplies only its own phrasing.
   */
  formatDuration(seconds: number, style: 'compact' | 'long' = 'compact', locale?: string): string {
    const tag = this.match(locale) ?? this.currentLocale;
    const total = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
    const key = (suffix: string): string => `format.duration.${style}.${suffix}`;
    if (style === 'compact') {
      if (total < 60) return this.translate(key('seconds'), { seconds: this.formatNumber(total, { useGrouping: false, maximumFractionDigits: 0 }, tag) }, tag);
      const m = Math.floor(total / 60);
      if (m < 60) return this.translate(key('minutes'), { minutes: this.formatNumber(m, { useGrouping: false, maximumFractionDigits: 0 }, tag) }, tag);
      const h = Math.floor(m / 60);
      const mins = String(m % 60).padStart(2, '0');
      return this.translate(key('hours_minutes'), { hours: this.formatNumber(h, { useGrouping: false, maximumFractionDigits: 0 }, tag), minutes: mins }, tag);
    }
    if (total < 60) return this.translate(key('seconds'), { seconds: total }, tag);
    const m = Math.floor(total / 60);
    if (m < 60) return this.translate(key('minutes'), { minutes: m }, tag);
    const h = Math.floor(m / 60);
    if (h < 24) {
      const mins = m % 60;
      return mins === 0 ? this.translate(key('hours'), { hours: h }, tag) : this.translate(key('hours_minutes'), { hours: h, minutes: mins }, tag);
    }
    const days = Math.floor(h / 24);
    const restH = h % 24;
    return restH === 0 ? this.translate(key('days'), { days }, tag) : this.translate(key('days_hours'), { days, hours: restH }, tag);
  }

  /**
   * Resource counters (Dew, Stardust, wish tickets) use the resource.* messages so the number,
   * unit and any plural agreement are one translated sentence rather than concatenated fragments.
   */
  formatResource(amount: number, resource: string, options: { compact?: boolean } = {}, locale?: string): string {
    const tag = this.match(locale) ?? this.currentLocale;
    const safe = Number.isFinite(amount) ? amount : 0;
    // Compact labels (e.g. "12.3k dew") display the already-shortened number as text; plural
    // selection only applies to the full-precision form, which passes a real number to ICU.
    const amountParam: string | number = options.compact ? this.formatCompactNumber(safe, tag) : safe;
    return this.translate(`resource.${resource}.amount`, { amount: amountParam }, tag);
  }
}

export function isAsciiUserFacingText(text: string): boolean {
  return ASCII_LETTER.test(text) && !/[\u0E00-\u0E7F]/.test(text);
}
