/**
 * Hearth ambient field (H05 Frostveil Village).
 *
 * Authored hearth models are static stone rings/logs; this shared renderer adds the living fire on top: low-poly
 * unlit flame tongues, pooled rising embers, subtle translucent smoke and one soft warm PointLight per placed object
 * carrying ObjectDef.hearth. Everything is visual only (no collision, navigation, rewards or save state). One
 * HearthField owns a single scene group; PocketWorld configures it from props after a rebuild, updates it only on
 * presented frames and hides the group during silhouette renders. Embers and smoke are instanced (one draw call each)
 * and adaptive quality only thins those pools: the authored flame count and the hearth light stay intact.
 */
import * as THREE from 'three';
import { Rng, clamp } from '../core/rng.ts';

/** Palette keys used by PocketWorld when resolving the hearth look (fallback hexes keep older palettes magenta-free). */
export const HEARTH_FALLBACK = { orange: '#ff9955', gold: '#ffd173', red: '#f47d67', smoke: '#aab9ce' } as const;
/** Runtime flame base is the authored hearth.height plus this lift, multiplied by the placement scale. */
export const HEARTH_ANCHOR_OFFSET = 0.12;
/** Point-light envelope: still visible by day, warmer/stronger at night. Intensity = authored intensity x (day + night x night). */
export const HEARTH_LIGHT = { day: 0.45, night: 1.45, decay: 2 } as const;

export interface HearthSpec {
  intensity: number;
  radius: number;
  height: number;
  flames: number;
  embers: number;
  smoke: number;
}

export interface HearthPlacement {
  key: string;
  /** World position of the prop origin (ground contact), as resolved for the prop group. */
  pos: readonly [number, number, number];
  scale: number;
  yaw?: number;
  def: HearthSpec;
}

export interface HearthColors {
  orange: THREE.Color;
  gold: THREE.Color;
  red: THREE.Color;
  smoke: THREE.Color;
}

export interface HearthEnv {
  windX: number;
  windZ: number;
  /** 0..1 world night factor from the shared lighting state. */
  night: number;
  /** Adaptive presentation budget (0..1): flame count is never reduced, embers/smoke thin with effect x particle scale. */
  effectScale: number;
  particleScale: number;
}

export interface HearthCounts {
  hearths: number;
  lights: number;
  flames: number;
  embers: number;
  smoke: number;
}

/** World-space anchor of the hearth effect: local [0, height + 0.12, 0] scaled by the placement scale. */
export function hearthAnchor(pos: readonly [number, number, number], scale: number, height: number): [number, number, number] {
  const s = Number.isFinite(scale) && scale > 0 ? scale : 1;
  return [pos[0], pos[1] + (Math.max(0, height) + HEARTH_ANCHOR_OFFSET) * s, pos[2]];
}

export function hearthLightStrength(intensity: number, night: number): number {
  const i = clamp(Number.isFinite(intensity) ? intensity : 0, 0, 2);
  return i * (HEARTH_LIGHT.day + HEARTH_LIGHT.night * clamp(Number.isFinite(night) ? night : 0, 0, 1));
}

/** Soft reach of the hearth light in metres (authored radius, scaled with the placed prop). */
export function hearthLightReach(radius: number, scale = 1): number {
  const r = clamp(Number.isFinite(radius) ? radius : 1.2, 0.2, 3);
  return r * (Number.isFinite(scale) && scale > 0 ? scale : 1);
}

export interface HearthBudget { flames: number; embers: number; smoke: number; }

/** Adaptive pool sizes: flames keep the authored identity count; embers and smoke thin with effectScale x particleScale. */
export function hearthBudget(def: Pick<HearthSpec, 'flames' | 'embers' | 'smoke'>, effectScale = 1, particleScale = 1): HearthBudget {
  const flames = clamp(Math.round(def.flames), 0, 5);
  const q = clamp(Number.isFinite(effectScale) ? effectScale : 1, 0, 1) * clamp(Number.isFinite(particleScale) ? particleScale : 1, 0, 1);
  const thin = (authored: number, max: number) => {
    const count = clamp(Math.round(authored), 0, max);
    if (count === 0 || q <= 0) return 0;
    return Math.max(1, Math.min(count, Math.round(count * q)));
  };
  return { flames, embers: thin(def.embers, 24), smoke: thin(def.smoke, 8) };
}

// ── internal pool shapes ────────────────────────────────────────────────────────────────────────────────────────

interface FlameSlot { x: number; z: number; width: number; height: number; phase: number; speed: number; color: number; }
interface EmberSlot { life: number; phase: number; angle: number; radius: number; rise: number; size: number; swirl: number; swirlRate: number; stretch: number; color: number; }
interface SmokeSlot { life: number; phase: number; angle: number; radius: number; rise: number; size: number; drift: number; swirl: number; swirlRate: number; spin: number; turn: number; }

interface HearthUnit {
  key: string;
  scale: number;
  def: HearthSpec;
  root: THREE.Group;
  light: THREE.PointLight;
  flames: THREE.InstancedMesh | null;
  embers: THREE.InstancedMesh | null;
  smoke: THREE.InstancedMesh | null;
  flameSlots: FlameSlot[];
  emberSlots: EmberSlot[];
  smokeSlots: SmokeSlot[];
  seed: number;
}

/** Up to five layered tongues: 0 gold core, 1 orange flank, 2 coral-red flank, then two smaller back tongues. */
const FLAME_LAYOUT: readonly { x: number; z: number; width: number; height: number; color: number }[] = [
  { x: 0.0, z: 0.0, width: 0.074, height: 0.255, color: 0 },
  { x: -0.094, z: 0.026, width: 0.060, height: 0.194, color: 1 },
  { x: 0.092, z: -0.022, width: 0.062, height: 0.204, color: 2 },
  { x: -0.046, z: -0.07, width: 0.048, height: 0.150, color: 1 },
  { x: 0.056, z: 0.072, width: 0.046, height: 0.145, color: 2 },
];

/** Low-poly teardrop (8 sides, 95 triangles incl. caps) in unit space: y 0..1, radius ~1, gently curled +X near the tip. */
function makeFlameGeometry(): THREE.BufferGeometry {
  const radial = 8;
  const profile: readonly [number, number][] = [[0, 0.24], [0.10, 0.68], [0.26, 1.0], [0.46, 0.92], [0.66, 0.68], [0.84, 0.40], [0.94, 0.17]];
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const bend = (y: number) => 0.14 * y * y;
  const shade = (t: number): [number, number, number] => [1.0 - 0.10 * t, 0.97 - 0.34 * t, 0.86 - 0.42 * t];
  const push = (x: number, y: number, z: number, t: number) => {
    pos.push(x, y, z);
    const c = shade(t);
    col.push(c[0], c[1], c[2]);
  };
  for (const [y, r] of profile) {
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      push(Math.cos(a) * r + bend(y), y, Math.sin(a) * r, y);
    }
  }
  for (let i = 0; i < profile.length - 1; i++) {
    const a = i * radial, b = (i + 1) * radial;
    for (let j = 0; j < radial; j++) {
      const j1 = (j + 1) % radial;
      idx.push(a + j, a + j1, b + j, a + j1, b + j1, b + j);
    }
  }
  // bottom cap (slightly rounded root) and soft pointed tip
  const bottom = pos.length / 3;
  push(bend(0), 0, 0, 0);
  for (let j = 0; j < radial; j++) idx.push(bottom, j, (j + 1) % radial);
  const apex = pos.length / 3;
  const last = (profile.length - 1) * radial;
  push(bend(1), 1, 0, 1);
  for (let j = 0; j < radial; j++) idx.push(last + j, last + ((j + 1) % radial), apex);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

function plainSphere(detail: number): THREE.BufferGeometry {
  const g = detail === 0 ? new THREE.SphereGeometry(1, 6, 4) : new THREE.SphereGeometry(1, 7, 5);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  return g;
}

const tmpPos = new THREE.Vector3();
const tmpQuat = new THREE.Quaternion();
const tmpScale = new THREE.Vector3();
const tmpMat = new THREE.Matrix4();
const tmpEuler = new THREE.Euler();

function resolveColors(input?: Partial<HearthColors>): HearthColors {
  const pick = (c: THREE.Color | undefined, fallback: string) => (c ? c.clone() : new THREE.Color(fallback));
  return {
    orange: pick(input?.orange, HEARTH_FALLBACK.orange),
    gold: pick(input?.gold, HEARTH_FALLBACK.gold),
    red: pick(input?.red, HEARTH_FALLBACK.red),
    smoke: pick(input?.smoke, HEARTH_FALLBACK.smoke),
  };
}

export class HearthField {
  /** Single world group added to PocketWorld's scene; empty (no meshes, no lights) when no prop has a hearth. */
  readonly group = new THREE.Group();
  private units: HearthUnit[] = [];

  constructor() {
    this.group.name = 'hearth';
  }

  get hearthCount(): number { return this.units.length; }

  /** Active pool sizes after adaptive thinning (what the next render actually draws). */
  get activeCounts(): HearthCounts {
    let flames = 0, embers = 0, smoke = 0;
    for (const u of this.units) {
      flames += u.flames?.count ?? 0;
      embers += u.embers?.count ?? 0;
      smoke += u.smoke?.count ?? 0;
    }
    return { hearths: this.units.length, lights: this.units.length, flames, embers, smoke };
  }

  /** Rebuild every hearth effect from the placed props; disposes the previous field's geometry and materials first. */
  configure(placements: readonly HearthPlacement[], input?: Partial<HearthColors>): void {
    this.dispose();
    const colors = resolveColors(input);
    for (const placement of placements) {
      const unit = this.buildUnit(placement, colors);
      this.units.push(unit);
      this.group.add(unit.root);
    }
    // Establish a valid first pose (identity quality, day light); the world refreshes night/wind on its first presented tick.
    this.update(0, 0, { windX: 0, windZ: 0, night: 0, effectScale: 1, particleScale: 1 });
  }

  private buildUnit(p: HearthPlacement, colors: HearthColors): HearthUnit {
    const rng = new Rng('hearth:' + p.key);
    const seed = rng.next();
    const scale = Number.isFinite(p.scale) && p.scale > 0 ? p.scale : 1;
    const def: HearthSpec = {
      intensity: clamp(p.def.intensity, 0, 2),
      radius: clamp(p.def.radius, 0.2, 3),
      height: clamp(p.def.height, 0, 0.6),
      flames: clamp(Math.round(p.def.flames), 0, 5),
      embers: clamp(Math.round(p.def.embers), 0, 24),
      smoke: clamp(Math.round(p.def.smoke), 0, 8),
    };
    const root = new THREE.Group();
    root.name = 'hearth:' + p.key;
    root.position.set(...hearthAnchor(p.pos, scale, def.height));
    root.userData = { kind: 'hearth', key: p.key };
    const palette = [colors.gold, colors.orange, colors.red];

    // Flames: unlit vertex-coloured teardrops tinted per instance from the frost_ember_* palette.
    const flameSlots: FlameSlot[] = [];
    let flames: THREE.InstancedMesh | null = null;
    if (def.flames > 0) {
      for (let i = 0; i < def.flames; i++) {
        const L = FLAME_LAYOUT[i];
        flameSlots.push({ x: L.x, z: L.z, width: L.width, height: L.height, color: L.color, phase: rng.range(0, Math.PI * 2), speed: rng.range(0.9, 1.12) });
      }
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide, toneMapped: false });
      mat.name = 'hearth-flame';
      flames = new THREE.InstancedMesh(makeFlameGeometry(), mat, flameSlots.length);
      flames.name = 'hearth:flames';
      flames.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      flames.frustumCulled = false;
      flames.castShadow = false;
      flames.receiveShadow = false;
      for (let i = 0; i < flameSlots.length; i++) flames.setColorAt(i, palette[flameSlots[i].color]);
      if (flames.instanceColor) flames.instanceColor.needsUpdate = true;
      root.add(flames);
    }

    // Embers: pooled small bright teardrops; each slot re-spawns on its own deterministic cycle with wind drift + swirl.
    const emberSlots: EmberSlot[] = [];
    let embers: THREE.InstancedMesh | null = null;
    if (def.embers > 0) {
      for (let i = 0; i < def.embers; i++) {
        emberSlots.push({
          life: rng.range(1.5, 2.6),
          phase: (i + rng.next() * 0.85) / def.embers,
          angle: rng.range(0, Math.PI * 2),
          radius: rng.range(0.018, 0.085),
          rise: rng.range(0.24, 0.44),
          size: rng.range(0.0085, 0.0145),
          swirl: rng.range(0.018, 0.05),
          swirlRate: rng.range(1.1, 2.6),
          stretch: rng.range(1.2, 1.55),
          color: [0, 1, 1, 2, 0][i % 5],
        });
      }
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
      mat.name = 'hearth-ember';
      embers = new THREE.InstancedMesh(plainSphere(0), mat, emberSlots.length);
      embers.name = 'hearth:embers';
      embers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      embers.frustumCulled = false;
      embers.castShadow = false;
      embers.receiveShadow = false;
      for (let i = 0; i < emberSlots.length; i++) embers.setColorAt(i, palette[emberSlots[i].color]);
      if (embers.instanceColor) embers.instanceColor.needsUpdate = true;
      root.add(embers);
    }

    // Smoke: a few soft translucent puffs growing/drifting upward and fading via scale.
    const smokeSlots: SmokeSlot[] = [];
    let smoke: THREE.InstancedMesh | null = null;
    if (def.smoke > 0) {
      for (let i = 0; i < def.smoke; i++) {
        smokeSlots.push({
          life: rng.range(2.6, 4.0),
          phase: (i + rng.next() * 0.8) / def.smoke,
          angle: rng.range(0, Math.PI * 2),
          radius: rng.range(0.02, 0.065),
          rise: rng.range(0.14, 0.21),
          size: rng.range(0.052, 0.082),
          drift: rng.range(0.28, 0.42),
          swirl: rng.range(0.025, 0.065),
          swirlRate: rng.range(0.7, 1.4),
          spin: rng.range(-0.45, 0.45),
          turn: rng.range(0.6, 1.4),
        });
      }
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.19, depthWrite: false, toneMapped: false });
      mat.name = 'hearth-smoke';
      smoke = new THREE.InstancedMesh(plainSphere(1), mat, smokeSlots.length);
      smoke.name = 'hearth:smoke';
      smoke.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      smoke.frustumCulled = false;
      smoke.castShadow = false;
      smoke.receiveShadow = false;
      smoke.renderOrder = 4;
      const tint = new THREE.Color();
      for (let i = 0; i < smokeSlots.length; i++) {
        tint.copy(colors.smoke).multiplyScalar(rng.range(0.84, 1.05));
        smoke.setColorAt(i, tint);
      }
      if (smoke.instanceColor) smoke.instanceColor.needsUpdate = true;
      root.add(smoke);
    }

    // Exactly one shared, shadowless warm light per hearth, visible day and night (intensity follows night below).
    const light = new THREE.PointLight(colors.orange, 0, hearthLightReach(def.radius, scale), HEARTH_LIGHT.decay);
    light.name = 'hearth:light';
    light.castShadow = false;
    light.position.set(0, 0.10 * scale, 0);
    light.userData = { kind: 'hearth-light', key: p.key };
    root.add(light);

    return { key: p.key, scale, def, root, light, flames, embers, smoke, flameSlots, emberSlots, smokeSlots, seed };
  }

  /** Per presented frame: animate flames, cycle embers/smoke, apply wind and adapt pool counts + light to night. */
  update(_dt: number, time: number, env: HearthEnv): void {
    const t = Number.isFinite(time) ? time : 0;
    const windX = clamp(Number.isFinite(env.windX) ? env.windX : 0, -1.5, 1.5);
    const windZ = clamp(Number.isFinite(env.windZ) ? env.windZ : 0, -1.5, 1.5);
    const night = clamp(Number.isFinite(env.night) ? env.night : 0, 0, 1);
    for (const u of this.units) {
      const s = u.scale;
      const budget = hearthBudget(u.def, env.effectScale, env.particleScale);
      u.light.intensity = hearthLightStrength(u.def.intensity, night);

      if (u.flames) {
        const count = Math.min(budget.flames, u.flameSlots.length);
        for (let i = 0; i < count; i++) {
          const f = u.flameSlots[i];
          const ph = f.phase + u.seed;
          const w1 = Math.sin(t * 1.9 * f.speed + ph);
          const w2 = Math.sin(t * 3.3 * f.speed + ph * 1.7);
          const swayX = (w1 * 0.032 + w2 * 0.012) * s;
          const swayZ = (Math.cos(t * 1.55 * f.speed + ph * 0.8) * 0.026 + Math.sin(t * 2.7 * f.speed + ph * 0.6) * 0.010) * s;
          const breathe = 1 + Math.sin(t * 3.6 * f.speed + ph * 1.3) * 0.075 + Math.sin(t * 5.7 * f.speed + ph * 0.5) * 0.03;
          const widen = 1 + Math.sin(t * 2.9 * f.speed + ph * 0.9) * 0.05;
          tmpPos.set(f.x * s + swayX, Math.sin(t * 2.5 * f.speed + ph) * 0.006 * s, f.z * s + swayZ);
          tmpQuat.setFromEuler(tmpEuler.set(w1 * 0.055, t * 0.20 * f.speed + ph, -w2 * 0.065, 'YXZ'));
          const w = f.width * s * widen;
          tmpScale.set(w, f.height * s * breathe, w * 0.84);
          tmpMat.compose(tmpPos, tmpQuat, tmpScale);
          u.flames.setMatrixAt(i, tmpMat);
        }
        u.flames.count = count;
        u.flames.visible = count > 0;
        u.flames.instanceMatrix.needsUpdate = true;
      }

      if (u.embers) {
        const count = Math.min(budget.embers, u.emberSlots.length);
        for (let i = 0; i < count; i++) {
          const e = u.emberSlots[i];
          const cycle = t / e.life + e.phase + u.seed;
          const turn = Math.floor(cycle);
          const k = cycle - turn;
          const age = k * e.life;
          const jitter = Math.sin(turn * 12.9898 + i * 78.233 + u.seed * 37.7) * 43758.5453;
          const rnd = jitter - Math.floor(jitter);
          const ang = e.angle + (rnd - 0.5) * 0.7 + Math.sin(t * e.swirlRate + e.phase * 8) * 0.30;
          const radius = e.radius * (0.6 + 0.4 * rnd) * (1 - 0.35 * k) * s;
          const swirl = e.swirl * k * s;
          const drift = age * s;
          tmpPos.set(
            Math.cos(ang) * radius + Math.sin(t * e.swirlRate + e.phase * 4 + i) * swirl + windX * drift * 0.20,
            (0.025 + e.rise * age) * s + Math.sin(t * 2.6 + e.phase * 7 + i) * 0.008 * s,
            Math.sin(ang) * radius + Math.cos(t * e.swirlRate * 0.8 + e.phase * 3 + i) * swirl + windZ * drift * 0.20,
          );
          const fade = Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.7);
          const sc = e.size * s * fade;
          tmpScale.set(sc, sc * e.stretch, sc);
          tmpQuat.setFromEuler(tmpEuler.set(windZ * 0.12, t * 0.7 + i * 1.7, -windX * 0.12, 'YXZ'));
          tmpMat.compose(tmpPos, tmpQuat, tmpScale);
          u.embers.setMatrixAt(i, tmpMat);
        }
        u.embers.count = count;
        u.embers.visible = count > 0;
        u.embers.instanceMatrix.needsUpdate = true;
      }

      if (u.smoke) {
        const count = Math.min(budget.smoke, u.smokeSlots.length);
        for (let i = 0; i < count; i++) {
          const p = u.smokeSlots[i];
          const cycle = t / p.life + p.phase + u.seed;
          const turn = Math.floor(cycle);
          const k = cycle - turn;
          const age = k * p.life;
          const jitter = Math.sin(turn * 7.13 + i * 41.7 + u.seed * 19.1) * 43758.5453;
          const rnd = jitter - Math.floor(jitter);
          const ang = p.angle + k * p.turn + (rnd - 0.5) * 0.5;
          const radius = (p.radius + 0.035 * k) * s;
          const swirl = p.swirl * k * s;
          const drift = age * s * p.drift;
          tmpPos.set(
            Math.cos(ang) * radius + Math.sin(t * p.swirlRate + p.phase * 6 + i) * swirl + windX * drift,
            (0.085 + p.rise * age + 0.03 * k) * s,
            Math.sin(ang) * radius + Math.cos(t * p.swirlRate * 0.7 + p.phase * 4 + i) * swirl + windZ * drift,
          );
          const envScale = Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.8);
          const sc = p.size * s * envScale * (0.55 + 0.75 * k);
          tmpScale.set(sc * (1 + 0.10 * Math.sin(t * p.swirlRate + i)), sc * (0.82 + 0.08 * Math.cos(t * p.swirlRate * 0.6 + i)), sc);
          tmpQuat.setFromEuler(tmpEuler.set(p.phase * 0.6, p.phase + k * p.turn + t * p.spin, p.phase * 0.3, 'YXZ'));
          tmpMat.compose(tmpPos, tmpQuat, tmpScale);
          u.smoke.setMatrixAt(i, tmpMat);
        }
        u.smoke.count = count;
        u.smoke.visible = count > 0;
        u.smoke.instanceMatrix.needsUpdate = true;
      }
    }
  }

  /** Release every instanced pool, geometry and material and detach all units (the group itself stays usable). */
  dispose(): void {
    for (const u of this.units) {
      for (const mesh of [u.flames, u.embers, u.smoke]) {
        if (!mesh) continue;
        mesh.geometry.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) m.dispose();
        mesh.dispose();
      }
      u.light.dispose();
      u.root.clear();
      this.group.remove(u.root);
    }
    this.units = [];
    this.group.clear();
  }
}
