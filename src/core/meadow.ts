/**
 * Meadow structure (Milestone 02, Technique `instanced-vegetation-clusters`).
 *
 * Grass does not grow evenly: it grows in clumps, thicker where the soil is rich, with bare patches between;
 * flowers come in drifts of one colour. These pure functions place that structure from the WORLD position alone
 * (never the tile), so the pattern is continuous across tile seams, deterministic for a seed, and independent of
 * the order tiles are built in. The renderer (`src/render/scatter.ts`) and the ground bake (`ground.ts`) read the
 * same field, so a lush patch is both greener underfoot and denser with grass.
 */
import { Rng, clamp, hash2, noise3 } from './rng.ts';

export interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

/** A candidate place for a clump or a drift. `k` and `k2` are two independent uniform randoms for the caller. */
export interface Spot {
  x: number;
  z: number;
  k: number;
  k2: number;
  /** a seed for the caller's own sub-stream (so a spot's contents never depend on build order) */
  seed: number;
}

/**
 * Smooth field over the ground in [0, 1]: lush (near 1) and dry (near 0) patches about `scale` units across.
 * Two octaves of value noise, stretched so the whole range is used (value noise alone clusters near the middle).
 */
export function meadowField(x: number, z: number, scale: number, seed: number): number {
  const f = 1 / Math.max(1e-3, scale);
  const a = noise3(x * f, 0.31, z * f, seed);
  const b = noise3(x * f * 2.1 + 17.3, 1.7, z * f * 2.1 - 9.1, seed + 11);
  return clamp(0.5 + (a * 0.72 + b * 0.28) * 0.95, 0, 1);
}

/**
 * One candidate per square of side `spacing` of the world grid, jittered inside its square (`jitter` 0 = grid
 * centres, 1 = anywhere in the square). Only spots inside `rect` (half-open) are returned, so two neighbouring
 * rects never share a spot.
 */
export function jitteredSpots(rect: Rect, spacing: number, seed: number, jitter = 0.85): Spot[] {
  const out: Spot[] = [];
  const i0 = Math.floor(rect.x0 / spacing) - 1, i1 = Math.ceil(rect.x1 / spacing) + 1;
  const j0 = Math.floor(rect.z0 / spacing) - 1, j1 = Math.ceil(rect.z1 / spacing) + 1;
  for (let i = i0; i <= i1; i++) {
    for (let j = j0; j <= j1; j++) {
      const s = hash2(hash2(i, j), seed | 0);
      const rng = new Rng(s);
      const x = (i + 0.5 + (rng.next() - 0.5) * jitter) * spacing;
      const z = (j + 0.5 + (rng.next() - 0.5) * jitter) * spacing;
      if (x < rect.x0 || x >= rect.x1 || z < rect.z0 || z >= rect.z1) continue;
      out.push({ x, z, k: rng.next(), k2: rng.next(), seed: s });
    }
  }
  return out;
}

const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Probability that a clump / drift at a place with this field value exists: bare when dry, certain when lush. */
export function keepChance(field: number, floor: number): number {
  return floor + (1 - floor) * smooth(0.28, 0.72, field);
}
