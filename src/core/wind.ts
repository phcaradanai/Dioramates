/**
 * The shared wind field (P03 contract). One travelling gust front, sampled the same way everywhere:
 * on the CPU (leaves, rain tilt, surface drying, creatures) and in the vertex shader (`render/windChunk.ts`, which
 * mirrors `sample` line for line). Pure and dependency-free.
 *
 * Shape: a steady breeze direction + a set of crest bands travelling along it (`front`), switched on by a gust event
 * envelope that a seeded scheduler fires every `gustEvery` seconds, plus two sine octaves of small turbulence.
 * Everything position-dependent is a sine of a phase measured in cycles, so the GPU and CPU agree to float precision at
 * any uptime (the time-dependent parts are wrapped on the CPU in double precision before they reach the shader).
 */
import { Rng, fbm1 } from './rng.ts';
import type { WindDefT } from './envSchema.ts';

/** x, z = horizontal drift (dir × strength × breeze × 0.35), gust = local front intensity 0..1, turb = -1..1. */
export interface WindSample {
  x: number;
  z: number;
  gust: number;
  turb: number;
}

export const makeWindSample = (): WindSample => ({ x: 0, z: 0, gust: 0, turb: 0 });

const TAU = Math.PI * 2;
/** Drift per unit of `strength`; the shader recovers it from `uWind.z` (= strength × breeze × BASE_SCALE) as z / BASE_SCALE × DRIFT. */
export const WIND_DRIFT = 0.35;
export const WIND_BASE_SCALE = 0.05;
export const WIND_GUST_SCALE = 0.06;
/** Directions of the two turbulence octaves and their frequency multipliers (shared with the GLSL chunk). */
export const TURB1 = { x: 0.71, z: 0.7, mul: 1 } as const;
export const TURB2 = { x: -0.5, z: 0.87, mul: 2.3 } as const;
/** Cycles per second of the two turbulence octaves. */
const TURB1_RATE = 0.21;
const TURB2_RATE = 0.47;

const frac = (v: number) => v - Math.floor(v);
const smoothstep = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Everything the vertex shader needs, in plain numbers. `render/materials.ts` copies it into `uWind`, `uWindField`, `uWindTurb`. */
export interface WindUniformValues {
  /** uWind */
  dirX: number;
  dirZ: number;
  base: number;
  gustAmp: number;
  /** uWindField */
  invLambda: number;
  frontPhase: number;
  turbAmp: number;
  turbFreq: number;
  /** uWindTurb */
  turbPhase1: number;
  turbPhase2: number;
  envelope: number;
  edge: number;
}

export class WindField {
  readonly values: WindUniformValues = {
    dirX: 0, dirZ: 1, base: 0, gustAmp: 0, invLambda: 0.1, frontPhase: 0, turbAmp: 0, turbFreq: 0, turbPhase1: 0, turbPhase2: 0, envelope: 0, edge: 0.3,
  };
  private cfg: WindDefT | null = null;
  private rng = new Rng(1);
  private seed = -1;
  private time = 0;
  private gustTimer = 5;
  /** Seconds into the running gust event; negative = none. */
  private gustClock = -1;
  private env = 0;
  private breeze = 1;

  /** Apply (or re-apply, live) the content. The seed makes the gust schedule repeatable. */
  configure(cfg: WindDefT, seed = this.seed): void {
    if (seed !== this.seed) {
      this.seed = seed;
      this.rng = new Rng(seed ^ 0x57d1);
      this.time = 0;
      this.gustTimer = 5;
      this.gustClock = -1;
      this.env = 0;
    }
    this.cfg = cfg;
    this.refresh();
  }

  /** Current gust envelope 0..1 (the global part of every sample's `gust`). */
  get envelope(): number {
    return this.env;
  }

  /** Fire a gust now (tests, captures). */
  triggerGust(): void {
    this.gustClock = 0;
  }

  step(dt: number): void {
    const c = this.cfg;
    if (!c) return;
    this.time += dt;
    this.gustTimer -= dt;
    if (this.gustTimer <= 0) {
      this.gustTimer = this.rng.range(c.gustEvery[0], c.gustEvery[1]);
      this.gustClock = 0;
    }
    if (this.gustClock >= 0) {
      this.gustClock += dt;
      const { rise, fall } = c.envelope;
      const up = this.gustClock < rise ? this.gustClock / rise : Math.max(0, 1 - (this.gustClock - rise) / fall);
      this.env = up * up * (3 - 2 * up);
      if (this.gustClock > rise + fall) {
        this.gustClock = -1;
        this.env = 0;
      }
    }
    this.refresh();
  }

  /** The field at a world position. Allocation-free: fills and returns `out`. */
  sample(x: number, z: number, out: WindSample): WindSample {
    const v = this.values;
    out.x = v.dirX * v.base * (WIND_DRIFT / WIND_BASE_SCALE);
    out.z = v.dirZ * v.base * (WIND_DRIFT / WIND_BASE_SCALE);
    const front = (x * v.dirX + z * v.dirZ) * v.invLambda - v.frontPhase;
    const wave = 0.5 + 0.5 * Math.sin(TAU * frac(front));
    out.gust = v.envelope * smoothstep(v.edge, 1, wave);
    const a1 = (x * TURB1.x + z * TURB1.z) * v.turbFreq * TURB1.mul - v.turbPhase1;
    const a2 = (x * TURB2.x + z * TURB2.z) * v.turbFreq * TURB2.mul - v.turbPhase2;
    out.turb = 0.6 * Math.sin(TAU * frac(a1)) + 0.4 * Math.sin(TAU * frac(a2));
    return out;
  }

  /** The scene-wide wind: drift, the gust envelope (the strongest the front can be right now) and no turbulence. */
  sampleAverage(out: WindSample): WindSample {
    const v = this.values;
    out.x = v.dirX * v.base * (WIND_DRIFT / WIND_BASE_SCALE);
    out.z = v.dirZ * v.base * (WIND_DRIFT / WIND_BASE_SCALE);
    out.gust = v.envelope;
    out.turb = 0;
    return out;
  }

  private refresh(): void {
    const c = this.cfg;
    if (!c) return;
    const v = this.values;
    const wd = (c.directionDeg * Math.PI) / 180;
    this.breeze = 0.75 + 0.25 * fbm1(this.time * 0.13, 4);
    v.dirX = Math.sin(wd);
    v.dirZ = -Math.cos(wd);
    v.base = c.strength * this.breeze * WIND_BASE_SCALE;
    v.gustAmp = c.gustStrength * WIND_GUST_SCALE;
    v.invLambda = 1 / c.front.wavelengthM;
    v.frontPhase = frac(this.time * c.front.speedMps * v.invLambda);
    v.turbAmp = c.turbulence.amp;
    v.turbFreq = c.turbulence.freq;
    v.turbPhase1 = frac(this.time * TURB1_RATE);
    v.turbPhase2 = frac(this.time * TURB2_RATE);
    v.envelope = this.env;
    v.edge = c.front.edge;
  }
}
