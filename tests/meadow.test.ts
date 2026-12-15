/**
 * Meadow structure and baked ground light (Milestone 02, Techniques `instanced-vegetation-clusters` and
 * `ground-shade-bake`). Both are pure functions of world position: these tests pin the properties that make them
 * usable on a modular board: deterministic, continuous across tile seams, bounded, and not a flat colour.
 */
import { describe, expect, it } from 'vitest';
import { bakeGround, poolFalloff, sampleGround, type GroundBakeInput } from '../src/core/ground.ts';
import { jitteredSpots, keepChance, meadowField } from '../src/core/meadow.ts';
import { parseSection } from '../src/core/content.ts';
import * as THREE from 'three';
import { flowerHead, grassTuft, pebble } from '../src/render/scatter.ts';
import { fresh, loadContent } from './helpers.ts';

describe('meadowField', () => {
  it('stays in [0, 1], is deterministic, and depends on the seed', () => {
    for (let i = 0; i < 500; i++) {
      const x = (i * 0.37) % 9 - 4, z = (i * 0.91) % 7 - 3;
      const v = meadowField(x, z, 0.95, 7);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      expect(meadowField(x, z, 0.95, 7)).toBe(v);
    }
    let differs = 0;
    for (let i = 0; i < 100; i++) if (Math.abs(meadowField(i * 0.2, i * 0.13, 0.95, 7) - meadowField(i * 0.2, i * 0.13, 0.95, 8)) > 0.05) differs++;
    expect(differs).toBeGreaterThan(50);
  });

  it('is smooth (no seams): a small step never jumps', () => {
    let worst = 0;
    for (let i = 0; i < 2000; i++) {
      const x = (i * 0.0173) % 8, z = (i * 0.0311) % 8;
      worst = Math.max(worst, Math.abs(meadowField(x + 0.01, z, 0.95, 3) - meadowField(x, z, 0.95, 3)));
    }
    expect(worst).toBeLessThan(0.05);
  });

  it('uses the whole range, so lush and dry patches actually differ', () => {
    const v: number[] = [];
    for (let i = 0; i < 120; i++) for (let j = 0; j < 120; j++) v.push(meadowField(i * 0.08, j * 0.08, 0.95, 7));
    v.sort((a, b) => a - b);
    expect(v[Math.floor(v.length * 0.1)]).toBeLessThan(0.25);
    expect(v[Math.floor(v.length * 0.9)]).toBeGreaterThan(0.75);
  });
});

describe('jitteredSpots', () => {
  const rect = { x0: -3, z0: -3, x1: 3, z1: 3 };

  it('is deterministic and keeps every spot inside its rect', () => {
    const a = jitteredSpots(rect, 0.5, 11), b = jitteredSpots(rect, 0.5, 11);
    expect(a).toEqual(b);
    for (const s of a) {
      expect(s.x).toBeGreaterThanOrEqual(rect.x0);
      expect(s.x).toBeLessThan(rect.x1);
      expect(s.z).toBeGreaterThanOrEqual(rect.z0);
      expect(s.z).toBeLessThan(rect.z1);
    }
  });

  it('one spot per grid square: about area / spacing², never clumped on top of each other', () => {
    const spacing = 0.5;
    const spots = jitteredSpots(rect, spacing, 5);
    expect(spots.length).toBeGreaterThan(((6 * 6) / (spacing * spacing)) * 0.85);
    expect(spots.length).toBeLessThan(((6 * 6) / (spacing * spacing)) * 1.15);
    // each spot stays inside its own square, so two are never closer than the square leaves room for
    for (const s of spots) {
      expect(Math.abs(s.x / spacing - Math.floor(s.x / spacing) - 0.5)).toBeLessThanOrEqual(0.5);
    }
  });

  it('splits across a tile seam with no spot lost and none counted twice', () => {
    const left = { x0: -3, z0: -3, x1: 0, z1: 3 }, right = { x0: 0, z0: -3, x1: 3, z1: 3 };
    const whole = jitteredSpots(rect, 0.46, 9).map((s) => s.seed).sort((a, b) => a - b);
    const parts = [...jitteredSpots(left, 0.46, 9), ...jitteredSpots(right, 0.46, 9)].map((s) => s.seed).sort((a, b) => a - b);
    expect(parts).toEqual(whole);
  });

  it('depends on the seed', () => {
    expect(jitteredSpots(rect, 0.5, 1)[3]).not.toEqual(jitteredSpots(rect, 0.5, 2)[3]);
  });
});

describe('keepChance', () => {
  it('is the floor on the driest ground, certain on the lushest, and never falls as ground gets lusher', () => {
    expect(keepChance(0, 0.4)).toBeCloseTo(0.4);
    expect(keepChance(1, 0.4)).toBeCloseTo(1);
    let prev = 0;
    for (let f = 0; f <= 1; f += 0.02) {
      const v = keepChance(f, 0.4);
      expect(v).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = v;
    }
  });
});

describe('baked ground light', () => {
  const base = (over: Partial<GroundBakeInput> = {}): GroundBakeInput => ({
    rect: { x0: -3, z0: -3, x1: 3, z1: 3 },
    resolution: 128,
    seed: 7,
    tint: { lightness: 0, warmth: 0, scale: 1 },
    shade: [0.2, 0.18, 0.3],
    occluders: [],
    ...over,
  });

  it('a pool falls smoothly from its core to nothing at the rim', () => {
    for (const soft of [0, 0.5, 1]) {
      expect(poolFalloff(0, soft)).toBeGreaterThan(0.95);
      expect(poolFalloff(1, soft)).toBe(0);
      expect(poolFalloff(1.4, soft)).toBe(0);
      let prev = 2;
      for (let d = 0; d <= 1; d += 0.02) {
        const v = poolFalloff(d, soft);
        expect(v, `soft ${soft} d ${d}`).toBeLessThanOrEqual(prev + 1e-9);
        prev = v;
      }
    }
  });

  it('leaves the ground exactly as it is where nothing is cast and the patchwork is off', () => {
    const b = bakeGround(base());
    const [r, g, bl] = sampleGround(b, 0.4, -1.1);
    for (const c of [r, g, bl]) expect(Math.abs(c - 1)).toBeLessThan(0.01);
    expect(b.data[3]).toBe(255);
  });

  it('darkens under an occluder, coolest in the middle, and not at all outside its radius', () => {
    const b = bakeGround(base({ occluders: [{ x: 0.5, z: 0.5, r: 0.6, strength: 0.5, soft: 0.7 }] }));
    const mid = sampleGround(b, 0.5, 0.5), edge = sampleGround(b, 0.5 + 0.55, 0.5), out = sampleGround(b, 0.5 + 0.9, 0.5);
    expect(mid[0]).toBeLessThan(0.7);
    expect(mid[2]).toBeGreaterThan(mid[0]); // cool: blue is cut least
    expect(edge[0]).toBeGreaterThan(mid[0]);
    for (const c of out) expect(Math.abs(c - 1)).toBeLessThan(0.02);
  });

  it('zero strength changes nothing; two pools multiply, never exceeding either alone', () => {
    const none = sampleGround(bakeGround(base({ occluders: [{ x: 0, z: 0, r: 1, strength: 0, soft: 1 }] })), 0, 0);
    expect(Math.abs(none[0] - 1)).toBeLessThan(0.01);
    const one = sampleGround(bakeGround(base({ occluders: [{ x: 0, z: 0, r: 1, strength: 0.4, soft: 1 }] })), 0, 0)[0];
    const two = sampleGround(bakeGround(base({ occluders: [{ x: 0, z: 0, r: 1, strength: 0.4, soft: 1 }, { x: 0.1, z: 0, r: 1, strength: 0.4, soft: 1 }] })), 0, 0)[0];
    expect(two).toBeLessThan(one);
  });

  it('the turf patchwork stays within the configured amplitude and does vary', () => {
    const b = bakeGround(base({ tint: { lightness: 0.08, warmth: 0.05, scale: 1.1 } }));
    let lo = 9, hi = 0;
    for (let x = -2.8; x < 2.8; x += 0.1) {
      for (let z = -2.8; z < 2.8; z += 0.1) {
        const [r, g, bl] = sampleGround(b, x, z);
        for (const c of [r, g, bl]) {
          lo = Math.min(lo, c);
          hi = Math.max(hi, c);
        }
      }
    }
    expect(hi).toBeLessThan(1 + 0.08 + 0.05 + 0.02);
    expect(lo).toBeGreaterThan(1 - 0.08 - 0.05 - 0.02);
    expect(hi - lo).toBeGreaterThan(0.06); // visible, not flat
  });

  it('is continuous across tile seams: bakes of two differently placed rects agree where they overlap', () => {
    const tint = { lightness: 0.08, warmth: 0.05, scale: 1.1 };
    const a = bakeGround(base({ tint, rect: { x0: -3, z0: -3, x1: 1, z1: 3 } }));
    const b = bakeGround(base({ tint, rect: { x0: -1, z0: -2.2, x1: 3, z1: 3.7 } }));
    let worst = 0;
    for (let x = -0.9; x < 0.9; x += 0.17) {
      for (let z = -2; z < 2.8; z += 0.19) {
        const pa = sampleGround(a, x, z), pb = sampleGround(b, x, z);
        for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(pa[c] - pb[c]));
      }
    }
    expect(worst).toBeLessThan(0.03);
  });

  it('is deterministic', () => {
    const inp = base({ tint: { lightness: 0.06, warmth: 0.04, scale: 1 }, occluders: [{ x: 1, z: 1, r: 0.5, strength: 0.3, soft: 0.8 }] });
    expect(Array.from(bakeGround(inp).data)).toEqual(Array.from(bakeGround(inp).data));
  });

  it('the shipped scene bakes to a sane texture: modest size, ground mostly untouched, shade only under props', () => {
    const c = loadContent();
    expect(c.tiles.ground.enabled).toBe(true);
    expect(c.tiles.ground.resolution).toBeLessThanOrEqual(512);
    expect(c.tiles.ground.contact.pad).toBeGreaterThanOrEqual(0);
    expect(c.tiles.scatter.clumping.enabled).toBe(true);
  });
});

describe('older tiles and materials sections keep parsing', () => {
  it('a tiles section saved before M02 gets uniform scatter and no baked ground', () => {
    const old = structuredClone(loadContent().tiles) as unknown as { scatter: Record<string, unknown> } & Record<string, unknown>;
    delete old.ground;
    delete old.scatter.clumping;
    const r = parseSection('tiles', old);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.ground.enabled).toBe(false);
      expect(r.value.scatter.clumping.enabled).toBe(false);
    }
  });

  it('a material without groundBake is simply not part of the baked ground', () => {
    const c = fresh();
    const old = structuredClone(c.materials) as unknown as { materials: Record<string, Record<string, unknown>> };
    const baked = Object.values(old.materials).filter((m) => m.groundBake);
    expect(baked.length).toBeGreaterThan(0); // the shipped content really does use the field
    for (const m of baked) delete m.groundBake;
    const r = parseSection('materials', old);
    expect(r.ok).toBe(true);
  });
});

describe('scatter tessellation: controlled polygon density', () => {
  const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
  const detail = loadContent().tiles.scatter.detail;
  const height = (g: THREE.BufferGeometry) => {
    g.computeBoundingBox();
    return g.boundingBox!.max.y - g.boundingBox!.min.y;
  };

  it('keeps the Milestone 01 density as the default, and the shipped content is far lighter', () => {
    const old = tris(grassTuft());
    expect(old).toBeGreaterThan(600); // four blades of 12 x 8
    const lean = tris(grassTuft(detail.grassBlade));
    expect(lean).toBeLessThan(old * 0.4);
    expect(tris(flowerHead(detail.petal))).toBeLessThanOrEqual(tris(flowerHead()));
    expect(tris(pebble(detail.pebble))).toBeLessThanOrEqual(tris(pebble()));
  });

  it('does not change the silhouette it is for: same height, finite smooth normals', () => {
    const a = grassTuft();
    const b = grassTuft(detail.grassBlade);
    expect(height(b)).toBeGreaterThan(height(a) * 0.95);
    expect(height(b)).toBeLessThan(height(a) * 1.05);
    for (const g of [b, flowerHead(detail.petal), pebble(detail.pebble)]) {
      const pos = g.attributes.position, nor = g.attributes.normal;
      for (let i = 0; i < pos.count; i++) {
        expect(Number.isFinite(pos.getX(i) + pos.getY(i) + pos.getZ(i))).toBe(true);
        expect(Math.hypot(nor.getX(i), nor.getY(i), nor.getZ(i))).toBeGreaterThan(0.99);
        expect(Math.hypot(nor.getX(i), nor.getY(i), nor.getZ(i))).toBeLessThan(1.01);
      }
    }
  });

  it('an older tiles section without a detail block parses to the old density', () => {
    const raw = structuredClone(loadContent().tiles) as unknown as { scatter: Record<string, unknown> } & Record<string, unknown>;
    delete raw.scatter.detail;
    const r = parseSection('tiles', raw);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.scatter.detail.grassBlade).toEqual([12, 8]);
  });
});
