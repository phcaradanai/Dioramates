import { describe, expect, it } from 'vitest';
import {
  canonicalJumpMotion, jumpMotionIssue, planJump, sampleJumpEdge, JumpPoseLayer,
  type JumpGround, type JumpPhase, type JumpPoseState,
} from '../src/core/jump.ts';
import { PHYSICS_DT } from '../src/world/characterPhysics.ts';
import type { CreatureAgent, AgentWorld, WorldContact } from '../src/world/agent.ts';
import { activateComposition } from '../src/core/compositions.ts';
import { fresh, withTiles } from './helpers.ts';
import { physicsTestSuite, tickAgent } from './physicsHelpers.ts';

const fixtures = physicsTestSuite();

/** Two empty meadow tiles side by side (x = 0 and x = 1), at the given levels: a bare ledge, a bare cliff. */
function twoTiles(a: number, b: number, options?: Partial<AgentWorld>) {
  const set = fixtures.actor(withTiles([{ x: 0, level: a }, { x: 1, level: b }]), options);
  return { ...set, ...startAt(set.agent, set.world, 0.6, 0) };
}

function startAt(agent: CreatureAgent, world: AgentWorld, x: number, z: number) {
  agent.teleport(world.nav.nearestWalkable(x, z)!);
  for (let i = 0; i < 30; i++) tickAgent(agent, world);
  expect(agent.physical.grounded).toBe(true);
  return {};
}

/** Tick until the hop is over; the phases it passed through, the highest feet, and the tick count in the air. */
function fly(agent: CreatureAgent, world: AgentWorld, max = 400) {
  const phases: JumpPhase[] = [agent.jumpPhase];
  let apex = agent.pos.y, airTicks = 0, ticks = 0;
  const start = agent.pos.y;
  while (agent.jumpPhase !== 'grounded' && ticks++ < max) {
    tickAgent(agent, world);
    if (phases.at(-1) !== agent.jumpPhase) phases.push(agent.jumpPhase);
    if (agent.jumpPhase === 'airborne') airTicks++;
    apex = Math.max(apex, agent.pos.y);
    expect(agent.physical.intersectsStatic()).toBe(false);
  }
  return { phases, apex: apex - start, airTicks, ticks };
}

/** The pre-garden milestone geometry these production-forest jumps were written against, parked in the bank. */
const original = () => {
  const c = fresh();
  activateComposition(c.scene, 'original');
  return c;
};

describe('the jump pose layer: follow-through in the air', () => {
  it('curls back as it rises, flops forward as it falls, and springs past rest on touchdown before settling', () => {
    const c = fresh();
    const m = canonicalJumpMotion();
    const layer = new JumpPoseLayer(c.animation);
    const plan = planJump(m, 9.81, PHYSICS_DT, 0.8, 0);
    if ('refusal' in plan) throw new Error(plan.refusal);
    const leafRest = c.animation.channels.leaf.rest;
    const dt = PHYSICS_DT;
    const curl: number[] = [], leaf: number[] = [];
    const step = (s: JumpPoseState) => {
      const pose = { curlBend: 0, leaf: leafRest, squash: 0, footL: 0, footR: 0, lift: 0 };
      layer.apply(pose, m, s, dt);
      curl.push(pose.curlBend);
      leaf.push(pose.leaf - leafRest);
    };
    // the crouch first: nothing happens to the curl while it is still on the ground
    const antFrames = Math.ceil(m.anticipation.time / dt);
    for (let i = 0; i < antFrames; i++)
      step({ phase: 'anticipation', anticipation: (i + 1) / antFrames, vy: 0, launchSpeed: plan.launchSpeed, landing: 0 });
    expect(Math.max(...curl.slice(0, antFrames).map(Math.abs))).toBeLessThan(0.5);
    // then the flight, integrated exactly the way the plan itself was: v -= g dt, y += v dt
    let vy = plan.launchSpeed;
    const airborne = curl.length;
    for (let i = 0; i < plan.ticks; i++) {
      vy -= 9.81 * dt;
      step({ phase: 'airborne', anticipation: 1, vy, launchSpeed: plan.launchSpeed, landing: 0 });
    }
    const flightCurl = curl.slice(airborne), flightLeaf = leaf.slice(airborne);
    const rising = flightCurl.filter((_, i) => i < plan.ticks / 2);
    expect(Math.min(...rising)).toBeLessThan(-6); // dragged back while it climbs
    expect(Math.min(...rising.map((_, i) => flightLeaf[i]))).toBeLessThan(-12);
    expect(Math.max(...flightCurl)).toBeGreaterThan(3); // and flopped forward by the time it comes down
    expect(Math.max(...flightLeaf)).toBeGreaterThan(5);
    // touchdown: the springs carry the fall's momentum past rest and then settle
    const touchdown = curl.length;
    step({ phase: 'recovery', anticipation: 1, vy: 0, launchSpeed: 0, landing: Math.abs(vy) });
    for (let i = 0; i < Math.round(4 / dt); i++)
      step({ phase: 'grounded', anticipation: 0, vy: 0, launchSpeed: 0, landing: 0 });
    expect(Math.min(...curl.slice(touchdown, touchdown + Math.round(0.6 / dt)))).toBeLessThan(-1.5);
    const last = Math.round(1 / dt);
    expect(Math.abs(curl[curl.length - last])).toBeLessThan(0.4);
    expect(Math.abs(leaf[leaf.length - last])).toBeLessThan(0.4);
    expect(layer.active).toBe(false); // the layer has gone quiet on its own, as the doc promises
  });
});

describe('jump tuning', () => {
  it('loads a valid versioned tuning from content and refuses anything that is not a finite number', () => {
    const m = canonicalJumpMotion();
    expect(jumpMotionIssue(m)).toBeNull();
    m.maxReach = 9;
    expect(canonicalJumpMotion().maxReach).toBeLessThan(2); // every agent gets its own copy
    expect(jumpMotionIssue({ ...canonicalJumpMotion(), version: 2 })).toMatch(/version/);
    expect(jumpMotionIssue({ ...canonicalJumpMotion(), maxReach: NaN })).toMatch(/maxReach/);
    expect(jumpMotionIssue({ ...canonicalJumpMotion(), pose: { ...m.pose, tuck: 2 } })).toMatch(/pose\.tuck/);
    expect(jumpMotionIssue({ ...canonicalJumpMotion(), minReach: 2, maxReach: 1 })).toMatch(/minReach/);
  });

  it('derives launch speed from gravity and the fixed step, and refuses what the legs cannot do', () => {
    const m = canonicalJumpMotion();
    const plan = planJump(m, 9.81, PHYSICS_DT, 0.8, 0);
    if ('refusal' in plan) throw new Error(plan.refusal);
    // an independent integration with the physical character's step: v -= g dt, y += v dt, until it is back down
    let v = plan.launchSpeed, y = 0, n = 0, peak = 0;
    do {
      v -= 9.81 * PHYSICS_DT;
      y += v * PHYSICS_DT;
      peak = Math.max(peak, y);
      n++;
    } while (y > 0);
    expect(plan.ticks).toBe(n);
    expect(plan.peak).toBeCloseTo(peak, 3);
    expect(plan.airSpeed * plan.flightTime).toBeCloseTo(0.8, 6);
    expect(plan.airSpeed).toBeLessThanOrEqual(m.maxAirSpeed);
    expect(planJump(m, 9.81, PHYSICS_DT, 2, 0)).toEqual({ refusal: 'reach' });
    expect(planJump(m, 9.81, PHYSICS_DT, 0.8, 0.5)).toEqual({ refusal: 'rise' });
    expect(planJump(m, 9.81, PHYSICS_DT, 0.8, -0.5)).toEqual({ refusal: 'drop' });
    expect(planJump({ ...m, maxLaunchSpeed: 1 }, 9.81, PHYSICS_DT, 0.8, 0)).toEqual({ refusal: 'power' });
    expect(planJump({ ...m, maxAirSpeed: 0.3 }, 9.81, PHYSICS_DT, 0.8, 0)).toEqual({ refusal: 'speed' });
    expect(planJump(m, 9.81, PHYSICS_DT, 0.8, 0, () => false)).toEqual({ refusal: 'clearance' });
  });

  it('treats water and a cliff as ground the hop may not cross, however high the arc', () => {
    const edge = (y: (x: number) => number | undefined, walkable = (_x: number) => true): JumpGround => ({
      sample: (x) => (y(x) === undefined ? undefined : { y: y(x)!, walkable: walkable(x) }),
    });
    const sample = (g: JumpGround) => sampleJumpEdge(g, 0, 0, 1, 0, 0.16, 0.25);
    expect(sample(edge(() => 0))).toHaveProperty('profile');
    expect(sample(edge((x) => (x < 0.5 ? 0 : 0.25)))).toHaveProperty('profile'); // one step is the policy
    expect(sample(edge((x) => (x < 0.5 ? 0 : 0.5)))).toEqual({ refusal: 'policy' }); // a cliff
    expect(sample(edge(() => -0.1, (x) => x < 0.4 || x > 0.6))).toEqual({ refusal: 'policy' }); // a pond between dry banks
    expect(sample(edge((x) => (x < 0.5 ? 0 : undefined)))).toEqual({ refusal: 'policy' }); // no ground at all
    expect(sampleJumpEdge({ ...edge(() => 0), routable: (x) => x < 0.5 }, 0, 0, 1, 0, 0.16, 0.25)).toEqual({ refusal: 'region' });
  });
});

describe('Curlet hops on the shared physical world', () => {
  it('crouches, launches, flies and lands on the real ground, passing the phases in order and touching down once', () => {
    const lands: WorldContact[] = [];
    const { agent, world } = twoTiles(0, 0, { surfaceContact: (_a, hit) => { if (hit.kind === 'land') lands.push(hit); } });
    const x0 = agent.pos.x;
    expect(agent.jumpPhase).toBe('grounded');
    expect(agent.requestJump(x0 + 0.8, agent.pos.z)).toBe(true);
    expect(agent.jumpPhase).toBe('anticipation');
    const plan = agent.jumpPlanned!;
    const crouch: number[] = [];
    const lifts: number[] = [];
    const tucks: number[] = [];
    let flight = 0;
    const start = agent.pos.y;
    for (let i = 0; i < 400 && agent.jumpPhase !== 'grounded'; i++) {
      const before = agent.jumpPhase;
      tickAgent(agent, world);
      if (before === 'anticipation' && agent.jumpPhase === 'anticipation') {
        crouch.push(agent.pose.squash);
        expect(agent.pos.y).toBeCloseTo(start, 2); // the crouch stays on the ground
        expect(Math.hypot(agent.pos.x - x0, 0)).toBeLessThan(1e-6);
      }
      if (agent.jumpPhase === 'airborne') {
        flight++;
        lifts.push(agent.pose.lift);
        tucks.push(agent.pose.footL);
      }
    }
    expect(agent.jumpPhase).toBe('grounded');
    // crouch bottoms out well below the resting squash, the animator's own lift channel stays off (physics owns the height)
    expect(Math.max(...crouch)).toBeGreaterThan(0.08);
    expect(Math.max(...lifts.map(Math.abs))).toBeLessThan(0.02);
    expect(Math.max(...tucks)).toBeGreaterThan(0.4);
    // it travelled the requested distance, flew for the planned ticks (touchdown within a couple of steps), landed on the ground
    expect(agent.pos.x - x0).toBeGreaterThan(0.7);
    expect(agent.pos.x - x0).toBeLessThan(0.85);
    expect(agent.pos.y).toBeCloseTo(start, 2);
    expect(Math.abs(flight - plan.ticks)).toBeLessThanOrEqual(3);
    expect(lands).toHaveLength(1);
    expect(lands[0].terrain).toBe(true);
  });

  it('reports the phases in order and peaks at the planned height without ever leaving the solid world', () => {
    const { agent, world } = twoTiles(0, 0);
    expect(agent.requestJump(agent.pos.x + 0.8, agent.pos.z)).toBe(true);
    const plan = agent.jumpPlanned!;
    const { phases, apex } = fly(agent, world);
    expect(phases).toEqual(['anticipation', 'airborne', 'recovery', 'grounded']);
    expect(apex).toBeGreaterThan(plan.peak - 0.03);
    expect(apex).toBeLessThan(plan.peak + 0.03);
    expect(agent.speed).toBeLessThan(0.05);
  });

  it('emits exactly one land on the real support of a ledge hop, however the touchdown tick falls', () => {
    // Rapier calls the capsule grounded while the feet still hover up to ~0.05 m over support, so the contact probe must
    // reach that far: sweep the hop length so touchdown falls at many sub-tick heights, up onto and down off a 0.25 m ledge.
    let hover = 0;
    for (const [from, to] of [[0, 1], [1, 0]] as const) {
      for (let reach = 0.7; reach <= 0.85; reach += 0.01) {
        const lands: WorldContact[] = [];
        const { agent, world, physical } = twoTiles(from, to, { surfaceContact: (_a, hit) => { if (hit.kind === 'land') lands.push(hit); } });
        const tx = agent.pos.x + reach;
        const ground = physical.supportAt(tx, 2, agent.pos.z, 4)!;
        expect(agent.requestJump(tx, agent.pos.z), `${from}>${to} reach ${reach}`).toBe(true);
        for (let i = 0; i < 400 && agent.jumpPhase !== 'recovery'; i++) tickAgent(agent, world);
        expect(agent.jumpPhase).toBe('recovery');
        hover = Math.max(hover, agent.pos.y - ground.y);
        expect(lands, `${from}>${to} reach ${reach} hover ${agent.pos.y - ground.y}`).toHaveLength(1);
        expect(lands[0].position.y).toBeCloseTo(ground.y, 3);
        expect(lands[0].terrain).toBe(true);
        fly(agent, world);
        expect(lands).toHaveLength(1);
      }
    }
    expect(hover).toBeGreaterThan(0.045); // the sweep does reach the case the old 0.045 probe missed
  });

  it('steps up onto a ledge and lands on its actual support height', () => {
    const { agent, world, physical } = twoTiles(0, 1);
    const ground = physical.supportAt(agent.pos.x + 0.8, 2, agent.pos.z, 4)!;
    expect(ground.y).toBeCloseTo(0.25, 3);
    expect(agent.requestJump(agent.pos.x + 0.8, agent.pos.z)).toBe(true);
    const plan = agent.jumpPlanned!;
    expect(plan.rise).toBeCloseTo(0.25, 3);
    const { apex } = fly(agent, world);
    expect(apex).toBeGreaterThan(0.25 + 0.1); // it cleared the lip, it did not teleport onto it
    expect(agent.pos.y).toBeCloseTo(ground.y, 2);
    expect(agent.pos.x).toBeGreaterThan(1.1);
    expect(agent.physical.grounded).toBe(true);
  });

  it('steps down off a ledge', () => {
    const { agent, world } = twoTiles(1, 0);
    expect(agent.requestJump(agent.pos.x + 0.8, agent.pos.z)).toBe(true);
    expect(agent.jumpPlanned!.rise).toBeCloseTo(-0.25, 3);
    fly(agent, world);
    expect(agent.pos.y).toBeCloseTo(0, 2);
    expect(agent.pos.x).toBeGreaterThan(1.1);
  });

  it('refuses a hop it cannot make and stays grounded', () => {
    const { agent, world } = twoTiles(0, 0);
    const { x, z } = agent.pos;
    for (const [tx, tz, why] of [[x + 3, z, 'reach'], [x + 0.05, z, 'reach'], [x, z + 4.5, 'reach'], [NaN, z, 'target']] as const) {
      expect(agent.requestJump(tx, tz), why).toBe(false);
      expect(agent.lastJumpRefusal).toBe(why);
    }
    // 1.1 m east is past the last tile: no ground to land on
    agent.teleport(world.nav.nearestWalkable(2.5, 0)!);
    for (let i = 0; i < 30; i++) tickAgent(agent, world);
    expect(agent.requestJump(agent.pos.x + 0.8, agent.pos.z)).toBe(false);
    expect(agent.lastJumpRefusal).toBe('support');
    agent.jumpMotion.maxReach = NaN;
    expect(agent.requestJump(x, z + 0.7)).toBe(false);
    expect(agent.lastJumpRefusal).toBe('tuning');
    expect(agent.jumpPhase).toBe('grounded');
  });

  it('never hops a cliff fence, even when the tuning could clear the wall', () => {
    const { agent, world, physical } = twoTiles(0, 2);
    Object.assign(agent.jumpMotion, { maxRise: 1, maxLaunchSpeed: 6, apexMax: 1 });
    const x = agent.pos.x + 0.8;
    expect(physical.supportAt(x, 3, agent.pos.z, 5)!.y).toBeCloseTo(0.5, 3);
    expect(agent.requestJump(x, agent.pos.z)).toBe(false);
    expect(agent.lastJumpRefusal).toBe('region');
    expect(agent.jumpPhase).toBe('grounded');
    tickAgent(agent, world);
    expect(agent.pos.y).toBeCloseTo(0, 2);
  });

  it('never hops into or across the pond water', () => {
    const c = original();
    const { agent, world, physical, nav } = fixtures.actor(c);
    Object.assign(agent.jumpMotion, { maxReach: 1.2, maxRise: 1, maxDrop: 1, maxLaunchSpeed: 6, apexMax: 1, maxAirSpeed: 6 });
    const water: [number, number][] = [];
    const dry = (x: number, z: number) => physical.layout.sample(x, z)?.walkable === true;
    for (let x = 1; x <= 3; x += 0.05) for (let z = 1; z <= 3; z += 0.05) if (physical.layout.sample(x, z)?.water) water.push([x, z]);
    expect(water.length).toBeGreaterThan(0);
    const starts = [...nav.cells.values()].filter((cell) => cell.walkable && water.some(([wx, wz]) => Math.hypot(wx - cell.x, wz - cell.z) < 0.9));
    expect(starts.length).toBeGreaterThan(0);
    let tried = 0;
    for (const cell of starts) {
      agent.teleport(cell);
      for (let i = 0; i < 20; i++) tickAgent(agent, world);
      for (const [wx, wz] of water) {
        const d = Math.hypot(wx - agent.pos.x, wz - agent.pos.z);
        if (d < 0.35 || d > 1.2) continue;
        // a landing on the far bank that crosses water, or one in the water itself
        for (const k of [1, 1.4, 1.8]) {
          const tx = agent.pos.x + ((wx - agent.pos.x) * k), tz = agent.pos.z + ((wz - agent.pos.z) * k);
          if (Math.hypot(tx - agent.pos.x, tz - agent.pos.z) > 1.2 || !dry(tx, tz)) continue;
          const midWater = physical.layout.sample((tx + agent.pos.x) / 2, (tz + agent.pos.z) / 2)?.water;
          if (!midWater && !physical.layout.sample(wx, wz)?.water) continue;
          tried++;
          expect(agent.requestJump(tx, tz)).toBe(false);
          expect(agent.jumpPhase).toBe('grounded');
        }
      }
      if (tried > 12) break;
    }
    expect(tried).toBeGreaterThan(0);
  });

  it('refuses a second request mid-hop and recovers cleanly when teleported out of one', () => {
    const { agent, world, nav } = twoTiles(0, 0);
    expect(agent.requestJump(agent.pos.x + 0.8, agent.pos.z)).toBe(true);
    expect(agent.requestJump(agent.pos.x + 0.8, agent.pos.z)).toBe(false);
    expect(agent.lastJumpRefusal).toBe('busy');
    while (agent.jumpPhase !== 'airborne') tickAgent(agent, world);
    for (let i = 0; i < 4; i++) tickAgent(agent, world);
    expect(agent.physical.grounded).toBe(false);
    agent.teleport(nav.nearestWalkable(0, 0)!);
    expect(agent.jumpPhase).toBe('grounded');
    for (let i = 0; i < 30; i++) tickAgent(agent, world);
    expect(agent.physical.grounded).toBe(true);
    expect(agent.requestJump(agent.pos.x + 0.7, agent.pos.z)).toBe(true);
  });

  it('does not alter walking: a hop is followed by an ordinary raw walk that arrives and a solid still blocks it', () => {
    const { agent, world, layout } = fixtures.actor(original());
    const flat = fixtures.actor(withTiles([{ x: 0 }, { x: 1 }]));
    flat.agent.teleport(flat.world.nav.nearestWalkable(0.2, 0)!);
    for (let i = 0; i < 30; i++) tickAgent(flat.agent, flat.world);
    expect(flat.agent.requestJump(flat.agent.pos.x + 0.7, flat.agent.pos.z)).toBe(true);
    fly(flat.agent, flat.world);
    const goal = { x: flat.agent.pos.x + 0.9, z: flat.agent.pos.z };
    flat.agent.trialWalk(goal.x, goal.z);
    let fastest = 0;
    for (let i = 0; i < 600 && flat.agent.moving(); i++) {
      tickAgent(flat.agent, flat.world);
      fastest = Math.max(fastest, flat.agent.speed);
    }
    expect(Math.hypot(flat.agent.pos.x - goal.x, flat.agent.pos.z - goal.z)).toBeLessThan(0.08);
    expect(fastest).toBeGreaterThan(0.3);
    expect(fastest).toBeLessThan(0.7); // walking pace, not the hop's air speed

    // the production forest: a raw walk at the pine trunk is stopped by the collider, not routed around it
    const pine = layout.colliders.find((item) => item.kind === 'object' && item.id === 'pines.e')!;
    const [px, , pz] = pine.center;
    const start = [...world.nav.cells.values()].filter((cell) => cell.walkable && Math.abs(cell.x - px - 0.9) < 0.15 && Math.abs(cell.z - pz) < 0.15)[0]
      ?? [...world.nav.cells.values()].find((cell) => cell.walkable && Math.hypot(cell.x - px, cell.z - pz) > 0.7 && Math.hypot(cell.x - px, cell.z - pz) < 1.1)!;
    agent.teleport(start);
    for (let i = 0; i < 30; i++) tickAgent(agent, world);
    agent.trialWalk(px, pz);
    for (let i = 0; i < 400; i++) tickAgent(agent, world);
    expect(agent.physical.intersectsStatic()).toBe(false);
    expect(Math.hypot(agent.pos.x - px, agent.pos.z - pz)).toBeGreaterThan(world.physical.config.radius);
    expect(agent.moving()).toBe(false);
  });
});
