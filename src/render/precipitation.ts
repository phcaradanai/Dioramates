/**
 * Bounded falling rain and snow (Milestone 03, reactive environment).
 *
 * One system, two instanced draws: rain is a thin streak aligned with its fall + wind velocity, snow a
 * lumpy flat grain that sways and tumbles — different silhouettes out of the same update loop, in the
 * world's no-sprite, no-texture style (Bible 06). Motion is seeded: positions come from a seeded `Rng`
 * at spawn and a per-particle seed driven by the system clock, so the same call sequence always draws
 * the same field.
 *
 * Cost model (the practices of ADR 0014/0018):
 * - the worst case (512 per kind) is allocated once; intensity is a draw count, never a reallocation;
 * - one `hitAt` grid lookup per active particle per frame — no raycast, no per-particle physics body;
 * - matrices are composed from module-scope scratch objects: no per-frame allocation;
 * - meshes are `frustumCulled = false` (the field moves every frame), never cast shadows, and stay out
 *   of the AO G-buffer: rain is transparent (auto-skipped, ADR 0014), snow is flagged `ao = 'skip'`.
 *
 * The caller owns everything environmental: the rain/snow envelopes, the wind, the quality scale, the
 * palette, the height field through `hitAt`, and the surface response through `onImpact`.
 */
import * as THREE from 'three';
import { Rng, clamp } from '../core/rng.ts';
import { sphereGeo } from './geometry.ts';
import { setAoRole } from './ao.ts';

export type PrecipitationKind = 'rain' | 'snow';

export interface PrecipitationHit {
  y: number;
  kind: 'soil' | 'grass' | 'stone' | 'water' | 'foliage' | 'roof' | 'creature' | 'sand';
}

/** Per-frame tuning, owned by the caller (numbers that matter belong in content). */
export interface PrecipitationConfig {
  /** Particle budget per kind; clamped to 0..`MAX_PRECIPITATION`. */
  density: number;
  /** Rain fall speed in m/s. */
  rainSpeed: number;
  /** Snow fall speed in m/s; snow also sways and tumbles on top of it. */
  snowSpeed: number;
  /** Height in m of the spawn band above `bounds.max.y`. */
  height: number;
  rainColor: THREE.Color;
  snowColor: THREE.Color;
}

export type PrecipitationHitAt = (x: number, z: number) => PrecipitationHit | undefined;
export type PrecipitationImpact = (kind: PrecipitationKind, x: number, z: number, hit: PrecipitationHit) => void;

/** Absolute cap on instances per kind, whatever the density asks for. */
export const MAX_PRECIPITATION = 512;

/**
 * Streak slant is a renderer stylization: the real wind (a 0.55 m/s breeze against a 7.5 m/s fall) tilts rain only
 * ~4 degrees, which reads as vertical at diorama scale. Only the streak orientation is exaggerated — drift, the
 * fall line the impacts land on and the snow grains all keep the true wind.
 */
const RAIN_SLANT_GAIN = 3.0;

/** Visible particle count: the weather envelope (0..1) and the quality scale (0..1) both thin the budget. */
export function precipitationCount(budget: number, envelope: number, quality: number): number {
  if (!(budget > 0) || !(envelope > 0) || !(quality > 0)) return 0;
  return Math.min(Math.round(budget), Math.round(budget * clamp(envelope, 0, 1) * clamp(quality, 0, 1)));
}

/** Wrap a horizontal coordinate back into [min, max) so a wind-blown field never leaves the bounds. */
export function wrapInto(v: number, min: number, max: number): number {
  const span = max - min;
  if (!(span > 0)) return clamp(v, Math.min(min, max), Math.max(min, max));
  const u = (v - min) % span;
  return min + (u < 0 ? u + span : u);
}

interface Pool {
  kind: PrecipitationKind;
  mesh: THREE.InstancedMesh;
  n: number;
  /** xyz per particle. */
  p: Float32Array;
  /** 0..1, fixed at spawn: size, speed jitter and sway phase. */
  seed: Float32Array;
  /** 1 = struck a surface last frame; respawn at the top on the next. */
  land: Float32Array;
}

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const v3 = new THREE.Vector3();
const s3 = new THREE.Vector3();
const p3 = new THREE.Vector3();
const DOWN = new THREE.Vector3(0, -1, 0);

export class Precipitation {
  readonly group = new THREE.Group();
  private rain: Pool;
  private snow: Pool;
  private rainMat: THREE.MeshStandardMaterial;
  private snowMat: THREE.MeshStandardMaterial;
  private rng = new Rng(101);
  private time = 0;
  private height = 2;
  /** Dev counters (read by diagnostics and tests; plain numbers, never allocated per frame). */
  readonly stats = { impacts: 0, rainDrawn: 0, snowDrawn: 0 };
  /** Rain envelope of the frame: heavier rain draws thicker, longer streaks. */
  private rainLevel = 0;
  /** Shared streak tilt for the frame: every rain instance falls in the same wind. */
  private tilt = new THREE.Quaternion();

  constructor() {
    this.group.name = 'precipitation';
    // Desktop streaks are sub-pixel lines; keep their leading tip at the surface sample.
    const rainGeo = new THREE.CapsuleGeometry(0.007, 0.1, 1, 4, 1).translate(0, 0.0545, 0);
    const snowGeo = sphereGeo(0.02, 0.009, 0.02, { lumps: 0.45, seed: 4, seg: 0.5 }, [10, 6]);
    snowGeo.deleteAttribute('color');
    snowGeo.deleteAttribute('sway');
    // rain reads as a translucent streak; transparent also keeps it out of the AO G-buffer on its own
    this.rainMat = new THREE.MeshStandardMaterial({ roughness: 0.3, transparent: true, opacity: 0.65, depthWrite: false });
    // snow is an opaque matte grain: flagged so the AO pass never takes it for an occluder
    this.snowMat = new THREE.MeshStandardMaterial({ roughness: 0.95 });
    this.rain = this.makePool('rain', rainGeo, this.rainMat);
    this.snow = this.makePool('snow', snowGeo, this.snowMat);
    setAoRole(this.snow.mesh, 'skip');
  }

  private makePool(kind: PrecipitationKind, geo: THREE.BufferGeometry, mat: THREE.Material): Pool {
    const mesh = new THREE.InstancedMesh(geo, mat, MAX_PRECIPITATION);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.name = `precip:${kind}`;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(mesh);
    return {
      kind,
      mesh,
      n: 0,
      p: new Float32Array(MAX_PRECIPITATION * 3),
      seed: new Float32Array(MAX_PRECIPITATION),
      land: new Float32Array(MAX_PRECIPITATION),
    };
  }

  /**
   * Advance the field. `rain` and `snow` are independent envelopes in 0..1; `quality` is a 0..1 draw
   * scale (the tier's particle scale); `wind.x/z` are the horizontal drift in m/s and `wind.y` a gust
   * factor 0..1 (the `FxEnv.wind` convention). A struck particle reports through `onImpact` at its real
   * collision point and recycles at the top; a particle over a `hitAt` hole quietly falls through and
   * recycles below the bounds.
   */
  update(
    dt: number,
    rain: number,
    snow: number,
    wind: THREE.Vector3,
    bounds: THREE.Box3,
    quality: number,
    config: PrecipitationConfig,
    hitAt: PrecipitationHitAt,
    onImpact: PrecipitationImpact,
  ): void {
    dt = clamp(dt, 0, 0.1); // a restored tab must not teleport the field or burst impacts
    this.time += dt;
    this.height = config.height;
    const budget = clamp(Math.round(config.density), 0, MAX_PRECIPITATION);
    this.rainLevel = clamp(rain, 0, 1);
    this.setCount(this.rain, budget, rain, quality, bounds, hitAt);
    this.setCount(this.snow, budget, snow, quality, bounds, hitAt);
    this.stats.rainDrawn = this.rain.n;
    this.stats.snowDrawn = this.snow.n;
    this.step(this.rain, dt, config.rainSpeed, wind, bounds, hitAt, onImpact);
    this.step(this.snow, dt, config.snowSpeed, wind, bounds, hitAt, onImpact);
    this.rainMat.color.copy(config.rainColor);
    this.snowMat.color.copy(config.snowColor);
  }

  private setCount(pool: Pool, budget: number, envelope: number, quality: number, bounds: THREE.Box3, hitAt: PrecipitationHitAt): void {
    const target = precipitationCount(budget, envelope, quality);
    // spread new particles over the whole column so an envelope ramp-up has coverage at once
    for (let i = pool.n; i < target; i++) this.spawn(pool, i, bounds, hitAt, true);
    pool.n = target;
    pool.mesh.count = target;
  }

  private spawn(pool: Pool, i: number, bounds: THREE.Box3, hitAt: PrecipitationHitAt, spread: boolean): void {
    const k = i * 3;
    const x = this.rng.range(bounds.min.x, bounds.max.x);
    const z = this.rng.range(bounds.min.z, bounds.max.z);
    const hit = hitAt(x, z);
    const base = hit ? hit.y : bounds.min.y;
    const top = bounds.max.y + this.height;
    pool.p[k] = x;
    pool.p[k + 1] = spread ? base + (top - base) * this.rng.next() : top - this.rng.range(0, this.height * 0.25);
    pool.p[k + 2] = z;
    pool.seed[i] = this.rng.next();
    pool.land[i] = 0;
  }

  private step(pool: Pool, dt: number, speed: number, wind: THREE.Vector3, bounds: THREE.Box3, hitAt: PrecipitationHitAt, onImpact: PrecipitationImpact): void {
    const n = pool.n;
    if (n === 0) return;
    const t = this.time;
    const isRain = pool.kind === 'rain';
    const gust = clamp(wind.y, 0, 1);
    const sway = isRain ? 0.03 : 0.22 * (1 + gust * 1.5);
    const drift = isRain ? 1 : 0.75;
    const jit0 = isRain ? 0.85 : 0.55;
    const jit1 = isRain ? 0.3 : 0.55;
    const hvx = wind.x * drift;
    const hvz = wind.z * drift;
    // one tilt for every streak: they share the wind, so the streak/fall angle is computed once per frame.
    // Rain exaggerates the wind's slant (RAIN_SLANT_GAIN); snow keeps the true fall line.
    const gain = isRain ? RAIN_SLANT_GAIN : 1;
    if (hvx !== 0 || hvz !== 0) this.tilt.setFromUnitVectors(DOWN, v3.set(hvx * gain, -speed, hvz * gain).normalize());
    else this.tilt.identity();
    const P = pool.p, S = pool.seed, L = pool.land;
    for (let i = 0; i < n; i++) {
      const k = i * 3;
      if (L[i] > 0) this.spawn(pool, i, bounds, hitAt, false); // struck last frame: back to the top
      const sd = S[i] * 6.283;
      P[k] += (hvx + Math.sin(t * 1.5 + sd) * sway) * dt;
      P[k + 2] += (hvz + Math.cos(t * 1.2 + sd * 1.7) * sway) * dt;
      P[k + 1] -= speed * (jit0 + jit1 * S[i]) * dt;
      P[k] = wrapInto(P[k], bounds.min.x, bounds.max.x);
      P[k + 2] = wrapInto(P[k + 2], bounds.min.z, bounds.max.z);
      const hit = hitAt(P[k], P[k + 2]);
      if (P[k + 1] <= (hit ? hit.y : bounds.min.y - 0.5)) {
        if (hit) {
          P[k + 1] = hit.y; // ends touching the surface it struck
          L[i] = 1;
          this.stats.impacts++;
          onImpact(pool.kind, P[k], P[k + 2], hit);
        } else this.spawn(pool, i, bounds, hitAt, false); // no surface under it: quietly recycle
      }
      const sc = 0.75 + 0.5 * S[i];
      p3.set(P[k], P[k + 1], P[k + 2]);
      if (isRain) {
        const heavy = 0.8 + 0.5 * this.rainLevel;
        s3.set(sc * 0.9 * heavy, sc * (0.7 + 0.45 * clamp(speed / 8, 0.4, 1.6)) * (0.85 + 0.3 * this.rainLevel), sc * 0.9 * heavy);
        m4.compose(p3, this.tilt, s3);
      } else {
        e.set(t * (0.8 + S[i]) + sd, t * (0.5 + S[i] * 0.4) + sd * 2, t * (0.6 + S[i] * 0.3) + sd * 0.5);
        q.setFromEuler(e);
        s3.setScalar(sc * 1.8); // 0.036 m grains: ~2 px at the 32 px/m desktop scale, readable against the ground
        m4.compose(p3, q, s3);
      }
      pool.mesh.setMatrixAt(i, m4);
    }
    pool.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const pool of [this.rain, this.snow]) {
      this.group.remove(pool.mesh);
      pool.mesh.geometry.dispose();
      (pool.mesh.material as THREE.Material).dispose();
      pool.mesh.dispose();
    }
  }
}
