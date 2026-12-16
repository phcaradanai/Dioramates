/**
 * Universal object placement and spatial validation (ADR 0044). Pure and deterministic: no three.js, no randomness,
 * no DOM. One resolved placement (ground anchor, groundY, yaw, scale, world bounds) is shared by the Studio, the
 * desktop game, the connected 36-tile world, physics and navigation.
 *
 * Frames: object-local metres BEFORE the object scale (collider, anchors, walkableDeck, placement.*) -> world metres
 * through `scale`, `yaw` (three.js: x' = x cos + z sin, z' = -x sin + z cos) and the slot position. The slot point is
 * where the GROUND ANCHOR stands (src/core/tiles.ts resolveSlots), so a model whose trunk is off its origin still
 * touches its tile.
 *
 * Every threshold lives in content/standards.json `spatial`; nothing here is tuned.
 */
import type { Content, ColliderDefT, ObjectDefT, SceneT, SlotFillT } from './schema.ts';
import { placementSurfaces, spatialCategoryOf, type PlacementDefT, type PlacementCategoryId, type SpatialStandardsT, type SurfaceKindId } from './spatialSchema.ts';
import { objectGroundAnchor, resolveSlots, resolveTiles, rotateLocal, type ResolvedSlot, type ResolvedTile } from './tiles.ts';
import { buildPhysicalLayout, pondProfile, type PhysicalLayout } from './physical.ts';
import { NavGrid, computePois, type Poi } from './nav.ts';
import { measuredDesignHeight, scaleCategory } from './scale.ts';

// ───────────────────────────────────────────────────────────── contract

export type Vec3 = [number, number, number];
export interface Aabb { min: Vec3; max: Vec3 }
export interface SlotRef { tileId: string; slot: string; object: string }

export interface FootprintLocal {
  shape: 'circle' | 'obb';
  /** Circle radius; for an obb the circumscribed radius (broad phase) */
  radius: number;
  /** Oriented box [width x, depth z] (obb) */
  size: [number, number];
  /** Footprint centre from the object origin [x, z] */
  offset: [number, number];
}

export interface SpatialProfile {
  objectId: string;
  category: PlacementCategoryId;
  /** Local ground anchor [x, y, z] (design units, before the object scale) */
  anchor: Vec3;
  anchorSource: 'authored' | 'bounds' | 'origin';
  footprint: FootprintLocal;
  /** The footprint blocks other solids (a trunk, a building plan, a rock) */
  solid: boolean;
  /** The footprint is a trunk: penetration reports TRUNK_PENETRATION */
  trunk: boolean;
  collider: ColliderDefT | null;
  /** Rigid (non-animated) local bounds, foliage excluded */
  bounds: Aabb;
  boundsSource: 'authored' | 'derived';
  /** Design height (measured geometry height, before the object scale): the full height including foliage */
  height: number;
  canopy: { radius: number; yMin: number; yMax: number; offset: [number, number] } | null;
  clearance: number;
  navClearance: number;
  surfaces: SurfaceKindId[];
  scaleRange: [number, number];
  floating: { intentional: boolean; height?: number };
  attached: boolean;
  policy: { trunk: 'reject'; canopy: 'warn' | 'reject' | 'allow'; canopyMaxShare: number; soft: boolean; stack: 'none' | 'onSupport' };
  /** Local support points; empty = the footprint ring */
  support: Vec3[];
  priority: number;
  entrance: { offset: [number, number]; width: number } | null;
  interior: [number, number, number] | null;
  /** walkableDeck oriented box (local) for bridges */
  deck: { offset: Vec3; size: Vec3 } | null;
}

export interface WorldFootprint {
  shape: 'circle' | 'obb';
  cx: number;
  cz: number;
  /** Circle radius or the obb circumscribed radius */
  radius: number;
  /** Obb half extents (world metres) along the local x and z axes */
  hw: number;
  hd: number;
  yaw: number;
}

export interface PlacedInstance {
  ref: SlotRef;
  key: string;
  tileX: number;
  tileZ: number;
  level: number;
  slot: string;
  /** World position of the model origin (after the ground-anchor compensation) */
  worldX: number;
  worldY: number;
  worldZ: number;
  /** Ground height at the anchor (cap top, bank shelf, pond bed or deck) */
  groundY: number;
  /** Surface classification at the anchor; null = off the diorama */
  surface: { id: string; water: boolean; walkable: boolean } | null;
  yaw: number;
  /** Full world scale (fill.scale x object.scale): the renderer's ResolvedSlot.scale */
  scale: number;
  /** Placement multiplier only (fill.scale) */
  multiplier: number;
  profile: SpatialProfile;
  anchorWorld: Vec3;
  /** World AABB of the rigid bounds */
  bounds: Aabb;
  footprint: WorldFootprint;
  solid: boolean;
  canopyWorld: { cx: number; cz: number; radius: number; yMin: number; yMax: number } | null;
  onWater: boolean;
  /** Owner-approved layout: never auto-written */
  fixed: boolean;
}

export type SpatialCode =
  | 'GROUND_FLOATING' | 'GROUND_SINKING' | 'UNSUPPORTED' | 'TILE_EDGE_UNSUPPORTED' | 'TRUNK_PENETRATION' | 'SOLID_INTERSECTION'
  | 'CANOPY_OVERLAP' | 'STRUCTURE_CLEARANCE' | 'NAV_BLOCKED' | 'NAV_DISCONNECTED' | 'DENSITY' | 'SCALE_DOMINANCE' | 'SCALE_MISMATCH'
  | 'ENTRANCE_CLEARANCE' | 'BRIDGE_WIDTH' | 'SHELTER_INTERIOR' | 'OPEN_SPACE';

export interface FixState { offset?: [number, number] | null; rot?: number | null; scale?: number | null; level?: number }
export interface SlotPatch { tileId: string; slot: string; before: FixState; after: FixState }
export interface SpatialFix { kind: 'move' | 'scale' | 'rotate' | 'level' | 'remove' | 'none'; hint: string }

export interface SpatialIssue {
  severity: 'error' | 'warning' | 'info';
  code: SpatialCode;
  ref: SlotRef;
  other?: SlotRef;
  message: string;
  fix?: SpatialFix;
}

export interface SpatialReport {
  issues: SpatialIssue[];
  counts: { error: number; warning: number; info: number };
  byCode: Partial<Record<SpatialCode, number>>;
  stats: {
    instances: number;
    tiles: number;
    pairsTested: number;
    ms: { total: number; resolve: number; ground: number; pairs: number; nav: number; scale: number };
  };
}

export interface FixPlan {
  patches: SlotPatch[];
  resolved: SpatialIssue[];
  unresolved: { issue: SpatialIssue; reason: string }[];
}

export interface ValidateOptions {
  /** Only report issues of these tiles (instances of other tiles still count as neighbours) */
  tiles?: readonly string[];
  /** Keep info-severity findings (default false) */
  includeInfo?: boolean;
  /** Run the navigation checks (default true) */
  nav?: boolean;
}

export interface PlacementCandidate {
  tileId: string;
  slot: string;
  object: string;
  /** Tile-local offset from the slot anchor (m) */
  offset?: [number, number];
  /** Yaw degrees (fill.rot) */
  rot?: number;
  /** Placement multiplier (fill.scale) */
  scale?: number;
  /** Tile level override */
  level?: number;
  variant?: string;
  submerged?: boolean;
}

// ───────────────────────────────────────────────────────────── small helpers

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
export const refKey = (r: { tileId: string; slot: string }) => `${r.tileId}/${r.slot}`;
const round3 = (v: number) => Math.round(v * 1000) / 1000;
const cm = (m: number) => `${Math.round(m * 100)} cm`;

function toWorld(px: number, pz: number, yaw: number, scale: number, lx: number, lz: number): [number, number] {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [px + scale * (lx * c + lz * s), pz + scale * (-lx * s + lz * c)];
}

type ObjectsMap = Content['objects']['objects'];

/** The ObjectDef fields that decide a spatial profile: the cache key of deriveSpatialProfile. */
function profileKey(o: ObjectDefT): string {
  return JSON.stringify([o.category, o.footprint, o.collider, o.height, o.scale, o.placement, o.walkableDeck, o.onWater, o.submerged, o.anchors]);
}

// ───────────────────────────────────────────────────────────── profile

const profileCache = new WeakMap<object, Map<string, SpatialProfile>>();

/**
 * Everything the validator needs to know about an object, derived from its ObjectDef with every field of
 * `placement` overriding the derived default. Object-local metres before the object scale. Cached per
 * (standards, object definition); `overrides` bypass the cache.
 */
export function deriveSpatialProfile(content: Pick<Content, 'standards' | 'objects'>, objectId: string, overrides?: Partial<PlacementDefT>): SpatialProfile {
  const o = content.objects.objects[objectId];
  if (!o) throw new Error(`deriveSpatialProfile: unknown object "${objectId}"`);
  let cache = profileCache.get(content.standards);
  if (!cache) profileCache.set(content.standards, (cache = new Map()));
  const key = overrides ? '' : `${objectId}|${profileKey(o)}`;
  if (!overrides) {
    const hit = cache.get(key);
    if (hit) return hit;
  }
  const profile = buildProfile(content, objectId, o, overrides);
  if (!overrides) cache.set(key, profile);
  return profile;
}

function buildProfile(content: Pick<Content, 'standards' | 'objects'>, objectId: string, o: ObjectDefT, overrides?: Partial<PlacementDefT>): SpatialProfile {
  const sp = content.standards.spatial;
  const mpu = content.standards.scale.metersPerUnit;
  const p: PlacementDefT = { ...o.placement, ...overrides };
  const category = p.category ?? spatialCategoryOf(o, sp, mpu);
  const cp = sp.categories[category] ?? sp.categories.prop;
  const withP = { ...o, placement: p };
  const ga = objectGroundAnchor(withP);
  const anchor: Vec3 = ga ?? [0, 0, 0];

  // footprint: authored 2D footprint, else the collider, else the legacy footprint cylinder
  let fp: FootprintLocal;
  let solid: boolean;
  const col = o.collider && o.collider.shape !== 'none' ? o.collider : null;
  if (p.footprint2d) {
    const f = p.footprint2d;
    const offset = f.offset ?? [0, 0];
    if (f.shape === 'obb') {
      const size = f.size ?? [2 * (f.radius ?? 0.01), 2 * (f.radius ?? 0.01)];
      fp = { shape: 'obb', size, offset, radius: Math.hypot(size[0], size[1]) / 2 };
    } else {
      const r = f.radius ?? 0.01;
      fp = { shape: 'circle', radius: r, size: [2 * r, 2 * r], offset };
    }
    solid = cp.solid;
  } else if (col?.shape === 'box') {
    const size: [number, number] = [col.size[0], col.size[2]];
    fp = { shape: 'obb', size, offset: [col.offset[0], col.offset[2]], radius: Math.hypot(size[0], size[1]) / 2 };
    solid = cp.solid;
  } else if (col?.shape === 'cylinder') {
    fp = { shape: 'circle', radius: col.radius, size: [2 * col.radius, 2 * col.radius], offset: [col.offset[0], col.offset[2]] };
    solid = cp.solid;
  } else {
    const r = Math.max(o.footprint.radius, 0.01);
    fp = { shape: 'circle', radius: r, size: [2 * r, 2 * r], offset: [0, 0] };
    solid = cp.solid && o.footprint.blocks && o.collider?.shape !== 'none';
  }

  // rigid bounds: measured, else the footprint extents up to the object height
  let bounds: Aabb;
  const boundsSource: 'authored' | 'derived' = p.bounds ? 'authored' : 'derived';
  if (p.bounds) {
    bounds = { min: [...p.bounds.min], max: [...p.bounds.max] };
  } else {
    const hx = fp.shape === 'obb' ? fp.size[0] / 2 : fp.radius, hz = fp.shape === 'obb' ? fp.size[1] / 2 : fp.radius;
    bounds = { min: [fp.offset[0] - hx, 0, fp.offset[1] - hz], max: [fp.offset[0] + hx, o.height, fp.offset[1] + hz] };
  }

  let deck: SpatialProfile['deck'] = null;
  if (o.walkableDeck) {
    const d = o.walkableDeck;
    deck = { offset: d.offset, size: d.size };
    fp = { shape: 'obb', size: [d.size[0], d.size[2]], offset: [d.offset[0], d.offset[2]], radius: Math.hypot(d.size[0], d.size[2]) / 2 };
    solid = false;
    bounds = {
      min: [d.offset[0] - d.size[0] / 2, d.offset[1] - d.size[1] / 2, d.offset[2] - d.size[2] / 2],
      max: [d.offset[0] + d.size[0] / 2, d.offset[1] + d.size[1] / 2 + d.railHeight, d.offset[2] + d.size[2] / 2],
    };
  }

  const canopy = p.canopy ? { radius: p.canopy.radius, yMin: p.canopy.yMin, yMax: p.canopy.yMax, offset: (p.canopy.offset ?? [0, 0]) as [number, number] } : null;
  const surfaces = placementSurfaces({ ...o, placement: p }, sp, mpu) as SurfaceKindId[];
  const onWater = !!o.onWater;
  const supportRing: Vec3[] = (p.support ?? []).map((v) => [v[0], v[1], v[2]] as Vec3);

  return {
    objectId,
    category,
    anchor,
    anchorSource: p.groundAnchor ? 'authored' : p.bounds ? 'bounds' : 'origin',
    footprint: fp,
    solid,
    trunk: cp.trunk && solid,
    collider: col,
    bounds,
    boundsSource,
    height: measuredDesignHeight(o),
    canopy,
    clearance: p.clearance ?? (category === 'building' || category === 'shelter' || category === 'landmark' ? sp.clearance.structure : 0),
    navClearance: p.navClearance ?? (solid && !deck && !p.attached ? sp.nav.clearance : 0),
    surfaces,
    scaleRange: (p.scaleRange ?? sp.fix.scaleRange) as [number, number],
    floating: { intentional: p.floating?.intentional ?? onWater, ...(p.floating?.height !== undefined ? { height: p.floating.height } : {}) },
    attached: p.attached ?? false,
    policy: {
      trunk: 'reject',
      canopy: p.overlap?.canopy ?? cp.canopy,
      canopyMaxShare: p.overlap?.canopyMaxShare ?? sp.overlap.canopyWarnShare,
      soft: p.overlap?.soft ?? cp.soft,
      stack: p.overlap?.stack ?? cp.stack,
    },
    support: supportRing,
    priority: cp.priority,
    entrance: p.entrance ? { offset: p.entrance.offset as [number, number], width: p.entrance.width } : null,
    interior: p.interior ? ([...p.interior.size] as [number, number, number]) : null,
    deck,
  };
}

// ───────────────────────────────────────────────────────────── instances

interface Bundle {
  tiles: ResolvedTile[];
  tileById: Map<string, ResolvedTile>;
  slots: ResolvedSlot[];
  instances: PlacedInstance[];
  byKey: Map<string, PlacedInstance>;
  layout: PhysicalLayout;
  navCache?: { nav: NavGrid; pois: Poi[] };
}

function sceneFingerprint(content: Content): string {
  const parts: string[] = [content.scene.meta.status];
  const used = new Set<string>();
  for (const t of content.scene.tiles) {
    parts.push(`${t.id}|${t.type}|${t.x}|${t.z}|${t.rot}|${t.level}|${content.tiles.types[t.type]?.cells.join('')}`);
    for (const k in t.slots) {
      const f = t.slots[k];
      used.add(f.object);
      parts.push(`${k}:${f.object}|${f.variant ?? ''}|${f.rot ?? ''}|${f.scale ?? ''}|${f.offset ? f.offset.join(',') : ''}|${f.submerged ?? ''}`);
    }
  }
  for (const id of used) {
    const o = content.objects.objects[id];
    if (o) parts.push(`${id}=${profileKey(o)}`);
  }
  const s = content.standards;
  parts.push(JSON.stringify([s.tile, s.spatial, s.scale.metersPerUnit]));
  return parts.join('\n');
}

const bundleCache = new WeakMap<object, { fp: string; bundle: Bundle }>();

const FOOTPRINT_EPS = 1e-6;

function makeInstance(content: Content, tile: ResolvedTile, slot: ResolvedSlot, layout: PhysicalLayout, fixed: boolean): PlacedInstance {
  const profile = deriveSpatialProfile(content, slot.fill.object);
  const o = content.objects.objects[slot.fill.object];
  const s = slot.scale;
  const yaw = slot.yaw;
  const [px, py, pz] = slot.pos;
  const [ax, az] = toWorld(px, pz, yaw, s, profile.anchor[0], profile.anchor[2]);
  const anchorWorld: Vec3 = [ax, py + profile.anchor[1] * s, az];
  const surf = layout.sample(ax, az);
  // A frozen-lake pond cell is a solid ice sheet for placement at the waterline resolveSlots used; the physical
  // sampler keeps reporting the pond bed/water state for gameplay.
  const frozenIce = !!tile.frozenLake && !!surf?.water;
  // Water-resting props (surface allowed on water) sit on the water surface, not the pond bed, matching resolveSlots.
  const waterRest = !!surf?.water && !frozenIce && !profile.deck && !profile.floating.intentional && !(o?.onWater || slot.fill.submerged || o?.submerged) && profile.surfaces.includes('water');
  const groundY = frozenIce
    ? tile.origin[1] - content.standards.tile.waterDepth
    : waterRest ? tile.origin[1] - content.standards.tile.waterDepth : surf ? surf.y : tile.origin[1];
  const surfaceView = frozenIce
    ? { id: 'ice', water: false, walkable: false }
    : surf ? { id: surf.id, water: surf.water, walkable: surf.walkable } : null;
  // world AABB of the rigid bounds
  const b = profile.bounds;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const lx of [b.min[0], b.max[0]]) {
    for (const lz of [b.min[2], b.max[2]]) {
      const [wx, wz] = toWorld(px, pz, yaw, s, lx, lz);
      if (wx < minX) minX = wx;
      if (wx > maxX) maxX = wx;
      if (wz < minZ) minZ = wz;
      if (wz > maxZ) maxZ = wz;
    }
  }
  const f = profile.footprint;
  const [fcx, fcz] = toWorld(px, pz, yaw, s, f.offset[0], f.offset[1]);
  const footprint: WorldFootprint = {
    shape: f.shape, cx: fcx, cz: fcz, radius: f.radius * s,
    hw: f.shape === 'obb' ? (f.size[0] * s) / 2 : f.radius * s, hd: f.shape === 'obb' ? (f.size[1] * s) / 2 : f.radius * s, yaw,
  };
  let canopyWorld: PlacedInstance['canopyWorld'] = null;
  if (profile.canopy) {
    const [ccx, ccz] = toWorld(px, pz, yaw, s, profile.canopy.offset[0], profile.canopy.offset[1]);
    canopyWorld = { cx: ccx, cz: ccz, radius: profile.canopy.radius * s, yMin: py + profile.canopy.yMin * s, yMax: py + profile.canopy.yMax * s };
  }
  return {
    ref: { tileId: tile.id, slot: slot.slotId, object: slot.fill.object },
    key: `${tile.id}/${slot.slotId}`,
    tileX: tile.placement.x, tileZ: tile.placement.z, level: tile.level, slot: slot.slotId,
    worldX: px, worldY: py, worldZ: pz,
    groundY,
    surface: surfaceView,
    yaw, scale: s, multiplier: slot.fill.scale ?? 1,
    profile, anchorWorld,
    bounds: { min: [minX, py + b.min[1] * s, minZ], max: [maxX, py + b.max[1] * s, maxZ] },
    footprint,
    solid: profile.solid,
    canopyWorld,
    onWater: !!(o?.onWater || slot.fill.submerged || o?.submerged),
    fixed,
  };
}

function buildBundle(content: Content): Bundle {
  const { tiles } = resolveTiles(content);
  const { slots } = resolveSlots(content, tiles);
  const layout = buildPhysicalLayout(content, tiles, slots);
  const tileById = new Map(tiles.map((t) => [t.id, t]));
  const fixed = content.scene.meta.status === 'approved';
  const instances: PlacedInstance[] = [];
  const byKey = new Map<string, PlacedInstance>();
  for (const sl of slots) {
    const tile = tileById.get(sl.tileId)!;
    const inst = makeInstance(content, tile, sl, layout, fixed);
    instances.push(inst);
    byKey.set(inst.key, inst);
  }
  return { tiles, tileById, slots, instances, byKey, layout };
}

function getBundle(content: Content): Bundle {
  const fp = sceneFingerprint(content);
  const hit = bundleCache.get(content.scene);
  if (hit && hit.fp === fp) return hit.bundle;
  const bundle = buildBundle(content);
  bundleCache.set(content.scene, { fp, bundle });
  return bundle;
}

/**
 * Every filled tile slot of `content.scene` as a world-space placed instance (the single resolved placement the
 * renderer, physics, navigation and the validator share). Pass the composed world content for the 36-tile world.
 * Cached per scene; the cache is keyed by a fingerprint of the tiles, slots and the objects they use.
 */
export function resolvePlacementInstances(content: Content): PlacedInstance[] {
  return getBundle(content).instances;
}

// ───────────────────────────────────────────────────────────── 2D geometry

/** Signed separation of two footprints: > 0 a gap, < 0 penetration depth. */
function separation(a: WorldFootprint, b: WorldFootprint): number {
  if (a.shape === 'circle' && b.shape === 'circle') return Math.hypot(a.cx - b.cx, a.cz - b.cz) - a.radius - b.radius;
  if (a.shape === 'circle') return circleObb(a, b);
  if (b.shape === 'circle') return circleObb(b, a);
  // obb - obb: separating axis theorem over both axis pairs (largest axis gap; negative = penetration)
  let best = -Infinity;
  const dx = b.cx - a.cx, dz = b.cz - a.cz;
  for (const f of [a, b]) {
    const c = Math.cos(f.yaw), s = Math.sin(f.yaw);
    for (const [ux, uz] of [[c, -s], [s, c]] as const) {
      const ra = a.hw * Math.abs(ux * Math.cos(a.yaw) - uz * Math.sin(a.yaw)) + a.hd * Math.abs(ux * Math.sin(a.yaw) + uz * Math.cos(a.yaw));
      const rb = b.hw * Math.abs(ux * Math.cos(b.yaw) - uz * Math.sin(b.yaw)) + b.hd * Math.abs(ux * Math.sin(b.yaw) + uz * Math.cos(b.yaw));
      best = Math.max(best, Math.abs(dx * ux + dz * uz) - ra - rb);
    }
  }
  return best;
}

function circleObb(c: WorldFootprint, b: WorldFootprint): number {
  const dx = c.cx - b.cx, dz = c.cz - b.cz;
  const cos = Math.cos(b.yaw), sin = Math.sin(b.yaw);
  // into the box frame (local x axis = (cos, -sin), local z axis = (sin, cos))
  const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
  const ox = Math.abs(lx) - b.hw, oz = Math.abs(lz) - b.hd;
  if (ox > 0 || oz > 0) return Math.hypot(Math.max(ox, 0), Math.max(oz, 0)) - c.radius;
  return Math.max(ox, oz) - c.radius;
}

/** Overlap area of two circles. */
function lens(d: number, r1: number, r2: number): number {
  if (d >= r1 + r2) return 0;
  const small = Math.min(r1, r2), big = Math.max(r1, r2);
  if (d <= big - small) return Math.PI * small * small;
  const a1 = Math.acos((d * d + r1 * r1 - r2 * r2) / (2 * d * r1));
  const a2 = Math.acos((d * d + r2 * r2 - r1 * r1) / (2 * d * r2));
  return r1 * r1 * (a1 - Math.sin(2 * a1) / 2) + r2 * r2 * (a2 - Math.sin(2 * a2) / 2);
}

function footprintArea(f: WorldFootprint): number {
  return f.shape === 'circle' ? Math.PI * f.radius * f.radius : 4 * f.hw * f.hd;
}

/** Points on the world footprint (ring for a circle, corners and edge midpoints for a box). */
function ringPoints(f: WorldFootprint, n: number): [number, number][] {
  const out: [number, number][] = [];
  if (f.shape === 'circle') {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      out.push([f.cx + Math.cos(a) * f.radius, f.cz + Math.sin(a) * f.radius]);
    }
    return out;
  }
  const c = Math.cos(f.yaw), s = Math.sin(f.yaw);
  for (const [u, v] of [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]] as const) {
    const lx = u * f.hw, lz = v * f.hd;
    out.push([f.cx + lx * c + lz * s, f.cz - lx * s + lz * c]);
  }
  return out;
}

// ───────────────────────────────────────────────────────────── spatial index

interface Entry { inst: PlacedInstance; box: [number, number, number, number]; cells: string[] }

/** Horizontal reach of an instance: bounds, footprint plus clearance, crown. */
function reachBox(i: PlacedInstance, extra: number): [number, number, number, number] {
  const f = i.footprint;
  const pad = Math.max(i.profile.clearance, i.profile.navClearance) + extra;
  let x0 = Math.min(i.bounds.min[0], f.cx - f.radius - pad), x1 = Math.max(i.bounds.max[0], f.cx + f.radius + pad);
  let z0 = Math.min(i.bounds.min[2], f.cz - f.radius - pad), z1 = Math.max(i.bounds.max[2], f.cz + f.radius + pad);
  const c = i.canopyWorld;
  if (c) {
    x0 = Math.min(x0, c.cx - c.radius); x1 = Math.max(x1, c.cx + c.radius);
    z0 = Math.min(z0, c.cz - c.radius); z1 = Math.max(z1, c.cz + c.radius);
  }
  return [x0, z0, x1, z1];
}

/**
 * Uniform-grid spatial hash over placed instances (cell edge = standards.spatial.index.cell). Insert, update and
 * remove are O(cells touched); queries touch only the covered cells. `revalidate` re-checks only the neighbourhood of
 * the changed placements, so a drag never costs an all-pairs pass.
 */
export class SpatialIndex {
  readonly cell: number;
  private readonly grid = new Map<string, Set<string>>();
  private readonly entries = new Map<string, Entry>();
  /** Largest reach seen: queries by centre/radius widen by it so a big crown is found from far away */
  private pad = 0;

  constructor(cell = 1) {
    this.cell = cell;
  }

  get size(): number {
    return this.entries.size;
  }

  get(key: string): PlacedInstance | undefined {
    return this.entries.get(key)?.inst;
  }

  all(): PlacedInstance[] {
    return [...this.entries.values()].map((e) => e.inst);
  }

  private cellsOf(b: [number, number, number, number]): string[] {
    const out: string[] = [];
    const c = this.cell;
    for (let ix = Math.floor(b[0] / c); ix <= Math.floor(b[2] / c); ix++) for (let iz = Math.floor(b[1] / c); iz <= Math.floor(b[3] / c); iz++) out.push(`${ix},${iz}`);
    return out;
  }

  insert(inst: PlacedInstance): void {
    if (this.entries.has(inst.key)) this.remove(inst.key);
    const box = reachBox(inst, 0);
    const cells = this.cellsOf(box);
    for (const k of cells) {
      let s = this.grid.get(k);
      if (!s) this.grid.set(k, (s = new Set()));
      s.add(inst.key);
    }
    this.entries.set(inst.key, { inst, box, cells });
  }

  update(inst: PlacedInstance): void {
    this.insert(inst);
  }

  remove(key: string | { tileId: string; slot: string }): boolean {
    const k = typeof key === 'string' ? key : refKey(key);
    const e = this.entries.get(k);
    if (!e) return false;
    for (const c of e.cells) {
      const s = this.grid.get(c);
      s?.delete(k);
      if (s && !s.size) this.grid.delete(c);
    }
    this.entries.delete(k);
    return true;
  }

  /** Instances whose reach box meets an AABB, or the disc {x, z, radius}; sorted by key (deterministic). */
  query(q: Aabb | { x: number; z: number; radius: number }): PlacedInstance[] {
    const b: [number, number, number, number] = 'radius' in q ? [q.x - q.radius, q.z - q.radius, q.x + q.radius, q.z + q.radius] : [q.min[0], q.min[2], q.max[0], q.max[2]];
    const seen = new Set<string>();
    const out: PlacedInstance[] = [];
    for (const c of this.cellsOf(b)) {
      const s = this.grid.get(c);
      if (!s) continue;
      for (const k of s) {
        if (seen.has(k)) continue;
        seen.add(k);
        const e = this.entries.get(k)!;
        if (e.box[0] <= b[2] && e.box[2] >= b[0] && e.box[1] <= b[3] && e.box[3] >= b[1]) out.push(e.inst);
      }
    }
    return out.sort((x, y) => (x.key < y.key ? -1 : x.key > y.key ? 1 : 0));
  }

  /** Bring the index in line with a content's resolved instances. */
  sync(instances: readonly PlacedInstance[]): void {
    const keep = new Set<string>();
    for (const i of instances) {
      keep.add(i.key);
      if (this.entries.get(i.key)?.inst !== i) this.insert(i);
    }
    for (const k of [...this.entries.keys()]) if (!keep.has(k)) this.remove(k);
  }

  /**
   * Incremental revalidation after a scene change: refresh the index from the resolved scene, then check only the
   * placements named in `changed` (`${tileId}/${slot}` strings or SlotRefs) against their neighbourhood.
   * No prior insert is needed.
   */
  revalidate(content: Content, changed: readonly (string | { tileId: string; slot: string })[], opts: ValidateOptions = {}): SpatialReport {
    const ctx = makeCtx(content, this);
    const keys = new Set(changed.map((c) => (typeof c === 'string' ? c : refKey(c))));
    return runChecks(ctx, keys, { ...opts, nav: opts.nav ?? false });
  }
}

// ───────────────────────────────────────────────────────────── checks

interface Ctx {
  content: Content;
  sp: SpatialStandardsT;
  bundle: Bundle;
  index: SpatialIndex;
  creature: { h: number; w: number };
}

function makeCtx(content: Content, index?: SpatialIndex): Ctx {
  const sp = content.standards.spatial;
  const bundle = getBundle(content);
  const idx = index ?? new SpatialIndex(sp.index.cell);
  idx.sync(bundle.instances);
  const mpu = content.standards.scale.metersPerUnit;
  return { content, sp, bundle, index: idx, creature: { h: content.standards.scale.creature.maxHeight, w: content.standards.units.creatureBodyWidth * mpu } };
}

type Sev = SpatialIssue['severity'];
const mk = (code: SpatialCode, severity: Sev, inst: PlacedInstance, message: string, other?: PlacedInstance, fix?: SpatialFix): SpatialIssue => ({
  severity, code, ref: inst.ref, ...(other ? { other: other.ref } : {}), message, ...(fix ? { fix } : {}),
});

function surfaceKind(inst: PlacedInstance): SurfaceKindId {
  const s = inst.surface;
  if (!s) return 'any';
  if (s.water) return 'water';
  if (/ice/.test(s.id)) return 'ice';
  if (/sand/.test(s.id)) return 'sand';
  if (/snow/.test(s.id)) return 'snow';
  return inst.level > 0 ? 'raised' : 'ground';
}

/** Ground contact and support of one instance. */
function groundIssues(ctx: Ctx, inst: PlacedInstance, out: SpatialIssue[]): void {
  const g = ctx.sp.ground;
  const p = inst.profile;
  const where = `${inst.ref.tileId}.${inst.slot} ${inst.ref.object}`;
  if (p.attached) return;
  if (!inst.surface) {
    out.push(mk('TILE_EDGE_UNSUPPORTED', 'error', inst, `${where}: the ground anchor is off the diorama`, undefined, { kind: 'move', hint: 'move toward the tile centre' }));
    return;
  }
  const bridge = p.deck !== null;
  const waterRest = !inst.onWater && !p.floating.intentional && !bridge && !!inst.surface?.water && p.surfaces.includes('water');
  if (!p.floating.intentional && !bridge) {
    const lowest = inst.bounds.min[1];
    const rest = lowest - inst.groundY - (p.floating.height ?? 0);
    if (rest > g.floatTolerance) out.push(mk('GROUND_FLOATING', 'error', inst, `${where}: lowest point hovers ${cm(rest)} above the ground (tolerance ${cm(g.floatTolerance)})`, undefined, { kind: 'level', hint: 'lower the object to the ground anchor' }));
    else if (rest < -g.sinkTolerance) out.push(mk('GROUND_SINKING', 'error', inst, `${where}: lowest point is ${cm(-rest)} below the ground (tolerance ${cm(g.sinkTolerance)})`, undefined, { kind: 'level', hint: 'raise the object to the ground anchor' }));
  }
  // allowed surface
  let surfaceFlagged = false;
  if (!inst.onWater && !bridge && !p.floating.intentional && !p.surfaces.includes('any')) {
    const kind = surfaceKind(inst);
    if (kind !== 'any' && !p.surfaces.includes(kind) && !(kind === 'raised' && p.surfaces.includes('ground')) && !(kind === 'ground' && p.surfaces.includes('raised'))) {
      surfaceFlagged = true;
      out.push(mk('UNSUPPORTED', 'error', inst, `${where}: stands on ${kind} but a ${p.category} is allowed on ${p.surfaces.join('/')}`, undefined, { kind: 'move', hint: 'move to an allowed surface' }));
    }
  }
  if (inst.onWater && !bridge) return;
  // support: footprint ring (or the authored support points) must rest on ground at the anchor's height
  let pts: [number, number][];
  if (p.support.length) pts = p.support.map((v) => toWorld(inst.worldX, inst.worldZ, inst.yaw, inst.scale, v[0], v[2]));
  else pts = ringPoints(inst.footprint, g.ringPoints);
  if (bridge) {
    // a bridge needs land at one end at least: probe just beyond each deck end
    const d = p.deck!;
    const probe = (sign: number): boolean => {
      const [x, z] = toWorld(inst.worldX, inst.worldZ, inst.yaw, inst.scale, d.offset[0] + sign * (d.size[0] / 2 + ctx.content.standards.tile.size / 8), d.offset[2]);
      const s = ctx.bundle.layout.sample(x, z);
      return !!s && s.walkable && !s.water;
    };
    if (!probe(1) && !probe(-1)) out.push(mk('UNSUPPORTED', 'error', inst, `${where}: neither end of the bridge reaches walkable ground`, undefined, { kind: 'move', hint: 'move so one end reaches the bank' }));
    return;
  }
  const waterTopOffset = -(pondProfile(ctx.content.standards.tile).bedTop + ctx.content.standards.tile.waterDepth);
  let off = 0, bad = 0;
  for (const [x, z] of pts) {
    const s = ctx.bundle.layout.sample(x, z);
    if (!s) off++;
    else if (s.water) {
      if (inst.surface?.id === 'ice') {
        // Frozen lake: the physical sampler reports the pond bed; the support is the ice top at the waterline.
        if (Math.abs(s.y + waterTopOffset - inst.groundY) > g.supportStep) bad++;
      } else if (waterRest) {
        if (Math.abs(s.y + waterTopOffset - inst.groundY) > g.supportStep) bad++;
      } else if (!inst.onWater && !p.floating.intentional) bad++;
    } else if (Math.abs(s.y - inst.groundY) > g.supportStep) bad++;
  }
  const n = pts.length;
  if (off / n > 1 - g.supportMinShare) out.push(mk('TILE_EDGE_UNSUPPORTED', 'error', inst, `${where}: ${off} of ${n} support points overhang the edge of the diorama`, undefined, { kind: 'move', hint: 'move toward the tile centre' }));
  else if (!surfaceFlagged && !p.policy.soft && bad / n > 1 - g.levelMinShare) out.push(mk('UNSUPPORTED', 'error', inst, `${where}: only ${n - off - bad} of ${n} support points rest on level ground (step > ${cm(g.supportStep)}, water or an edge)`, undefined, { kind: 'move', hint: 'move onto level ground' }));
}

/** Vertical overlap of two instances' rigid extents (m); negative = a gap. */
function verticalOverlap(a: PlacedInstance, b: PlacedInstance): number {
  return Math.min(a.bounds.max[1], b.bounds.max[1]) - Math.max(a.bounds.min[1], b.bounds.min[1]);
}

const STRUCTURE = new Set<PlacementCategoryId>(['building', 'shelter', 'landmark']);

/** Both orders carry the same finding: the lower-priority placement is `ref` (the one the fixer moves). */
function order(a: PlacedInstance, b: PlacedInstance): [PlacedInstance, PlacedInstance] {
  if (a.profile.priority !== b.profile.priority) return a.profile.priority < b.profile.priority ? [a, b] : [b, a];
  return a.key > b.key ? [a, b] : [b, a];
}

function pairIssues(ctx: Ctx, a: PlacedInstance, b: PlacedInstance, out: SpatialIssue[]): void {
  const sp = ctx.sp;
  if (a.profile.attached || b.profile.attached) return;
  const [lo, hi] = order(a, b);
  const label = (i: PlacedInstance) => `${i.ref.tileId}.${i.slot} ${i.ref.object}`;
  const deckVsSolid = (a.profile.deck && b.solid && b.profile.policy.stack !== 'onSupport') || (b.profile.deck && a.solid && a.profile.policy.stack !== 'onSupport');
  const solids = a.solid && b.solid;
  if ((solids || deckVsSolid) && a.profile.policy.stack !== 'onSupport' && b.profile.policy.stack !== 'onSupport') {
    const sep = separation(a.footprint, b.footprint);
    const pen = -sep + sp.overlap.trunkMargin;
    if (pen > 0 && verticalOverlap(a, b) > sp.overlap.verticalMargin) {
      const soft = a.profile.policy.soft && b.profile.policy.soft;
      const share = pen / (2 * Math.min(a.footprint.radius, b.footprint.radius));
      if (!(soft && share <= sp.overlap.softMaxShare)) {
        const trunk = a.profile.trunk || b.profile.trunk;
        const code: SpatialCode = trunk ? 'TRUNK_PENETRATION' : 'SOLID_INTERSECTION';
        out.push(mk(code, 'error', lo, `${label(lo)} penetrates ${label(hi)} by ${cm(Math.max(0, -sep))}`, hi, { kind: 'move', hint: 'move the lower-priority object away' }));
        return;
      }
    }
    // free ring around a structure
    for (const [s, o] of [[a, b], [b, a]] as const) {
      if (!STRUCTURE.has(s.profile.category) || !o.solid || STRUCTURE.has(o.profile.category)) continue;
      const clr = s.profile.clearance;
      if (clr > 0 && sep < clr && sep + sp.overlap.trunkMargin > 0 && verticalOverlap(a, b) > sp.overlap.verticalMargin) {
        out.push(mk('STRUCTURE_CLEARANCE', 'warning', o, `${label(o)} stands ${cm(Math.max(0, sep))} from ${label(s)}; a ${s.profile.category} keeps ${cm(clr)} free`, s, { kind: 'move', hint: 'move away from the structure' }));
        return;
      }
    }
  }
  // crowns
  const ca = a.canopyWorld, cb = b.canopyWorld;
  if (ca && cb && Math.min(ca.yMax, cb.yMax) - Math.max(ca.yMin, cb.yMin) > sp.overlap.verticalMargin) {
    const d = Math.hypot(ca.cx - cb.cx, ca.cz - cb.cz);
    const small = Math.min(ca.radius, cb.radius);
    const share = lens(d, ca.radius, cb.radius) / (Math.PI * small * small);
    const soft = a.profile.policy.soft && b.profile.policy.soft;
    const policies = [a.profile.policy, b.profile.policy];
    if (!policies.some((p) => p.canopy === 'allow') || policies.every((p) => p.canopy !== 'allow')) {
      const limit = soft ? sp.overlap.softMaxShare : Math.min(...policies.map((p) => p.canopyMaxShare));
      if (share > limit) {
        const reject = policies.some((p) => p.canopy === 'reject') && share > sp.overlap.canopyRejectShare;
        out.push(mk('CANOPY_OVERLAP', reject ? 'error' : 'warning', lo, `${label(lo)} and ${label(hi)} crowns overlap ${Math.round(share * 100)} % of the smaller crown (limit ${Math.round(limit * 100)} %)`, hi, { kind: 'move', hint: 'move or shrink the lower-priority tree' }));
      }
    }
  }
  // a crown reaching down into a building body
  for (const [s, o] of [[a, b], [b, a]] as const) {
    const c = o.canopyWorld;
    if (!c || !STRUCTURE.has(s.profile.category)) continue;
    const sepC = separation({ shape: 'circle', cx: c.cx, cz: c.cz, radius: c.radius, hw: c.radius, hd: c.radius, yaw: 0 }, s.footprint);
    if (sepC < 0 && c.yMin < s.bounds.max[1] - sp.overlap.verticalMargin && c.yMax > s.bounds.min[1] + sp.overlap.verticalMargin) {
      out.push(mk('STRUCTURE_CLEARANCE', 'warning', o, `${label(o)} crown reaches down to ${cm(c.yMin - s.worldY)}, inside the body of ${label(s)} (${cm(s.bounds.max[1] - s.worldY)} tall)`, s, { kind: 'move', hint: 'move the tree away from the structure' }));
    }
  }
}

function scaleTargetFor(sp: SpatialStandardsT, p: SpatialProfile): { range: [number, number]; hard: boolean; keys: string[] } | null {
  const cp = sp.categories[p.category];
  if (!cp?.scaleTarget) return null;
  const keys = cp.scaleTarget.split(',');
  let lo = Infinity, hi = -Infinity, hard = false;
  for (const k of keys) {
    const t = sp.scaleTargets[k];
    if (!t?.adopted) continue;
    lo = Math.min(lo, t.adopted[0]);
    hi = Math.max(hi, t.adopted[1]);
    hard ||= t.hard;
  }
  return Number.isFinite(lo) ? { range: [lo, hi], hard, keys } : null;
}

/** The adopted target range of an object from its placement metadata (same source the validator uses). */
export function adoptedTargetRange(content: Content, objectId: string): { range: [number, number]; hard: boolean; keys: string[] } | null {
  return scaleTargetFor(content.standards.spatial, deriveSpatialProfile(content, objectId));
}

function scaleIssuesOf(ctx: Ctx, inst: PlacedInstance, out: SpatialIssue[]): void {
  const p = inst.profile;
  const sp = ctx.sp;
  const tile = ctx.content.standards.tile.size;
  const mpu = ctx.content.standards.scale.metersPerUnit;
  const where = `${inst.ref.tileId}.${inst.slot} ${inst.ref.object}`;
  const h = p.height * inst.scale * mpu;
  if (inst.canopyWorld && (2 * inst.canopyWorld.radius) / tile > sp.dominance.canopyToTileMax) {
    out.push(mk('SCALE_DOMINANCE', 'warning', inst, `${where}: crown is ${(((2 * inst.canopyWorld.radius) / tile)).toFixed(2)} tiles wide (limit ${sp.dominance.canopyToTileMax})`, undefined, { kind: 'scale', hint: 'shrink the placement scale' }));
  } else if (inst.solid && !p.trunk && (2 * Math.max(inst.footprint.hw, inst.footprint.hd)) / tile > sp.dominance.footprintToTileMax) {
    // An oriented box is measured by its half extents, not its circumscribed circle: an ordinary
    // 1.4 m building plan on a 2 m tile must not read as 1.4 tiles wide.
    const wide = 2 * Math.max(inst.footprint.hw, inst.footprint.hd);
    out.push(mk('SCALE_DOMINANCE', 'warning', inst, `${where}: footprint is ${(wide / tile).toFixed(2)} tiles wide (limit ${sp.dominance.footprintToTileMax})`, undefined, { kind: 'scale', hint: 'shrink the placement scale' }));
  }
  const t = scaleTargetFor(sp, p);
  if (t) {
    const lo = t.range[0] * (1 - sp.scale.tolerance), hi = t.range[1] * (1 + sp.scale.tolerance);
    if (h < lo || h > hi) {
      out.push(mk('SCALE_MISMATCH', t.hard ? 'warning' : 'info', inst, `${where}: ${p.category} is ${cm(h)} tall as placed; target ${cm(t.range[0])} to ${cm(t.range[1])} (${t.keys.join(', ')})`, undefined, { kind: 'scale', hint: 'bring the height into the target' }));
    }
  }
  if (p.category === 'tree') {
    const min = ctx.content.standards.scale.treeToCreatureMin * ctx.creature.h;
    if (h < min) out.push(mk('SCALE_MISMATCH', 'warning', inst, `${where}: tree is ${cm(h)} tall, below ${ctx.content.standards.scale.treeToCreatureMin} x the creature (${cm(min)})`, undefined, { kind: 'scale', hint: 'tree must tower over the creature' }));
  }
  if (inst.multiplier < p.scaleRange[0] - 1e-9 || inst.multiplier > p.scaleRange[1] + 1e-9) {
    out.push(mk('SCALE_MISMATCH', 'warning', inst, `${where}: placement scale ${inst.multiplier.toFixed(2)} is outside the allowed ${p.scaleRange[0]} to ${p.scaleRange[1]}`, undefined, { kind: 'scale', hint: 'bring the scale into range' }));
  }
  if (p.deck) {
    const width = p.deck.size[2] * inst.scale * mpu;
    const need = ctx.creature.w * (1 + sp.clearance.bridgeWidthMargin);
    if (width < need) out.push(mk('BRIDGE_WIDTH', 'error', inst, `${where}: deck is ${cm(width)} wide, a creature (${cm(ctx.creature.w)}) needs ${cm(need)}`));
  }
  if (p.category === 'shelter') {
    const w = p.interior ? Math.min(p.interior[0], p.interior[2]) * inst.scale : Math.min(p.footprint.size[0], p.footprint.size[1]) * inst.scale;
    const ih = (p.interior ? p.interior[1] : p.height) * inst.scale * mpu;
    const needH = ctx.creature.h * (1 + sp.clearance.interiorMargin), needW = ctx.creature.w * (1 + sp.clearance.interiorMargin);
    if (ih < needH || w < needW) {
      out.push(mk('SHELTER_INTERIOR', 'warning', inst, `${where}: interior ${cm(w)} wide x ${cm(ih)} tall; a creature (${cm(ctx.creature.w)} x ${cm(ctx.creature.h)}) needs ${cm(needW)} x ${cm(needH)}`));
    }
  }
  if (p.entrance) {
    const need = ctx.creature.w * (1 + sp.clearance.entranceWidthMargin);
    if (p.entrance.width * inst.scale < need) out.push(mk('ENTRANCE_CLEARANCE', 'warning', inst, `${where}: entrance is ${cm(p.entrance.width * inst.scale)} wide, a creature needs ${cm(need)}`));
  }
}

/** Per-instance checks against the current index: ground, neighbours, scale. `skip` ignores one placement (the original of a candidate). */
function instanceIssues(ctx: Ctx, inst: PlacedInstance, skip?: string, withScale = true): { issues: SpatialIssue[]; pairs: number } {
  const out: SpatialIssue[] = [];
  groundIssues(ctx, inst, out);
  const near = ctx.index.query({ x: inst.footprint.cx, z: inst.footprint.cz, radius: inst.footprint.radius + Math.max(inst.profile.clearance, inst.profile.navClearance) });
  const wide = inst.canopyWorld ? ctx.index.query({ x: inst.canopyWorld.cx, z: inst.canopyWorld.cz, radius: inst.canopyWorld.radius }) : [];
  const seen = new Set<string>();
  let pairs = 0;
  for (const n of [...near, ...wide]) {
    if (n.key === inst.key || n.key === skip || seen.has(n.key)) continue;
    seen.add(n.key);
    pairs++;
    pairIssues(ctx, inst, n, out);
  }
  if (withScale) scaleIssuesOf(ctx, inst, out);
  return { issues: out, pairs };
}

function getNav(ctx: Ctx): { nav: NavGrid; pois: Poi[] } {
  const b = ctx.bundle;
  if (!b.navCache) {
    const nav = new NavGrid(ctx.content, b.tiles, b.slots, b.layout);
    b.navCache = { nav, pois: computePois(ctx.content, b.tiles, b.slots, nav).pois };
  }
  return b.navCache;
}

function tileIssues(ctx: Ctx, tileId: string, out: SpatialIssue[]): void {
  const d = ctx.sp.density;
  const tile = ctx.content.standards.tile.size;
  const inst = ctx.bundle.instances.filter((i) => i.ref.tileId === tileId);
  if (!inst.length) return;
  const ref = (i: PlacedInstance): PlacedInstance => i;
  let solid = 0, crown = 0, n = 0;
  for (const i of inst) {
    n++;
    if (i.solid) solid += footprintArea(i.footprint);
    if (i.canopyWorld) crown += Math.PI * i.canopyWorld.radius ** 2;
  }
  const area = tile * tile;
  const head = (): PlacedInstance => ref(inst[0]);
  const at = (msg: string, code: SpatialCode = 'DENSITY') => out.push({ severity: 'warning', code, ref: { tileId, slot: '', object: '' }, message: `${tileId}: ${msg}` });
  void head;
  if (solid / area > d.maxSolidShare) at(`solid footprints cover ${Math.round((solid / area) * 100)} % of the tile (limit ${Math.round(d.maxSolidShare * 100)} %)`);
  if (n > d.maxInstancesPerTile) at(`${n} objects on one tile (limit ${d.maxInstancesPerTile})`);
  if (crown / area > d.maxCanopyShare) at(`crowns cover ${(crown / area).toFixed(2)} x the tile (limit ${d.maxCanopyShare})`);
}

function runChecks(ctx: Ctx, focus: Set<string> | null, opts: ValidateOptions): SpatialReport {
  const t0 = now();
  const issues: SpatialIssue[] = [];
  const ms = { total: 0, resolve: 0, ground: 0, pairs: 0, nav: 0, scale: 0 };
  const insts = ctx.bundle.instances;
  const tileFilter = opts.tiles ? new Set(opts.tiles) : null;
  const picked = insts.filter((i) => (focus ? focus.has(i.key) : true) && (!tileFilter || tileFilter.has(i.ref.tileId)));
  let pairsTested = 0;
  const seenPair = new Set<string>();
  const t1 = now();
  for (const inst of picked) {
    const g0 = now();
    groundIssues(ctx, inst, issues);
    ms.ground += now() - g0;
    const p0 = now();
    const near = ctx.index.query({ x: inst.footprint.cx, z: inst.footprint.cz, radius: inst.footprint.radius + Math.max(inst.profile.clearance, inst.profile.navClearance) });
    const wide = inst.canopyWorld ? ctx.index.query({ x: inst.canopyWorld.cx, z: inst.canopyWorld.cz, radius: inst.canopyWorld.radius }) : [];
    const seen = new Set<string>();
    for (const n of [...near, ...wide]) {
      if (n.key === inst.key || seen.has(n.key)) continue;
      seen.add(n.key);
      const pk = inst.key < n.key ? `${inst.key}|${n.key}` : `${n.key}|${inst.key}`;
      if (seenPair.has(pk)) continue;
      seenPair.add(pk);
      pairsTested++;
      pairIssues(ctx, inst, n, issues);
    }
    ms.pairs += now() - p0;
    const s0 = now();
    scaleIssuesOf(ctx, inst, issues);
    ms.scale += now() - s0;
  }
  const tilesSeen = new Set(picked.map((i) => i.ref.tileId));
  for (const id of tilesSeen) tileIssues(ctx, id, issues);
  ms.resolve = t1 - t0;

  const withNav = (opts.nav ?? true) && !focus;
  if (withNav) {
    const n0 = now();
    navIssues(ctx, issues, tileFilter);
    ms.nav = now() - n0;
  }

  // dedupe (a pair found from both sides), drop info unless asked, deterministic order
  const seenIssue = new Set<string>();
  const sevRank = { error: 0, warning: 1, info: 2 } as const;
  const kept = issues
    .filter((i) => {
      const k = `${i.code}|${refKey(i.ref)}|${i.other ? refKey(i.other) : ''}|${i.message}`;
      if (seenIssue.has(k)) return false;
      seenIssue.add(k);
      return (opts.includeInfo || i.severity !== 'info') && (!tileFilter || tileFilter.has(i.ref.tileId));
    })
    .sort((a, b) => sevRank[a.severity] - sevRank[b.severity] || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0) || (refKey(a.ref) < refKey(b.ref) ? -1 : refKey(a.ref) > refKey(b.ref) ? 1 : 0));
  const counts = { error: 0, warning: 0, info: 0 };
  const byCode: Partial<Record<SpatialCode, number>> = {};
  for (const i of kept) {
    counts[i.severity]++;
    byCode[i.code] = (byCode[i.code] ?? 0) + 1;
  }
  ms.total = now() - t0;
  return { issues: kept, counts, byCode, stats: { instances: picked.length, tiles: ctx.bundle.tiles.length, pairsTested, ms } };
}

function navIssues(ctx: Ctx, out: SpatialIssue[], tileFilter: Set<string> | null): void {
  const { nav, pois } = getNav(ctx);
  const comps = nav.components();
  const main = comps[0];
  const mainSet = new Set(main ?? []);
  const minCells = ctx.sp.nav.minComponentCells;
  const tileRef = (tileId: string): SlotRef => ({ tileId, slot: '', object: '' });
  for (const comp of comps.slice(1)) {
    if (comp.length < minCells) continue;
    const c = comp[0];
    if (tileFilter && !tileFilter.has(c.tileId)) continue;
    out.push({ severity: 'warning', code: 'NAV_DISCONNECTED', ref: tileRef(c.tileId), message: `${c.tileId}: a walkable region of ${comp.length} nav cells (${(comp.length * nav.cs * nav.cs).toFixed(2)} m2) is cut off from the main area (${main?.length ?? 0} cells)` });
  }
  // every anchor the creature uses must be reachable; a shelter anchor is its entrance
  const byKey = ctx.bundle.byKey;
  for (const poi of pois) {
    if (poi.kind !== 'anchor' || !poi.objectKey) continue;
    const inst = byKey.get(poi.objectKey.replace(/\.([^.]+)$/, '/$1'));
    if (!inst) continue;
    if (tileFilter && !tileFilter.has(inst.ref.tileId)) continue;
    const shelter = poi.tags.includes('shelter') || poi.tags.includes('creature-shelter');
    if (!poi.cell) {
      if (poi.tags.includes('perch') || poi.tags.includes('lily')) continue;
      out.push(mk(shelter ? 'ENTRANCE_CLEARANCE' : 'NAV_BLOCKED', 'warning', inst, `${poi.id}: the ${poi.tags[0] ?? 'anchor'} spot has no walkable cell nearby`, undefined, { kind: 'move', hint: 'place the anchor facing open walkable ground' }));
      continue;
    }
    if (mainSet.has(poi.cell)) continue;
    out.push(mk(shelter ? 'ENTRANCE_CLEARANCE' : 'NAV_BLOCKED', 'warning', inst, `${poi.id}: the ${poi.tags[0] ?? 'anchor'} spot is not reachable from the main walkable area`, undefined, { kind: 'move', hint: 'open a path to the anchor' }));
  }
  // open space: a full land tile with no structure whose walkable share collapses under its objects, plus the
  // habitat-wide share. A building tile is expected to be mostly occupied (its doorstep and path are checked
  // through the anchor POIs); water tiles have narrow banks that are not a fair open-space sample.
  const structureTiles = new Set(ctx.bundle.instances.filter((i) => STRUCTURE.has(i.profile.category)).map((i) => i.ref.tileId));
  const byTile = new Map<string, { terrain: number; walk: number }>();
  const total = { terrain: 0, walk: 0 };
  for (const c of nav.cells.values()) {
    if (!c.terrainWalkable) continue;
    const e = byTile.get(c.tileId) ?? { terrain: 0, walk: 0 };
    e.terrain++;
    if (c.walkable) e.walk++;
    byTile.set(c.tileId, e);
    total.terrain++;
    if (c.walkable) total.walk++;
  }
  const fullTile = nav.m * nav.m;
  const minShare = ctx.sp.openSpace.minWalkableShare;
  let firstTile = '';
  for (const [tileId, e] of byTile) {
    if (!firstTile && (!tileFilter || tileFilter.has(tileId))) firstTile = tileId;
    if (tileFilter && !tileFilter.has(tileId)) continue;
    if (structureTiles.has(tileId) || e.terrain < fullTile * 0.85) continue;
    if (e.terrain >= minCells && e.walk / e.terrain < minShare) {
      out.push({ severity: 'warning', code: 'OPEN_SPACE', ref: tileRef(tileId), message: `${tileId}: only ${Math.round((e.walk / e.terrain) * 100)} % of the walkable ground stays open (limit ${Math.round(minShare * 100)} %)` });
    }
  }
  if (!tileFilter && firstTile && total.terrain >= minCells && total.walk / total.terrain < minShare) {
    out.push({ severity: 'warning', code: 'OPEN_SPACE', ref: tileRef(firstTile), message: `the habitat keeps only ${Math.round((total.walk / total.terrain) * 100)} % of its walkable ground open (limit ${Math.round(minShare * 100)} %)` });
  }
}

/**
 * Validate the whole layout of `content.scene` (every tile, every slot; cross-tile pairs through the spatial hash),
 * ground contact, overlap, clearance, navigation, density and scale. Deterministic. Authoring-time only.
 */
export function validateLayout(content: Content, opts: ValidateOptions = {}): SpatialReport {
  const t0 = now();
  const ctx = makeCtx(content);
  const r = runChecks(ctx, null, opts);
  r.stats.ms.resolve = ctx.bundle ? now() - t0 - r.stats.ms.total : 0;
  r.stats.ms.total = now() - t0;
  return r;
}

function patchedContent(content: Content, c: PlacementCandidate): { content: Content; fill: SlotFillT; tile: ResolvedTile } | null {
  const src = content.scene.tiles.find((t) => t.id === c.tileId);
  if (!src) return null;
  const prev = src.slots[c.slot];
  const fill: SlotFillT = { ...(prev ?? {}), object: c.object };
  if (c.variant !== undefined) fill.variant = c.variant;
  if (c.offset) fill.offset = c.offset;
  if (c.rot !== undefined) fill.rot = c.rot;
  if (c.scale !== undefined) fill.scale = c.scale;
  if (c.submerged !== undefined) fill.submerged = c.submerged;
  const tilePatched = { ...src, level: c.level ?? src.level, slots: { ...src.slots, [c.slot]: fill } };
  const scene: SceneT = { ...content.scene, tiles: content.scene.tiles.map((t) => (t === src ? tilePatched : t)) };
  const next: Content = { ...content, scene };
  return { content: next, fill, tile: resolveTiles(next).tiles.find((t) => t.id === c.tileId)! };
}

/**
 * Fast check of one candidate placement (drag preview): ground, neighbours and scale of that placement only.
 * The candidate replaces the slot it names (or fills an empty one); nothing else is re-checked.
 */
export function validatePlacement(content: Content, candidate: PlacementCandidate): SpatialReport {
  const t0 = now();
  const base = makeCtx(content);
  const patched = patchedContent(content, candidate);
  if (!patched) {
    return { issues: [], counts: { error: 0, warning: 0, info: 0 }, byCode: {}, stats: { instances: 0, tiles: base.bundle.tiles.length, pairsTested: 0, ms: { total: now() - t0, resolve: 0, ground: 0, pairs: 0, nav: 0, scale: 0 } } };
  }
  const key = `${candidate.tileId}/${candidate.slot}`;
  let inst: PlacedInstance;
  let ctx = base;
  if (candidate.level !== undefined && candidate.level !== base.bundle.tileById.get(candidate.tileId)?.level) {
    ctx = makeCtx(patched.content);
    inst = ctx.bundle.byKey.get(key)!;
  } else {
    inst = placeFill(base, patched.tile, candidate.slot, patched.fill);
  }
  const { issues, pairs } = instanceIssues(ctx, inst, key, true);
  const kept = issues.filter((i) => i.severity !== 'info').sort((a, b) => (a.severity < b.severity ? -1 : a.severity > b.severity ? 1 : a.code < b.code ? -1 : 1));
  const counts = { error: 0, warning: 0, info: 0 };
  const byCode: Partial<Record<SpatialCode, number>> = {};
  for (const i of kept) {
    counts[i.severity]++;
    byCode[i.code] = (byCode[i.code] ?? 0) + 1;
  }
  return { issues: kept, counts, byCode, stats: { instances: 1, tiles: base.bundle.tiles.length, pairsTested: pairs, ms: { total: now() - t0, resolve: 0, ground: 0, pairs: 0, nav: 0, scale: 0 } } };
}

/** Resolve one fill on one tile into a placed instance without rebuilding the layout. */
function placeFill(ctx: Ctx, tile: ResolvedTile, slotId: string, fill: SlotFillT): PlacedInstance {
  const one: ResolvedTile = { ...tile, placement: { ...tile.placement, slots: { [slotId]: fill } } };
  const { slots } = resolveSlots(ctx.content, [one]);
  return makeInstance(ctx.content, tile, slots[0], ctx.bundle.layout, ctx.content.scene.meta.status === 'approved');
}

// ───────────────────────────────────────────────────────────── auto fix

const FIXABLE = new Set<SpatialCode>(['TRUNK_PENETRATION', 'SOLID_INTERSECTION', 'CANOPY_OVERLAP', 'STRUCTURE_CLEARANCE', 'UNSUPPORTED', 'TILE_EDGE_UNSUPPORTED', 'SCALE_DOMINANCE']);
const GATE = new Set<SpatialCode>(['TRUNK_PENETRATION', 'SOLID_INTERSECTION', 'CANOPY_OVERLAP', 'STRUCTURE_CLEARANCE', 'UNSUPPORTED', 'TILE_EDGE_UNSUPPORTED', 'GROUND_FLOATING', 'GROUND_SINKING', 'SCALE_DOMINANCE']);

function fillState(f: SlotFillT): FixState {
  return { offset: f.offset ? [f.offset[0], f.offset[1]] : null, rot: f.rot ?? null, scale: f.scale ?? null };
}

function withState(f: SlotFillT, st: FixState): SlotFillT {
  const n: SlotFillT = { ...f };
  if ('offset' in st) { if (st.offset) n.offset = [st.offset[0], st.offset[1]]; else delete n.offset; }
  if ('rot' in st) { if (st.rot !== null && st.rot !== undefined) n.rot = st.rot; else delete n.rot; }
  if ('scale' in st) { if (st.scale !== null && st.scale !== undefined) n.scale = st.scale; else delete n.scale; }
  return n;
}

/**
 * A deterministic, reversible plan that clears the fixable findings of `report` with the smallest change that
 * works: the lower-priority object of a pair moves first (rings of increasing radius, a seeded start angle), then
 * its scale shrinks inside `scaleRange`, then both. Owner-approved layouts are never written (unresolved).
 * Slot patches carry `before` and `after`; `applyFixPlan` / `invertFixPlan` replay and undo them.
 */
export function planAutoFix(content: Content, report: SpatialReport): FixPlan {
  const ctx = makeCtx(content, new SpatialIndex(content.standards.spatial.index.cell));
  const sp = ctx.sp.fix;
  const approved = content.scene.meta.status === 'approved';
  const patches: SlotPatch[] = [];
  const resolved: SpatialIssue[] = [];
  const unresolved: FixPlan['unresolved'] = [];
  const fills = new Map<string, SlotFillT>();
  for (const t of content.scene.tiles) for (const k in t.slots) fills.set(`${t.id}/${k}`, t.slots[k]);
  const original = new Map<string, FixState>();

  const ringOffsets = (): [number, number][] => {
    const out: [number, number][] = [];
    const steps = Math.round(sp.maxMove / sp.step);
    const N = 16;
    const start = ((sp.seed * 0.6180339887) % 1) * ((Math.PI * 2) / N);
    for (let i = 1; i <= steps; i++) for (let k = 0; k < N; k++) out.push([Math.cos(start + (k / N) * Math.PI * 2) * sp.step * i, Math.sin(start + (k / N) * Math.PI * 2) * sp.step * i]);
    return out;
  };
  const rings = ringOffsets();

  const clean = (inst: PlacedInstance, fill: SlotFillT, codes: Set<SpatialCode>): boolean => {
    const placed = placeFill(ctx, ctx.bundle.tileById.get(inst.ref.tileId)!, inst.slot, fill);
    const r = instanceIssues(ctx, placed, undefined, false).issues;
    return !r.some((i) => codes.has(i.code) && i.severity !== 'info');
  };

  const trySearch = (inst: PlacedInstance): SlotFillT | null => {
    const tile = ctx.bundle.tileById.get(inst.ref.tileId)!;
    const fill = fills.get(inst.key)!;
    const base = fill.offset ?? [0, 0];
    const baseScale = fill.scale ?? 1;
    const range = inst.profile.scaleRange;
    const scales = [baseScale];
    for (let k = 1; baseScale * (1 - k * sp.scaleStep) >= range[0] - 1e-9; k++) scales.push(round3(baseScale * (1 - k * sp.scaleStep)));
    const inv = (4 - tile.placement.rot) % 4;
    for (const s of scales) {
      const cand = [[0, 0] as [number, number], ...rings];
      for (const [dx, dz] of cand) {
        const [lx, lz] = rotateLocal(dx, dz, inv);
        const next = withState(fill, { offset: dx === 0 && dz === 0 ? (fill.offset ? [fill.offset[0], fill.offset[1]] : null) : [round3(base[0] + lx), round3(base[1] + lz)], scale: s === baseScale ? (fill.scale ?? null) : s });
        if (dx === 0 && dz === 0 && s === baseScale) continue;
        if (clean(inst, next, GATE)) return next;
      }
    }
    return null;
  };

  const sevRank = { error: 0, warning: 1, info: 2 } as const;
  const todo = [...report.issues].filter((i) => i.severity !== 'info').sort((a, b) => sevRank[a.severity] - sevRank[b.severity] || (a.code < b.code ? -1 : a.code > b.code ? 1 : refKey(a.ref) < refKey(b.ref) ? -1 : 1));
  for (const issue of todo) {
    if (!FIXABLE.has(issue.code)) { unresolved.push({ issue, reason: 'no automatic fix: needs an authoring decision' }); continue; }
    if (approved) { unresolved.push({ issue, reason: 'owner-approved layout: never auto-written' }); continue; }
    const first = ctx.index.get(refKey(issue.ref));
    if (!first) { unresolved.push({ issue, reason: 'placement no longer exists' }); continue; }
    const second = issue.other ? ctx.index.get(refKey(issue.other)) : undefined;
    const still = (i: PlacedInstance) => instanceIssues(ctx, i, undefined, true).issues.some((x) => x.code === issue.code && (!issue.other || (x.other && refKey(x.other) === refKey(issue.other!)) || (x.ref && refKey(x.ref) === refKey(issue.other!))));
    if (!still(first)) { resolved.push(issue); continue; }
    let done = false;
    for (const target of [first, second]) {
      if (!target || target.fixed) continue;
      const found = trySearch(target);
      if (!found) continue;
      const key = target.key;
      const before = fillState(fills.get(key)!);
      if (!original.has(key)) original.set(key, before);
      const after = fillState(found);
      patches.push({ tileId: target.ref.tileId, slot: target.slot, before, after });
      fills.set(key, found);
      ctx.index.update(placeFill(ctx, ctx.bundle.tileById.get(target.ref.tileId)!, target.slot, found));
      done = true;
      break;
    }
    if (done) resolved.push(issue);
    else unresolved.push({ issue, reason: `no offset within ${cm(sp.maxMove)} and scale within ${inst0(first).profile.scaleRange.join('-')} clears it` });
  }
  return { patches, resolved, unresolved };
}

const inst0 = (i: PlacedInstance) => i;

/** Replay a fix plan on a scene: a new scene (only changed tiles are copied). */
export function applyFixPlan(scene: SceneT, plan: FixPlan): SceneT {
  if (!plan.patches.length) return scene;
  const byTile = new Map<string, SlotPatch[]>();
  for (const p of plan.patches) (byTile.get(p.tileId) ?? byTile.set(p.tileId, []).get(p.tileId)!).push(p);
  return {
    ...scene,
    tiles: scene.tiles.map((t) => {
      const ps = byTile.get(t.id);
      if (!ps) return t;
      let level = t.level;
      const slots = { ...t.slots };
      for (const p of ps) {
        if (p.slot === '') { if (p.after.level !== undefined) level = p.after.level; continue; }
        if (slots[p.slot]) slots[p.slot] = withState(slots[p.slot], p.after);
      }
      return { ...t, level, slots };
    }),
  };
}

/** The plan that undoes `plan`: patches reversed, before and after swapped. */
export function invertFixPlan(plan: FixPlan): FixPlan {
  return {
    patches: [...plan.patches].reverse().map((p) => ({ tileId: p.tileId, slot: p.slot, before: p.after, after: p.before })),
    resolved: [],
    unresolved: plan.unresolved,
  };
}

// ───────────────────────────────────────────────────────────── scale report

export interface ScaleCheck { id: string; status: 'pass' | 'warn' | 'fail' | 'info'; message: string }

export interface ScaleReport {
  objectId: string;
  category: PlacementCategoryId;
  /** Measured world size (m) as placed: the object's design height x scale, rigid width and depth x scale */
  measured: { w: number; h: number; d: number };
  /** Canonical size (m): the same at placement multiplier 1 */
  canonical: { w: number; h: number; d: number };
  multiplier: number;
  /** Target height range (m): spatial.scaleTargets (adopted), else standards.scale.categories */
  target: [number, number] | null;
  creature: { h: number; w: number };
  checks: ScaleCheck[];
}

/**
 * Metric scale report of a placement (or an object at a multiplier): measured world dimensions, canonical size,
 * the category target range, the creature reference and the entrance, interior, bridge-width and tile-fit checks.
 */
export function scaleReport(content: Content, ref: SlotRef | { objectId: string; scale?: number }): ScaleReport {
  const objectId = 'objectId' in ref ? ref.objectId : ref.object;
  const o = content.objects.objects[objectId];
  if (!o) throw new Error(`scaleReport: unknown object "${objectId}"`);
  const profile = deriveSpatialProfile(content, objectId);
  const sp = content.standards.spatial;
  const mpu = content.standards.scale.metersPerUnit;
  let multiplier = 'objectId' in ref ? (ref.scale ?? 1) : 1;
  if (!('objectId' in ref)) {
    const t = content.scene.tiles.find((x) => x.id === ref.tileId);
    multiplier = t?.slots[ref.slot]?.scale ?? 1;
  }
  const os = o.scale * mpu;
  const b = profile.bounds;
  const canonical = { w: Math.max(b.max[0] - b.min[0], profile.canopy ? 2 * profile.canopy.radius : 0) * os, h: profile.height * os, d: Math.max(b.max[2] - b.min[2], profile.canopy ? 2 * profile.canopy.radius : 0) * os };
  const measured = { w: canonical.w * multiplier, h: canonical.h * multiplier, d: canonical.d * multiplier };
  const creature = { h: content.standards.scale.creature.maxHeight, w: content.standards.units.creatureBodyWidth * mpu };
  const checks: ScaleCheck[] = [];
  const ctx = { sp, content, creature } as Ctx;
  const t = scaleTargetFor(sp, profile);
  const catKey = scaleCategory(content, o);
  const range = content.standards.scale.categories[catKey]?.height ?? null;
  const tol = sp.scale.tolerance;
  if (range) {
    const ok = measured.h >= range[0] * (1 - tol) && measured.h <= range[1] * (1 + tol);
    checks.push({ id: 'category-range', status: ok ? 'pass' : 'warn', message: `${cm(measured.h)} vs the ${catKey} range ${cm(range[0])} to ${cm(range[1])} (standards.scale.categories)` });
  }
  if (t) {
    const ok = measured.h >= t.range[0] * (1 - tol) && measured.h <= t.range[1] * (1 + tol);
    checks.push({ id: 'target-range', status: ok ? 'pass' : t.hard ? 'warn' : 'info', message: `${cm(measured.h)} vs the adopted target ${cm(t.range[0])} to ${cm(t.range[1])} (${t.keys.join(', ')})` });
  }
  if (profile.category === 'tree') {
    const min = content.standards.scale.treeToCreatureMin * creature.h;
    checks.push({ id: 'tree-vs-creature', status: measured.h >= min ? 'pass' : 'warn', message: `${(measured.h / creature.h).toFixed(1)} x the creature (minimum ${content.standards.scale.treeToCreatureMin} x)` });
  }
  const tile = content.standards.tile.size;
  const fp = profile.footprint;
  const fpWide = (fp.shape === 'circle' ? fp.radius * 2 : Math.max(fp.size[0], fp.size[1])) * os * multiplier;
  // Match the validator: solid non-tree objects are judged by their footprint, crowns by their crown diameter;
  // visual bounds still drive the displayed width/depth above. A low roof overhanging the plan is not a dominance problem.
  const wide = profile.canopy ? Math.max(measured.w, measured.d) : profile.solid && !profile.trunk ? fpWide : Math.max(measured.w, measured.d);
  const limit = profile.canopy ? sp.dominance.canopyToTileMax : sp.dominance.footprintToTileMax;
  checks.push({ id: 'tile-fit', status: wide / tile <= limit ? 'pass' : 'warn', message: `${cm(wide)} wide = ${(wide / tile).toFixed(2)} tiles (limit ${limit})` });
  if (profile.deck) {
    const width = profile.deck.size[2] * os * multiplier, need = creature.w * (1 + sp.clearance.bridgeWidthMargin);
    checks.push({ id: 'bridge-width', status: width >= need ? 'pass' : 'fail', message: `deck ${cm(width)} wide; a creature needs ${cm(need)}` });
  }
  if (profile.category === 'shelter') {
    const iw = (profile.interior ? Math.min(profile.interior[0], profile.interior[2]) : Math.min(profile.footprint.size[0], profile.footprint.size[1])) * os * multiplier;
    const ih = (profile.interior ? profile.interior[1] : profile.height) * os * multiplier;
    const needH = creature.h * (1 + sp.clearance.interiorMargin), needW = creature.w * (1 + sp.clearance.interiorMargin);
    checks.push({ id: 'shelter-interior', status: ih >= needH && iw >= needW ? 'pass' : 'warn', message: `interior ${cm(iw)} x ${cm(ih)}; a creature needs ${cm(needW)} x ${cm(needH)}` });
  }
  if (profile.entrance) {
    const need = creature.w * (1 + sp.clearance.entranceWidthMargin), w = profile.entrance.width * os * multiplier;
    checks.push({ id: 'entrance', status: w >= need ? 'pass' : 'warn', message: `entrance ${cm(w)} wide; a creature needs ${cm(need)}` });
  }
  if (multiplier < profile.scaleRange[0] - 1e-9 || multiplier > profile.scaleRange[1] + 1e-9) {
    checks.push({ id: 'multiplier', status: 'warn', message: `placement scale ${multiplier.toFixed(2)} is outside ${profile.scaleRange[0]} to ${profile.scaleRange[1]}` });
  }
  return { objectId, category: profile.category, measured, canonical, multiplier, target: t?.range ?? (range ? [range[0], range[1]] : null), creature, checks };
}
