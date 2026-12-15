/**
 * Focused tests for the bounded precipitation renderer (src/render/precipitation.ts): the pure count /
 * wrap helpers, and the observable contract of `Precipitation.update` — quality-scaled draw counts,
 * impacts reported at real collisions with the caller's `hitAt` result, quiet recycling where there is
 * no surface, wind-blown particles staying inside the bounds, and seeded (deterministic) motion.
 * Node-pure: no renderer, no window — `InstancedMesh` is only scene graph.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Precipitation, precipitationCount, wrapInto, type PrecipitationConfig, type PrecipitationHit } from '../src/render/precipitation.ts';

const bounds = new THREE.Box3(new THREE.Vector3(-2, 0, -2), new THREE.Vector3(2, 2, 2));
const config = (over: Partial<PrecipitationConfig> = {}): PrecipitationConfig => ({
  density: 64,
  rainSpeed: 20,
  snowSpeed: 5,
  height: 2,
  rainColor: new THREE.Color(0x88aacc),
  snowColor: new THREE.Color(0xffffff),
  ...over,
});
const flatHit = (): PrecipitationHit => ({ y: 0, kind: 'grass' });
const meshOf = (p: Precipitation, name: string) => p.group.children.find((o) => o.name === name) as THREE.InstancedMesh;

/** Translate (x, z) of every active instance, decoded from the instance matrix buffer. */
function translations(mesh: THREE.InstancedMesh): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = [];
  const m = new THREE.Matrix4();
  for (let i = 0; i < mesh.count; i++) {
    m.fromArray(mesh.instanceMatrix.array as unknown as number[], i * 16);
    out.push({ x: m.elements[12], z: m.elements[14] });
  }
  return out;
}

describe('precipitationCount', () => {
  it('is zero for a zero budget, envelope or quality', () => {
    expect(precipitationCount(0, 1, 1)).toBe(0);
    expect(precipitationCount(64, 0, 1)).toBe(0);
    expect(precipitationCount(64, 1, 0)).toBe(0);
  });

  it('thins the budget by envelope and quality together, never below or above it', () => {
    expect(precipitationCount(64, 1, 1)).toBe(64);
    expect(precipitationCount(64, 0.5, 1)).toBe(32);
    expect(precipitationCount(64, 1, 0.25)).toBe(16);
    expect(precipitationCount(64, 0.5, 0.5)).toBe(16);
    expect(precipitationCount(64, 2, 2)).toBe(64);
    expect(precipitationCount(64, -1, 1)).toBe(0);
  });
});

describe('wrapInto', () => {
  it('leaves an inside coordinate untouched', () => {
    expect(wrapInto(1, -2, 2)).toBe(1);
    expect(wrapInto(-2, -2, 2)).toBe(-2);
  });

  it('wraps overshoots from either side back into the range', () => {
    expect(wrapInto(2.5, -2, 2)).toBe(-1.5);
    expect(wrapInto(-4.5, -2, 2)).toBe(-0.5);
    expect(wrapInto(22, -2, 2)).toBe(-2);
  });

  it('clamps when the range is degenerate', () => {
    expect(wrapInto(5, 2, 2)).toBe(2);
    expect(wrapInto(1, 3, 3)).toBe(3);
  });
});

describe('Precipitation', () => {
  it('draws nothing when both envelopes are zero', () => {
    const p = new Precipitation();
    const impacts: unknown[][] = [];
    p.update(1 / 60, 0, 0, new THREE.Vector3(), bounds, 1, config(), flatHit, (...a) => impacts.push(a));
    expect(meshOf(p, 'precip:rain').count).toBe(0);
    expect(meshOf(p, 'precip:snow').count).toBe(0);
    expect(impacts).toEqual([]);
    p.dispose();
  });

  it('scales the draw count with the envelopes and the quality, independently per kind', () => {
    const p = new Precipitation();
    p.update(1 / 60, 1, 0, new THREE.Vector3(), bounds, 1, config(), flatHit, () => {});
    expect(meshOf(p, 'precip:rain').count).toBe(64);
    expect(meshOf(p, 'precip:snow').count).toBe(0);
    p.update(1 / 60, 1, 0.5, new THREE.Vector3(), bounds, 0.5, config(), flatHit, () => {});
    expect(meshOf(p, 'precip:rain').count).toBe(32);
    expect(meshOf(p, 'precip:snow').count).toBe(16);
    p.dispose();
  });

  it('reports every real collision with the kind, the in-bounds point and the caller hit', () => {
    const p = new Precipitation();
    const impacts: { kind: string; x: number; z: number; hit: PrecipitationHit }[] = [];
    const onImpact = (kind: string, x: number, z: number, hit: PrecipitationHit) => impacts.push({ kind, x, z, hit });
    for (let f = 0; f < 90; f++) p.update(1 / 60, 1, 0, new THREE.Vector3(), bounds, 1, config(), flatHit, onImpact);
    expect(impacts.length).toBeGreaterThan(0);
    for (const im of impacts) {
      expect(im.kind).toBe('rain');
      expect(im.x).toBeGreaterThanOrEqual(-2);
      expect(im.x).toBeLessThanOrEqual(2);
      expect(im.z).toBeGreaterThanOrEqual(-2);
      expect(im.z).toBeLessThanOrEqual(2);
      expect(im.hit.kind).toBe('grass');
      expect(im.hit.y).toBe(0);
    }
    p.dispose();
  });

  it('recycles quietly where hitAt has no surface, without reporting impacts', () => {
    const p = new Precipitation();
    let reported = 0;
    for (let f = 0; f < 120; f++) p.update(1 / 60, 1, 0, new THREE.Vector3(), bounds, 1, config(), () => undefined, () => reported++);
    expect(reported).toBe(0);
    const rain = meshOf(p, 'precip:rain');
    expect(rain.count).toBe(64);
    for (const v of rain.instanceMatrix.array) expect(Number.isNaN(v)).toBe(false);
    p.dispose();
  });

  it('wraps wind-blown particles back inside the bounds', () => {
    const p = new Precipitation();
    const wind = new THREE.Vector3(30, 1, -25);
    for (let f = 0; f < 90; f++) p.update(1 / 60, 1, 1, wind, bounds, 1, config(), flatHit, () => {});
    for (const mesh of [meshOf(p, 'precip:rain'), meshOf(p, 'precip:snow')]) {
      for (const { x, z } of translations(mesh)) {
        expect(x).toBeGreaterThanOrEqual(-2.0001);
        expect(x).toBeLessThan(2.0001);
        expect(z).toBeGreaterThanOrEqual(-2.0001);
        expect(z).toBeLessThan(2.0001);
      }
    }
    p.dispose();
  });

  it('is deterministic: the same update sequence draws the same field', () => {
    const run = () => {
      const p = new Precipitation();
      const wind = new THREE.Vector3(1.5, 0.4, -0.8);
      for (let f = 0; f < 30; f++) p.update(1 / 60, 0.8, 0.6, wind, bounds, 0.7, config({ rainSpeed: 9, snowSpeed: 1.4 }), flatHit, () => {});
      const rain = (meshOf(p, 'precip:rain').instanceMatrix.array as Float32Array).slice();
      const snow = (meshOf(p, 'precip:snow').instanceMatrix.array as Float32Array).slice();
      p.dispose();
      return { rain, snow };
    };
    const a = run();
    const b = run();
    expect(Array.from(a.rain)).toEqual(Array.from(b.rain));
    expect(Array.from(a.snow)).toEqual(Array.from(b.snow));
  });
});
