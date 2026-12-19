/**
 * Connected fluid bodies (ADR 0078): adjacent compatible water tiles merge into one body, and the bank between them
 * opens so the surface, shoreline, physics, navigation and fish all read the same effective water.
 *
 * Pure logic (no three.js). It runs inside `resolveTiles`, so every consumer (terrain, physics, nav, placement,
 * validation, scatter, the fish) sees the *effective* cells and nothing is forked per host. Tile definitions are
 * never edited: a join is derived from the placed tiles, so moving, rotating, removing or replacing a tile re-derives
 * every join on the next resolve.
 *
 * A join is made only when every rule holds; otherwise the side stays closed, exactly as before:
 *  - both tiles hold the same fluid code (`w`; lava joins by the same rules later) and neither is a frozen lake;
 *  - their water spans are identical along the shared side (the water stays one rectangle per tile);
 *  - a tile whose water already reaches the shared border is kept as it is; a closed tile opens by ONE bank cell
 *    (its water is exactly one cell from the border), so the bank strip becomes water;
 *  - a tile may open at most two borders (a straight channel, or a corner of a larger lake), never three or four;
 *  - no occupied slot may sit on the bank strip being opened: an object is never drowned or moved, the join is refused.
 * Levels: equal levels join flush; a level step of one (`standards.tile.maxStepLevels`) is a waterfall ('fall') from
 * the higher body into the lower one.
 */
import type { ResolvedTile, Side } from './tiles.ts';

export type FluidState = 'joined' | 'fall' | 'refused';

/** One shared side of a fluid tile after joining. `refused` keeps the side closed; `reason` says why. */
export interface FluidConnection {
  side: Side;
  state: FluidState;
  /** Id of the tile on the other side. */
  with: string;
  /** Level difference (other − this): 0 for a join, ±1 for a waterfall. */
  levelDiff: number;
  reason?: string;
}

export interface FluidBody {
  /** Smallest member tile id: stable across rebuilds for the same placement. */
  id: string;
  code: string;
  members: string[];
  /** Water cells over all members. */
  cells: number;
  levels: number[];
  /** Waterfall edges inside the body (counted once, from the upper side). */
  waterfalls: number;
}

/** Fluid codes this module understands. Water is authored; any other code joins by the same rules. */
export const FLUID_CODES = ['w', 'l'] as const;

const DIR: Record<Side, readonly [number, number]> = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };
const OPP: Record<Side, Side> = { n: 's', e: 'w', s: 'n', w: 'e' };
/** Margin (m) around a bank strip inside which an occupied slot's anchor blocks the join. */
export const BANK_SLOT_MARGIN = 0.25;
/** Most borders one tile may open: a straight channel or a corner of a larger lake. */
export const MAX_OPEN_SIDES = 2;

interface Rect { c0: number; r0: number; c1: number; r1: number }

interface Work {
  tile: ResolvedTile;
  grid: string[][];
  /** The tile's own water rectangle, before any join (spans and bank checks read this). */
  orig: Rect | null;
  /** Borders the water reaches, including joins made in this pass. */
  touched: Set<Side>;
  fluid: Partial<Record<Side, FluidConnection>>;
}

/** Bounding rectangle of one code's cells (null when the tile holds none). Mirrors `waterRect` for any code. */
export function fluidRect(cells: readonly string[], code: string): Rect | null {
  let c0 = Infinity, r0 = Infinity, c1 = -Infinity, r1 = -Infinity, count = 0;
  for (let r = 0; r < cells.length; r++)
    for (let c = 0; c < cells[r].length; c++)
      if (cells[r][c] === code) {
        c0 = Math.min(c0, c); r0 = Math.min(r0, r); c1 = Math.max(c1, c); r1 = Math.max(r1, r); count++;
      }
  if (!count) return null;
  return { c0, r0, c1, r1 };
}

/** Which borders a rectangle reaches. */
export function touchedSides(rect: Rect, n: number): Set<Side> {
  const s = new Set<Side>();
  if (rect.r0 === 0) s.add('n');
  if (rect.c1 === n - 1) s.add('e');
  if (rect.r1 === n - 1) s.add('s');
  if (rect.c0 === 0) s.add('w');
  return s;
}

/** A tile may open at most `MAX_OPEN_SIDES` borders. */
export function isOpenableShape(sides: Set<Side>): boolean {
  return sides.size <= MAX_OPEN_SIDES;
}

/** Inclusive span of a rectangle along a shared side: columns for n/s, rows for e/w. */
function spanOf(rect: Rect, side: Side): [number, number] {
  return side === 'n' || side === 's' ? [rect.c0, rect.c1] : [rect.r0, rect.r1];
}

/** Is the water one cell away from this border (exactly one bank cell in between)? */
function oneCellBank(rect: Rect, side: Side, n: number): boolean {
  if (side === 'e') return rect.c1 === n - 2;
  if (side === 'w') return rect.c0 === 1;
  if (side === 's') return rect.r1 === n - 2;
  return rect.r0 === 1;
}

/** Clockwise quarter turn of a tile-local point (the same convention as `rotateLocal` in tiles.ts). */
function rotateAnchor(x: number, z: number, rot: number): [number, number] {
  const t = ((rot % 4) + 4) % 4;
  let p: [number, number] = [x, z];
  for (let i = 0; i < t; i++) p = [-p[1], p[0]];
  return p;
}

/**
 * The first occupied slot whose anchor sits on the bank strip (or within the margin of it) that would open on `side`.
 * Anchors are rotated with the tile, exactly as `resolveSlots` places them.
 */
function slotBlockingBank(w: Work, side: Side, n: number, cellSize: number, halfSize: number, anchors: Record<string, [number, number]>): string | null {
  const span = spanOf(w.orig!, side);
  const lo = (span[0] - n / 2) * cellSize - BANK_SLOT_MARGIN;
  const hi = (span[1] + 1 - n / 2) * cellSize + BANK_SLOT_MARGIN;
  const depth = halfSize - cellSize - BANK_SLOT_MARGIN;
  for (const [slotId, fill] of Object.entries(w.tile.placement.slots)) {
    const anchor = anchors[slotId];
    if (!anchor) continue;
    const [x, z] = rotateAnchor(anchor[0] + (fill.offset?.[0] ?? 0), anchor[1] + (fill.offset?.[1] ?? 0), w.tile.placement.rot);
    const along = side === 'e' || side === 'w' ? z : x;
    const outward = side === 'e' ? x : side === 'w' ? -x : side === 's' ? z : -z;
    if (outward >= depth && along >= lo && along <= hi) return slotId;
  }
  return null;
}

function edgeString(grid: string[][], side: Side): string {
  const n = grid.length;
  let s = '';
  for (let i = 0; i < n; i++) {
    if (side === 'n') s += grid[0][i];
    else if (side === 'e') s += grid[i][n - 1];
    else if (side === 's') s += grid[n - 1][n - 1 - i];
    else s += grid[n - 1 - i][0];
  }
  return s;
}

/**
 * Join adjacent fluid tiles in place: each tile gets its effective `cells` and `edges`, and a `fluid` record per shared
 * side. Returns every decision (joined, fall or refused) so validation and evidence can report them.
 * Deterministic: tiles are visited in resolve order, sides in e, s order (each pair once).
 */
export function connectFluidTiles(
  tiles: ResolvedTile[],
  byCoord: Map<string, ResolvedTile>,
  opts: { cellsPerSide: number; cellSize: number; halfSize: number; slots: Record<string, [number, number]>; maxStepLevels: number; codes?: readonly string[] },
): FluidConnection[] {
  const n = opts.cellsPerSide;
  const code = (opts.codes ?? FLUID_CODES)[0];
  const works = new Map<string, Work>();
  for (const t of tiles) {
    const grid = t.cells.map((row) => row.split(''));
    // Frozen lakes are solid ice: they never join liquid water.
    const orig = t.frozenLake ? null : fluidRect(t.cells, code);
    works.set(t.id, { tile: t, grid, orig, touched: orig ? touchedSides(orig, n) : new Set(), fluid: {} });
  }
  const out: FluidConnection[] = [];
  const refuseBoth = (a: Work, side: Side, b: Work, bSide: Side, levelDiff: number, reason: string) => {
    out.push(record(a, side, b.tile.id, levelDiff, 'refused', reason), record(b, bSide, a.tile.id, -levelDiff, 'refused', reason));
  };
  for (const t of tiles) {
    for (const side of ['e', 's'] as Side[]) {
      const [dx, dz] = DIR[side];
      const nb = byCoord.get(`${t.placement.x + dx},${t.placement.z + dz}`);
      if (!nb) continue;
      const a = works.get(t.id)!;
      const b = works.get(nb.id)!;
      if (!a.orig || !b.orig) continue;
      const bSide = OPP[side];
      const levelDiff = nb.level - t.level;
      const spanA = spanOf(a.orig, side), spanB = spanOf(b.orig, bSide);
      const reachesA = a.touched.has(side), reachesB = b.touched.has(bSide);
      if (spanA[0] !== spanB[0] || spanA[1] !== spanB[1]) {
        // water on one side whose span cannot match is reported, not guessed; water on neither side is not a join
        if (reachesA || reachesB) refuseBoth(a, side, b, bSide, levelDiff, 'water spans differ along the shared side');
        continue;
      }
      if (Math.abs(levelDiff) > opts.maxStepLevels) {
        refuseBoth(a, side, b, bSide, levelDiff, 'level step exceeds maxStepLevels');
        continue;
      }
      // lava has no spill sheet yet: lava pools join only on one level (a step stays closed)
      if (code !== 'w' && levelDiff !== 0) {
        refuseBoth(a, side, b, bSide, levelDiff, 'lava pools join only on one level');
        continue;
      }
      // Each side that must open: checked against the whole tile (its other borders and its slots)
      const reasons: string[] = [];
      const plan: [Work, Side][] = [];
      for (const [w, s] of [[a, side], [b, bSide]] as [Work, Side][]) {
        if (w.touched.has(s)) continue;
        if (!oneCellBank(w.orig!, s, n)) { reasons.push(`${w.tile.id}: water is more than one bank cell from the ${s} border`); continue; }
        const next = new Set(w.touched);
        next.add(s);
        if (!isOpenableShape(next)) { reasons.push(`${w.tile.id}: opening ${s} would open a third border`); continue; }
        const blocker = slotBlockingBank(w, s, n, opts.cellSize, opts.halfSize, opts.slots);
        if (blocker) { reasons.push(`${w.tile.id}: occupied slot "${blocker}" sits on the bank`); continue; }
        plan.push([w, s]);
      }
      if (reasons.length) {
        const reason = reasons.join('; ');
        refuseBoth(a, side, b, bSide, levelDiff, reason);
        continue;
      }
      for (const [w, s] of plan) w.touched.add(s);
      const state: FluidState = levelDiff === 0 ? 'joined' : 'fall';
      out.push(record(a, side, nb.id, levelDiff, state), record(b, bSide, t.id, -levelDiff, state));
    }
  }
  // Write the effective cells back. An extended tile's water is the box of its own rectangle grown to every border it
  // now reaches, so each tile stays one rectangle, corners of a 2x2 lake included.
  for (const w of works.values()) {
    const t = w.tile;
    if (w.orig && w.touched.size !== touchedSides(w.orig, n).size) {
      const o = w.orig;
      const box = {
        r0: w.touched.has('n') ? 0 : o.r0,
        r1: w.touched.has('s') ? n - 1 : o.r1,
        c0: w.touched.has('w') ? 0 : o.c0,
        c1: w.touched.has('e') ? n - 1 : o.c1,
      };
      for (let r = box.r0; r <= box.r1; r++) for (let c = box.c0; c <= box.c1; c++) w.grid[r][c] = code;
    }
    t.cells = w.grid.map((row) => row.join(''));
    t.edges = { n: edgeString(w.grid, 'n'), e: edgeString(w.grid, 'e'), s: edgeString(w.grid, 's'), w: edgeString(w.grid, 'w') };
    // merge with the records of earlier passes (water, then lava): one tile holds one record per side
    const merged = { ...(t.fluid ?? {}), ...(w.fluid as Partial<Record<Side, FluidConnection>>) };
    t.fluid = Object.keys(merged).length ? merged : undefined;
  }
  return out;
}

function record(w: Work, side: Side, with_: string, levelDiff: number, state: FluidState, reason?: string): FluidConnection {
  const c: FluidConnection = reason ? { side, state, with: with_, levelDiff, reason } : { side, state, with: with_, levelDiff };
  w.fluid[side] = c;
  return c;
}

/**
 * Connected bodies over the resolved tiles: tiles joined by `joined` or `fall` sides form one body (union-find).
 * A body's `id` is its smallest member id, so it stays stable for a given placement.
 */
export function fluidBodies(tiles: ResolvedTile[], code = 'w'): FluidBody[] {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    const p = parent.get(x) ?? x;
    if (p === x) return x;
    const root = find(p);
    parent.set(x, root);
    return root;
  };
  const union = (a: string, b: string) => {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent.set(ra < rb ? rb : ra, ra < rb ? ra : rb);
  };
  const wet = new Map<string, ResolvedTile>();
  for (const t of tiles) {
    if (!fluidRect(t.cells, code)) continue;
    wet.set(t.id, t);
    parent.set(t.id, t.id);
  }
  for (const t of wet.values()) {
    for (const c of Object.values(t.fluid ?? {})) if (c && c.state !== 'refused' && wet.has(c.with)) union(t.id, c.with);
  }
  const groups = new Map<string, ResolvedTile[]>();
  for (const t of wet.values()) {
    const r = find(t.id);
    const list = groups.get(r) ?? [];
    list.push(t);
    groups.set(r, list);
  }
  const bodies: FluidBody[] = [];
  for (const members of groups.values()) {
    members.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    let cells = 0, falls = 0;
    const levels = new Set<number>();
    for (const t of members) {
      cells += countCode(t.cells, code);
      levels.add(t.level);
      for (const c of Object.values(t.fluid ?? {})) if (c?.state === 'fall' && c.levelDiff > 0) falls++;
    }
    bodies.push({ id: members[0].id, code, members: members.map((t) => t.id), cells, levels: [...levels].sort((a, b) => a - b), waterfalls: falls });
  }
  return bodies.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

function countCode(cells: readonly string[], code: string): number {
  let k = 0;
  for (const row of cells) for (const ch of row) if (ch === code) k++;
  return k;
}
