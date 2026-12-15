/**
 * Technique Library queries (Bible 11). Pure: the Studio panel, the tests and any agent tooling share them.
 */
import type { TechniqueT, TechniquesT } from './schema.ts';

export const CATEGORY_LABEL: Record<string, string> = {
  'rounded-geometry': 'Rounded geometry',
  'materials-gradients': 'Materials & gradients',
  'lighting-shadows-ao': 'Light, shadow & AO',
  'vegetation-placement': 'Vegetation & placement',
  'creature-expression-animation': 'Expression & animation',
  'water-wind-vfx': 'Water, wind & VFX',
  'behavior-environment': 'Behavior & environment',
  'performance-optimization': 'Performance',
};

/** Most useful first: validated techniques before the ones still being judged. */
export const STATUS_ORDER = ['validated', 'trial', 'studied', 'rejected'] as const;

/** Everything a search should be able to hit, lower-cased. */
export function searchText(id: string, t: TechniqueT): string {
  return [
    id,
    t.title,
    t.summary,
    t.category,
    t.status,
    ...t.tags,
    ...t.sources.map((s) => `${s.name} ${s.license} ${s.use}`),
    ...t.parameters.map((p) => `${p.name} ${p.where}`),
    ...(t.implementation?.files ?? []),
  ]
    .join(' ')
    .toLowerCase();
}

/** Every word of the query must match somewhere; category and status narrow further. */
export function filterTechniques(lib: TechniquesT, f: { query?: string; category?: string | null; status?: string | null } = {}): [string, TechniqueT][] {
  const words = (f.query ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  return Object.entries(lib.techniques)
    .filter(([id, t]) => (!f.category || t.category === f.category) && (!f.status || t.status === f.status) && words.every((w) => searchText(id, t).includes(w)))
    .sort(([a, x], [b, y]) => STATUS_ORDER.indexOf(x.status) - STATUS_ORDER.indexOf(y.status) || x.category.localeCompare(y.category) || a.localeCompare(b));
}
