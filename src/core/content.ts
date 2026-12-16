/**
 * Content registry: where each canonical section lives on disk and how it is parsed.
 * Used identically by the runtime, the Studio, Electron and the CLI tools.
 */
import { z } from 'zod';
import { SECTION_SCHEMAS, type Content, type SectionKey } from './schema.ts';

export const CONTENT_FILES: Record<SectionKey, string> = {
  standards: 'standards.json',
  palette: 'palette.json',
  materials: 'materials.json',
  tiles: 'tiles.json',
  objects: 'objects.json',
  scene: 'scenes/forest-glade.json',
  creature: 'creatures/curlet.json',
  animation: 'creatures/curlet.anim.json',
  behavior: 'creatures/curlet.behavior.json',
  environment: 'environment.json',
  economy: 'economy.json',
  collection: 'collection.json',
  families: 'creatures/families.json',
  desktop: 'desktop.json',
  techniques: 'techniques.json',
  skills: 'skills.json',
};

export const SECTION_KEYS = Object.keys(CONTENT_FILES) as SectionKey[];

/** Which Bible document governs each section (kept in sync with meta.bible by the validator). */
export const SECTION_BIBLE: Record<SectionKey, string> = {
  standards: '10-performance-production-standards.md',
  palette: '03-geometry-material-color.md',
  materials: '03-geometry-material-color.md',
  tiles: '04-tiles-objects.md',
  objects: '04-tiles-objects.md',
  scene: '04-tiles-objects.md',
  creature: '05-creature-identity-behavior.md',
  animation: '06-motion-animation-vfx.md',
  behavior: '05-creature-identity-behavior.md',
  environment: '07-lighting-camera-environment.md',
  economy: '08-economy-rarity-gacha.md',
  collection: '08-economy-rarity-gacha.md',
  families: '05-creature-identity-behavior.md',
  desktop: '09-ux-ui-desktop.md',
  techniques: '11-technique-library.md',
  skills: '13-hybrid-pipeline-and-skills.md',
};

export interface SectionIssue {
  section: SectionKey;
  message: string;
}

export function parseSection<K extends SectionKey>(
  key: K,
  raw: unknown,
): { ok: true; value: Content[K] } | { ok: false; error: string } {
  const res = SECTION_SCHEMAS[key].safeParse(raw);
  if (res.success) return { ok: true, value: res.data as Content[K] };
  return { ok: false, error: z.prettifyError(res.error) };
}

export function parseContent(raw: Partial<Record<SectionKey, unknown>>): {
  content: Content | null;
  issues: SectionIssue[];
} {
  const issues: SectionIssue[] = [];
  const out: Partial<Content> = {};
  for (const key of SECTION_KEYS) {
    if (raw[key] === undefined) {
      issues.push({ section: key, message: `missing file ${CONTENT_FILES[key]}` });
      continue;
    }
    const r = parseSection(key, raw[key]);
    if (r.ok) (out as Record<string, unknown>)[key] = r.value;
    else issues.push({ section: key, message: r.error });
  }
  return { content: issues.length ? null : (out as Content), issues };
}

export const HABITAT_SCENES = {
  'forest-glade': { label: "Curlet's Secret Garden", file: 'scenes/forest-glade.json' },
  'moonbell-springs': { label: 'Moonbell Springs', file: 'scenes/moonbell-springs.json' },
  'sakura-retreat': { label: 'Sakura Retreat', file: 'scenes/sakura-retreat.json' },
  'autumn-hollow': { label: 'Autumn Hollow', file: 'scenes/autumn-hollow.json' },
  'coral-lagoon': { label: 'Coral Lagoon', file: 'scenes/coral-lagoon.json' },
  'frostveil-village': { label: 'Frostveil Village', file: 'scenes/frostveil-village.json' },
  'sunbloom-desert': { label: 'Sunbloom Desert', file: 'scenes/sunbloom-desert.json' },
} as const;
export type HabitatSceneId = keyof typeof HABITAT_SCENES;

export function sceneFileFor(sceneId: string | null | undefined): string {
  if (sceneId && Object.hasOwn(HABITAT_SCENES, sceneId)) return HABITAT_SCENES[sceneId as HabitatSceneId].file;
  return CONTENT_FILES.scene;
}

/**
 * Load a connected-world fixture: the base content plus every habitat scene named by `environment.world.slots`
 * (or the optional `wanted` subset), composed into one persistent Scene by `composeWorldContent`. The single-habitat
 * game path keeps using `fetchContent` with the selected scene and never touches this.
 */
export async function fetchWorldContent(
  baseUrl: string,
  fetcher: (url: string) => Promise<Response> = (u) => fetch(u, { cache: 'no-store' }),
  wanted?: readonly string[],
): Promise<{
  content: Content | null;
  issues: SectionIssue[];
  raw: Partial<Record<SectionKey, unknown>>;
  composition?: { habitats: { id: string; label: string; sceneId: string; tiles: number }[]; totalTiles: number; missing: string[]; issues: string[] };
}> {
  const base = await fetchContent(baseUrl, fetcher);
  if (!base.content) return base;
  const { worldLayoutConfig, habitatsFromSlots, composeWorldContent } = await import('./worldLayout.ts');
  const { scenes: sceneDefs, slots, atmosphereFrom } = { scenes: {} as Record<string, Content['scene']>, ...worldLayoutConfig(base.content) };
  const baseUrlSlash = baseUrl.endsWith('/') ? baseUrl : baseUrl + '/';
  const ids = wanted ?? slots.map((s) => s.scene);
  for (const id of ids) {
    const meta = (HABITAT_SCENES as Record<string, { label: string; file: string }>)[id];
    if (!meta) continue;
    try {
      const res = await fetcher(baseUrlSlash + meta.file);
      if (!res.ok) continue;
      const parsed = parseSection('scene', await res.json());
      if (parsed.ok) sceneDefs[id] = parsed.value;
    } catch { /* reported as missing below */ }
  }
  const { habitats, missing } = habitatsFromSlots(base.content, sceneDefs, ids);
  if (!habitats.length) {
    return { ...base, composition: { habitats: [], totalTiles: 0, missing, issues: ['no habitat scene could be loaded'] } };
  }
  const { content: composed, composition } = composeWorldContent(base.content, habitats, { atmosphereFrom, title: 'World Lab — connected habitats' });
  const parsedScene = parseSection('scene', composed.scene);
  if (!parsedScene.ok) {
    return { ...base, issues: [...base.issues, { section: 'scene', message: parsedScene.error }], composition: { habitats: [], totalTiles: 0, missing, issues: composition.issues } };
  }
  const raw = { ...base.raw, scene: composed.scene };
  return {
    content: { ...base.content, scene: parsedScene.value },
    issues: base.issues,
    raw,
    composition: { habitats: composition.habitats.map((h) => ({ id: h.id, label: h.label, sceneId: h.sceneId, tiles: h.tiles })), totalTiles: composition.totalTiles, missing, issues: composition.issues },
  };
}

/** Load all sections from a base URL (Vite dev server, pb:// protocol, or any static host). */
export async function fetchContent(
  baseUrl: string,
  fetcher: (url: string) => Promise<Response> = (u) => fetch(u, { cache: 'no-store' }),
  sceneId?: string | null,
): Promise<{ content: Content | null; issues: SectionIssue[]; raw: Partial<Record<SectionKey, unknown>> }> {
  const raw: Partial<Record<SectionKey, unknown>> = {};
  const base = baseUrl.endsWith('/') ? baseUrl : baseUrl + '/';
  const sceneFile = sceneFileFor(sceneId);
  await Promise.all(
    SECTION_KEYS.map(async (key) => {
      try {
        const file = key === 'scene' ? sceneFile : CONTENT_FILES[key];
        const res = await fetcher(base + file);
        if (res.ok) raw[key] = await res.json();
      } catch {
        /* reported as missing below */
      }
    }),
  );
  const { content, issues } = parseContent(raw);
  return { content, issues, raw };
}

export function cloneContent<T>(c: T): T {
  return structuredClone(c);
}

/** Stable JSON used for files written by the Studio (2-space, trailing newline). */
/**
 * Canonical on-disk JSON format, shared by the Studio, the tools and hand edits: 2-space indent, and any
 * object/array whose one-line form fits within `maxLine` columns stays on one line. Deterministic, so
 * diffs only show real changes no matter who (human, Studio, agent) wrote the file.
 */
export function toFileJSON(value: unknown, maxLine = 120): string {
  return prettyJSON(value, '', 0, maxLine) + '\n';
}

function inlineJSON(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(inlineJSON).join(', ') + ']';
  if (v !== null && typeof v === 'object') {
    const e = Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined);
    return e.length ? '{ ' + e.map(([k, x]) => JSON.stringify(k) + ': ' + inlineJSON(x)).join(', ') + ' }' : '{}';
  }
  return JSON.stringify(v) ?? 'null';
}

function prettyJSON(v: unknown, indent: string, prefix: number, max: number): string {
  const one = inlineJSON(v);
  if (v === null || typeof v !== 'object' || indent.length + prefix + one.length <= max) return one;
  const next = indent + '  ';
  if (Array.isArray(v)) return v.length ? '[\n' + v.map((x) => next + prettyJSON(x, next, 0, max)).join(',\n') + '\n' + indent + ']' : '[]';
  const e = Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined);
  if (!e.length) return '{}';
  return '{\n' + e.map(([k, x]) => {
    const key = JSON.stringify(k) + ': ';
    return next + key + prettyJSON(x, next, key.length, max);
  }).join(',\n') + '\n' + indent + '}';
}
