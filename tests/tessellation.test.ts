/**
 * Controlled polygon density (standards.geometry.tessellation, Technique `tessellation-by-size`).
 *
 * The defect it fixes: every sphere part was built at the standard 28 x 18 segments, so a 2 cm flower petal cost the
 * same 952 triangles as a 70 cm tree crown. Seven flower patches alone were 227 k triangles, drawn twice (main pass and
 * shadow pass) at a size of two to four pixels on the desktop. The rule: segments follow the part's size.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { parseSection } from '../src/core/content.ts';
import { partExtent, shapeGeo, tessellationScale, type GeoStandards } from '../src/render/geometry.ts';
import { PropFactory, geoStandards } from '../src/render/props.ts';
import { MaterialLibrary, createWorldUniforms } from '../src/render/materials.ts';
import { loadContent, loadPropModels } from './helpers.ts';

beforeAll(() => loadPropModels(loadContent()));

const tris = (g: THREE.BufferGeometry) => Math.floor((g.index ? g.index.count : g.attributes.position.count) / 3);
const base: GeoStandards = { sphereSegments: [28, 18], latheSegments: 24, ground: 0.4, downFacing: 0.28 };
const on: GeoStandards = { ...base, tessellation: { enabled: true, fullAt: 0.3, floor: 0.34 } };

describe('tessellationScale', () => {
  it('is 1 when the standard is off or absent, whatever the size', () => {
    expect(tessellationScale(0.01, undefined)).toBe(1);
    expect(tessellationScale(0.01, { enabled: false, fullAt: 0.3, floor: 0.34 })).toBe(1);
  });

  it('keeps full detail from fullAt up and never goes below the floor', () => {
    const t = { enabled: true, fullAt: 0.3, floor: 0.34 };
    expect(tessellationScale(0.3, t)).toBe(1);
    expect(tessellationScale(2, t)).toBe(1);
    expect(tessellationScale(0.001, t)).toBe(0.34);
  });

  it('follows the square root of the size in between, so half the size keeps about 70 % of the segments', () => {
    const t = { enabled: true, fullAt: 0.4, floor: 0.2 };
    expect(tessellationScale(0.2, t)).toBeCloseTo(Math.SQRT1_2, 6);
    expect(tessellationScale(0.1, t)).toBeCloseTo(0.5, 6);
  });

  it('treats a missing or zero size as "do not touch"', () => {
    expect(tessellationScale(0, on.tessellation)).toBe(1);
    expect(tessellationScale(Number.NaN, on.tessellation)).toBe(1);
  });
});

describe('partExtent', () => {
  it('is the largest half-extent: sphere radii, lathe radii or half height', () => {
    expect(partExtent({ shape: 'sphere', size: [0.74, 0.6, 0.72] })).toBe(0.74);
    expect(partExtent({ shape: 'sphere', size: [0.024, 0.009, 0.016] })).toBe(0.024);
    expect(partExtent({ shape: 'cylinder', size: [0.16, 1.12, 0.1] })).toBe(0.56); // a tall trunk is a big part
    expect(partExtent({ shape: 'cylinder', size: [0.006, 0.1, 0.008] })).toBeCloseTo(0.05, 9);
    expect(partExtent({ shape: 'cone', size: [0.2, 0.5] })).toBe(0.25);
  });
});

describe('shapeGeo with the standard on', () => {
  const petal = { shape: 'sphere' as const, size: [0.024, 0.009, 0.016] as number[], params: {} };
  const crown = { shape: 'sphere' as const, size: [0.74, 0.6, 0.72] as number[], params: { flat: 0.42, lumps: 0.035, seed: 3 } };

  it('a 2 cm petal drops from 952 triangles to about a tenth, a tree crown is left alone', () => {
    expect(tris(shapeGeo(petal, base))).toBe(952);
    expect(tris(shapeGeo(petal, on))).toBeLessThanOrEqual(120);
    expect(tris(shapeGeo(crown, on))).toBe(tris(shapeGeo(crown, base)));
  });

  it('the builder floors still hold (never fewer than 8 x 6 on a sphere, 8 around a lathe)', () => {
    const tiny = { shape: 'sphere' as const, size: [0.001, 0.001, 0.001] as number[], params: {} };
    expect(tris(shapeGeo(tiny, on))).toBeGreaterThanOrEqual(2 * 8 * 5);
    const stem = { shape: 'cylinder' as const, size: [0.006, 0.1, 0.008] as number[], params: {} };
    expect(tris(shapeGeo(stem, on))).toBeLessThan(tris(shapeGeo(stem, base)));
    expect(tris(shapeGeo(stem, on))).toBeGreaterThan(0);
  });

  it('an explicit params.seg multiplier still applies on top of the size rule', () => {
    const coarse = { ...petal, params: { seg: 0.1 } };
    expect(tris(shapeGeo(coarse, on))).toBeLessThanOrEqual(tris(shapeGeo(petal, on)));
  });

  it('every vertex stays finite with unit-length smooth normals', () => {
    const g = shapeGeo(petal, on);
    for (let i = 0; i < g.attributes.position.count; i++) {
      const n = g.attributes.normal;
      expect(Number.isFinite(g.attributes.position.getX(i))).toBe(true);
      expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeGreaterThan(0.99);
    }
  });
});

describe('the shipped standard', () => {
  const c = loadContent();
  const trisOf = (objectId: string, content = c) => {
    const f = new PropFactory(content, new MaterialLibrary(content, createWorldUniforms()));
    const def = content.objects.objects[objectId];
    return f.geometry(objectId, def.defaultVariant).reduce((t, g) => t + tris(g.geometry), 0);
  };

  it('is on, and the scene stays far under the old flower-patch cost', () => {
    expect(geoStandards(c).tessellation?.enabled).toBe(true);
    const off = structuredClone(c);
    off.standards.geometry.tessellation.enabled = false;
    for (const v of Object.values(off.objects.objects.flower_patch.variants)) delete v.model; // the procedural parts the standard governs
    expect(trisOf('flower_patch', off)).toBeGreaterThan(30000); // the defect: 25 petals + 5 centres at 952 each
    expect(trisOf('flower_patch')).toBeLessThan(8000);
  });

  it('leaves the big silhouettes alone: a tree is not coarser than before', () => {
    const off = structuredClone(c);
    off.standards.geometry.tessellation.enabled = false;
    const before = trisOf('tree_round', off);
    const after = trisOf('tree_round');
    expect(after).toBeLessThanOrEqual(before);
    expect(after).toBeGreaterThan(before * 0.7); // crowns keep their segments; only small parts (twigs, stems) shrink
  });

  it('an older standards section without a tessellation block parses to "off", so old content renders as it did', () => {
    const old = structuredClone(c.standards) as unknown as { geometry: Record<string, unknown> };
    delete old.geometry.tessellation;
    const r = parseSection('standards', old);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.geometry.tessellation.enabled).toBe(false);
  });
});
