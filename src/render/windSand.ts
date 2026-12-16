/**
 * Wind-driven sand (H06 Sunbloom Desert and later habitats).
 *
 * One small pooled THREE.InstancedMesh of opaque, low-poly rounded warm gold/peach sand grains that skitter close
 * to the ground (3-20 cm above the terrain) inside deterministic lanes inset from the world bounds. The shared world
 * wind vector gives the travel direction and liveliness; the shared gust envelope raises lift and pace. Grains loop
 * along short bounded runs and fade to zero scale at both ends, so nothing pops, respawns outside the world or grows
 * into a fog cloud. Purely visual: no collision, navigation, save fields, POIs, lights or shadows.
 *
 * Cost is opt-in: a scene enables the field through scene.atmosphere.windSand.density > 0. An absent windSand, or
 * density 0, allocates no geometry, material, mesh or draw call. Active grains follow the existing adaptive quality
 * (effectScale x particleScale), thin in the world overview and hide there like the other ambient fields. The pure
 * lane/pose helpers at the top are Three-free maths (only the Rng import) and are covered by tests.
 */
import * as THREE from 'three';
import { Rng } from '../core/rng.ts';
import type { Content } from '../core/schema.ts';
import { setAoRole } from './ao.ts';
import type { MaterialLibrary } from './materials.ts';

/** Most grains a habitat may author (also the pool ceiling and the instance buffer size). */
export const WIND_SAND_MAX = 160;
/** Palette keys used when atmosphere.windSand.color / .accent are omitted. */
export const WIND_SAND_DEFAULT_COLOR = 'sun_dust_gold';
export const WIND_SAND_DEFAULT_ACCENT = 'sun_dust_peach';
/** Warm fallbacks if an older palette lacks the default keys (an authored unknown key still renders magenta). */
export const WIND_SAND_FALLBACK_COLOR = '#e8b25f';
export const WIND_SAND_FALLBACK_ACCENT = '#f4c38a';
/** Clearance envelope above the terrain (m): grains hug the ground, never float up into a dust cloud. */
export const SAND_MIN_HEIGHT = 0.03;
export const SAND_MAX_HEIGHT = 0.2;
/** Direction used only when the shared wind vector is exactly zero (same 60 deg heading as the authored wind). */
const STILL_DIR_X = 0.8660254037844386;
const STILL_DIR_Z = -0.5;
const TAU = Math.PI * 2;
const EDGE_MARGIN = 0.05;
const FORWARD_FRACTION = 0.74;
const LATERAL_FRACTION = 0.2;
/** Triangles of the grain geometry (SphereGeometry(1, 5, 3): 5 top + 10 middle + 5 bottom). */
export const WIND_SAND_TRIANGLES_PER_GRAIN = 20;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const frac = (v: number) => v - Math.floor(v);
const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Axis-aligned world footprint (xz, metres) the sand stays inside. */
export interface SandBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** One deterministic grain lane: a short looping run centred on an anchor inset from the world bounds. Pure data. */
export interface SandLane {
  /** Loop anchor centre (world x, z); the grain stays within `radius` of it. */
  cx: number;
  cz: number;
  /** Terrain top at the anchor (m); the renderer may follow live ground with a callback. */
  groundY: number;
  /** Maximum horizontal reach from the anchor (m). */
  radius: number;
  /** Starting loop phase 0..1. */
  phase: number;
  /** Loops per second at speed 1 and neutral wind. */
  rate: number;
  /** Resting height above terrain (m). */
  clearance: number;
  /** Gust lift amplitude (m). */
  lift: number;
  /** Small vertical breathing amplitude (m). */
  breath: number;
  /** Lateral weave rate (rad/s) and phase. */
  wobbleRate: number;
  wobblePhase: number;
  /** Tumble/rock rate (rad/s) and starting roll. */
  spin: number;
  spinPhase: number;
  /** Grain radius (m) before the authored size multiplier. */
  size: number;
  /** 0 = main gold grain, 1 = lighter peach fleck. */
  color: number;
  /** Per-grain breathing/rock phase (radians). */
  seed: number;
}

export interface SandPoseInput {
  /** Authored speed multiplier (default 1). */
  speed?: number;
  windX?: number;
  windZ?: number;
  /** Shared gust envelope 0..1 (normalised), default 0. */
  gust?: number;
  /** Optional live terrain height (m) at the grain's current xz; falls back to lane.groundY. */
  groundAt?: (x: number, z: number) => number | undefined;
}

export interface SandPose {
  x: number;
  y: number;
  z: number;
  /** rotation.y so the long grain axis follows the wind. */
  yaw: number;
  /** Rock/tumble angles (radians). */
  roll: number;
  pitch: number;
  /** 0..1 breathing + end-fade scale multiplier (zero at the loop ends so respawns never pop). */
  scale: number;
}

/**
 * Pure: lay out up to 160 deterministic lanes inside the world bounds. Each anchor is inset by its own maximum reach
 * (radius + 5 cm), so for any wind direction a grain's whole looping run stays inside the bounds. When groundAt /
 * landAt are supplied, anchors are accepted only where terrain height exists and the centre plus the outer rim sample
 * dry land; tiny bounds or fully rejected lanes simply yield no grain. Seeded only from (seed, count) via shared Rng.
 */
export function buildSandLanes(
  bounds: SandBounds,
  count: number,
  seed = 0,
  groundAt?: (x: number, z: number) => number | undefined,
  landAt?: (x: number, z: number) => boolean,
): SandLane[] {
  const n = Math.max(0, Math.min(WIND_SAND_MAX, Math.floor(Number.isFinite(count) ? count : 0)));
  const minX = Math.min(bounds.minX, bounds.maxX), maxX = Math.max(bounds.minX, bounds.maxX);
  const minZ = Math.min(bounds.minZ, bounds.maxZ), maxZ = Math.max(bounds.minZ, bounds.maxZ);
  const width = maxX - minX, depth = maxZ - minZ;
  if (n <= 0 || !Number.isFinite(width) || !Number.isFinite(depth)) return [];
  const maxRadius = Math.min(width, depth) / 2 - EDGE_MARGIN;
  if (maxRadius <= 0.06) return [];
  const rng = new Rng(((seed >>> 0) ^ 0x73616e64) >>> 0); // 'sand' salt keeps grains independent of tile scatter
  const lanes: SandLane[] = [];
  const rim = Math.SQRT1_2;
  const landOk = (x: number, z: number, r: number): boolean => {
    if (!landAt) return true;
    return landAt(x, z)
      && landAt(x + r, z) && landAt(x - r, z) && landAt(x, z + r) && landAt(x, z - r)
      && landAt(x + r * rim, z + r * rim) && landAt(x - r * rim, z + r * rim)
      && landAt(x + r * rim, z - r * rim) && landAt(x - r * rim, z - r * rim);
  };
  for (let i = 0; i < n; i++) {
    const radius = Math.min(rng.range(0.26, 0.62), maxRadius);
    const phase = rng.next();
    const rate = rng.range(0.18, 0.4);
    const clearance = rng.range(0.04, 0.105);
    const lift = rng.range(0.022, 0.05);
    const breath = rng.range(0.004, 0.01);
    const wobbleRate = rng.range(0.9, 1.9);
    const wobblePhase = rng.range(0, TAU);
    const spin = rng.range(0.35, 0.95);
    const spinPhase = rng.range(0, TAU);
    const size = rng.range(0.011, 0.027);
    const color = rng.next() < 0.7 ? 0 : 1;
    const seedPhase = rng.range(0, TAU);
    const spanX = width - 2 * (radius + EDGE_MARGIN);
    const spanZ = depth - 2 * (radius + EDGE_MARGIN);
    if (spanX < -1e-9 || spanZ < -1e-9) continue;
    let chosen: SandLane | null = null;
    for (let attempt = 0; attempt < 6 && !chosen; attempt++) {
      const cx = minX + radius + EDGE_MARGIN + rng.next() * Math.max(0, spanX);
      const cz = minZ + radius + EDGE_MARGIN + rng.next() * Math.max(0, spanZ);
      if (!landOk(cx, cz, radius)) continue;
      const ground = groundAt ? groundAt(cx, cz) : 0;
      if (ground === undefined || !Number.isFinite(ground)) continue;
      chosen = { cx, cz, groundY: ground, radius, phase, rate, clearance, lift, breath, wobbleRate, wobblePhase, spin, spinPhase, size, color, seed: seedPhase };
    }
    if (chosen) lanes.push(chosen);
  }
  return lanes;
}

/**
 * Pure: pose of one grain at world time `time`. The grain loops along the normalised shared wind direction
 * (fallback fixed heading only when the wind vector is exactly zero). Horizontal speed scales with the authored
 * speed, the horizontal wind magnitude and the gust envelope; gusts also raise lift. Position stays within
 * lane.radius of the anchor, so the build-time inset keeps every pose inside the world bounds. Height above terrain
 * is clamped to [SAND_MIN_HEIGHT, SAND_MAX_HEIGHT] (3-20 cm). `scale` fades to 0 at both loop ends.
 */
export function sandPose(lane: SandLane, time: number, env: SandPoseInput = {}): SandPose {
  const speed = Math.max(0, env.speed ?? 1);
  const windX = env.windX ?? 0, windZ = env.windZ ?? 0;
  const wind = Math.hypot(windX, windZ);
  let dirX = STILL_DIR_X, dirZ = STILL_DIR_Z;
  if (wind > 1e-4 && Number.isFinite(wind)) {
    dirX = windX / wind;
    dirZ = windZ / wind;
  }
  const gustRaw = env.gust ?? 0;
  const gust = clamp(Number.isFinite(gustRaw) ? gustRaw : 0, 0, 1);
  const pace = speed
    * clamp(0.55 + (Number.isFinite(wind) ? wind : 0) * 1.9, 0.55, 1.35)
    * (1 + 0.4 * gust);
  const u = frac(lane.phase + time * lane.rate * pace);
  const envelope = smoothstep(0, 0.16, u) * (1 - smoothstep(0.84, 1, u));
  const forward = (2 * u - 1) * lane.radius * FORWARD_FRACTION;
  const weave = Math.sin(time * lane.wobbleRate * pace + lane.wobblePhase);
  const lateral = Math.sin(u * TAU) * lane.radius * LATERAL_FRACTION * (0.7 + 0.3 * weave);
  const x = lane.cx + dirX * forward - dirZ * lateral;
  const z = lane.cz + dirZ * forward + dirX * lateral;
  const ground = env.groundAt?.(x, z) ?? lane.groundY;
  const breath = Math.sin(time * 1.7 * pace + lane.seed);
  const lift = lane.lift * (0.2 + 0.8 * gust) * (0.45 + 0.55 * envelope) + lane.breath * breath * 0.5;
  const height = clamp(lane.clearance + lift, SAND_MIN_HEIGHT, SAND_MAX_HEIGHT);
  return {
    x,
    y: ground + height,
    z,
    yaw: Math.atan2(-dirZ, dirX) + 0.55 * Math.sin(time * lane.wobbleRate * 0.7 * pace + lane.wobblePhase),
    roll: lane.spinPhase + time * lane.spin * pace,
    pitch: 0.35 * Math.sin(time * lane.wobbleRate * 1.3 * pace + lane.seed),
    scale: envelope * (1 + 0.12 * Math.sin(time * 2.3 * pace + lane.seed * 1.7)),
  };
}

/** Unit low-poly rounded grain with a soft flattened profile: 5x3 sphere segments = 20 triangles, opaque. */
function grainGeometry(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 5, 3);
  g.deleteAttribute('uv');
  g.scale(0.95, 0.52, 0.74);
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

export interface WindSandEnv {
  /** Existing adaptive quality scalar (world.adaptive.effectScale): 1 High, 0.75 Medium, 0.5 Low, lower in overview. */
  quality: number;
  /** Existing adaptive particle budget (world.adaptive.particleScale); omitted = 1. */
  particleScale?: number;
  /** Effective world overview: tiny grains are sub-pixel and heavy ambient hides, exactly like the fish school. */
  overview: boolean;
  windX?: number;
  windZ?: number;
  /** Shared gust envelope 0..1 (ws.gust from core/wind.ts). */
  gust?: number;
  /** Live terrain height (m) at xz; lets grains follow the ground along their run. */
  groundAt?: (x: number, z: number) => number | undefined;
}

/**
 * Owns the optional wind-driven sand field: one group, at most one InstancedMesh (created only when density > 0 and at
 * least one lane fits inside dry-land world bounds). Every method is safe when the field is empty, which is every
 * scene without atmosphere.windSand.density > 0.
 */
export class WindSand {
  readonly group = new THREE.Group();
  private mesh: THREE.InstancedMesh | null = null;
  private lanes: SandLane[] = [];
  private speed = 1;
  private size = 1;
  private baseCount = 0;
  private activeCount = 0;
  private readonly matrix = new THREE.Matrix4();
  private readonly position = new THREE.Vector3();
  private readonly quaternion = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private readonly scale = new THREE.Vector3();

  constructor() {
    this.group.name = 'wind-driven sand';
  }

  /** Authored grain count (0 when the habitat has no wind sand). */
  get authoredCount(): number {
    return this.baseCount;
  }

  /** Grain instances currently drawn (after the adaptive quality budget and overview hide). */
  get active(): number {
    return this.activeCount;
  }

  /** True when a mesh is allocated (only for habitats that ask for wind sand). */
  get hasMesh(): boolean {
    return this.mesh !== null;
  }

  /**
   * Rebuild from the current scene atmosphere + palette + world xz bounds. Disposes any previous mesh first and
   * allocates nothing unless atmosphere.windSand.density > 0, a lane fits in bounds, and the palette resolves colours.
   * Called on every diorama rebuild (scene/tiles/palette/content changes). groundAt/landAt are optional build-time
   * world queries; lanes hugging water or undefined terrain are skipped.
   */
  configure(
    content: Content,
    lib: MaterialLibrary,
    bounds: SandBounds,
    groundAt?: (x: number, z: number) => number | undefined,
    landAt?: (x: number, z: number) => boolean,
  ): void {
    this.clear();
    const cfg = content.scene.atmosphere?.windSand;
    const density = Math.max(0, Math.min(WIND_SAND_MAX, Math.floor(cfg?.density ?? 0)));
    this.speed = cfg?.speed !== undefined && Number.isFinite(cfg.speed) ? clamp(cfg.speed, 0.2, 3) : 1;
    this.size = cfg?.size !== undefined && Number.isFinite(cfg.size) ? clamp(cfg.size, 0.4, 2) : 1;
    if (density <= 0) return;
    const lanes = buildSandLanes(bounds, density, content.scene.seed, groundAt, landAt);
    if (!lanes.length) return;
    const palette = lib.content.palette.colors;
    const resolve = (ref: string | undefined, fallbackRef: string, fallbackHex: string): THREE.Color => {
      const key = ref ?? fallbackRef;
      if (key.startsWith('#')) return new THREE.Color(key);
      const hit = palette[key];
      if (hit) return new THREE.Color(hit.hex);
      // Defaults absent from an older palette fall back to warm hexes; an authored unknown key stays magenta.
      return new THREE.Color(ref === undefined ? fallbackHex : '#ff00ff');
    };
    const colors = [
      resolve(cfg?.color, WIND_SAND_DEFAULT_COLOR, WIND_SAND_FALLBACK_COLOR),
      resolve(cfg?.accent, WIND_SAND_DEFAULT_ACCENT, WIND_SAND_FALLBACK_ACCENT),
    ];
    const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0, transparent: false, depthWrite: true });
    material.name = 'wind-sand';
    const mesh = new THREE.InstancedMesh(grainGeometry(), material, lanes.length);
    mesh.name = 'windSand:grains';
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    setAoRole(mesh, 'skip');
    for (let i = 0; i < lanes.length; i++) {
      lanes[i].color = clamp(lanes[i].color, 0, colors.length - 1);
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
   * Per presentation frame. Active count = round(authored x clamp(effectScale) x clamp(particleScale)); the effective
   * world overview hides the whole field. Every pose is a pure function of (lane, world time, authored speed, shared
   * wind + gust, live ground height): no accumulated state, so the same tick inputs always produce the same matrices.
   */
  update(dt: number, time: number, env: WindSandEnv): void {
    const mesh = this.mesh;
    if (!mesh) return;
    const quality = clamp(Number.isFinite(env.quality) ? env.quality : 0, 0, 1);
    const particles = env.particleScale === undefined ? 1 : clamp(Number.isFinite(env.particleScale) ? env.particleScale : 0, 0, 1);
    const active = env.overview ? 0 : Math.min(this.baseCount, Math.round(this.baseCount * quality * particles));
    this.activeCount = active;
    mesh.count = active;
    mesh.visible = active > 0;
    if (active <= 0) return;
    for (let i = 0; i < active; i++) {
      const lane = this.lanes[i];
      const pose = sandPose(lane, time, {
        speed: this.speed,
        windX: env.windX,
        windZ: env.windZ,
        gust: env.gust,
        groundAt: env.groundAt,
      });
      this.quaternion.setFromEuler(this.euler.set(pose.pitch, pose.yaw, pose.roll, 'YXZ'));
      this.matrix.compose(
        this.position.set(pose.x, pose.y, pose.z),
        this.quaternion,
        this.scale.setScalar(lane.size * this.size * pose.scale),
      );
      mesh.setMatrixAt(i, this.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  /** Remove and dispose the pooled mesh (keeps the group usable for a later configure). */
  clear(): void {
    this.lanes = [];
    this.baseCount = 0;
    this.activeCount = 0;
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
