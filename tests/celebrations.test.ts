import { describe, expect, it } from 'vitest';
import { celebrationBlock, joinNames, validateCelebrationRules } from '../src/core/celebrations.ts';
import { Ledger, newSave } from '../src/core/economy.ts';
import type { PlayerEvent } from '../src/core/playerApi.ts';
import type { TilePlacementT } from '../src/core/schema.ts';
import { Rng } from '../src/core/rng.ts';
import { applyTrialIncome, buildTrialCelebrations, buildTrialJournal, buildTrialProgression, loadTrialProfile } from '../src/core/trialProfile.ts';
import { GamePlayer, type PlayerWorldHost } from '../src/world/player.ts';
import { loadContent } from './helpers.ts';

const profile = loadTrialProfile();
const content = applyTrialIncome(loadContent(), profile);
const rules = buildTrialCelebrations(profile);

function setup(opts: { dew?: number; hour?: number; guests?: number; withRules?: boolean } = {}) {
  const state = newSave(0); state.points = opts.dew ?? 100000; state.onboarding = 'done'; state.collection.tier = 3;
  for (let i = 0; i < (opts.guests ?? 2); i++) state.creatures.push({ id: `g${i}`, species: 'curlet', variant: 'CUR-001', rarity: 'common', name: ['Sprig', 'Moss', 'Fern'][i] ?? 'N' + i, spawnTile: 't', isNew: false, active: true, skinId: null });
  const ledger = new Ledger(content.economy, state);
  const played: { seconds: number; guests: readonly string[] }[] = [];
  const host: PlayerWorldHost = { content, ledger, agents: [], rebuildCreatures: () => {}, applyPlayerScene: (_t: readonly TilePlacementT[], _v: Record<string, string>) => {}, setCreatureVariant: () => {}, setQuality: () => {}, gardenContext: () => ({ hour: opts.hour ?? 12, precipitating: false }), playCelebration: (_e, seconds, guests) => { played.push({ seconds, guests }); } };
  const clock = { t: 5_000_000 };
  const player = new GamePlayer({ world: host, now: () => clock.t, rng: new Rng(2), progression: buildTrialProgression(profile), journal: buildTrialJournal(profile), ...(opts.withRules === false ? {} : { celebrations: rules }) });
  const events: PlayerEvent[] = [];
  player.on((e) => events.push(e));
  return { ledger, player, events, played, clock, state: () => ledger.state };
}

describe('celebrations (the optional Experience Economy)', () => {
  it('candidate rules are valid and use the approved trial price examples', () => {
    expect(validateCelebrationRules(rules)).toEqual([]);
    expect(Object.fromEntries(rules.celebrations.map((c) => [c.id, c.dewCost]))).toEqual({ picnic: 1500, garden_party: 3000, birthday: 5000, blossom: 8000, lantern: 12000, stargazing: 15000, grand_festival: 30000 });
    expect(validateCelebrationRules({ celebrations: [{ ...rules.celebrations[0], line: 'no names' }] })).toHaveLength(1);
  });
  it('blocks in a calm, specific order: busy, nobody, wrong hour, poor', () => {
    const lantern = rules.celebrations.find((c) => c.id === 'lantern')!;
    expect(celebrationBlock(lantern, { hour: 20, guests: 1, dew: 1e6, running: false })).toBeNull();
    expect(celebrationBlock(lantern, { hour: 20, guests: 1, dew: 1e6, running: true })).toBe('busy');
    expect(celebrationBlock(lantern, { hour: 20, guests: 0, dew: 1e6, running: false })).toBe('nobody');
    expect(celebrationBlock(lantern, { hour: 9, guests: 1, dew: 1e6, running: false })).toBe('hour');
    expect(celebrationBlock(lantern, { hour: 20, guests: 1, dew: 5, running: false })).toBe('poor');
    expect(joinNames(['A'])).toBe('A'); expect(joinNames(['A', 'B', 'C'])).toBe('A, B and C');
  });
  it('hosting spends dew, plays the effect for the awake guests, writes one golden line, bonds the guests, and pays nothing back', () => {
    const h = setup();
    const before = h.state().points;
    expect(h.player.celebrate!('picnic')).toEqual({ ok: true });
    expect(before - h.state().points).toBe(1500); // exactly the price: no refund, no bonus
    expect(h.played).toEqual([{ seconds: 75, guests: ['g0', 'g1'] }]);
    const line = h.player.view().journal!.entries.find((e) => e.kind === 'event')!;
    expect(line.text).toBe('Sprig and Moss had a little picnic in the garden.');
    expect(h.state().journal!.bonds.g0.points).toBe(2);
    expect(h.state().journal!.achievements.first_celebration).toBeDefined();
    expect(h.events.some((e) => e.type === 'celebration' && e.id === 'picnic')).toBe(true);
  });
  it('is gentle about every reason it cannot start, and a refused one costs nothing', () => {
    const poor = setup({ dew: 100 });
    expect(poor.player.celebrate!('picnic')).toEqual({ ok: false, reason: 'poor' });
    expect(poor.state().points).toBe(100);
    const alone = setup({ guests: 0 });
    expect(alone.player.celebrate!('picnic')).toMatchObject({ ok: false, reason: 'locked' });
    const day = setup({ hour: 10 });
    expect(day.player.celebrate!('stargazing')).toMatchObject({ ok: false, reason: 'locked' });
    expect(day.state().points).toBe(100000);
    const h = setup();
    expect(h.player.celebrate!('picnic').ok).toBe(true);
    expect(h.player.celebrate!('garden_party')).toEqual({ ok: false, reason: 'busy' });
    h.clock.t += 76_000;
    expect(h.player.celebrate!('garden_party').ok).toBe(true); // repeatable once the first is over
    expect(h.player.celebrate!('nope')).toEqual({ ok: false, reason: 'unknown' });
    expect(h.player.celebrate!('__proto__')).toEqual({ ok: false, reason: 'unknown' });
  });
  it('a celebration whose save fails costs nothing, plays nothing and leaves the next one free; a replay plays nothing twice', () => {
    const h = setup();
    let fail = true;
    h.player.setCommitHook(() => (fail ? { ok: false, error: 'disk' } : { ok: true }));
    const before = h.state().points;
    expect(h.player.celebrate!('picnic', 'op-c1')).toEqual({ ok: false, reason: 'storage' });
    expect(h.state().points).toBe(before);
    expect(h.played).toHaveLength(0);
    expect(h.state().journal?.counters.celebrations ?? 0).toBe(0);
    fail = false;
    expect(h.player.celebrate!('picnic', 'op-c2')).toEqual({ ok: true }); // not 'busy': the failed attempt left no trace
    expect(h.played).toHaveLength(1);
    expect(h.player.celebrate!('picnic', 'op-c2')).toEqual({ ok: true }); // replay
    expect(h.played).toHaveLength(1);
    expect(before - h.state().points).toBe(1500);
  });
  it('the view lists every celebration with its price and reason; none exists without rules (shipping)', () => {
    const v = setup({ dew: 2000, hour: 10 }).player.view().celebrations!;
    expect(v).toHaveLength(7);
    expect(v.find((c) => c.id === 'picnic')!.block).toBeNull();
    expect(v.find((c) => c.id === 'garden_party')!.block).toBe('poor');
    expect(v.find((c) => c.id === 'lantern')!.block).toBe('hour');
    const s = setup({ withRules: false });
    expect(s.player.view().celebrations).toBeUndefined();
    expect(s.player.celebrate!('picnic')).toEqual({ ok: false, reason: 'locked' });
  });
});
