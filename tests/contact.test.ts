/**
 * Ground contact (Milestone 03): the animation itself says when the creature's weight reaches the ground — a foot
 * planting while walking (step), the body coming down from the air (land), it settling onto the ground (rest) — as
 * crossings of the pose channels, never timers. The world receives them as `surfaceContact` (prints, ripples), and
 * the world's own transitions (rain, a puddle, a leaf pile, snow, a butterfly) reach the creature through the same
 * reaction pipeline as a falling leaf: `context()`.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { Content } from '../src/core/schema.ts';
import { Animator, restPose, type ContactEvent } from '../src/core/anim.ts';
import { damp } from '../src/core/rng.ts';
import type { WorldContact } from '../src/world/agent.ts';
import { fresh, loadContent } from './helpers.ts';
import { physicsTestSuite, tickAgent } from './physicsHelpers.ts';

const DT = 1 / 60;
type Timed = { t: number } & ContactEvent;

/** The agent's own locomotion law, reproduced (as in motion.test.ts), collecting the animator's contacts. */
function makeSim() {
  const c = fresh();
  c.animation.procedural.breath.amount = 0; // breathing off: a test about feet does not measure the breath
  const anim = new Animator(c.animation, 3);
  const stride = c.creature.motion.walkSpeed * c.animation.clips.walk.duration;
  const ant = c.animation.procedural.inertia.anticipation;
  let speed = 0, windup = 0, t = 0;
  const all: Timed[] = [];
  const perFrame: ContactEvent[][] = [];
  const step = (want: number) => {
    let w = want;
    if (w > 0.05 && speed < 0.04 && ant.time > 0) {
      windup = Math.min(1, windup + DT / ant.time);
      if (windup < 1) w = 0;
    } else windup = 0;
    const prev = speed;
    speed = damp(speed, w, w > speed ? 4 : 7, DT);
    anim.setBase(speed > 0.06 ? 'walk' : 'idle');
    anim.update(DT, { speed, accel: (speed - prev) / DT, turn: 0, stride, energy: 0.8, joy: 0.6, curiosity: 0.5, look: null, windup });
    t += DT;
    perFrame.push([...anim.contacts]);
    all.push(...anim.contacts.map((e) => ({ t, ...e })));
  };
  return { c, anim, all, perFrame, run: (seconds: number, want: number) => { for (let i = 0; i < Math.round(seconds / DT); i++) step(want); } };
}

describe('the animation\'s own ground contacts', () => {
  it('walking plants the feet one after the other, evenly spaced, each lift measured', () => {
    const sim = makeSim();
    sim.run(1, 0);
    sim.run(5, 0.9);
    const steps = sim.all.filter((e) => e.kind === 'step');
    expect(steps.length).toBeGreaterThan(10);
    // walking is feet, nothing else: the body never lands or rests mid-stride
    expect(sim.all.filter((e) => e.kind !== 'step')).toHaveLength(0);
    for (const e of steps) {
      expect(e.foot === 0 || e.foot === 1).toBe(true);
      expect(e.intensity).toBeGreaterThan(0);
      expect(e.intensity).toBeLessThanOrEqual(1);
    }
    // steady walk: the feet strictly alternate, about half a cycle apart (cycle = walk clip duration)
    const tail = steps.filter((e) => e.t > 3);
    for (let i = 1; i < tail.length; i++) {
      expect(tail[i].foot).toBe(1 - tail[i - 1].foot);
      expect(tail[i].t - tail[i - 1].t).toBeGreaterThan(0.15);
      expect(tail[i].t - tail[i - 1].t).toBeLessThan(0.5);
    }
  });

  it('one update crosses each channel at most once — even at the dt ceiling of 0.1 s', () => {
    const c = fresh();
    c.animation.procedural.breath.amount = 0;
    const anim = new Animator(c.animation, 3);
    const stride = c.creature.motion.walkSpeed * c.animation.clips.walk.duration;
    anim.setBase('walk');
    for (let i = 0; i < 60; i++) {
      anim.update(0.1, { speed: 0.9, accel: 0, turn: 0, stride, energy: 0.8, joy: 0.6, curiosity: 0.5, look: null });
      for (const kind of ['step', 'land', 'rest'] as const) {
        const ofKind = anim.contacts.filter((e) => e.kind === kind);
        expect(new Set(ofKind.map((e) => e.foot)).size, `update ${i}, ${kind}`).toBe(ofKind.length);
      }
    }
  });

  it('a hop lands exactly once, however high it lifted', () => {
    const sim = makeSim();
    sim.run(0.5, 0);
    sim.anim.play('hop', 1.15);
    sim.run(1.5, 0);
    const lands = sim.all.filter((e) => e.kind === 'land');
    expect(lands).toHaveLength(1);
    expect(lands[0].intensity).toBeGreaterThan(0);
    expect(lands[0].intensity).toBeLessThanOrEqual(1);
    // the feet come down again around the landing — but never a second landing
    expect(sim.all.filter((e) => e.kind === 'step').length).toBeLessThanOrEqual(2);
  });

  it('settling into a rest presses the ground once, and staying there presses nothing more', () => {
    const sim = makeSim();
    sim.run(1, 0);
    sim.anim.setBase('rest');
    sim.run(2, 0);
    const rests = sim.all.filter((e) => e.kind === 'rest');
    expect(rests).toHaveLength(1);
    expect(rests[0].intensity).toBeGreaterThan(0);
    sim.run(3, 0);
    expect(sim.all.filter((e) => e.kind === 'rest')).toHaveLength(1);
  });

  it('standing still touches nothing at all', () => {
    const sim = makeSim();
    sim.run(3, 0);
    expect(sim.all).toHaveLength(0);
  });
});

// ───────────────────────────────────────── the agent
const physics = physicsTestSuite();
function agentIn(c: Content) {
  const sent: (WorldContact & { at: THREE.Vector3 })[] = [];
  const { agent, world } = physics.actor(c, {
    surfaceContact(_a, contact) {
      sent.push({ ...contact, position: contact.position.clone(), direction: contact.direction.clone(), at: agent.pos.clone() });
    },
  });
  const run = (seconds: number) => { for (let i = 0; i < Math.round(seconds / DT); i++) tickAgent(agent, world); };
  return { agent, world, sent, run };
}

describe('the agent hands its contacts to the world', () => {
  it('a walk delivers step prints where the feet are, sized from the anatomy', () => {
    const { agent, sent, run } = agentIn(fresh());
    // Use a measured length of open lawn. A random destination beside the new
    // sakura root can be less than a metre away and finish before five contacts.
    agent.teleport(agent.world.nav.nearestWalkable(1, 2, Infinity)!);
    agent.trialWalk(3, 2);
    run(8);
    const steps = sent.filter((s) => s.kind === 'step');
    expect(steps.length).toBeGreaterThan(4);
    for (const s of steps) {
      // one foot is a foot-sized print: √(foot length × foot width) / 2, metric-scaled
      expect(s.radius).toBeCloseTo(Math.sqrt(0.17 * 0.22) / 2 * 0.72, 3);
      expect(s.intensity).toBeGreaterThan(0);
      expect(s.intensity).toBeLessThanOrEqual(1);
      expect(s.terrain).toBe(true);
      expect(s.colliderId).toBeTruthy();
      expect(s.direction.length()).toBeCloseTo(1, 4);
      // the print goes down where the rig's foot actually is
      expect(Math.hypot(s.position.x - s.at.x, s.position.z - s.at.z)).toBeLessThan(0.5);
      expect(s.position.y).toBeGreaterThan(s.at.y - 0.05);
      expect(s.position.y).toBeLessThan(s.at.y + 0.2);
    }
  });

  it('a hop delivers one land sized from the body and does not repeat after settling', () => {
    const { agent, sent, run } = agentIn(fresh());
    run(0.5);
    agent.anim.play('hop', 1.15);
    run(1.5);
    const lands = sent.filter((s) => s.kind === 'land');
    expect(lands).toHaveLength(1);
    expect(lands[0].radius).toBeCloseTo((0.84 / 2) * 0.72, 3); // body radius, metric-scaled
    run(0.5);
    expect(sent.filter((s) => s.kind === 'land')).toHaveLength(1);
  });

  it('resting delivers one rest', () => {
    const { agent, sent, run } = agentIn(fresh());
    run(0.5);
    agent.idle('rest');
    run(4);
    const rests = sent.filter((s) => s.kind === 'rest');
    expect(rests).toHaveLength(1);
    expect(rests[0].radius).toBeCloseTo((0.84 / 2) * 0.72, 3);
  });

  it('a Studio pose scrub emits nothing, and resuming emits nothing stale', () => {
    const { agent, sent, run } = agentIn(fresh());
    run(0.5);
    agent.poseOverride = restPose(agent.content.animation);
    run(1);
    expect(sent).toHaveLength(0); // scrubbing a pose is not the creature moving
    agent.poseOverride = null;
    agent.anim.play('hop', 1.15);
    run(1.5);
    expect(sent.filter((s) => s.kind === 'land')).toHaveLength(1); // fresh crossings only
  });
});

// ───────────────────────────────────────── world transitions
describe('world transitions reach the creature through context()', () => {
  const rainReaction = () => ({
    description: 'test-only reaction: always notices rain',
    cooldown: 5,
    priority: 1,
    steps: [
      { do: 'face', target: 'stimulus' } as const,
      { do: 'wait', min: 0.2, max: 0.3, idle: 'look' } as const,
    ],
    trigger: { stimuli: ['rain' as const], radius: 8, chance: 1, curiosity: 0, falloff: 0.25, interrupts: ['idle_sit'] },
  });

  it('routes through the same reaction pipeline as a falling leaf', () => {
    const c = fresh();
    delete c.behavior.reactions.shelter_from_rain; // the shipped rain reaction would win: this test is about the pipeline
    c.behavior.reactions.test_rain = rainReaction();
    const { agent, run } = agentIn(c);
    run(0.1);
    agent.paused = false; // context() is a live-world call: the Studio freeze does not take it
    const pos = new THREE.Vector3(2, 0, 2);
    expect(agent.context('rain', pos)).toBe(true);
    expect(agent.stimulus.equals(pos)).toBe(true); // what the reaction acts on is what the world pointed at
    expect(agent.brain.current?.kind).toBe('reaction');
    expect(agent.brain.current?.id).toBe('test_rain');
    // one reaction at a time: a second stimulus while reacting is declined, not queued
    expect(agent.context('rain', pos)).toBe(false);
  });

  it('strength scales the notice: zero never notices, far and asleep do not either', () => {
    const c = fresh();
    delete c.behavior.reactions.shelter_from_rain; // same isolation: the notice, not which reaction, is under test
    c.behavior.reactions.test_rain = rainReaction();
    const { agent, run } = agentIn(c);
    run(0.1);
    agent.paused = false;
    expect(agent.context('rain', new THREE.Vector3(2, 0, 2), 0)).toBe(false);
    expect(agent.perceived.test_rain.missed.roll).toBe(1);
    expect(agent.context('rain', new THREE.Vector3(30, 0, 30))).toBe(false); // beyond the radius
    expect(agent.perceived.test_rain.heard).toBe(2);
    agent.brain.sleeping = true;
    expect(agent.context('rain', new THREE.Vector3(2, 0, 2))).toBe(false);
    expect(agent.perceived.test_rain.missed.asleep).toBe(1);
    agent.brain.sleeping = false;
    expect(agent.context('rain', new THREE.Vector3(2, 0, 2), 7)).toBe(true); // clamped, not a certainty exploit
  });

  it('a friend coming close starts the greeting (faces them, a note, greet/bounce), never while asleep (Art & Feeling First)', () => {
    const c = fresh();
    c.behavior.reactions.greet_friend.trigger!.chance = 1;
    c.behavior.reactions.greet_friend.trigger!.curiosity = 0;
    const { agent, run } = agentIn(c);
    run(0.1);
    agent.paused = false;
    agent.brain.sleeping = true;
    expect(agent.context('friend', new THREE.Vector3(agent.pos.x + 0.8, 0.4, agent.pos.z))).toBe(false);
    agent.brain.sleeping = false;
    expect(agent.context('friend', new THREE.Vector3(agent.pos.x + 3, 0.4, agent.pos.z))).toBe(false); // too far to be a meeting
    expect(agent.context('friend', new THREE.Vector3(agent.pos.x + 0.8, 0.4, agent.pos.z))).toBe(true);
    expect(agent.brain.current?.id).toBe('greet_friend');
    const steps = JSON.stringify(c.behavior.reactions.greet_friend.steps);
    expect(steps).toContain('"target":"stimulus"');
    expect(steps).toContain('"kind":"note"');
  });

  it('emotes are big enough to read at the closest zoom (a 15 cm heart at 0.2 was a 3 cm speck)', () => {
    expect(loadContent().environment.vfx.emotes.scale).toBeGreaterThanOrEqual(0.5);
  });

  it('the shipped leaf flow still reacts through perceive()', () => {
    const c = fresh();
    c.behavior.reactions.notice_leaf.trigger!.chance = 1;
    c.behavior.reactions.notice_leaf.trigger!.curiosity = 0;
    const { agent, run } = agentIn(c);
    run(0.1);
    agent.paused = false;
    expect(agent.perceive('leaf', agent.pos.x + 0.5, 0, agent.pos.z + 0.5)).toBe(true);
    expect(agent.brain.current?.id).toBe('notice_leaf');
  });

  it('the five shipped world reactions listen for the kinds the world emits', () => {
    const b = loadContent().behavior;
    const pairs: [string, string][] = [
      ['shelter_from_rain', 'rain'],
      ['splash_puddle', 'puddle'],
      ['play_in_leaves', 'leaf_pile'],
      ['notice_snow', 'snow'],
      ['spot_butterfly', 'butterfly'],
      ['greet_friend', 'friend'],
    ];
    for (const [id, kind] of pairs) {
      const r = b.reactions[id];
      expect(r, id).toBeDefined();
      expect(r.trigger?.stimuli, id).toContain(kind);
      for (const bid of r.trigger?.interrupts ?? []) expect(b.behaviors[bid], `${id} interrupts ${bid}`).toBeDefined();
    }
    // rain only ever interrupts the idle set: anything the Studio forces on the creature is safe from it
    for (const id of ['pond_play', 'drink_at_pond', 'night_sleep', 'tail_chase', 'greet_camera']) {
      expect(b.reactions.shelter_from_rain.trigger!.interrupts, id).not.toContain(id);
    }
  });
});
