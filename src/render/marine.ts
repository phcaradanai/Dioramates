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
}

export interface FishPose {
  x: number;
  y: number;
  z: number;
  /** rotation.y so the local +X nose points along the swimming direction. */
  yaw: number;
  /** Gentle roll about the forward axis (radians). */
  roll: number;
}

/**
 * Pure: lay out up to 24 fish over the given open-water rects. Fish are spread round-robin across the usable waters;
 * every lane is seeded only from (seed, count) through the shared Rng, so the same scene always produces the same
 * school. Ellipses and their centre offsets stay inside the rect minus SWIM_MARGIN, and size/depth keep the body
 * between the water surface and the pond bed (0.085 m column). Rects too small for a lane are skipped.
 */
export function buildFishLanes(rects: readonly PondRect[], count: number, seed = 0): FishLane[] {
  const n = Math.max(0, Math.min(MARINE_FISH_MAX, Math.floor(count)));
  const usable = rects.filter((r) => r.hx > SWIM_MARGIN + 0.05 && r.hz > SWIM_MARGIN + 0.05);
  if (!n || !usable.length) return [];
  const rng = new Rng(((seed >>> 0) ^ 0x6d617269) >>> 0); // 'mari' salt keeps fish independent of tile scatter
  const lanes: FishLane[] = [];
  for (let i = 0; i < n; i++) {
    const r = usable[i % usable.length];
    const availX = r.hx - SWIM_MARGIN, availZ = r.hz - SWIM_MARGIN;
    const ax = availX * rng.range(0.42, 0.78);
    const az = availZ * rng.range(0.42, 0.78);
    // The orbit centre only drifts in the room the orbit radius leaves over, so |x - rect.cx| <= availX always holds.
    const cx = r.cx + rng.range(-0.8, 0.8) * (availX - ax);
    const cz = r.cz + rng.range(-0.8, 0.8) * (availZ - az);
    const phase = rng.range(0, Math.PI * 2);
    const dir: 1 | -1 = rng.next() < 0.5 ? -1 : 1;
    const omega = rng.range(0.26, 0.42);
    const size = rng.range(FISH_MIN_SIZE, FISH_MAX_SIZE);
    const bob = rng.range(0, Math.PI * 2);
    // Body centre depth: half the body height (tail spans the same radius) + a small surface clearance + per-fish spread.
    const depth = size * BODY_HALF_HEIGHT + 0.010 + rng.range(0, 0.006);
    lanes.push({ cx, cz, ax, az, surfaceY: r.y, phase, dir, omega, size, bob, depth, color: i % MARINE_DEFAULT_COLORS.length });
  }
  return lanes;
}

/**
 * Pure: position/orientation of one fish at world time `time`. A gentle constant-speed ellipse (omega scaled by the
 * authored speed and the smoothed wind liveliness), with a small yaw wiggle, a 3 mm bob and a slight roll. The lane's
 * size/depth bounds guarantee y stays inside the water column: top >= surfaceY - depth + halfHeight + bob... below the
 * surface, and bottom <= surfaceY - WATER_COLUMN (the pond bed top).
 */
export function fishPose(fish: FishLane, time: number, speed = 1, liveliness = 1): FishPose {
  const pace = Math.max(0, speed) * Math.max(0, liveliness);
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
  };
}

/** Unit fish silhouette: plump ellipsoid body + 4-sided tapered tail, merged. About 50 triangles, opaque. */
function fishGeometry(): THREE.BufferGeometry {
  const body = new THREE.SphereGeometry(1, 6, 4);
  body.scale(0.5, BODY_HALF_HEIGHT, 0.16);
  body.deleteAttribute('uv');
  const tail = new THREE.ConeGeometry(0.24, 0.44, 4, 1);
  // Cone apex (+Y) -> -X (rear), squashed in Z into a flat fin, base tucked inside the rear of the body.
  tail.rotateZ(Math.PI / 2);
  tail.scale(1, 1, 0.22);
  tail.translate(-0.5, 0, 0);
  tail.deleteAttribute('uv');
  const bodyFlat = body.toNonIndexed();
  const tailFlat = tail.toNonIndexed();
  body.dispose();
  tail.dispose();
  const merged = mergeGeometries([bodyFlat, tailFlat], false);
  bodyFlat.dispose();
  tailFlat.dispose();
  if (!merged) throw new Error('marine: fish geometry merge failed');
  merged.computeBoundingSphere();
  merged.computeBoundingBox();
  return merged;
}

export interface MarineEnv {
  /** Existing adaptive quality scalar (world.adaptive.effectScale): 1 High, 0.75 Medium, 0.5 Low, lower in overview. */
  quality: number;
  /** Effective world overview: fish pixels are sub-pixel there, so the whole school hides. */
  overview: boolean;
  windX?: number;
  windZ?: number;
}

/**
 * Owns the optional school: one group, at most one InstancedMesh (created only when fish > 0 and a swim lane exists).
 * All methods are safe when the school is empty, which is every scene without atmosphere.marine.fish.
 */
export class MarineLife {
  readonly group = new THREE.Group();
  private mesh: THREE.InstancedMesh | null = null;
  private lanes: FishLane[] = [];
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

  /**
   * Rebuild from the current scene atmosphere + palette + world water rects. Disposes the previous mesh first and
   * allocates nothing unless atmosphere.marine.fish > 0, at least one water rect is large enough for a lane, and the
   * palette resolves at least one colour. Called on every diorama rebuild (scene/tiles/palette/content changes).
   */
  configure(content: Content, lib: MaterialLibrary, waters: readonly WaterSurface[]): void {
    this.clear();
    const cfg = content.scene.atmosphere?.marine;
    const fish = Math.max(0, Math.min(MARINE_FISH_MAX, Math.floor(cfg?.fish ?? 0)));
    this.speed = Math.max(0, cfg?.speed ?? 1);
    if (fish <= 0 || !waters.length) return;
    const lanes = buildFishLanes(waters.map((w) => w.rect), fish, content.scene.seed);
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
    const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0, transparent: false, depthWrite: true });
    material.name = 'marine-fish';
    const mesh = new THREE.InstancedMesh(fishGeometry(), material, lanes.length);
    mesh.name = 'marine:fish';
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
   * The pose is a pure function of (lane, world time, authored speed, current wind): no accumulated state, so the same
   * tick inputs always produce the same matrices. Wind raises the swim cadence a little (at most +40 %) so a gusty
   * lagoon feels livelier; dt is accepted for the shared per-frame update signature and never has to be replayed.
   */
  update(dt: number, time: number, env: MarineEnv): void {
    const mesh = this.mesh;
    if (!mesh) return;
    const quality = Math.max(0, Math.min(1, env.quality));
    const active = env.overview ? 0 : Math.min(this.baseCount, Math.round(this.baseCount * quality));
    this.activeCount = active;
    mesh.count = active;
    mesh.visible = active > 0;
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
