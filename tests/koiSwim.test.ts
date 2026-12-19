import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng.ts';
import { KOI_MARGIN, spawnKoi, stepKoi, type Koi, type KoiTuning, type KoiWorld } from '../src/core/koiSwim.ts';

const TUNING: KoiTuning = {
  cruise: 0.3,
  burst: 0.55,
  accel: 0.2,
  turnRate: 1.4,
  cruiseSeconds: [8, 14],
  sipEvery: [40, 70],
  beatHz: 1.6,
};

/** Two overlapping pond rects, one connected water body. Separate pools would keep each koi in its own pool. */
const RECTS = [
  { cx: 1, cz: 2, hx: 0.9, hz: 0.7 },
  { cx: 2.2, cz: 2, hx: 0.7, hz: 0.4 },
];

function worldOf(others: { x: number; z: number }[] = []): KoiWorld {
  const contains = (x: number, z: number, margin: number) =>
    RECTS.some((r) => Math.abs(x - r.cx) <= r.hx - margin && Math.abs(z - r.cz) <= r.hz - margin);
  return {
    contains,
    others,
    sample(rng: Rng, margin: number) {
      for (let i = 0; i < 200; i++) {
        const r = RECTS[Math.floor(rng.next() * RECTS.length)];
        const x = r.cx + (rng.next() * 2 - 1) * (r.hx - margin);
        const z = r.cz + (rng.next() * 2 - 1) * (r.hz - margin);
        if (contains(x, z, margin)) return { x, z };
      }
      return null;
    },
  };
}

function koiAt(seed: number, others: { x: number; z: number }[] = []): Koi {
  const world = worldOf(others);
  const k = spawnKoi(world, new Rng(seed), TUNING, 0.05);
  if (!k) throw new Error('no spawn point');
  return k;
}

describe('koi swimming model (ADR 0085)', () => {
  it('spawns inside the water and keeps every koi inside it for ten minutes of simulated time', () => {
    for (let seed = 1; seed <= 4; seed++) {
      const k = koiAt(seed);
      const world = worldOf();
      expect(world.contains(k.x, k.z, KOI_MARGIN)).toBe(true);
      for (let step = 0; step < 600 * 30; step++) {
        stepKoi(k, 1 / 30, world, TUNING);
        expect(world.contains(k.x, k.z, 0)).toBe(true);
      }
    }
  });

  it('faces its real direction of travel: each step moves the koi exactly along its heading', () => {
    const k = koiAt(3);
    const world = worldOf();
    let checked = 0;
    for (let i = 0; i < 3000; i++) {
      const x0 = k.x, z0 = k.z;
      stepKoi(k, 1 / 30, world, TUNING);
      const dx = k.x - x0, dz = k.z - z0;
      const moved = Math.hypot(dx, dz);
      if (moved > 1e-4) {
        const travel = Math.atan2(dz, dx);
        let err = Math.abs(travel - k.heading) % (Math.PI * 2);
        if (err > Math.PI) err = Math.PI * 2 - err;
        expect(err).toBeLessThan(1e-6);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(500);
  });

  it('turns smoothly: heading never changes faster than the authored turn rate', () => {
    const k = koiAt(5);
    const world = worldOf();
    for (let i = 0; i < 3000; i++) {
      const h0 = k.heading;
      stepKoi(k, 1 / 30, world, TUNING);
      let d = Math.abs(k.heading - h0) % (Math.PI * 2);
      if (d > Math.PI) d = Math.PI * 2 - d;
      expect(d).toBeLessThanOrEqual(TUNING.turnRate / 30 + 1e-9);
    }
  });

  it('accelerates and decelerates within the authored limit, and does not jump in speed', () => {
    const k = koiAt(7);
    const world = worldOf();
    const dt = 1 / 30;
    for (let i = 0; i < 6000; i++) {
      const s0 = k.speed;
      stepKoi(k, dt, world, TUNING);
      // Tail bursts accelerate at four times the cruise limit; a glide's drag is proportional to speed.
      const limit = 4 * TUNING.accel * dt + 0.9 * s0 * dt + 1e-9;
      expect(Math.abs(k.speed - s0)).toBeLessThanOrEqual(limit);
    }
  });

  it('shows every behaviour over a long run: cruise, glide bursts, rests and surface sips, with ripples on arrival at the surface', () => {
    const k = koiAt(11);
    const world = worldOf();
    const seen = new Set<string>();
    let ripples = 0;
    let maxSpeed = 0;
    let meanSum = 0;
    const steps = 900 * 30;
    for (let i = 0; i < steps; i++) {
      if (stepKoi(k, 1 / 30, world, TUNING)) ripples++;
      seen.add(k.mode);
      maxSpeed = Math.max(maxSpeed, k.speed);
      meanSum += k.speed;
    }
    expect([...seen].sort()).toEqual(['cruise', 'glide', 'rest', 'sip']);
    expect(ripples).toBeGreaterThan(3);
    expect(maxSpeed).toBeLessThanOrEqual(TUNING.burst + 1e-6);
    const mean = meanSum / steps;
    expect(mean).toBeGreaterThan(0.1);
    expect(mean).toBeLessThan(TUNING.cruise);
  });

  it('roams a good part of the pond instead of looping on the spot', () => {
    const k = koiAt(13);
    const world = worldOf();
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < 900 * 30; i++) {
      stepKoi(k, 1 / 30, world, TUNING);
      minX = Math.min(minX, k.x); maxX = Math.max(maxX, k.x);
      minZ = Math.min(minZ, k.z); maxZ = Math.max(maxZ, k.z);
    }
    expect(maxX - minX).toBeGreaterThan(0.6);
    expect(maxZ - minZ).toBeGreaterThan(0.6);
  });

  it('is deterministic for the same seed and independent between koi', () => {
    const a = koiAt(21), b = koiAt(21);
    const world = worldOf();
    for (let i = 0; i < 300; i++) {
      stepKoi(a, 1 / 30, world, TUNING);
      stepKoi(b, 1 / 30, world, TUNING);
    }
    expect(a.x).toBe(b.x);
    expect(a.z).toBe(b.z);
    expect(a.tailPhase).toBe(b.tailPhase);
    const c = koiAt(22);
    expect(c.x).not.toBe(a.x);
  });

  it('keeps the tail beat and body wave continuous and bounded', () => {
    const k = koiAt(31);
    const world = worldOf();
    for (let i = 0; i < 1500; i++) {
      stepKoi(k, 1 / 30, world, TUNING);
      expect(k.amp).toBeGreaterThanOrEqual(0);
      expect(k.amp).toBeLessThanOrEqual(1);
      expect(k.tailPhase).toBeGreaterThanOrEqual(0);
      expect(k.tailPhase).toBeLessThan(Math.PI * 2);
    }
  });

  it('separates from a close neighbour instead of sitting on top of it', () => {
    const k = koiAt(41);
    const neighbour = { x: k.x + 0.05, z: k.z };
    const world = worldOf([neighbour]);
    const d0 = Math.hypot(k.x - neighbour.x, k.z - neighbour.z);
    for (let i = 0; i < 60; i++) stepKoi(k, 1 / 30, world, TUNING);
    expect(Math.hypot(k.x - neighbour.x, k.z - neighbour.z)).toBeGreaterThan(d0);
  });
});
