/**
 * Localization microbenchmark (pure Node, no Electron): measures catalog load, cold render of every
 * English/Thai message, cached lookup throughput, parameterized/plural throughput and locale-switch
 * listener fan-out. Proves the engine caches parsed templates and rendered results and quantifies
 * the tiny cost of copy resolution; it is not a substitute for real Electron frame measurements
 * (see localization-perf.mjs).
 *
 *   node tools/evidence/localization-microbench.mjs
 *   writes reports/production/localization/microbench.json
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { performance } from 'node:perf_hooks';
import { LocalizationService, messageParameterNames } from '../../src/i18n/core.ts';

const ROOT = process.cwd();
const LOCALES = path.join(ROOT, 'locales');
const OUT = path.join(ROOT, 'reports', 'production', 'localization');
fs.mkdirSync(OUT, { recursive: true });
const now = () => performance.now();
const round = (n, d = 2) => +n.toFixed(d);

function loadLocale(locale) {
  const dir = path.join(LOCALES, locale);
  const table = {};
  let bytes = 0;
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const raw = fs.readFileSync(path.join(dir, file), 'utf8');
    bytes += Buffer.byteLength(raw);
    Object.assign(table, JSON.parse(raw));
  }
  return { table, bytes, files: fs.readdirSync(dir).filter((f) => f.endsWith('.json')).length };
}

const t0 = now();
const en = loadLocale('en-US');
const th = loadLocale('th-TH');
const loadMs = now() - t0;
const keys = Object.keys(en.table).sort();
const paramsFor = (key, localeTable) => {
  const names = messageParameterNames(localeTable[key] ?? en.table[key] ?? '');
  const out = {};
  for (const name of names) {
    if (['count', 'n', 'amount', 'seconds', 'minutes', 'hours', 'days', 'plots', 'tiles', 'owned', 'capacity', 'rate', 'placed', 'slots', 'changes', 'closeIn', 'threshold', 'awake', 'usable'].includes(name)) out[name] = 2;
    else if (name === 'who') out[name] = 'other';
    else out[name] = 'Sprig';
  }
  return out;
};
const service = new LocalizationService({
  defaultLocale: 'en-US',
  supportedLocales: ['th-TH', 'en-US'],
  messages: { 'en-US': en.table, 'th-TH': th.table },
  debug: false,
  maxRenderedCache: 4096,
});

// Cold render: first resolution of every key in each locale (parses ICU and renders).
function coldRender(locale) {
  service.clearDiagnostics();
  service.setLocale(locale);
  // Clear caches by recreating the service so each locale pays its own cold parse.
  const s = new LocalizationService({ defaultLocale: 'en-US', supportedLocales: ['th-TH', 'en-US'], messages: { 'en-US': en.table, 'th-TH': th.table }, debug: false, maxRenderedCache: 4096 });
  s.setLocale(locale);
  const start = now();
  let chars = 0;
  for (const key of keys) {
    const text = s.translate(key, paramsFor(key, locale === 'th-TH' ? th.table : en.table), locale);
    chars += text.length;
  }
  const ms = now() - start;
  return { locale, keys: keys.length, ms: round(ms), usPerKey: round((ms * 1000) / keys.length), chars, diagnostics: s.getDiagnostics().length, cache: s.cacheStats() };
}
const cold = [coldRender('en-US'), coldRender('th-TH')];

function bench(label, locale, iterations, fn) {
  service.setLocale(locale);
  // warm up
  for (let i = 0; i < Math.min(1000, iterations); i++) fn(i);
  const start = now();
  let sink = 0;
  for (let i = 0; i < iterations; i++) sink += fn(i).length;
  const ms = now() - start;
  return { label, locale, iterations, ms: round(ms), opsPerSec: Math.round(iterations / (ms / 1000)), nsPerOp: round((ms * 1e6) / iterations, 1), sink };
}

// The catalog keys used in real hot-ish UI paths (panel repaint copy), plus a plural/select message.
const cachedKey = 'ui.onboarding.welcome.body';
const paramKey = 'ui.onboarding.hatching.bodyWithEggs';
const selectKey = keys.find((k) => en.table[k]?.includes(', select,')) ?? 'ui.settings.status.facts';
const pluralKey = keys.find((k) => en.table[k]?.includes(', plural,')) ?? 'ui.onboarding.hatching.bodyWithEggs';
const cached = [
  bench('cached static copy (panel repaint)', 'en-US', 200_000, () => service.translate(cachedKey, {}, 'en-US')),
  bench('cached static copy (panel repaint)', 'th-TH', 200_000, () => service.translate(cachedKey, {}, 'th-TH')),
  bench('cached parameterized message', 'en-US', 100_000, (i) => service.translate(paramKey, { summary: `Next egg ${i % 60}m` }, 'en-US')),
  bench('cached parameterized message', 'th-TH', 100_000, (i) => service.translate(paramKey, { summary: `ไข่ถัดไป ${i % 60} นาที` }, 'th-TH')),
  bench('parameterized plural message', 'en-US', 100_000, (i) => service.translate(pluralKey, { ...paramsFor(pluralKey, en.table), count: (i % 5) }, 'en-US')),
  bench('parameterized plural message', 'th-TH', 100_000, (i) => service.translate(pluralKey, { ...paramsFor(pluralKey, th.table), count: (i % 5) }, 'th-TH')),
  bench('select message', 'en-US', 50_000, (i) => service.translate(selectKey, { ...paramsFor(selectKey, en.table), eased: i % 2 ? 'yes' : 'no' }, 'en-US')),
];

// Language switch fan-out (what the real UI pays when the player changes language).
let notified = 0;
const unsub = service.subscribe(() => { notified++; });
const switchStart = now();
const SWITCHES = 10_000;
for (let i = 0; i < SWITCHES; i++) service.setLocale(i % 2 ? 'th-TH' : 'en-US');
const switchMs = now() - switchStart;
unsub();
const switches = { switches: SWITCHES, ms: round(switchMs), usPerSwitch: round((switchMs * 1000) / SWITCHES, 1), notifications: notified, note: 'one synchronous listener; the overlay subscribes once for locale changes' };

// Compare uncached (fresh service each lookup? too slow) vs cached: first-call parse cost shown by cold render.
const renderedCacheHit = (() => {
  const s = new LocalizationService({ defaultLocale: 'en-US', supportedLocales: ['en-US'], messages: { 'en-US': en.table }, debug: false });
  const key = sortedKey(en.table, ', plural,');
  if (!key) return null;
  const params = { ...paramsFor(key, en.table), count: 2 };
  const start = now();
  for (let i = 0; i < 100_000; i++) s.translate(key, params);
  const ms = now() - start;
  return { key, opsPerSec: Math.round(100_000 / (ms / 1000)), parsedTemplates: s.cacheStats().parsed };
})();
function sortedKey(table, needle) {
  return Object.keys(table).sort().find((k) => table[k].includes(needle));
}

const report = {
  kind: 'localization-microbench',
  at: new Date().toISOString(),
  runtime: `Node ${process.version} · ${os.platform()} ${os.arch()} · ${os.cpus()[0]?.model?.trim() ?? 'unknown CPU'}`,
  catalogs: { enUS: { files: en.files, bytes: en.bytes, keys: Object.keys(en.table).length }, thTH: { files: th.files, bytes: th.bytes, keys: Object.keys(th.table).length }, loadAndParseMs: round(loadMs) },
  note: 'Pure engine measurements. UI copy is resolved only on render or language change, never per frame; see PERF Electron A/B for frame/render impact.',
  coldRender: cold,
  cached: cached.map((r) => ({ ...r, lookup: r.label.includes('cached') ? 'rendered cache hit (locale+key+params signature)' : 'rendered cache hit after warm-up' })),
  renderedCacheHit,
  languageSwitch: switches,
  cacheAfter: service.cacheStats(),
};
const file = path.join(OUT, 'microbench.json');
fs.writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(`localization microbench → ${path.relative(ROOT, file)}`);
console.log(`  catalog load+parse: ${round(loadMs)} ms (${en.files + th.files} files, ${round((en.bytes + th.bytes) / 1024)} KiB)`);
for (const c of cold) console.log(`  cold render ${c.locale}: ${c.keys} keys in ${c.ms} ms (${c.usPerKey} µs/key), diagnostics=${c.diagnostics}`);
for (const r of cached) console.log(`  ${r.locale} ${r.label}: ${r.nsPerOp} ns/op (${r.opsPerSec.toLocaleString()} ops/s)`);
console.log(`  language switch fan-out: ${switches.usPerSwitch} µs/switch (${switches.notifications} notifications)`);
