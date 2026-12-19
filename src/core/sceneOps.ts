/**
 * Pure tile-grid and slot-variant operations shared by the Studio (authoring scene.json) and the
 * player runtime (saved tile placements and object-variant choices applied on top of the authored
 * scene). No rendering, no three.js, no store: everything here is Node-safe.
 */
import type { Content, SlotFillT, TilePlacementT } from './schema.ts';
import type { ObjectInstance } from './economy.ts';

type SceneT = Content['scene'];

/** The tile occupying (x, z), if any; `except` excludes a tile being moved. */
export function occupiedTile<T extends { id?: string; x: number; z: number }>(tiles: readonly T[], x: number, z: number, except?: string): T | undefined {
  return tiles.find((t) => t.x === x && t.z === z && t.id !== except);
}

/** A stable id for a new tile at (x, z) that collides with no existing id. */
export function uniqueTileId(tiles: readonly { id: string }[], x: number, z: number): string {
  let id = `t_${x}_${z}`.replace(/-/g, 'm');
  let k = 2;
  while (tiles.some((t) => t.id === id)) id = `t_${x}_${z}_${k++}`.replace(/-/g, 'm');
  return id;
}

/** Free cells 4-adjacent to any tile — where a new tile may legally go. Deterministic (row-major). */
export function placementCells(tiles: readonly { x: number; z: number }[]): { col: number; row: number }[] {
  const taken = new Set(tiles.map((t) => `${t.x},${t.z}`));
  const seen = new Set<string>();
  const out: { col: number; row: number }[] = [];
  for (const t of tiles) {
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const col = t.x + dx;
      const row = t.z + dz;
      const key = `${col},${row}`;
      if (taken.has(key) || seen.has(key)) continue;
      seen.add(key);
      out.push({ col, row });
    }
  }
  return out.sort((a, b) => a.row - b.row || a.col - b.col);
}

/** A new tile steps down to its lowest adjacent neighbour, clamped to the standard level range. */
export function placementLevel(
  tiles: readonly { x: number; z: number; level: number }[],
  col: number,
  row: number,
  minLevel: number,
  maxLevel: number,
): number {
  const levels = tiles.filter((t) => Math.abs(t.x - col) + Math.abs(t.z - row) === 1).map((t) => t.level);
  const level = levels.length ? Math.min(...levels) : 0;
  return Math.min(maxLevel, Math.max(minLevel, level));
}

/**
 * Resolve the moved/placed tiles and override their slot variants by `tileId:slotKey`.
 * The authored scene stays untouched.
 */
export function mergeScene(
  scene: SceneT,
  placed: readonly TilePlacementT[],
  variants: Record<string, string>,
  removedStarterIds: readonly string[] = [],
  objects: readonly Pick<ObjectInstance, 'object' | 'variant' | 'placedAt'>[] = [],
  slotKeys: readonly string[] = [],
): SceneT {
  if (!placed.length && !removedStarterIds.length && !Object.keys(variants).length && !objects.some((o) => o.placedAt)) return scene;
  const removed = new Set(removedStarterIds);
  const owned = new Map(objects.filter((o) => o.placedAt).map((o) => [o.placedAt!, o]));
  const tiles = [...scene.tiles.filter((tile) => !removed.has(tile.id)), ...placed].map((t) => {
    let slots: Record<string, SlotFillT> | undefined;
    for (const key of slotKeys) {
      const o = owned.get(`${t.id}:${key}`);
      if (o && !t.slots[key]) slots = { ...(slots ?? t.slots), [key]: { object: o.object, variant: o.variant } };
    }
    for (const [key, fill] of Object.entries(slots ?? t.slots)) {
      const v = variants[`${t.id}:${key}`];
      if (v && v !== fill.variant) slots = { ...(slots ?? t.slots), [key]: { ...fill, variant: v } };
    }
    // An owned instance supplies its own look while preserving the tile's selected look underneath.
    for (const key of slotKeys) {
      const o = owned.get(`${t.id}:${key}`);
      const fill = (slots ?? t.slots)[key];
      if (o && fill?.object === o.object && fill.variant !== o.variant) slots = { ...(slots ?? t.slots), [key]: { ...fill, variant: o.variant } };
    }
    return slots ? { ...t, slots } : t;
  });
  return { ...scene, tiles };
}
