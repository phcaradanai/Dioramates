import { describe, expect, it } from 'vitest';
import { Brain, type BrainHost } from '../src/core/brain.ts';
import type { StepT } from '../src/core/schema.ts';
import { loadContent } from './helpers.ts';

type GotoStep = Extract<StepT, { do: 'goto' }>;
const behavior = loadContent().behavior;
const dayStart = behavior.needs;

/** A pretend body: moving and clips take a little time, and it records what the brain asked for. */
class MockHost implements BrainHost {
  night = false;
  gotoOk = true;
  calls: string[] = [];
  private moveLeft = 0;
  private clipLeft = 0;
  goto(_step: GotoStep): boolean {
    this.calls.push('goto');
    if (!this.gotoOk) return false;
    this.moveLeft = 1.5;
    return true;
  }
  moving(): boolean {
    return this.moveLeft > 0;
  }
  face(): void {
    this.calls.push('face');
  }
  turning(): boolean {
    return false;
  }
  playClip(name: string): number {
    this.calls.push(`clip:${name}`);
    this.clipLeft = 0.8;
    return 0.8;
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
    this.calls.push('stop');
    this.moveLeft = 0;
  }
  isNight(): boolean {
    return this.night;
  }
  advance(dt: number): void {
    this.moveLeft = Math.max(0, this.moveLeft - dt);
    this.clipLeft = Math.max(0, this.clipLeft - dt);
  }
}

function simulate(brain: Brain, host: MockHost, seconds: number, opts: { dt?: number; nightEvery?: number; each?: () => void } = {}): void {
  const dt = opts.dt ?? 0.25;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    if (opts.nightEvery) host.night = Math.floor((i * dt) / opts.nightEvery) % 2 === 1;
    brain.update(dt, host);
    host.advance(dt);
    opts.each?.();
  }
}

function startsDuring(brain: Brain, run: () => void): string[] {
  const started: string[] = [];
  brain.onChange = (r) => {
    if (r?.kind === 'behavior') started.push(r.id);
  };
  run();
  return started;
}

describe('scoring (Bible 05)', () => {
  it('scores every behaviour and says why one is unavailable', () => {
    const b = new Brain(behavior, 1);
    const day = b.scoreAll(false);
    expect(day.map((r) => r.id).sort()).toEqual(Object.keys(behavior.behaviors).sort());
    for (const r of day) if (behavior.behaviors[r.id].when?.night) expect(r, r.id).toMatchObject({ available: false, reason: 'night only' });
    for (const r of b.scoreAll(true)) if (behavior.behaviors[r.id].when?.day) expect(r.available, r.id).toBe(false);
  });

  it('lets tiredness gate behaviours both ways', () => {
    const tired = new Brain(behavior, 1);
    tired.needs.energy = 0.05;
    for (const r of tired.scoreAll(false)) {
      const min = behavior.behaviors[r.id].when?.minEnergy;
      if (min !== undefined && min > 0.05) expect(r, r.id).toMatchObject({ available: false, reason: 'too tired' });
    }
    const rested = new Brain(behavior, 1);
    rested.needs.energy = 1;
    for (const r of rested.scoreAll(false)) {
      const max = behavior.behaviors[r.id].when?.maxEnergy;
      if (max !== undefined && max < 1) expect(r, r.id).toMatchObject({ available: false, reason: 'not tired' });
    }
  });

  it('turns scores into probabilities that sum to one over what is available', () => {
    for (const night of [false, true]) {
      const rows = new Brain(behavior, 1).scoreAll(night);
      const available = rows.filter((r) => r.available);
      expect(available.length).toBeGreaterThan(0);
      expect(available.reduce((s, r) => s + r.p, 0)).toBeCloseTo(1, 9);
      for (const r of rows.filter((x) => !x.available)) expect(r.p, r.id).toBe(0);
    }
  });

  it('dampens what it just did', () => {
    const base = new Brain(behavior, 1).scoreAll(false).find((r) => r.id === 'wander')!.score;
    const again = new Brain(behavior, 1);
    again.history = ['wander'];
    expect(again.scoreAll(false).find((r) => r.id === 'wander')!.score).toBeCloseTo(base * (1 - behavior.selection.repeatPenalty));
  });
});

describe('living on its own', () => {
  it('starts from the needs the content asks for', () => {
    const b = new Brain(behavior, 1);
    expect(b.needs).toEqual({ energy: dayStart.energy.start, curiosity: dayStart.curiosity.start, joy: dayStart.joy.start });
  });

  it('keeps its needs between 0 and 1 and keeps choosing things to do, through two days and nights', () => {
    const b = new Brain(behavior, 3);
    const h = new MockHost();
    let lo = 1, hi = 0;
    const started = startsDuring(b, () =>
      simulate(b, h, 2 * 3600, {
        nightEvery: 900,
        each: () => {
          for (const v of Object.values(b.needs)) {
            lo = Math.min(lo, v);
            hi = Math.max(hi, v);
          }
        },
      }),
    );
    expect(lo).toBeGreaterThanOrEqual(0);
    expect(hi).toBeLessThanOrEqual(1);
    expect(started.length).toBeGreaterThan(100);
  });

  it('shows variety instead of repeating one trick', () => {
    const b = new Brain(behavior, 11);
    const h = new MockHost();
    const started = startsDuring(b, () => simulate(b, h, 4 * 3600, { nightEvery: 1200 }));
    expect(new Set(started).size).toBeGreaterThanOrEqual(8);
    const counts = new Map<string, number>();
    for (const id of started) counts.set(id, (counts.get(id) ?? 0) + 1);
    expect(Math.max(...counts.values()) / started.length, 'no single behaviour dominates').toBeLessThan(0.4);
  });

  it('repeats exactly for the same seed and differs for another', () => {
    const run = (seed: number) => {
      const b = new Brain(behavior, seed);
      simulate(b, new MockHost(), 1200, { nightEvery: 400 });
      return b.log.map((l) => `${l.t.toFixed(2)} ${l.text}`);
    };
    expect(run(21)).toEqual(run(21));
    expect(run(21)).not.toEqual(run(22));
  });

  it('spends most of a long night asleep', () => {
    const b = new Brain(behavior, 5);
    const h = new MockHost();
    h.night = true;
    let asleep = 0;
    const total = 3600;
    simulate(b, h, total, { each: () => (asleep += b.sleeping ? 0.25 : 0) });
    expect(asleep / total).toBeGreaterThan(0.4);
  });

  it('does not start anything while paused, though its needs keep moving', () => {
    const b = new Brain(behavior, 1);
    b.paused = true;
    simulate(b, new MockHost(), 60);
    expect(b.current).toBeNull();
    expect(b.needs.curiosity).toBeGreaterThan(dayStart.curiosity.start);
  });

  it('starts a forced behaviour at once, even at the wrong time of day, and ignores one that does not exist', () => {
    const b = new Brain(behavior, 1);
    const h = new MockHost();
    b.force('no_such_behaviour');
    b.update(0.25, h);
    b.force('night_sleep'); // it is daytime
    b.update(0.25, h);
    expect(b.current?.id).toBe('night_sleep');
  });

  it('drops a behaviour whose destination does not exist instead of getting stuck', () => {
    const b = new Brain(behavior, 1);
    const h = new MockHost();
    h.gotoOk = false;
    b.force('wander');
    b.update(0.25, h);
    expect(b.current).toBeNull();
    expect(b.log.map((l) => l.text).join('\n')).toMatch(/aborted wander/);
    const started = startsDuring(b, () => simulate(b, h, 120));
    expect(started.length, 'it carries on with things that need no walking').toBeGreaterThan(2);
  });
});

describe('responding to the player', () => {
  it('stops what it is doing, reacts, and carries on', () => {
    const b = new Brain(behavior, 1);
    const h = new MockHost();
    simulate(b, h, 30);
    h.calls.length = 0;
    expect(b.react('poke', h)).toBe(true);
    expect(b.current).toMatchObject({ kind: 'reaction', id: 'poke' });
    expect(h.calls).toContain('stop');
    simulate(b, h, 10);
    expect(b.current?.id).not.toBe('poke');
  });

  it('has a cool-down per reaction', () => {
    const b = new Brain(behavior, 1);
    const h = new MockHost();
    expect(b.react('poke', h)).toBe(true);
    expect(b.react('poke', h)).toBe(false);
    simulate(b, h, behavior.reactions.poke.cooldown + 2);
    expect(b.react('poke', h)).toBe(true);
  });

  it('lets a bigger reaction interrupt a smaller one, never the other way round', () => {
    expect(behavior.reactions.tickle.priority).toBeGreaterThan(behavior.reactions.pet.priority);
    const up = new Brain(behavior, 1);
    const h = new MockHost();
    expect(up.react('pet', h)).toBe(true);
    expect(up.react('tickle', h)).toBe(true);
    const down = new Brain(behavior, 1);
    expect(down.react('tickle', h)).toBe(true);
    expect(down.react('pet', h)).toBe(false);
  });

  it('ignores a reaction that does not exist', () => {
    expect(new Brain(behavior, 1).react('no_such_reaction', new MockHost())).toBe(false);
  });

  it('lets a sleeper peek and then go back to sleep, instead of waking it for good', () => {
    const b = new Brain(behavior, 1);
    const h = new MockHost();
    h.night = true;
    b.force('night_sleep');
    for (let i = 0; i < 400 && !b.sleeping; i++) {
      b.update(0.25, h);
      h.advance(0.25);
    }
    expect(b.sleeping).toBe(true);
    expect(b.react('poke', h)).toBe(true);
    expect(b.current).toMatchObject({ kind: 'reaction', mode: 'sleep' });
    expect(b.sleeping, 'stays asleep while it peeks').toBe(true);
    for (let i = 0; i < 100 && b.current?.kind === 'reaction'; i++) {
      b.update(0.25, h);
      h.advance(0.25);
    }
    expect(b.current).toMatchObject({ kind: 'behavior', id: 'night_sleep' });
    expect(b.sleeping).toBe(true);
  });
});

describe('weather stimulus reactions (WP5)', () => {
  it('starts both new stimulus reactions and cools them down', () => {
    const b = new Brain(behavior, 1);
    const h = new MockHost();
    expect(b.react('notice_snow_release', h)).toBe(true);
    expect(b.react('notice_snow_release', h)).toBe(false);
    simulate(b, h, behavior.reactions.notice_snow_release.cooldown + 2);
    expect(b.react('notice_snow_release', h)).toBe(true);

    const g = new Brain(behavior, 1);
    const gh = new MockHost();
    expect(g.react('notice_gust', gh)).toBe(true);
    expect(g.react('notice_gust', gh)).toBe(false);
    simulate(g, gh, behavior.reactions.notice_gust.cooldown + 2);
    expect(g.react('notice_gust', gh)).toBe(true);
  });

  it('keeps both weather notices below the pet reaction, wired to their stimuli', () => {
    expect(behavior.reactions.notice_snow_release.priority).toBeLessThan(behavior.reactions.pet.priority);
    expect(behavior.reactions.notice_gust.priority).toBeLessThan(behavior.reactions.pet.priority);
    expect(behavior.reactions.notice_snow_release.trigger?.stimuli).toContain('snow_release');
    expect(behavior.reactions.notice_gust.trigger?.stimuli).toContain('gust_leaf');
  });
});

describe('body-form signatures (Art & Feeling First, slice 5, ADR 0060)', () => {
  const sigs = behavior.signatures!;
  const families = Object.keys(loadContent().families.families);
  it('every body form has its own flourish and tempo, labelled with its talent', () => {
    expect(Object.keys(sigs).sort()).toEqual([...families].sort());
    const talents: Record<string, string> = { curlet: 'Gardener', pipkin: 'Explorer', puddlim: 'Water Lover', cinderpuff: 'Comforter', nimbus: 'Dreamer', noctule: 'Night Wanderer', grubbin: 'Treasure Finder' };
    for (const [fam, s] of Object.entries(sigs)) expect(s.label, fam).toBe(talents[fam]);
    const shapes = new Set(Object.values(sigs).map((s) => JSON.stringify([s.tempo, s.steps])));
    expect(shapes.size).toBe(families.length);
    expect(new Set(Object.values(sigs).map((s) => s.tempo)).size).toBeGreaterThan(4);
  });
  it('a greeting plays the body form\'s own flourish, and the shared gestures when it has none', () => {
    const run = (signature: StepT[] | null) => {
      const brain = new Brain(behavior, 3);
      brain.signature = signature;
      const host = new MockHost();
      expect(brain.react('greet_friend', host)).toBe(true);
      simulate(brain, host, 8);
      return host.calls;
    };
    const pipkin = run(sigs.pipkin.steps);
    expect(pipkin).toContain('emote:exclaim');
    expect(pipkin).toContain('clip:peek');
    const plain = run(null).filter((c) => c.startsWith('clip:'));
    expect(plain.some((c) => c === 'clip:greet' || c === 'clip:happy_bounce')).toBe(true);
    expect(plain).not.toContain('clip:peek');
  });
});
