/**
 * CLI: write the localization coverage report (machine JSON + human Markdown).
 *
 *   node tools/i18n-report.ts
 *   node tools/i18n-report.ts --out-dir=reports/production/localization
 *
 * Reads every locale catalog + the content/trial definitions, runs the same audit as
 * `npm run i18n:check`, and records per-locale / per-namespace coverage, authored content
 * counts, automated gate results and the review boundary. It never produces or edits a
 * translation and never marks human linguistic/visual review as approved.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from './i18n-extract.ts';
import { loadI18nConfig } from './i18n-check.ts';
import { runLocalizationAudit, type LocalizationAudit } from './i18n-check.ts';

interface CatalogSummary {
  locale: string;
  file: string;
  keys: number;
  translated: number;
  thaiScript: number;
  identicalToEnglish: number;
  coverage: number;
}

const DOMAINS: { id: string; label: string; prefixes: string[] }[] = [
  { id: 'ui', label: 'Player UI (dialogs, panels, controls, tooltips, notifications)', prefixes: ['ui.'] },
  { id: 'creatures', label: 'Creature family names, personality, descriptions and native looks', prefixes: ['creature.'] },
  { id: 'habitats', label: 'Habitat names and authored tile names/descriptions', prefixes: ['habitat.'] },
  { id: 'collection', label: 'Collection skins and tile/decoration rewards', prefixes: ['skin.', 'tile_reward.', 'decor_reward.'] },
  { id: 'economy', label: 'Economy names: rarities, eggs, capsules, tile unlocks, shop copy', prefixes: ['rarity.', 'egg.', 'capsule.', 'tile_unlock.', 'shop.', 'capacity.'] },
  { id: 'world', label: 'World trees, plants, decorations and tile types', prefixes: ['object.', 'tile.'] },
  { id: 'wishes', label: 'Wishing machines, pools, trial disclosure', prefixes: ['wish.', 'trial.'] },
  { id: 'dialogue', label: 'Creature/personality dialogue, moments, friendships', prefixes: ['dialogue.'] },
  { id: 'journal', label: 'Bonds, memory-album messages, snapshots, milestones', prefixes: ['journal.', 'achievement.', 'snapshot.'] },
  { id: 'events', label: 'Garden visits/events and hosted celebrations', prefixes: ['event.', 'celebration.'] },
  { id: 'format', label: 'Locale-aware formatting patterns (duration, rate, relative day)', prefixes: ['format.'] },
  { id: 'resources', label: 'Currency/resource counters and units', prefixes: ['resource.'] },
  { id: 'shell', label: 'Electron tray menu, native dialogs, desktop-host recovery copy', prefixes: ['shell.'] },
];

function readJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

function walkJson(value: unknown, out: string[], trail = ''): void {
  if (Array.isArray(value)) {
    value.forEach((v, i) => walkJson(v, out, `${trail}[${i}]`));
    return;
  }
  if (!value || typeof value !== 'object') return;
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') out.push(`${trail ? `${trail}.` : ''}${k}`);
    else walkJson(v, out, trail ? `${trail}.${k}` : k);
  }
}

function countKeysMatching(keys: readonly string[], re: RegExp): number {
  return keys.filter((k) => re.test(k)).length;
}

function catalogSummaries(root: string, audit: LocalizationAudit): CatalogSummary[] {
  const sourceLocale = audit.sourceLocale;
  const enDir = path.join(root, 'locales', sourceLocale);
  const enFiles = fs.existsSync(enDir) ? fs.readdirSync(enDir).filter((f) => f.endsWith('.json')).sort() : [];
  const enMessages: Record<string, Record<string, string>> = {};
  for (const f of enFiles) enMessages[f] = readJson<Record<string, string>>(path.join(enDir, f), {});
  const out: CatalogSummary[] = [];
  for (const locale of audit.requiredLocales) {
    const dir = path.join(root, 'locales', locale);
    for (const file of enFiles) {
      const messages = locale === sourceLocale ? enMessages[file]! : readJson<Record<string, string>>(path.join(dir, file), {});
      const enKeys = Object.keys(enMessages[file] ?? {});
      let translated = 0;
      let thaiScript = 0;
      let identical = 0;
      for (const key of enKeys) {
        const v = messages[key];
        if (typeof v === 'string' && v.trim()) translated++;
        if (typeof v === 'string' && /[\u0E00-\u0E7F]/.test(v)) thaiScript++;
        if (typeof v === 'string' && v === enMessages[file]![key]) identical++;
      }
      out.push({ locale, file, keys: enKeys.length, translated, thaiScript, identicalToEnglish: identical, coverage: enKeys.length ? Math.round((translated / enKeys.length) * 10_000) / 100 : 100 });
    }
  }
  return out;
}

function authoredContentCounts(root: string): { label: string; value: string }[] {
  const collection = readJson<Record<string, any>>(path.join(root, 'content', 'collection.json'), {});
  const economy = readJson<Record<string, any>>(path.join(root, 'content', 'economy.json'), {});
  const families = readJson<Record<string, any>>(path.join(root, 'content', 'creatures', 'families.json'), {});
  const trial = readJson<Record<string, any>>(path.join(root, 'docs', 'production', 'candidates', 'r06-trial-profile-v1.json'), {});
  const familyList = Object.values(families.families ?? {}) as { variants?: Record<string, unknown> }[];
  const habitats = Object.values(collection.habitats ?? {}) as { tiles?: unknown[] }[];
  const nativeVariants = familyList.reduce((n, f) => n + Object.keys(f.variants ?? {}).length, 0);
  const habitatTiles = habitats.reduce((n, h) => n + (Array.isArray(h.tiles) ? h.tiles.length : 0), 0);
  const trialEvents = trial.events?.events ?? [];
  const trialCelebrations = trial.celebrations?.celebrations ?? [];
  const moments = Object.keys(trial.journal?.moments ?? {}).length;
  const achievements = trial.journal?.achievements?.length ?? 0;
  const personalities = Object.keys(trial.personalities ?? {}).length;
  const machines = Object.keys(trial.gacha?.machines ?? {}).length;
  const bondLevels = trial.journal?.levels?.length ?? 0;
  const friendshipLevels = trial.journal?.friendship?.levels?.length ?? 0;
  return [
    { label: 'Body families (Curlet + six native families)', value: String(Object.keys(families.families ?? {}).length) },
    { label: 'Native collectible variants', value: String(nativeVariants) },
    { label: 'Legacy Curlet colour looks', value: String(Object.keys(readJson<Record<string, any>>(path.join(root, 'content', 'creatures', 'curlet.json'), {}).variants ?? {}).length) },
    { label: 'Habitat themes', value: String(Object.keys(collection.habitats ?? {}).length) },
    { label: 'Authored habitat tiles (name + description each)', value: String(habitatTiles) },
    { label: 'Costume skins / Style Capsule designs', value: String(Object.keys(collection.skins ?? {}).length) },
    { label: 'Tile rewards', value: String(Object.keys(collection.tileRewards ?? {}).length) },
    { label: 'Decoration rewards', value: String(Object.keys(collection.objectRewards ?? {}).length) },
    { label: 'Rarity tiers', value: String(Object.keys(economy.rarities ?? {}).length) },
    { label: 'Egg kinds', value: String(Object.keys(economy.eggs ?? {}).length) },
    { label: 'Wishing machines (isolated trial profile)', value: String(machines) },
    { label: 'Trial garden events / visitors', value: String(trialEvents.length) },
    { label: 'Trial hosted celebrations/festivals', value: String(trialCelebrations.length) },
    { label: 'Trial achievements', value: String(achievements) },
    { label: 'Trial moment lines', value: String(moments) },
    { label: 'Trial personality profiles', value: String(personalities) },
    { label: 'Bond levels / friendship levels', value: `${bondLevels} / ${friendshipLevels}` },
  ];
}

export async function writeLocalizationReport(options: { root?: string; outDir?: string; now?: string } = {}): Promise<{ audit: LocalizationAudit; jsonFile: string; markdownFile: string }> {
  const root = options.root ?? ROOT;
  const outDir = options.outDir ?? path.join(root, 'reports', 'production', 'localization');
  const audit = await runLocalizationAudit({ root, now: options.now });
  const config = loadI18nConfig(root);
  const summaries = catalogSummaries(root, audit);
  const authored = authoredContentCounts(root);

  // Namespace/domain coverage per locale computed from the English catalog keys + Thai files.
  const sourceDir = path.join(root, 'locales', audit.sourceLocale);
  const enFiles = fs.existsSync(sourceDir) ? fs.readdirSync(sourceDir).filter((f) => f.endsWith('.json')).sort() : [];
  const enAll: Record<string, string> = {};
  for (const f of enFiles) Object.assign(enAll, readJson<Record<string, string>>(path.join(sourceDir, f), {}));
  const allKeys = Object.keys(enAll).sort();
  const localeTables: Record<string, Record<string, string>> = {};
  for (const locale of audit.requiredLocales) {
    const table: Record<string, string> = {};
    const dir = path.join(root, 'locales', locale);
    for (const f of enFiles) Object.assign(table, readJson<Record<string, string>>(path.join(dir, f), {}));
    localeTables[locale] = table;
  }
  const domainCoverage = DOMAINS.map((domain) => {
    const keys = allKeys.filter((k) => domain.prefixes.some((p) => k.startsWith(p)));
    const translated: Record<string, number> = {};
    const coverage: Record<string, number> = {};
    for (const locale of audit.requiredLocales) {
      const n = keys.filter((k) => typeof localeTables[locale]?.[k] === 'string' && localeTables[locale]![k]!.trim().length > 0).length;
      translated[locale] = n;
      coverage[locale] = keys.length ? Math.round((n / keys.length) * 10_000) / 100 : 100;
    }
    return { label: domain.label, keys: keys.length, translated, coverage };
  });
  const unclassified = allKeys.filter((k) => !DOMAINS.some((d) => d.prefixes.some((p) => k.startsWith(p))));
  if (unclassified.length) {
    const translated: Record<string, number> = {};
    const coverage: Record<string, number> = {};
    for (const locale of audit.requiredLocales) {
      const n = unclassified.filter((k) => typeof localeTables[locale]?.[k] === 'string' && localeTables[locale]![k]!.trim().length > 0).length;
      translated[locale] = n;
      coverage[locale] = unclassified.length ? Math.round((n / unclassified.length) * 10_000) / 100 : 100;
    }
    domainCoverage.push({ label: 'Other catalogs (unclassified namespace)', keys: unclassified.length, translated, coverage });
  }

  const thai = audit.locales.find((l) => l.locale === 'th-TH');
  const thaiTable = localeTables['th-TH'] ?? {};
  const thaiScriptKeys = Object.values(thaiTable).filter((v) => typeof v === 'string' && /[\u0E00-\u0E7F]/.test(v)).length;
  const representation = audit.locales.map((l) => {
    const table = localeTables[l.locale] ?? {};
    return {
      locale: l.locale,
      nativeName: l.nativeName,
      required: audit.requiredLocales.includes(l.locale),
      keys: l.keys,
      translatedKeys: l.translatedKeys,
      coverage: l.coverage,
      identicalToEnglish: l.identicalKeys,
      scriptMessages: Object.values(table).filter((v) => typeof v === 'string' && /[\u0E00-\u0E7F]/.test(v)).length,
    };
  });

  const report = {
    kind: 'localization-coverage',
    generatedAt: audit.generatedAt,
    status: audit.ok ? 'automated-gates-pass' : 'automated-gates-fail',
    humanReview: {
      linguistic: 'required — not implied by automated parity; see docs/localization/THAI_REVIEW.md',
      visual: 'required — see docs/localization/VISUAL_VERIFICATION.md and reports/production/localization/screenshots',
      approval: 'no translation or content is marked human-approved by this report',
    },
    sourceLocale: audit.sourceLocale,
    requiredLocales: audit.requiredLocales,
    representation,
    totals: { ...audit.totals, keys: allKeys.length, catalogs: enFiles.length, uiKeys: allKeys.filter((k) => k.startsWith('ui.')).length },
    catalogs: summaries,
    domains: domainCoverage,
    authoredContent: authored,
    thai: thai ? { ...thai, thaiScriptMessages: thaiScriptKeys, note: 'Coverage counts every required key. Thai script presence is measured separately; brand/canonical/acronym messages may legitimately match English.' } : null,
    qualityGates: {
      auditOk: audit.ok,
      errors: audit.errors.length,
      warnings: audit.warnings.length,
      missingTranslations: audit.errors.filter((f) => f.code === 'missing-translation').length,
      untranslatedIdentical: audit.errors.filter((f) => f.code === 'untranslated-identical').length,
      missingPluralBranch: audit.errors.filter((f) => f.code === 'missing-plural-other' || f.code === 'missing-plural-one').length,
      parameterMismatches: audit.errors.filter((f) => f.code === 'parameter-missing' || f.code === 'parameter-extra').length,
      unusedKeys: audit.unusedKeys.length,
      hardcodedUiText: audit.hardcoded.length,
      contentMetadataReferences: audit.content.metadataKeyReferences,
      contentValidationReferences: audit.content.validationReferences,
      identicalAllowed: (config.allowIdenticalKeys ?? []).length + (config.allowIdenticalPatterns ?? []).length,
    },
    findings: { errors: audit.errors, warnings: audit.warnings },
  };
  fs.mkdirSync(outDir, { recursive: true });
  const jsonFile = path.join(outDir, 'coverage.json');
  const markdownFile = path.join(outDir, 'COVERAGE.md');
  fs.writeFileSync(jsonFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

  const md: string[] = [];
  md.push('# Localization coverage', '');
  md.push(`Generated: ${audit.generatedAt} · source locale: \`${audit.sourceLocale}\` · required: ${audit.requiredLocales.map((l) => `\`${l}\``).join(', ')} · automated status: **${report.status}**`, '');
  md.push('> Automated parity is a quality gate, not human linguistic or visual approval. A language is not "fully approved" merely because every key exists. Human Thai review and rendered screenshots remain separate required steps (see [THAI_REVIEW.md](../../../docs/localization/THAI_REVIEW.md) and [VISUAL_VERIFICATION.md](../../../docs/localization/VISUAL_VERIFICATION.md)).', '');
  md.push('## Locale coverage', '', '| Locale | Native name | Required | Keys translated | Coverage | Identical to English | Messages with Thai script |', '|---|---|---:|---:|---:|---:|---:|');
  for (const r of representation) md.push(`| \`${r.locale}\` | ${r.nativeName} | ${r.required ? 'yes' : 'no'} | ${r.translatedKeys} / ${r.keys} | ${r.coverage.toFixed(2)}% | ${r.identicalToEnglish} | ${r.scriptMessages} |`);
  md.push('', `English is the source/catalog fallback locale: its ${audit.locales.find((l) => l.locale === audit.sourceLocale)?.keys ?? 0} keys are authored in \`locales/${audit.sourceLocale}/\`. Required translation coverage is measured against every key in every required locale (non-empty value); missing/extra/empty keys fail \`npm run i18n:check\`. Identical-to-English values are counted and must be justified brand/canonical/acronym literals or explicit allowlist entries.`, '');
  md.push('## Coverage by feature / domain', '', `| Domain | Keys | ${audit.requiredLocales.map((l) => `\`${l}\``).join(' | ')} |`, '|---|---:|' + audit.requiredLocales.map(() => '---:|').join(''));
  for (const d of domainCoverage) md.push(`| ${d.label} | ${d.keys} | ${audit.requiredLocales.map((l) => `${d.translated[l] ?? 0} (${(d.coverage[l] ?? 0).toFixed(1)}%)`).join(' | ')} |`);
  md.push('', '## Catalog files (feature namespaces)', '', '| File | Keys | ' + audit.requiredLocales.map((l) => `\`${l}\` translated`).join(' | ') + ' |', '|---|---:|' + audit.requiredLocales.map(() => '---:|').join(''));
  for (const file of enFiles) {
    const keys = Object.keys(enAll).length;
    void keys;
    const count = summaries.find((s) => s.locale === audit.sourceLocale && s.file === file)?.keys ?? 0;
    md.push(`| \`${file}\` | ${count} | ${audit.requiredLocales.map((l) => { const s = summaries.find((x) => x.locale === l && x.file === file); return s ? `${s.translated}/${s.keys} (${s.coverage.toFixed(1)}%)` : '—'; }).join(' | ')} |`);
  }
  md.push('', '## Authored content inventory localized by the catalogs', '', '| Content | Authored definitions |', '|---|---:|');
  for (const row of authored) md.push(`| ${row.label} | ${row.value} |`);
  md.push('', 'The catalogs also carry the player UI (12 feature namespaces), formatting patterns, resource counters, Electron shell/tray/recovery copy and the isolated trial profile’s wishing machines, events, celebrations, moments, personalities and achievements. Content definitions use stable IDs plus explicit localization keys (see `nameKey`/`descriptionKey` metadata); the UI never uses translated text as an identifier.', '');
  md.push('## Automated quality gates', '', `| Gate | Result |`, '|---|---|');
  md.push(`| \`npm run i18n:check\` audit | ${audit.ok ? 'PASS' : 'FAIL'} — ${audit.errors.length} error(s), ${audit.warnings.length} warning(s) |`);
  md.push(`| Missing translations / extra keys / missing catalog files | ${audit.errors.filter((f) => ['missing-translation', 'extra-translation', 'catalog-missing', 'catalog-extra'].includes(f.code)).length} findings |`);
  md.push(`| Untranslated identical-to-English messages | ${audit.errors.filter((f) => f.code === 'untranslated-identical').length} unexplained |`);
  md.push(`| Duplicate keys (raw JSON or across files) | ${audit.errors.filter((f) => f.code.startsWith('duplicate-key')).length} |`);
  md.push(`| ICU parse / plural-selector / required "other" branches | ${audit.errors.filter((f) => f.code.startsWith('icu-')).length} malformed |`);
  md.push(`| Interpolation parameter mismatches across locales | ${audit.errors.filter((f) => f.code === 'parameter-missing' || f.code === 'parameter-extra').length} |`);
  md.push(`| Unused catalog keys (non-ID-driven namespaces) | ${audit.unusedKeys.length} |`);
  md.push(`| Literal t()/tr() references with no catalog key | ${audit.errors.filter((f) => f.code === 'referenced-key-unknown').length} |`);
  md.push(`| Content metadata localization references missing in a required locale | ${audit.content.missingKeyReferences.length} |`);
  md.push(`| Content metadata keys / content-validator key claims checked | ${audit.content.referencedKeys} unique / ${audit.content.validationReferences} claims |`);
  md.push(`| Suspected hardcoded player-facing English strings | ${audit.hardcoded.length} |`);
  md.push(`| Runtime literal key references / ID-driven keys | ${audit.usedLiteralKeys.length} / ${audit.dynamicKeys.length} |`);
  md.push('', `Allowed legitimate identical-to-English exceptions: ${report.qualityGates.identicalAllowed} explicit allowlist entries plus automatic brand/canonical/acronym rules (Dioramates, Curlet, Pipkin, Puddlim, Cinderpuff, Nimbus, Noctule, Grubbin, FPS/GPU/CPU and similar).`, '');
  md.push('## Required human review (not automated)', '', '- **Thai linguistic review:** a Thai editor’s self-review record is kept in `docs/localization/THAI_REVIEW.md`; Product Owner/human linguistic acceptance is still required before release approval.', '- **Visual verification:** actual Electron renders in Thai and English across window sizes, companion mode and scaling are recorded in `docs/localization/VISUAL_VERIFICATION.md` with screenshots under `reports/production/localization/screenshots/`. Automated glyph/layout checks support, but do not replace, human visual judgement.', '- **Approval boundary:** nothing in this report approves art, content, economy or translations. Human approval remains a separate action recorded outside agent output.', '');
  if (audit.errors.length) {
    md.push('## Current automated errors', '');
    for (const f of audit.errors.slice(0, 60)) md.push(`- \`${f.code}\` — ${f.message}`);
    if (audit.errors.length > 60) md.push(`- … ${audit.errors.length - 60} more in \`coverage.json\``);
    md.push('');
  }
  if (audit.warnings.length) {
    md.push('## Warnings', '');
    for (const f of audit.warnings.slice(0, 30)) md.push(`- \`${f.code}\` — ${f.message}`);
    md.push('');
  }
  fs.writeFileSync(markdownFile, md.join('\n'), 'utf8');
  return { audit, jsonFile, markdownFile };
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  const outArg = process.argv.find((a) => a.startsWith('--out-dir='));
  const outDir = outArg ? path.resolve(outArg.slice('--out-dir='.length)) : undefined;
  const { audit, jsonFile, markdownFile } = await writeLocalizationReport({ ...(outDir ? { outDir } : {}) });
  console.log(`i18n report — ${audit.ok ? 'automated gates pass' : 'automated gates fail'}`);
  console.log(`  wrote ${path.relative(ROOT, jsonFile)} and ${path.relative(ROOT, markdownFile)}`);
  for (const l of audit.locales) console.log(`  ${l.locale}: ${l.translatedKeys}/${l.keys} keys (${l.coverage.toFixed(2)}%)`);
  console.log('  note: automated coverage is not human linguistic or visual approval.');
  if (!audit.ok) process.exitCode = 1;
}
