import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng.ts';
import {
  hopHeight,
  pickAnchor,
  samplePondPoint,
  stepWildlifeClock,
  wildlifeOut,
  type WildlifeClock,
  type WildlifeTuning,
} from '../src/core/wildlife.ts';
import { SceneSchema } from '../src/core/schema.ts';
import { readFileSync } from 'node:fs';

const day: WildlifeTuning = { speed: 1, restSeconds: [2, 4], awaySeconds: [5, 9], hoverHeight: [0.2, 0.3], hopArc: 0, hopSeconds: 1, splashStrength: 0, activity: 'day', stormMax: 0.3 };
const any: WildlifeTuning = { ...day, activity: 'any', stormMax: 1, hopArc: 0.16, hopSeconds: 0.9, splashStrength: 0.5 };

describe('wildlife gating', () => {
  it('day-only creatures stay away at night and in a storm', () => {
    expect(wildlifeOut(day, { night: 0, storm: 0 })).toBe(true);
    expect(wildlifeOut(day, { night: 0.9, storm: 0 })).toBe(false);
    expect(wildlifeOut(day, { night: 0, storm: 0.5 })).toBe(false);
  });

  it('night creatures come out at night and keep out of a day', () => {
    const night: WildlifeTuning = { ...day, activity: 'night' };
    expect(wildlifeOut(night, { night: 0.2, storm: 0 })).toBe(false);
    expect(wildlifeOut(night, { night: 0.8, storm: 0 })).toBe(true);
  });

  it('frogs, which like rain, stay out through a storm that would send a bee home', () => {
    expect(wildlifeOut(any, { night: 0, storm: 0.9 })).toBe(true);
    expect(wildlifeOut(day, { night: 0, storm: 0.9 })).toBe(false);
  });
});

describe('visit clock', () => {
  it('leaves the away state only when out, then flies, rests and leaves again', () => {
    const rng = new Rng(3);
    let c: WildlifeClock = { phase: 'away', timer: 0 };
    let step = stepWildlifeClock(c, { dt: 0.1, out: true, arrived: false }, day, rng);
    expect(step.clock.phase).toBe('fly');
    expect(step.pick).toBe('anchor');
    c = step.clock;
    step = stepWildlifeClock(c, { dt: 0.1, out: true, arrived: true }, day, rng);
    expect(step.clock.phase).toBe('rest');
    expect(step.clock.timer).toBeGreaterThanOrEqual(day.restSeconds[0]);
    expect(step.clock.timer).toBeLessThanOrEqual(day.restSeconds[1]);
    c = { phase: 'rest', timer: 0.05 };
    step = stepWildlifeClock(c, { dt: 0.1, out: true, arrived: false }, day, rng);
    expect(step.clock.phase).toBe('fly');
    expect(step.pick).toBe('anchor');
  });

  it('when the weather turns, a resting creature leaves at once rather than waiting for its rest to end', () => {
    const rng = new Rng(5);
    const step = stepWildlifeClock({ phase: 'rest', timer: 40 }, { dt: 0.1, out: false, arrived: false }, day, rng);
    expect(step.clock.phase).toBe('leave');
    expect(step.pick).toBe('exit');
  });

  it('a leaving creature settles away for a bounded time and never goes negative', () => {
    const rng = new Rng(9);
    const step = stepWildlifeClock({ phase: 'leave', timer: 0 }, { dt: 0.1, out: false, arrived: true }, day, rng);
    expect(step.clock.phase).toBe('away');
    expect(step.clock.timer).toBeGreaterThanOrEqual(day.awaySeconds[0]);
    expect(step.clock.timer).toBeLessThanOrEqual(day.awaySeconds[1]);
    const held = stepWildlifeClock({ phase: 'away', timer: 0.02 }, { dt: 1, out: false, arrived: false }, day, rng);
    expect(held.clock.timer).toBe(0);
    expect(held.pick).toBe('none');
  });

  it('is deterministic for a fixed seed', () => {
    const run = (seed: number) => {
      const rng = new Rng(seed);
      let c: WildlifeClock = { phase: 'away', timer: 1 };
      const trace: string[] = [];
      for (let i = 0; i < 400; i++) {
        const s = stepWildlifeClock(c, { dt: 0.1, out: true, arrived: c.phase === 'fly' || c.phase === 'leave' ? i % 7 === 0 : false }, day, rng);
        c = s.clock;
        trace.push(`${c.phase}:${c.timer.toFixed(3)}`);
      }
      return trace.join('|');
    };
    expect(run(42)).toBe(run(42));
    expect(run(42)).not.toBe(run(43));
  });
});

describe('anchors and motion helpers', () => {
  it('samples a pond point inside the open water, kept off the shoreline by the margin', () => {
    const rect = { cx: 1, cz: -2, hx: 0.5, hz: 0.25, radius: 0.1, y: 0.4 };
    const rng = new Rng(11);
    for (let i = 0; i < 200; i++) {
      const p = samplePondPoint(rect, rng, 0.1);
      expect(Math.abs(p.x - rect.cx)).toBeLessThanOrEqual(rect.hx - 0.1 + 1e-9);
      expect(Math.abs(p.z - rect.cz)).toBeLessThanOrEqual(rect.hz - 0.1 + 1e-9);
      expect(p.y).toBe(rect.y);
    }
  });

  it('never picks the anchor it is already at when another exists', () => {
    const rng = new Rng(2);
    for (let i = 0; i < 100; i++) expect(pickAnchor(3, rng, 1)).not.toBe(1);
    expect(pickAnchor(0, rng)).toBe(-1);
    expect(pickAnchor(1, rng, 0)).toBe(0);
  });

  it('a hop starts and ends on the ground and peaks at the authored arc', () => {
    expect(hopHeight(0, 0.16)).toBe(0);
    expect(hopHeight(1, 0.16)).toBe(0);
    expect(hopHeight(0.5, 0.16)).toBeCloseTo(0.16, 9);
  });
});

describe('scene.wildlife schema', () => {
  const base = JSON.parse(readFileSync(new URL('../content/scenes/sakura-retreat.json', import.meta.url), 'utf8'));

  it('the Sakura benchmark opts in with counts only', () => {
    const parsed = SceneSchema.parse(base);
    expect(parsed.wildlife).toEqual({ dragonfly: 2, frog: 2, bee: 3 });
  });

  it('a scene without wildlife still parses (no geometry, no draw calls)', () => {
    const { wildlife: _omit, ...rest } = base;
    void _omit;
    expect(SceneSchema.parse(rest).wildlife).toBeUndefined();
  });

  it('caps each kind so one habitat cannot flood a pond', () => {
    expect(SceneSchema.safeParse({ ...base, wildlife: { dragonfly: 9 } }).success).toBe(false);
    expect(SceneSchema.safeParse({ ...base, wildlife: { frog: -1 } }).success).toBe(false);
  });
});
