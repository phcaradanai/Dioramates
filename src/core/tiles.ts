/**
 * Modular tile standard — pure logic (no rendering).
 *
 * Coordinate conventions (Bible 04):
 *  - World: +X east, +Z south, +Y up. Tile (x, z) has its centre at (x*size, level*levelHeight, z*size).
 *  - Tile-local cells: column c (west→east), row r (north→south); cells[r][c].
 *  - Rotation: `rot` quarter turns CLOCKWISE seen from above (north → east). In three.js: rotation.y = -rot·π/2.
 *  - Edges are read CLOCKWISE around the tile (N: W→E, E: N→S, S: E→W, W: S→N).
 *    Two facing edges therefore run in opposite directions: compare a[i] with b[n-1-i].
 */
import type { Content, TilePlacementT, StandardsT, TilesT, SlotFillT } from './schema.ts';
import { placementSurfaces } from './spatialSchema.ts';
import { connectFluidTiles, FLUID_CODES, type FluidConnection } from './fluidBodies.ts';

export type Side = 'n' | 'e' | 's' | 'w';
export const SIDES: readonly Side[] = ['n', 'e', 's', 'w'];
export const SIDE_DIR: Record<Side, readonly [number, number]> = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };
export const OPPOSITE: Record<Side, Side> = { n: 's', e: 'w', s: 'n', w: 'e' };

/** Rotate a square cell grid `rot` quarter turns clockwise. */
export function rotateCells(cells: readonly string[], rot: number): string[] {
  let g = cells.map((row) => row.split(''));
  const n = g.length;
  const turns = ((rot % 4) + 4) % 4;
  for (let t = 0; t < turns; t++) {
    const next: string[][] = [];
    for (let r = 0; r < n; r++) {
      next.push([]);
      for (let c = 0; c < n; c++) next[r].push(g[n - 1 - c][r]);
    }
    g = next;
  }
  return g.map((row) => row.join(''));
}

/** Read one edge clockwise. */
export function edgeOf(cells: readonly string[], side: Side): string {
  const n = cells.length;
  let s = '';
  for (let i = 0; i < n; i++) {
    if (side === 'n') s += cells[0][i];
    else if (side === 'e') s += cells[i][n - 1];
    else if (side === 's') s += cells[n - 1][n - 1 - i];
    else s += cells[n - 1 - i][0];
  }
  return s;
}

export function edgesOf(cells: readonly string[]): Record<Side, string> {
  return { n: edgeOf(cells, 'n'), e: edgeOf(cells, 'e'), s: edgeOf(cells, 's'), w: edgeOf(cells, 'w') };
}

export function compatSet(tiles: TilesT): Set<string> {
  const s = new Set<string>();
  for (const [a, b] of tiles.edgeCompat) {
    s.add(a + b);
    s.add(b + a);
  }
  return s;
}

/** Compare two facing edges (each read clockwise around its own tile). Returns indices (of a) that do not match. */
export function edgeMismatches(a: string, b: string, compat: Set<string>): number[] {
  const n = a.length;
  const bad: number[] = [];
  for (let i = 0; i < n; i++) if (!compat.has(a[i] + b[n - 1 - i])) bad.push(i);
  return bad;
}

/** Rotate a tile-local point clockwise (seen from above). */
export function rotateLocal(x: number, z: number, rot: number): [number, number] {
  const t = ((rot % 4) + 4) % 4;
  if (t === 0) return [x, z];
  if (t === 1) return [-z, x];
  if (t === 2) return [-x, -z];
  return [z, -x];
}

export function cellSize(std: StandardsT): number {
  return std.tile.size / std.tile.cellsPerSide;
}

export function cellCenterLocal(c: number, r: number, std: StandardsT): [number, number] {
  const cs = cellSize(std);
  const half = (std.tile.cellsPerSide - 1) / 2;
  return [(c - half) * cs, (r - half) * cs];
}

export function localToCell(x: number, z: number, std: StandardsT): [number, number] {
  const cs = cellSize(std);
  const n = std.tile.cellsPerSide;
  const c = Math.floor((x + std.tile.size / 2) / cs);
  const r = Math.floor((z + std.tile.size / 2) / cs);
  return [Math.min(n - 1, Math.max(0, c)), Math.min(n - 1, Math.max(0, r))];
}

export interface ResolvedTile {
  placement: TilePlacementT;
  id: string;
  typeId: string;
  cells: string[];
  edges: Record<Side, string>;
  /** World position of the tile origin (centre of the cap top). */
  origin: [number, number, number];
  level: number;
  /** Frozen lake tile (`tags: frozen-lake`): pond water cells are solid ice at the water line. */
  frozenLake?: boolean;
  /** Connected-fluid record per shared side (ADR 0078): joined, waterfall or refused. Absent when no side has water. */
  fluid?: Partial<Record<Side, FluidConnection>>;
}

export interface ResolvedSlot {
  tileId: string;
  slotId: string;
  fill: SlotFillT;
  /** World position of the object's origin (ground contact). */
  pos: [number, number, number];
  /** World yaw in radians (three.js convention: rotation.y). */
  yaw: number;
  scale: number;
  variant: string;
}

export const tileKey = (x: number, z: number) => `${x},${z}`;

export function resolveTiles(content: Pick<Content, 'standards' | 'tiles' | 'scene'>): {
  tiles: ResolvedTile[];
  byCoord: Map<string, ResolvedTile>;
  issues: string[];
} {
  const { standards: std, tiles: lib, scene } = content;
  const issues: string[] = [];
  const out: ResolvedTile[] = [];
  const byCoord = new Map<string, ResolvedTile>();
  for (const p of scene.tiles) {
    const type = lib.types[p.type];
    if (!type) {
      issues.push(`tile ${p.id}: unknown type "${p.type}"`);
      continue;
    }
    const key = tileKey(p.x, p.z);
    if (byCoord.has(key)) issues.push(`tile ${p.id}: overlaps ${byCoord.get(key)!.id} at (${p.x},${p.z})`);
    if (p.level < std.tile.minLevel || p.level > std.tile.maxLevel)
      issues.push(`tile ${p.id}: level ${p.level} outside [${std.tile.minLevel}, ${std.tile.maxLevel}]`);
    const cells = rotateCells(type.cells, p.rot);
    const rt: ResolvedTile = {
      placement: p,
      id: p.id,
      typeId: p.type,
      cells,
      edges: edgesOf(cells),
      origin: [p.x * std.tile.size, p.level * std.tile.levelHeight, p.z * std.tile.size],
      level: p.level,
      frozenLake: !!type.tags?.includes('frozen-lake'),
    };
    out.push(rt);
    byCoord.set(key, rt);
  }
  // Connected fluid bodies (ADR 0078): adjacent compatible water tiles open their bank and merge. Every consumer of
  // resolveTiles (terrain, physics, nav, placement, validation) then reads the same effective water.
  // one pass per fluid code: water and lava never mix (a tile's cells hold one code at a time, and each pass reads only its own)
  for (const code of FLUID_CODES) {
    connectFluidTiles(out, byCoord, {
      cellsPerSide: std.tile.cellsPerSide,
      cellSize: std.tile.size / std.tile.cellsPerSide,
      halfSize: std.tile.size / 2,
      slots: std.tile.slots,
      maxStepLevels: std.tile.maxStepLevels,
      codes: [code],
    });
  }
  return { tiles: out, byCoord, issues };
}

/**
 * The object-local point that touches the ground (ADR 0044): the authored `placement.groundAnchor`, else the bottom
 * centre of the measured rigid `placement.bounds`. null = the object origin is the ground point (every procedural prop).
 * Design units, before the object scale.
 */
export function objectGroundAnchor(obj: { placement?: { groundAnchor?: readonly number[]; bounds?: { min: readonly number[]; max: readonly number[] } } }): [number, number, number] | null {
  const p = obj.placement;
  if (!p) return null;
  if (p.groundAnchor) return [p.groundAnchor[0], p.groundAnchor[1], p.groundAnchor[2]];
  if (p.bounds) return [(p.bounds.min[0] + p.bounds.max[0]) / 2, p.bounds.min[1], (p.bounds.min[2] + p.bounds.max[2]) / 2];
  return null;
}

/**
 * Offset from a model's origin to its placement ground anchor in tile-local coordinates, rotated and scaled by a
 * slot fill (ADR 0044). resolveSlots() subtracts this from the slot point to place the model origin.
 */
export function slotAnchorOriginOffset(
  obj: { placement?: { groundAnchor?: readonly number[]; bounds?: { min: readonly number[]; max: readonly number[] } } },
  rotDeg: number,
  scale: number,
): [number, number] {
  const ga = objectGroundAnchor(obj);
  if (!ga) return [0, 0];
  const a = (rotDeg * Math.PI) / 180;
  const c = Math.cos(a), s = Math.sin(a);
  const ax = ga[0] * scale, az = ga[2] * scale;
  return [ax * c + az * s, -ax * s + az * c];
}

/** Resolve every filled slot of every tile into world placements (rotation-aware). */
export function resolveSlots(
  content: Pick<Content, 'standards' | 'objects'>,
  tiles: ResolvedTile[],
): { slots: ResolvedSlot[]; issues: string[] } {
  const issues: string[] = [];
  const slots: ResolvedSlot[] = [];
  const std = content.standards;
  for (const t of tiles) {
    for (const [slotId, fill] of Object.entries(t.placement.slots)) {
      const anchor = std.tile.slots[slotId];
      const obj = content.objects.objects[fill.object];
      if (!anchor) {
        issues.push(`tile ${t.id}: unknown slot "${slotId}"`);
        continue;
      }
      if (!obj) {
        issues.push(`tile ${t.id}.${slotId}: unknown object "${fill.object}"`);
        continue;
      }
      const variant = fill.variant ?? obj.defaultVariant;
      if (!obj.variants[variant]) issues.push(`tile ${t.id}.${slotId}: object ${fill.object} has no variant "${variant}"`);
      const lx = anchor[0] + (fill.offset?.[0] ?? 0);
      const lz = anchor[1] + (fill.offset?.[1] ?? 0);
      const [rx, rz] = rotateLocal(lx, lz, t.placement.rot);
      // Placement-level fill.submerged wins over the object default. Submerged props sit on the pond bed shelf
      // (bedTop = -(waterDepth + 0.085), the same offset pondProfile uses); onWater props float at the water line.
      const submerged = fill.submerged ?? obj.submerged ?? false;
      let waterY = submerged ? -(std.tile.waterDepth + 0.085) : obj.onWater ? -std.tile.waterDepth : 0;
      // Frozen lakes are solid ice at the water line (a grounded prop over the pond stands on the ice sheet); a
      // water-allowed prop (reeds, coral, floating leaf piles) rests on the open water surface, not the pond bed.
      const allowsWater = !submerged && !obj.onWater && !obj.walkableDeck && !obj.placement?.floating?.intentional && placementSurfaces(obj, std.spatial, std.scale.metersPerUnit).includes('water');
      if ((t.frozenLake || allowsWater) && !submerged && !obj.onWater && !obj.placement?.floating?.intentional) {
        const wr = waterRect(t.cells);
        if (wr) {
          const n = std.tile.cellsPerSide, cs = std.tile.size / n;
          const pad = std.tile.waterBank * 0.35;
          const x0 = (wr.c0 - n / 2) * cs - pad, x1 = (wr.c1 + 1 - n / 2) * cs + pad;
          const z0 = (wr.r0 - n / 2) * cs - pad, z1 = (wr.r1 + 1 - n / 2) * cs + pad;
          if (rx >= x0 && rx <= x1 && rz >= z0 && rz <= z1) waterY = -std.tile.waterDepth;
        }
      }
      // Tile rot is clockwise quarter turns (three.js: negative Y rotation); slot rot is three.js-style degrees.
      const yaw = -t.placement.rot * (Math.PI / 2) + ((fill.rot ?? 0) * Math.PI) / 180;
      const scale = (fill.scale ?? 1) * (obj.scale ?? 1);
      // The slot point is where the object's GROUND ANCHOR stands, not where its model origin is: shift the origin by
      // the rotated, scaled anchor so an imported model whose trunk is off its origin still touches the tile (ADR 0044).
      const ga = objectGroundAnchor(obj);
      const ax = ga ? ga[0] * scale : 0, az = ga ? ga[2] * scale : 0;
      const cos = Math.cos(yaw), sin = Math.sin(yaw);
      slots.push({
        tileId: t.id,
        slotId,
        fill,
        pos: [t.origin[0] + rx - (ax * cos + az * sin), t.origin[1] + waterY - (ga ? ga[1] * scale : 0), t.origin[2] + rz - (-ax * sin + az * cos)],
        yaw,
        scale,
        variant,
      });
    }
  }
  return { slots, issues };
}

export interface EdgeReport {
  a: string;
  b: string;
  side: Side;
  ok: boolean;
  levelDiff: number;
  mismatches: number[];
  reason?: string;
}

/** Check every pair of neighbouring tiles. Unneighboured edges (diorama boundary) are always valid. */
export function checkConnections(content: Pick<Content, 'standards' | 'tiles'>, tiles: ResolvedTile[], byCoord: Map<string, ResolvedTile>): EdgeReport[] {
  const compat = compatSet(content.tiles);
  const surf = content.tiles.surfaces;
  const out: EdgeReport[] = [];
  for (const t of tiles) {
    for (const side of ['e', 's'] as Side[]) {
      const [dx, dz] = SIDE_DIR[side];
      const nb = byCoord.get(tileKey(t.placement.x + dx, t.placement.z + dz));
      if (!nb) continue;
      const ea = t.edges[side];
      const eb = nb.edges[OPPOSITE[side]];
      const levelDiff = nb.level - t.level;
      let mismatches = edgeMismatches(ea, eb, compat);
      let reason: string | undefined;
      // A connected waterfall (ADR 0078) is the one level step water may make: both sides are the same body of water.
      if (Math.abs(levelDiff) > 0 && t.fluid?.[side]?.state !== 'fall') {
        // A level step is only allowed where both sides are solid ground (no water on a cliff edge).
        const n = ea.length;
        const stepBad: number[] = [];
        for (let i = 0; i < n; i++) {
          const sa = surf[ea[i]];
          const sb = surf[eb[n - 1 - i]];
          if (!sa?.ground || !sb?.ground) stepBad.push(i);
        }
        if (Math.abs(levelDiff) > content.standards.tile.maxStepLevels) reason = `level step ${levelDiff} exceeds maxStepLevels`;
        else if (stepBad.length) reason = 'non-ground cells on a level step';
        mismatches = [...new Set([...mismatches, ...stepBad])];
      }
      if (mismatches.length && !reason) reason = `surface mismatch ${ea} ↔ ${[...eb].reverse().join('')}`;
      out.push({ a: t.id, b: nb.id, side, ok: mismatches.length === 0 && !reason, levelDiff, mismatches, reason });
    }
  }
  return out;
}

/** Water cells of a tile must form one axis-aligned rectangle not touching the border (v1 pond rule). */
export function waterRect(cells: readonly string[]): { c0: number; r0: number; c1: number; r1: number } | null {
  let c0 = Infinity, r0 = Infinity, c1 = -Infinity, r1 = -Infinity, count = 0;
  for (let r = 0; r < cells.length; r++)
    for (let c = 0; c < cells[r].length; c++)
      if (cells[r][c] === 'w') {
        c0 = Math.min(c0, c); r0 = Math.min(r0, r); c1 = Math.max(c1, c); r1 = Math.max(r1, r); count++;
      }
  if (!count) return null;
  return { c0, r0, c1, r1 };
}

export interface WaterOpenEdges {
  n: boolean;
  e: boolean;
  s: boolean;
  w: boolean;
}

/** Which tile borders a water rectangle opens onto (all false for closed ponds or dry tiles). */
export function waterOpenEdges(cells: readonly string[]): WaterOpenEdges {
  const wr = waterRect(cells);
  const n = cells.length;
  if (!wr || !n) return { n: false, e: false, s: false, w: false };
  return { n: wr.r0 === 0, e: wr.c1 === n - 1, s: wr.r1 === n - 1, w: wr.c0 === 0 };
}

export function validateTileType(id: string, cells: readonly string[], content: Pick<Content, 'standards' | 'tiles'>): string[] {
  const n = content.standards.tile.cellsPerSide;
  const issues: string[] = [];
  if (cells.length !== n) issues.push(`${id}: expected ${n} rows, got ${cells.length}`);
  cells.forEach((row, r) => {
    if (row.length !== n) issues.push(`${id}: row ${r} has ${row.length} cells, expected ${n}`);
    for (const ch of row) if (!content.tiles.surfaces[ch]) issues.push(`${id}: unknown surface code "${ch}"`);
  });
  const wr = waterRect(cells);
  if (wr) {
    let count = 0;
    for (const row of cells) for (const ch of row) if (ch === 'w') count++;
    if (count !== (wr.c1 - wr.c0 + 1) * (wr.r1 - wr.r0 + 1)) issues.push(`${id}: water cells are not a rectangle`);
    const touchesCol = wr.c0 === 0 || wr.c1 === n - 1;
    const touchesRow = wr.r0 === 0 || wr.r1 === n - 1;
    // Open-edge channels (streams, springs, pond inlets) must stay inset from corners so banks flank every channel.
    if (touchesCol && touchesRow) issues.push(`${id}: water touches the tile border at a corner (channels must stay inset from corners)`);
    else if ((touchesCol && (wr.r0 === 0 || wr.r1 === n - 1)) || (touchesRow && (wr.c0 === 0 || wr.c1 === n - 1)))
      issues.push(`${id}: water touches the tile border (v1 ponds are closed)`);
  }
  return issues;
}
