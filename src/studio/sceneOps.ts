/**
 * Tile & slot editing operations. Each is one validated, undoable Store edit of scene.json, so the
 * Studio, keyboard shortcuts and the viewport gizmo all change content the same way.
 */
import type { Content, TilePlacementT, SlotFillT } from '../core/schema.ts';
import { occupiedTile, uniqueTileId as uniqueTileIdIn } from '../core/sceneOps.ts';
import { resolveTiles, tileKey, SIDE_DIR, type Side } from '../core/tiles.ts';
import type { Store } from './store.ts';
import { toast } from './ui.ts';

type SceneT = Content['scene'];

function edit(store: Store, label: string, fn: (s: SceneT) => void | string): boolean {
  const out: { refusal?: string } = {};
  const r = store.update('scene', label, (d) => {
    out.refusal = fn(d as SceneT) || undefined;
  });
  const refusal = out.refusal;
  if (refusal) {
    toast(refusal, 'warn');
    return false;
  }
  if (!r.ok) {
    toast(`Rejected: ${r.error.split('\n')[0]}`, 'error', 5000);
    return false;
  }
  return true;
}

const find = (s: SceneT, id: string) => s.tiles.find((t) => t.id === id);

export function occupied(s: SceneT, x: number, z: number, except?: string): TilePlacementT | undefined {
  return occupiedTile(s.tiles, x, z, except);
}

export function moveTile(store: Store, id: string, dx: number, dz: number): boolean {
  return edit(store, `Move tile ${id}`, (s) => {
    const t = find(s, id);
    if (!t) return `No tile ${id}`;
    const other = occupied(s, t.x + dx, t.z + dz, id);
    if (other) {
      // swap places: rearranging tiles is the core modularity test
      other.x = t.x;
      other.z = t.z;
    }
    t.x += dx;
    t.z += dz;
  });
}

export function rotateTile(store: Store, id: string, dir: 1 | -1): boolean {
  return edit(store, `Rotate tile ${id}`, (s) => {
    const t = find(s, id);
    if (!t) return `No tile ${id}`;
    t.rot = (((t.rot + dir) % 4) + 4) % 4;
  });
}

export function setLevel(store: Store, id: string, delta: number): boolean {
  const std = store.content.standards.tile;
  return edit(store, `Level tile ${id}`, (s) => {
    const t = find(s, id);
    if (!t) return `No tile ${id}`;
    const next = t.level + delta;
    if (next < std.minLevel || next > std.maxLevel) return `Level ${next} is outside the standard range [${std.minLevel}, ${std.maxLevel}]`;
    t.level = next;
  });
}

export function setTileType(store: Store, id: string, type: string): boolean {
  return edit(store, `Tile ${id} type → ${type}`, (s) => {
    const t = find(s, id);
    if (!t) return `No tile ${id}`;
    t.type = type;
  });
}

export function removeTile(store: Store, id: string): boolean {
  if (store.content.scene.tiles.length <= 1) {
    toast('A scene needs at least one tile', 'warn');
    return false;
  }
  const ok = edit(store, `Remove tile ${id}`, (s) => {
    const i = s.tiles.findIndex((t) => t.id === id);
    if (i < 0) return `No tile ${id}`;
    s.tiles.splice(i, 1);
    for (const c of s.creatures) if (c.spawnTile === id) c.spawnTile = s.tiles[0].id;
  });
  if (ok) store.select(null);
  return ok;
}

export function uniqueTileId(s: SceneT, x: number, z: number): string {
  return uniqueTileIdIn(s.tiles, x, z);
}

export function addTile(store: Store, nextTo: string, side: Side, type: string): string | null {
  let created: string | null = null;
  const ok = edit(store, `Add ${type} tile`, (s) => {
    const t = find(s, nextTo);
    if (!t) return `No tile ${nextTo}`;
    const [dx, dz] = SIDE_DIR[side];
    const x = t.x + dx, z = t.z + dz;
    if (occupied(s, x, z)) return `There is already a tile at (${x}, ${z})`;
    created = uniqueTileId(s, x, z);
    s.tiles.push({ id: created, type, x, z, rot: 0, level: t.level, slots: {} });
  });
  if (ok && created) store.select({ kind: 'tile', tile: created });
  return ok ? created : null;
}

export function fillSlot(store: Store, tile: string, slot: string, fill: SlotFillT | null): boolean {
  return edit(store, fill ? `Place ${fill.object} in ${tile}.${slot}` : `Clear ${tile}.${slot}`, (s) => {
    const t = find(s, tile);
    if (!t) return `No tile ${tile}`;
    if (fill) t.slots[slot] = fill;
    else delete t.slots[slot];
  });
}

export function patchSlot(store: Store, tile: string, slot: string, patch: Partial<SlotFillT>, label?: string): boolean {
  return edit(store, label ?? `Edit ${tile}.${slot}`, (s) => {
    const f = find(s, tile)?.slots[slot];
    if (!f) return `Slot ${tile}.${slot} is empty`;
    for (const [k, v] of Object.entries(patch) as [keyof SlotFillT, unknown][]) {
      if (v === undefined || v === null) delete f[k];
      else (f as Record<string, unknown>)[k] = v;
    }
  });
}

export function tileAtGrid(c: Content, x: number, z: number) {
  const { byCoord } = resolveTiles(c);
  return byCoord.get(tileKey(x, z));
}
