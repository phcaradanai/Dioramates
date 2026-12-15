import { describe, expect, it } from 'vitest';
import { activateComposition } from '../src/core/compositions.ts';
import { PHYSICS_DT } from '../src/world/characterPhysics.ts';
import { fresh } from './helpers.ts';
import { physicsTestSuite, tickAgent } from './physicsHelpers.ts';

const fixtures = physicsTestSuite();
const directions = Array.from({ length: 16 }, (_, i) => [Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8)]);

/** The pre-garden milestone geometry these movement contracts were written against, parked in the bank. */
const original = () => {
  const c = fresh();
  activateComposition(c.scene, 'original');
  return c;
};

describe('physical movement in the production forest', () => {
  it.each(['mound.c', 'pines.e', 'log_rest.w'])('blocks a direct capsule drive into %s', (id) => {
    const { layout, nav, physical } = fixtures.scene(original());
    const target = layout.colliders.find((item) => item.kind === 'object' && item.id === id)!;
    expect(target, id).toBeDefined();
    const [x, , z] = target.center;
    const hits: number[] = [];
    for (const [dx, dz] of directions) {
      const sx = x + dx * 0.8, sz = z + dz * 0.8;
      const start = nav.cellAt(sx, sz);
      const surface = layout.sample(sx, sz);
      if (!start?.walkable || !surface?.walkable) continue;
      const capsule = physical.createCharacter(sx, surface.y, sz);
      for (let i = 0; i < 96 && !capsule.intersectsStatic(); i++) {
        capsule.advance(-dx * PHYSICS_DT, -dz * PHYSICS_DT);
        physical.step();
        if (capsule.wall && physical.describe(capsule.wall.collider).colliderId === id) {
          expect(capsule.grounded).toBe(true);
          expect(capsule.intersectsStatic()).toBe(false);
          hits.push(Math.hypot(capsule.feet.x - x, capsule.feet.z - z));
          break;
        }
      }
      capsule.dispose();
    }
    expect(hits.length, `no visible approach actually struck ${id}`).toBeGreaterThan(0);
    expect(Math.min(...hits)).toBeGreaterThan(physical.config.radius);
  });

  it('routes Curlet around the pond and across the raised tile seam, with grounded feet and contact witnesses', () => {
    const contacts = new Set<string>();
    const { agent, world, nav, physical } = fixtures.actor(original(), {
      surfaceContact(_agent, hit) { if (hit.kind === 'step') contacts.add(hit.colliderId); },
    });
    const start = nav.nearestWalkable(0.55, 0.6)!;
    const goal = nav.nearestWalkable(3.65, 2.9)!;
    expect(start.tileId).toBe('mound');
    expect(goal.tileId).not.toBe('mound');
    agent.teleport(start);
    world.playerTarget = agent.pos.clone().set(goal.x, goal.y, goal.z);
    expect(agent.goto({ do: 'goto', target: 'player' })).toBe(true);
    let lowest = Infinity;
    const visited = new Set<string>();
    for (let i = 0; i < 720 && agent.moving(); i++) {
      tickAgent(agent, world);
      const { x, y, z } = agent.pos;
      const surface = physical.layout.sample(x, z);
      expect(surface?.water).toBe(false);
      expect(agent.physical.intersectsStatic()).toBe(false);
      expect(y - surface!.y).toBeLessThanOrEqual(physical.config.maxStep + 0.035);
      lowest = Math.min(lowest, y);
      visited.add(nav.cellAt(x, z)!.tileId);
    }
    expect(agent.pos.distanceTo(world.playerTarget)).toBeLessThan(0.12);
    expect(lowest).toBeCloseTo(0, 2);
    expect(visited.size).toBeGreaterThanOrEqual(3);
    expect(contacts.size).toBeGreaterThanOrEqual(2);
  });

  it('rebinds a live actor out of a relocated solid and falls when the tile underneath is removed', () => {
    const c = original();
    const { agent, world, nav } = fixtures.actor(c);
    const edited = structuredClone(c);
    const slot = edited.scene.tiles.find((tile) => tile.id === 'log_rest')!.slots.w;
    slot.offset = [0.65, 0.55];
    const blocked = fixtures.scene(edited);
    const prop = blocked.layout.colliders.find((item) => item.id === 'log_rest.w')!;
    const oldFloor = nav.nearestWalkable(prop.center[0], prop.center[2])!;
    expect(Math.hypot(oldFloor.x - prop.center[0], oldFloor.z - prop.center[2])).toBeLessThan(0.2);
    agent.teleport(oldFloor);
    expect(agent.physical.intersectsStatic()).toBe(false);
    world.physical = blocked.physical;
    world.nav = blocked.nav;
    agent.rebindPhysical();
    expect(agent.physical.intersectsStatic()).toBe(false);
    expect(Math.hypot(agent.pos.x - oldFloor.x, agent.pos.z - oldFloor.z)).toBeGreaterThan(0.15);

    const a = agent.pos.clone();
    const tile = blocked.nav.cellAt(a.x, a.z)!.tileId;
    edited.scene.tiles = edited.scene.tiles.filter((item) => item.id !== tile);
    const gap = fixtures.scene(edited);
    world.physical = gap.physical;
    world.nav = gap.nav;
    agent.rebindPhysical();
    expect(agent.pos.distanceTo(a)).toBe(0);
    for (let i = 0; i < 12; i++) tickAgent(agent, world);
    expect(agent.physical.grounded).toBe(false);
    expect(agent.pos.y).toBeLessThan(a.y - 0.15);
  });

  it('has no fictitious support at water height or beyond the forest, and only wades with permission', () => {
    const c = fresh();
    const blocked = fixtures.scene(c);
    const pond = blocked.tiles.find((tile) => tile.id === 'pond')!;
    const [x, cap, z] = pond.origin;
    const waterCell = blocked.nav.cellAt(x, z)!;
    expect(waterCell.walkable).toBe(false);
    const bed = blocked.physical.supportAt(x, cap + 0.05, z, 1)!;
    expect(bed.surface).toBe('water');
    expect(bed.y).toBeLessThan(cap - 0.08);
    const bank = blocked.nav.nearestWalkable(x, z)!;
    expect(bank.walkable).toBe(true);
    const denied = blocked.physical.createCharacter(bank.x, bank.y, bank.z);
    let boundaryHit = false;
    for (let i = 0; i < 120; i++) {
      const dx = x - denied.feet.x, dz = z - denied.feet.z;
      const step = PHYSICS_DT / Math.hypot(dx, dz);
      denied.advance(dx * step, dz * step);
      blocked.physical.step();
      boundaryHit ||= !!denied.wall && blocked.physical.describe(denied.wall.collider).surface === 'boundary';
      expect(blocked.layout.sample(denied.feet.x, denied.feet.z)?.water).toBe(false);
    }
    expect(boundaryHit).toBe(true);
    denied.dispose();

    c.creature.motion.physical = { ...c.creature.motion.physical!, water: 'wade' };
    const wade = fixtures.scene(c);
    expect(wade.nav.cellAt(x, z)?.walkable).toBe(true);
    const wadeBank = wade.nav.cellAt(bank.x, bank.z)!;
    const path = wade.nav.findPath(wadeBank, wade.nav.cellAt(x, z)!);
    expect(path).not.toBeNull();
    const capsule = wade.physical.createCharacter(wadeBank.x, wadeBank.y, wadeBank.z);
    for (const cell of path!.slice(1)) {
      for (let i = 0; i < 40; i++) {
        const dx = cell.x - capsule.feet.x, dz = cell.z - capsule.feet.z;
        const distance = Math.hypot(dx, dz);
        if (distance < 0.01) break;
        const step = Math.min(PHYSICS_DT / distance, 1);
        capsule.advance(dx * step, dz * step);
        wade.physical.step();
      }
      expect(Math.hypot(cell.x - capsule.feet.x, cell.z - capsule.feet.z)).toBeLessThan(0.02);
    }
    expect(wade.layout.sample(capsule.feet.x, capsule.feet.z)?.water).toBe(true);
    expect(capsule.grounded).toBe(true);
    expect(capsule.feet.y).toBeCloseTo(bed.y, 2);
    expect(wade.layout.sample(-8, 1)).toBeUndefined();
    capsule.reset(-8, 0.25, 1);
    capsule.advance(0, 0);
    wade.physical.step();
    expect(capsule.grounded).toBe(false);
    expect(capsule.vy).toBeLessThan(0);
    capsule.dispose();
  });
});
