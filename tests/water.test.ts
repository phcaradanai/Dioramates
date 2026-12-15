import * as THREE from 'three';
import envContent from '../content/environment.json' with { type: 'json' };
import { describe, expect, it } from 'vitest';
import {
  DebrisPool, FLOAT_BASE, RippleBuffer, pondSdf, ringLife, ringProfile,
  type PondRect,
} from '../src/core/waterLayers.ts';
import { DEBRIS_SLOTS, FloatingSchema, RIPPLE_SLOTS, WaterLayersSchema } from '../src/core/waterSchema.ts';
import { createWorldUniforms } from '../src/render/materials.ts';
import { WaterSurface, type WaterEnv, type WaterParams } from '../src/render/water.ts';

const RECT: PondRect = { cx: 4, cz: 2, hx: 0.57, hz: 0.57, radius: 0.26, y: -0.075 };
const layers = WaterLayersSchema.parse({});
const floating = FloatingSchema.parse({});
const calm = { windX: 0, windZ: 0, gust: 0 };
const out: [number, number] = [0, 0];

const params = (over: Partial<WaterParams> = {}): WaterParams => ({
  shallow: new THREE.Color('#9fd8e6'), deep: new THREE.Color('#4f8fa8'), foam: new THREE.Color('#ffffff'),
  opacity: 0.94, waveSpeed: 1, waveScale: 1, rippleStrength: 1,
  layers, floating,
  leafColors: [new THREE.Color('#c96f2b'), new THREE.Color('#6a9a3a')], petalColors: [new THREE.Color('#f2b6c6')],
  ...over,
});

const surface = (rect: PondRect = RECT, over: Partial<WaterParams> = {}) =>
  new WaterSurface(new THREE.PlaneGeometry(1, 1), rect, params(over), createWorldUniforms());

describe('pondSdf', () => {
  it('is negative inside, positive outside, and its gradient points out of the pond', () => {
    expect(pondSdf(RECT, 4, 2, out)).toBeLessThan(-0.2);
    expect(pondSdf(RECT, 4, 2 + 0.57 + 0.1, out)).toBeCloseTo(0.1, 5);
    expect([out[0], out[1]]).toEqual([0, 1]);
    // the rounded corner is cut: the rect corner itself is outside
    expect(pondSdf(RECT, 4 + 0.57, 2 + 0.57, out)).toBeGreaterThan(0.05);
  });
});

describe('RippleBuffer', () => {
  it('clamps strength and rejects points outside its own pond', () => {
    const b = new RippleBuffer(RECT, layers);
    const slot = b.push(4, 2, 99, 0);
    expect(b.power[slot]).toBeCloseTo(layers.strengthMax, 6);
    expect(b.push(5, 2, 0.5, 0)).toBe(-1);
    expect(b.push(4, 2, 0, 0)).toBe(-1);
    expect(b.push(4, 2, -1, 0)).toBe(-1);
    expect(b.push(4, 2, Number.NaN, 0)).toBe(-1);
  });

  it('never holds more live rings than its limit, and a stronger event recycles the weakest', () => {
    const b = new RippleBuffer(RECT, layers);
    b.setLimit(6);
    for (let i = 0; i < 40; i++) b.push(4 + (i % 5) * 0.05, 2, 0.1 + 0.01 * i, 0);
    expect(b.live(0.01)).toBeLessThanOrEqual(6);
    const before = Math.min(...Array.from(b.power.subarray(0, 6)));
    const strong = b.push(4, 2, 1, 0.01, true);
    expect(strong).toBeGreaterThanOrEqual(0);
    expect(Math.min(...Array.from(b.power.subarray(0, 6)))).toBeGreaterThan(before);
    // a weaker event than everything alive is dropped rather than evicting
    const dropped = new RippleBuffer(RECT, layers);
    dropped.setLimit(2);
    dropped.push(4, 2, 1, 0, false);
    dropped.push(4.1, 2, 1, 0, false);
    expect(dropped.push(3.9, 2, 0.05, 0.01)).toBe(-1);
  });

  it('keeps the reserved slots free from rain and lets a creature ring use them', () => {
    const b = new RippleBuffer(RECT, layers);
    b.setLimit(10);
    for (let i = 0; i < 30; i++) b.push(4, 2, 0.2, 0, false, 4);
    expect(b.live(0)).toBe(6);
    expect(b.push(4.1, 2, 0.5, 0)).toBeGreaterThanOrEqual(0);
    expect(b.live(0)).toBe(7);
  });

  it('adds one weaker echo to a strong event only', () => {
    const b = new RippleBuffer(RECT, layers);
    b.push(4, 2, 0.4, 0);
    expect(b.live(0.5)).toBe(1);
    b.push(4.2, 2, 1, 0);
    expect(b.live(0.5)).toBe(3);
    const echo = Array.from(b.power).filter((p) => p > 0 && p < 1 && Math.abs(p - 0.55) < 1e-6);
    expect(echo).toHaveLength(1);
  });

  it('lets every ring decay to nothing', () => {
    const b = new RippleBuffer(RECT, layers);
    b.push(4, 2, 1.5, 0);
    expect(b.live(1)).toBeGreaterThan(0);
    expect(b.live(layers.rippleLife[1] + 0.5)).toBe(0);
    expect(ringProfile(1.5, ringLife(1.5, layers.rippleLife) + 0.01, 0.2, layers)).toBe(0);
  });

  it('keeps two ponds independent: a ring of one never lands in the other', () => {
    const other: PondRect = { ...RECT, cx: 7 };
    const a = new RippleBuffer(RECT, layers), b = new RippleBuffer(other, layers);
    expect(b.push(4, 2, 1, 0)).toBe(-1);
    expect(a.push(4, 2, 1, 0)).toBeGreaterThanOrEqual(0);
    expect(b.live(0.1)).toBe(0);
    expect(a.live(0.1)).toBeGreaterThan(0);
  });

  it('bumps its version only when a slot changed', () => {
    const b = new RippleBuffer(RECT, layers);
    const v = b.version;
    b.push(10, 10, 1, 0);
    expect(b.version).toBe(v);
    b.push(4, 2, 0.3, 0);
    expect(b.version).toBeGreaterThan(v);
  });
});


describe('DebrisPool', () => {
  const sim = (pool: DebrisPool, seconds: number, env = calm, rings: RippleBuffer | null = null) => {
    const tint = () => 0;
    for (let t = 0; t < seconds; t += 1 / 30) {
      pool.feed(1 / 30, 1, env, tint);
      pool.step(1 / 30, t, env, rings);
    }
  };

  it('rejects pieces that land outside the open water', () => {
    const p = new DebrisPool(RECT, floating, 1);
    expect(p.land(0, 5, 2, 0)).toBe(false);
    expect(p.land(0, 4, 2 + 0.57, 0)).toBe(false); // on the foam line
    expect(p.land(0, 4, 2, 0)).toBe(true);
    expect(p.count).toBe(1);
  });

  it('never exceeds its cap, recycling the oldest', () => {
    const cfg = FloatingSchema.parse({ cap: 5 });
    const p = new DebrisPool(RECT, cfg, 2);
    for (let i = 0; i < 40; i++) {
      p.land(0, 4 + (i % 7) * 0.04 - 0.12, 2, 0);
      p.step(0.1, i * 0.1, calm, null);
    }
    expect(p.count).toBe(5);
    expect(FloatingSchema.safeParse({ cap: DEBRIS_SLOTS + 1 }).success).toBe(false);
  });

  it('stays inside the pond and never below the surface in a steady wind, for minutes', () => {
    const p = new DebrisPool(RECT, floating, 3);
    const rings = new RippleBuffer(RECT, layers);
    const wind = { windX: 0.6, windZ: -0.4, gust: 1 }; // far stronger than the content wind
    for (let i = 0; i < 12; i++) p.land(i % 2 as 0 | 1, 4 + (i % 4) * 0.1 - 0.15, 2 + Math.floor(i / 4) * 0.1 - 0.1, 0);
    let t = 0;
    for (let s = 0; s < 40 * 30; s++, t += 1 / 30) {
      if (s % 20 === 0) rings.push(4 + Math.sin(s) * 0.3, 2 + Math.cos(s) * 0.3, 1.2, t);
      p.step(1 / 30, t, wind, rings);
      for (let i = 0; i < p.count; i++) {
        expect(pondSdf(RECT, p.x[i], p.z[i], out)).toBeLessThanOrEqual(0);
        expect(p.y[i]).toBeGreaterThanOrEqual(RECT.y + FLOAT_BASE - 0.004 - 1e-6);
        expect(Number.isFinite(p.x[i] + p.z[i] + p.y[i])).toBe(true);
      }
    }
    expect(p.count).toBeGreaterThan(0);
  });

  it('spreads over the pond under a steady wind instead of piling into the lee corner', () => {
    const cfg = FloatingSchema.parse({ ...envContent.vfx.floating, initial: 0, shoreRate: 0, lifeOnWater: 1e6 });
    const p = new DebrisPool(RECT, cfg, 11);
    for (let i = 0; i < 6; i++) p.land((i % 2) as 0 | 1, 4 + Math.cos(i * 1.05) * 0.3, 2 + Math.sin(i * 1.05) * 0.3, 0);
    const wind = { windX: 0.12, windZ: -0.07, gust: 0.3 };
    let t = 0, nearBank = 0, samples = 0;
    const spread = () => {
      let cx = 0, cz = 0;
      for (let i = 0; i < p.count; i++) { cx += p.x[i]; cz += p.z[i]; }
      cx /= p.count; cz /= p.count;
      let v = 0;
      for (let i = 0; i < p.count; i++) v += (p.x[i] - cx) ** 2 + (p.z[i] - cz) ** 2;
      return Math.sqrt(v / p.count);
    };
    const spreads: number[] = [];
    for (let s = 0; s < 150 * 30; s++, t += 1 / 30) {
      p.step(1 / 30, t, wind, null);
      if (s > 30 * 30 && s % 30 === 0) {
        for (let i = 0; i < p.count; i++) { samples++; if (-pondSdf(RECT, p.x[i], p.z[i], out) < 0.1) nearBank++; }
        spreads.push(spread());
      }
    }
    // fewer than a fifth of the sightings are within 10 cm of the bank, and the group stays spread out
    expect(nearBank / samples).toBeLessThan(0.2);
    expect(spreads.reduce((a, b) => a + b, 0) / spreads.length).toBeGreaterThan(0.12);
  });

  it('drifts downwind and never freezes', () => {
    const p = new DebrisPool(RECT, floating, 4);
    p.land(0, 3.7, 2, 0);
    const wind = { windX: 0.19, windZ: 0, gust: 0 };
    let t = 0;
    for (; t < 6; t += 1 / 30) p.step(1 / 30, t, wind, null);
    expect(p.x[0]).toBeGreaterThan(3.7 + 0.1);
    const x = p.x[0], z = p.z[0], yaw = p.yaw[0];
    for (; t < 12; t += 1 / 30) p.step(1 / 30, t, calm, null);
    expect(Math.hypot(p.x[0] - x, p.z[0] - z)).toBeGreaterThan(0.01); // the current keeps it moving in a calm
    expect(p.yaw[0]).not.toBe(yaw);
  });

  it('shows fully, then fades and is removed after lifeOnWater + fade', () => {
    const cfg = FloatingSchema.parse({ lifeOnWater: 10, fade: 2, initial: 0, shoreRate: 0 });
    const p = new DebrisPool(RECT, cfg, 5);
    p.land(0, 4, 2, 0);
    let t = 0;
    for (; t < 9.9; t += 0.1) p.step(0.1, t, calm, null);
    expect(p.shown(0)).toBeCloseTo(1, 4);
    for (; t < 11; t += 0.1) p.step(0.1, t, calm, null);
    expect(p.count).toBe(1);
    expect(p.shown(0)).toBeLessThan(0.6);
    for (; t < 12.5; t += 0.1) p.step(0.1, t, calm, null);
    expect(p.count).toBe(0);
  });

  it('seeds a few pieces once and keeps wind-blown litter under ambientMax', () => {
    const cfg = FloatingSchema.parse({ initial: 3, ambientMax: 4, shoreRate: 30, lifeOnWater: 1e6 });
    const p = new DebrisPool(RECT, cfg, 6);
    sim(p, 120, { windX: 0.2, windZ: 0.1, gust: 0.5 });
    expect(p.count).toBe(4);
  });

  it('lets no litter in when the season has none', () => {
    const p = new DebrisPool(RECT, FloatingSchema.parse({ initial: 0 }), 7);
    for (let t = 0; t < 300; t += 1 / 30) p.feed(1 / 30, 0, calm, () => 0);
    expect(p.count).toBe(0);
  });
});

describe('WaterSurface', () => {
  const env = (over: Partial<WaterEnv> = {}): WaterEnv => ({ rain: 0, windX: 0.1, windZ: 0, gust: 0, litter: 0, quality: 1, ...over });

  it('rings a foot or landing on the bank, weaker with distance, and not a rest or a step in the open water', () => {
    const w = surface();
    const edge = RECT.cz - RECT.hz; // north bank
    expect(w.contact(4, edge - 0.1, 0.8, 0, 'land')).toBe(true);
    expect(w.contact(4, edge - 0.1, 0.8, 0, 'rest')).toBe(false);
    expect(w.contact(4, edge - 0.1, 0.8, 0, 'bump')).toBe(false);
    expect(w.contact(4, edge - layers.bankReach - 0.05, 0.8, 0, 'land')).toBe(false);
    expect(w.contact(4, 2, 0.8, 0, 'step')).toBe(false); // inside: the caller's own ripple handles it
    const w2 = surface();
    w2.contact(4, edge - 0.02, 0.5, 0, 'step');
    w2.contact(4, edge - 0.28, 0.5, 0, 'step');
    const powers = Array.from(w2.ripples.power).filter((p) => p > 0).sort((a, b) => b - a);
    expect(powers).toHaveLength(2);
    expect(powers[0]).toBeGreaterThan(powers[1]);
    // the ring starts in the water, not on the bank
    for (let i = 0; i < RIPPLE_SLOTS; i++) if (w2.ripples.power[i] > 0) expect(w2.ripples.z[i]).toBeGreaterThan(edge);
  });

  it('keeps a landed leaf: accepted inside, refused outside', () => {
    const w = surface();
    expect(w.land('leaf', 4.1, 2, 0)).toBe(true);
    expect(w.land('petal', 4.1, 2.1, 0)).toBe(true);
    expect(w.land('leaf', 6, 2, 0)).toBe(false);
    expect(w.debris.count).toBe(2);
  });

  it('draws the debris with a single instanced mesh and hides it when empty', () => {
    const w = surface();
    const meshes: THREE.InstancedMesh[] = [];
    w.mesh.traverse((o) => { if ((o as THREE.InstancedMesh).isInstancedMesh) meshes.push(o as THREE.InstancedMesh); });
    expect(meshes).toHaveLength(1);
    w.update(1 / 60, 0, env());
    const seeded = meshes[0].count;
    expect(seeded).toBe(floating.initial);
    w.debris.clear();
    w.update(1 / 60, 0.02, env());
    expect(meshes[0].visible).toBe(false);
  });

  it('starts rain rings from real impacts, capped per frame and never evicting', () => {
    const w = surface();
    // more impacts in one frame than the cap: the rest are dropped, not queued, and every ring is inside the pond
    let ok = 0;
    for (let i = 0; i < 12; i++) if (w.rainHit(3.9 + i * 0.04, 2.1, 0)) ok++;
    expect(ok).toBe(layers.rainRippleCapPerFrame);
    for (let i = 0; i < RIPPLE_SLOTS; i++) if (w.ripples.power[i] > 0) expect(pondSdf(RECT, w.ripples.x[i], w.ripples.z[i], out)).toBeLessThan(0);
    // the budget resets on the next frame, and a miss outside the pond consumes nothing
    w.update(1 / 60, 1 / 60, env());
    expect(w.rainHit(4.2, 2, 1 / 60)).toBe(true);
    expect(w.rainHit(6, 2, 1 / 60)).toBe(false);
    // hammering rain never takes the reserve, so a creature ring always finds room
    for (let f = 0; f < 30; f++) {
      const t = (f + 2) / 60;
      w.update(1 / 60, t, env());
      for (let i = 0; i < 8; i++) w.rainHit(3.7 + (i % 9) * 0.05, 2.2 - (i % 3) * 0.05, t);
    }
    expect(w.ripples.live(31 / 60)).toBeLessThanOrEqual(w.ripples.limit - layers.rainRippleReserve);
    expect(w.ripples.push(4, 2, 0.6, 31 / 60)).toBeGreaterThanOrEqual(0);
  });

  it('makes the same impact point always start the same ring (no RNG state)', () => {
    const a = surface(), b = surface();
    expect(a.rainHit(4.05, 2.1, 0)).toBe(true);
    expect(b.rainHit(4.05, 2.1, 0)).toBe(true);
    expect(Array.from(a.ripples.power).filter((p) => p > 0)).toEqual(Array.from(b.ripples.power).filter((p) => p > 0));
  });

  it('keeps pond buffers separate and `contains` as before', () => {
    const a = surface(), b = surface({ ...RECT, cx: 7 });
    expect(b.rect.cx).toBe(7);
    a.ripple(4, 2, 1, 0);
    expect(a.ripples.live(0.1)).toBeGreaterThan(0);
    expect(b.ripples.live(0.1)).toBe(0);
    expect(a.contains(4, 2)).toBe(true);
    expect(a.contains(4 + RECT.hx + 0.05, 2)).toBe(false);
    expect(a.contains(4 + RECT.hx + 0.05, 2, 0.1)).toBe(true);
  });
});
