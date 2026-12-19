/** Continuation 18 — Bible reconciliation: blueprints, real-scene snapshots, honest offline memories, companion preset,
 * capacity earnings cap, legacy acquisition retirement, bounded friendships, durable celebrations, duplicate-id validation. */
import { describe, expect, it } from 'vitest';
import { Ledger, newSave, parseSave, normalizeActiveCelebration } from '../src/core/economy.ts';
import type { Content, TilePlacementT } from '../src/core/schema.ts';
import { Rng } from '../src/core/rng.ts';
import { applyTrialIncome, buildTrialProgression, buildTrialJournal, buildTrialCelebrations, buildTrialGachaConfig, legacyAcquisitionRetired, loadTrialProfile } from '../src/core/trialProfile.ts';
import { addSnapshot, applyOffline, blueprintThemes, formatAway, normalizeJournalState, pruneFriendPairs, toggleFavorite, validateJournalRules, newJournalState, type JournalRules } from '../src/core/journal.ts';
import { validateCelebrationRules } from '../src/core/celebrations.ts';
import { GamePlayer, type PlayerWorldHost } from '../src/world/player.ts';
import { loadContent } from './helpers.ts';
import { createFakeApi } from '../src/desktop/player/fakeApi.ts';

const profile = loadTrialProfile();
const content = applyTrialIncome(loadContent(), profile);
const progression = buildTrialProgression(profile);
const journal = buildTrialJournal(profile);
const celebrations = buildTrialCelebrations(profile);
const retired = legacyAcquisitionRetired(profile);
const IMG = 'data:image/jpeg;base64,' + Buffer.from('real-rendered-frame-bytes').toString('base64');

function setup(opts: { seed?: number; now?: () => number; state?: ReturnType<typeof newSave>; journalRules?: JournalRules | null; retire?: boolean; gacha?: boolean; capture?: boolean; noProgression?: boolean; content?: Content } = {}) {
  const c = opts.content ?? content;
  const state = opts.state ?? newSave(0);
  if (!opts.state) { state.points = 100000; state.onboarding = 'done'; state.collection.tiles = c.scene.tiles.map((t, i) => ({ id: `t${i}`, defId: `starter:${t.type}`, type: t.type, rarity: 'common', starter: true, origin: { col: t.x, row: t.z, level: t.level, rot: t.rot }, placed: { col: t.x, row: t.z, level: t.level } })); }
  const ledger = new Ledger(c.economy, state);
  const fx: { seconds: number; guests: readonly string[] }[] = [];
  const presentations: string[] = [];
  let captures = 0;
  const host: PlayerWorldHost = {
    content: c, ledger, agents: [], rebuildCreatures: () => {}, applyPlayerScene: (_t: readonly TilePlacementT[], _v: Record<string, string>) => {}, setCreatureVariant: () => {}, setQuality: () => {},
    gardenContext: () => ({ hour: 14, precipitating: false }),
    playCelebration: (effect, seconds, guestIds) => { fx.push({ seconds, guests: guestIds }); },
    setPresentation: (preset) => { presentations.push(preset); return { ok: true }; },
    ...(opts.capture === false ? {} : { captureSceneSnapshot: () => { captures++; return { dataUrl: IMG, width: 560, height: 420 }; } }),
  };
  const now = opts.now ?? (() => 1_000_000);
  const player = new GamePlayer({ world: host, now, rng: new Rng(opts.seed ?? 3), progression: opts.noProgression ? undefined : progression, journal: opts.journalRules === null ? undefined : (opts.journalRules ?? journal), celebrations, ...(opts.retire ? { retireLegacy: true } : {}), ...(opts.gacha ? { gacha: buildTrialGachaConfig(c, profile) } : {}) });
  return { ledger, player, state: () => ledger.state, fx, presentations, captures: () => captures };
}

function addCreature(state: ReturnType<typeof newSave>, id: string, active = true, species = 'curlet', rarity = 'common') {
  state.creatures.push({ id, species, variant: content.creature.defaultVariant, rarity, name: id[0].toUpperCase() + id.slice(1), spawnTile: '', isNew: false, active, skinId: null });
}

const themeWith = (c: Content, n: number) => { const by = new Map<string, string[]>(); for (const [id, t] of Object.entries(c.collection.tileRewards)) { const l = by.get(t.habitat) ?? []; l.push(id); by.set(t.habitat, l); } const hit = [...by].find(([, l]) => l.length === n); if (!hit) throw new Error('no theme with ' + n + ' tiles'); return { habitat: hit[0], tiles: hit[1] }; };
/** Test-only content: binds the Park theme's six not-yet-offered authored tiles, completing its authored nine-tile set (the shipping content currently binds 3 Park + 6 Forest rewards only). */
const contentWithNine = (): Content => { const c = structuredClone(content); for (const authored of c.collection.habitats.park.tiles ?? []) { if (!(c.collection.tileRewards as Record<string, unknown>)[authored.id]) (c.collection.tileRewards as Record<string, unknown>)[authored.id] = { label: authored.label, rarity: 'common', habitat: 'park', tile: 'meadow', status: 'provisional' }; } return c; };

describe('duplicate achievement ids and rule validation fail closed', () => {
  it('rejects duplicate achievement ids in the trial profile and in journal rules', () => {
    const bad = structuredClone(profile) as unknown as Record<string, any>;
    bad.journal.achievements.push({ ...bad.journal.achievements[0] });
    expect(() => loadTrialProfile(bad)).toThrow(/duplicate achievement id/);
    const rules = structuredClone(journal); (rules.achievements as any[]).push({ ...rules.achievements[0] });
    expect(validateJournalRules(rules).join(' ')).toMatch(/duplicate achievement id/);
    expect(validateCelebrationRules({ celebrations: [...celebrations.celebrations, celebrations.celebrations[0]] }).length).toBeGreaterThan(0);
  });
  it('a Player handed ambiguous rules exposes no journal at all', () => {
    const rules = structuredClone(journal); (rules.achievements as any[]).push({ ...rules.achievements[0] });
    const h = setup({ journalRules: rules });
    expect(h.player.view().journal).toBeUndefined();
  });
});

describe('habitat blueprint discovery', () => {
  it('unlocks once when every unique tile of a theme is owned, never for a partial theme, and persists', () => {
    const tc = contentWithNine();
    const { habitat, tiles } = themeWith(tc, 9);
    const h = setup({ content: tc });
    const coll = h.state().collection;
    for (const defId of tiles.slice(0, 8)) coll.tiles.push({ id: 'ti_' + defId, defId, type: 'meadow', rarity: 'common', starter: false, placed: null });
    let v = h.player.view();
    let bp = v.journal!.blueprints.find((b) => b.habitatId === habitat)!;
    expect(bp).toMatchObject({ discovered: false, owned: 8, tiles: 9 });
    expect(v.journal!.stats.blueprints).toBe(0);
    // The last unique tile arrives through the real reward path (a capsule/gacha grant): the blueprint unlocks now.
    (h.player as unknown as { grantReward(r: unknown): void }).grantReward({ ok: true, kind: 'tile', defId: tiles[8], label: 'x', rarity: 'common' });
    v = h.player.view();
    bp = v.journal!.blueprints.find((b) => b.habitatId === habitat)!;
    expect(bp.discovered).toBe(true);
    expect(v.journal!.stats.blueprints).toBe(1);
    expect(v.journal!.entries.filter((e) => e.kind === 'blueprint')).toHaveLength(1);
    expect(v.journal!.achievements.find((a) => a.id === 'theme_blueprint')?.done).toBe(true);
    // Another copy of an already known tile never unlocks a second blueprint or a duplicate line.
    (h.player as unknown as { grantReward(r: unknown): void }).grantReward({ ok: true, kind: 'tile', defId: tiles[0], label: 'x', rarity: 'common' });
    v = h.player.view();
    expect(v.journal!.stats.blueprints).toBe(1);
    expect(v.journal!.entries.filter((e) => e.kind === 'blueprint')).toHaveLength(1);
    expect(h.state().journal!.counters.blueprints).toBe(1);
    // Persistence: additive save normalization keeps the discovery.
    const saved = parseSave(JSON.parse(JSON.stringify(h.state())))!;
    expect(saved.journal!.discoveries[habitat]).toBeGreaterThan(0);
    const h2 = setup({ state: saved, content: tc });
    expect(h2.player.view().journal!.stats.blueprints).toBe(1);
    expect(h2.player.view().journal!.entries.filter((e) => e.kind === 'blueprint')).toHaveLength(1);
  });
  it('an existing save already owning all nine tiles discovers the blueprint on its next trial boot', () => {
    const tc = contentWithNine();
    const { habitat, tiles } = themeWith(tc, 9);
    const state = newSave(0); state.points = 100; state.onboarding = 'done';
    for (const defId of tiles) state.collection.tiles.push({ id: 'ti_' + defId, defId, type: 'meadow', rarity: 'common', starter: false, placed: null });
    const h = setup({ state, content: tc });
    const bp = h.player.view().journal!.blueprints.find((b) => b.habitatId === habitat)!;
    expect(bp).toMatchObject({ discovered: true, owned: 9, tiles: 9 });
    // The real working content honestly reports two nine-tile authored themes; only some tiles have rewards bound today.
    const real = setup();
    const forest = real.player.view().journal!.blueprints.find((b) => b.habitatId === 'forest')!;
    const park = real.player.view().journal!.blueprints.find((b) => b.habitatId === 'park')!;
    expect(forest).toMatchObject({ tiles: 9, owned: 0, discovered: false });
    expect(park).toMatchObject({ tiles: 9, owned: 0, discovered: false });
  });
  it('real catalog requires all nine authored tiles per theme; owning every currently bound reward never unlocks early', () => {
    const state = newSave(0); state.points = 100; state.onboarding = 'done';
    const bound = Object.keys(content.collection.tileRewards);
    expect(bound).toHaveLength(9);
    for (const defId of bound) state.collection.tiles.push({ id: 'ti_' + defId, defId, type: 'meadow', rarity: 'common', starter: false, placed: null });
    const h = setup({ state });
    const bps = h.player.view().journal!.blueprints;
    expect(bps.map((b) => b.habitatId)).toEqual(['forest', 'park']);
    expect(bps.find((b) => b.habitatId === 'forest')).toMatchObject({ tiles: 9, owned: 6, discovered: false });
    expect(bps.find((b) => b.habitatId === 'park')).toMatchObject({ tiles: 9, owned: 3, discovered: false });
    expect(h.player.view().journal!.stats.blueprints).toBe(0);
    expect(h.player.view().journal!.achievements.find((a) => a.id === 'theme_blueprint')?.done).toBe(false);
    expect(h.player.view().journal!.entries.filter((e) => e.kind === 'blueprint')).toHaveLength(0);
    // The three authored tiles not yet bound in Forest and six in Park are required, distinct, and catalog-authored.
    expect(new Set(h.player.view().journal!.blueprints.flatMap((b) => [...(blueprintThemes(content.collection).find((t) => t.habitatId === b.habitatId)?.tiles ?? [])])).size).toBeGreaterThanOrEqual(18);
    expect(blueprintThemes(content.collection).every((t) => t.tiles.length === 9 && new Set(t.tiles).size === 9)).toBe(true);
  });
});

describe('rendered-scene snapshot memories', () => {
  it('keeps the actual captured frame, journals its line, and refuses when nothing is on screen', () => {
    const h = setup();
    expect(h.player.takeSnapshot()).toEqual({ ok: true });
    const v = h.player.view();
    expect(v.journal!.snapshots).toHaveLength(1);
    expect(v.journal!.snapshots[0]).toMatchObject({ image: IMG, auto: false, favorite: false, caption: 'A moment in the garden', width: 560, height: 420 });
    const entry = v.journal!.entries.find((e) => e.kind === 'snapshot')!;
    expect(entry.snapshotId).toBe(v.journal!.snapshots[0].id);
    expect(h.captures()).toBe(1);
    const blind = setup({ capture: false });
    expect(blind.player.takeSnapshot()).toEqual({ ok: false, reason: 'blocked' });
    expect(blind.player.view().journal!.snapshots).toHaveLength(0);
  });
  it('bounds the manual album without silent loss, and letting a picture go keeps the memory text', () => {
    const h = setup();
    for (let i = 0; i < journal.album!.manualLimit; i++) expect(h.player.takeSnapshot('Moment ' + i)).toEqual({ ok: true });
    const before = h.player.view().journal!.entries.length;
    expect(h.player.takeSnapshot('One too many')).toEqual({ ok: false, reason: 'full' });
    expect(h.player.view().journal!.entries.length).toBe(before);
    const first = h.player.view().journal!.snapshots[0];
    expect(h.player.removeSnapshot(first.id)).toEqual({ ok: true });
    const v = h.player.view();
    expect(v.journal!.snapshots).toHaveLength(journal.album!.manualLimit - 1);
    expect(v.journal!.snapshots.some((s) => s.id === first.id)).toBe(false);
    expect(v.journal!.entries.some((e) => e.kind === 'snapshot' && e.snapshotId === first.id)).toBe(true); // text stays
    expect(h.player.takeSnapshot('Room again')).toEqual({ ok: true });
  });
  it('automatic snapshots are off by default, opt-in only, bounded, and never evict favourites', () => {
    const h = setup();
    addCreature(h.state(), 'pip', true); // starter entitlement is one slot in trial progression: make it earnable below via legacy-less setup
    let t = 1_000_000; const off = setup({ noProgression: true, now: () => t }); addCreature(off.state(), 'pip', true); off.state().points = 100000;
    expect(off.player.celebrate('picnic')).toEqual({ ok: true });
    expect(off.player.view().journal!.snapshots).toHaveLength(0);
    off.player.setSetting('autoSnapshots', true);
    expect(off.player.view().settings.autoSnapshots).toBe(true);
    t += 76_000;
    expect(off.player.celebrate('garden_party')).toEqual({ ok: true });
    expect(off.player.view().journal!.snapshots.filter((s) => s.auto)).toHaveLength(1);
    // Pure album rule: with autoLimit 1, a new auto snapshot evicts the oldest non-favourite auto image; a favourite is protected.
    const rules = structuredClone(journal); (rules as { album?: unknown }).album = { manualLimit: 2, autoLimit: 1, maxImageChars: 150000 };
    const st = newJournalState();
    const a = addSnapshot(st, rules, { id: 'a1', at: 1, caption: 'one', image: IMG, auto: true }); expect(a.ok).toBe(true);
    const b = addSnapshot(st, rules, { id: 'a2', at: 2, caption: 'two', image: IMG, auto: true }); expect(b.ok).toBe(true); expect(b.removed).toEqual(['a1']);
    const entryA2 = st.entries.find((e) => e.snapshotId === 'a2')!; expect(toggleFavorite(st, entryA2.seq)).toBe(true);
    expect(st.snapshots.find((s) => s.id === 'a2')!.favorite).toBe(true);
    const c = addSnapshot(st, rules, { id: 'a3', at: 3, caption: 'three', image: IMG, auto: true }); expect(c).toMatchObject({ ok: false, reason: 'full' });
    expect(st.snapshots.map((s) => s.id)).toEqual(['a2']);
    // Removing the image keeps its memory line; tampered / foreign image data never enters the album.
    expect(addSnapshot(st, rules, { id: 'x', at: 4, caption: 'bad', image: 'data:text/html;base64,PHNjcmlwdD4=', auto: false })).toMatchObject({ ok: false, reason: 'invalid' });
    expect(normalizeJournalState({ snapshots: [{ id: 'evil', at: 1, image: 'javascript:alert(1)', auto: true }] }).snapshots).toEqual([]);
  });
  it('restored albums obey the active profile limits (favourites first), and duplicate journal sequence numbers are repaired', () => {
    const rules = structuredClone(journal); (rules as { album?: unknown }).album = { manualLimit: 1, autoLimit: 1, maxImageChars: 2000 };
    const st = newJournalState();
    st.entries.push({ seq: 1, at: 10, kind: 'snapshot', text: 'first', snapshotId: 'm1' }, { seq: 1, at: 11, kind: 'snapshot', text: 'second', snapshotId: 'm2' });
    st.snapshots.push(
      { id: 'm1', at: 1, caption: 'one', image: IMG, auto: false, favorite: false },
      { id: 'm2', at: 2, caption: 'two', image: IMG, auto: false, favorite: false },
      { id: 'm3', at: 3, caption: 'three', image: IMG, auto: false, favorite: true },
      { id: 'big', at: 4, caption: 'big', image: IMG + 'A'.repeat(2500), auto: false, favorite: false },
      { id: 'a1', at: 5, caption: 'auto one', image: IMG, auto: true, favorite: false },
      { id: 'a2', at: 6, caption: 'auto two', image: IMG, auto: true, favorite: false },
    );
    const state = newSave(0); state.journal = st;
    const h = setup({ state, journalRules: rules });
    const v = h.player.view().journal!;
    expect(v.snapshots.map((s) => s.id).sort()).toEqual(['a2', 'm3']); // favourite manual + newest auto only; oversized image dropped
    expect(v.snapshots.every((s) => s.image.length <= 2000)).toBe(true);
    const seqs = v.entries.map((e) => e.seq); expect(new Set(seqs).size).toBe(seqs.length);
    const norm = normalizeJournalState({ entries: [{ seq: 1, at: 1, kind: 'moment', text: 'a' }, { seq: 1, at: 2, kind: 'moment', text: 'b' }] });
    expect(norm.entries.map((e) => e.seq)).toEqual([1, 2]); expect(norm.nextSeq).toBeGreaterThan(2);
  });
});

describe('honest offline textual memories', () => {
  it('notes only what the reconciliation really simulated: the real span, awake earners and dew', () => {
    const state = newSave(0); state.points = 0; state.onboarding = 'done'; state.collection.tiles = content.scene.tiles.map((t, i) => ({ id: `t${i}`, defId: `starter:${t.type}`, type: t.type, rarity: 'common', starter: true, origin: { col: t.x, row: t.z, level: t.level, rot: t.rot }, placed: { col: t.x, row: t.z, level: t.level } }));
    addCreature(state, 'mossy', true); addCreature(state, 'sleepy', false); addCreature(state, 'pip', false); // only the awake monster earns
    const h = setup({ state });
    h.player.noteOffline(240, 3 * 3600 + 25 * 60);
    const v = h.player.view();
    const entry = v.journal!.entries.find((e) => e.kind === 'offline')!;
    expect(entry.text).toContain('While you were away for 3 h 25 min');
    expect(entry.text).toContain('Mossy');
    expect(entry.text).not.toContain('Pip'); // Pip is awake but beyond the usable spots: not an earner, so not credited with gathering
    expect(entry.text).not.toContain('Sleepy');
    expect(entry.text).toContain('240 dew');
    expect(h.state().journal!.counters.offlineReturns).toBe(1);
    expect(h.player.view().offline).toEqual({ points: 240, seconds: 12300 });
    h.player.ackOffline();
    expect(h.player.view().offline).toBeNull();
    // Zero dew or sub-minute gaps never invent a story.
    const before = h.state().journal!.entries.length;
    h.player.noteOffline(0, 5000); h.player.noteOffline(12, 30);
    expect(h.state().journal!.entries.length).toBe(before);
    // Persistence through the save normalizer.
    const saved = parseSave(JSON.parse(JSON.stringify(h.state())))!;
    expect(saved.journal!.entries.some((e) => e.kind === 'offline')).toBe(true);
  });
  it('formats spans honestly and ignores impossible input', () => {
    expect(formatAway(90)).toBe('1 min');
    expect(formatAway(3600)).toBe('1 h');
    expect(formatAway(90000)).toBe('1 day 1 h');
    const st = newJournalState();
    expect(applyOffline(st, journal, { at: 10, seconds: 3600, points: 0, friends: ['A'] }).entries).toEqual([]);
    expect(applyOffline(st, journal, { at: 10, seconds: 20, points: 5, friends: ['A'] }).entries).toEqual([]);
  });
});

describe('authoritative capacity reconciliation: every nine placed tiles support three active monsters', () => {
  it('a legacy over-capacity roster keeps every friend; excess awake monsters are recalled at load and only active monsters make dew and bonds', () => {
    const state = newSave(0); state.points = 100000; state.onboarding = 'done';
    state.collection.tiles = content.scene.tiles.map((t, i) => ({ id: `t${i}`, defId: `starter:${t.type}`, type: t.type, rarity: 'common', starter: true, origin: { col: t.x, row: t.z, level: t.level, rot: t.rot }, placed: { col: t.x, row: t.z, level: t.level } }));
    for (const id of ['a', 'b', 'c', 'd', 'e']) addCreature(state, id, true);
    let now = 2_000_000; const h = setup({ state, now: () => now });
    let v = h.player.view();
    expect(v.creatures).toHaveLength(5); // nothing is removed or destroyed
    expect(v.capacity).toMatchObject({ occupiedLandSlots: 9, maxActiveMonsters: 3, activeMonsters: 3 });
    expect(h.player.capacityRepairAtBoot).toEqual({ rested: ['d', 'e'], capacity: 3 }); // deterministic: roster order
    expect(v.creatures.map((c) => c.active)).toEqual([true, true, true, false, false]);
    expect(v.creatures.map((c) => c.earning)).toEqual([true, true, true, false, false]);
    expect(v.capacity.earning).toBe(3); expect(v.capacity.active).toBe(3);
    expect(h.player.passiveRatePerMinute()).toBe(v.ratePerMinute);
    expect(h.player.reconcileCapacity()).toEqual([]); // idempotent
    // Resting friends gain no bond points and cannot meet.
    h.player.noteMoment('a', 'tickle'); h.player.noteMoment('d', 'tickle');
    expect(h.state().journal!.bonds.a?.points ?? 0).toBeGreaterThan(0);
    expect(h.state().journal!.bonds.d?.points ?? 0).toBe(0);
    expect(h.player.noteFriendMeeting('a', 'd')).toBe(false);
    // Obsolete permanent awake-spot offers are retired; land ownership never increases monster capacity.
    expect(h.player.setActive('d', true)).toEqual({ ok: false, reason: 'full' });
    expect(h.player.buy('slot:2')).toEqual({ ok: false, reason: 'locked' });
    expect(h.player.buy('capacity:1')).toEqual({ ok: true });
    expect(h.player.view().capacity).toMatchObject({ unlockedLandSlots: 18, occupiedLandSlots: 9, maxActiveMonsters: 3, activeMonsters: 3 });
    // Resting an active monster frees its slot for a chosen resting friend.
    expect(h.player.setActive('a', false)).toEqual({ ok: true });
    expect(h.player.setActive('d', true)).toEqual({ ok: true });
    v = h.player.view();
    expect(v.creatures.map((c) => c.earning)).toEqual([false, true, true, true, false]);
    expect(h.player.passiveRatePerMinute()).toBe(v.ratePerMinute);
    // Journal ticks only advance the earners' shared-awake minutes (15 minutes make one bond point at the trial pacing).
    for (let i = 0; i < 200; i++) { now += 5000; h.player.tick(); }
    expect(h.state().journal!.bonds.b!.points).toBeGreaterThan(0);
    expect(h.state().journal!.bonds.c!.points).toBeGreaterThan(0);
    expect(h.state().journal!.bonds.d!.points).toBeGreaterThan(0);
    expect(h.state().journal!.bonds.e?.points ?? 0).toBe(0);
  });
  it('celebration guests and gifts are limited to earners too', () => {
    const state = newSave(0); state.points = 100000; state.onboarding = 'done';
    state.collection.tiles = content.scene.tiles.map((t, i) => ({ id: `t${i}`, defId: `starter:${t.type}`, type: t.type, rarity: 'common', starter: true, origin: { col: t.x, row: t.z, level: t.level, rot: t.rot }, placed: { col: t.x, row: t.z, level: t.level } }));
    for (const id of ['a', 'b', 'c']) addCreature(state, id, true);
    const h = setup({ state });
    expect(h.player.celebrate('picnic')).toEqual({ ok: true });
    expect(h.state().journal!.bonds.a!.points).toBeGreaterThan(0);
    expect(h.state().journal!.bonds.b?.points ?? 0).toBeGreaterThan(0);
    expect(h.fx[0].guests).toEqual(['a', 'b', 'c']);
  });
});

describe('bounded, persistent friendship state', () => {
  it('remembers whole friend-pairs only up to the rule bound, survives reload, and keeps deepening existing pairs', () => {
    const rules = structuredClone(journal); (rules as { friendship?: unknown }).friendship = { ...rules.friendship!, maxPairs: 2 };
    const state = newSave(0); state.points = 100000; state.onboarding = 'done';
    state.collection.tiles = content.scene.tiles.map((t, i) => ({ id: `t${i}`, defId: `starter:${t.type}`, type: t.type, rarity: 'common', starter: true, origin: { col: t.x, row: t.z, level: t.level, rot: t.rot }, placed: { col: t.x, row: t.z, level: t.level } }));
    for (const id of ['a', 'b', 'c']) addCreature(state, id, true);
    let now = 5_000_000; const h = setup({ state, journalRules: rules, now: () => now });
    expect(h.player.view().capacity).toMatchObject({ occupiedLandSlots: 9, maxActiveMonsters: 3, activeMonsters: 3 });
    // Nine placed starter tiles already support three active monsters; no permanent spot purchase is needed.
    expect(h.player.buy('slot:2')).toEqual({ ok: false, reason: 'locked' });
    expect(h.player.noteFriendMeeting('a', 'b')).toBe(true); now += 301_000;
    expect(h.player.noteFriendMeeting('a', 'c')).toBe(true); now += 301_000;
    expect(h.player.noteFriendMeeting('b', 'c')).toBe(false); // the third pair would exceed maxPairs: refused before any state change
    expect(Object.keys(h.state().journal!.counters).filter((k) => k.startsWith('pair:')).sort()).toEqual(['pair:a|b', 'pair:a|c']);
    expect(h.state().journal!.counters.meetings).toBe(2);
    const meetingsAB = h.state().journal!.counters['pair:a|b'];
    // Reload over the same saved bytes: the remembered friendships persist, the bound still holds.
    const reloaded = parseSave(JSON.parse(JSON.stringify(h.state())))!;
    const h2 = setup({ state: reloaded, journalRules: rules, now: () => now });
    now += 301_000;
    expect(h2.player.noteFriendMeeting('b', 'a')).toBe(true); // swapped argument order is the same pair and its cooldown/record
    expect(h2.state().journal!.counters['pair:a|b']).toBe(meetingsAB + 1);
    expect(h2.state().journal!.counters['pair:b|c']).toBeUndefined();
    expect(h2.player.view().journal!.bonds.find((b) => b.creatureId === 'a')!.companions?.length).toBe(2);
  });
  it('normalization prunes oversized pair tables and keeps every count finite, non-negative and safe', () => {
    const counters: Record<string, number> = {}; for (let i = 0; i < 40; i++) counters[`pair:p${String(i).padStart(2, '0')}|q`] = i + 1;
    counters['__proto__'] = 9; counters.moments = 3;
    const st = normalizeJournalState({ counters, bonds: { ['__proto__']: { points: 5 } } });
    expect(Object.keys(st.counters).filter((k) => k.startsWith('pair:')).length).toBeLessThanOrEqual(512);
    expect(st.counters.moments).toBe(3);
    expect(Object.hasOwn(st.counters, '__proto__')).toBe(false);
    const many: Record<string, number> = {}; for (let i = 0; i < 600; i++) many[`pair:x${i}|y`] = i + 1;
    const st2 = normalizeJournalState({ counters: many });
    expect(Object.keys(st2.counters).filter((k) => k.startsWith('pair:')).length).toBe(512);
    // The highest-meeting pairs survive pruning.
    expect(st2.counters['pair:x599|y']).toBe(600); expect(st2.counters['pair:x0|y']).toBeUndefined();
    expect(pruneFriendPairs(st2, 10)).toBe(502);
    expect(Object.keys(st2.counters).length).toBe(10);
  });
});

describe('durable celebration timing and recovery', () => {
  it('persists the running gathering, refuses a second one across reload, and rolls back on storage failure', () => {
    let now = 9_000_000; const state = newSave(0); state.points = 100000; state.onboarding = 'done';
    state.collection.tiles = content.scene.tiles.map((t, i) => ({ id: `t${i}`, defId: `starter:${t.type}`, type: t.type, rarity: 'common', starter: true, origin: { col: t.x, row: t.z, level: t.level, rot: t.rot }, placed: { col: t.x, row: t.z, level: t.level } }));
    addCreature(state, 'a', true);
    const h = setup({ state, now: () => now });
    const pointsBefore = h.state().points;
    expect(h.player.celebrate('picnic')).toEqual({ ok: true });
    const saved = JSON.parse(JSON.stringify(h.state()));
    expect(saved.activeCelebration).toMatchObject({ id: 'picnic', startedAt: now, until: now + 75 * 1000 });
    expect(saved.points).toBe(pointsBefore - 1500);
    expect(h.fx).toHaveLength(1); expect(h.fx[0].seconds).toBe(75);
    // Restart the app 10 s later over the same save: the gathering is still under way, busy is enforced and no second fee is taken.
    now += 10_000;
    const restarted = parseSave(JSON.parse(JSON.stringify(saved)))!; const h2 = setup({ state: restarted, now: () => now });
    expect(h2.player.view().celebrations!.find((c) => c.id === 'picnic')!.block).toBe('busy');
    expect(h2.player.celebrate('picnic')).toEqual({ ok: false, reason: 'busy' });
    expect(h2.player.celebrate('garden_party')).toEqual({ ok: false, reason: 'busy' });
    expect(h2.state().points).toBe(pointsBefore - 1500);
    expect(h2.fx).toHaveLength(0); // nothing plays until the first live tick after the reload
    h2.player.tick();
    expect(h2.fx).toHaveLength(1); expect(h2.fx[0].seconds).toBeCloseTo(65, 1);
    h2.player.tick(); expect(h2.fx).toHaveLength(1); // resumed exactly once
    now += 66_000; h2.player.tick();
    expect(h2.state().activeCelebration).toBeUndefined(); // ended and cleared
    expect(h2.player.view().celebrations!.find((c) => c.id === 'picnic')!.block).toBeNull();
    // A failed durable commit rolls the whole gathering back: no busy state, no fee, no journal line, no effect.
    const h3 = setup({ now: () => now }); addCreature(h3.state(), 'a', true); h3.state().points = 50000;
    h3.player.setCommitHook(() => ({ ok: false, error: 'disk full' }));
    const before = h3.state().points; const entriesBefore = h3.state().journal?.entries.length ?? 0;
    expect(h3.player.celebrate('picnic')).toEqual({ ok: false, reason: 'storage' });
    expect(h3.state().points).toBe(before); expect(h3.state().activeCelebration).toBeUndefined();
    expect(h3.state().journal?.entries.length ?? 0).toBe(entriesBefore); expect(h3.fx).toHaveLength(0);
    expect(h3.player.view().celebrations!.find((c) => c.id === 'picnic')!.block).toBeNull();
    // Replay of a committed opId never charges or plays a second time.
    h3.player.setCommitHook(() => ({ ok: true }));
    expect(h3.player.celebrate('picnic', 'party-op-1')).toEqual({ ok: true }); expect(h3.fx).toHaveLength(1);
    const afterFirst = h3.state().points; now += 1000;
    expect(h3.player.celebrate('picnic', 'party-op-1')).toEqual({ ok: true });
    expect(h3.fx).toHaveLength(1); expect(h3.state().points).toBe(afterFirst);
  });
  it('normalizes persisted celebration timing safely; tampered timing can never extend a rule and corrupt data is dropped alone', () => {
    expect(normalizeActiveCelebration(null)).toBeUndefined();
    expect(normalizeActiveCelebration({ id: 'picnic', startedAt: 100, until: 50, guests: [] })).toBeUndefined();
    expect(normalizeActiveCelebration({ id: '__proto__', startedAt: 1, until: 2, guests: [] })).toBeUndefined();
    expect(normalizeActiveCelebration({ id: 'picnic', startedAt: 100, until: 2000, guests: ['a', 'a', 3, 'b'] })).toEqual({ id: 'picnic', startedAt: 100, until: 2000, guests: ['a', 'b'] });
    let now = 10_000; const base = setup({ now: () => now }); addCreature(base.state(), 'a', true); base.state().points = 100000;
    expect(base.player.celebrate('picnic')).toEqual({ ok: true });
    base.state().activeCelebration!.until = now + 999_999_999; // tampered, far beyond the rule
    const raw = JSON.parse(JSON.stringify(base.state())); raw.activeCelebration = { ...raw.activeCelebration, until: now + 999_999_999 };
    const h2 = setup({ state: parseSave(raw)!, now: () => now });
    h2.player.tick(); expect(h2.fx[0].seconds).toBeLessThanOrEqual(75);
    raw.activeCelebration = { id: 42 }; const kept = parseSave(raw)!;
    expect(kept.activeCelebration).toBeUndefined(); expect(kept.journal).toBeDefined(); expect(kept.creatures).toHaveLength(1);
    // A record claiming to start far in the future (tampered save) is dropped on boot instead of locking busy forever.
    raw.activeCelebration = { id: 'picnic', startedAt: now + 9_000_000, until: now + 9_000_000 + 75_000, guests: ['a'] };
    const future = setup({ state: parseSave(raw)!, now: () => now });
    expect(future.state().activeCelebration).toBeUndefined();
    expect(future.player.view().celebrations!.find((c) => c.id === 'picnic')!.block).toBeNull();
    // Planned tiles that the catalog does not offer yet never block a blueprint requirement.
    const planned = structuredClone(content); (planned.collection.tileRewards as Record<string, unknown>)['forest_future'] = { label: 'Future tile', rarity: 'common', habitat: 'forest', tile: 'meadow', status: 'planned' };
    expect(blueprintThemes(planned.collection).find((t) => t.habitatId === 'forest')!.tiles).toHaveLength(9);
    expect(blueprintThemes(content.collection).find((t) => t.habitatId === 'park')!.tiles).toHaveLength(9);
  });
});

describe('safe retirement of legacy gacha and colour reroll in the trial profile', () => {
  it('trial profile retires legacy eggs, capsule sales and colour rerolls from the shop and commands, but the shipping profile is untouched', () => {
    expect(retired).toBe(true);
    const h = setup({ retire: retired, gacha: true });
    const v = h.player.view();
    const keys = v.shop.map((s) => s.key);
    expect(keys.some((k) => k.startsWith('egg:'))).toBe(false);
    expect(keys.some((k) => k.startsWith('color:'))).toBe(false);
    expect(keys.some((k) => k.startsWith('capsule:'))).toBe(false);
    expect(keys.some((k) => k.startsWith('slot:'))).toBe(false); // permanent awake-spot offers are retired in every profile
    expect(keys).toContain('capacity:1'); // approved land expansion remains available
    expect(v.gacha?.machines.length).toBeGreaterThan(0); // the three Wishes machines remain the one random acquisition model
    addCreature(h.state(), 'oldfriend', false);
    const before = h.state().points;
    for (const key of ['egg:meadow_egg', 'egg:gilded_egg', `color:oldfriend`, 'capsule:habitat', 'capsule:style']) expect(h.player.buy(key)).toEqual({ ok: false, reason: 'locked' });
    expect(h.state().points).toBe(before);
    expect(h.state().incubator.eggs).toHaveLength(0);
  });
  it('preserves owned legacy eggs, hatched creatures and rolled colours: nothing is destroyed by retirement', () => {
    let now = 50_000_000; const state = newSave(0); state.points = 1000; state.onboarding = 'done'; state.collection.tiles = content.scene.tiles.map((t, i) => ({ id: `t${i}`, defId: `starter:${t.type}`, type: t.type, rarity: 'common', starter: true, origin: { col: t.x, row: t.z, level: t.level, rot: t.rot }, placed: { col: t.x, row: t.z, level: t.level } }));
    state.recolored = ['rolled-1'];
    state.creatures.push({ id: 'rolled-1', species: 'curlet', variant: 'CUR-002', rarity: 'common', name: 'Peach', spawnTile: '', isNew: false, active: true, skinId: null });
    state.incubator.eggs.push({ slot: 0, eggId: 'meadow_egg', boughtAt: now - 1000, hatchMs: 1000 }); // already ready before retirement
    const raw = JSON.parse(JSON.stringify(state));
    const h = setup({ state: parseSave(raw)!, retire: true, now: () => now });
    expect(h.player.view().creatures.find((c) => c.id === 'rolled-1')?.variant).toBe('CUR-002');
    expect(h.state().recolored).toEqual(['rolled-1']);
    expect(h.player.view().eggs.some((e) => e.eggId === 'meadow_egg' && e.ready)).toBe(true); // still visible and ready to hatch
    expect(h.player.hatch(0)).toEqual({ ok: true });
    expect(h.player.view().creatures).toHaveLength(2);
    expect(h.state().creatures.find((c) => c.id === 'rolled-1')?.variant).toBe('CUR-002');
    expect(parseSave(JSON.parse(JSON.stringify(h.state())))!.recolored).toEqual(['rolled-1']);
  });
  it('a runtime without the trial retirement flag keeps its legacy shop exactly as before', () => {
    const h = setup({ retire: false });
    const keys = h.player.view().shop.map((s) => s.key);
    expect(keys.some((k) => k.startsWith('egg:'))).toBe(true);
  });
});

describe('Desktop Companion presentation preset', () => {
  it('is a presentation property of the same Player/save: default diorama, switchable, persisted, and never touches economy state', () => {
    const h = setup(); addCreature(h.state(), 'mossy', true);
    expect(h.player.view().settings.presentation).toBe('diorama');
    const points = h.state().points, rate = h.player.view().ratePerMinute;
    h.player.setSetting('presentation', 'companion');
    expect(h.player.view().settings.presentation).toBe('companion');
    expect(h.presentations).toEqual(['companion']);
    expect(h.state().points).toBe(points); expect(h.player.view().ratePerMinute).toBe(rate);
    const saved = parseSave(JSON.parse(JSON.stringify(h.state())))!;
    expect(saved.presentation).toBe('companion');
    const h2 = setup({ state: saved });
    expect(h2.player.view().settings.presentation).toBe('companion');
    h2.player.setSetting('presentation', 'diorama');
    expect(h2.player.view().settings.presentation).toBe('diorama');
    expect(h2.presentations).toEqual(['diorama']);
    expect(parseSave(JSON.parse(JSON.stringify(h2.state())))!.presentation).toBeUndefined();
  });
});

describe('Studio fake API parity for the trial profile', () => {
  it('trial:true mirrors the real Player surfaces: machines, plots, journal album, celebrations and retired legacy shop', () => {
    let now = 1_000_000; const api = createFakeApi(content, { trial: true, now: () => now, seed: 5 });
    const v = api.view();
    expect(v.gacha?.machines.map((m) => m.id).sort()).toEqual(['creature', 'habitat', 'style']);
    expect(v.capacity).toMatchObject({ unlockedLandSlots: 9, occupiedLandSlots: 9, maxActiveMonsters: 3, activeMonsters: 1 });
    expect(v.journal?.blueprints.length).toBeGreaterThan(0);
    expect(v.journal?.snapshots).toEqual([]);
    expect(v.celebrations).toHaveLength(7);
    expect(v.shop.some((s) => s.key.startsWith('egg:') || s.key.startsWith('color:') || s.key.startsWith('capsule:'))).toBe(false);
    expect(typeof api.celebrate).toBe('function'); expect(typeof api.takeSnapshot).toBe('function'); expect(typeof api.toggleFavorite).toBe('function');
    expect(api.takeSnapshot!('Studio preview')).toEqual({ ok: true });
    expect(api.view().journal!.snapshots).toHaveLength(1);
    expect(api.celebrate!('picnic')).toEqual({ ok: true });
    expect(api.view().journal!.entries.some((e) => e.kind === 'event')).toBe(true);
    api.stageOffline(120, 7200);
    expect(api.view().offline).toEqual({ points: 120, seconds: 7200 });
    expect(api.view().journal!.entries.some((e) => e.kind === 'offline')).toBe(true);
    api.ackOffline(); expect(api.view().offline).toBeNull();
    now += 5000; api.celebrate!('picnic'); // still busy from the first durable gathering
    expect(api.view().celebrations!.find((c) => c.id === 'picnic')!.block).toBe('busy');
    const before = api.view().points; api.advance(60); expect(api.view().points).toBeGreaterThan(before);
  });
});
