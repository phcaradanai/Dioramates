import { describe, expect, it } from 'vitest';
import { Animator, EASES, restPose, sampleClip, sampleTrack, type AnimInput, type KeyT } from '../src/core/anim.ts';
import { loadContent } from './helpers.ts';

const anim = loadContent().animation;
const still: AnimInput = { speed: 0, accel: 0, turn: 0, stride: 0.3, energy: 0.8, joy: 0.6, curiosity: 0.5, look: null };

describe('sampleTrack', () => {
  const keys: KeyT[] = [[0, 0], [1, 10], [2, 0]];

  it('interpolates linearly between keys and holds the ends', () => {
    expect(sampleTrack(keys, -1)).toBe(0);
    expect(sampleTrack(keys, 0.5)).toBeCloseTo(5);
    expect(sampleTrack(keys, 1)).toBeCloseTo(10);
    expect(sampleTrack(keys, 1.5)).toBeCloseTo(5);
    expect(sampleTrack(keys, 99)).toBe(0);
  });

  it('eases into a key with the ease named on that key', () => {
    expect(sampleTrack([[0, 0], [1, 10, 'smooth']], 0.5)).toBeCloseTo(5);
    expect(sampleTrack([[0, 0], [1, 10, 'in']], 0.5)).toBeCloseTo(2.5);
    expect(sampleTrack([[0, 0], [1, 10, 'step']], 0.99)).toBe(0);
    expect(sampleTrack([[0, 0], [1, 10, 'unknown-ease']], 0.5)).toBeCloseTo(5); // unknown eases fall back to linear
  });

  it('copes with a single key and says NaN for none', () => {
    expect(sampleTrack([[0.5, 3]], 0)).toBe(3);
    expect(sampleTrack([[0.5, 3]], 9)).toBe(3);
    expect(sampleTrack([], 0)).toBeNaN();
  });

  it('has eases that start at 0 and end at 1', () => {
    for (const [name, ease] of Object.entries(EASES)) {
      expect(ease(0), name).toBeCloseTo(0);
      expect(ease(1), name).toBeCloseTo(1);
    }
  });
});

describe('the authored clips (Bible 06)', () => {
  it('only animate channels that exist, with sorted keys inside the clip', () => {
    for (const [id, clip] of Object.entries(anim.clips)) {
      expect(clip.duration, id).toBeGreaterThan(0);
      for (const [ch, keys] of Object.entries(clip.tracks)) {
        expect(anim.channels[ch], `${id}.${ch}`).toBeDefined();
        for (let i = 0; i < keys.length; i++) {
          expect(keys[i][0], `${id}.${ch}[${i}]`).toBeGreaterThanOrEqual(0);
          expect(keys[i][0], `${id}.${ch}[${i}]`).toBeLessThanOrEqual(clip.duration + 1e-9);
          if (i) expect(keys[i][0], `${id}.${ch} sorted`).toBeGreaterThanOrEqual(keys[i - 1][0]);
        }
      }
    }
  });

  it('keep every authored value inside its channel limits', () => {
    for (const [id, clip] of Object.entries(anim.clips))
      for (const [ch, keys] of Object.entries(clip.tracks)) {
        const { min, max } = anim.channels[ch];
        for (const k of keys) {
          expect(k[1], `${id}.${ch}`).toBeGreaterThanOrEqual(min - 1e-9);
          expect(k[1], `${id}.${ch}`).toBeLessThanOrEqual(max + 1e-9);
        }
      }
  });

  it('close their loops, so a looping clip has no pop at the seam', () => {
    const loops = Object.entries(anim.clips).filter(([, c]) => c.loop);
    expect(loops.map(([id]) => id)).toEqual(expect.arrayContaining(['idle', 'walk', 'rest', 'sleep']));
    for (const [id, clip] of loops)
      for (const [ch, keys] of Object.entries(clip.tracks))
        expect(Math.abs(sampleTrack(keys as KeyT[], 0) - sampleTrack(keys as KeyT[], clip.duration)), `${id}.${ch}`).toBeLessThan(1e-6);
  });

  it('sample to finite numbers everywhere', () => {
    for (const [id, clip] of Object.entries(anim.clips))
      for (let i = 0; i <= 20; i++) {
        const pose = sampleClip(clip, (clip.duration * i) / 20);
        for (const [ch, v] of Object.entries(pose)) expect(Number.isFinite(v), `${id}.${ch}@${i}`).toBe(true);
      }
  });

  it('start from a rest pose that is itself inside the channel limits', () => {
    const rest = restPose(anim);
    expect(Object.keys(rest).sort()).toEqual(Object.keys(anim.channels).sort());
    for (const [ch, v] of Object.entries(rest)) {
      expect(v, ch).toBeGreaterThanOrEqual(anim.channels[ch].min);
      expect(v, ch).toBeLessThanOrEqual(anim.channels[ch].max);
    }
  });
});

describe('Animator', () => {
  it('stays finite and inside the channel limits for every base clip', () => {
    for (const base of ['idle', 'walk', 'rest', 'sleep']) {
      const a = new Animator(anim, 3);
      a.setBase(base);
      for (let i = 0; i < 30 * 30; i++) {
        const pose = a.update(1 / 30, { ...still, speed: base === 'walk' ? 0.8 : 0, look: i % 90 < 45 ? { yaw: 0.4, pitch: 0.2 } : null });
        for (const [ch, v] of Object.entries(pose)) {
          expect(Number.isFinite(v), `${base}.${ch}`).toBe(true);
          expect(v, `${base}.${ch}`).toBeGreaterThanOrEqual(anim.channels[ch].min - 1e-9);
          expect(v, `${base}.${ch}`).toBeLessThanOrEqual(anim.channels[ch].max + 1e-9);
        }
      }
    }
  });

  it('repeats exactly for the same seed (blinks and glances are seeded, not random)', () => {
    const run = (seed: number) => {
      const a = new Animator(anim, seed);
      const out: number[] = [];
      for (let i = 0; i < 600; i++) out.push(a.update(1 / 30, still).eyeOpen);
      return out;
    };
    expect(run(5)).toEqual(run(5));
    expect(run(5)).not.toEqual(run(6));
  });

  it('plays a one-shot action to its end, fires its events once, and then lets go', () => {
    const a = new Animator(anim, 1);
    const events: string[] = [];
    a.onEvent = (e) => events.push(e);
    const duration = a.play('sneeze');
    expect(duration).toBeCloseTo(anim.clips.sneeze.duration);
    expect(a.actionDone()).toBe(false);
    for (let t = 0; t < duration + 1; t += 1 / 30) a.update(1 / 30, still);
    expect(a.actionDone()).toBe(true);
    expect(events.filter((e) => e === 'sneeze')).toHaveLength(1);
    expect(events).toContain('emote:sparkle');
  });

  it('ignores clips it does not have', () => {
    const a = new Animator(anim, 1);
    expect(a.play('no_such_clip')).toBe(0);
    a.setBase('no_such_clip');
    expect(a.baseClip).toBe('idle');
    expect(() => a.update(1 / 30, still)).not.toThrow();
  });

  it('closes its eyes when asleep and keeps them open when awake (as the rig reads them: openness x not-asleep x not-happy)', () => {
    const mostOpen = (clip: string) => {
      const a = new Animator(anim, 1);
      a.setBase(clip);
      let best = 0;
      for (let i = 0; i < 150; i++) {
        const p = a.update(1 / 30, still);
        if (i >= 90) best = Math.max(best, p.eyeOpen * (1 - p.eyeSleep) * (1 - p.eyeHappy));
      }
      return best;
    };
    expect(mostOpen('sleep')).toBeLessThan(0.1);
    expect(mostOpen('idle')).toBeGreaterThan(0.7);
  });
});
