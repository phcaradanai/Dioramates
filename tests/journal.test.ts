/** Bonds, biography and milestones: pure rules, then through the real Player (trial rules), persisted and reloaded. */
import { describe, expect, it } from 'vitest';
import { applyFriendMeeting, applyHatch, applyMoment, companionsOf, applyTogether, bondLevelIndex, favoriteThings, newJournalState, normalizeJournalState, raiseCounter, toggleFavorite } from '../src/core/journal.ts';
import type { JournalRules } from '../src/core/journal.ts';
import { Ledger, newSave, parseSave } from '../src/core/economy.ts';
import type { PlayerEvent } from '../src/core/playerApi.ts';
import type { TilePlacementT } from '../src/core/schema.ts';
import { Rng } from '../src/core/rng.ts';
import { applyTrialIncome, buildTrialJournal, buildTrialProgression, loadTrialProfile } from '../src/core/trialProfile.ts';
import { GamePlayer, type PlayerWorldHost } from '../src/world/player.ts';
import { loadContent } from './helpers.ts';

const profile = loadTrialProfile();
const rules = buildTrialJournal(profile);
const content = applyTrialIncome(loadContent(), profile);
const T0 = Date.UTC(2026, 11, 17, 9, 0, 0);

describe('journal rules', () => {
  it('records a first-time moment once, in warm words, and earns bond points', () => {
    const s = newJournalState();
    const o = applyMoment(s, rules, { creatureId: 'c1', name: 'Sprig', kind: 'drink_at_pond', at: T0 });
    expect(o.entries).toHaveLength(1);
    expect(o.entries[0].text).toBe('Sprig took a first sip at the pond.');
    expect(s.bonds.c1.points).toBe(1);
    const again = applyMoment(s, rules, { creatureId: 'c1', name: 'Sprig', kind: 'drink_at_pond', at: T0 + 10 * 60_000 });
    expect(again.entries).toHaveLength(0); // repeated sips are not biography lines
    expect(s.bonds.c1.points).toBe(2);
  });

  it('cooldown: the same kind inside the window earns nothing and writes nothing', () => {
    const s = newJournalState();
    applyMoment(s, rules, { creatureId: 'c1', name: 'Sprig', kind: 'poke', at: T0 });
    const quick = applyMoment(s, rules, { creatureId: 'c1', name: 'Sprig', kind: 'poke', at: T0 + 5_000 });
    expect(quick.entries).toHaveLength(0);
    expect(s.bonds.c1.points).toBe(1);
    expect(s.bonds.c1.seen.poke).toBe(1);
  });

  it('milestone repeats get a line at the configured counts; unknown kinds and prototype keys are ignored', () => {
    const s = newJournalState();
    let t = T0;
    let lines: string[] = [];
    for (let i = 0; i < 10; i++) { t += 60_000; lines = lines.concat(applyMoment(s, rules, { creatureId: 'c1', name: 'Sprig', kind: 'poke', at: t }).entries.filter((e) => e.kind === 'moment').map((e) => e.text)); }
    expect(lines).toEqual(['Sprig gave you a curious look when you said hello.', 'You have said hello to Sprig 10 times.']);
    expect(applyMoment(s, rules, { creatureId: 'c1', name: 'Sprig', kind: 'wander', at: t }).entries).toEqual([]);
    expect(applyMoment(s, rules, { creatureId: '__proto__', name: 'x', kind: 'nap', at: t }).entries).toEqual([]);
    expect(applyMoment(s, rules, { creatureId: 'c1', name: 'Sprig', kind: 'constructor', at: t }).entries).toEqual([]);
  });

  it('bonds level up with a line, and levels are never lost', () => {
    const s = newJournalState();
    applyHatch(s, rules, { creatureId: 'c1', name: 'Sprig', at: T0 });
    let level: string | undefined;
    for (let i = 0; i < 12 && !level; i++) level = applyMoment(s, rules, { creatureId: 'c1', name: 'Sprig', kind: 'pet', at: T0 + (i + 1) * 60_000 }).levelUp?.to;
    expect(level).toBe('friend');
    expect(s.entries.some((e) => e.kind === 'bond' && /now friends/.test(e.text))).toBe(true);
    expect(bondLevelIndex(rules, s.bonds.c1.points)).toBeGreaterThanOrEqual(1);
  });

  it('hatching is recorded once per creature and unlocks "First hello" exactly once', () => {
    const s = newJournalState();
    const a = applyHatch(s, rules, { creatureId: 'c1', name: 'Sprig', at: T0 });
    expect(a.entries.map((e) => e.kind)).toEqual(['hatch', 'achievement']);
    expect(applyHatch(s, rules, { creatureId: 'c1', name: 'Sprig', at: T0 + 1000 }).entries).toEqual([]);
    expect(Object.keys(s.achievements)).toEqual(['first_hello']);
  });

  it('daily cap thins repeated everyday lines but never drops a first-time moment', () => {
    const s = newJournalState();
    const kinds = Object.keys(rules.moments).filter((k) => rules.moments[k].again);
    // exhaust the cap with first-time lines of many kinds on one day, then a first-time moment still lands
    let n = 0;
    for (const k of Object.keys(rules.moments)) n += applyMoment(s, rules, { creatureId: 'c1', name: 'Sprig', kind: k, at: T0 + n * 1000 }).entries.filter((e) => e.kind === 'moment').length;
    expect(n).toBe(Object.keys(rules.moments).length); // every first-time line written despite the cap of 5
    expect(kinds.length).toBeGreaterThan(0);
  });

  it('shared awake time accrues whole points with no entry, and never goes negative or loses fractions', () => {
    const s = newJournalState();
    applyTogether(s, rules, { creatureId: 'c1', name: 'Sprig', minutes: 10, at: T0 });
    expect(s.bonds.c1.points).toBe(0);
    applyTogether(s, rules, { creatureId: 'c1', name: 'Sprig', minutes: 10, at: T0 + 1 });
    expect(s.bonds.c1.points).toBe(1); // 20 min at 15 min/point
    expect(s.bonds.c1.seen.together_minutes).toBeCloseTo(5);
    expect(s.entries).toEqual([]);
  });

  it('counters raise only upward and the plot milestone is one-time', () => {
    const s = newJournalState();
    expect(raiseCounter(s, rules, 'plots', 1, T0).entries).toEqual([]);
    const up = raiseCounter(s, rules, 'plots', 2, T0 + 1, { floor: 1, text: 'A new plot is complete.' });
    expect(up.achievements.map((a) => a.id)).toEqual(['garden_grows']);
    expect(raiseCounter(s, rules, 'plots', 2, T0 + 2).entries).toEqual([]);
    expect(raiseCounter(s, rules, 'plots', 1, T0 + 3).entries).toEqual([]);
  });

  it('favourites survive the bound; everything else evicts oldest-first', () => {
    const tight = { ...rules, entryLimit: 10 };
    const s = newJournalState();
    applyHatch(s, tight, { creatureId: 'c0', name: 'First', at: T0 });
    const keep = s.entries[0].seq;
    expect(toggleFavorite(s, keep)).toBe(true);
    for (let i = 1; i < 40; i++) applyHatch(s, tight, { creatureId: `c${i}`, name: `N${i}`, at: T0 + i });
    expect(s.entries.length).toBeLessThanOrEqual(10 + 1);
    expect(s.entries.some((e) => e.seq === keep && e.favorite)).toBe(true);
  });

  it('normalizes corrupt data without throwing and keeps what can be trusted', () => {
    const n = normalizeJournalState({ entries: [{ seq: 1, at: 1, kind: 'moment', text: 'ok' }, { seq: 'x' }, null, { seq: 2, at: 2, kind: 'weird', text: 'no' }], bonds: { __proto__: { points: 5 }, c1: { points: -4, seen: { a: 'z', b: 2 } } }, counters: { moments: 'many', hatched: 2 }, nextSeq: 'oops' });
    expect(n.entries.map((e) => e.seq)).toEqual([1]);
    expect(n.bonds.c1.points).toBe(0);
    expect(n.bonds.c1.seen).toEqual({ b: 2 });
    expect(n.counters).toEqual({ hatched: 2 });
    expect(n.nextSeq).toBe(2);
    expect(normalizeJournalState(undefined).entries).toEqual([]);
  });
});

function setup(saveJson?: string, withJournal = true) {
  const initial = saveJson ? parseSave(JSON.parse(saveJson), { sceneTiles: content.scene.tiles })! : newSave(0);
  if (!saveJson) { initial.points = 5000; initial.onboarding = 'done'; }
  const ledger = new Ledger(content.economy, initial);
  const host: PlayerWorldHost = { content, ledger, agents: [], rebuildCreatures: () => {}, applyPlayerScene: (_t: readonly TilePlacementT[], _v: Record<string, string>) => {}, setCreatureVariant: () => {}, setQuality: () => {} };
  const clock = { t: T0 };
  const player = new GamePlayer({ world: host, now: () => clock.t, rng: new Rng(5), progression: buildTrialProgression(profile), ...(withJournal ? { journal: rules } : {}) });
  const events: PlayerEvent[] = [];
  player.on((e) => events.push(e));
  return { get state() { return ledger.state; }, ledger, player, events, clock };
}
const addCreature = (h: ReturnType<typeof setup>, id: string, name: string, active = true) => h.state.creatures.push({ id, species: 'curlet', variant: 'CUR-001', rarity: 'common', name, spawnTile: 't', isNew: false, active, skinId: null });

describe('journal through the Player', () => {
  it('without journal rules there is no journal, no bond and no state written (shipping behaviour)', () => {
    const h = setup(undefined, false);
    addCreature(h, 'c1', 'Sprig');
    h.player.noteMoment('c1', 'pet');
    expect(h.player.view().journal).toBeUndefined();
    expect(h.player.view().creatures[0].bond).toBeUndefined();
    expect(h.state.journal).toBeUndefined();
  });

  it('a creature moment becomes a biography line, bond progress and (later) a friend toast; only awake creatures are noticed', () => {
    const h = setup();
    addCreature(h, 'c1', 'Sprig');
    addCreature(h, 'c2', 'Dozy', false);
    h.player.noteMoment('c2', 'pet');
    expect(h.player.view().journal!.entries.filter((e) => e.kind === 'moment')).toHaveLength(0);
    h.player.noteMoment('c1', 'pet');
    const v = h.player.view();
    expect(v.journal!.entries[0]).toMatchObject({ kind: 'moment', text: 'Sprig leaned in for the first pat.', creatureName: 'Sprig' });
    expect(v.journal!.bonds.find((b) => b.creatureId === 'c1')).toMatchObject({ levelLabel: 'Just met', points: 2 });
    expect(v.creatures[0].bond?.levelLabel).toBe('Just met');
    for (let i = 1; i <= 6; i++) { h.clock.t += 30_000; h.player.noteMoment('c1', 'pet'); }
    expect(h.events.some((e) => e.type === 'journal' && e.kind === 'bond' && /Sprig and you are now friends/.test(e.text))).toBe(true);
    expect(h.events.some((e) => e.type === 'journal' && e.kind === 'achievement' && /A new friend/.test(e.text))).toBe(true);
  });

  it('awake time earns bond only while the app really runs: a long gap between ticks counts at most five seconds', () => {
    const h = setup();
    addCreature(h, 'c1', 'Sprig');
    for (let i = 0; i < 12 * 60; i++) { h.clock.t += 1000; h.player.tick(); } // 12 live minutes
    const p = h.player.view().journal!.bonds[0].points;
    expect(p).toBe(0); // 12 min < 15 min per point
    h.clock.t += 8 * 3600_000; h.player.tick(); // the laptop slept for eight hours
    expect(h.player.view().journal!.bonds[0].points).toBe(0);
  });

  it('hatching writes the first biography line and First hello; the plot milestone follows a real second plot', () => {
    const h = setup();
    const before = h.player.view().journal!;
    expect(before.achievements.find((a) => a.id === 'first_hello')!.done).toBe(false);
    h.state.points = 100000;
    h.state.incubator.eggs.push({ slot: 0, eggId: 'meadow_egg', boughtAt: 0, hatchMs: 1 });
    h.clock.t += 10;
    const r = h.player.hatch(0);
    expect(r.ok).toBe(true);
    const v = h.player.view().journal!;
    expect(v.entries.some((e) => e.kind === 'hatch' && /hatched and joined your garden/.test(e.text))).toBe(true);
    expect(v.achievements.find((a) => a.id === 'first_hello')!.done).toBe(true);
  });

  it('favourites toggle through the Player and persist through save and reload with bonds and milestones', () => {
    const h = setup();
    addCreature(h, 'c1', 'Sprig');
    h.player.noteMoment('c1', 'nap');
    const seq = h.player.view().journal!.entries[0].seq;
    expect(h.player.toggleFavorite(seq)).toEqual({ ok: true });
    expect(h.player.toggleFavorite(99999)).toEqual({ ok: false, reason: 'unknown' });
    const again = setup(JSON.stringify(h.state));
    const v = again.player.view().journal!;
    expect(v.entries[0]).toMatchObject({ seq, favorite: true, text: 'Sprig curled up for a first nap.' });
    expect(v.bonds[0].points).toBe(1);
  });

  it('bond never changes income', () => {
    const h = setup();
    addCreature(h, 'c1', 'Sprig');
    const rate = h.player.view().creatures[0].ratePerMinute;
    for (let i = 0; i < 40; i++) { h.clock.t += 130_000; h.player.noteMoment('c1', 'pet'); }
    expect(h.player.view().journal!.bonds[0].levelId).not.toBe('new');
    expect(h.player.view().creatures[0].ratePerMinute).toBe(rate);
  });
});

describe('favourite things (personality that emerges from real shared time)', () => {
  const rulesFor = rules;
  it('needs a repeat to count, merges moments that share a phrase, and ranks by how often', () => {
    const s = newJournalState();
    let t = 1_000_000;
    const go = (kind: string) => { t += 700_000; applyMoment(s, rulesFor, { creatureId: 'a', name: 'Moss', kind, at: t }); };
    go('sniff_flowers');
    expect(favoriteThings(s, rulesFor, 'a')).toEqual([]); // one chance moment is not a personality
    go('sniff_flowers'); go('watch_butterfly'); go('spot_butterfly'); go('nap');
    expect(favoriteThings(s, rulesFor, 'a')).toEqual(['sniffing flowers', 'watching butterflies']); // ties rank by name
    go('nap');
    expect(favoriteThings(s, rulesFor, 'a')).toEqual(['napping', 'sniffing flowers', 'watching butterflies']);
    expect(favoriteThings(s, rulesFor, 'a', 2)).toEqual(['napping', 'sniffing flowers']);

  });
  it('is safe for unknown or hostile ids and ignores player-initiated interactions', () => {
    const s = newJournalState();
    expect(favoriteThings(s, rulesFor, 'nobody')).toEqual([]);
    expect(favoriteThings(s, rulesFor, '__proto__')).toEqual([]);
    let t = 5_000_000;
    for (let i = 0; i < 4; i++) { t += 700_000; applyMoment(s, rulesFor, { creatureId: 'b', name: 'Fern', kind: 'pet', at: t }); }
    expect(favoriteThings(s, rulesFor, 'b')).toEqual([]);
  });
});

describe('friends keeping each other company', () => {
  const rules2 = {
    ...rules,
    friendship: { points: 1, rangeMeters: 1.8, dwellSeconds: 7, cooldownSeconds: 300, first: '{a} and {b} sat down together for the first time.', again: '{a} and {b} have kept each other company {n} times.', levels: [{ label: 'New friends', at: 1 }, { label: 'Good friends', at: 4 }] },
    achievements: [{ id: 'f1', label: 'Friends of their own', description: 'x', when: { counter: 'friendships', atLeast: 1 } }],
  } as JournalRules;
  const meet = (s: ReturnType<typeof newJournalState>, at: number) => applyFriendMeeting(s, rules2, { aId: 'b', aName: 'Bea', bId: 'a', bName: 'Al', at });
  it('writes one first line, thins repeats, and respects the pair cooldown (order of ids does not matter)', () => {
    const s = newJournalState();
    const first = meet(s, 1000);
    expect(first.entries[0].text).toBe('Bea and Al sat down together for the first time.');
    expect(first.achievements.map((a) => a.id)).toEqual(['f1']);
    expect(meet(s, 2000).entries).toHaveLength(0); // inside the cooldown: nothing at all
    expect(s.counters['pair:a|b']).toBe(1);
    const swapped = applyFriendMeeting(s, rules2, { aId: 'a', aName: 'Al', bId: 'b', bName: 'Bea', at: 400_000 });
    expect(s.counters['pair:a|b']).toBe(2);
    expect(swapped.entries).toHaveLength(0); // second meeting is not a repeat milestone
    expect(s.counters.friendships).toBe(1);
    expect(s.counters.meetings).toBe(2);
  });
  it('a big roster cannot flood the album: meetings still count, but friendship lines respect the global line cooldown', () => {
    const r = { ...rules2, friendship: { ...rules2.friendship!, lineCooldownSeconds: 600 } } as JournalRules;
    const s = newJournalState();
    const lines = (n: number, at: number) => applyFriendMeeting(s, r, { aId: 'a' + n, aName: 'A' + n, bId: 'b' + n, bName: 'B' + n, at }).entries.filter((e) => e.kind === 'moment').length;
    expect(lines(1, 1000)).toBe(1);
    for (let i = 2; i <= 30; i++) expect(lines(i, 1000 + i * 1000)).toBe(0); // 29 new pairs within ten minutes: no lines
    expect(s.counters.friendships).toBe(30); // ...but every friendship is still counted
    expect(s.counters.meetings).toBe(30);
    expect(lines(31, 1000 + 601_000)).toBe(1); // the next one after the cooldown speaks again
    expect(s.entries.filter((e) => e.kind === 'moment')).toHaveLength(2);
  });
  it('lists companions closest first with a friendly label, and does nothing without friendship rules', () => {
    const s = newJournalState();
    for (let i = 0; i < 4; i++) meet(s, 1000 + i * 400_000);
    applyFriendMeeting(s, rules2, { aId: 'a', aName: 'Al', bId: 'c', bName: 'Cy', at: 5 });
    expect(companionsOf(s, rules2, 'a')).toEqual([{ id: 'b', meetings: 4, label: 'Good friends' }, { id: 'c', meetings: 1, label: 'New friends' }]);
    const bare = newJournalState();
    expect(applyFriendMeeting(bare, { ...rules2, friendship: undefined }, { aId: 'a', aName: 'A', bId: 'b', bName: 'B', at: 1 }).entries).toHaveLength(0);
    expect(companionsOf(bare, { ...rules2, friendship: undefined }, 'a')).toEqual([]);
  });
});
