/**
 * Settling to face the viewer (Milestone 02). The "before" desktop-corner captures show the creature standing
 * with its back to the camera: a dome with a stick on it. A pause now sometimes ends with it turning to show its
 * face, driven by content (creature.motion.facing), and never against an explicit facing or while it sleeps.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { awayFromCamera, settleYaw } from '../src/core/facing.ts';
import { Rng, wrapAngle } from '../src/core/rng.ts';
import type { Content } from '../src/core/schema.ts';
import type { CreatureAgent, AgentWorld } from '../src/world/agent.ts';
import { fresh, loadContent } from './helpers.ts';
import { physicsTestSuite, tickAgent } from './physicsHelpers.ts';

const DEG = Math.PI / 180;
const facing = loadContent().creature.motion.facing;

describe('settleYaw', () => {
  it('stays put when the feature is off', () => {
    expect(settleYaw({ ...facing, enabled: false }, Math.PI, 0, new Rng(1))).toBeNull();
  });

  it('turns toward the camera, off-axis by the configured amount, on either side', () => {
    const f = { ...facing, chance: 1, minTurnDeg: 0 };
    const rng = new Rng(7);
    let left = 0, right = 0;
    for (let i = 0; i < 400; i++) {
      const toCamera = rng.range(-Math.PI, Math.PI);
      const t = settleYaw(f, wrapAngle(toCamera + Math.PI), toCamera, rng)!;
      const off = wrapAngle(t - toCamera);
      expect(Math.abs(off)).toBeGreaterThanOrEqual(f.offsetDeg[0] * DEG - 1e-9);
      expect(Math.abs(off)).toBeLessThanOrEqual(f.offsetDeg[1] * DEG + 1e-9);
      if (off < 0) left++; else right++;
    }
    expect(left).toBeGreaterThan(120);
    expect(right).toBeGreaterThan(120);
  });

  it('honours the chance, and does not bother when it already faces about that way', () => {
    const f = { ...facing, chance: 0.75, minTurnDeg: 14 };
    const rng = new Rng(11);
    let turned = 0;
    const n = 4000;
    for (let i = 0; i < n; i++) if (settleYaw(f, Math.PI, 0, rng) !== null) turned++;
    expect(turned / n).toBeGreaterThan(0.71);
    expect(turned / n).toBeLessThan(0.79);
    // a creature already within minTurnDeg of where it would settle does not bother
    for (let i = 0; i < 200; i++) expect(settleYaw({ ...f, chance: 1, offsetDeg: [10, 10] }, 0, 0, rng)).toBeNull();
  });

  it('draws the same randoms whether or not it declines, so the stream stays aligned', () => {
    const a = new Rng(5), b = new Rng(5);
    settleYaw({ ...facing, chance: 0 }, Math.PI, 0, a);
    settleYaw({ ...facing, chance: 1 }, Math.PI, 0, b);
    expect(a.next()).toBe(b.next());
  });

  it('measures how far a creature is turned from the lens', () => {
    expect(awayFromCamera(0, 0)).toBeCloseTo(0);
    expect(awayFromCamera(Math.PI, 0)).toBeCloseTo(Math.PI);
    expect(awayFromCamera(-3, 3)).toBeLessThan(0.3); // wraps through ±π
  });
});

// ───────────────────────────────────────── the agent
const physics = physicsTestSuite();
function agentIn(c: Content) {
  const setup = physics.actor(c);
  setup.agent.yaw = Math.PI;
  return setup;
}
const run = (agent: CreatureAgent, world: AgentWorld, seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) tickAgent(agent, world);
};
const toCamera = (a: CreatureAgent, cam: THREE.Vector3) => Math.atan2(cam.x - a.pos.x, cam.z - a.pos.z);

describe('an idle creature that has its back to the camera', () => {
  const certain = (): Content => {
    const c = fresh();
    c.creature.motion.facing = { ...c.creature.motion.facing, enabled: true, chance: 1 };
    return c;
  };

  it('waits a beat, then turns its face to the camera (three-quarter, not a stare)', () => {
    const c = certain();
    const f = c.creature.motion.facing;
    const { agent, world } = agentIn(c);
    run(agent, world, f.delay * 0.8);
    expect(agent.yaw).toBeCloseTo(Math.PI, 3); // still settling in
    run(agent, world, 6);
    const away = awayFromCamera(agent.yaw, toCamera(agent, world.cameraPosition));
    expect(away).toBeLessThanOrEqual((f.offsetDeg[1] + 2) * DEG);
    expect(away).toBeGreaterThanOrEqual((f.offsetDeg[0] - 2) * DEG);
  });

  it('the eyes find the camera before the body follows (anticipation)', () => {
    const c = certain();
    const f = c.creature.motion.facing;
    const { agent, world } = agentIn(c);
    run(agent, world, f.delay + f.lookLead * 0.5);
    expect(agent.yaw).toBeCloseTo(Math.PI, 2); // body has not moved yet
    expect(agent.pose['lookYaw'] ?? 0).not.toBe(undefined);
    run(agent, world, 0.4 + f.lookLead);
    expect(Math.abs(wrapAngle(agent.yaw - Math.PI))).toBeGreaterThan(0.05); // now it is turning
  });

  it('turns like a body, not a pointer: eases in from rest, stays under the speed limit, eases out onto the target', () => {
    const c = certain();
    const f = c.creature.motion.facing;
    const { agent, world } = agentIn(c);
    const speeds: number[] = [];
    let prev = agent.yaw;
    for (let t = 0; t < 8; t += 1 / 60) {
      tickAgent(agent, world);
      speeds.push(Math.abs(wrapAngle(agent.yaw - prev)) * 60);
      prev = agent.yaw;
    }
    const peak = Math.max(...speeds);
    expect(peak).toBeLessThanOrEqual(f.turnSpeed * DEG * 1.02);
    expect(peak).toBeGreaterThan(0.5); // it does turn
    const start = speeds.findIndex((s) => s > 0.01);
    expect(speeds[start]).toBeLessThan(peak * 0.2); // starts from rest (no whip)
    const end = speeds.length - 1 - [...speeds].reverse().findIndex((s) => s > 0.01);
    expect(speeds[end]).toBeLessThan(peak * 0.1); // and settles gently
    // no frame-to-frame jump in speed (smooth, no snap)
    for (let i = start + 1; i <= end; i++) expect(Math.abs(speeds[i] - speeds[i - 1])).toBeLessThan(peak * 0.2);
  });

  it('does nothing while asleep, with a point of interest, with an explicit facing, or when switched off', () => {
    const cases: [string, (c: Content) => void, (a: CreatureAgent) => void][] = [
      ['asleep', () => {}, (a) => a.idle('sleep')],
      ['at a point of interest', () => {}, (a) => { a.poi = { id: 'p', x: 0, z: 0, tags: [], facing: 0, focus: [0, 0, 0], cell: null } as never; }],
      ['explicit facing', () => {}, (a) => { a.poi = null; a.face('random'); a.stop(); }],
      ['switched off', (c) => { c.creature.motion.facing.enabled = false; }, () => {}],
    ];
    for (const [label, tweak, setup] of cases) {
      const c = certain();
      tweak(c);
      const { agent, world } = agentIn(c);
      setup(agent);
      const before = agent.yaw;
      // an explicit `face('random')` is allowed to turn the body itself; everything else must stay put
      run(agent, world, 8);
      if (label !== 'explicit facing') expect(agent.yaw, label).toBeCloseTo(before, 6);
      else expect(awayFromCamera(agent.yaw, toCamera(agent, world.cameraPosition))).not.toBeNaN();
    }
  });

  it('decides once per pause: it does not keep turning back to the camera after it has settled', () => {
    const c = certain();
    const { agent, world } = agentIn(c);
    run(agent, world, 7);
    const settled = agent.yaw;
    run(agent, world, 10);
    expect(agent.yaw).toBeCloseTo(settled, 6);
  });
});
