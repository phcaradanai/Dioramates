import { describe, expect, it } from 'vitest';
import { crowdBounce } from '../src/core/crowd.ts';
import { PHYSICS_DT } from '../src/world/characterPhysics.ts';
import { fresh, withTiles } from './helpers.ts';
import { physicsTestSuite } from './physicsHelpers.ts';

const fixtures = physicsTestSuite();
const cfg = fresh().creature.motion.crowd;
const body = (x: number, resting = 0) => ({ x, z: 0, radius: 0.16, resting });

describe('friends spring apart (V01)', () => {
  it('is configured in content', () => {
    expect(cfg.enabled).toBe(true);
    expect(cfg.push).toBeGreaterThan(0);
  });

  it('does nothing outside personal space', () => {
    expect(crowdBounce(cfg, body(0), body(1), PHYSICS_DT)).toBeNull();
  });

  it('pushes two walkers apart, equal and opposite, harder the deeper they overlap', () => {
    const near = crowdBounce(cfg, body(0), body(0.3), PHYSICS_DT)!;
    const deep = crowdBounce(cfg, body(0), body(0.1), PHYSICS_DT)!;
    expect(near.ax).toBeLessThan(0);
    expect(near.bx).toBeGreaterThan(0);
    expect(near.ax + near.bx).toBeCloseTo(0, 9);
    expect(Math.abs(deep.ax)).toBeGreaterThan(Math.abs(near.ax));
  });

  it('a sleeping friend barely moves; the walker takes the bounce', () => {
    const r = crowdBounce(cfg, body(0), body(0.2, 1), PHYSICS_DT)!;
    expect(Math.abs(r.ax)).toBeGreaterThan(Math.abs(r.bx) * 4);
  });

  it('exactly stacked friends still part (a fixed direction, no NaN)', () => {
    const r = crowdBounce(cfg, body(0), body(0), PHYSICS_DT, 3)!;
    expect(Number.isFinite(r.ax) && Number.isFinite(r.bz)).toBe(true);
    expect(Math.hypot(r.ax, r.az)).toBeGreaterThan(0);
  });

  it('the push settles near push x overlap against the fade (no runaway)', () => {
    let v = 0;
    for (let i = 0; i < 180; i++) {
      const r = crowdBounce(cfg, body(0), body(0.2), PHYSICS_DT)!;
      v = (v + Math.abs(r.ax)) * Math.exp(-cfg.decay * PHYSICS_DT);
    }
    expect(v).toBeLessThan(cfg.push * 1.2);
  });

  it('a nudged friend is carried away and the bounce dies out', () => {
    const { agent, world } = fixtures.actor(fresh());
    const x0 = agent.pos.x;
    for (let i = 0; i < 6; i++) { world.physical.step(); agent.update(PHYSICS_DT); world.physical.step(); }
    const start = agent.pos.x;
    agent.nudge(1.2, 0);
    for (let i = 0; i < 90; i++) { agent.update(PHYSICS_DT); world.physical.step(); }
    const moved = agent.pos.x - start;
    expect(moved).toBeGreaterThan(0.05);
    const after = agent.pos.x;
    for (let i = 0; i < 30; i++) { agent.update(PHYSICS_DT); world.physical.step(); }
    expect(Math.abs(agent.pos.x - after)).toBeLessThan(0.02);
    expect(Number.isFinite(x0)).toBe(true);
  });
});

describe('characters do not stall on each other (V01)', () => {
  it('a walker keeps moving every tick while another capsule is in contact', () => {
    // A flat lane isolates capsule contact from changing habitat geometry.
    const { physical, layout } = fixtures.scene(withTiles([{ x: -1 }, { x: 0 }, { x: 1 }]));
    const s = { x: -0.2, y: 0, z: -0.125 };
    expect(layout.sample(s.x, s.z)?.walkable).toBe(true);
    const a = physical.createCharacter(s.x, s.y, s.z, { radius: 0.16, height: 0.6 });
    const b = physical.createCharacter(s.x + 0.5, s.y, s.z, { radius: 0.16, height: 0.6 });
    const moves: number[] = [];
    for (let i = 0; i < 50; i++) {
      const x0 = a.feet.x;
      a.advance(0.0105, 0);
      b.advance(0, 0);
      physical.step();
      moves.push(a.feet.x - x0);
    }
    a.dispose(); b.dispose();
    expect(Math.min(...moves.slice(0, 45))).toBeGreaterThan(0.0095); // before this fix: every other tick was ~0
  });
});
