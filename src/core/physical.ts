/**
 * Physical layout (M04): the static collision world under the animated diorama.
 *
 * `buildPhysicalLayout` resolves the same tiles and slots the renderer draws into flat physics
 * colliders plus an O(1) `sample(x, z)` ground query — one source of truth for the physics fixture
 * (src/world/physicalWorld.ts), swept navigation (NavGrid's layout argument) and the agent's
 * ground probe. The pond bank/shelf/water/bed offsets live in `pondProfile`, shared with
 * src/render/terrain.ts so the visible terrain and its colliders can never drift apart.
 *
 * Ponds stay physically open: a real bank you can stand on and a bed under the water — never a
 * lid of fake ground over the pond. When the creature's water policy is 'blocked', invisible
 * boundary walls keep it out (see BOUNDARY); with 'wade' the water samples walkable and no walls
 * are built.
 *
 * Pure and deterministic: no three.js, no randomness.
 */
import type { Content } from './schema.ts';
import { type ResolvedSlot, type ResolvedTile, tileKey, waterOpenEdges, waterRect, type WaterOpenEdges } from './tiles.ts';

// ───────────────────────────────────────────────────────────── contract

export type PhysicalCollider = {
  id: string;
  kind: 'terrain' | 'object' | 'boundary';
  /** Collider centre in world metres, with a world yaw in radians. */
  center: [number, number, number];
  yaw: number;
  /** Solid props retain their semantic surface classification for contact consumers. */
  surface?: Content['objects']['objects'][string]['category'];
} & (
  | { shape: 'box'; size: [number, number, number] }
  | { shape: 'cylinder'; radius: number; height: number }
);

export interface PhysicalSurface {
  /** Surface type id from tiles.surfaces (e.g. "grass", "shore", "water") */
  id: string;
  code: string;
  /** Ground height (m) at the sampled point: cap top, bank shelf or pond bed */
  y: number;
  walkable: boolean;
  water: boolean;
}

export interface PhysicalLayout {
  colliders: PhysicalCollider[];
  /** Ground at a world point; undefined off the diorama. */
  sample(x: number, z: number): PhysicalSurface | undefined;
}

export interface PhysicalMotion {
  /** Standing capsule height (m): feet to top */
  height: number;
  /** Downward acceleration (m/s²) */
  gravity: number;
  /** 'blocked' = boundary walls keep the creature out of the water; 'wade' = it may enter */
  water: 'blocked' | 'wade';
  /** Capsule radius (m): motion.radius × creature scale */
  radius: number;
}

/** Earth gravity: a universal constant, not project tuning (contrast pond geometry, which is content). */
export const DEFAULT_GRAVITY = 9.81;

/**
 * The creature's physics capsule (M04). `motion.physical` overrides the derived defaults; `radius`
 * is always derived (`motion.radius × scale`) so the collision core is never authored twice.
 */
export function physicalMotion(c: Pick<Content, 'creature' | 'standards'>): PhysicalMotion {
  const d = c.creature;
  const p = d.motion.physical;
  return {
    height: p?.height ?? d.body.height * d.scale * c.standards.scale.metersPerUnit,
    gravity: p?.gravity ?? DEFAULT_GRAVITY,
    water: p?.water ?? 'blocked',
    radius: d.motion.radius * d.scale * c.standards.scale.metersPerUnit,
  };
}

// ───────────────────────────────────────────────────────────── pond profile

export interface PondProfile {
  /** The cap opening grows this far past the water cells */
  bankOuter: number;
  /** The bank/shelf ring outer edge past the water cells */
  shelfOuter: number;
  /** The bank/shelf ring inner edge past the water cells: the true waterline */
  shelfInner: number;
  /** The visible water plane grows this far past the water cells (tucks under the shelf) */
  waterOuter: number;
  /** Shelf top below the cap top */
  shelfTop: number;
  shelfThickness: number;
  /** Pond bed top below the cap top */
  bedTop: number;
  bedThickness: number;
  /** Extra cap depth where the cap has a pond opening */
  capExtra: number;
}

/**
 * Pond geometry shared by the renderer and the physical layout — the single place the bank, shelf,
 * water and bed offsets are defined. The values are the shipped terrain build's own.
 */
export function pondProfile(std: Pick<Content['standards']['tile'], 'waterBank' | 'waterDepth'>): PondProfile {
  return {
    bankOuter: std.waterBank + 0.1,
    shelfOuter: std.waterBank + 0.15,
    shelfInner: std.waterBank * 0.35,
    waterOuter: std.waterBank * 0.35 + 0.05,
    shelfTop: -0.028,
    shelfThickness: 0.09,
    bedTop: -(std.waterDepth + 0.085),
    bedThickness: 0.06,
    capExtra: 0.12,
  };
}

/**
 * Invisible policy colliders (no visual counterpart). A boundary wall drops `drop` below the ground
 * it fences so the bank never reads as a step, and its top clears the character controller's
 * autostep allowance (`overstep` on top of levelHeight × maxStepLevels): a wall you could step
 * onto would be a ledge, not a fence. Exterior edges of the diorama never get one: those are
 * natural falls.
 */
export const BOUNDARY = { drop: 0.18, thickness: 0.04, overstep: 0.02 };

export interface Rect2D {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export interface TileWaterLayout {
  open: WaterOpenEdges;
  isOpen: boolean;
  shape: 'pond' | 'stream' | 'basin';
  /** One or two local-space rectangles describing the waterline (union for basin + inlet neck). */
  waterRects: Rect2D[];
  /** Corresponding cap-opening rectangles in local tile space. */
  capRects: Rect2D[];
  /** Corresponding sandy bank-shelf outer rectangles in local tile space. */
  shelfOuterRects: Rect2D[];
  /** Corresponding water-plane mesh rectangles in local tile space (extend to ±size/2 on open edges). */
  meshRects: Rect2D[];
  /** Primary water rect (for WaterSurface SDF, ripples and floating debris). */
  primaryWater: Rect2D;
  /** Primary SDF corner radius. */
  sdfRadius: number;
}

/**
 * Shared local-space water geometry for any water tile (closed pond, open stream, spring source or pond inlet).
 * Used identically by `buildPhysicalLayout`, `src/render/terrain.ts` and `src/render/scatter.ts`.
 */
export function tileWaterLayout(
  t: ResolvedTile,
  std: Pick<Content['standards']['tile'], 'size' | 'cellsPerSide' | 'gap' | 'waterBank' | 'waterDepth'>,
  shape: 'pond' | 'stream' | 'basin' = 'pond',
): TileWaterLayout | null {
  const wr = waterRect(t.cells);
  if (!wr) return null;
  const n = std.cellsPerSide;
  const cs = std.size / n;
  const half = std.size / 2;
  const capHalf = (std.size - std.gap) / 2;
  const pond = pondProfile(std);
  const open = waterOpenEdges(t.cells);
  const isOpen = open.n || open.e || open.s || open.w;
  const cellRect: Rect2D = {
    x0: (wr.c0 - n / 2) * cs,
    z0: (wr.r0 - n / 2) * cs,
    x1: (wr.c1 + 1 - n / 2) * cs,
    z1: (wr.r1 + 1 - n / 2) * cs,
  };
  if (!isOpen) {
    const w = grow(cellRect, pond.shelfInner);
    const c = grow(cellRect, pond.bankOuter);
    const s = grow(cellRect, pond.shelfOuter);
    const m = grow(cellRect, pond.waterOuter);
    return {
      open, isOpen: false, shape: 'pond',
      waterRects: [w], capRects: [c], shelfOuterRects: [s], meshRects: [m],
      primaryWater: w, sdfRadius: Math.min(0.26, (w.x1 - w.x0) / 2, (w.z1 - w.z0) / 2),
    };
  }
  // Open-edge channel: inset slightly on closed sides so wide walkable banks flank streams; flush at ±half on open edges.
  const ext = (r: Rect2D, closedPad: number, openVal: number): Rect2D => ({
    x0: open.w ? -openVal : r.x0 - closedPad,
    z0: open.n ? -openVal : r.z0 - closedPad,
    x1: open.e ? openVal : r.x1 + closedPad,
    z1: open.s ? openVal : r.z1 + closedPad,
  });
  if (shape === 'basin' && (Number(open.n) + Number(open.e) + Number(open.s) + Number(open.w) === 1)) {
    // One-inlet pond (e.g. Crescent Pond): a stream-width neck at the open edge widening seamlessly into a rounded basin.
    const neckDepth = cs;
    const neck: Rect2D = { ...cellRect };
    const basin: Rect2D = { ...cellRect };
    if (open.n) { neck.z1 = -half + neckDepth; basin.z0 = -half + neckDepth; }
    else if (open.s) { neck.z0 = half - neckDepth; basin.z1 = half - neckDepth; }
    else if (open.w) { neck.x1 = -half + neckDepth; basin.x0 = -half + neckDepth; }
    else if (open.e) { neck.x0 = half - neckDepth; basin.x1 = half - neckDepth; }
    // Neck is open on BOTH its outer tile edge and its inner junction with the basin (never pinch or wall across the junction!).
    const neckExt = (sidePad: number, openVal: number): Rect2D => {
      if (open.n) return { x0: neck.x0 - sidePad, z0: -openVal, x1: neck.x1 + sidePad, z1: neck.z1 };
      if (open.s) return { x0: neck.x0 - sidePad, z0: neck.z0, x1: neck.x1 + sidePad, z1: openVal };
      if (open.w) return { x0: -openVal, z0: neck.z0 - sidePad, x1: neck.x1, z1: neck.z1 + sidePad };
      return { x0: neck.x0, z0: neck.z0 - sidePad, x1: openVal, z1: neck.z1 + sidePad };
    };
    const neckW = neckExt(-0.06, half);
    const neckC = neckExt(0.06, capHalf + 0.02);
    const neckS = neckExt(0.1, half);
    const neckM = neckExt(-0.03, half + 0.006);
    // Keep basin joined flush to the neck on the open-facing side and rounded/wide on its three closed banks.
    const bPad = (side: 'n' | 'e' | 's' | 'w', pad: number) => (open[side] ? 0 : pad);
    const bGrow = (pad: number): Rect2D => ({
      x0: basin.x0 - bPad('w', pad), z0: basin.z0 - bPad('n', pad),
      x1: basin.x1 + bPad('e', pad), z1: basin.z1 + bPad('s', pad),
    });
    const basinW = bGrow(0.06);
    const basinC = bGrow(0.18);
    const basinS = bGrow(0.22);
    const basinM = bGrow(0.09);
    const rad = Math.min(0.46, (basinW.x1 - basinW.x0) / 2, (basinW.z1 - basinW.z0) / 2);
    return {
      open, isOpen: true, shape: 'basin',
      waterRects: [basinW, neckW],
      capRects: [basinC, neckC],
      shelfOuterRects: [basinS, neckS],
      meshRects: [basinM, neckM],
      primaryWater: basinW,
      sdfRadius: rad,
    };
  }
  const w = ext(cellRect, -0.06, half);
  const c = ext(cellRect, 0.06, capHalf + 0.02);
  const s = ext(cellRect, 0.1, half);
  const m = ext(cellRect, -0.03, half + 0.006);
  return {
    open, isOpen: true, shape: 'stream',
    waterRects: [w], capRects: [c], shelfOuterRects: [s], meshRects: [m],
    primaryWater: w, sdfRadius: Math.min(0.2, (w.x1 - w.x0) / 2, (w.z1 - w.z0) / 2),
  };
}

// ───────────────────────────────────────────────────────────── build

type Rect = Rect2D;
/** A water rectangle in cell indices, as `waterRect` returns it (null when a tile has none). */
interface CellRect { c0: number; r0: number; c1: number; r1: number }
/** A rectangle grown outward by `g` on every side. */
const grow = (r: Rect, g: number): Rect => ({ x0: r.x0 - g, z0: r.z0 - g, x1: r.x1 + g, z1: r.z1 + g });
const shiftRect = (r: Rect, ox: number, oz: number): Rect => ({ x0: r.x0 + ox, z0: r.z0 + oz, x1: r.x1 + ox, z1: r.z1 + oz });
const inRect = (r: Rect, x: number, z: number) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;

/** Subtract a set of open 1D intervals `[a, b]` from `[lo, hi]`, returning the remaining solid segments. */
function subtractIntervals(lo: number, hi: number, cuts: readonly [number, number][]): [number, number][] {
  let segs: [number, number][] = [[lo, hi]];
  for (const [c0, c1] of cuts) {
    const next: [number, number][] = [];
    for (const [s0, s1] of segs) {
      if (c1 <= s0 || c0 >= s1) { next.push([s0, s1]); continue; }
      if (c0 > s0 + 1e-4) next.push([s0, c0]);
      if (c1 < s1 - 1e-4) next.push([c1, s1]);
    }
    segs = next;
  }
  return segs;
}

interface ResolvedDeck {
  id: string;
  cx: number;
  cy: number;
  cz: number;
  yaw: number;
  cos: number;
  sin: number;
  halfLen: number;
  halfWid: number;
  thickness: number;
  arch: number;
  railHeight: number;
  railThickness: number;
  surface: string;
}

function deckHeightAt(deck: ResolvedDeck, lx: number): number {
  const u = Math.min(1, Math.abs(lx) / Math.max(deck.halfLen, 1e-4));
  return deck.cy + deck.arch * (1 - u * u);
}

/**
 * Build the static collision world. Terrain: one cap box per solid tile; a pond or stream tile becomes a
 * cap frame around its opening, a bank shelf ring and a bed. Objects: their authored collider, optional
 * `walkableDeck` bridge support + rails, or the legacy footprint cylinder when an object authors none and
 * its footprint blocks. Boundary walls: closed waterlines (split where a walkable bridge crosses), water
 * and unclimbable cliffs elsewhere — never the diorama's exterior edge or open `w ↔ w` water seams.
 */
export function buildPhysicalLayout(
  content: Pick<Content, 'standards' | 'tiles' | 'objects' | 'creature'>,
  tiles: ResolvedTile[],
  slots: ResolvedSlot[],
): PhysicalLayout {
  const std = content.standards;
  const tile = std.tile;
  const half = tile.size / 2;
  const cs = tile.size / tile.cellsPerSide;
  const pond = pondProfile(tile);
  const capDepth = tile.capThickness + pond.capExtra;
  const stepOver = tile.levelHeight * tile.maxStepLevels + BOUNDARY.overstep;
  const wade = physicalMotion(content).water === 'wade';
  const colliders: PhysicalCollider[] = [];
  const byCoord = new Map(tiles.map((t) => [tileKey(t.placement.x, t.placement.z), t]));

  // Pre-resolve walkable bridge/ramp decks so water walls open cleanly at bridge approaches.
  const decks: ResolvedDeck[] = [];
  for (const s of slots) {
    const obj = content.objects.objects[s.fill.object];
    const d = obj?.walkableDeck;
    if (!d) continue;
    const cos = Math.cos(s.yaw), sin = Math.sin(s.yaw);
    const lx = d.offset[0] * s.scale, lz = d.offset[2] * s.scale;
    const cx = s.pos[0] + lx * cos + lz * sin;
    const cz = s.pos[2] - lx * sin + lz * cos;
    const cy = s.pos[1] + d.offset[1] * s.scale;
    const deck: ResolvedDeck = {
      id: `${s.tileId}.${s.slotId}`,
      cx, cy, cz, yaw: s.yaw, cos, sin,
      halfLen: (d.size[0] * s.scale) / 2,
      halfWid: (d.size[2] * s.scale) / 2,
      thickness: d.size[1] * s.scale,
      arch: (d.arch ?? 0) * s.scale,
      railHeight: (d.railHeight ?? 0) * s.scale,
      railThickness: (d.railThickness ?? 0.06) * s.scale,
      surface: d.surface ?? 'wood',
    };
    decks.push(deck);
    // Segmented flat/stepped terrain support boxes following the gentle arch (each step stays well under maxStep).
    const segs = deck.arch > 0.01 ? 5 : 1;
    const segLen = (deck.halfLen * 2) / segs;
    for (let i = 0; i < segs; i++) {
      const sx = -deck.halfLen + (i + 0.5) * segLen;
      const topY = deckHeightAt(deck, sx);
      const wx = deck.cx + sx * cos;
      const wz = deck.cz - sx * sin;
      colliders.push({
        id: `${deck.id}:deck:${i}`, kind: 'terrain', surface: 'log', shape: 'box', yaw: deck.yaw,
        center: [wx, topY - deck.thickness / 2, wz],
        size: [segLen + 0.02, deck.thickness, deck.halfWid * 2],
      });
    }
    if (deck.railHeight > 0) {
      const rzOff = deck.halfWid + deck.railThickness / 2;
      for (const [tag, sign] of [['n', -1], ['s', 1]] as const) {
        const rz = sign * rzOff;
        colliders.push({
          id: `${deck.id}:rail:${tag}`, kind: 'object', surface: 'log', shape: 'box', yaw: deck.yaw,
          center: [deck.cx + rz * sin, deck.cy + deck.arch * 0.5 + deck.railHeight / 2, deck.cz + rz * cos],
          size: [deck.halfLen * 2, deck.railHeight, deck.railThickness],
        });
      }
    }
  }

  /** Interval along a water wall (`axis` at `at`) overlapped by any walkable deck (so bridges open water fences). */
  const deckCutsForWall = (axis: 'x' | 'z', at: number, lo: number, hi: number): [number, number][] => {
    const cuts: [number, number][] = [];
    for (const d of decks) {
      // Transform the wall line segment into deck-local space and clip against the deck's walkable corridor.
      const samples = 24;
      let inRun = false, runStart = lo;
      for (let i = 0; i <= samples; i++) {
        const v = lo + ((hi - lo) * i) / samples;
        const wx = axis === 'x' ? at : v;
        const wz = axis === 'z' ? at : v;
        const dx = wx - d.cx, dz = wz - d.cz;
        const lx = dx * d.cos - dz * d.sin;
        const lz = dx * d.sin + dz * d.cos;
        const inside = Math.abs(lx) <= d.halfLen + 0.05 && Math.abs(lz) <= d.halfWid + 0.02;
        if (inside && !inRun) { inRun = true; runStart = v; }
        else if (!inside && inRun) { inRun = false; cuts.push([runStart, v]); }
      }
      if (inRun) cuts.push([runStart, hi]);
    }
    return cuts;
  };

  /** A rectangular ring (outer minus inner) as four boxes that touch at the corners. */
  const pushRing = (t: ResolvedTile, outer: Rect, inner: Rect, top: number, depth: number, tag: string) => {
    const push = (x0: number, z0: number, x1: number, z1: number, side: string) => {
      const sx = x1 - x0, sz = z1 - z0;
      if (sx <= 1e-4 || sz <= 1e-4) return;
      colliders.push({
        id: `${t.id}:${tag}:${side}`, kind: 'terrain', shape: 'box', yaw: 0,
        center: [(x0 + x1) / 2, top - depth / 2, (z0 + z1) / 2], size: [sx, depth, sz],
      });
    };
    const ix0 = Math.max(outer.x0, inner.x0), ix1 = Math.min(outer.x1, inner.x1);
    const iz0 = Math.max(outer.z0, inner.z0), iz1 = Math.min(outer.z1, inner.z1);
    push(outer.x0, outer.z0, outer.x1, iz0, 'n');
    push(outer.x0, iz1, outer.x1, outer.z1, 's');
    push(outer.x0, iz0, ix0, iz1, 'w');
    push(ix1, iz0, outer.x1, iz1, 'e');
  };
  const pushWall = (id: string, axis: 'x' | 'z', at: number, lo: number, hi: number, y0: number, y1: number) => {
    if (hi - lo <= 1e-4) return;
    colliders.push({
      id, kind: 'boundary', shape: 'box', yaw: 0,
      center: [axis === 'x' ? at : (lo + hi) / 2, (y0 + y1) / 2, axis === 'x' ? (lo + hi) / 2 : at],
      size: [axis === 'x' ? BOUNDARY.thickness : hi - lo, y1 - y0, axis === 'x' ? hi - lo : BOUNDARY.thickness],
    });
  };
  const pushWaterWall = (id: string, axis: 'x' | 'z', at: number, lo: number, hi: number, y0: number, y1: number) => {
    const cuts = deckCutsForWall(axis, at, lo, hi);
    if (!cuts.length) { pushWall(id, axis, at, lo, hi, y0, y1); return; }
    subtractIntervals(lo, hi, cuts).forEach(([a, b], idx) => pushWall(`${id}:${idx}`, axis, at, a, b, y0, y1));
  };

  // ── terrain: boxes touch at the tile seams, like the physics fixture's grid
  const waterLayouts = new Map<ResolvedTile, TileWaterLayout | null>();
  for (const t of tiles) {
    const type = content.tiles.types[t.typeId];
    const wl = tileWaterLayout(t, tile, type?.waterShape ?? 'pond');
    waterLayouts.set(t, wl);
    const [ox, oy, oz] = t.origin;
    if (!wl) {
      colliders.push({
        id: `${t.id}:cap`, kind: 'terrain', shape: 'box', yaw: 0,
        center: [ox, oy - tile.capThickness / 2, oz], size: [tile.size, tile.capThickness, tile.size],
      });
      continue;
    }
    const tileBounds: Rect = { x0: ox - half, z0: oz - half, x1: ox + half, z1: oz + half };
    const worldCapRects = wl.capRects.map((r) => shiftRect(r, ox, oz));
    const worldShelfRects = wl.shelfOuterRects.map((r) => shiftRect(r, ox, oz));
    const worldWaterRects = wl.waterRects.map((r) => shiftRect(r, ox, oz));
    if (worldCapRects.length === 1) {
      pushRing(t, tileBounds, worldCapRects[0], oy, capDepth, 'cap');
      pushRing(t, worldShelfRects[0], worldWaterRects[0], oy + pond.shelfTop, pond.shelfThickness, 'shelf');
      const bed = worldCapRects[0];
      colliders.push({
        id: `${t.id}:bed`, kind: 'terrain', shape: 'box', yaw: 0,
        center: [(bed.x0 + bed.x1) / 2, oy + pond.bedTop - pond.bedThickness / 2, (bed.z0 + bed.z1) / 2],
        size: [bed.x1 - bed.x0, pond.bedThickness, bed.z1 - bed.z0],
      });
    } else {
      // Two-part basin + inlet neck (e.g. pond_inlet): union bounding cap + individual beds/shelves.
      const [basinCap, neckCap] = worldCapRects;
      const [basinShelf, neckShelf] = worldShelfRects;
      const [basinWater, neckWater] = worldWaterRects;
      // Outer cap bands outside the basin/neck union.
      const unionCap: Rect = {
        x0: Math.min(basinCap.x0, neckCap.x0), z0: Math.min(basinCap.z0, neckCap.z0),
        x1: Math.max(basinCap.x1, neckCap.x1), z1: Math.max(basinCap.z1, neckCap.z1),
      };
      pushRing(t, tileBounds, unionCap, oy, capDepth, 'cap');
      // Fill the two grass shoulders flanking the narrower inlet neck inside unionCap.
      if (wl.open.n || wl.open.s) {
        const nz0 = neckCap.z0, nz1 = neckCap.z1;
        if (neckCap.x0 > unionCap.x0 + 1e-4)
          colliders.push({ id: `${t.id}:cap:shoulder_w`, kind: 'terrain', shape: 'box', yaw: 0, center: [(unionCap.x0 + neckCap.x0) / 2, oy - capDepth / 2, (nz0 + nz1) / 2], size: [neckCap.x0 - unionCap.x0, capDepth, nz1 - nz0] });
        if (unionCap.x1 > neckCap.x1 + 1e-4)
          colliders.push({ id: `${t.id}:cap:shoulder_e`, kind: 'terrain', shape: 'box', yaw: 0, center: [(neckCap.x1 + unionCap.x1) / 2, oy - capDepth / 2, (nz0 + nz1) / 2], size: [unionCap.x1 - neckCap.x1, capDepth, nz1 - nz0] });
      } else {
        const nx0 = neckCap.x0, nx1 = neckCap.x1;
        if (neckCap.z0 > unionCap.z0 + 1e-4)
          colliders.push({ id: `${t.id}:cap:shoulder_n`, kind: 'terrain', shape: 'box', yaw: 0, center: [(nx0 + nx1) / 2, oy - capDepth / 2, (unionCap.z0 + neckCap.z0) / 2], size: [nx1 - nx0, capDepth, neckCap.z0 - unionCap.z0] });
        if (unionCap.z1 > neckCap.z1 + 1e-4)
          colliders.push({ id: `${t.id}:cap:shoulder_s`, kind: 'terrain', shape: 'box', yaw: 0, center: [(nx0 + nx1) / 2, oy - capDepth / 2, (neckCap.z1 + unionCap.z1) / 2], size: [nx1 - nx0, capDepth, unionCap.z1 - neckCap.z1] });
      }
      pushRing(t, basinShelf, basinWater, oy + pond.shelfTop, pond.shelfThickness, 'shelf:basin');
      pushRing(t, neckShelf, neckWater, oy + pond.shelfTop, pond.shelfThickness, 'shelf:neck');
      for (const [idx, bed] of worldCapRects.entries()) {
        colliders.push({
          id: `${t.id}:bed:${idx}`, kind: 'terrain', shape: 'box', yaw: 0,
          center: [(bed.x0 + bed.x1) / 2, oy + pond.bedTop - pond.bedThickness / 2, (bed.z0 + bed.z1) / 2],
          size: [bed.x1 - bed.x0, pond.bedThickness, bed.z1 - bed.z0],
        });
      }
    }
    // Waterline boundary walls (omitted on open edges where water flows to a neighbour, and split where bridges cross).
    if (!wade) {
      const y0 = oy + pond.shelfTop - BOUNDARY.drop;
      const y1 = oy + stepOver;
      if (worldWaterRects.length === 1) {
        const line = worldWaterRects[0];
        if (!wl.open.n) pushWaterWall(`${t.id}:wall:water:n`, 'z', line.z0, line.x0, line.x1, y0, y1);
        if (!wl.open.s) pushWaterWall(`${t.id}:wall:water:s`, 'z', line.z1, line.x0, line.x1, y0, y1);
        if (!wl.open.w) pushWaterWall(`${t.id}:wall:water:w`, 'x', line.x0, line.z0, line.z1, y0, y1);
        if (!wl.open.e) pushWaterWall(`${t.id}:wall:water:e`, 'x', line.x1, line.z0, line.z1, y0, y1);
      } else {
        const [bw, nw] = worldWaterRects;
        // Basin closed sides (minus the neck opening on the open side).
        const openCut = wl.open.n || wl.open.s ? [[nw.x0, nw.x1] as [number, number]] : [[nw.z0, nw.z1] as [number, number]];
        if (!wl.open.n) pushWaterWall(`${t.id}:wall:water:bn`, 'z', bw.z0, bw.x0, bw.x1, y0, y1);
        else subtractIntervals(bw.x0, bw.x1, openCut).forEach(([a, b], i) => pushWaterWall(`${t.id}:wall:water:bn${i}`, 'z', bw.z0, a, b, y0, y1));
        if (!wl.open.s) pushWaterWall(`${t.id}:wall:water:bs`, 'z', bw.z1, bw.x0, bw.x1, y0, y1);
        else subtractIntervals(bw.x0, bw.x1, openCut).forEach(([a, b], i) => pushWaterWall(`${t.id}:wall:water:bs${i}`, 'z', bw.z1, a, b, y0, y1));
        if (!wl.open.w) pushWaterWall(`${t.id}:wall:water:bw`, 'x', bw.x0, bw.z0, bw.z1, y0, y1);
        else subtractIntervals(bw.z0, bw.z1, openCut).forEach(([a, b], i) => pushWaterWall(`${t.id}:wall:water:bw${i}`, 'x', bw.x0, a, b, y0, y1));
        if (!wl.open.e) pushWaterWall(`${t.id}:wall:water:be`, 'x', bw.x1, bw.z0, bw.z1, y0, y1);
        else subtractIntervals(bw.z0, bw.z1, openCut).forEach(([a, b], i) => pushWaterWall(`${t.id}:wall:water:be${i}`, 'x', bw.x1, a, b, y0, y1));
        // Neck lateral walls (only the two sides perpendicular to the open direction).
        if (wl.open.n || wl.open.s) {
          pushWaterWall(`${t.id}:wall:water:nw`, 'x', nw.x0, nw.z0, nw.z1, y0, y1);
          pushWaterWall(`${t.id}:wall:water:ne`, 'x', nw.x1, nw.z0, nw.z1, y0, y1);
        } else {
          pushWaterWall(`${t.id}:wall:water:nn`, 'z', nw.z0, nw.x0, nw.x1, y0, y1);
          pushWaterWall(`${t.id}:wall:water:ns`, 'z', nw.z1, nw.x0, nw.x1, y0, y1);
        }
      }
    }
  }

  // ── objects: authored colliders; absent = the legacy footprint cylinder
  for (const s of slots) {
    const obj = content.objects.objects[s.fill.object];
    if (!obj) continue;
    const col = obj.collider;
    const id = `${s.tileId}.${s.slotId}`;
    const cos = Math.cos(s.yaw), sin = Math.sin(s.yaw);
    // pre-scale local → world, the same rotation computePois uses for anchors
    const place = (p: readonly [number, number, number]): [number, number, number] => {
      const x = p[0] * s.scale, z = p[2] * s.scale;
      return [s.pos[0] + x * cos + z * sin, s.pos[1] + p[1] * s.scale, s.pos[2] - x * sin + z * cos];
    };
    if (col?.shape === 'box') {
      colliders.push({
        id, kind: 'object', surface: obj.category, shape: 'box', yaw: s.yaw, center: place(col.offset),
        size: [col.size[0] * s.scale, col.size[1] * s.scale, col.size[2] * s.scale],
      });
    } else if (col?.shape === 'cylinder') {
      colliders.push({
        id, kind: 'object', surface: obj.category, shape: 'cylinder', yaw: s.yaw, center: place(col.offset),
        radius: col.radius * s.scale, height: col.height * s.scale,
      });
    } else if (!col && obj.footprint.blocks) {
      const h = obj.height * s.scale;
      colliders.push({
        id, kind: 'object', surface: obj.category, shape: 'cylinder', yaw: s.yaw,
        center: [s.pos[0], s.pos[1] + h / 2, s.pos[2]], radius: obj.footprint.radius * s.scale, height: h,
      });
    }
  }

  // ── boundary walls. The cell scan looks east/south only, so each unordered pair is visited once.
  //    One box per edge segment — no run merging, so segments can never swallow a gap or shrink.
  const pondRect = new Map<ResolvedTile, CellRect | null>();
  for (const t of tiles) pondRect.set(t, waterRect(t.cells));
  const inPond = (t: ResolvedTile, c: number, r: number) => {
    const wr = pondRect.get(t);
    return !!wr && c >= wr.c0 && c <= wr.c1 && r >= wr.r0 && r <= wr.r1;
  };
  const walkableAt = (t: ResolvedTile, c: number, r: number) => {
    const code = t.cells[r]?.[c];
    return code == null ? undefined : !!content.tiles.surfaces[code]?.walkable;
  };
  for (const t of tiles) {
    const [ox, oy, oz] = t.origin;
    for (let r = 0; r < tile.cellsPerSide; r++) {
      for (let c = 0; c < tile.cellsPerSide; c++) {
        const consider = (
          nt: ResolvedTile | undefined, nc: number, nr: number,
          axis: 'x' | 'z', at: number, lo: number, hi: number,
        ) => {
          if (!nt) return; // exterior edge: natural fall, never a wall
          const a = walkableAt(t, c, r);
          const b = walkableAt(nt, nc, nr);
          if (a === undefined || b === undefined) return;
          if (a !== b) {
            // water meets land. A pond tile's own waterline wall (or its wade policy) already covers
            // the water cells inside its rectangle; dry unwalkable land still walls generically.
            if ((a && inPond(nt, nc, nr)) || (!a && inPond(t, c, r))) return;
            const land = a ? oy : nt.origin[1];
            pushWall(`${t.id}:wall:${c},${r}:${axis}`, axis, at, lo, hi, land - BOUNDARY.drop, land + stepOver);
            return;
          }
          // both walkable: only an unclimbable cliff between two tiles walls (never the exterior);
          // its top is flush with the higher cap, so stepping onto it is the level jump itself
          if (Math.abs(nt.level - t.level) > tile.maxStepLevels)
            pushWall(`${t.id}:cliff:${c},${r}:${axis}`, axis, at, lo, hi, Math.min(oy, nt.origin[1]), Math.max(oy, nt.origin[1]));
        };
        // east neighbour: same tile, or column 0 of the tile to the east
        const eAt = ox - half + (c + 1) * cs;
        const eLo = oz - half + r * cs;
        consider(
          c + 1 < tile.cellsPerSide ? t : byCoord.get(tileKey(t.placement.x + 1, t.placement.z)),
          c + 1 < tile.cellsPerSide ? c + 1 : 0, r, 'x', eAt, eLo, eLo + cs,
        );
        // south neighbour: same tile, or row 0 of the tile to the south
        const sAt = oz - half + (r + 1) * cs;
        const sLo = ox - half + c * cs;
        consider(
          r + 1 < tile.cellsPerSide ? t : byCoord.get(tileKey(t.placement.x, t.placement.z + 1)),
          c, r + 1 < tile.cellsPerSide ? r + 1 : 0, 'z', sAt, sLo, sLo + cs,
        );
      }
    }
  }

  // ── ground query: O(1) by tile, walkable bridge decks first, then cell and pond/channel regions
  const phys = new Map<ResolvedTile, { water: Rect[]; bank: Rect[] } | null>();
  for (const t of tiles) {
    const wl = waterLayouts.get(t);
    phys.set(t, wl ? {
      water: wl.waterRects.map((r) => shiftRect(r, t.origin[0], t.origin[2])),
      bank: wl.capRects.map((r) => shiftRect(r, t.origin[0], t.origin[2])),
    } : null);
  }
  const waterId = content.tiles.surfaces.w?.id ?? 'water';
  const sample = (x: number, z: number): PhysicalSurface | undefined => {
    const t = byCoord.get(tileKey(Math.floor(x / tile.size + 0.5), Math.floor(z / tile.size + 0.5)));
    if (!t) return undefined;
    // Walkable bridge/ramp decks override the water or bank underneath with real dry elevated support.
    for (const d of decks) {
      const dx = x - d.cx, dz = z - d.cz;
      const lx = dx * d.cos - dz * d.sin;
      const lz = dx * d.sin + dz * d.cos;
      if (Math.abs(lx) <= d.halfLen && Math.abs(lz) <= d.halfWid) {
        return { id: d.surface, code: 'p', y: deckHeightAt(d, lx), walkable: true, water: false };
      }
    }
    const n = tile.cellsPerSide;
    const c = Math.min(Math.max(Math.floor((x - t.origin[0] + half) / cs), 0), n - 1);
    const r = Math.min(Math.max(Math.floor((z - t.origin[2] + half) / cs), 0), n - 1);
    const code = t.cells[r][c];
    const surf = content.tiles.surfaces[code];
    const p = phys.get(t);
    // water: the bank shelf's inner edge is the waterline (the water plane tucks under the shelf).
    // The ground under water is the pond bed, and the sample is the water surface whatever the
    // parent cell is. Walkable only while the creature may wade.
    if (p && p.water.some((wr) => inRect(wr, x, z)))
      return { id: waterId, code: 'w', y: t.origin[1] + pond.bedTop, walkable: wade, water: true };
    // bank: inside the cap opening but dry land — the shelf, a lip below the cap top
    if (p && p.bank.some((br) => inRect(br, x, z)))
      return { id: surf?.id ?? code, code, y: t.origin[1] + pond.shelfTop, walkable: !!surf?.walkable, water: false };
    return { id: surf?.id ?? code, code, y: t.origin[1], walkable: !!surf?.walkable, water: false };
  };
  return { colliders, sample };
}
