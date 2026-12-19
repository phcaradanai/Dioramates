/**
 * Living World samples (ADR 0066): joint attention (`shared`), cursor greetings (`cursor`), the rainbow and the golden
 * hour, plus the new expressive clips (double_take, melt, wonder, sunset_gaze). Node-pure: the content, the schema and
 * the real Brain with a pretend body. PocketWorld/CreatureAgent need WebGL, so the world-side wiring is not run here.
 */
import { describe, expect, it } from 'vitest';
import { Brain, type BrainHost } from '../src/core/brain.ts';
import { EASES, sampleTrack, type KeyT } from '../src/core/anim.ts';
import { noticeBlock, noticeChance } from '../src/core/stimulus.ts';
import { BehaviorSchema, STIMULI, type StepT } from '../src/core/schema.ts';
import { readAllRaw } from '../tools/content-io.ts';
import { loadContent } from './helpers.ts';

const content = loadContent();
const behavior = content.behavior;
const anim = content.animation;
const living = behavior.living!;

const NEW_CLIPS = ['double_take', 'melt', 'wonder', 'sunset_gaze'] as const;
const NEW_REACTIONS = { follow_gaze: 'shared', greet_cursor: 'cursor', wonder_rainbow: 'rainbow', watch_sunset: 'sunset' } as const;

/** Every step, including nested chance/pick/signature-else steps. */
function* walk(steps: readonly StepT[]): Generator<StepT> {
  for (const s of steps) {
    yield s;
    if (s.do === 'chance') yield* walk(s.then);
    else if (s.do === 'pick') for (const o of s.options) yield* walk(o);
    else if (s.do === 'signature' && s.else) yield* walk(s.else);
  }
}

function allStepLists(): { where: string; steps: readonly StepT[] }[] {
  const out: { where: string; steps: readonly StepT[] }[] = [];
  for (const [id, b] of Object.entries(behavior.behaviors)) out.push({ where: `behaviors.${id}`, steps: b.steps });
  for (const [id, r] of Object.entries(behavior.reactions)) {
    out.push({ where: `reactions.${id}`, steps: r.steps });
    if (r.sleeping) out.push({ where: `reactions.${id}.sleeping`, steps: r.sleeping });
  }
  for (const [fam, s] of Object.entries(behavior.signatures ?? {})) out.push({ where: `signatures.${fam}`, steps: s.steps });
  return out;
}

describe('Living World content parses and is wired', () => {
  it('the raw behavior file parses with BehaviorSchema and carries the living block', () => {
    const raw = readAllRaw('working').behavior;
    const parsed = BehaviorSchema.safeParse(raw);
    expect(parsed.success, parsed.success ? '' : parsed.error.message).toBe(true);
    expect(parsed.success && parsed.data.living).toBeTruthy();
  });

  it('STIMULI knows the four new kinds', () => {
    for (const k of ['rainbow', 'sunset', 'shared', 'cursor']) expect(STIMULI).toContain(k);
  });

  it('BehaviorSchema rejects staging outside 0..0.6 and a living block stays optional', () => {
    const raw = structuredClone(readAllRaw('working').behavior) as Record<string, any>;
    raw.living.staging = 0.7;
    expect(BehaviorSchema.safeParse(raw).success).toBe(false);
    delete raw.living;
    expect(BehaviorSchema.safeParse(raw).success).toBe(true);
  });

  it('every clip referenced by any step (nested included) exists', () => {
    const missing: string[] = [];
    for (const { where, steps } of allStepLists()) for (const s of walk(steps)) if (s.do === 'anim' && !anim.clips[s.clip]) missing.push(`${where} → ${s.clip}`);
    expect(missing).toEqual([]);
  });

  it('pet melts; a leaf or butterfly can earn a double-take, a chosen investigation never does', () => {
    const clipsOf = (steps: readonly StepT[]) => [...walk(steps)].flatMap((s) => (s.do === 'anim' ? [s.clip] : []));
    expect(clipsOf(behavior.reactions.pet.steps)).toContain('melt');
    expect(clipsOf(behavior.reactions.notice_leaf.steps)).toContain('double_take');
    expect(clipsOf(behavior.reactions.spot_butterfly.steps)).toContain('double_take');
    // the friend chose to walk over: a still pause, then observe — no surprise beat
    expect(clipsOf(behavior.behaviors.explore_object.steps)).not.toContain('double_take');
    expect(behavior.behaviors.explore_object.steps.some((s) => s.do === 'wait' && s.idle === 'still')).toBe(true);
    // the surprise is occasional (a chance step), so it does not play every time a petal lands
    for (const id of ['notice_leaf', 'spot_butterfly']) {
      const gate = behavior.reactions[id].steps.find((s) => s.do === 'chance' && s.then.some((t) => t.do === 'anim' && t.clip === 'double_take')) as Extract<StepT, { do: 'chance' }> | undefined;
      expect(gate, id).toBeDefined();
      expect(gate!.p, id).toBeLessThan(1);
    }
  });

  it("each new reaction's trigger lists its stimulus and the new clips are used", () => {
    for (const [id, kind] of Object.entries(NEW_REACTIONS)) {
      const r = behavior.reactions[id];
      expect(r, id).toBeDefined();
      expect(r.trigger?.stimuli, id).toContain(kind);
      expect(r.trigger!.interrupts.length, id).toBeGreaterThan(0);
    }
    const used = new Set<string>();
    for (const { steps } of allStepLists()) for (const s of walk(steps)) if (s.do === 'anim') used.add(s.clip);
    for (const c of NEW_CLIPS) expect(used.has(c), c).toBe(true);
  });

  it('living block values are sane', () => {
    expect(living.shared).toBeDefined();
    expect(living.shared!.stimuli).not.toContain('shared'); // a follow never sets off another follow (no cascade)
    expect(living.shared!.stimuli.length).toBeGreaterThan(0);
    // every stimulus that can be shared is one some reaction actually notices
    const listened = new Set(Object.values(behavior.reactions).flatMap((r) => r.trigger?.stimuli ?? []));
    for (const k of living.shared!.stimuli) expect(listened.has(k), k).toBe(true);
    const [d0, d1] = living.shared!.delay;
    expect(d0).toBeLessThanOrEqual(d1);
    expect(d1).toBeLessThan(2); // a beat later, not a different moment
    expect(living.shared!.radius).toBeLessThanOrEqual(behavior.reactions.follow_gaze.trigger!.radius + 1e-9);
    expect(living.cursor!.radius).toBeGreaterThan(0);
    expect(living.cursor!.radius).toBeLessThanOrEqual(behavior.reactions.greet_cursor.trigger!.radius + 1e-9);
    expect(living.rainbow).toBeGreaterThan(0);
    expect(living.rainbow).toBeLessThanOrEqual(1);
    expect(living.staging).toBeGreaterThanOrEqual(0);
    expect(living.staging).toBeLessThanOrEqual(0.6);
  });

  it('sunsetLabel matches a time-of-day key label', () => {
    const labels = content.environment.timeKeys.map((k: { label: string }) => k.label);
    expect(labels).toContain(living.sunsetLabel);
  });

  it('far-away moments (rainbow, sunset) are noticed from the staged point the world hands over (2.5 m away)', () => {
    // world.stagedPoint() places the point 2.5 m from the friend; the trigger must reach that far
    for (const id of ['wonder_rainbow', 'watch_sunset']) {
      const t = behavior.reactions[id].trigger!;
      expect(noticeBlock(t, { dist: 2.5, curiosity: 0.5, sleeping: false, current: null })).toBeNull();
      expect(noticeChance(t, { dist: 2.5, curiosity: 0.5, sleeping: false, current: null })).toBeGreaterThan(0);
    }
  });
});

describe('the new clips: juice that leaves from and returns to rest', () => {
  for (const name of NEW_CLIPS) {
    describe(name, () => {
      const clip = anim.clips[name];
      it('exists, is a one-shot and only animates declared channels', () => {
        expect(clip).toBeDefined();
        expect(clip.loop).toBe(false);
        for (const ch of Object.keys(clip.tracks)) expect(anim.channels[ch], `${name}.${ch}`).toBeDefined();
      });
      it('keys are in time order inside the clip and use known eases', () => {
        for (const [ch, keys] of Object.entries(clip.tracks)) {
          let prev = -Infinity;
          for (const k of keys) {
            expect(k[0], `${name}.${ch}`).toBeGreaterThanOrEqual(prev);
            expect(k[0], `${name}.${ch}`).toBeLessThanOrEqual(clip.duration + 1e-9);
            if (k.length === 3) expect(EASES[k[2]], `${name}.${ch} ease ${k[2]}`).toBeDefined();
            prev = k[0];
          }
        }
        for (const e of clip.events ?? []) expect(e.t).toBeLessThanOrEqual(clip.duration);
      });
      it('starts at rest and ends at rest on every channel', () => {
        for (const [ch, keys] of Object.entries(clip.tracks)) {
          const rest = anim.channels[ch].rest;
          expect(sampleTrack(keys as KeyT[], 0), `${name}.${ch} start`).toBeCloseTo(rest, 6);
          expect(sampleTrack(keys as KeyT[], clip.duration), `${name}.${ch} end`).toBeCloseTo(rest, 6);
        }
      });
      it('stays inside each channel range (eases and overshoot included)', () => {
        for (const [ch, keys] of Object.entries(clip.tracks)) {
          const { min, max } = anim.channels[ch];
          for (let i = 0; i <= 400; i++) {
            const v = sampleTrack(keys as KeyT[], (clip.duration * i) / 400);
            expect(v, `${name}.${ch} @${i}`).toBeGreaterThanOrEqual(min - 1e-9);
            expect(v, `${name}.${ch} @${i}`).toBeLessThanOrEqual(max + 1e-9);
          }
        }
      });
    });
  }
});

/** A pretend body: clips take their authored duration, walking takes a moment, every call is recorded. */
class Body implements BrainHost {
  calls: string[] = [];
  private moveLeft = 0;
  private clipLeft = 0;
  goto(step: Extract<StepT, { do: 'goto' }>): boolean {
    this.calls.push(`goto:${step.target}`);
    this.moveLeft = 1;
    return true;
  }
  moving(): boolean {
    return this.moveLeft > 0;
  }
  face(target: string): void {
    this.calls.push(`face:${target}`);
  }
  turning(): boolean {
    return false;
  }
  playClip(name: string): number {
    const c = anim.clips[name];
    this.calls.push(`clip:${name}`);
    if (!c) return 0;
    this.clipLeft = c.duration;
    return c.duration;
  }
  clipDone(): boolean {
    return this.clipLeft <= 0;
  }
  idle(kind: string): void {
    this.calls.push(`idle:${kind}`);
  }
  emote(kind: string): void {
    this.calls.push(`emote:${kind}`);
  }
  special(name: string, duration?: number): number {
    this.calls.push(`special:${name}`);
    return duration ?? 1;
  }
  stop(): void {
    this.moveLeft = 0;
  }
  isNight(): boolean {
    return false;
  }
  advance(dt: number): void {
    this.moveLeft = Math.max(0, this.moveLeft - dt);
    this.clipLeft = Math.max(0, this.clipLeft - dt);
  }
}

/** Run a reaction through the real Brain until it hands control back; returns the body's calls. */
function runReaction(id: string, seed: number, signature: StepT[] | null = null): { calls: string[]; finished: boolean } {
  const brain = new Brain(behavior, seed);
  brain.signature = signature;
  const body = new Body();
  expect(brain.react(id, body)).toBe(true);
  const dt = 0.1;
  let finished = false;
  for (let i = 0; i < 600; i++) {
    brain.update(dt, body);
    body.advance(dt);
    if (brain.current?.kind !== 'reaction' || brain.current.id !== id) {
      finished = true;
      break;
    }
  }
  return { calls: body.calls, finished };
}

describe('the real Brain plays each new reaction to the end', () => {
  for (const [id, kind] of Object.entries(NEW_REACTIONS)) {
    it(`${id} (${kind}) runs to completion for many seeds, every clip it plays is known`, () => {
      for (let seed = 1; seed <= 25; seed++) {
        const { calls, finished } = runReaction(id, seed);
        expect(finished, `${id} seed ${seed}`).toBe(true);
        expect(calls.some((c) => c.startsWith('face:')), id).toBe(true);
        for (const c of calls) if (c.startsWith('clip:')) expect(anim.clips[c.slice(5)], `${id} ${c}`).toBeDefined();
      }
    });
  }

  it('greet_cursor turns to the player, double-takes and waves (the body-form signature when it has one)', () => {
    const plain = runReaction('greet_cursor', 3).calls;
    expect(plain[0]).toBe('face:camera');
    expect(plain).toContain('clip:double_take');
    expect(plain).toContain('emote:note');
    expect(plain).toContain('clip:greet');
    const sig = runReaction('greet_cursor', 3, [{ do: 'anim', clip: 'happy_bounce' }]).calls;
    expect(sig).toContain('clip:happy_bounce');
    expect(sig).not.toContain('clip:greet');
  });

  it('follow_gaze looks at the stimulus, each follower its own way; some seeds walk over to see', () => {
    let walked = 0, doubled = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const { calls } = runReaction('follow_gaze', seed);
      expect(calls[0]).toBe('face:stimulus');
      if (calls.includes('clip:double_take')) doubled++;
      if (calls.includes('goto:stimulus')) walked++;
    }
    // not every follower does the same beat (distinct answers, never in lockstep)
    expect(doubled).toBeGreaterThan(0);
    expect(doubled).toBeLessThan(40);
    expect(walked).toBeGreaterThan(0);
    expect(walked).toBeLessThan(40);
  });

  it('wonder_rainbow gasps (wonder) and watch_sunset settles into sunset_gaze', () => {
    expect(runReaction('wonder_rainbow', 5).calls).toContain('clip:wonder');
    expect(runReaction('watch_sunset', 5).calls).toContain('clip:sunset_gaze');
  });

  it('pet always melts', () => {
    for (let seed = 1; seed <= 10; seed++) expect(runReaction('pet', seed).calls).toContain('clip:melt');
  });

  it('a reaction is not re-entered during its own cooldown', () => {
    const brain = new Brain(behavior, 9);
    const body = new Body();
    expect(brain.react('wonder_rainbow', body)).toBe(true);
    for (let i = 0; i < 300; i++) {
      brain.update(0.1, body);
      body.advance(0.1);
    }
    expect(brain.react('wonder_rainbow', body)).toBe(false); // 30 s < 120 s cooldown: one gasp per rainbow
  });
});
