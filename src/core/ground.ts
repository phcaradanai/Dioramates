/**
 * Baked ground light (Milestone 02, Technique `ground-shade-bake`).
 *
 * One small world-space texture holds everything that makes the ground read as lit, lived-on earth rather than
 * a flat colour: soft contact shadows under every prop, broader shade pools under tall trees, and a slow
 * patchwork of lighter / darker and warmer / cooler turf that is continuous across tile seams. The ground
 * materials multiply their colour by one texel of it; nothing is drawn per prop at runtime.
 *
 * Pure and Node-testable: the renderer only wraps the bytes in a DataTexture. Texel = multiplier / 2, so a byte
 * of 128 leaves a surface unchanged and the texture can darken to 0 or brighten up to 2x.
 */
import { clamp, hash2 } from './rng.ts';
import { meadowField, type Rect } from './meadow.ts';

export interface GroundOccluder {
  x: number;
  z: number;
  /** radius of the pool (u) */
  r: number;
  /** 0..1: how dark the centre gets */
  strength: number;
  /** 0..1: fraction of the radius that is penumbra (1 = pure bell) */
  soft: number;
}

export interface GroundBakeInput {
  rect: Rect;
  /** texels along the longer side */
  resolution: number;
  seed: number;
  tint: { lightness: number; warmth: number; scale: number };
  /** linear RGB multiplier of the shadow at full strength (cool, never black) */
  shade: [number, number, number];
  occluders: GroundOccluder[];
}

export interface GroundBake {
  width: number;
  height: number;
  /** RGBA8, row 0 at rect.z0; rgb = multiplier / 2 */
  data: Uint8Array;
  rect: Rect;
  /** texels per world unit */
  texelsPerUnit: number;
}

/** The turf patchwork varies over about a unit, so a coarse grid of this many samples per unit is plenty. */
const TINT_SAMPLES_PER_UNIT = 14;

const smooth01 = (t: number) => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};

/** Falloff of a pool at normalised distance `d` (0 centre, 1 rim): flat core, soft rim; 0 beyond the rim. */
export function poolFalloff(d: number, soft: number): number {
  if (d >= 1) return 0;
  const edge = 1 - clamp(soft, 0, 1) * 0.92;
  const core = 1 - smooth01((d - edge) / Math.max(1e-3, 1 - edge));
  return core * (0.62 + 0.38 * (1 - d));
}

export function bakeGround(inp: GroundBakeInput): GroundBake {
  const { rect } = inp;
  const w = rect.x1 - rect.x0, d = rect.z1 - rect.z0;
  const tpu = inp.resolution / Math.max(w, d);
  const width = Math.max(2, Math.ceil(w * tpu)), height = Math.max(2, Math.ceil(d * tpu));
  const mul = new Float32Array(width * height * 3);
  // slow patchwork: lightness and warmth from two independent fields, so patches differ in both. The fields are
  // smooth over about a unit, so they are sampled on a coarse grid and interpolated (16x fewer noise evaluations).
  // The grid nodes sit on multiples of 1/gpu in WORLD space, so two bakes of overlapping rects agree.
  const gpu = Math.min(tpu, TINT_SAMPLES_PER_UNIT);
  const gx0 = Math.floor(rect.x0 * gpu) - 1, gz0 = Math.floor(rect.z0 * gpu) - 1;
  const gw = Math.ceil(rect.x1 * gpu) - gx0 + 2, gh = Math.ceil(rect.z1 * gpu) - gz0 + 2;
  const gl = new Float32Array(gw * gh), gwm = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) {
    const z = (gz0 + j) / gpu;
    for (let i = 0; i < gw; i++) {
      const x = (gx0 + i) / gpu;
      gl[j * gw + i] = (meadowField(x, z, inp.tint.scale, inp.seed + 301) - 0.5) * 2 * inp.tint.lightness;
      gwm[j * gw + i] = (meadowField(x, z, inp.tint.scale * 1.7, inp.seed + 977) - 0.5) * 2 * inp.tint.warmth;
    }
  }
  for (let j = 0; j < height; j++) {
    const gz = (rect.z0 + (j + 0.5) / tpu) * gpu - gz0, j0 = Math.floor(gz), fz = gz - j0;
    for (let i = 0; i < width; i++) {
      const gx = (rect.x0 + (i + 0.5) / tpu) * gpu - gx0, i0 = Math.floor(gx), fx = gx - i0;
      const at = (g: Float32Array) => {
        const a = g[j0 * gw + i0] * (1 - fx) + g[j0 * gw + i0 + 1] * fx;
        const b = g[(j0 + 1) * gw + i0] * (1 - fx) + g[(j0 + 1) * gw + i0 + 1] * fx;
        return a * (1 - fz) + b * fz;
      };
      const l = at(gl), wm = at(gwm);
      const o = (j * width + i) * 3;
      mul[o] = 1 + l + wm;
      mul[o + 1] = 1 + l + wm * 0.15;
      mul[o + 2] = 1 + l - wm;
    }
  }
  // soft pools, each only over its own bounding box
  for (const oc of inp.occluders) {
    if (oc.strength <= 0 || oc.r <= 0) continue;
    const i0 = Math.max(0, Math.floor((oc.x - oc.r - rect.x0) * tpu)), i1 = Math.min(width - 1, Math.ceil((oc.x + oc.r - rect.x0) * tpu));
    const j0 = Math.max(0, Math.floor((oc.z - oc.r - rect.z0) * tpu)), j1 = Math.min(height - 1, Math.ceil((oc.z + oc.r - rect.z0) * tpu));
    for (let j = j0; j <= j1; j++) {
      const z = rect.z0 + (j + 0.5) / tpu;
      for (let i = i0; i <= i1; i++) {
        const x = rect.x0 + (i + 0.5) / tpu;
        const dist = Math.hypot(x - oc.x, z - oc.z) / oc.r;
        const a = oc.strength * poolFalloff(dist, oc.soft);
        if (a <= 0) continue;
        const o = (j * width + i) * 3;
        for (let c = 0; c < 3; c++) mul[o + c] *= 1 - a * (1 - inp.shade[c]);
      }
    }
  }
  const data = new Uint8Array(width * height * 4);
  for (let p = 0, q = 0; p < width * height; p++, q += 3) {
    for (let c = 0; c < 3; c++) data[p * 4 + c] = Math.round(clamp(mul[q + c] * 0.5, 0, 1) * 255);
    data[p * 4 + 3] = 255;
  }
  // a tiny deterministic dither of the lowest bit hides 8-bit banding on the slow gradients
  for (let p = 0; p < width * height; p++) {
    const h = hash2(p, inp.seed) & 1;
    for (let c = 0; c < 3; c++) if (data[p * 4 + c] > 0 && data[p * 4 + c] < 255 && h) data[p * 4 + c] += mul[p * 3 + c] * 127.5 > data[p * 4 + c] ? 1 : 0;
  }
  return { width, height, data, rect, texelsPerUnit: tpu };
}

/** Sample the bake the way the shader does (bilinear, clamped), returning the RGB multiplier. */
export function sampleGround(b: GroundBake, x: number, z: number): [number, number, number] {
  const fx = clamp((x - b.rect.x0) * b.texelsPerUnit - 0.5, 0, b.width - 1);
  const fz = clamp((z - b.rect.z0) * b.texelsPerUnit - 0.5, 0, b.height - 1);
  const i = Math.min(b.width - 2, Math.floor(fx)), j = Math.min(b.height - 2, Math.floor(fz));
  const tx = fx - i, tz = fz - j;
  const out: [number, number, number] = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const v = (ii: number, jj: number) => b.data[(jj * b.width + ii) * 4 + c];
    const top = v(i, j) * (1 - tx) + v(i + 1, j) * tx;
    const bot = v(i, j + 1) * (1 - tx) + v(i + 1, j + 1) * tx;
    out[c] = ((top * (1 - tz) + bot * tz) / 255) * 2;
  }
  return out;
}
