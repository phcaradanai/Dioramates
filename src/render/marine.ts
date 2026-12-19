/**
 * Marine fish silhouettes (H04 Coral Lagoon and later habitats).
 *
 * One small pooled THREE.InstancedMesh of opaque, low-poly fish (a plump ellipsoid body merged with a tapered tail,
 * about 50 triangles) swims deterministic gentle elliptical paths just below the water surface inside the world's
 * water rects. Purely visual: no collision, navigation, save fields, POIs, lights or shadows.
 *
 * Cost is opt-in: a scene enables the school through scene.atmosphere.marine.fish > 0, and a scene without it gets
 * no geometry, material, mesh or draw call at all. The active instance count follows the existing adaptive quality
 * scalar (effectScale = graphics effectComplexity, thinned further in the effective world overview, where the school
 * hides completely). The pure lane/pose helpers at the top are Three-free maths and are covered by tests.
 */
import * as THREE from 'three';
import { Rng } from '../core/rng.ts';
import type { PondRect } from '../core/waterLayers.ts';
import type { Content } from '../core/schema.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { setAoRole } from './ao.ts';
import type { MaterialLibrary } from './materials.ts';
import type { WaterSurface } from './water.ts';
import { spawnKoi, stepKoi, type Koi, type KoiTuning, type KoiWorld } from '../core/koiSwim.ts';
import type { PhysicalCollider } from '../core/physical.ts';

/** Most fish a habitat may author (also the pool ceiling). */
export const MARINE_FISH_MAX = 24;
/** Palette keys used, in order, when atmosphere.marine.colors is omitted. */
export const MARINE_DEFAULT_COLORS = ['coral_gold', 'coral_peach', 'coral_aqua'] as const;
/** Warm pastel fallbacks if an older palette lacks one of the default keys (authored unknown keys still render magenta). */
const MARINE_FALLBACK_HEX = ['#f2b56b', '#f6a58a', '#7fd8cf'] as const;
/** Keep the whole fish clear of the rounded shoreline: orbit bounds sit this far (m) inside the open-water rect. */
const SWIM_MARGIN = 0.16;
/** Fish body proportions in lane units: the mesh is normalised to one unit of body length (x from -0.72 tail tip to +0.5 nose). */
const BODY_HALF_HEIGHT = 0.26;
const FISH_MIN_SIZE = 0.085;
const FISH_MAX_SIZE = 0.12;
/**
 * Surface-to-bed water column in metres. The pond bed top is -(waterDepth + 0.085) while the water surface is
 * -waterDepth (physical.ts pondProfile / terrain.ts), so every pond gives fish the same 8.5 cm column to swim in.
 */
const WATER_COLUMN = 0.085;

/**
 * Wandering koi (opt-in, scene.atmosphere.marine.wander): the swim path is a sum of two incommensurate sines per axis
 * over a slightly time-warped clock, so a fish roams the whole pond without a visible loop, slows and bursts, and never
 * repeats in a short window. Every term is pure and deterministic in (lane, time), so there is still no accumulated state.
 */
export interface WanderParams {
  wx1: number; wx2: number; wz1: number; wz2: number;
  px1: number; px2: number; pz1: number; pz2: number;
  /** Time-warp: clock s -> s + warpA·sin(warpF·s + warpP) (pauses and bursts). */
  warpA: number; warpF: number; warpP: number;
}

/** One deterministic swim lane: an ellipse in world xz just under a water surface. Pure data. */
export interface FishLane {
  /** Centre of the swim ellipse (world x, z). */
  cx: number;
  cz: number;
  /** Semi-axes of the ellipse (m). */
  ax: number;
  az: number;
  /** Water surface height at this pond (m); the fish stays below it. */
  surfaceY: number;
  /** Start angle on the ellipse (radians). */
  phase: number;
  /** +1 / -1: direction around the ellipse. */
  dir: 1 | -1;
  /** Base angular speed (rad/s) before the atmosphere speed multiplier and wind liveliness. */
  omega: number;
  /** Body length scale (m): multiplies the unit fish geometry. */
  size: number;
  /** Vertical bob phase (radians). */
  bob: number;
  /** Depth (m) of the body centre below the water surface at rest. */
  depth: number;
  /** Index into the resolved per-instance colour list. */
  color: number;
  /** Set only for wandering koi; the ellipse fields then give the roaming box centre and half-extents. */
  wander?: WanderParams;
}

export interface FishPose {
  x: number;
  y: number;
  z: number;
  /** rotation.y so the local +X nose points along the swimming direction. */
  yaw: number;
  /** Gentle roll about the forward axis (radians). */
  roll: number;
  /** Wandering koi only: estimated swim speed (m/s) and tail wag angle (radians, set by the caller). */
  speed: number;
  tail: number;
}

/**
 * Pure: lay out up to 24 fish over the given open-water rects. Fish are spread round-robin across the usable waters;
 * every lane is seeded only from (seed, count) through the shared Rng, so the same scene always produces the same
 * school. Ellipses and their centre offsets stay inside the rect minus SWIM_MARGIN, and size/depth keep the body
 * between the water surface and the pond bed (0.085 m column). Rects too small for a lane are skipped.
 */
export function buildFishLanes(rects: readonly PondRect[], count: number, seed = 0, wander = false): FishLane[] {
  const n = Math.max(0, Math.min(MARINE_FISH_MAX, Math.floor(count)));
  const usable = rects.filter((r) => r.hx > SWIM_MARGIN + 0.05 && r.hz > SWIM_MARGIN + 0.05);
  if (!n || !usable.length) return [];
  const rng = new Rng(((seed >>> 0) ^ 0x6d617269) >>> 0); // 'mari' salt keeps fish independent of tile scatter
  const lanes: FishLane[] = [];
  for (let i = 0; i < n; i++) lanes.push(laneInRect(usable[i % usable.length], rng, i, wander));
  return lanes;
}

/**
 * Connected water (ADR 0078): each body is a list of joined water rects. A lane first tries an orbit that crosses the
 * seams of its body (every sampled point keeps a swim margin from the body's outer shore); when none fits, the lane
 * falls back to the rect-confined orbit of buildFishLanes. Pure and deterministic like buildFishLanes.
 */
export function buildFishLanesForBodies(bodies: readonly (readonly PondRect[])[], count: number, seed = 0, wander = false): FishLane[] {
  const n = Math.max(0, Math.min(MARINE_FISH_MAX, Math.floor(count)));
  const groups = bodies
    .map((b) => b.filter((r) => r.hx > SWIM_MARGIN + 0.05 && r.hz > SWIM_MARGIN + 0.05))
    .filter((g) => g.length > 0);
  if (!n || !groups.length) return [];
  const rng = new Rng(((seed >>> 0) ^ 0x6d617269) >>> 0);
  const lanes: FishLane[] = [];
  for (let i = 0; i < n; i++) {
    const g = groups[i % groups.length];
    const anchor = g[Math.floor(i / groups.length) % g.length];
    lanes.push(spanningLane(g, anchor, rng, i, wander) ?? laneInRect(anchor, rng, i, wander));
  }
  return lanes;
}

function laneInRect(r: PondRect, rng: Rng, i: number, wander = false): FishLane {
  const availX = r.hx - SWIM_MARGIN, availZ = r.hz - SWIM_MARGIN;
  if (wander) {
    // A wandering koi roams almost the whole rect: the two-sine path never leaves |x - cx| <= ax by construction.
    const ax = availX * rng.range(0.82, 1);
    const az = availZ * rng.range(0.82, 1);
    const cx = r.cx + rng.range(-0.05, 0.05) * availX;
    const cz = r.cz + rng.range(-0.05, 0.05) * availZ;
    return makeLane(r, rng, i, cx, cz, ax, az, wanderParams(rng));
  }
  const ax = availX * rng.range(0.42, 0.78);
  const az = availZ * rng.range(0.42, 0.78);
  // The orbit centre only drifts in the room the orbit radius leaves over, so |x - rect.cx| <= availX always holds.
  const cx = r.cx + rng.range(-0.8, 0.8) * (availX - ax);
  const cz = r.cz + rng.range(-0.8, 0.8) * (availZ - az);
  return makeLane(r, rng, i, cx, cz, ax, az);
}

/** Frequencies (rad/s of the warped clock), phases and time-warp of one wandering koi. Pure given the rng. */
function wanderParams(rng: Rng): WanderParams {
  return {
    wx1: rng.range(0.12, 0.2), wx2: rng.range(0.25, 0.36),
    wz1: rng.range(0.1, 0.17), wz2: rng.range(0.2, 0.3),
    px1: rng.range(0, Math.PI * 2), px2: rng.range(0, Math.PI * 2),
    pz1: rng.range(0, Math.PI * 2), pz2: rng.range(0, Math.PI * 2),
    warpA: rng.range(0.6, 1.2), warpF: rng.range(0.05, 0.1), warpP: rng.range(0, Math.PI * 2),
  };
}

function makeLane(r: PondRect, rng: Rng, i: number, cx: number, cz: number, ax: number, az: number, wander?: WanderParams): FishLane {
  const phase = rng.range(0, Math.PI * 2);
  const dir: 1 | -1 = rng.next() < 0.5 ? -1 : 1;
  const omega = rng.range(0.26, 0.42);
  const size = rng.range(FISH_MIN_SIZE, FISH_MAX_SIZE);
  const bob = rng.range(0, Math.PI * 2);
  // Body centre depth: half the body height (tail spans the same radius) + a small surface clearance + per-fish spread.
  const depth = size * BODY_HALF_HEIGHT + 0.010 + rng.range(0, 0.006);
  const lane: FishLane = { cx, cz, ax, az, surfaceY: r.y, phase, dir, omega, size, bob, depth, color: i % MARINE_DEFAULT_COLORS.length };
  if (wander) lane.wander = wander;
  return lane;
}

/** The warped clock and the two-sine offset of a wandering lane at scaled time s (unit amplitude per axis). */
function wanderOffset(w: WanderParams, s: number): { x: number; z: number } {
  const u = s + w.warpA * Math.sin(w.warpF * s + w.warpP);
  return {
    x: 0.6 * Math.sin(w.wx1 * u + w.px1) + 0.4 * Math.sin(w.wx2 * u + w.px2),
    z: 0.6 * Math.sin(w.wz1 * u + w.pz1) + 0.4 * Math.sin(w.wz2 * u + w.pz2),
  };
}

/** Every sampled point of a wandering path keeps SWIM_MARGIN from the shore. Sampled over ~25 minutes of clock. */
function wanderInside(rects: readonly PondRect[], lane: FishLane): boolean {
  const w = lane.wander!;
  const inUnion = (x: number, z: number) => rects.some((q) => Math.abs(x - q.cx) <= q.hx + 1e-6 && Math.abs(z - q.cz) <= q.hz + 1e-6);
  const M = SWIM_MARGIN;
  for (let k = 0; k < 128; k++) {
    const o = wanderOffset(w, k * 12);
    const x = lane.cx + lane.ax * o.x, z = lane.cz + lane.az * o.z;
    if (!inUnion(x, z) || !inUnion(x + M, z) || !inUnion(x - M, z) || !inUnion(x, z + M) || !inUnion(x, z - M)) return false;
  }
  return true;
}

/** An orbit across the body's rects at the anchor's surface height, or null when no tried orbit fits. */
function spanningLane(body: readonly PondRect[], anchor: PondRect, rng: Rng, i: number, wander = false): FishLane | null {
  const same = body.filter((q) => Math.abs(q.y - anchor.y) < 1e-4);
  if (same.length < 2) return null;
  const x0 = Math.min(...same.map((q) => q.cx - q.hx)), x1 = Math.max(...same.map((q) => q.cx + q.hx));
  const z0 = Math.min(...same.map((q) => q.cz - q.hz)), z1 = Math.max(...same.map((q) => q.cz + q.hz));
  const hx = (x1 - x0) / 2, hz = (z1 - z0) / 2;
  const cxB = (x0 + x1) / 2, czB = (z0 + z1) / 2;
  for (let attempt = 0; attempt < 8; attempt++) {
    if (wander) {
      const ax = Math.max(0.05, (hx - SWIM_MARGIN) * rng.range(0.7, 1));
      const az = Math.max(0.05, (hz - SWIM_MARGIN) * rng.range(0.7, 1));
      const lane = makeLane(anchor, rng, i, cxB, czB, ax, az, wanderParams(rng));
      if (wanderInside(same, lane)) return lane;
      continue;
    }
    const ax = Math.max(0.05, (hx - SWIM_MARGIN) * rng.range(0.42, 0.78));
    const az = Math.max(0.05, (hz - SWIM_MARGIN) * rng.range(0.42, 0.78));
    const cx = cxB + rng.range(-0.8, 0.8) * Math.max(0, hx - SWIM_MARGIN - ax);
    const cz = czB + rng.range(-0.8, 0.8) * Math.max(0, hz - SWIM_MARGIN - az);
    if (orbitInside(same, cx, cz, ax, az)) return makeLane(anchor, rng, i, cx, cz, ax, az);
  }
  return null;
}

/** Every sampled orbit point keeps SWIM_MARGIN from the body's outer shore (the margin ring must stay in the union). */
function orbitInside(rects: readonly PondRect[], cx: number, cz: number, ax: number, az: number): boolean {
  const inUnion = (x: number, z: number) => rects.some((q) => Math.abs(x - q.cx) <= q.hx + 1e-6 && Math.abs(z - q.cz) <= q.hz + 1e-6);
  const M = SWIM_MARGIN;
  for (let k = 0; k < 24; k++) {
    const t = (k / 24) * Math.PI * 2;
    const x = cx + ax * Math.cos(t), z = cz + az * Math.sin(t);
    if (!inUnion(x, z) || !inUnion(x + M, z) || !inUnion(x - M, z) || !inUnion(x, z + M) || !inUnion(x, z - M)) return false;
  }
  return true;
}

/**
 * Pure: position/orientation of one fish at world time `time`. A gentle constant-speed ellipse (omega scaled by the
 * authored speed and the smoothed wind liveliness), with a small yaw wiggle, a 3 mm bob and a slight roll. The lane's
 * size/depth bounds guarantee y stays inside the water column: top >= surfaceY - depth + halfHeight + bob... below the
 * surface, and bottom <= surfaceY - WATER_COLUMN (the pond bed top).
 */
export function fishPose(fish: FishLane, time: number, speed = 1, liveliness = 1): FishPose {
  const pace = Math.max(0, speed) * Math.max(0, liveliness);
  if (fish.wander) return wanderPose(fish, fish.wander, time, pace);
  const angle = fish.phase + fish.dir * fish.omega * pace * time;
  const x = fish.cx + fish.ax * Math.cos(angle);
  const z = fish.cz + fish.az * Math.sin(angle);
  // Tangent of the ellipse = swimming direction; rotation.y maps local +X to (cos yaw, 0, -sin yaw).
  const vx = -fish.ax * Math.sin(angle) * fish.dir;
  const vz = fish.az * Math.cos(angle) * fish.dir;
  const yaw = Math.atan2(-vz, vx) + 0.10 * Math.sin(angle * 2 + fish.bob);
  const bobY = 0.003 * Math.sin(time * 1.4 * pace + fish.bob);
  return {
    x,
    y: fish.surfaceY - fish.depth + bobY,
    z,
    yaw,
    roll: 0.10 * Math.sin(angle + fish.bob),
    speed: 0,
    tail: 0,
  };
}

/**
 * Wandering pose: position from the two-sine path; heading and speed from a central difference of that same path so the
 * nose always points along the real direction of travel. The tail wag is set by the caller (it depends on the body's
 * speed and the scene's tail tuning).
 */
function wanderPose(fish: FishLane, w: WanderParams, time: number, pace: number): FishPose {
  const s = pace * time;
  const o = wanderOffset(w, s);
  const eps = 0.25;
  const a = wanderOffset(w, s + eps * pace), b = wanderOffset(w, s - eps * pace);
  const vx = (fish.ax * (a.x - b.x)) / (2 * eps);
  const vz = (fish.az * (a.z - b.z)) / (2 * eps);
  const yaw = Math.atan2(-vz, vx);
  const bobY = 0.003 * Math.sin(time * 1.4 * Math.max(pace, 0.2) + fish.bob);
  return {
    x: fish.cx + fish.ax * o.x,
    y: fish.surfaceY - fish.depth + bobY,
    z: fish.cz + fish.az * o.z,
    yaw,
    roll: 0.06 * Math.sin(s * 0.9 + fish.bob),
    speed: Math.hypot(vx, vz),
    tail: 0,
  };
}

/**
 * Unit fish parts in unit space: the plump ellipsoid body and the 4-sided tapered tail (flat, non-indexed). A koi
 * (flat = true) is flattened vertically with its tail spread sideways, so it reads from above and fits the water column.
 */
function fishParts(flat = false): { body: THREE.BufferGeometry; tail: THREE.BufferGeometry } {
  const body = new THREE.SphereGeometry(1, 6, 4);
  body.scale(0.5, flat ? KOI_HALF_HEIGHT : BODY_HALF_HEIGHT, flat ? 0.2 : 0.16);
  body.deleteAttribute('uv');
  const tail = new THREE.ConeGeometry(0.24, 0.44, 4, 1);
  // Cone apex (+Y) -> -X (rear), base tucked inside the rear of the body. Default: squashed in Z into a vertical fin.
  // Koi: squashed in Y into a horizontal fin that the body wave swings from side to side.
  tail.rotateZ(Math.PI / 2);
  if (flat) tail.scale(1, 0.25, 1);
  else tail.scale(1, 1, 0.22);
  tail.translate(-0.5, 0, 0);
  tail.deleteAttribute('uv');
  const bodyFlat = body.toNonIndexed();
  const tailFlat = tail.toNonIndexed();
  body.dispose();
  tail.dispose();
  return { body: bodyFlat, tail: tailFlat };
}

/** Unit fish silhouette: plump ellipsoid body + 4-sided tapered tail, merged. About 50 triangles, opaque. */
function fishGeometry(flat = false): THREE.BufferGeometry {
  const { body, tail } = fishParts(flat);
  const merged = mergeGeometries([body, tail], false);
  body.dispose();
  tail.dispose();
  if (!merged) throw new Error('marine: fish geometry merge failed');
  merged.computeBoundingSphere();
  merged.computeBoundingBox();
  return merged;
}

/** Scene tuning for wandering koi (scene.atmosphere.marine.wander). */
export interface WanderTail {
  /** Peak lateral tail angle (rad) at full swim. Sets how far the body bends. */
  tailWagRad: number;
  /** Tail beat rate (Hz) at full swim. */
  tailHz: number;
  /** Koi length (m); omitted = KOI_DEFAULT_LENGTH. */
  bodyLength?: number;
}

export interface MarineEnv {
  /** Existing adaptive quality scalar (world.adaptive.effectScale): 1 High, 0.75 Medium, 0.5 Low, lower in overview. */
  quality: number;
  /** Effective world overview: fish pixels are sub-pixel there, so the whole school hides. */
  overview: boolean;
  windX?: number;
  windZ?: number;
}

/** Body-wave amplitude that equals tailWagRad 0.35 rad (the authored reference). */
const WAVE_REFERENCE_RAD = 0.35;
/** Lateral displacement at the tail tip, in unit fish space, for a wave of amplitude 1 (about 31 degrees at the tip). */
const WAVE_TAIL_UNITS = 0.33;
/** Koi body half-height in unit space (flat; default fish use BODY_HALF_HEIGHT). 0.13 × size keeps a koi inside 8.5 cm. */
const KOI_HALF_HEIGHT = 0.13;
/** Unit fish length: nose at +0.5, tail tip at -0.72. */
const FISH_UNIT_LENGTH = 1.22;
/** Default koi length (m) when the content omits bodyLength. */
const KOI_DEFAULT_LENGTH = 0.3;
/** Koi ring the surface on a sip: a small, rate-limited ring (the splash scale runs 0.1 raindrop .. 1 splash). */
const KOI_SIP_RING = 0.25;
/** Koi seen through the water: opacity and draw order (water renderOrder is 2). */
const KOI_OPACITY = 0.8;
const KOI_RENDER_ORDER = 3;
/** Koi steering constants (cruise speed is scene speed × this). Cruise: 0.085 m/s per unit of scene speed. */
const KOI_CRUISE_PER_SPEED = 0.085;
const KOI_TUNING = { turnRate: 1.4, accelPerSpeed: 0.06, cruiseSeconds: [8, 14] as const, sipEvery: [40, 70] as const };

/**
 * Per-instance body wave for koi: the unit mesh (head at +X, tail at -X) bends sideways from head to tail. The wave runs
 * toward the tail (phase - k·t) and its amplitude grows with the square of the distance along the body, so the head
 * stays steady and the tail sweeps. The bend is one vertex-shader step on the existing instanced draw: no extra
 * geometry, mesh or draw call, and it is applied only to the koi material (default fish keep the rigid unit mesh).
 */
const BEND_CHUNK = `
  vec3 transformed = vec3( position );
  float pt = clamp( ( 0.5 - position.x ) / 1.22, 0.0, 1.0 );
  transformed.z += aWave.x * ${WAVE_TAIL_UNITS.toFixed(3)} * pt * pt * sin( aWave.y - 2.6 * pt );
`;

function bendMaterial(material: THREE.MeshStandardMaterial): void {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aWave;')
      .replace('#include <begin_vertex>', BEND_CHUNK);
  };
  material.customProgramCacheKey = () => 'marine-koi-bend-v1';
}

/** True when (x, z) lies within `margin` of a solid prop's footprint (its plan outline, any height). */
function insideSolid(c: PhysicalCollider, x: number, z: number, margin: number): boolean {
  const dx = x - c.center[0], dz = z - c.center[2];
  const cos = Math.cos(c.yaw), sin = Math.sin(c.yaw);
  // World to the collider's frame: the inverse of three's rotation.y (world = R(yaw)·local).
  const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
  if (c.shape === 'box') return Math.abs(lx) <= c.size[0] / 2 + margin && Math.abs(lz) <= c.size[2] / 2 + margin;
  return Math.hypot(dx, dz) <= c.radius + margin;
}

/** A uniformly random open-water point with the given shore margin, or null after a bounded number of tries. */
function samplePoint(contains: (x: number, z: number, margin: number) => boolean, rects: readonly WaterSurface[], rng: Rng, margin: number): { x: number; z: number } | null {
  for (let i = 0; i < 24; i++) {
    const r = rects[Math.floor(rng.next() * rects.length)].rect;
    const hx = r.hx - margin, hz = r.hz - margin;
    if (hx <= 0 || hz <= 0) continue;
    const x = r.cx + (rng.next() * 2 - 1) * hx;
    const z = r.cz + (rng.next() * 2 - 1) * hz;
    if (contains(x, z, margin)) return { x, z };
  }
  return null;
}

/**
 * Owns the optional school: one group, at most one InstancedMesh (created only when fish > 0 and a swim lane exists).
 * Plain fish (no atmosphere.marine.wander) use the pure fishPose ellipse; wandering koi use the stateful steering model
 * in src/core/koiSwim.ts and the shader body wave. All methods are safe when the school is empty.
 */
export class MarineLife {
  readonly group = new THREE.Group();
  private mesh: THREE.InstancedMesh | null = null;
  private tail: WanderTail | null = null;
  private lanes: FishLane[] = [];
  /** Wandering koi only: one steering state per drawn fish, aligned with `lanes`. */
  private koi: Koi[] = [];
  private koiTuning: KoiTuning | null = null;
  private koiWorld: KoiWorld = { contains: () => false, others: [], sample: () => null };
  /** Positions of all koi, refreshed before each step so separation sees the same frame for every koi. */
  private readonly koiOthers: { x: number; z: number }[] = [];
  private waters: readonly WaterSurface[] = [];
  /** Per-instance [amplitude, phase] for the body wave (koi only). */
  private wave: THREE.InstancedBufferAttribute | null = null;
  private wagAmp = 0;
  private speed = 1;
  private baseCount = 0;
  private activeCount = 0;
  private readonly matrix = new THREE.Matrix4();
  private readonly position = new THREE.Vector3();
  private readonly quaternion = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private readonly scale = new THREE.Vector3();

  constructor() {
    this.group.name = 'marine life';
  }

  /** Authored fish count (0 when the habitat has no school). */
  get authoredCount(): number {
    return this.baseCount;
  }

  /** Fish instances currently drawn (after the adaptive quality count). */
  get active(): number {
    return this.activeCount;
  }

  /** True when a mesh is allocated (only for habitats that ask for fish). */
  get hasMesh(): boolean {
    return this.mesh !== null;
  }

  /** True when the school swims with the koi model (scene.atmosphere.marine.wander). */
  get swimsAsKoi(): boolean {
    return this.tail !== null && this.koi.length > 0;
  }

  /**
   * Rebuild from the current scene atmosphere + palette + world water rects. Disposes the previous mesh first and
   * allocates nothing unless atmosphere.marine.fish > 0, at least one water rect is large enough for a lane, and the
   * palette resolves at least one colour. Called on every diorama rebuild (scene/tiles/palette/content changes).
   */
  configure(content: Content, lib: MaterialLibrary, waters: readonly WaterSurface[], bodies?: readonly (readonly PondRect[])[], solids: readonly PhysicalCollider[] = []): void {
    this.clear();
    const cfg = content.scene.atmosphere?.marine;
    const fish = Math.max(0, Math.min(MARINE_FISH_MAX, Math.floor(cfg?.fish ?? 0)));
    this.speed = Math.max(0, cfg?.speed ?? 1);
    this.tail = cfg?.wander ? { tailWagRad: cfg.wander.tailWagRad, tailHz: cfg.wander.tailHz, bodyLength: cfg.wander.bodyLength } : null;
    if (fish <= 0 || !waters.length) return;
    const rects = bodies?.length ? null : waters.map((w) => w.rect);
    let lanes = rects
      ? buildFishLanes(rects, fish, content.scene.seed)
      : buildFishLanesForBodies(bodies!, fish, content.scene.seed);
    if (!lanes.length) return;
    const authored = Array.isArray(cfg?.colors) && cfg.colors.length > 0;
    const refs: readonly string[] = authored ? cfg!.colors! : MARINE_DEFAULT_COLORS;
    const palette = lib.content.palette.colors;
    const colors = refs.map((ref, i) => {
      if (ref.startsWith('#')) return new THREE.Color(ref);
      const hit = palette[ref];
      if (hit) return new THREE.Color(hit.hex);
      // Defaults absent from an older palette fall back to pastel hexes; an authored unknown key stays magenta.
      return new THREE.Color(authored ? '#ff00ff' : MARINE_FALLBACK_HEX[i % MARINE_FALLBACK_HEX.length]);
    });
    if (!colors.length) return;

    const koiMode = this.tail !== null;
    if (koiMode) {
      const tail = this.tail!;
      this.waters = waters;
      this.wagAmp = tail.tailWagRad / WAVE_REFERENCE_RAD;
      const tuning: KoiTuning = {
        cruise: KOI_CRUISE_PER_SPEED * this.speed,
        burst: 2 * KOI_CRUISE_PER_SPEED * this.speed,
        accel: KOI_TUNING.accelPerSpeed * this.speed,
        turnRate: KOI_TUNING.turnRate,
        cruiseSeconds: [KOI_TUNING.cruiseSeconds[0], KOI_TUNING.cruiseSeconds[1]],
        sipEvery: [KOI_TUNING.sipEvery[0], KOI_TUNING.sipEvery[1]],
        beatHz: tail.tailHz,
      };
      this.koiTuning = tuning;
      // Koi swim only in open water and keep out of structures: a point must clear every solid prop's footprint by its margin.
      const contains = (x: number, z: number, margin: number) =>
        waters.some((w) => w.contains(x, z, margin)) && !solids.some((c) => insideSolid(c, x, z, margin + 0.02));
      this.koiWorld = {
        contains,
        others: this.koiOthers,
        sample: (rng, margin) => samplePoint(contains, waters, rng, margin),
      };
      const kept: FishLane[] = [];
      const koi: Koi[] = [];
      const length = tail.bodyLength ?? KOI_DEFAULT_LENGTH;
      for (let i = 0; i < lanes.length; i++) {
        // Koi size comes from the authored length; the body centre sits so the flat body fits the 8.5 cm column.
        const size = length / FISH_UNIT_LENGTH;
        const lane: FishLane = { ...lanes[i], size, depth: size * KOI_HALF_HEIGHT + 0.006 };
        const k = spawnKoi(this.koiWorld, new Rng(((content.scene.seed >>> 0) ^ (0x6b6f6900 + i * 7919)) >>> 0), tuning, lane.depth);
        if (!k) continue;
        kept.push(lane);
        koi.push(k);
      }
      if (!koi.length) return;
      lanes = kept;
      this.koi = koi;
      this.koiOthers.length = 0;
      for (const k of koi) this.koiOthers.push({ x: k.x, z: k.z });
    }
    if (!lanes.length) return;

    const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0, transparent: false, depthWrite: true });
    material.name = 'marine-fish';
    if (koiMode) {
      bendMaterial(material);
      // The water is a 94 % transparent surface drawn after opaque objects, which hides anything beneath it. Koi
      // therefore draw in the transparent pass just after the water and read through the surface; lily pads and props
      // above the water still occlude them by depth. Default fish keep the opaque material.
      material.transparent = true;
      material.opacity = KOI_OPACITY;
      material.depthWrite = false;
    }
    const geometry = fishGeometry(koiMode);
    if (koiMode) {
      this.wave = new THREE.InstancedBufferAttribute(new Float32Array(lanes.length * 2), 2);
      this.wave.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute('aWave', this.wave);
    }
    const mesh = new THREE.InstancedMesh(geometry, material, lanes.length);
    mesh.name = koiMode ? 'marine:koi' : 'marine:fish';
    if (koiMode) mesh.renderOrder = KOI_RENDER_ORDER;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    setAoRole(mesh, 'skip');
    for (let i = 0; i < lanes.length; i++) {
      lanes[i].color = i % colors.length;
      mesh.setColorAt(i, colors[lanes[i].color]);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.count = 0;
    mesh.visible = false;
    this.mesh = mesh;
    this.lanes = lanes;
    this.baseCount = lanes.length;
    this.group.add(mesh);
  }

  /**
   * Per presentation frame. Active count = round(authored × clamp(adaptive.effectScale)): High (1) shows all fish,
   * Medium (0.75) roughly three quarters, Low (0.5) roughly half; the effective world overview hides the school.
   * Default fish are a pure function of (lane, world time, authored speed, current wind). Koi advance their steering
   * state by dt (presented frames only, so a hidden window freezes them like the rest of the presentation) and write
   * the position, heading and body wave of each drawn koi.
   */
  update(dt: number, time: number, env: MarineEnv): void {
    const mesh = this.mesh;
    if (!mesh) return;
    const quality = Math.max(0, Math.min(1, env.quality));
    const active = env.overview ? 0 : Math.min(this.baseCount, Math.round(this.baseCount * quality));
    this.activeCount = active;
    mesh.count = active;
    mesh.visible = active > 0;
    if (this.koi.length) {
      this.stepSchool(dt, time, active > 0);
      if (active > 0) this.writeKoi(active);
      return;
    }
    if (active <= 0) return;
    const wind = Math.hypot(env.windX ?? 0, env.windZ ?? 0);
    const liveliness = 1 + Math.min(0.4, wind * 1.2);
    for (let i = 0; i < active; i++) {
      const lane = this.lanes[i];
      const pose = fishPose(lane, time, this.speed, liveliness);
      this.quaternion.setFromEuler(this.euler.set(pose.roll, pose.yaw, 0, 'YXZ'));
      this.matrix.compose(this.position.set(pose.x, pose.y, pose.z), this.quaternion, this.scale.setScalar(lane.size));
      mesh.setMatrixAt(i, this.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  /** Advance every koi one presented step; a sip that reaches the surface rings the water once, while visible. */
  private stepSchool(dt: number, time: number, visible: boolean): void {
    const koi = this.koi;
    const tuning = this.koiTuning;
    if (!tuning) return;
    for (let i = 0; i < koi.length; i++) {
      this.koiOthers[i].x = koi[i].x;
      this.koiOthers[i].z = koi[i].z;
    }
    for (const k of koi) {
      if (!stepKoi(k, dt, this.koiWorld, tuning) || !visible) continue;
      const water = this.waters.find((w) => w.contains(k.x, k.z, 0.1));
      water?.ripple(k.x, k.z, KOI_SIP_RING, time);
    }
  }

  /** Koi matrices: heading from the steering state (nose along the real direction of travel), depth from the sip state. */
  private writeKoi(active: number): void {
    const mesh = this.mesh!;
    const wave = this.wave!;
    for (let i = 0; i < active; i++) {
      const k = this.koi[i];
      const lane = this.lanes[i];
      const surfaceY = this.surfaceAt(k.x, k.z, lane.surfaceY);
      // rotation.y maps local +X (nose) to (cos yaw, 0, -sin yaw); a heading h moves along (cos h, sin h), so yaw = -h.
      this.quaternion.setFromEuler(this.euler.set(0, -k.heading, 0, 'YXZ'));
      this.matrix.compose(this.position.set(k.x, surfaceY - k.depth, k.z), this.quaternion, this.scale.setScalar(lane.size));
      mesh.setMatrixAt(i, this.matrix);
      wave.array[2 * i] = k.amp * this.wagAmp;
      wave.array[2 * i + 1] = k.tailPhase;
    }
    mesh.instanceMatrix.needsUpdate = true;
    wave.needsUpdate = true;
  }

  private surfaceAt(x: number, z: number, fallback: number): number {
    for (const w of this.waters) if (w.contains(x, z, 0)) return w.rect.y;
    return fallback;
  }

  /** Remove and dispose the pooled mesh (keeps the group usable for a later configure). */
  clear(): void {
    this.lanes = [];
    this.koi = [];
    this.koiTuning = null;
    this.koiOthers.length = 0;
    this.waters = [];
    this.wave = null;
    this.wagAmp = 0;
    this.baseCount = 0;
    this.activeCount = 0;
    this.tail = null;
    const mesh = this.mesh;
    if (!mesh) return;
    this.mesh = null;
    this.group.remove(mesh);
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
    mesh.dispose();
  }

  dispose(): void {
    this.clear();
  }
}
