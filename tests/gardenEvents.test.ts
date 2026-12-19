/** Garden visits: pure scheduling rules, and the real Player running them (gift, journal, effects, rollback, isolation). */
import { describe, expect, it } from 'vitest';
import { Ledger, newSave } from '../src/core/economy.ts';
import { eligibleEvents, giftDew, inHours, nextGapSeconds, pickEvent, validateGardenRules } from '../src/core/gardenEvents.ts';
import type { PlayerEvent } from '../src/core/playerApi.ts';
import { Rng } from '../src/core/rng.ts';
import { applyTrialIncome, buildTrialEvents, buildTrialJournal, loadTrialProfile } from '../src/core/trialProfile.ts';
import { GamePlayer, type PlayerWorldHost } from '../src/world/player.ts';
import { loadContent } from './helpers.ts';

const profile = loadTrialProfile();
const rules = buildTrialEvents(profile);
const content = applyTrialIncome(loadContent(), profile);

describe('garden visit rules', () => {
  it('the trial rules are valid and every visit warm, small and optional', () => {
    expect(validateGardenRules(rules)).toEqual([]);
    for (const e of rules.events) expect(e.giftMinutes).toBeLessThanOrEqual(5);
    expect(validateGardenRules({ ...rules, events: [] })).toContain('events');
    expect(validateGardenRules({ ...rules, events: [rules.events[0], rules.events[0]] }).length).toBeGreaterThan(0);
  });
  it('hours wrap midnight and gate time-of-day visits', () => {
    expect(inHours([20, 4], 23)).toBe(true);
    expect(inHours([20, 4], 3)).toBe(true);
    expect(inHours([20, 4], 12)).toBe(false);
    expect(inHours([17, 19.5], 18)).toBe(true);
    expect(inHours(undefined, 3)).toBe(true);
  });
  it('weather visits never stack on falling precipitation', () => {
    const wet = eligibleEvents(rules, { hour: 12, precipitating: true }, {}).map((p) => p.rule.id);
    expect(wet).not.toContain('soft_rain');
    expect(wet).not.toContain('snow_flurry');
    expect(wet).toContain('dew_shower');
    expect(eligibleEvents(rules, { hour: 12, precipitating: false }, {}).map((p) => p.rule.id)).toContain('soft_rain');
  });
  it('unseen kinds are twice as likely; the pick is deterministic for a roll; nothing eligible gives null', () => {
    const ctx = { hour: 12, precipitating: false };
    const fresh = eligibleEvents(rules, ctx, {}).find((p) => p.rule.id === 'dew_shower')!;
    const seen = eligibleEvents(rules, ctx, { dew_shower: 3 }).find((p) => p.rule.id === 'dew_shower')!;
    expect(fresh.weight).toBe(seen.weight * 2);
    expect(pickEvent(rules, ctx, {}, 0.3)?.id).toBe(pickEvent(rules, ctx, {}, 0.3)?.id);
    expect(pickEvent({ ...rules, events: [{ ...rules.events[3] }] }, { hour: 3, precipitating: false }, {}, 0.5)).toBeNull();
  });
  it('gaps stay in range and the gift is at least the floor', () => {
    expect(nextGapSeconds(rules, 0)).toBe(rules.gapSeconds[0]);
    expect(nextGapSeconds(rules, 1)).toBe(rules.gapSeconds[1]);
    expect(giftDew(rules, rules.events[0], 0)).toBe(rules.minGift);
    expect(giftDew(rules, rules.events[0], 10)).toBe(Math.max(rules.minGift, Math.round(rules.events[0].giftMinutes * 10)));
  });
});

function setup(opts: { withEvents?: boolean; hour?: number; wet?: boolean } = {}) {
  const initial = newSave(0);
  initial.points = 100; initial.onboarding = 'done';
  const ledger = new Ledger(content.economy, initial);
  const effects: unknown[] = [];
  const host: PlayerWorldHost = {
    content, ledger, agents: [], rebuildCreatures: () => {}, applyPlayerScene: () => {}, setCreatureVariant: () => {}, setQuality: () => {},
    gardenContext: () => ({ hour: opts.hour ?? 18, precipitating: opts.wet === true }),
    playGardenEffect: (e) => { effects.push(e); },
  };
  let now = 1_000_000;
  const player = new GamePlayer({ world: host, now: () => now, rng: new Rng(11), journal: buildTrialJournal(profile), ...(opts.withEvents === false ? {} : { events: rules }) });
  const events: PlayerEvent[] = [];
  player.on((e) => events.push(e));
  return { ledger, player, events, effects, advance: (ms: number) => { now += ms; }, get state() { return ledger.state; } };
}
const wake = (h: ReturnType<typeof setup>) => h.state.creatures.push({ id: 'c0', species: 'curlet', variant: 'CUR-001', rarity: 'common', name: 'Moss', spawnTile: 't', isNew: false, active: true, skinId: null });

describe('garden visits through the Player', () => {
  it('a visit gifts a little dew, writes one journal line, raises counters and announces itself', () => {
    const h = setup(); wake(h);
    const before = h.state.points;
    expect(h.player.startGardenEvent('golden_hour')).toBe(true);
    expect(h.state.points).toBeGreaterThan(before);
    expect(h.state.points - before).toBeLessThanOrEqual(60);
    const j = h.player.view().journal!;
    expect(j.entries.some((e) => e.kind === 'event' && /golden/i.test(e.text))).toBe(true);
    expect(h.state.journal!.counters.events).toBe(1);
    expect(h.state.journal!.counters['event:golden_hour']).toBe(1);
    expect(h.events.find((e) => e.type === 'garden-event')).toMatchObject({ id: 'golden_hour' });
  });
  it('weather and sparkle effects are handed to the world', () => {
    const h = setup(); wake(h);
    h.player.startGardenEvent('soft_rain');
    h.player.startGardenEvent('dew_shower');
    expect(h.effects).toEqual([{ weather: { mode: 'rain', intensity: 0.55, seconds: 75 } }, { dewBurst: 6 }]);
  });
  it('the schedule counts live play with someone awake only, starts after the first delay, and never queues missed visits', () => {
    const h = setup();
    for (let i = 0; i < 200; i++) { h.advance(5000); h.player.tick(); }
    expect(h.events.some((e) => e.type === 'garden-event')).toBe(false); // nobody awake
    wake(h);
    for (let i = 0; i < Math.ceil(rules.firstAfterSeconds / 5) + 2; i++) { h.advance(5000); h.player.tick(); }
    expect(h.events.filter((e) => e.type === 'garden-event').length).toBe(1);
    // a long pause between ticks counts as one capped tick, not hours of queued visits
    h.advance(6 * 3600 * 1000); h.player.tick();
    expect(h.events.filter((e) => e.type === 'garden-event').length).toBe(1);
  });
  it('is dormant without rules (shipping runtime) and never starts a visit at the wrong hour', () => {
    const off = setup({ withEvents: false }); wake(off);
    expect(off.player.startGardenEvent('golden_hour')).toBe(false);
    for (let i = 0; i < 400; i++) { off.advance(5000); off.player.tick(); }
    expect(off.events.some((e) => e.type === 'garden-event')).toBe(false);
    const night = setup({ hour: 3 }); wake(night);
    for (let i = 0; i < 4000; i++) { night.advance(5000); night.player.tick(); }
    const ids = night.events.flatMap((e) => (e.type === 'garden-event' ? [e.id] : []));
    expect(ids.length).toBeGreaterThan(0);
    expect(ids).not.toContain('golden_hour');
    expect(ids).not.toContain('firefly_night');
  });
  it('visits survive a save round trip as journal counters (nothing new in the save shape)', () => {
    const h = setup(); wake(h);
    h.player.startGardenEvent('dew_shower');
    const copy = JSON.parse(JSON.stringify(h.state));
    expect(copy.journal.counters['event:dew_shower']).toBe(1);
    expect(Object.keys(copy)).not.toContain('events');
  });
  it('the all-weathers milestone arrives after four different kinds', () => {
    const h = setup(); wake(h);
    for (const id of ['soft_rain', 'dew_shower', 'golden_hour', 'quiet_morning']) h.player.startGardenEvent(id);
    const done = h.player.view().journal!.achievements.filter((a) => a.done).map((a) => a.id);
    expect(done).toContain('all_weathers');
    expect(done).toContain('garden_visitor');
  });
});
