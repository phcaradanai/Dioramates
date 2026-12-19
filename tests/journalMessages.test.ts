/**
 * Structured journal messages + localizable view fields.
 *
 * Every generated journal line keeps its byte-identical English `text` and now also carries `{key, params}`; rendering
 * those params through the English catalogs reproduces `text` exactly. The same structured refs survive a save
 * round-trip, malformed/tampered ones are dropped (the stored text stays as the memory), and the view/event types expose
 * stable ids/keys for gacha rewards, bonds, achievements, blueprints, snapshots, shop offers, capacity and trial labels.
 */
import { describe, expect, it } from 'vitest';
import {
  applyBlueprintDiscovery, applyCelebration, applyFriendMeeting, applyGardenEvent, applyHatch, applyMoment, applyOffline, applyTogether, addSnapshot,
  blueprintThemes, favoriteIds, favoriteThings, newJournalState, normalizeJournalState, normalizeLocalizedMessage, raiseCounter,
  type JournalEntry, type JournalRules, type LocalizedMessage,
} from '../src/core/journal.ts';
import { joinNames } from '../src/core/celebrations.ts';
import { Ledger, newSave, parseSave } from '../src/core/economy.ts';
import type { Content, TilePlacementT } from '../src/core/schema.ts';
import { Rng } from '../src/core/rng.ts';
import {
  applyTrialIncome, buildTrialCelebrations, buildTrialEvents, buildTrialGachaConfig, buildTrialJournal, buildTrialPersonalities, buildTrialProgression, loadTrialProfile,
} from '../src/core/trialProfile.ts';
import { GamePlayer, type PlayerWorldHost } from '../src/world/player.ts';
import { createFakeApi } from '../src/desktop/player/fakeApi.ts';
import { SAFE_FALLBACKS } from '../src/i18n/core.ts';
import { getLocale, setLocale, t, type TranslationKey } from '../src/i18n/index.ts';
import { joinLocalizedNames, legacySnapshotCaptionMessage, localizeMessageParams, sayMessage } from '../src/i18n/content.ts';
import { localizedMessage } from '../src/desktop/player/viewModel.ts';
import { loadContent } from './helpers.ts';

const profile = loadTrialProfile();
const rules = buildTrialJournal(profile);
const content = applyTrialIncome(loadContent(), profile);
const personalities = buildTrialPersonalities(profile);
const eventsRules = buildTrialEvents(profile);
const raw = loadContent();
const T0 = Date.UTC(2026, 11, 17, 9, 0, 0);
const IMG = 'data:image/jpeg;base64,' + Buffer.from('real-rendered-frame-bytes').toString('base64');
const SAFE = new Set(Object.values(SAFE_FALLBACKS));

/** English rendering of a structured message through the shipped catalogs (exactly what the UI does). */
const render = (message: LocalizedMessage | undefined, fallback = ''): string => (message ? t(message.key as TranslationKey, localizeMessageParams(message.params)) : fallback);
const renderEntry = (e: JournalEntry): string => render(e.message, e.text);

/** The English catalog rendering of every generated message must equal the legacy `text`, byte for byte. */
function expectEnglishText(entries: readonly JournalEntry[]): void {
  expect(entries.length).toBeGreaterThan(0);
  for (const e of entries) {
    expect(e.message, `no structured message on ${e.kind}: ${e.text}`).toBeDefined();
    expect(SAFE.has(renderEntry(e)), `message key ${e.message!.key} fell back to a safe sentence`).toBe(false);
    expect(renderEntry(e), `${e.message!.key} ${JSON.stringify(e.message!.params ?? {})}`).toBe(e.text);
  }
}

// ───────────────────────────────────────────── pure journal generators: every line carries a key + params

describe('journal generators emit structured messages that reproduce the English text', () => {
  it('hatching: every first-time moment kind, its achievement line and the bond/hatch lines all render identically', () => {
    const hatchState = newJournalState();
    expectEnglishText(applyHatch(hatchState, rules, { creatureId: 'c1', name: 'Sprig', at: T0 }).entries);
    expect(hatchState.entries[0]!.message).toEqual({ key: 'journal.message.hatch', params: { name: 'Sprig' } });
    for (const kind of Object.keys(rules.moments)) {
      const s = newJournalState();
      const out = applyMoment(s, rules, { creatureId: 'c1', name: 'Sprig', kind, at: T0 });
      expectEnglishText(out.entries);
      expect(out.entries[0]!.message!.key, kind).toBe(`dialogue.moment.${kind}.first`);
      expect(out.entries[0]!.message!.params).toEqual({ name: 'Sprig' });
    }
  });

  it('repeat lines (poke, pet, tickle) use the .again keys with raw {name, n} and reproduce the English plural text', () => {
    const expected: Record<string, string> = { poke: 'You have said hello to Sprig 10 times.', pet: '10 pats shared with Sprig.', tickle: '10 tickles shared with Sprig.' };
    for (const kind of ['poke', 'pet', 'tickle'] as const) {
      const s = newJournalState();
      const all: JournalEntry[] = [];
      for (let i = 0; i < 10; i++) all.push(...applyMoment(s, rules, { creatureId: 'c1', name: 'Sprig', kind, at: T0 + i * 60_000 }).entries);
      expectEnglishText(all);
      const again = all.find((e) => e.message?.key === `dialogue.moment.${kind}.again`);
      expect(again, kind).toBeDefined();
      expect(again!.message!.params).toEqual({ name: 'Sprig', n: 10 });
      expect(again!.text).toBe(expected[kind]);
    }
  });

  it('bond level-ups: friend, close and best each have their own sentence key; achievements use achievement.<id>.entry', () => {
    const s = newJournalState();
    const all: JournalEntry[] = [];
    all.push(...applyHatch(s, rules, { creatureId: 'c1', name: 'Sprig', at: T0 }).entries);
    for (let i = 1; i <= 60; i++) all.push(...applyMoment(s, rules, { creatureId: 'c1', name: 'Sprig', kind: 'pet', at: T0 + i * 60_000 }).entries);
    expectEnglishText(all);
    const bond = all.filter((e) => e.kind === 'bond');
    expect(bond.map((e) => e.message!.key)).toEqual(['journal.message.bond_level.friend', 'journal.message.bond_level.close', 'journal.message.bond_level.best']);
    expect(bond.map((e) => e.text)).toEqual(['Sprig and you are now friends.', 'Sprig and you are now close friends.', 'Sprig and you are now best buddies.']);
    for (const b of bond) expect(b.message!.params).toEqual({ name: 'Sprig' });
    // Every authored achievement: title, description and the combined journal entry all come from the catalogs.
    for (const a of profile.journal.achievements) {
      expect(t(`achievement.${a.id}.title` as TranslationKey)).toBe(a.label);
      expect(t(`achievement.${a.id}.description` as TranslationKey)).toBe(a.description);
      expect(t(`achievement.${a.id}.entry` as TranslationKey)).toBe(`${a.label} — ${a.description}`);
    }
    // The unreachable first level is still catalogued (defensive completeness for future rules).
    expect(t('journal.message.bond_level.new' as TranslationKey, { name: 'Sprig' })).toBe('Sprig and you are now just met.');
    expect(t('journal.bond_level.new.label' as TranslationKey)).toBe('Just met');
    // Avatar-less names fall back to the caller-provided name for the message params.
    const anon = newJournalState();
    const out = applyHatch(anon, rules, { creatureId: 'c2', name: '', at: T0 });
    expect(out.entries[0]!.message).toEqual({ key: 'journal.message.hatch', params: { name: '' } });
  });

  it('friendship first/again lines carry {a, b[, n]} and a repeat count', () => {
    const s = newJournalState();
    const entries: JournalEntry[] = [];
    let at = T0;
    entries.push(...applyFriendMeeting(s, rules, { aId: 'c1', aName: 'Sprig', bId: 'c2', bName: 'Dozy', at }).entries);
    for (let i = 2; i <= 10; i++) { at += 301_000; entries.push(...applyFriendMeeting(s, rules, { aId: 'c1', aName: 'Sprig', bId: 'c2', bName: 'Dozy', at }).entries); }
    expectEnglishText(entries);
    const first = entries.find((e) => e.message?.key === 'dialogue.friendship.first')!;
    expect(first.text).toBe('Sprig and Dozy sat down together for the first time.');
    expect(first.message!.params).toEqual({ a: 'Sprig', b: 'Dozy' });
    const again = entries.find((e) => e.message?.key === 'dialogue.friendship.again')!;
    expect(again.text).toBe('Sprig and Dozy have kept each other company 10 times.');
    expect(again.message!.params).toEqual({ a: 'Sprig', b: 'Dozy', n: 10 });
    // "loves" ids are stable slugs of the liking phrases; the catalog phrase matches the legacy text.
    const fav = newJournalState();
    for (const kind of ['sniff_flowers', 'watch_butterfly', 'spot_butterfly']) {
      applyMoment(fav, rules, { creatureId: 'c3', name: 'Sprig', kind, at: T0 });
      applyMoment(fav, rules, { creatureId: 'c3', name: 'Sprig', kind, at: T0 + 3_600_000 });
    }
    expect(favoriteThings(fav, rules, 'c3')).toEqual(['watching butterflies', 'sniffing flowers']);
    expect(favoriteIds(fav, rules, 'c3')).toEqual(['watching-butterflies', 'sniffing-flowers']);
    for (const id of favoriteIds(fav, rules, 'c3')) expect(t(`dialogue.liking.${id}` as TranslationKey)).toBe(favoriteThings(fav, rules, 'c3')[favoriteIds(fav, rules, 'c3').indexOf(id)]!);
  });

  it('garden visits, celebrations and plots: event.<id>.line / celebration.<id>.line / journal.message.plot', () => {
    for (const ev of profile.events.events) {
      const s = newJournalState();
      const out = applyGardenEvent(s, rules, { id: ev.id, text: ev.line, at: T0 });
      expectEnglishText(out.entries);
      const line = out.entries.find((e) => e.kind === 'event')!;
      expect(line.message).toEqual({ key: `event.${ev.id}.line` });
      expect(line.text).toBe(ev.line);
      expect(t(`event.${ev.id}.name` as TranslationKey)).toBe(ev.label);
      expect(t(`event.${ev.id}.toast` as TranslationKey)).toBe(ev.toast);
    }
    for (const ce of profile.celebrations.celebrations) {
      for (const count of [1, 2, 3, 4]) {
        const s = newJournalState();
        const guests = Array.from({ length: count }, (_, i) => ({ id: `g${i + 1}`, name: ['Pip', 'Fern', 'Bramble', 'Moss'][i]! }));
        const names = joinNames(guests.map((g) => g.name));
        const out = applyCelebration(s, rules, { id: ce.id, text: ce.line.replace('{names}', names), at: T0, guests, bondPoints: ce.bondPoints });
        expectEnglishText(out.entries);
        const line = out.entries.find((e) => e.kind === 'event' && e.message?.key === `celebration.${ce.id}.line`)!;
        // Structured params stay as raw names (never pre-joined English): the renderer joins per active locale.
        expect(line.message!.params).toEqual({ names: guests.map((g) => g.name) });
        expect(render(line.message, line.text)).toBe(line.text);
        expect(line.text).toBe(ce.line.replace('{names}', names));
      }
      expect(t(`celebration.${ce.id}.name` as TranslationKey)).toBe(ce.label);
      expect(t(`celebration.${ce.id}.blurb` as TranslationKey)).toBe(ce.blurb);
      expect(t(`celebration.${ce.id}.line` as TranslationKey, { names: 'Sprig and Fern' })).toBe(ce.line.replace('{names}', 'Sprig and Fern'));
    }
    const s = newJournalState();
    expect(raiseCounter(s, rules, 'plots', 1, T0).entries).toEqual([]); // the first plot has no line; the second one does
    const plot = raiseCounter(s, rules, 'plots', 2, T0 + 1, { floor: 1, text: 'A new plot is complete — your garden now has 2.', message: { key: 'journal.message.plot', params: { plots: 2 } } });
    expectEnglishText(plot.entries);
    expect(plot.entries[0]!.message).toEqual({ key: 'journal.message.plot', params: { plots: 2 } });
    expect(plot.entries[1]!.message).toEqual({ key: 'achievement.garden_grows.entry' });
    // Legacy callers that only pass text keep working: no message is invented, the text stays the memory.
    const legacy = raiseCounter(newJournalState(), rules, 'plots', 1, T0 + 5, { floor: 0, text: 'A new plot is complete.' });
    expect(legacy.entries[0]!.message).toBeUndefined();
    expect(legacy.entries[0]!.text).toBe('A new plot is complete.');
    // The structured message is normalized when it comes through raiseCounter.
    const tampered = raiseCounter(newJournalState(), rules, 'plots', 1, T0, { floor: 0, text: 'plot', message: { key: 'Not A Key', params: {} } });
    expect(tampered.entries[0]!.message).toBeUndefined();
  });

  it('offline memories: day/hour/minute plural branches and 0–4 guest names reproduce formatAway + text exactly', () => {
    const cases: { seconds: number; points: number; friends: string[]; text: string }[] = [
      { seconds: 65, points: 12, friends: [], text: 'While you were away for 1 min, the garden rested quietly — 12 dew gathered. It was safe.' },
      { seconds: 125, points: 12, friends: [], text: 'While you were away for 2 min, the garden rested quietly — 12 dew gathered. It was safe.' },
      { seconds: 3600, points: 1234, friends: [], text: 'While you were away for 1 h, the garden rested quietly — 1234 dew gathered. It was safe.' },
      { seconds: 3660, points: 1234, friends: [], text: 'While you were away for 1 h 1 min, the garden rested quietly — 1234 dew gathered. It was safe.' },
      { seconds: 7200, points: 5, friends: [], text: 'While you were away for 2 h, the garden rested quietly — 5 dew gathered. It was safe.' },
      { seconds: 86400, points: 5, friends: [], text: 'While you were away for 1 day, the garden rested quietly — 5 dew gathered. It was safe.' },
      { seconds: 90000, points: 5, friends: [], text: 'While you were away for 1 day 1 h, the garden rested quietly — 5 dew gathered. It was safe.' },
      { seconds: 172800, points: 5, friends: [], text: 'While you were away for 2 days, the garden rested quietly — 5 dew gathered. It was safe.' },
      { seconds: 176460, points: 5, friends: [], text: 'While you were away for 2 days 1 h, the garden rested quietly — 5 dew gathered. It was safe.' },
      { seconds: 604800, points: 5, friends: [], text: 'While you were away for 7 days, the garden rested quietly — 5 dew gathered. It was safe.' },
      { seconds: 65, points: 9, friends: ['Pip'], text: 'While you were away for 1 min, Pip kept the garden cosy — 9 dew gathered. It was quiet and safe.' },
      { seconds: 65, points: 9, friends: ['Pip', 'Fern'], text: 'While you were away for 1 min, Pip and Fern kept the garden cosy — 9 dew gathered. It was quiet and safe.' },
      { seconds: 65, points: 9, friends: ['Pip', 'Fern', 'Bramble'], text: 'While you were away for 1 min, Pip, Fern and Bramble kept the garden cosy — 9 dew gathered. It was quiet and safe.' },
      { seconds: 65, points: 9, friends: ['Pip', 'Fern', 'Bramble', 'Moss'], text: 'While you were away for 1 min, Pip, Fern, Bramble and 1 more kept the garden cosy — 9 dew gathered. It was quiet and safe.' },
      { seconds: 65, points: 9, friends: ['Pip', 'Fern', 'Bramble', 'Moss', 'Extra'], text: 'While you were away for 1 min, Pip, Fern, Bramble and 1 more kept the garden cosy — 9 dew gathered. It was quiet and safe.' },
      { seconds: 65, points: 9, friends: ['  ', ''], text: 'While you were away for 1 min, the garden rested quietly — 9 dew gathered. It was safe.' },
    ];
    for (const c of cases) {
      const s = newJournalState();
      const out = applyOffline(s, rules, { at: T0, seconds: c.seconds, points: c.points, friends: c.friends });
      expectEnglishText(out.entries);
      const e = out.entries.find((x) => x.kind === 'offline')!;
      expect(e.text, `${c.seconds}s`).toBe(c.text);
      const p = e.message!.params as Record<string, string | number>;
      expect(e.message!.key).toBe('journal.message.offline');
      const whole = Math.floor(c.seconds);
      expect(p.days).toBe(Math.floor(whole / 86400));
      expect(p.hours).toBe(Math.floor((whole % 86400) / 3600));
      expect(p.minutes).toBe(Math.floor((whole % 3600) / 60));
      expect(typeof p.dew).toBe('string'); // digits stay verbatim, never locale-grouped into the stored amount
      expect(p.friendCount).toBe(c.friends.filter((n) => n.trim().length > 0).slice(0, 4).length);
    }
    // Too little time or dew never writes a memory (unchanged).
    expect(applyOffline(newJournalState(), rules, { at: T0, seconds: 30, points: 10, friends: [] }).entries).toEqual([]);
    expect(applyOffline(newJournalState(), rules, { at: T0, seconds: 3600, points: 0, friends: [] }).entries).toEqual([]);
  });

  it('snapshots: generated captions carry a captionMessage; a player-written caption stays exactly as written', () => {
    const s = newJournalState();
    const manual = addSnapshot(s, rules, { id: 's1', at: T0, caption: 'A moment in the garden', captionMessage: { key: 'snapshot.caption.default' }, image: IMG, auto: false });
    expect(manual.ok).toBe(true);
    const custom = addSnapshot(s, rules, { id: 's2', at: T0 + 1, caption: 'My own words', image: IMG, auto: false });
    expect(custom.ok).toBe(true);
    const auto = addSnapshot(s, rules, { id: 's3', at: T0 + 2, caption: 'A bond grew: Sprig', captionMessage: { key: 'snapshot.caption.bond', params: { name: 'Sprig' } }, image: IMG, auto: true });
    expect(auto.ok).toBe(true);
    expectEnglishText(s.entries);
    expect(s.entries.map((e) => e.message!.key)).toEqual(['journal.message.snapshot.manual', 'journal.message.snapshot.manual', 'journal.message.snapshot.auto']);
    expect(s.snapshots[0]!.captionMessage).toEqual({ key: 'snapshot.caption.default' });
    expect(t(s.snapshots[0]!.captionMessage!.key as TranslationKey)).toBe('A moment in the garden');
    expect(s.snapshots[1]!.captionMessage).toBeUndefined(); // user captions are data, never translated
    expect(s.snapshots[1]!.caption).toBe('My own words');
    expect(s.snapshots[2]!.captionMessage).toEqual({ key: 'snapshot.caption.bond', params: { name: 'Sprig' } });
    expect(t('snapshot.caption.bond' as TranslationKey, { name: 'Sprig' })).toBe('A bond grew: Sprig');
    // A malformed captionMessage is dropped; the caption text still is the memory.
    const bad = addSnapshot(newJournalState(), rules, { id: 's4', at: T0, caption: 'A bond grew: Sprig', captionMessage: { key: 'bad key' }, image: IMG, auto: true });
    expect(bad.ok).toBe(true);
    expect(bad.outcome.entries[0]!.message).toEqual({ key: 'journal.message.snapshot.auto', params: { caption: 'A bond grew: Sprig' } });
    expect((bad.outcome as unknown as { entries: JournalEntry[] }).entries[0]!.text).toBe('A snapshot was kept automatically — A bond grew: Sprig.');
  });

  it('blueprint discovery: every non-planned theme has its own sentence; achievements still use their own keys', () => {
    const themes = blueprintThemes(content.collection);
    expect(themes.map((th) => th.habitatId)).toEqual(['forest', 'park']);
    for (const theme of themes) {
      const s = newJournalState();
      const owned = new Set(theme.tiles);
      const r = applyBlueprintDiscovery(s, rules, { at: T0, theme, ownedTileDefIds: owned });
      expect(r.unlocked).toBe(true);
      expectEnglishText(r.outcome.entries);
      const line = r.outcome.entries.find((e) => e.kind === 'blueprint')!;
      expect(line.message).toEqual({ key: `journal.message.blueprint.${theme.habitatId}`, params: { tiles: theme.tiles.length } });
      expect(line.text).toBe(`${theme.label} blueprint discovered — all ${theme.tiles.length} of its tiles are in your collection.`);
    }
    // Planned habitats are never offered and get no blueprint line (validator only requires non-planned themes).
    expect(themes.some((th) => content.collection.habitats[th.habitatId]!.status === 'planned')).toBe(false);
  });

  it('legacy generated captions are recognized safely; user captions are never rewritten', () => {
    expect(legacySnapshotCaptionMessage('A moment in the garden')).toEqual({ key: 'snapshot.caption.default' });
    expect(legacySnapshotCaptionMessage('A bond grew: Sprig')).toEqual({ key: 'snapshot.caption.bond', params: { name: 'Sprig' } });
    expect(legacySnapshotCaptionMessage('A celebration: picnic')).toEqual({ key: 'snapshot.caption.celebration.picnic' });
    expect(legacySnapshotCaptionMessage('A celebration: garden_party')).toEqual({ key: 'snapshot.caption.celebration.garden_party' });
    for (const user of ['Sprig in the morning sun', '', 'A celebration: unknown_party', 'A bond grew: ', 'my snapshot of A moment in the garden']) expect(legacySnapshotCaptionMessage(user), user).toBeUndefined();
  });

  it('Thai renders the structured messages from the same keys + params (names and numbers pass through)', () => {
    const prev = getLocale();
    try {
      setLocale('th-TH');
      expect(getLocale()).toBe('th-TH');
      const thai = (s: string) => /[\u0E00-\u0E7F]/.test(s);
      const offline = applyOffline(newJournalState(), rules, { at: T0, seconds: 176460, points: 9, friends: ['Pip', 'Fern', 'Bramble', 'Moss'] }).entries[0]!;
      const offlineTh = render(offline.message, offline.text);
      expect(thai(offlineTh)).toBe(true);
      expect(offlineTh).not.toBe(offline.text);
      expect(offlineTh).toContain('Pip');
      expect(offlineTh).toContain('Fern');
      expect(offlineTh).toContain('Bramble');
      expect(offlineTh).not.toContain('journal.');
      expect(offlineTh).not.toContain('{');
      // Moment first line, bond level sentence, celebration line, achievement entry, garden visit line, captions.
      const momentTh = t('dialogue.moment.pet.first' as TranslationKey, { name: 'Sprig' });
      expect(thai(momentTh)).toBe(true);
      expect(momentTh).toContain('Sprig');
      expect(momentTh).not.toContain('Sprig leaned in');
      const bondTh = t('journal.message.bond_level.friend' as TranslationKey, { name: 'Sprig' });
      expect(thai(bondTh)).toBe(true);
      expect(bondTh).toContain('Sprig');
      // Raw guest names are joined by the renderer with Thai grammar (`กับ` for a pair), never English "and".
      const partyTh = render({ key: 'celebration.picnic.line', params: { names: ['Pip', 'Fern'] } });
      expect(thai(partyTh)).toBe(true);
      expect(partyTh).toContain('Pip กับ Fern');
      expect(partyTh).not.toContain(' and ');
      const achievementTh = t('achievement.first_hello.entry' as TranslationKey);
      expect(thai(achievementTh)).toBe(true);
      expect(achievementTh).not.toContain('First hello');
      const visitTh = t('event.soft_rain.line' as TranslationKey);
      expect(thai(visitTh)).toBe(true);
      expect(visitTh).not.toContain('soft rain');
      const captionTh = render({ key: 'snapshot.caption.bond', params: { name: 'Sprig' } });
      expect(thai(captionTh)).toBe(true);
      expect(captionTh).toContain('Sprig');
      // Repeated/repeat lines with plural branches also resolve in Thai (Thai keeps {n} and {name}).
      const againTh = t('dialogue.moment.pet.again' as TranslationKey, { name: 'Sprig', n: 10 });
      expect(thai(againTh)).toBe(true);
      expect(againTh).toContain('Sprig');
      expect(againTh).toContain('10');
      // Shop / capacity / wish copy from the real view is Thai too, and still carries the same English fallback fields.
      const h = setup({ gacha: true });
      const v = h.player.view();
      for (const item of v.shop) {
        if (!item.labelMessage || !item.descriptionMessage) continue;
        expect(thai(t(item.labelMessage.key as TranslationKey, localizeMessageParams(item.labelMessage.params))), item.key).toBe(true);
        expect(thai(t(item.descriptionMessage.key as TranslationKey, localizeMessageParams(item.descriptionMessage.params))), item.key).toBe(true);
      }
      expect(thai(t(v.capacity.fullMessageRef!.key as TranslationKey, localizeMessageParams(v.capacity.fullMessageRef!.params)))).toBe(true);
      expect(thai(t(v.gacha!.trial!.labelKey as TranslationKey))).toBe(true);
      expect(thai(t(v.gacha!.trial!.bannerKey as TranslationKey))).toBe(true);
      expect(v.gacha!.trial!.label).toBe('Trial economy'); // legacy English fallback untouched
    } finally {
      setLocale(prev);
    }
  });
});

describe('celebration guest lists: names are joined in the active language, not pre-joined in English', () => {
  it('English keeps the legacy joinNames() wording for 1–4 guests through the UI renderer', () => {
    const prev = getLocale();
    try {
      setLocale('en-US');
      for (const names of [['Pip'], ['Pip', 'Fern'], ['Pip', 'Fern', 'Bramble'], ['Pip', 'Fern', 'Bramble', 'Moss']]) {
        const message: LocalizedMessage = { key: 'celebration.picnic.line', params: { names } };
        const expected = `${joinNames(names)} had a little picnic in the garden.`;
        expect(localizedMessage(message, '')).toBe(expected);
        expect(render(message)).toBe(expected);
        expect(sayMessage(message, '')).toBe(expected);
      }
    } finally {
      setLocale(prev);
    }
  });

  it('Thai uses กับ for a pair and และ before the last guest for larger gatherings; no English "and" leaks', () => {
    const prev = getLocale();
    try {
      setLocale('th-TH');
      const one = localizedMessage({ key: 'celebration.picnic.line', params: { names: ['Pip'] } }, '');
      const two = localizedMessage({ key: 'celebration.picnic.line', params: { names: ['Pip', 'Fern'] } }, '');
      const three = localizedMessage({ key: 'celebration.picnic.line', params: { names: ['Pip', 'Fern', 'Bramble'] } }, '');
      const four = localizedMessage({ key: 'celebration.picnic.line', params: { names: ['Pip', 'Fern', 'Bramble', 'Moss'] } }, '');
      expect(one).toMatch(/^Pip /);
      expect(one).not.toMatch(/ and | กับ | และ /);
      expect(two).toContain('Pip กับ Fern');
      expect(three).toContain('Pip, Fern และ Bramble');
      expect(four).toContain('Pip, Fern, Bramble และ Moss');
      for (const th of [one, two, three, four]) {
        expect(th).toMatch(/[\u0E00-\u0E7F]/);
        expect(th).not.toMatch(/\band\b/);
        expect(th).not.toContain('{');
        expect(th).not.toContain('celebration.');
        expect(sayMessage({ key: 'celebration.picnic.line', params: { names: ['Pip', 'Fern'] } }, '')).toBe(two);
      }
      // Player-entered Thai/mixed names pass through verbatim; only the joining word changes with locale.
      const mixed = localizedMessage({ key: 'celebration.garden_party.line', params: { names: ['เจ้าตัวน้อย', 'Mochi', 'โมจิ'] } }, '');
      expect(mixed).toContain('เจ้าตัวน้อย, Mochi และ โมจิ');
      expect(mixed).not.toContain(' and ');
      expect(joinLocalizedNames(['Pip', 'Fern'], 'th-TH')).toBe('Pip กับ Fern');
      expect(joinLocalizedNames(['Pip', 'Fern'], 'en-US')).toBe('Pip and Fern');
      expect(joinLocalizedNames([], 'th-TH')).toBe('');
      // The engine-level params conversion is what the structured renderers feed to t().
      expect(localizeMessageParams({ names: ['Pip', 'Fern'] })).toEqual({ names: 'Pip กับ Fern' });
    } finally {
      setLocale(prev);
    }
  });
});

// ───────────────────────────────────────────── persisted message normalization

describe('structured messages in saves: additive, bounded, fail-closed to the legacy text', () => {
  const valid: LocalizedMessage = { key: 'dialogue.moment.pet.first', params: { name: 'Sprig' } };

  it('normalizeLocalizedMessage keeps well-formed refs and drops malformed/tampered payloads entirely', () => {
    expect(normalizeLocalizedMessage(valid)).toEqual(valid);
    expect(normalizeLocalizedMessage({ key: 'achievement.first_hello.entry' })).toEqual({ key: 'achievement.first_hello.entry' });
    expect(normalizeLocalizedMessage({ key: 'journal.message.blueprint.forest', params: { tiles: 9 } })).toEqual({ key: 'journal.message.blueprint.forest', params: { tiles: 9 } });
    const bad: unknown[] = [
      null, undefined, 'text', 42, [], {},
      { key: '' }, { key: 'Bad Key' }, { key: 'Dialogue.moment.pet.first' }, { key: 'nodot' }, { key: '__proto__' }, { key: 'a.b', params: null }, { key: 'a.b', params: [] },
      { key: 'a.b', params: 'x' }, { key: 'a.b', params: { Name: 'Sprig' } }, { key: 'a.b', params: JSON.parse('{"__proto__":"x"}') }, { key: 'a.b', params: { constructor: 'x' } },
      { key: 'a.b', params: { name: { nested: true } } }, { key: 'a.b', params: { name: true } }, { key: 'a.b', params: { n: Number.NaN } }, { key: 'a.b', params: { n: Number.POSITIVE_INFINITY } },
      { key: 'a.b', params: { name: 'x'.repeat(241) } }, { key: 'a.b', params: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`p${i}`, 'x'])) },
      { key: 'a.b', params: { names: [1, 2] } }, { key: 'a.b', params: { names: ['ok', { x: 1 }] } }, { key: 'a.b', params: { names: ['x'.repeat(241)] } },
      { key: 'a.b', params: { names: Array.from({ length: 9 }, () => 'Pip') } }, { key: 'a.b', params: { names: [true] } },
      { key: 'a.' + 'b'.repeat(100) }, { key: 'a.b', params: { ['k'.repeat(25)]: 'x' } },
    ];
    for (const rawMessage of bad) expect(normalizeLocalizedMessage(rawMessage), JSON.stringify(rawMessage)?.slice(0, 60)).toBeUndefined();
    // A well-formed ref with an empty params object is harmless and kept as-is.
    expect(normalizeLocalizedMessage({ key: 'a.b', params: {} })).toEqual({ key: 'a.b', params: {} });
    // Raw display-name lists are kept as plain data so each language joins them with its own grammar.
    const listMessage = { key: 'celebration.picnic.line', params: { names: ['Pip', 'Fern', 'Bramble'] } };
    expect(normalizeLocalizedMessage(listMessage)).toEqual(listMessage);
    expect(normalizeLocalizedMessage({ key: 'celebration.picnic.line', params: { names: [] } })).toEqual({ key: 'celebration.picnic.line', params: { names: [] } });
  });

  it('journal normalization keeps valid messages, drops bad ones while keeping text, and never rejects the save', () => {
    const good = { seq: 1, at: 10, kind: 'moment', text: 'Sprig leaned in for the first pat.', message: valid };
    const legacy = { seq: 2, at: 11, kind: 'moment', text: 'An old memory without a message.' };
    const badKey = { seq: 3, at: 12, kind: 'moment', text: 'Kept text, bad key.', message: { key: 'Not A Key' } };
    const badParams = { seq: 4, at: 13, kind: 'moment', text: 'Kept text, bad params.', message: { key: 'dialogue.moment.pet.first', params: { name: { evil: true } } } };
    const n = normalizeJournalState({ entries: [good, legacy, badKey, badParams], nextSeq: 10, snapshots: [{ id: 's1', at: 1, caption: 'A moment in the garden', captionMessage: { key: 'snapshot.caption.default' }, image: IMG, auto: false, favorite: false }] });
    expect(n.entries.map((e) => e.seq)).toEqual([1, 2, 3, 4]);
    expect(n.entries[0]!.message).toEqual(valid);
    expect(n.entries[1]!.message).toBeUndefined();
    expect(n.entries[2]!.message).toBeUndefined();
    expect(n.entries[2]!.text).toBe('Kept text, bad key.');
    expect(n.entries[3]!.message).toBeUndefined();
    expect(n.entries[3]!.text).toBe('Kept text, bad params.');
    expect(n.snapshots[0]!.captionMessage).toEqual({ key: 'snapshot.caption.default' });
    // JSON round-trip keeps refs exactly; tampered snapshot captions are dropped like entry messages.
    const round = normalizeJournalState(JSON.parse(JSON.stringify(n)));
    expect(round.entries[0]!.message).toEqual(valid);
    expect(round.snapshots[0]!.captionMessage).toEqual({ key: 'snapshot.caption.default' });
    const tamperedSnap = normalizeJournalState({ entries: [], snapshots: [{ id: 's2', at: 1, caption: 'c', captionMessage: { key: 'bad', params: [] }, image: IMG, auto: false, favorite: false }] });
    expect(tamperedSnap.snapshots[0]!.captionMessage).toBeUndefined();
    expect(tamperedSnap.snapshots[0]!.caption).toBe('c');
    expect(normalizeJournalState(undefined).entries).toEqual([]);
  });
});

// ───────────────────────────────────────────── through the real Player (trial profile)

function setup(opts: { gacha?: boolean } = {}) {
  const state = newSave(0);
  state.points = 100000;
  state.onboarding = 'done';
  state.collection.tiles = content.scene.tiles.map((t, i) => ({ id: `t${i}`, defId: `starter:${t.type}`, type: t.type, rarity: 'common', starter: true, origin: { col: t.x, row: t.z, level: t.level, rot: t.rot }, placed: { col: t.x, row: t.z, level: t.level } }));
  const ledger = new Ledger(content.economy, state);
  const clock = { t: 1_000_000 };
  const host: PlayerWorldHost = {
    content, ledger, agents: [], rebuildCreatures: () => {}, applyPlayerScene: (_t: readonly TilePlacementT[], _v: Record<string, string>) => {}, setCreatureVariant: () => {}, setQuality: () => {},
    gardenContext: () => ({ hour: 14, precipitating: false }), playCelebration: () => {}, playGardenEffect: () => {},
    personalityOf: (species: string) => personalities[species],
    captureSceneSnapshot: () => ({ dataUrl: IMG, width: 560, height: 420 }),
  };
  const player = new GamePlayer({
    world: host, now: () => clock.t, rng: new Rng(3), progression: buildTrialProgression(profile), journal: rules, celebrations: buildTrialCelebrations(profile), events: eventsRules,
    ...(opts.gacha ? { gacha: buildTrialGachaConfig(content, profile) } : {}),
  });
  // GamePlayer re-normalizes the save through ensureCollection and replaces ledger.state, so always read the live state.
  return { player, get state() { return ledger.state; }, clock, ledger };
}
const addCreature = (h: ReturnType<typeof setup>, id: string, name: string, active = true) => h.state.creatures.push({ id, species: 'curlet', variant: 'CUR-001', rarity: 'common', name, spawnTile: 't', isNew: false, active, skinId: null });

describe('structured view + event data from the real Player', () => {
  it('journal view: structured entries, bond keys/love ids/personality keys, companions, achievements and blueprints', () => {
    const h = setup();
    addCreature(h, 'c1', 'Sprig');
    addCreature(h, 'c2', 'Dozy');
    h.state.collection.slots = 3; // enough awake entitlements for both friends to earn and bond
    h.clock.t += 1;
    h.player.noteMoment('c1', 'pet');
    h.player.noteMoment('c1', 'pet'); // same day, inside cooldown: no entry
    let v = h.player.view();
    let bond = v.journal!.bonds.find((b) => b.creatureId === 'c1')!;
    expect(bond.species).toBe('curlet');
    expect(bond.levelKey).toBe('journal.bond_level.new.label');
    expect(t(bond.levelKey as TranslationKey)).toBe(bond.levelLabel);
    // The compact chip on roster/collection/companion cards carries the same stable level id/key, not just English text.
    expect(v.creatures.find((c) => c.id === 'c1')!.bond).toMatchObject({ levelId: 'new', levelKey: 'journal.bond_level.new.label', levelLabel: 'Just met' });
    expect(t(v.creatures.find((c) => c.id === 'c1')!.bond!.levelKey as TranslationKey)).toBe('Just met');
    expect(t(bond.talentKey as TranslationKey)).toBe(bond.talent);
    expect(t(bond.aboutKey as TranslationKey)).toBe(bond.about);
    expect(bond.quirkIndex).toBeGreaterThanOrEqual(0);
    expect(t(bond.quirkKey as TranslationKey)).toBe(bond.quirk);
    expect(bond.loveIds).toEqual([]);
    // First-time moment entry is structured and renders identically.
    let entries = v.journal!.entries;
    expect(entries.every((e) => e.message)).toBe(true);
    expectEnglishText([...entries].reverse());
    expect(entries.find((e) => e.kind === 'moment')!.message).toEqual({ key: 'dialogue.moment.pet.first', params: { name: 'Sprig' } });
    // Learned favourite: sniff_flowers twice, past the default 600 s cooldown → "loves" with a stable id.
    h.clock.t += 601_000;
    h.player.noteMoment('c1', 'sniff_flowers');
    h.player.noteMoment('c1', 'sniff_flowers'); // inside cooldown: no second count
    h.clock.t += 601_000;
    h.player.noteMoment('c1', 'sniff_flowers');
    v = h.player.view();
    bond = v.journal!.bonds.find((b) => b.creatureId === 'c1')!;
    expect(bond.loves).toEqual(['sniffing flowers']);
    expect(bond.loveIds).toEqual(['sniffing-flowers']);
    expect(t('dialogue.liking.sniffing-flowers' as TranslationKey)).toBe('sniffing flowers');
    // Friendship: a real meeting deepens both bonds; companions carry stable level ids/keys.
    expect(h.player.noteFriendMeeting('c1', 'c2')).toBe(true);
    v = h.player.view();
    const c1 = v.journal!.bonds.find((b) => b.creatureId === 'c1')!;
    expect(c1.companions).toHaveLength(1);
    const comp = c1.companions![0]!;
    expect(comp.creatureId).toBe('c2');
    expect(comp.name).toBe('Dozy');
    expect(comp.levelIndex).toBe(0);
    expect(comp.levelId).toBe('new-friends');
    expect(comp.levelKey).toBe('dialogue.friendship.level.new-friends.label');
    expect(t(comp.levelKey as TranslationKey)).toBe(comp.label);
    expect(comp.label).toBe('New friends');
    // Achievements and blueprints expose title/description/name keys that render to the fallback labels.
    for (const a of v.journal!.achievements) {
      expect(t(a.titleKey as TranslationKey)).toBe(a.label);
      expect(t(a.descriptionKey as TranslationKey)).toBe(a.description);
    }
    // A few more pats grow the bond to friend: the "A new friend" milestone completes and its title key still names it.
    for (let i = 0; i < 3; i++) { h.clock.t += 60_000; h.player.noteMoment('c1', 'pet'); }
    v = h.player.view();
    expect(v.journal!.achievements.find((a) => a.id === 'first_friend')!.done).toBe(true);
    expect(v.journal!.achievements.find((a) => a.id === 'first_hello')!.done).toBe(false); // no hatch happened in this setup
    expect(v.journal!.bonds.find((b) => b.creatureId === 'c1')!.levelKey).toBe('journal.bond_level.friend.label');
    expect(v.journal!.bonds.find((b) => b.creatureId === 'c1')!.talentKey).toBe('dialogue.personality.curlet.talent');
    expect(v.journal!.blueprints.map((b) => b.habitatId)).toEqual(['forest', 'park']);
    for (const b of v.journal!.blueprints) {
      expect(b.nameKey).toBe(`habitat.${b.habitatId}.name`);
      expect(t(b.nameKey as TranslationKey)).toBe(b.label);
    }
    // Trial labels are keys, not pre-translated fragments.
    expect(v.journal!.trial).toBe('Trial economy');
    expect(v.journal!.trialKey).toBe('trial.label');
    expect(t(v.journal!.trialKey as TranslationKey)).toBe('Trial economy');
    entries = v.journal!.entries;
    expectEnglishText([...entries].reverse());
  });

  it('events: journal bond/achievement messages, garden-event toast, celebration line and auto snapshot captions render identically', () => {
    const h = setup();
    addCreature(h, 'c1', 'Sprig');
    h.player.setSetting('autoSnapshots', true);
    const events: import('../src/core/playerApi.ts').PlayerEvent[] = [];
    h.player.on((e) => events.push(e));
    // Walk the bond up to friend/close/best so the bond toast, achievement toasts and auto bond snapshots all fire.
    for (let i = 0; i < 60; i++) { h.clock.t += 60_000; h.player.noteMoment('c1', 'pet'); }
    const journalEvents = events.filter((e): e is Extract<typeof e, { type: 'journal' }> => e.type === 'journal');
    expect(journalEvents.some((e) => e.kind === 'bond')).toBe(true);
    expect(journalEvents.some((e) => e.kind === 'achievement')).toBe(true);
    for (const e of journalEvents) {
      expect(e.message, `event ${e.kind}: ${e.text}`).toBeDefined();
      expect(render(e.message, e.text)).toBe(e.text);
      if (e.kind === 'bond') expect(e.message!.key.startsWith('journal.message.bond_level.')).toBe(true);
      if (e.kind === 'achievement') expect(e.message!.key.endsWith('.entry')).toBe(true);
    }
    const bondEvent = journalEvents.find((e) => e.kind === 'bond' && /now friends/.test(e.text))!;
    expect(bondEvent.message).toEqual({ key: 'journal.message.bond_level.friend', params: { name: 'Sprig' } });
    // Garden visit: the toast event carries a structured message; the journal line is the event's own sentence.
    expect(h.player.startGardenEvent('soft_rain')).toBe(true);
    const visit = events.find((e): e is Extract<typeof e, { type: 'garden-event' }> => e.type === 'garden-event')!;
    expect(visit.label).toBe('A little rain');
    expect(visit.text).toBe('A soft rain drifts in. The garden is drinking it up.');
    expect(visit.message).toEqual({ key: 'event.soft_rain.toast' });
    expect(render(visit.message, visit.text)).toBe(visit.text);
    // Celebration: event + journal line + auto snapshot caption all structured.
    h.clock.t += 5_000;
    expect(h.player.celebrate('picnic')).toEqual({ ok: true });
    const party = events.find((e): e is Extract<typeof e, { type: 'celebration' }> => e.type === 'celebration')!;
    expect(party.text).toBe('Sprig had a little picnic in the garden.');
    expect(party.message).toEqual({ key: 'celebration.picnic.line', params: { names: ['Sprig'] } });
    expect(render(party.message, party.text)).toBe(party.text);
    h.clock.t += 80_000;
    let v = h.player.view();
    expectEnglishText([...v.journal!.entries].reverse());
    // Every generated snapshot caption is localizable; user captions are not.
    expect(v.journal!.snapshots.length).toBeGreaterThanOrEqual(3);
    for (const snap of v.journal!.snapshots) {
      expect(snap.captionMessage, snap.caption).toBeDefined();
      expect(t(snap.captionMessage!.key as TranslationKey, localizeMessageParams(snap.captionMessage!.params))).toBe(snap.caption);
    }
    const bondSnap = v.journal!.snapshots.find((s) => s.caption === 'A bond grew: Sprig')!;
    expect(bondSnap.captionMessage).toEqual({ key: 'snapshot.caption.bond', params: { name: 'Sprig' } });
    const partySnap = v.journal!.snapshots.find((s) => s.caption === 'A celebration: picnic')!;
    expect(partySnap.captionMessage).toEqual({ key: 'snapshot.caption.celebration.picnic' });
    expect(t(partySnap.captionMessage!.key as TranslationKey)).toBe('A celebration: picnic');
    // Manual snapshot: the generated default caption is localizable; a caption the player writes is kept verbatim.
    expect(h.player.takeSnapshot()).toEqual({ ok: true });
    expect(h.player.takeSnapshot('Sprig in the morning sun')).toEqual({ ok: true });
    v = h.player.view();
    const defaultSnap = v.journal!.snapshots.find((s) => s.caption === 'A moment in the garden')!;
    expect(defaultSnap.captionMessage).toEqual({ key: 'snapshot.caption.default' });
    expect(t(defaultSnap.captionMessage!.key as TranslationKey)).toBe('A moment in the garden');
    const userSnap = v.journal!.snapshots.find((s) => s.caption === 'Sprig in the morning sun')!;
    expect(userSnap.captionMessage).toBeUndefined();
    // Snapshot journal entries: substitute the localized caption for generated captions (what the UI does).
    for (const snap of v.journal!.snapshots) {
      const entry = v.journal!.entries.find((e) => e.kind === 'snapshot' && e.snapshotId === snap.id)!;
      expect(entry.message).toBeDefined();
      const localizedCaption = snap.captionMessage ? t(snap.captionMessage.key as TranslationKey, localizeMessageParams(snap.captionMessage.params)) : snap.caption;
      const captionParam = entry.message!.params?.caption as string;
      expect(captionParam).toBe(snap.caption);
      const rendered = t(entry.message!.key as TranslationKey, localizeMessageParams({ ...(entry.message!.params ?? {}), caption: localizedCaption }));
      expect(rendered).toBe(entry.text);
    }
    // Offline memory through the real Player.
    h.player.noteOffline(1234, 3660);
    v = h.player.view();
    const offline = v.journal!.entries.find((e) => e.kind === 'offline')!;
    expect(offline.message).toEqual({ key: 'journal.message.offline', params: { days: 0, hours: 1, minutes: 1, dew: '1234', friendCount: 1, a: 'Sprig', b: '', c: '' } });
    expect(render(offline.message, offline.text)).toBe(offline.text);
    expectEnglishText([...v.journal!.entries].reverse());
  });

  it('save round-trip: structured messages + captions survive load; legacy and tampered entries degrade to the stored text', () => {
    const h = setup();
    addCreature(h, 'c1', 'Sprig');
    h.player.setSetting('autoSnapshots', true);
    h.player.noteMoment('c1', 'pet');
    h.player.takeSnapshot();
    h.player.takeSnapshot('My own words');
    for (let i = 0; i < 8; i++) { h.clock.t += 60_000; h.player.noteMoment('c1', 'pet'); }
    const before = h.player.view().journal!;
    const saved = JSON.parse(JSON.stringify(h.state)) as Record<string, any>;
    const loaded = parseSave(saved, { sceneTiles: content.scene.tiles })!;
    expect(loaded).not.toBeNull();
    expect(loaded.journal!.entries.length).toBe(saved.journal.entries.length);
    // Reload into a fresh Player: the same structured refs render the same English lines.
    const ledger2 = new Ledger(content.economy, loaded);
    const host2: PlayerWorldHost = {
      content, ledger: ledger2, agents: [], rebuildCreatures: () => {}, applyPlayerScene: () => {}, setCreatureVariant: () => {}, setQuality: () => {}, gardenContext: () => ({ hour: 14, precipitating: false }),
      personalityOf: (species: string) => personalities[species],
      captureSceneSnapshot: () => ({ dataUrl: IMG, width: 560, height: 420 }),
    };
    const reloaded = new GamePlayer({ world: host2, now: () => h.clock.t, rng: new Rng(4), progression: buildTrialProgression(profile), journal: rules, celebrations: buildTrialCelebrations(profile), events: eventsRules });
    const after = reloaded.view().journal!;
    expect(after.entries.map((e) => e.message)).toEqual(before.entries.map((e) => e.message));
    expect(after.snapshots.map((s) => s.captionMessage)).toEqual(before.snapshots.map((s) => s.captionMessage));
    const entries: JournalEntry[] = after.entries.map((e) => ({ seq: e.seq, at: e.at, kind: e.kind, text: e.text, ...(e.message ? { message: e.message } : {}) }));
    expectEnglishText([...entries].reverse());
    // Tamper: corrupt one message's params and another's key, strip a third message, keep one legacy entry with no message.
    const tampered = JSON.parse(JSON.stringify(saved));
    tampered.journal.entries[0].message = { key: 'dialogue.moment.pet.first', params: { name: { evil: true } } };
    if (tampered.journal.entries[1]) tampered.journal.entries[1].message = { key: 'Not A Key' };
    if (tampered.journal.entries[2]) delete tampered.journal.entries[2].message;
    tampered.journal.snapshots[0].captionMessage = { key: 'bad key!' };
    const recovered = parseSave(tampered, { sceneTiles: content.scene.tiles })!;
    expect(recovered).not.toBeNull();
    const rj = recovered.journal!;
    expect(rj.entries.length).toBe(tampered.journal.entries.length); // nothing lost: the memory text stays
    expect(rj.entries[0]!.message).toBeUndefined();
    expect(rj.entries[0]!.text).toBe(tampered.journal.entries[0].text);
    if (rj.entries[1] && tampered.journal.entries[1].message?.key === 'Not A Key') expect(rj.entries[1]!.message).toBeUndefined();
    if (tampered.journal.entries[2]) expect(rj.entries[2]!.message).toBeUndefined();
    expect(rj.snapshots[0]!.captionMessage).toBeUndefined();
    expect(rj.snapshots[0]!.caption).toBe(tampered.journal.snapshots[0].caption);
    // Old save: a journal entry with no message at all still loads and keeps its original words.
    const oldSave = JSON.parse(JSON.stringify(saved));
    for (const e of oldSave.journal.entries) delete e.message;
    for (const s of oldSave.journal.snapshots) delete s.captionMessage;
    const old = parseSave(oldSave, { sceneTiles: content.scene.tiles })!;
    expect(old.journal!.entries.every((e) => e.message === undefined)).toBe(true);
    expect(old.journal!.entries.map((e) => e.text)).toEqual(saved.journal.entries.map((e: { text: string }) => e.text));
    expect(old.journal!.nextSeq).toBe(saved.journal.nextSeq);
  });

  it('gacha history/choice/pool/machine fields: stable reward identity, name keys and trial keys, with the English labels as fallback', () => {
    const h = setup({ gacha: true });
    const g = h.player.view().gacha!;
    expect(g.trial!.labelKey).toBe('trial.label');
    expect(g.trial!.bannerKey).toBe('trial.banner');
    expect(t(g.trial!.labelKey as TranslationKey)).toBe(g.trial!.label);
    expect(t(g.trial!.bannerKey as TranslationKey)).toBe(g.trial!.banner);
    for (const m of g.machines) {
      expect(m.nameKey).toBe(`wish.machine.${m.id}.name`);
      expect(m.blurbKey).toBe(`wish.machine.${m.id}.blurb`);
      expect(t(m.nameKey as TranslationKey)).toBe(m.label);
      expect(t(m.blurbKey as TranslationKey)).toBe(m.blurb);
      for (const p of m.pools) {
        if (p.id === 'default') { expect(p.nameKey).toBeUndefined(); expect(p.label).toBe(''); }
        else { expect(p.nameKey).toBe(`wish.pool.${p.id}.name`); expect(t(p.nameKey as TranslationKey)).toBe(p.label); }
        if (p.lockedReason) { expect(render(p.lockedMessage, p.lockedReason)).toBe(p.lockedReason); }
      }
    }
    // Drawing a creature egg: the machine's creature name is used for the pending EggView; history carries species/variant/slug.
    const draw = h.player.gacha!.draw('creature', 'default', 'op-creature');
    expect(draw.ok).toBe(true);
    let v = h.player.view();
    const egg = v.eggs[0]!;
    expect(egg.nameKey).toBe('wish.machine.creature.name');
    expect(t(egg.nameKey as TranslationKey)).toBe(egg.label);
    expect(egg.label).toBe('Creature Egg');
    const machine = v.gacha!.machines.find((m) => m.id === 'creature')!;
    expect(machine.blockedReason).toBe('Your incubator is full — hatch or trade an egg first.');
    expect(machine.blockedMessage).toEqual({ key: 'wish.machine.creature.blocked.incubator_full' });
    expect(render(machine.blockedMessage, machine.blockedReason)).toBe(machine.blockedReason);
    let row = v.gacha!.history[0]!;
    expect(row.machineId).toBe('creature');
    expect(row.machineNameKey).toBe('wish.machine.creature.name');
    expect(row.poolId).toBe('default');
    expect(row.poolNameKey).toBeUndefined();
    expect(row.rewardKind).toBe('creature');
    expect(row.rewardId).toBe(`${row.creature!.species}:${row.creature!.variant}`);
    expect(row.creature?.slug).toBeTruthy(); // slug-keyed catalog, never the board id
    expect(row.creature!.slug).not.toMatch(/^[A-Z]{3}-\d+$/);
    const composed = `${t(`creature.${row.creature!.species}.name` as TranslationKey)} — ${t(`creature.${row.creature!.species}.variant.${row.creature!.slug}.name` as TranslationKey)}`;
    expect(composed).toBe(row.rewardLabel);
    // Habitat draw from the Forest pool: theme pool label, tile/decor identity + name key.
    const hab = h.player.gacha!.draw('habitat', 'forest', 'op-habitat');
    expect(hab.ok).toBe(true);
    v = h.player.view();
    row = v.gacha!.history[0]!;
    expect(row.machineId).toBe('habitat');
    expect(row.poolId).toBe('forest');
    expect(row.poolNameKey).toBe('wish.pool.forest.name');
    expect(t(row.poolNameKey as TranslationKey)).toBe('Forest');
    expect(row.poolLabel).toBe('Forest');
    for (const r of v.gacha!.history) {
      for (const key of [r.machineNameKey, ...(r.poolNameKey ? [r.poolNameKey] : [])]) expect(SAFE.has(t(key as TranslationKey))).toBe(false);
      if (r.rewardKind === 'creature') { expect(r.creature).toBeDefined(); expect(r.rewardDefId).toBeUndefined(); expect(r.nameKey).toBeUndefined(); }
      else { expect(r.nameKey).toBe(`${{ tile: 'tile_reward', decor: 'decor_reward', skin: 'skin' }[r.rewardKind]}.${r.rewardDefId}.name`); expect(t(r.nameKey as TranslationKey)).toBe(r.rewardLabel); }
    }
    // Style draw: skin name key; exchange choices carry the same identity fields.
    expect(h.player.gacha!.draw('style', 'default', 'op-style').ok).toBe(true);
    v = h.player.view();
    const styleRow = v.gacha!.history[0]!;
    expect(styleRow.rewardKind).toBe('skin');
    expect(styleRow.nameKey).toBe(`skin.${styleRow.rewardDefId}.name`);
    expect(t(styleRow.nameKey as TranslationKey)).toBe(styleRow.rewardLabel);
    const choices = v.gacha!.exchange.flatMap((e) => e.choices);
    expect(choices.length).toBeGreaterThan(0);
    for (const c of choices) {
      expect(c.rewardId).toBeDefined();
      expect(c.rewardKind).toBeDefined();
      if (c.rewardKind === 'creature') { expect(c.creature).toBeDefined(); expect(c.label).toBe(`${t(`creature.${c.creature!.species}.name` as TranslationKey)} — ${t(`creature.${c.creature!.species}.variant.${c.creature!.slug}.name` as TranslationKey)}`); }
      else { expect(c.nameKey).toBeDefined(); expect(t(c.nameKey as TranslationKey)).toBe(c.label); }
    }
    // A creature reward from the trial catalog is always a native variant whose slug-derived key renders its label.
    expect(t('creature.pipkin.variant.coco.name' as TranslationKey)).toBe('Coco');
  });

  it('shop offers + capacity guidance: every label, description and locked reason has a structured message rendering identically', () => {
    const h = setup();
    let v = h.player.view();
    expect(v.shop.length).toBeGreaterThan(0);
    for (const item of v.shop) {
      expect(item.labelMessage, `label: ${item.key}`).toBeDefined();
      expect(t(item.labelMessage!.key as TranslationKey, localizeMessageParams(item.labelMessage!.params))).toBe(item.label);
      expect(item.descriptionMessage, `description: ${item.key}`).toBeDefined();
      expect(t(item.descriptionMessage!.key as TranslationKey, localizeMessageParams(item.descriptionMessage!.params))).toBe(item.description);
      if (item.lockedReason) {
        expect(item.lockedReasonMessage, `lockedReason: ${item.key}`).toBeDefined();
        expect(render(item.lockedReasonMessage, item.lockedReason)).toBe(item.lockedReason);
      }
    }
    // Spot the content-driven offers: egg name, capsule name, tile unlock name, paid object-variant name and colour label.
    const byKey = new Map(v.shop.map((i) => [i.key, i]));
    for (const [eggId, def] of Object.entries(raw.economy.eggs)) {
      const item = byKey.get(`egg:${eggId}`)!;
      expect(item.label).toBe(def.label);
      expect(item.labelMessage).toEqual({ key: `egg.${eggId}.name` });
      expect(item.descriptionMessage).toEqual({ key: 'shop.egg.description' });
      if (item.locked && item.lockedReason === 'Not available just yet') expect(item.lockedReasonMessage).toEqual({ key: 'shop.egg.locked.unavailable' });
      if (item.locked && item.lockedReason === 'The incubator is full') expect(item.lockedReasonMessage).toEqual({ key: 'shop.egg.locked.incubator_full' });
    }
    const capsule = byKey.get('capsule:habitat')!;
    expect(capsule.labelMessage).toEqual({ key: 'capsule.habitat.name' });
    expect(capsule.descriptionMessage).toEqual({ key: 'shop.capsule.habitat.description' });
    if (capsule.locked) expect(capsule.lockedReasonMessage).toEqual({ key: 'shop.capsule.locked' });
    const unlock = byKey.get('tile:expand_pond')!;
    expect(unlock.label).toBe('Second pond');
    expect(unlock.labelMessage).toEqual({ key: 'tile_unlock.expand_pond.name' });
    expect(unlock.descriptionMessage).toEqual({ key: 'shop.tile.description' });
    const paid = byKey.get('object:tree_round:autumn')!;
    expect(paid.label).toBe('Round Tree — Autumn Maple');
    expect(paid.labelMessage).toEqual({ key: 'shop.object.tree_round.autumn.name' });
    expect(t(paid.labelMessage!.key as TranslationKey)).toBe('Round Tree — Autumn Maple');
    expect(paid.descriptionMessage).toEqual({ key: 'shop.object.description' });
    const incubator = byKey.get('incubator:slot')!;
    expect(incubator.labelMessage).toEqual({ key: 'shop.incubator.label' });
    expect(incubator.descriptionMessage).toEqual({ key: 'shop.incubator.description', params: { maxSlots: 3 } });
      expect(t(incubator.descriptionMessage!.key as TranslationKey, localizeMessageParams(incubator.descriptionMessage!.params))).toBe('One more egg at a time, up to 3.');
    const land = [...v.shop].find((i) => i.key === 'capacity:1')!;
    expect(land.labelMessage).toEqual({ key: 'shop.capacity.label' });
    expect(land.descriptionMessage).toEqual({ key: 'shop.capacity.description', params: { slots: 9, unlocked: 18, cost: 350 } });
    expect(t(land.descriptionMessage!.key as TranslationKey, localizeMessageParams(land.descriptionMessage!.params))).toBe(land.description);
    expect(v.shop.some((i) => i.key.startsWith('slot:'))).toBe(false); // obsolete permanent monster-slot offer retired
    // Capacity full-message ref always mirrors the authoritative text.
    const cap = v.capacity;
    expect(cap.fullMessageRef).toBeDefined();
      expect(t(cap.fullMessageRef!.key as TranslationKey, localizeMessageParams(cap.fullMessageRef!.params))).toBe(cap.fullMessage);
    expect(cap.fullMessageRef!.key).toBe('capacity.guidance');
    // Colour reroll + tier offers via the legacy fake (no progression rules → all shop kinds visible).
    const fclock = { t: 5_000_000 };
    const fake = createFakeApi(raw, { now: () => fclock.t, seed: 7 });
    fake.advanceOnboarding(); fake.advanceOnboarding();
    fclock.t += 200_000;
    fake.advance(200);
    const pendingEgg = fake.view().eggs[0]!;
    expect(pendingEgg.nameKey).toBe('egg.meadow_egg.name');
    expect(t(pendingEgg.nameKey as TranslationKey)).toBe(pendingEgg.label);
    expect(pendingEgg.label).toBe('Meadow Egg');
    expect(fake.hatch(pendingEgg.slot)).toEqual({ ok: true });
    const fv = fake.view();
    for (const item of fv.shop) {
      expect(item.labelMessage, `fake label: ${item.key}`).toBeDefined();
      expect(t(item.labelMessage!.key as TranslationKey, localizeMessageParams(item.labelMessage!.params))).toBe(item.label);
      expect(item.descriptionMessage, `fake description: ${item.key}`).toBeDefined();
      expect(t(item.descriptionMessage!.key as TranslationKey, localizeMessageParams(item.descriptionMessage!.params))).toBe(item.description);
      if (item.lockedReason) expect(render(item.lockedReasonMessage, item.lockedReason)).toBe(item.lockedReason);
    }
    const fakeColor = fv.shop.find((i) => i.key.startsWith('color:'))!;
    expect(fakeColor.label).toMatch(/^New colour for .+ Curlet$/);
    expect(fakeColor.labelMessage!.key).toBe('shop.color.label');
    expect(fakeColor.labelMessage!.params!.name).toBe(fakeColor.label.replace('New colour for ', ''));
      expect(t(fakeColor.labelMessage!.key as TranslationKey, localizeMessageParams(fakeColor.labelMessage!.params))).toBe(fakeColor.label);
      expect(t(fv.capacity.fullMessageRef!.key as TranslationKey, localizeMessageParams(fv.capacity.fullMessageRef!.params))).toBe(fv.capacity.fullMessage);
  });

  it('owned items, collection slots and creature entries expose stable name keys (tile types, rewards, skins, objects, native + legacy looks)', () => {
    const h = setup();
    addCreature(h, 'c1', 'Sprig');
    h.player.noteMoment('c1', 'pet');
    h.clock.t += 5_000;
    const v = h.player.view();
    // Collection: native variants are keyed by slug; the roster variant is the board id (CUR-001) or a legacy colour id.
    expect(v.collection).toHaveLength(60);
    for (const slot of v.collection) {
      expect(slot.nameKey, slot.variant).toBe(`creature.${slot.species}.variant.${slot.slug}.name`);
      expect(t(slot.nameKey as TranslationKey)).toBe(slot.label);
    }
    const curlet = v.collection.find((s) => s.variant === 'CUR-001')!;
    expect(curlet.slug).toBe('original-curlet');
    expect(curlet.label).toBe('Original Curlet');
    const creature = v.creatures[0]!;
    expect(creature.speciesNameKey).toBe('creature.curlet.name');
    expect(creature.variantNameKey).toBe('creature.curlet.variant.original-curlet.name');
    expect(creature.variantSlug).toBe('original-curlet');
    expect(t(creature.speciesNameKey as TranslationKey)).toBe('Curlet');
    expect(t(creature.variantNameKey as TranslationKey)).toBe('Original Curlet');
    // Inventory tiles: starter tiles use tile.<type>.name; rewards tile_reward.<defId>.name; shop tiles tile_unlock.<id>.name.
    expect(v.inventory.length).toBeGreaterThan(0);
    for (const item of v.inventory) {
      expect(item.nameKey, item.id).toBeDefined();
      expect(t(item.nameKey as TranslationKey), item.id).not.toBe('Something cosy is on its way.');
    }
    const starter = v.inventory.find((i) => i.definition.startsWith('starter:'))!;
    expect(starter.nameKey).toBe(`tile.${starter.tileType}.name`);
    expect(t(starter.nameKey as TranslationKey)).toBe(starter.label);
    for (const tile of v.placedTiles) {
      expect(tile.nameKey).toBeDefined();
      expect(t(tile.nameKey as TranslationKey)).toBe(tile.label);
    }
    for (const tile of v.unplacedTiles) {
      expect(tile.nameKey).toBeDefined();
      expect(t(tile.nameKey as TranslationKey)).toBe(tile.label);
    }
    // Legacy colour look (content.creature.variants) via the fake: keyed by colour id and rendered from the catalog.
    const fake = createFakeApi(raw, { now: () => 5_000_000, seed: 7 });
    fake.advanceOnboarding(); fake.advanceOnboarding();
    const fv = fake.view();
    for (const slot of fv.collection) {
      expect(slot.nameKey).toBe(`creature.curlet.variant.${slot.variant}.name`);
      expect(t(slot.nameKey as TranslationKey)).toBe(slot.label);
    }
  });
});
