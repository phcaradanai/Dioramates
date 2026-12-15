/**
 * Placement invariants that must hold for every piece of content (Bible 04: Tiles & Objects).
 * Pure functions on content: used by validateContent (so `npm run validate` enforces them), by the
 * Studio's "Variant swap test" button, and by the tests.
 */
import type { Content } from './schema.ts';
import { resolveTiles, resolveSlots } from './tiles.ts';
import { NavGrid, computePois } from './nav.ts';

export interface NavFingerprint {
  walkable: number;
  blocked: string;
  pois: string;
  anchors: string;
}

/** Nav/POI/anchor fingerprint used to prove that cosmetic choices never change placement or navigation. */
export function navFingerprint(c: Content): NavFingerprint {
  const { tiles } = resolveTiles(c);
  const { slots } = resolveSlots(c, tiles);
  const nav = new NavGrid(c, tiles, slots);
  const { pois } = computePois(c, tiles, slots, nav);
  const blocked = [...nav.cells.values()].filter((x) => !x.walkable).map((x) => x.key).sort().join('|');
  const r = (v: number) => v.toFixed(3);
  return {
    walkable: nav.walkableCount(),
    blocked,
    pois: pois.map((p) => `${p.id}@${r(p.x)},${r(p.z)}`).sort().join('|'),
    anchors: slots.map((s) => `${s.tileId}.${s.slotId}@${r(s.pos[0])},${r(s.pos[2])}`).sort().join('|'),
  };
}

export const sameFingerprint = (a: NavFingerprint, b: NavFingerprint): boolean =>
  a.walkable === b.walkable && a.blocked === b.blocked && a.pois === b.pois && a.anchors === b.anchors;

export interface VariantSwapResult {
  variants: string[];
  instances: number;
  ok: boolean;
  detail: string[];
}

/**
 * Swap every placed instance of `objectId` through each of its variants and confirm the nav grid,
 * POIs and anchors are identical to the original. Pure check on content copies (no world rebuild).
 */
export function variantSwapTest(c: Content, objectId: string): VariantSwapResult {
  const obj = c.objects.objects[objectId];
  const variants = obj ? Object.keys(obj.variants) : [];
  const base = navFingerprint(c);
  const detail: string[] = [];
  let instances = 0;
  for (const t of c.scene.tiles) for (const f of Object.values(t.slots)) if (f.object === objectId) instances++;
  let ok = true;
  for (const v of variants) {
    const copy = structuredClone(c);
    for (const t of copy.scene.tiles) for (const f of Object.values(t.slots)) if (f.object === objectId) f.variant = v;
    const fp = navFingerprint(copy);
    const same = sameFingerprint(fp, base);
    if (!same) ok = false;
    detail.push(`${v}: ${same ? 'identical' : 'CHANGED'} (walkable ${fp.walkable}, POIs ${fp.pois.split('|').length})`);
  }
  return { variants, instances, ok, detail };
}

/** Object ids that are actually placed in the scene (the only ones a swap test can say anything about). */
export function placedObjectIds(c: Content): string[] {
  const ids = new Set<string>();
  for (const t of c.scene.tiles) for (const f of Object.values(t.slots)) ids.add(f.object);
  return [...ids].filter((id) => c.objects.objects[id]).sort();
}
