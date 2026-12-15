import RAPIER from '@dimforge/rapier3d-compat';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, PHYSICS_DT, PhysicsCharacter, type CapsuleSettings } from '../src/world/characterPhysics.ts';

/**
 * PhysicsCharacter.jump against bare Rapier worlds: gravity and shape casts decide everything, so the fixtures are
 * plain boxes at known heights. Nothing is written to disk.
 */
const CONFIG: CapsuleSettings = { radius: 0.158, height: 0.56, gravity: 9.81, maxStep: 0.25 };

interface Tick { x: number; y: number; vy: number; dy: number; grounded: boolean; landingSpeed: number; wall: boolean }

let worlds: RAPIER.World[] = [];
beforeAll(initPhysics);
afterEach(() => {
  for (const w of worlds) w.free();
  worlds = [];
});

/** A floor with its top at y=0, plus `solids` as [cx, cy, cz, halfX, halfY, halfZ]. */
function fixture(solids: [number, number, number, number, number, number][] = [], x = 0) {
  const world = new RAPIER.World({ x: 0, y: -CONFIG.gravity, z: 0 });
  world.timestep = PHYSICS_DT;
  worlds.push(world);
  for (const [cx, cy, cz, hx, hy, hz] of [[0, -0.5, 0, 20, 0.5, 20], ...solids] as const) {
    world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(cx, cy, cz));
  }
  world.step();
  const body = new PhysicsCharacter(world, CONFIG, x, 0, 0);
  return { world, body };
}

function settle(world: RAPIER.World, body: PhysicsCharacter) {
  for (let i = 0; i < 30 && !body.grounded; i++) { body.advance(0, 0); world.step(); }
  expect(body.grounded).toBe(true);
}

/** Advances `ticks` fixed steps driving `vx` m/s on x; returns the per-tick contact state. */
function run(world: RAPIER.World, body: PhysicsCharacter, ticks: number, vx = 0): Tick[] {
  const out: Tick[] = [];
  for (let i = 0; i < ticks; i++) {
    const y0 = body.feet.y;
    body.advance(vx * PHYSICS_DT, 0);
    world.step();
    out.push({ x: body.feet.x, y: body.feet.y, vy: body.vy, dy: body.feet.y - y0, grounded: body.grounded, landingSpeed: body.landingSpeed, wall: body.wall !== null });
  }
  return out;
}

/** Ticks until touching support again after leaving it; the capsule must come down under gravity alone. */
function flight(world: RAPIER.World, body: PhysicsCharacter, vx = 0, max = 240): Tick[] {
  const all: Tick[] = [];
  for (let i = 0; i < max; i++) {
    all.push(...run(world, body, 1, vx));
    if (body.grounded) break;
  }
  return all;
}

describe('PhysicsCharacter.jump', () => {
  it('rises and lands back at the same height under gravity alone', () => {
    const { world, body } = fixture();
    settle(world, body);
    const floor = body.feet.y;
    const speed = 3;
    expect(body.jump(speed)).toBe(true);
    expect(body.grounded).toBe(false);
    const ticks = flight(world, body);
    const apex = Math.max(...ticks.map((t) => t.y)) - floor;
    // semi-implicit Euler at 60 Hz peaks v dt / 2 below the closed form v^2 / 2g
    const euler = speed * speed / (2 * CONFIG.gravity) - speed * PHYSICS_DT / 2;
    expect(Math.abs(apex - euler)).toBeLessThan(0.01);
    expect(ticks[0].grounded).toBe(false);
    expect(ticks[0].dy).toBeGreaterThan(0.04); // an immediate, unassisted takeoff
    expect(ticks.slice(0, -1).every((t) => !t.grounded && t.landingSpeed === 0)).toBe(true);
    expect(ticks.length).toBeGreaterThan(Math.floor(2 * speed / CONFIG.gravity / PHYSICS_DT) - 3);
    expect(ticks.length).toBeLessThan(Math.ceil(2 * speed / CONFIG.gravity / PHYSICS_DT) + 6);
    const land = ticks[ticks.length - 1];
    expect(land.grounded).toBe(true);
    expect(land.y).toBeCloseTo(floor, 1);
    expect(land.landingSpeed).toBeGreaterThan(speed * 0.85);
    expect(land.landingSpeed).toBeLessThan(speed * 1.1);
    expect(body.vy).toBe(0);
    // landingSpeed is a one-tick pulse, not a state
    expect(run(world, body, 1)[0].landingSpeed).toBe(0);
  });

  it('lands on a platform far above the walking step, and never gets stepped onto it', () => {
    const platform: [number, number, number, number, number, number] = [1.5, 0.25, 0, 1, 0.25, 2]; // x in [0.5, 2.5], top 0.5, twice the step limit
    // control: walking into it is blocked (0.5 m > 0.25 m step limit)
    const walk = fixture([platform]);
    settle(walk.world, walk.body);
    run(walk.world, walk.body, 120, 1.5);
    expect(walk.body.feet.y).toBeCloseTo(0, 2);
    expect(walk.body.feet.x).toBeLessThan(0.5);

    const { world, body } = fixture([platform]);
    settle(world, body);
    expect(body.jump(4)).toBe(true);
    const ticks = flight(world, body, 1.5);
    const land = ticks[ticks.length - 1];
    expect(land.grounded).toBe(true);
    expect(land.y).toBeCloseTo(0.5, 1);
    expect(land.x).toBeGreaterThan(0.5);
    expect(land.landingSpeed).toBeGreaterThan(0);
    // no tick moves further than gravity and the launch allow: autostep or snap would be a +0.25 m hop
    const limit = 4 * PHYSICS_DT + 0.01;
    for (const t of ticks) expect(Math.abs(t.dy)).toBeLessThan(limit);
    // support is only reported once the capsule is on its way down
    for (const t of ticks) if (t.grounded) expect(t.vy).toBe(0);
    expect(ticks.filter((t) => t.grounded)).toHaveLength(1);
    // and the walking policy is back afterwards: a 0.2 m kerb is climbed
    const kerb = fixture([[1.2, 0.1, 0, 0.3, 0.1, 2]], 0);
    settle(kerb.world, kerb.body);
    kerb.body.jump(1); // an up-and-down hop first, then walk
    flight(kerb.world, kerb.body);
    run(kerb.world, kerb.body, 120, 1);
    expect(kerb.body.feet.y).toBeCloseTo(0.2, 1);
  });

  it('is stopped by an obstacle taller than the jump instead of clipping through it', () => {
    const { world, body } = fixture([[0.7, 0.75, 0, 0.05, 0.75, 2]]); // a thin 1.5 m wall at x 0.65..0.75
    settle(world, body);
    expect(body.jump(3)).toBe(true);
    const ticks = flight(world, body, 2);
    for (const t of ticks) expect(t.x).toBeLessThan(0.65 - CONFIG.radius + 1e-3);
    expect(ticks.some((t) => t.wall)).toBe(true);
    expect(body.intersectsStatic()).toBe(false);
    expect(body.grounded).toBe(true);
    expect(body.feet.y).toBeCloseTo(0, 1);
    expect(body.feet.x).toBeLessThan(0.65);
  });

  it('cancels the upward component against a ceiling', () => {
    const headroom = 0.2;
    const underside = CONFIG.height + headroom;
    const { world, body } = fixture([[0, underside + 0.25, 0, 5, 0.25, 5]]); // slab with its underside above the head
    settle(world, body);
    expect(body.jump(3)).toBe(true); // would peak near 0.46 m unobstructed
    const ticks = flight(world, body);
    const peak = Math.max(...ticks.map((t) => t.y));
    expect(peak).toBeLessThan(headroom + 0.01);
    expect(peak).toBeGreaterThan(headroom - 0.08); // it did go up and reach the slab
    for (const t of ticks) expect(t.y + CONFIG.height).toBeLessThanOrEqual(underside + 1e-3);
    const top = ticks.findIndex((t) => t.y === peak);
    expect(ticks[top].vy).toBe(0); // the slab, not gravity, ended the climb: still launch-speed when it struck
    expect(ticks.slice(top + 1, -1).every((t) => t.vy < 0 && t.dy <= 1e-6)).toBe(true); // never keeps rising after contact
    expect(ticks.slice(0, -1).every((t) => !t.grounded)).toBe(true); // pressed against the slab is not support
    const land = ticks[ticks.length - 1];
    expect(land.grounded).toBe(true);
    expect(land.y).toBeCloseTo(0, 1);
    // it fell only from the slab, so the impact is far below the launch speed
    expect(land.landingSpeed).toBeLessThan(Math.sqrt(2 * CONFIG.gravity * (headroom + 0.02)) + 0.2);
  });

  it('refuses retriggers in the air and invalid speeds, and reset cancels a jump', () => {
    const { world, body } = fixture([[1.2, 0.1, 0, 0.3, 0.1, 2]]);
    expect(body.jump(3)).toBe(false); // not yet grounded: the first cast has not run
    settle(world, body);
    for (const bad of [0, -2, Number.NaN, Infinity, -Infinity]) {
      expect(body.jump(bad)).toBe(false);
      expect(body.vy).toBe(0);
    }
    expect(body.grounded).toBe(true);
    expect(body.jump(3)).toBe(true);
    expect(body.jump(3)).toBe(false); // before the first tick
    run(world, body, 8);
    expect(body.grounded).toBe(false);
    const vy = body.vy;
    expect(body.jump(10)).toBe(false);
    expect(body.vy).toBe(vy);
    const ticks = flight(world, body);
    expect(ticks[ticks.length - 1].grounded).toBe(true);
    expect(body.jump(3)).toBe(true); // supported again
    expect(body.jump(3)).toBe(false);

    // reset mid-flight discards the jump, restores the walking policy and starts from rest
    run(world, body, 6);
    body.reset(0, 0, 0);
    expect(body.vy).toBe(0);
    expect(body.grounded).toBe(false);
    expect(body.jump(3)).toBe(false);
    settle(world, body);
    expect(body.jump(3)).toBe(true);
    flight(world, body);
    // after the second reset path the kerb autostep still works
    body.reset(0, 0, 0);
    settle(world, body);
    run(world, body, 120, 1);
    expect(body.feet.y).toBeCloseTo(0.2, 1);
  });
});
