import { describe, expect, it } from 'vitest';
import { activateComposition } from '../src/core/compositions.ts';
import { PHYSICS_DT } from '../src/world/characterPhysics.ts';
import { fresh } from './helpers.ts';
import { physicsTestSuite, tickAgent } from './physicsHelpers.ts';

/**
 * ADR 0028/0029: a hybrid object's sprite never changes collision or navigation. The grove layout is run through the same
 * Rapier world as the production forest: creatures meet the trees' real colliders, pass in front of and behind them,
 * and still cross the raised tile without a weakened step height.
 */
const fixtures = physicsTestSuite();
const grove = () => {
  const c = fresh();
  activateComposition(c.scene, 'hybrid-grove');
  return c;
};

describe('physics with the hybrid grove', () => {
  it('the grove keeps the colliders of the four tree objects (a sprite is not a collider)', () => {
    const { layout } = fixtures.scene(grove());
    const trees = layout.colliders.filter((x) => x.kind === 'object' && x.surface === 'tree');
    expect(trees.length).toBeGreaterThanOrEqual(4);
  });

  it('blocks a capsule driven into every hybrid tree', () => {
    const { layout, nav, physical, slots } = fixtures.scene(grove());
    const trees = slots.filter((s) => s.fill.object.startsWith('hybrid_tree_'));
    expect(new Set(trees.map((s) => s.fill.object)).size).toBe(4);
    for (const s of trees) {
      const id = `${s.tileId}.${s.slotId}`;
      const target = layout.colliders.find((x) => x.id === id)!;
      expect(target, id).toBeDefined();
      const [x, , z] = target.center;
      let blocked = 0;
      for (let k = 0; k < 16; k++) {
        const dx = Math.cos((k * Math.PI) / 8), dz = Math.sin((k * Math.PI) / 8);
        // Start outside the full measured root flare, including the character's clearance.
        const start = Math.max(0.8, (target.shape === 'cylinder' ? target.radius : 0) + nav.clearance + nav.cs);
        const sx = x + dx * start, sz = z + dz * start;
        const surface = layout.sample(sx, sz);
        if (!nav.cellAt(sx, sz)?.walkable || !surface?.walkable) continue;
        const cap = physical.createCharacter(sx, surface.y, sz);
        for (let i = 0; i < 96 && !cap.intersectsStatic(); i++) {
          cap.advance(-dx * PHYSICS_DT, -dz * PHYSICS_DT);
          physical.step();
          if (cap.wall && physical.describe(cap.wall.collider).colliderId === id) {
            expect(cap.intersectsStatic()).toBe(false);
            expect(Math.hypot(cap.feet.x - x, cap.feet.z - z)).toBeGreaterThan(physical.config.radius);
            blocked++;
            break;
          }
        }
        cap.dispose();
      }
      expect(blocked, id).toBeGreaterThan(0);
    }
  });

  it('walks Curlet to the near and the far side of each tree (in front of and behind it from the camera) without entering it', () => {
    const c = grove();
    const { agent, world, nav, slots, layout } = fixtures.actor(c);
    // camera looks along (-1,-1) in x,z at the default yaw: "front" is +x+z of the trunk, "behind" is -x-z
    let walked = 0;
    const side = 1.5 / Math.SQRT2 * 1.0;
    for (const s of slots.filter((q) => q.fill.object.startsWith('hybrid_tree_'))) {
      const col = layout.colliders.find((x) => x.id === `${s.tileId}.${s.slotId}`)!;
      const [tx, , tz] = col.center;
      const front = nav.nearestWalkable(tx + side, tz + side, 1.2);
      const back = nav.nearestWalkable(tx - side, tz - side, 1.2);
      if (!front || !back || !nav.findPath(front, back)) continue; // only pairs the navigation says are connected
      agent.teleport(front);
      world.playerTarget = agent.pos.clone().set(back.x, back.y, back.z);
      if (!agent.goto({ do: 'goto', target: 'player' })) continue;
      let minDist = Infinity;
      // A route that climbs a raised tile hands the seam to a hop: the walk path is cleared while the
      // agent is still in transit (anticipation → airborne → recovery → resumed path). Keep ticking until
      // both the path and the hop have finished, otherwise the first seam hop looks like an arrival.
      for (let i = 0; i < 900 && (agent.moving() || agent.jumpPhase !== 'grounded'); i++) {
        tickAgent(agent, world);
        expect(agent.physical.intersectsStatic()).toBe(false);
        minDist = Math.min(minDist, Math.hypot(agent.pos.x - tx, agent.pos.z - tz));
      }
      expect(minDist, s.fill.object).toBeGreaterThan(0.2);
      expect(agent.pos.distanceTo(world.playerTarget), s.fill.object).toBeLessThan(0.3);
      walked++;
    }
    expect(walked).toBeGreaterThanOrEqual(2);
  });

  it('keeps the navigation as connected as the original forest', () => {
    const originalContent = fresh();
    activateComposition(originalContent.scene, 'original'); // the named baseline, not whatever is on stage
    const original = fixtures.scene(originalContent);
    const g = fixtures.scene(grove());
    expect(g.nav.components().length).toBeLessThanOrEqual(original.nav.components().length);
    expect(Math.max(...g.nav.components().map((x) => x.length))).toBeGreaterThanOrEqual(0.9 * Math.max(...original.nav.components().map((x) => x.length)));
  });

  it('still crosses the raised tile seam in the grove with the unchanged step limit', () => {
    const c = grove();
    const baseStep = fresh().creature; // step limit is content, not something the layout may relax
    expect(c.creature).toEqual(baseStep);
    const { agent, world, nav, physical } = fixtures.actor(c);
    const start = nav.nearestWalkable(0.55, 0.6)!;
    const goal = nav.nearestWalkable(3.65, 2.9)!;
    expect(start.tileId).toBe('mound');
    agent.teleport(start);
    world.playerTarget = agent.pos.clone().set(goal.x, goal.y, goal.z);
    expect(agent.goto({ do: 'goto', target: 'player' })).toBe(true);
    for (let i = 0; i < 900 && agent.moving(); i++) {
      tickAgent(agent, world);
      const { x, y, z } = agent.pos;
      expect(agent.physical.intersectsStatic()).toBe(false);
      expect(y - physical.layout.sample(x, z)!.y).toBeLessThanOrEqual(physical.config.maxStep + 0.035);
    }
    expect(agent.pos.distanceTo(world.playerTarget)).toBeLessThan(0.15);
  });
});

describe('ledge traversal at walking speed', () => {
  it('a capsule walking slower than the controller skin per tick still climbs the one-level mound', () => {
    const { physical, layout } = fixtures.scene(grove());
    const z = 0.875;
    const cap = physical.createCharacter(1.5, layout.sample(1.5, z)!.y, z);
    for (let i = 0; i < 200; i++) { cap.advance(-0.8 * PHYSICS_DT, 0); physical.step(); }
    expect(cap.feet.y).toBeGreaterThan(0.2); // 0.25 m level height, the unchanged maxStepLevels
    expect(cap.feet.x).toBeLessThan(1);
    cap.dispose();
  });
});
