import { describe, expect, it } from 'vitest';
import { Rng, clamp, damp, dampAngle, fbm1, hashString, lerp, noise1, noise3, smoothstep, wrapAngle } from '../src/core/rng.ts';

const take = (r: Rng, n: number) => Array.from({ length: n }, () => r.next());

describe('Rng', () => {
  it('repeats exactly for the same seed and differs for another', () => {
    expect(take(new Rng(42), 20)).toEqual(take(new Rng(42), 20));
    expect(take(new Rng(42), 20)).not.toEqual(take(new Rng(43), 20));
    expect(take(new Rng('curlet'), 20)).toEqual(take(new Rng('curlet'), 20));
    expect(hashString('curlet')).toBe(hashString('curlet'));
    expect(hashString('curlet')).not.toBe(hashString('curlets'));
  });

  it('stays inside [0, 1)', () => {
    for (const v of take(new Rng(1), 20000)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('keeps range, int and pick inside their bounds, and int reaches both ends', () => {
    const r = new Rng(7);
    const ints = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const v = r.range(-2, 3);
      expect(v).toBeGreaterThanOrEqual(-2);
      expect(v).toBeLessThan(3);
      ints.add(r.int(1, 4));
      expect(['a', 'b', 'c']).toContain(r.pick(['a', 'b', 'c']));
    }
    expect([...ints].sort()).toEqual([1, 2, 3, 4]);
  });

  it('chance(0) never happens and chance(1) always does', () => {
    const r = new Rng(9);
    for (let i = 0; i < 500; i++) {
      expect(r.chance(0)).toBe(false);
      expect(r.chance(1)).toBe(true);
    }
  });

  it('picks by weight, never picks a zero weight, and says so when nothing has weight', () => {
    const r = new Rng(11);
    const hits = { a: 0, b: 0, c: 0 };
    for (let i = 0; i < 20000; i++) hits[r.weighted(['a', 'b', 'c'] as const, (k) => ({ a: 3, b: 1, c: 0 })[k])!]++;
    expect(hits.c).toBe(0);
    expect(hits.a / (hits.a + hits.b)).toBeCloseTo(0.75, 1);
    expect(r.weighted(['x'], () => 0)).toBeUndefined();
    expect(r.weighted([], () => 1)).toBeUndefined();
  });

  it('gauss is centred on 0 with a spread of about 1', () => {
    const r = new Rng(3);
    const xs = Array.from({ length: 20000 }, () => r.gauss());
    const mean = xs.reduce((s, x) => s + x, 0) / xs.length;
    const sd = Math.sqrt(xs.reduce((s, x) => s + (x - mean) ** 2, 0) / xs.length);
    expect(Math.abs(mean)).toBeLessThan(0.05);
    expect(sd).toBeGreaterThan(0.9);
    expect(sd).toBeLessThan(1.1);
  });
});

describe('noise', () => {
  it('is deterministic, smooth and bounded', () => {
    for (let i = 0; i < 500; i++) {
      const x = i * 0.137;
      expect(noise1(x, 3)).toBe(noise1(x, 3));
      expect(Math.abs(noise1(x, 3))).toBeLessThanOrEqual(1);
      expect(Math.abs(noise3(x, x * 0.5, -x, 2))).toBeLessThanOrEqual(1);
      expect(Math.abs(fbm1(x, 1, 4))).toBeLessThanOrEqual(1);
      expect(Math.abs(noise1(x + 0.001, 3) - noise1(x, 3))).toBeLessThan(0.05);
    }
    expect(noise1(0.4, 1)).not.toBe(noise1(0.4, 2));
  });
});

describe('math helpers', () => {
  it('clamp, lerp and smoothstep', () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(clamp(-5, 0, 1)).toBe(0);
    expect(lerp(2, 4, 0.5)).toBe(3);
    expect(smoothstep(0, 1, 0.5)).toBeCloseTo(0.5);
    expect(smoothstep(0, 1, -3)).toBe(0);
    expect(smoothstep(0, 1, 3)).toBe(1);
  });

  it('damp approaches its target at a rate that does not depend on the frame rate', () => {
    let coarse = 0;
    coarse = damp(coarse, 1, 4, 1);
    let fine = 0;
    for (let i = 0; i < 100; i++) fine = damp(fine, 1, 4, 0.01);
    expect(fine).toBeCloseTo(coarse, 6);
    expect(coarse).toBeGreaterThan(0.9);
    expect(coarse).toBeLessThan(1);
  });

  it('wraps angles and turns the short way round', () => {
    expect(wrapAngle(Math.PI * 2)).toBeCloseTo(0);
    expect(wrapAngle(-Math.PI * 3)).toBeCloseTo(-Math.PI);
    for (let a = -20; a < 20; a += 0.37) expect(Math.abs(wrapAngle(a))).toBeLessThanOrEqual(Math.PI + 1e-9);
    // 3.0 -> -3.0 rad is 0.28 rad apart through pi, not 6 rad through 0: the angle must INCREASE
    expect(dampAngle(3, -3, 4, 0.1)).toBeGreaterThan(3);
  });
});
