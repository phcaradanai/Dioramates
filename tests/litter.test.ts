import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FOLIAGE_DEFAULT, LEAF_LITTER_DEFAULT, MAX_LITTER_POOL } from '../src/core/envSchema.ts';
import { FoliageSnow } from '../src/core/foliage.ts';
import { GustBurst, LitterLift, depositSnow, type LiftTarget } from '../src/core/litter.ts';
import { CHANNEL, SurfaceState } from '../src/core/surfaces.ts';
import { resolveTiles } from '../src/core/tiles.ts';
import { Particles } from '../src/render/fx.ts';
import { withTiles } from './helpers.ts';

function ground() {
  const content = withTiles([{}]);
  return new SurfaceState(content, resolveTiles(content).tiles);
}

const green = new THREE.Color(0x66aa55);
const env = (floor = 0) => ({ heightAt: () => floor, wind: new THREE.Vector3(), onLand: () => {} });

describe('leaf and petal pools', () => {
  it('refuse an emit past the live cap and never grow past the allocated slots', () => {
    const p = new Particles();
    p.setCaps(20, 30);
    let accepted = 0;
    for (let i = 0; i < 400; i++) if (p.emit('leaf', new THREE.Vector3(0, 1, 0), green, { life: 60 })) accepted++;
    expect(accepted).toBe(20);
    expect(p.usage('leaf')).toEqual({ n: 20, cap: 20 });
    p.setCaps(1000, 1000);
    for (let i = 0; i < 1000; i++) p.emit('petal', new THREE.Vector3(0, 1, 0), green, { life: 60 });
    expect(p.usage('petal').n).toBe(MAX_LITTER_POOL);
    expect(p.usage('petal').cap).toBeLessThanOrEqual(MAX_LITTER_POOL);
  });

  it('keeps a leaf kicked up by a gust moving with the wind rather than falling straight down', () => {
    const p = new Particles();
    const wind = new THREE.Vector3(0.2, 0, 0);
    p.emit('leaf', new THREE.Vector3(0, 0.3, 0), green, { life: 60, vel: new THREE.Vector3(0, 0.4, 0) });
    let landedAt = 0;
    const e = { heightAt: () => 0, wind, onLand: (_k: string, x: number) => { landedAt = x; } };
    for (let i = 0; i < 400; i++) p.update(0.05, i * 0.05, e);
    expect(landedAt).toBeGreaterThan(0.1);
  });
});

describe('litter lift', () => {
  const stormy = (accept: () => boolean): LiftTarget & { emitted: number } => ({
    emitted: 0,
    emit() { if (!accept()) return false; this.emitted++; return true; },
    gust: () => 1,
    random: () => 0,
  });

  it('turns settled litter into particles at the budgeted rate and conserves what it takes', () => {
    const s = ground();
    for (const c of s.cells.slice(0, 40)) s.deposit(c.x, c.z, 'leaf', 1);
    const before = s.cells.reduce((t, c) => t + s.data[c.index + CHANNEL.leaf], 0);
    const lift = new LitterLift();
    const target = stormy(() => true);
    const cfg = LEAF_LITTER_DEFAULT;
    for (let i = 0; i < 20; i++) lift.step(0.1, s, cfg, target, s.cells.length);
    expect(target.emitted).toBeGreaterThan(0);
    expect(target.emitted).toBeLessThanOrEqual(Math.ceil(cfg.liftPerSecond * 2) + 2); // 2 s of budget
    const after = s.cells.reduce((t, c) => t + s.data[c.index + CHANNEL.leaf], 0);
    expect(before - after).toBeCloseTo(target.emitted * cfg.liftTake, 4);
  });

  it('continues scanning when a rebuilt habitat has fewer surface cells', () => {
    const compact = ground();
    const content = withTiles([{}, { x: 1 }]);
    const expanded = new SurfaceState(content, resolveTiles(content).tiles);
    expect(expanded.cells.length).toBeGreaterThan(compact.cells.length);
    const lift = new LitterLift();
    const target = stormy(() => true);
    lift.step(1, expanded, LEAF_LITTER_DEFAULT, target, compact.cells.length);
    for (const cell of compact.cells) compact.deposit(cell.x, cell.z, 'leaf', 1);
    expect(lift.step(1, compact, LEAF_LITTER_DEFAULT, target)).toBeGreaterThan(0);
  });

  it('leaves the litter alone when the pool refuses the particle, and when the air is calm', () => {
    const s = ground();
    for (const c of s.cells.slice(0, 40)) s.deposit(c.x, c.z, 'petal', 1);
    const snapshot = Float32Array.from(s.data);
    const lift = new LitterLift();
    lift.step(1, s, LEAF_LITTER_DEFAULT, stormy(() => false), s.cells.length);
    lift.step(1, s, LEAF_LITTER_DEFAULT, { ...stormy(() => true), gust: () => 0 }, s.cells.length);
    expect(lift.lifted).toBe(0);
    expect(Array.from(s.data)).toEqual(Array.from(snapshot));
  });
});

describe('ground accumulation persists', () => {
  it('keeps leaves, petals and deposited snow through a snapshot and restore', () => {
    const a = ground();
    const c = a.cells[5];
    a.deposit(c.x, c.z, 'leaf', 0.6);
    a.deposit(c.x, c.z, 'petal', 0.3);
    expect(depositSnow(a, a.cells[9].x, a.cells[9].z, 0.4)).toBe(true);
    const content = withTiles([{}]);
    const b = new SurfaceState(content, resolveTiles(content).tiles, a.snapshot());
    const at = (s: SurfaceState, i: number, ch: keyof typeof CHANNEL) => s.data[s.cells[i].index + CHANNEL[ch]];
    expect(at(b, 5, 'leaf')).toBeCloseTo(0.6, 2);
    expect(at(b, 5, 'petal')).toBeCloseTo(0.3, 2);
    expect(at(b, 9, 'snow')).toBeCloseTo(0.4, 2);
  });
});

describe('snow held by a plant', () => {
  function crown() {
    const f = new FoliageSnow(FOLIAGE_DEFAULT);
    f.setBounds(-2, -2, 2, 2);
    f.setSources([{ x: 0, z: 0, radius: 1, base: 1, top: 3, capacity: 1 }]);
    return f;
  }

  it('builds a local mask that is zero outside the crown, and a release reduces it', () => {
    const f = crown();
    for (let i = 0; i < 400; i++) f.step(0.5, 1, 0);
    f.rebuild();
    const full = f.loadAt(0, 0);
    expect(full).toBeGreaterThan(0.5);
    expect(f.loadAt(1.8, 0)).toBe(0);
    const mass = f.release(0, 0.85);
    f.rebuild();
    expect(mass).toBeGreaterThan(0.4);
    expect(f.loadAt(0, 0)).toBeLessThan(full * 0.25);
    expect(f.data[(Math.floor((0 - f.z0) / f.cell) * f.cols + Math.floor((0 - f.x0) / f.cell)) * 4 + 1]).toBe(255); // still the plant's own, now bare
  });

  it('cannot be shaken again straight away, nor when it holds almost nothing', () => {
    const f = crown();
    for (let i = 0; i < 400; i++) f.step(0.5, 1, 0);
    expect(f.release(0, 0.5)).toBeGreaterThan(0);
    expect(f.release(0, 0.5)).toBe(0);
    const bare = crown();
    expect(bare.release(0, 1)).toBe(0);
  });

  it('keeps its load when the scene is rebuilt around it', () => {
    const f = crown();
    for (let i = 0; i < 100; i++) f.step(0.5, 1, 0);
    const held = f.load[0];
    f.setSources([{ x: 0, z: 0, radius: 1.2, base: 1, top: 3, capacity: 1 }]);
    expect(f.load[0]).toBeCloseTo(held, 6);
  });
});

describe('gust burst', () => {
  it('fires once per gust front, spread over time, and re-arms after it passes', () => {
    const b = new GustBurst();
    b.resize(1);
    const cfg = LEAF_LITTER_DEFAULT;
    let total = 0, first = 0;
    for (let i = 0; i < 120; i++) { const n = b.step(0, 0.9, 0.05, cfg, 1, 0.5); total += n; if (i === 0) first = n; }
    expect(first).toBeLessThan(total);
    expect(total).toBe(Math.round(cfg.detachBurst));
    for (let i = 0; i < 120; i++) expect(b.step(0, 0.9, 0.05, cfg, 1, 0.5)).toBe(0); // same front: nothing more
    b.step(0, 0, 0.05, cfg, 1, 0.5);
    let second = 0;
    for (let i = 0; i < 120; i++) { second += b.step(0, 0.9, 0.05, cfg, 1, 0.5); }
    expect(second).toBe(total);
  });
});
