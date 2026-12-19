/**
 * Bundled catalog loader. Every JSON file under `locales/<locale>/` is a feature/domain
 * namespace flattened into one message table per locale by the Vite build (eager glob, so no
 * async parse, no network request, no runtime filesystem access, fully offline).
 *
 * Adding a namespace or a language requires only new JSON files (and one entry in
 * `locales.ts` for a new language) — never a gameplay or engine change. Tools validate the
 * same directory with node:fs so catalog definitions and the build cannot drift.
 */

type CatalogFile = Record<string, unknown>;

const rawModules = import.meta.glob('../../locales/*/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;

function emptyMessages(): Record<string, Record<string, string>> {
  return Object.create(null) as Record<string, Record<string, string>>;
}

/** locale id → flat semantic key → source string. */
export const BUNDLED_MESSAGES: Record<string, Record<string, string>> = emptyMessages();

/** Which file originally supplied each key (diagnostics only; duplicate keys are rejected by i18n:check). */
export const BUNDLED_KEY_SOURCE: Record<string, Record<string, string>> = emptyMessages();

export const BUNDLED_CATALOG_FILES: { locale: string; file: string; keys: number }[] = [];

for (const [path, mod] of Object.entries(rawModules).sort(([a], [b]) => a.localeCompare(b))) {
  const match = /\/locales\/([^/]+)\/([^/]+)\.json$/u.exec(path.replace(/\\/g, '/'));
  if (!match) continue;
  const [, locale, file] = match as unknown as [string, string, string];
  const data = (mod ?? {}) as CatalogFile;
  const table = (BUNDLED_MESSAGES[locale] ??= Object.create(null) as Record<string, string>);
  const sources = (BUNDLED_KEY_SOURCE[locale] ??= Object.create(null) as Record<string, string>);
  let count = 0;
  for (const [key, value] of Object.entries(data)) {
    if (typeof value !== 'string') continue;
    // Catalog collisions are quality-gate failures in tools/i18n-check.ts. At runtime the later
    // deterministic path wins so the game still boots from a damaged catalog tree.
    table[key] = value;
    sources[key] = file;
    count++;
  }
  BUNDLED_CATALOG_FILES.push({ locale, file, keys: count });
}
