/**
 * Pond water layers, pure and Three-free so Node tests can prove the bounds (P03 / WP2):
 *  - `RippleBuffer`: world-anchored ring events (x, z, start, strength) in fixed arrays, one buffer per pond. A ring is
 *    only accepted inside its own pond; strength is clamped; the buffer never grows; rain rings never evict others.
 *  - `DebrisPool`: leaves and petals floating on one pond. They bob (never below the surface), drift with the surface
 *    current and the wind, spin, tilt with ring slopes, stay inside the open water, and fade after `lifeOnWater`.
 *  - `ringProfile`: the ring shape. `render/water.ts` mirrors it in GLSL line for line.
 */
import { Rng, clamp, noise3, smoothstep } from './rng.ts';
import { DEBRIS_SLOTS, RIPPLE_SLOTS, type Floating, type WaterLayers } from './waterSchema.ts';

export interface PondRect {
  cx: number;
  cz: number;
  hx: number;
  hz: number;
  radius: number;
  y: number;
}

/** Signed distance to the rounded open-water rect (negative inside) and its outward gradient. Fills `out` = [nx, nz]. */
export function pondSdf(rect: PondRect, x: number, z: number, out: [number, number]): number {
  const px = x - rect.cx, pz = z - rect.cz;
  const r = Math.min(rect.radius, rect.hx, rect.hz);
  const qx = Math.abs(px) - (rect.hx - r), qz = Math.abs(pz) - (rect.hz - r);
  const ox = Math.max(qx, 0), oz = Math.max(qz, 0);
  const outside = Math.hypot(ox, oz);
  const sx = px < 0 ? -1 : 1, sz = pz < 0 ? -1 : 1;
  if (outside > 1e-9) {
    out[0] = (ox / outside) * sx;
    out[1] = (oz / outside) * sz;
  } else if (qx > qz) {
    out[0] = sx;
    out[1] = 0;
  } else {
    out[0] = 0;
    out[1] = sz;
  }
  return outside + Math.min(Math.max(qx, qz), 0) - r;
}

// ───────────────────────────────────────────────────────────── ring shape (GLSL mirror in water.ts)

/** Ring strength that counts as "full size" for the size class `pn` (0..1); speed and width are content (`ringSpeed`, `ringWidth`). */
export const RING_FULL = 1.2;

export const ECHO_ABOVE = 0.7;
export const ECHO_DELAY = 0.14;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function ringLife(power: number, life: readonly [number, number]): number {
  return mix(life[0], life[1], clamp(power / RING_FULL, 0, 1));
}

/**
 * Surface slope (d height / d distance) of one ring at distance `d` from its centre, `age` seconds after it started.
 * A primary crest and trough that travels outward and thins as it spreads, plus a slower trailing ring for strong events.
 */
export function ringProfile(power: number, age: number, d: number, cfg: Pick<WaterLayers, 'rippleLife' | 'ringSpeed' | 'ringWidth'>): number {
  const pn = clamp(power / RING_FULL, 0, 1);
  const L = mix(cfg.rippleLife[0], cfg.rippleLife[1], pn);
  if (power <= 0 || age < 0 || age >= L) return 0;
  const spd = mix(cfg.ringSpeed[0], cfg.ringSpeed[1], pn);
  const w = mix(cfg.ringWidth[0], cfg.ringWidth[1], pn);
  const k = 1 - age / L;
  // strong rings (creature steps and landings) fade slower than raindrops, so they stay readable; onset is soft
  const strong = smoothstep(0.3, 1, pn);
  const fade = Math.pow(k, mix(2, 1.15, strong)) * smoothstep(0, 0.14, age) / Math.sqrt(1 + age * spd * mix(4, 1.4, strong));
  const R = age * spd;
  const x = (d - R) / w;
  const x2 = (d - R * 0.6) / (w * 1.4);
  const sec = smoothstep(0.15, 0.5, pn) * 0.45;
  return power * fade * ((1 - 2 * x * x) * Math.exp(-x * x) + sec * (1 - 2 * x2 * x2) * Math.exp(-x2 * x2));
}

// ───────────────────────────────────────────────────────────── ripple events

export class RippleBuffer {
  readonly cap: number;
  /** live-ring limit (content `rippleCap` x quality tier); never above `cap` */
  limit: number;
  readonly x: Float32Array;
  readonly z: Float32Array;
  readonly t0: Float32Array;
  readonly power: Float32Array;
  /** bumped whenever a slot changes, so the renderer uploads only then */
  version = 0;
  private readonly sdfOut: [number, number] = [0, 0];

  readonly rect: PondRect;
  private cfg: Pick<WaterLayers, 'strengthMax' | 'rippleLife' | 'ringSpeed' | 'ringWidth'>;

  constructor(rect: PondRect, cfg: Pick<WaterLayers, 'strengthMax' | 'rippleLife' | 'ringSpeed' | 'ringWidth'>, cap = RIPPLE_SLOTS) {
    this.rect = rect;
    this.cfg = cfg;
    this.cap = cap;
    this.limit = cap;
    this.x = new Float32Array(cap);
    this.z = new Float32Array(cap);
    this.t0 = new Float32Array(cap).fill(-1e4);
    this.power = new Float32Array(cap);
  }

  setConfig(cfg: Pick<WaterLayers, 'strengthMax' | 'rippleLife' | 'ringSpeed' | 'ringWidth'>): void {
    this.cfg = cfg;
  }

  /** Cap the live rings; the ones above the new limit stop drawing at once. */
  setLimit(n: number): void {
    n = Math.max(1, Math.min(this.cap, Math.round(n)));
    if (n === this.limit) return;
    this.limit = n;
    for (let i = n; i < this.cap; i++) this.power[i] = 0;
    this.version++;
  }

  /** Is the point open water of THIS pond (inside the rounded rect, with `margin` m of slack, negative = inset)? */
  inside(x: number, z: number, margin = 0): boolean {
    return pondSdf(this.rect, x, z, this.sdfOut) <= margin;
  }

  private alive(i: number, time: number): boolean {
    return this.power[i] > 0 && time - this.t0[i] < ringLife(this.power[i], this.cfg.rippleLife);
  }

  /** Number of rings still expanding at `time`. */
  live(time: number): number {
    let n = 0;
    for (let i = 0; i < this.cap; i++) if (this.alive(i, time)) n++;
    return n;
  }

  /**
   * Start a ring; a strong one (> `ECHO_ABOVE`) also starts a weaker echo `ECHO_DELAY` s later. Returns the slot used, or -1 when
   * it was rejected (outside this pond, no strength, or no free slot and `evict` is off / every live ring is stronger).
   * With `evict`, a full buffer recycles the live ring with the least strength x remaining life. Without it (rain), the last
   * `reserve` slots stay free for creature rings.
   */
  push(x: number, z: number, strength: number, time: number, evict = true, reserve = 0): number {
    if (!(strength > 0) || !this.inside(x, z, 0.02)) return -1;
    const p = Math.min(strength, this.cfg.strengthMax);
    const slot = this.place(x, z, p, time, evict, reserve);
    if (slot >= 0 && p > ECHO_ABOVE && evict) this.place(x, z, p * 0.55, time + ECHO_DELAY, true, 0);
    return slot;
  }

  private place(x: number, z: number, p: number, time: number, evict: boolean, reserve: number): number {
    let slot = -1, liveCount = 0, weakest = -1, weakestScore = Infinity;
    for (let i = 0; i < this.limit; i++) {
      if (this.alive(i, time)) {
        liveCount++;
        const score = this.power[i] * (1 - (time - this.t0[i]) / ringLife(this.power[i], this.cfg.rippleLife));
        if (score < weakestScore) {
          weakestScore = score;
          weakest = i;
        }
      } else if (slot < 0) slot = i;
    }
    if (slot >= 0 && !evict && liveCount >= this.limit - reserve) return -1;
    if (slot < 0) {
      if (!evict || weakest < 0 || weakestScore >= p) return -1;
      slot = weakest;
    }
    this.x[slot] = x;
    this.z[slot] = z;
    this.t0[slot] = time;
    this.power[slot] = p;
    this.version++;
    return slot;
  }

  /** Height-slope sum of every live ring at a point (for things floating on it). Fills `out` = [gx, gz]; returns |g|. */
  slopeAt(x: number, z: number, time: number, out: [number, number]): number {
    let gx = 0, gz = 0;
    for (let i = 0; i < this.limit; i++) {
      const p = this.power[i];
      if (p <= 0) continue;
      const age = time - this.t0[i];
      if (age < 0) continue;
      const dx = x - this.x[i], dz = z - this.z[i];
      const d = Math.hypot(dx, dz) + 1e-4;
      const s = ringProfile(p, age, d, this.cfg);
      if (s === 0) continue;
      gx += (s * dx) / d;
      gz += (s * dz) / d;
    }
    out[0] = gx;
    out[1] = gz;
    return Math.hypot(gx, gz);
  }

  clear(): void {
    this.power.fill(0);
    this.t0.fill(-1e4);
    this.version++;
  }
}

// ───────────────────────────────────────────────────────────── floating debris

export interface DebrisEnv {
  /** wind drift (m/s, the same vector the falling leaves use) */
  windX: number;
  windZ: number;
  /** 0..1 gust envelope */
  gust: number;
}

export type DebrisKind = 0 | 1; // 0 leaf, 1 petal

/** Surface offsets the render layer must respect: the piece's centre is never below `rect.y + FLOAT_BASE`. */
export const FLOAT_BASE = 0.008;
/** pieces keep this centre distance (m) so a pile at the downwind bank reads as separate leaves */
const SEPARATION = 0.065;
const MAX_TILT = 0.22;
const INSET = 0.045;

export class DebrisPool {
  /** pieces alive, packed in [0, count); never above `cap` */
  count = 0;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly z: Float32Array;
  readonly vx: Float32Array;
  readonly vz: Float32Array;
  readonly yaw: Float32Array;
  readonly spin: Float32Array;
  readonly tiltX: Float32Array;
  readonly tiltZ: Float32Array;
  readonly age: Float32Array;
  readonly phase: Float32Array;
  readonly scale: Float32Array;
  readonly kind: Uint8Array;
  readonly tint: Uint8Array;
  /** pieces blown on by the bank wind (limited by `ambientMax`) rather than landed from above */
  readonly ambient: Uint8Array;
  private ambientCount = 0;
  private rng: Rng;
  private shoreAcc = 0;
  private seeded = false;
  private readonly sdf: [number, number] = [0, 0];
  private readonly slope: [number, number] = [0, 0];

  /** `slots` is the storage (the schema maximum); `cap` is the content value inside it. */
  readonly rect: PondRect;
  readonly slots: number;
  private cfg: Floating;

  constructor(rect: PondRect, cfg: Floating, seed: number | string, slots = DEBRIS_SLOTS) {
    this.rect = rect;
    this.cfg = cfg;
    this.slots = slots;
    const cap = slots;
    const f = () => new Float32Array(cap);
    this.x = f(); this.y = f(); this.z = f(); this.vx = f(); this.vz = f();
    this.yaw = f(); this.spin = f(); this.tiltX = f(); this.tiltZ = f();
    this.age = f(); this.phase = f(); this.scale = f();
    this.kind = new Uint8Array(cap);
    this.tint = new Uint8Array(cap);
    this.ambient = new Uint8Array(cap);
    this.rng = new Rng(seed);
  }

  get cap(): number {
    return Math.min(this.cfg.cap, this.slots);
  }

  setConfig(cfg: Floating): void {
    this.cfg = cfg;
    this.count = Math.min(this.count, this.cap);
    this.ambientCount = 0;
    for (let i = 0; i < this.count; i++) this.ambientCount += this.ambient[i];
  }

  /**
   * A leaf or petal reached this pond's open water. `tint` indexes the caller's colour table. Rejected (false) outside the
   * water. A full pool recycles its oldest piece, so the count can never pass `cap`.
   */
  land(kind: DebrisKind, x: number, z: number, tint: number, ambient = false): boolean {
    if (pondSdf(this.rect, x, z, this.sdf) > -INSET * 0.5) return false;
    let i: number;
    if (this.count < this.cap) i = this.count++;
    else {
      i = 0;
      for (let k = 1; k < this.count; k++) if (this.age[k] > this.age[i]) i = k;
      if (this.ambient[i]) this.ambientCount--;
    }
    const rng = this.rng;
    this.x[i] = x; this.z[i] = z;
    this.y[i] = this.rect.y + FLOAT_BASE;
    this.vx[i] = 0; this.vz[i] = 0;
    this.yaw[i] = rng.range(0, Math.PI * 2);
    this.spin[i] = rng.range(-1, 1);
    this.tiltX[i] = 0; this.tiltZ[i] = 0;
    this.age[i] = 0;
    this.phase[i] = rng.range(0, Math.PI * 2);
    this.scale[i] = this.cfg.size * rng.range(0.85, 1.15) * (kind === 1 ? 0.85 : 1);
    this.kind[i] = kind;
    this.tint[i] = tint;
    this.ambient[i] = ambient ? 1 : 0;
    if (ambient) this.ambientCount++;
    return true;
  }

  /** Remove piece `i` (swap with the last). */
  private remove(i: number): void {
    const last = --this.count;
    if (this.ambient[i]) this.ambientCount--;
    if (i === last) return;
    for (const a of [this.x, this.y, this.z, this.vx, this.vz, this.yaw, this.spin, this.tiltX, this.tiltZ, this.age, this.phase, this.scale]) a[i] = a[last];
    this.kind[i] = this.kind[last];
    this.tint[i] = this.tint[last];
    this.ambient[i] = this.ambient[last];
  }

  clear(): void {
    this.count = 0;
    this.ambientCount = 0;
  }

  /** Where a gust-blown piece enters: on the upwind bank, spread along it, inside the open water. */
  private spawnAtBank(windX: number, windZ: number, tintFor: (kind: DebrisKind) => number): boolean {
    const r = this.rect, rng = this.rng;
    const len = Math.hypot(windX, windZ);
    const dx = len > 1e-4 ? windX / len : rng.range(-1, 1), dz = len > 1e-4 ? windZ / len : rng.range(-1, 1);
    const dl = Math.hypot(dx, dz) || 1;
    const ux = dx / dl, uz = dz / dl;
    const along = rng.range(-0.8, 0.8);
    const x = r.cx - ux * (r.hx - INSET * 1.4) - uz * along * r.hx;
    const z = r.cz - uz * (r.hz - INSET * 1.4) + ux * along * r.hz;
    const kind: DebrisKind = rng.next() < this.cfg.petalChance ? 1 : 0;
    return this.land(kind, x, z, tintFor(kind), true);
  }

  /**
   * Feed the pool for this frame: seeds a few pieces the first time, then adds wind-blown ones at `shoreRate x litter`
   * per minute while there is room under `ambientMax`.
   */
  feed(dt: number, litter: number, env: DebrisEnv, tintFor: (kind: DebrisKind) => number): void {
    const cfg = this.cfg;
    if (!this.seeded) {
      this.seeded = true;
      const n = Math.min(cfg.initial, cfg.ambientMax);
      for (let k = 0; k < n; k++) {
        const kind: DebrisKind = this.rng.next() < cfg.petalChance ? 1 : 0;
        const r = this.rect;
        for (let tries = 0; tries < 12; tries++) {
          const x = r.cx + (this.rng.next() * 2 - 1) * r.hx * 0.75, z = r.cz + (this.rng.next() * 2 - 1) * r.hz * 0.75;
          if (this.land(kind, x, z, tintFor(kind), true)) {
            this.age[this.count - 1] = this.rng.range(0, cfg.lifeOnWater * 0.4);
            break;
          }
        }
      }
    }
    if (cfg.shoreRate <= 0 || litter <= 0) return;
    const speed = Math.hypot(env.windX, env.windZ) * (1 + env.gust * 1.5);
    this.shoreAcc += (cfg.shoreRate / 60) * clamp(litter, 0, 1) * (0.35 + Math.min(speed / 0.2, 1.5)) * dt;
    if (this.shoreAcc >= 1) {
      this.shoreAcc -= 1;
      if (this.ambientCount < cfg.ambientMax && this.count < this.cap) this.spawnAtBank(env.windX, env.windZ, tintFor);
    }
  }

  /** Advance every piece. Allocation-free. */
  step(dt: number, time: number, env: DebrisEnv, rings: RippleBuffer | null): void {
    const cfg = this.cfg, r = this.rect;
    const windScale = cfg.windDrift * (1 - cfg.drag) * (1 + env.gust * 1.2);
    const sdf = this.sdf, slope = this.slope;
    slope[0] = 0;
    slope[1] = 0;
    for (let i = this.count - 1; i >= 0; i--) {
      const age = (this.age[i] += dt);
      const fadeStart = cfg.lifeOnWater;
      if (age >= fadeStart + cfg.fade) {
        this.remove(i);
        continue;
      }
      const x = this.x[i], z = this.z[i];
      // slow swirling surface current: turns around the pond centre and wanders with 3D noise
      const rx = x - r.cx, rz = z - r.cz;
      const rl = Math.hypot(rx, rz) + 1e-4;
      const n1 = noise3(x * 1.7, z * 1.7, time * 0.12, 11), n2 = noise3(x * 1.7 + 9.1, z * 1.7 - 4.3, time * 0.12, 23);
      const cs = cfg.current.speed;
      // wind drift, with a return flow once a piece nears the lee side (a wind-driven pond circulates: surface water goes
      // downwind, the water below returns). Each piece is blown a little differently, so they settle at different depths
      // of the lee zone instead of stacking on one line.
      const blow = 0.7 + 0.6 * (0.5 + 0.5 * Math.sin(this.phase[i] * 5));
      const wl = Math.hypot(env.windX, env.windZ);
      const lee = wl > 1e-4 ? smoothstep(0.1, 0.85, (rx * env.windX + rz * env.windZ) / (wl * r.hx)) : 0;
      const wk = windScale * blow * (1 - cfg.leeReturn * (0.5 + 0.5 * Math.sin(this.phase[i] * 7 + 1)) * 2 * lee);
      let tvx = cs * (cfg.current.swirl * (-rz / rl) * 0.6 + n1) + env.windX * wk;
      let tvz = cs * (cfg.current.swirl * (rx / rl) * 0.6 + n2) + env.windZ * wk;
      // soft shoreline repulsion: the push off the bank grows quadratically toward it (varied per piece), so wind-blown
      // pieces drift and spread across the pond instead of locking onto the lee corner
      const d0 = pondSdf(r, x, z, sdf);
      const ramp = smoothstep(-cfg.shoreRange, -INSET, d0);
      const eddy = cfg.shoreRepel * (0.6 + 0.8 * (0.5 + 0.5 * Math.sin(this.phase[i] * 3))) * ramp * ramp;
      tvx -= sdf[0] * eddy;
      tvz -= sdf[1] * eddy;
      // a ring pushes what floats on it down its slope
      let ring = 0;
      if (rings) {
        ring = rings.slopeAt(x, z, time, slope);
        tvx -= slope[0] * 0.28;
        tvz -= slope[1] * 0.28;
      }
      const k = 1 - Math.exp(-1.6 * dt);
      this.vx[i] += (tvx - this.vx[i]) * k;
      this.vz[i] += (tvz - this.vz[i]) * k;
      let nx = x + this.vx[i] * dt, nz = z + this.vz[i] * dt;
      // stay inside the open water: slide along the bank and drop the outward velocity
      const d = pondSdf(r, nx, nz, sdf);
      if (d > -INSET) {
        const push = d + INSET;
        nx -= sdf[0] * push;
        nz -= sdf[1] * push;
        const vn = this.vx[i] * sdf[0] + this.vz[i] * sdf[1];
        if (vn > 0) {
          this.vx[i] -= vn * sdf[0];
          this.vz[i] -= vn * sdf[1];
        }
      }
      this.x[i] = nx;
      this.z[i] = nz;
      // yaw: slow drift plus a sway; turns faster in the current
      this.yaw[i] += this.spin[i] * cfg.spin * 0.5 * dt * (0.4 + Math.hypot(this.vx[i], this.vz[i]) * 8);
      // bob: a non-negative lift on top of the floor, so the piece rides the surface and never sinks through it
      const b = Math.sin(age * 2.1 + this.phase[i] + nx * 5.3 + nz * 4.1) * 0.6 + Math.sin(age * 3.4 + this.phase[i] * 1.7) * 0.4;
      const settle = 0.012 * Math.exp(-age * 6) * Math.cos(age * 18); // a landing dips then rocks
      this.y[i] = r.y + FLOAT_BASE + cfg.bob * (0.5 + 0.5 * b) + Math.max(settle, -0.004);
      const rock = Math.min(MAX_TILT, 0.08 + ring * 1.4);
      this.tiltX[i] = clamp(b * rock * 0.6 - slope[1] * 1.6, -MAX_TILT, MAX_TILT);
      this.tiltZ[i] = clamp(Math.sin(age * 2.7 + this.phase[i]) * rock * 0.5 + slope[0] * 1.6, -MAX_TILT, MAX_TILT);
    }
    this.separate();
  }

  /** Push overlapping pieces apart (position-based, half the overlap each, at most SEPARATION/2 per piece). */
  private separate(): void {
    const n = this.count, min2 = SEPARATION * SEPARATION;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dx = this.x[j] - this.x[i], dz = this.z[j] - this.z[i];
        const d2 = dx * dx + dz * dz;
        if (d2 >= min2) continue;
        const d = Math.sqrt(d2);
        // exactly stacked pieces separate along a fixed per-pair axis instead of dividing by zero
        const ux = d > 1e-5 ? dx / d : Math.cos(i * 2.399), uz = d > 1e-5 ? dz / d : Math.sin(i * 2.399);
        const push = (SEPARATION - d) * 0.25;
        this.x[i] -= ux * push; this.z[i] -= uz * push;
        this.x[j] += ux * push; this.z[j] += uz * push;
      }
    }
  }

  /** 0..1 visibility factor of piece `i` (1 while floating, then shrinks to 0 over `fade`). */
  shown(i: number): number {
    const over = this.age[i] - this.cfg.lifeOnWater;
    return over <= 0 ? 1 : Math.max(0, 1 - over / this.cfg.fade);
  }
}
