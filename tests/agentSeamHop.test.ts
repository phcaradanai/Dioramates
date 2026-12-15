import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { AgentWorld, CreatureAgent } from '../src/world/agent.ts';
import type { Poi } from '../src/core/nav.ts';
import { wrapAngle } from '../src/core/rng.ts';
import { withTiles } from './helpers.ts';
import { physicsTestSuite, tickAgent } from './physicsHelpers.ts';

const fixtures = physicsTestSuite();

/**
 * Two empty meadow tiles side by side (x = 0 and x = 1) at the given levels: a bare ledge, a bare cliff.
 * The creature starts on the west tile, on its feet.
 */
function twoTiles(a: number, b: number, options?: Partial<AgentWorld>) {
  const set = fixtures.actor(withTiles([{ x: 0, level: a }, { x: 1, level: b }]), options);
  const { agent, world } = set;
  agent.teleport(world.nav.nearestWalkable(0.6, 0)!);
  for (let i = 0; i < 30; i++) tickAgent(agent, world);
  expect(agent.physical.grounded).toBe(true);
  return { agent, world };
}

/** Advance the sim until the motion is over (grounded, no route left); records the hop phases it passed through. */
function runUntilSettled(agent: CreatureAgent, world: AgentWorld, max = 2400) {
  const phases: string[] = [];
  let prev = agent.jumpPhase;
  let ticks = 0;
  for (; ticks < max; ticks++) {
    tickAgent(agent, world);
    if (agent.jumpPhase !== prev) {
      phases.push(agent.jumpPhase);
      prev = agent.jumpPhase;
    }
    if (agent.jumpPhase === 'grounded' && !agent.moving()) break;
  }
  return { phases, ticks: ticks + 1 };
}

describe('an ordinary route hands its one-step seam to a hop', () => {
  it('stops at the lip, hops up once and picks the same route up after the landing', () => {
    const { agent, world } = twoTiles(0, 1);
    world.playerTarget = new THREE.Vector3(1.6, 0.25, 0);
    expect(agent.goto({ do: 'goto', target: 'player', near: 0.05 })).toBe(true);
    const { phases, ticks } = runUntilSettled(agent, world);
    expect(ticks).toBeLessThan(2400);
    // exactly one cue → burst → settle, launched by the walk itself
    expect(phases).toEqual(['anticipation', 'airborne', 'recovery', 'grounded']);
    expect(agent.seamHops).toBe(1);
    // it stands one level up and finished the route it was on
    expect(agent.pos.y).toBeCloseTo(0.25, 1);
    expect(agent.pos.x).toBeGreaterThan(1.0);
    expect(Math.hypot(agent.pos.x - 1.6, agent.pos.z)).toBeLessThan(0.12);
    expect(agent.moving()).toBe(false);
    expect(agent.blocked).toBe(false);
  });

  it('falls back to the collision-driven walk when the hop cannot reach, and tries the crossing once', () => {
    const { agent, world } = twoTiles(0, 1);
    agent.jumpMotion = { ...agent.jumpMotion, maxReach: 0.31 }; // the crossing is beyond these legs
    world.playerTarget = new THREE.Vector3(1.6, 0.25, 0);
    expect(agent.goto({ do: 'goto', target: 'player', near: 0.05 })).toBe(true);
    const { phases, ticks } = runUntilSettled(agent, world);
    expect(ticks).toBeLessThan(2400);
    expect(phases).toEqual([]);                      // nothing ever launched
    expect(agent.seamHops).toBe(0);
    expect(agent.lastJumpRefusal).toBe('reach');     // the crossing was tried, and this is why it walked instead
    expect(agent.pos.y).toBeCloseTo(0.25, 1);        // the capsule's own autostep carried it up all the same
    expect(Math.hypot(agent.pos.x - 1.6, agent.pos.z)).toBeLessThan(0.12);
    expect(agent.blocked).toBe(false);
  });

  it("keeps the goto's poi and final facing across the hop", () => {
    const { agent, world } = twoTiles(0, 1);
    const cell = world.nav.cellAt(1.6, 0)!;
    const poi: Poi = {
      id: 't1.anchor.observe', kind: 'anchor', tags: ['observe'], x: 1.6, y: cell.y, z: 0,
      facing: 2.2, tileId: 't1', focus: [1.6, 0.5, 0], cell,
    };
    world.pois = [poi];
    expect(agent.goto({ do: 'goto', target: 'poi', tag: 'observe' })).toBe(true);
    const { phases } = runUntilSettled(agent, world);
    expect(phases).toEqual(['anticipation', 'airborne', 'recovery', 'grounded']);
    expect(agent.seamHops).toBe(1);
    expect(Math.hypot(agent.pos.x - 1.6, agent.pos.z)).toBeLessThan(0.12);
    // the facing the goto wanted is the one it settles into at arrival, not one the hop left behind
    for (let i = 0; i < 300 && agent.turning(); i++) tickAgent(agent, world);
    expect(agent.turning()).toBe(false);
    expect(Math.abs(wrapAngle(agent.yaw - poi.facing))).toBeLessThan(0.12);
  });

  it('never hops a flat seam or a cliff; a blocked walk reports which ending it was', () => {
    // level ground across the tile seam: the walk crosses it and nothing launches
    const flat = twoTiles(0, 0);
    flat.world.playerTarget = new THREE.Vector3(1.6, 0, 0);
    expect(flat.agent.goto({ do: 'goto', target: 'player', near: 0.05 })).toBe(true);
    const flatRun = runUntilSettled(flat.agent, flat.world);
    expect(flatRun.phases).toEqual([]);
    expect(flat.agent.seamHops).toBe(0);
    expect(Math.hypot(flat.agent.pos.x - 1.6, flat.agent.pos.z)).toBeLessThan(0.12);

    // a two-level step is a cliff, not a seam: the route never crosses it and nothing launches
    const cliff = twoTiles(0, 2);
    cliff.world.playerTarget = new THREE.Vector3(1.6, 0.5, 0);
    expect(cliff.agent.goto({ do: 'goto', target: 'player', near: 0.05 })).toBe(true); // routed to the nearest reachable cell instead
    const cliffRun = runUntilSettled(cliff.agent, cliff.world);
    expect(cliffRun.phases).toEqual([]);
    expect(cliff.agent.seamHops).toBe(0);
    expect(cliff.agent.pos.x).toBeLessThan(1.0);
    expect(cliff.agent.moving()).toBe(false);

    // a raw walk into the cliff fence ends against the obstacle, and `blocked` distinguishes that ending
    cliff.agent.trialWalk(2.4, 0);
    expect(cliff.agent.blocked).toBe(false); // a fresh motion starts as an arrival-pending one
    runUntilSettled(cliff.agent, cliff.world);
    expect(cliff.agent.blocked).toBe(true); // this one ended against the obstacle, not at its destination
    expect(cliff.agent.moving()).toBe(false);
  });
});
