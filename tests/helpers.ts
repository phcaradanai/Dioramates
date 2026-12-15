/**
 * Shared test helpers.
 *
 * Tests read the real `content/` (read-only). Anything that changes content works on a `structuredClone`
 * (`fresh()`), and anything that writes files works in a temp directory (see approval.test.ts, bible.test.ts).
 * Node-pure on purpose: no three.js, no DOM, so the suite runs anywhere `node` does.
 */
import { parseContent } from '../src/core/content.ts';
import type { Content } from '../src/core/schema.ts';
import { readAllRaw } from '../tools/content-io.ts';

export type Placement = Content['scene']['tiles'][number];

let cached: Content | null = null;

/** The parsed working content. Shared and read-only: use `fresh()` when a test needs to change something. */
export function loadContent(): Content {
  if (!cached) {
    const { content, issues } = parseContent(readAllRaw('working'));
    if (!content) throw new Error('content/ does not parse: ' + issues.map((i) => `[${i.section}] ${i.message.split('\n')[0]}`).join('; '));
    cached = content;
  }
  return cached;
}

/** A private deep copy of the content, safe to mutate. */
export const fresh = (): Content => structuredClone(loadContent());

/**
 * The shipped content with its scene replaced by the given tiles (everything else untouched). Tiles default to an
 * empty `meadow` at (index, 0), level 0, no rotation, no objects, so a test only says what it cares about.
 */
export function withTiles(tiles: Partial<Placement>[]): Content {
  const c = fresh();
  c.scene.tiles = tiles.map((t, i) => ({ id: `t${i}`, type: 'meadow', x: i, z: 0, rot: 0, level: 0, slots: {}, ...t }));
  return c;
}

/** Read the authored prop GLBs from disk so a PropFactory can build them (the browser fetches them instead). */
export async function loadPropModels(c: Content): Promise<void> {
  const { propModelPaths, registerPropModel } = await import('../src/render/propModels.ts');
  const fs = await import('node:fs');
  for (const path of propModelPaths(c.objects)) {
    const b = fs.readFileSync(`public/${path}`);
    await registerPropModel(path, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
  }
}
