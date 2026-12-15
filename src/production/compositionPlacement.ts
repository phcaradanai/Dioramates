import { jitteredSpots, keepChance, meadowField, type Rect } from '../core/meadow.ts';
import { clamp, hash2 } from '../core/rng.ts';

export type Candidate = 'random' | 'symmetric' | 'golden' | 'asymmetric';
export interface Point { x: number; z: number }
interface Disk extends Point { radius: number }
export type PropKind = 'lantern' | 'tree' | 'shrub' | 'stone' | 'flower';
export interface Prop extends Disk { kind: PropKind; height: number; silhouette: number }
export const PHI = (1 + Math.sqrt(5)) / 2;
export const GOLDEN = [1 - 1 / PHI, 1 / PHI] as const;

/** One quarter turn grows the radius by φ. Coordinates are fractions of frame height. */
export function spiral(turn: number): readonly [number, number] {
  const r = 0.012 * PHI ** turn;
  const angle = Math.PI * turn / 2 - 0.52;
  return [r * Math.cos(angle), r * Math.sin(angle)];
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
function segmentDistance(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x, dz = b.z - a.z;
  const t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz);
}

interface PlacementRules {
  board: Rect;
  exclusions: readonly Disk[];
  route: { entry: Point; activity: Point; radius: number };
  gap: number;
}

type Asset = Omit<Prop, keyof Point>;
export function allowsPlacement(p: Disk, placed: readonly Disk[], rules: PlacementRules): boolean {
  const { board, exclusions, route, gap } = rules;
  return p.x - p.radius >= board.x0 && p.x + p.radius <= board.x1 &&
    p.z - p.radius >= board.z0 && p.z + p.radius <= board.z1 &&
    segmentDistance(p, route.entry, route.activity) >= p.radius + route.radius &&
    !exclusions.some((e) => distance(e, p) < e.radius + p.radius) &&
    !placed.some((q) => distance(p, q) < p.radius + q.radius + gap);
}

const inventory: readonly Asset[] = [
  { kind: 'lantern', height: 0.92, radius: 0.115, silhouette: 0.15 },
  { kind: 'tree', height: 3.1, radius: 0.19, silhouette: 0.43 },
  { kind: 'shrub', height: 0.52, radius: 0.16, silhouette: 0.17 },
  { kind: 'stone', height: 0.23, radius: 0.11, silhouette: 0.12 },
  { kind: 'flower', height: 0.24, radius: 0.065, silhouette: 0.065 },
];

export function compositionSite(tile: number, multi: boolean, bodyWidth: number): PlacementRules {
  const h = tile * (multi ? 1 : 0.5);
  return {
    board: { x0: -h, z0: -h, x1: h, z1: h },
    exclusions: [{ x: -h * 0.24, z: -h * 0.24, radius: tile * 0.145 }],
    route: { entry: { x: h, z: h }, activity: { x: h * 0.34, z: h * 0.34 }, radius: bodyWidth / 2 },
    gap: 0.025,
  };
}

interface PlacementOptions {
  seed: number;
  candidate: Candidate;
  multi: boolean;
  /** Reference-shot projection, not the currently selected inspection camera. */
  project: (x: number, y: number, z: number) => readonly [number, number];
  aspect: number;
}
export interface CompositionPlan { props: Prop[]; missing: number }

/** Reusable whole-board placement: a seeded shortlist, soft arrangement rules, hard clearance. */
export function placeComposition(rules: PlacementRules, opts: PlacementOptions): CompositionPlan {
  const { seed, candidate, multi, project, aspect } = opts;
  const { board } = rules;
  const half = board.x1;
  const symmetric = candidate === 'symmetric';
  const spots = jitteredSpots(board, half / 15, seed);
  const placed: Prop[] = [];
  const counts = multi ? [1, 4, 4, 6, 10] : [1, 2, 2, 2, 4];
  let missing = 0;
  for (const [index, asset] of inventory.entries()) {
    const focal = asset.kind === 'lantern';
    const paired = symmetric && !focal;
    const front = asset.kind === 'flower';
    const shore = asset.kind === 'stone';
    const trees = asset.kind === 'tree';
    const stride = paired ? 2 : 1;
    for (let i = 0; i < counts[index]; i += stride) {
      let best: Prop | undefined;
      let mirror: Prop | undefined;
      let bestScore = -Infinity;
      const [sx, sy] = spiral(focal ? 0 : 2 + ((index + i) % 6));
      for (let j = 0; j < spots.length; j++) {
        const s = spots[j];
        if (paired && s.x <= s.z) continue;
        const x = symmetric && focal ? (s.x + s.z) / 2 : s.x;
        const z = symmetric && focal ? x : s.z;
        const p = { ...asset, x, z };
        if (!allowsPlacement(p, placed, rules)) continue;
        const q = paired ? { ...asset, x: z, z: x } : undefined;
        if (q && (!allowsPlacement(q, placed, rules) || distance(p, q) < 2 * asset.radius + rules.gap)) continue;
        const noise = hash2(s.seed, index * 1231 + i) / 0xffffffff;
        const depth = (x + z) / (2 * half);
        let score = noise;
        if (symmetric) {
          const desired = focal ? -0.67 : trees ? -0.54 + 0.26 * (i / 2) : front ? 0.43 : -0.06;
          score = noise * 0.1 - Math.abs(depth - desired);
        } else if (candidate === 'golden') {
          const [u, v] = project(x, asset.height * 0.67, z);
          const targetU = GOLDEN[1] + (focal ? 0 : sx / aspect);
          const targetV = GOLDEN[1] + (focal ? 0 : sy);
          score = trees ? -2 * Math.abs(depth + 0.56) - 0.3 * Math.abs(u - GOLDEN[0]) :
            -2 * Math.hypot((u - targetU) * aspect, v - targetV);
          score += noise * 0.035;
        } else if (candidate === 'asymmetric') {
          // One heavy bank, a lighter opposite edge, stones along the shore and flowers in drifts.
          const bank = trees || asset.kind === 'shrub';
          const bx = half * (bank ? -0.73 : i % 3 === 0 ? -0.6 : 0.56);
          const bz = half * (bank ? -0.25 : i % 3 === 0 ? 0.62 : -0.46);
          const wet = rules.exclusions[0];
          const density = keepChance(meadowField(x, z, half * 0.53, seed), 0.15);
          score = focal ? -Math.hypot(x - half * 0.6, z + half * 0.48) / half :
            shore ? -Math.abs(distance(p, wet) - wet.radius - p.radius - 0.08) / half + noise * 0.22 :
              -Math.hypot(x - bx, z - bz) / half + density * (front ? 0.45 : 0.15);
          score += noise * 0.12;
        }
        if (score > bestScore) { best = p; mirror = q; bestScore = score; }
      }
      if (!best) missing += stride;
      else {
        placed.push(best);
        if (mirror) placed.push(mirror);
      }
    }
  }
  return { props: placed, missing };
}

export function routeClearance(rules: PlacementRules, props: readonly Prop[]): number {
  const { entry, activity, radius } = rules.route;
  // Board boundary intentionally omitted: the lane opens at the edge of the board.
  let clearance = Infinity;
  for (const disk of [...rules.exclusions, ...props]) {
    clearance = Math.min(clearance, segmentDistance(disk, entry, activity) - disk.radius - radius);
  }
  return clearance;
}
