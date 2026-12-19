/**
 * Causal behaviour (Bible 05, 06): things in the world that the creature can notice, and what it does about them.
 * The decision (`noticeChance`) is pure; the reaction runs through the real Brain with a pretend body; the stimulus
 * itself (a leaf reaching the ground) is the real particle system.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Brain, type BrainHost } from '../src/core/brain.ts';
import { noticeBlock, noticeChance, type PerceiverState } from '../src/core/stimulus.ts';
import { Particles } from '../src/render/fx.ts';
import type { ReactionTriggerT, StepT } from '../src/core/schema.ts';
import { loadContent } from './helpers.ts';

const content = loadContent();
const behavior = content.behavior;
const trigger = behavior.reactions.notice_leaf.trigger as ReactionTriggerT;
const idle: PerceiverState = { dist: 0.5, curiosity: 0.5, sleeping: false, current: null };

describe('noticeChance: whether a creature notices what landed near it', () => {
  it('is zero outside the radius, while asleep and while another reaction runs', () => {
    expect(noticeChance(trigger, { ...idle, dist: trigger.radius + 0.01 })).toBe(0);
    expect(noticeChance(trigger, { ...idle, sleeping: true })).toBe(0);
    expect(noticeChance(trigger, { ...idle, current: { kind: 'reaction', id: 'poke' } })).toBe(0);
  });

  it('only interrupts the behaviours the content lists', () => {
    for (const id of Object.keys(behavior.behaviors)) {
      const p = noticeChance(trigger, { ...idle, current: { kind: 'behavior', id } });
      if (trigger.interrupts.includes(id)) expect(p, id).toBeGreaterThan(0);
      else expect(p, id).toBe(0);
    }
    expect(noticeChance(trigger, idle)).toBeGreaterThan(0); // between behaviours it always may
  });

  it('is likelier close by than at the edge, and likelier for a curious creature than a bored one', () => {
    const near = noticeChance(trigger, { ...idle, dist: 0.1 });
    const edge = noticeChance(trigger, { ...idle, dist: trigger.radius });
    expect(near).toBeGreaterThan(edge);
    expect(edge).toBeGreaterThan(0);
    const bored = noticeChance(trigger, { ...idle, curiosity: 0 });
    const curious = noticeChance(trigger, { ...idle, curiosity: 1 });
    expect(curious).toBeGreaterThan(bored * 3);
  });

  it('stays a probability whatever the numbers are, and a curiosity of 0.5 leaves the base chance alone', () => {
    for (const c of [0, 0.25, 0.5, 1]) {
      for (const d of [0, 0.3, 1.1]) {
        const t = { ...trigger, chance: 1, falloff: 0 };
        const p = noticeChance(t, { ...idle, curiosity: c, dist: d });
        expect(p).toBeGreaterThanOrEqual(0);
        expect(p).toBeLessThanOrEqual(1);
      }
    }
    const t = { ...trigger, chance: 0.4, falloff: 0 };
    expect(noticeChance(t, { ...idle, curiosity: 0.5, dist: 0 })).toBeCloseTo(0.4, 12);
  });
});

describe('noticeBlock: why it was not noticed', () => {
  it('names the reason, in the order a creature would experience it', () => {
    expect(noticeBlock(trigger, { ...idle, dist: trigger.radius + 1, sleeping: true })).toBe('far');
    expect(noticeBlock(trigger, { ...idle, sleeping: true })).toBe('asleep');
    expect(noticeBlock(trigger, { ...idle, current: { kind: 'reaction', id: 'poke' } })).toBe('reacting');
    const busy = Object.keys(behavior.behaviors).find((id) => !trigger.interrupts.includes(id))!;
    expect(noticeBlock(trigger, { ...idle, current: { kind: 'behavior', id: busy } })).toBe('busy');
    expect(noticeBlock(trigger, idle)).toBeNull();
    // the chance is zero exactly when there is a reason, and positive otherwise
    for (const s of [idle, { ...idle, sleeping: true }, { ...idle, dist: 5 }]) expect(noticeChance(trigger, s) > 0).toBe(noticeBlock(trigger, s) === null);
  });
});

describe('the shipped content', () => {
  it('has a leaf reaction that never wakes a sleeper and only interrupts behaviours that exist', () => {
    expect(trigger).toBeDefined();
    expect(trigger.stimuli).toContain('leaf');
    for (const id of trigger.interrupts) {
      const b = behavior.behaviors[id];
      expect(b, id).toBeDefined();
      expect(b.mode, `${id} is a sleeping behaviour`).not.toBe('sleep');
    }
    expect(trigger.radius).toBeLessThanOrEqual(2);
    expect(behavior.reactions.notice_leaf.cooldown).toBeGreaterThanOrEqual(8); // not every leaf
  });

  it('drinks with three sips, each of which is an event inside the clip', () => {
    const clip = content.animation.clips.drink;
    expect(clip).toBeDefined();
    const sips = (clip.events ?? []).filter((e) => e.name === 'sip');
    expect(sips).toHaveLength(3);
    for (const e of sips) {
      expect(e.t).toBeGreaterThan(0);
      expect(e.t).toBeLessThan(clip.duration);
    }
    const steps = behavior.behaviors.drink_at_pond.steps;
    expect(steps.some((s) => s.do === 'anim' && s.clip === 'drink')).toBe(true);
    expect(steps.some((s) => s.do === 'goto' && s.target === 'poi' && s.tag === 'pond')).toBe(true);
  });

  it('rings the pond when a leaf lands on it', () => {
    expect(content.environment.vfx.leaves.landRipple).toBeGreaterThan(0);
  });
});

type GotoStep = Extract<StepT, { do: 'goto' }>;
class Body implements BrainHost {
  calls: string[] = [];
  /** like the real agent: there is only something to walk to if a stimulus was noticed */
  hasStimulus = true;
  private moveLeft = 0;
  private clipLeft = 0;
  goto(step: GotoStep): boolean {
    if (step.target === 'stimulus' && !this.hasStimulus) {
      this.calls.push('goto-refused:stimulus');
      return false;
    }
    this.calls.push(`goto:${step.target}`);
    this.moveLeft = 1;
    return true;
  }
  moving() {
    return this.moveLeft > 0;
  }
  face(target: string) {
    this.calls.push(`face:${target}`);
  }
  turning() {
    return false;
  }
  playClip(name: string) {
    this.calls.push(`clip:${name}`);
    this.clipLeft = 0.8;
    return 0.8;
  }
  clipDone() {
    return this.clipLeft <= 0;
  }
  idle() {}
  emote(kind: string) {
    this.calls.push(`emote:${kind}`);
  }
  special(_n: string, d = 1) {
    return d;
  }
  stop() {
    this.moveLeft = 0;
  }
  isNight() {
    return false;
  }
  advance(dt: number) {
    this.moveLeft = Math.max(0, this.moveLeft - dt);
    this.clipLeft = Math.max(0, this.clipLeft - dt);
  }
}
function run(brain: Brain, body: Body, seconds: number, dt = 0.1) {
  for (let i = 0; i < Math.round(seconds / dt); i++) {
    brain.update(dt, body);
    body.advance(dt);
  }
}

describe('the reaction, run by the real brain', () => {
  it('looks first, wonders, and sometimes goes over to sniff', () => {
    let walked = 0;
    const N = 300;
    for (let seed = 1; seed <= N; seed++) {
      const brain = new Brain(behavior, seed);
      const body = new Body();
      expect(brain.react('notice_leaf', body)).toBe(true);
      run(brain, body, 12);
      expect(brain.current?.kind, `seed ${seed}: the reaction is over and a behaviour has taken its place`).not.toBe('reaction');
      expect(body.calls[0]).toBe('face:stimulus');
      expect(body.calls).toContain('emote:question');
      if (body.calls.includes('goto:stimulus')) {
        walked++;
        expect(body.calls).toContain('clip:sniff');
        // it faces the leaf again when it gets there, before it sniffs
        expect(body.calls.lastIndexOf('face:stimulus')).toBeLessThan(body.calls.indexOf('clip:sniff'));
      }
    }
    // the walk-over chance (the step whose branch goes to the leaf), not the occasional double-take gate before it
    const step = behavior.reactions.notice_leaf.steps.find((s) => s.do === 'chance' && s.then.some((t) => t.do === 'goto')) as Extract<StepT, { do: 'chance' }>;
    expect(walked / N).toBeGreaterThan(step.p - 0.1);
    expect(walked / N).toBeLessThan(step.p + 0.1);
  });

  it('is on a cooldown, and a reaction to the player is not talked over', () => {
    const brain = new Brain(behavior, 5);
    const body = new Body();
    expect(brain.react('notice_leaf', body)).toBe(true);
    run(brain, body, 12);
    expect(brain.current?.kind).not.toBe('reaction');
    // over after a few seconds, still inside its cooldown
    expect(brain.react('notice_leaf', body)).toBe(false);
    run(brain, body, behavior.reactions.notice_leaf.cooldown + 1);
    expect(brain.react('notice_leaf', body)).toBe(true); // and available again once the cooldown has run out
    // a poke outranks it
    const b2 = new Brain(behavior, 6);
    expect(b2.react('poke', body)).toBe(true);
    expect(b2.react('notice_leaf', body)).toBe(false);
  });

  it('can be set off by hand (the Studio buttons) with no stimulus: it never walks anywhere and still ends', () => {
    let refused = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const brain = new Brain(behavior, seed);
      const body = new Body();
      body.hasStimulus = false;
      expect(brain.react('notice_leaf', body)).toBe(true);
      run(brain, body, 15);
      expect(brain.current?.kind, `seed ${seed}`).not.toBe('reaction');
      expect(body.calls).not.toContain('goto:stimulus');
      if (body.calls.includes('goto-refused:stimulus')) refused++;
    }
    expect(refused).toBeGreaterThan(0); // the walk was asked for (and declined) in some of them: nothing hangs
  });
});

describe('the stimulus: a leaf reaching the ground', () => {
  const wind = new THREE.Vector3(0.08, 0, 0.02);
  const green = new THREE.Color(0x66aa55);

  function fall(opts: { ground: number; from: number; seconds?: number }) {
    const p = new Particles();
    const landed: { kind: string; x: number; y: number; z: number; t: number }[] = [];
    p.emit('leaf', new THREE.Vector3(0.2, opts.from, -0.3), green, { life: 30 });
    let t = 0;
    const env = { heightAt: () => opts.ground, wind, onLand: (kind: 'leaf' | 'petal', x: number, y: number, z: number) => { landed.push({ kind, x, y, z, t }); } };
    for (let i = 0; i < Math.round((opts.seconds ?? 12) / 0.05); i++) {
      t += 0.05;
      p.update(0.05, t, env);
    }
    return landed;
  }

  it('is reported once, where it landed, at the height of the ground under it', () => {
    const landed = fall({ ground: 0.1, from: 0.9 });
    expect(landed).toHaveLength(1);
    expect(landed[0].kind).toBe('leaf');
    expect(landed[0].y).toBeCloseTo(0.1, 6);
    expect(Math.hypot(landed[0].x - 0.2, landed[0].z + 0.3)).toBeLessThan(2.5); // drifted a little, did not teleport
    expect(landed[0].t).toBeGreaterThan(1); // it took a moment to fall
  });

  it('takes longer to land from higher up, and a leaf over water lands at the water surface', () => {
    const low = fall({ ground: 0, from: 0.4 })[0];
    const high = fall({ ground: 0, from: 1.4 })[0];
    expect(high.t).toBeGreaterThan(low.t + 1);
    const pond = fall({ ground: -0.04, from: 0.6 })[0];
    expect(pond.y).toBeCloseTo(-0.04, 6);
  });

  it('is not reported again while it lies on the ground', () => {
    expect(fall({ ground: 0, from: 0.5, seconds: 40 })).toHaveLength(1);
  });
});
