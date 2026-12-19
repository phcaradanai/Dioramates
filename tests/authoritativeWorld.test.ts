/**
 * Authoritative DIORAMATES world correction (2026-12-19).
 *
 * Land ownership, tile inventory, tile placement and monster capacity are independent:
 *   maxActiveMonsters = floor(placedValidTiles / 9) * 3
 * Purchased land never creates monsters; owned unplaced tiles never count; every nine currently placed valid tiles
 * support three active monsters, regardless of theme, rarity or arrangement. Removal recalls excess monsters
 * immediately (nobody deleted) and keeps purchased land unlocked; replacement is one atomic same-slot swap.
 */
import { describe, expect, it } from 'vitest';
import { capacityProgress, maxActiveMonsters, restOverflow, type CapacityRule } from '../src/core/capacity.ts';
import { landRules, nextLandOffer, normalizeLandTier, unlockedLandSlots } from '../src/core/land.ts';
import { Ledger, newSave, parseSave, type SaveState, type SavedCreature } from '../src/core/economy.ts';
import type { PlayerEvent } from '../src/core/playerApi.ts';
import type { TilePlacementT } from '../src/core/schema.ts';
import { Rng } from '../src/core/rng.ts';
import { applyTrialIncome, buildTrialGachaConfig, loadTrialProfile } from '../src/core/trialProfile.ts';
import { GamePlayer, type PlayerWorldHost } from '../src/world/player.ts';
import { loadContent } from './helpers.ts';

const profile = loadTrialProfile();
const content = applyTrialIncome(loadContent(), profile);
const gacha = buildTrialGachaConfig(content, profile);
const RULE = content.collection.habitatCapacity as CapacityRule;

function creature(id: string, active = false, patch: Partial<SavedCreature> = {}): SavedCreature {
  return { id, species: 'curlet', variant: 'CUR-001', rarity: 'rare', name: `Monster ${id}`, spawnTile: 't', isNew: false, active, skinId: null, ...patch };
}

function setup(opts: { state?: SaveState; dew?: number; rejectHost?: () => boolean; seed?: number } = {}) {
  const initial = opts.state ?? newSave(0);
  if (!opts.state) { initial.points = opts.dew ?? 1_000_000; initial.lifetime = initial.points; initial.onboarding = 'done'; }
  const ledger = new Ledger(content.economy, initial);
  let now = 1_000_000;
  let rebuilds = 0;
  const scenes: number[] = [];
  let reject = opts.rejectHost ?? (() => false);
  const host: PlayerWorldHost = {
    content, ledger, agents: [],
    rebuildCreatures: () => { rebuilds++; },
    applyPlayerScene: (tiles: readonly TilePlacementT[]) => { scenes.push(tiles.length); },
    acceptsPlayerScene: () => (reject() ? { ok: false, reason: 'blocked' } : { ok: true }),
    setCreatureVariant: () => {}, setQuality: () => {},
  };
  const player = new GamePlayer({ world: host, now: () => now, rng: new Rng(opts.seed ?? 17), gacha });
  const events: PlayerEvent[] = [];
  player.on((e) => events.push(e));
  return {
    ledger, player, events,
    get state() { return ledger.state; },
    rebuilds: () => rebuilds,
    scenes: () => scenes,
    setReject(fn: () => boolean) { reject = fn; },
    advance: (ms: number) => { now += ms; },
  };
}

type H = ReturnType<typeof setup>;
const tileType = Object.keys(content.tiles.types)[0]!;
function giveTiles(h: H, n: number, type = tileType, rarity = 'common'): string[] {
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    const id = `owned-tile-${h.state.collection.tiles.length}`;
    h.state.collection.tiles.push({ id, defId: 'test', type, rarity, starter: false, placed: null });
    ids.push(id);
  }
  return ids;
}
function place(h: H, ids: string[]): void {
  for (const id of ids) {
    const cell = h.player.placementCells(id)[0];
    if (!cell) throw new Error(`no legal unlocked land slot for ${id}`);
    const r = h.player.placeTile(id, cell.col, cell.row);
    if (!r.ok) throw new Error('place failed ' + JSON.stringify(r));
  }
}
function wake(h: H, n: number): string[] {
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    const c = creature(`c${h.state.creatures.length}`, false, { rarity: 'common', variant: 'CUR-001' });
    h.state.creatures.push(c);
    ids.push(c.id);
  }
  return ids;
}
const awake = (h: H) => h.state.creatures.filter((c) => c.active !== false).length;
const tick = (h: H) => h.player.tick();

describe('authoritative capacity formula (pure)', () => {
  it('implements the mandatory regression table from placed tiles only', () => {
    const rows: [number, number, number, number][] = [
      [9, 9, 9, 3], [9, 25, 9, 3], [12, 25, 9, 3], [12, 25, 12, 3],
      [18, 25, 17, 3], [18, 25, 18, 6], [27, 50, 26, 6], [27, 50, 27, 9],
    ];
    for (const [, , placed, expected] of rows) {
      expect(RULE).toMatchObject({ tilesPerHabitat: 9, creaturesPerHabitat: 3 });
      expect(maxActiveMonsters(placed, RULE)).toBe(expected);
    }
  });

  it('continues the formula beyond 54 tiles and grants no partial groups', () => {
    const cases: [number, number][] = [[0, 0], [1, 0], [8, 0], [9, 3], [10, 3], [17, 3], [18, 6], [26, 6], [27, 9], [35, 9], [36, 12], [44, 12], [45, 15], [53, 15], [54, 18], [62, 18], [63, 21], [90, 30]];
    for (const [placed, expected] of cases) expect(maxActiveMonsters(placed, RULE)).toBe(expected);
  });

  it('reports the next dynamic threshold and never caps capacity at purchased land', () => {
    expect(capacityProgress(9, RULE)).toEqual({ placedTiles: 9, capacity: 3, nextCapacity: 6, nextCapacityAt: 18, tilesRequiredForNext: 9 });
    expect(capacityProgress(17, RULE)).toMatchObject({ capacity: 3, nextCapacity: 6, nextCapacityAt: 18, tilesRequiredForNext: 1 });
    expect(capacityProgress(18, RULE)).toMatchObject({ capacity: 6, nextCapacity: 9, nextCapacityAt: 27, tilesRequiredForNext: 9 });
    expect(capacityProgress(36, RULE)).toMatchObject({ capacity: 12, nextCapacity: 15, nextCapacityAt: 45, tilesRequiredForNext: 9 });
    for (const bad of [NaN, -5, Infinity]) expect(maxActiveMonsters(bad, RULE)).toBe(0);
  });

  it('land slots and expansion tiers derive from content without a habitat-content hardcode', () => {
    const rules = landRules(content);
    expect(rules.tiers.map((t) => [t.tier, t.unlockedSlots, t.slotsAdded, t.cost])).toEqual([[0, 9, 9, 0], [1, 18, 9, 350], [2, 27, 9, 800], [3, 36, 9, 1600]]);
    expect(unlockedLandSlots(rules, 0)).toHaveLength(9);
    expect(new Set(unlockedLandSlots(rules, 0).map((s) => `${s.col},${s.row}`)).size).toBe(9);
    expect(unlockedLandSlots(rules, 0).map((s) => [s.col, s.row])).toEqual([[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]]);
    expect(unlockedLandSlots(rules, 1)).toHaveLength(18);
    expect(normalizeLandTier(rules, 99)).toBe(3);
    expect(nextLandOffer(rules, 0, 1000)).toMatchObject({ key: 'capacity:1', cost: 350, slotsAdded: 9, unlockedAfter: 18, affordable: true });
    expect(nextLandOffer(rules, 3, 1e9)).toBeNull();
    // Future expansion is data: a larger world grid with a new tier extends both slot catalog and purchase progression.
    const future = structuredClone(content);
    future.environment.world.capacity.grid = [9, 9] as [number, number];
    future.collection.capacities.push({ tiles: 45, creatures: 15, cost: 2400 } as never);
    const futureRules = landRules(future as never);
    expect(futureRules.tiers.at(-1)).toMatchObject({ tier: 4, unlockedSlots: 45, slotsAdded: 9, cost: 2400 });
    expect(unlockedLandSlots(futureRules, 4)).toHaveLength(45);
    expect(unlockedLandSlots(futureRules, 4).at(-1)).toMatchObject({ col: 5, row: 5 }); // fifth 3×3 region origin [3,3]
  });

  it('restOverflow recalls deterministic excess in roster order and is idempotent', () => {
    const roster = [creature('a', true), creature('b', true), creature('c', false), creature('d', true), creature('e', true), creature('f', true)];
    expect(restOverflow(roster, 3)).toEqual(['e', 'f']);
    expect(restOverflow(roster, 0)).toEqual(['a', 'b', 'd', 'e', 'f']);
    const recalled = roster.map((c) => (['e', 'f'].includes(c.id) ? { ...c, active: false } : c));
    expect(restOverflow(recalled, 3)).toEqual([]);
  });
});

describe('starting world and independent ownership', () => {
  it('a new player owns 9 unlocked, 9 occupied starter slots and reaches maximum active monsters 3', () => {
    const h = setup();
    const c = h.player.view().capacity;
    expect(c).toMatchObject({
      unlockedLandSlots: 9, occupiedLandSlots: 9, emptyLandSlots: 0, ownedTiles: 9, availableInventoryTiles: 0,
      activeMonsters: 0, maxActiveMonsters: 3, tilesPerCapacityGroup: 9, monstersPerCapacityGroup: 3,
      nextMonsterCapacity: 6, nextCapacityAt: 18, tilesRequiredForNextCapacity: 9, landTier: 0, maxLandTier: 3,
    });
    expect(c.nextExpansion).toMatchObject({ key: 'capacity:1', cost: 350, slotsAdded: 9, unlockedAfter: 18 });
    expect(h.player.view().placedTiles).toHaveLength(9);
    expect(h.player.view().shop.some((s) => s.key.startsWith('slot:'))).toBe(false); // no permanent monster-slot purchase
    const ids = wake(h, 4);
    expect(ids.map((id) => h.player.setActive(id, true).ok)).toEqual([true, true, true, false]);
    expect(awake(h)).toBe(3);
    expect(h.player.view().capacity).toMatchObject({ activeMonsters: 3, maxActiveMonsters: 3, earning: 3 });
    expect(h.player.passiveRatePerMinute()).toBeCloseTo(h.player.view().creatures.filter((c2) => c2.active).reduce((n, c2) => n + c2.ratePerMinute, 0), 9);
  });

  it('Gacha tile rewards enter inventory only: land, placed count, active monsters and capacity stay unchanged', () => {
    const h = setup();
    const ids = wake(h, 3);
    for (const id of ids) expect(h.player.setActive(id, true)).toEqual({ ok: true });
    const before = h.player.view();
    expect(before.capacity).toMatchObject({ unlockedLandSlots: 9, occupiedLandSlots: 9, emptyLandSlots: 0, availableInventoryTiles: 0, maxActiveMonsters: 3, activeMonsters: 3, landTier: 0 });
    const startingTiles = h.state.collection.tiles.length;
    let gained = 0;
    for (let attempt = 0; attempt < 80 && gained < 2; attempt++) {
      const ownedBefore = h.state.collection.tiles.length;
      const r = h.player.gacha!.draw('habitat', 'forest', undefined, false);
      expect(r.ok).toBe(true);
      if (h.state.collection.tiles.length > ownedBefore) gained += h.state.collection.tiles.length - ownedBefore;
    }
    expect(gained).toBeGreaterThanOrEqual(2);
    const after = h.player.view();
    expect(after.capacity).toMatchObject({
      tiles: before.capacity.tiles, creatures: before.capacity.creatures, placed: before.capacity.placed,
      ownedTiles: before.capacity.ownedTiles + gained, availableInventoryTiles: before.capacity.availableInventoryTiles + gained,
    });
    expect(after.capacity).toMatchObject({ unlockedLandSlots: 9, occupiedLandSlots: 9, emptyLandSlots: 0, availableInventoryTiles: gained, activeMonsters: 3, maxActiveMonsters: 3, landTier: 0 });
    expect(after.placedTiles).toHaveLength(9);
    expect(after.unplacedTiles).toHaveLength(gained);
    expect(h.state.collection.tiles).toHaveLength(startingTiles + gained);
    // New rewards are unplaced inventory instances: no tile inventory instance is simultaneously placed and available.
    const available = new Set(after.unplacedTiles.map((t) => t.id));
    for (const p of after.placedTiles) expect(available.has(p.id)).toBe(false);
    expect(after.shop.some((s) => s.key === 'capacity:1')).toBe(true); // land must still be purchased
  });

  it('purchasing empty land unlocks slots only; it never places tiles, increases capacity or revives recalled monsters', () => {
    const h = setup({ dew: 5000 });
    const start = h.state.points;
    expect(h.player.buy('capacity:2')).toEqual({ ok: false, reason: 'locked' });
    expect(h.state.points).toBe(start);
    expect(h.player.buy('capacity:1')).toEqual({ ok: true });
    expect(start - h.state.points).toBe(350);
    const c = h.player.view().capacity;
    expect(c).toMatchObject({ landTier: 1, unlockedLandSlots: 18, occupiedLandSlots: 9, emptyLandSlots: 9, availableInventoryTiles: 0, maxActiveMonsters: 3, activeMonsters: 0 });
    expect(h.player.view().placedTiles).toHaveLength(9);
    expect(h.player.buy('capacity:1')).toEqual({ ok: false, reason: 'owned' });
    expect(h.player.buy('slot:2')).toEqual({ ok: false, reason: 'locked' }); // retired: never charged
    expect(h.state.collection.slots).toBeUndefined();
  });

  it('placement rejects locked land and occupied land; only empty unlocked slots are offered', () => {
    // Eight occupied starter slots, one empty unlocked slot in the starting 3×3 area.
    const s = newSave(0); s.points = 1000; s.onboarding = 'done';
    s.creatures.push(creature('starter', true));
    const corner = content.scene.tiles.find((t) => t.id === 'meadow_west')!;
    s.collection.tiles.push({ id: corner.id, defId: `starter:${corner.type}`, type: corner.type, rarity: 'common', starter: true, origin: { col: corner.x, row: corner.z, level: corner.level, rot: corner.rot }, placed: null });
    const h = setup({ state: s });
    expect(h.player.view().capacity).toMatchObject({ unlockedLandSlots: 9, occupiedLandSlots: 8, emptyLandSlots: 1, availableInventoryTiles: 1, maxActiveMonsters: 0, activeMonsters: 0 });
    // An active monster on eight placed tiles is recalled on boot: capacity is zero below nine placed tiles.
    expect(awake(h)).toBe(0);
    const inventoryId = h.player.view().unplacedTiles.find((t) => t.id === corner.id)!.id;
    expect(h.player.placementCells(inventoryId)).toEqual([{ col: corner.x, row: corner.z }]);
    const core = () => JSON.stringify({ points: h.state.points, creatures: h.state.creatures, collection: h.state.collection });
    const before = core();
    expect(h.player.placeTile(inventoryId, 3, 0)).toEqual({ ok: false, reason: 'blocked' }); // adjacent but locked land
    expect(h.player.placeTile(inventoryId, -1, 0)).toEqual({ ok: false, reason: 'blocked' });
    expect(core()).toBe(before); // rejected transaction changed no tile, monster, land or currency
    expect(h.player.placeTile(inventoryId, 1, 0)).toEqual({ ok: false, reason: 'blocked' }); // occupied land
    expect(core()).toBe(before);
    // Replace is the only way into an occupied slot; placing directly never overwrites it.
    const occupied = h.state.collection.tiles.find((t) => t.placed?.col === 1 && t.placed?.row === 0)!;
    const occupiedBefore = { ...occupied.placed! };
    expect(h.player.replaceTile(occupied.id, inventoryId).ok).toBe(true);
    expect(occupied.placed).toBeNull(); // the existing tile returns to inventory
    expect(h.state.collection.tiles.find((t) => t.id === inventoryId)!.placed).toEqual(occupiedBefore);
    expect(h.player.view().capacity).toMatchObject({ occupiedLandSlots: 8, emptyLandSlots: 1, ownedTiles: 9, availableInventoryTiles: 1, maxActiveMonsters: 0 });
  });
});

describe('atomic tile replacement', () => {
  function world18() {
    const h = setup({ dew: 100_000 });
    expect(h.player.buy('capacity:1').ok).toBe(true);
    place(h, giveTiles(h, 9));
    const ids = wake(h, 6);
    for (const id of ids) expect(h.player.setActive(id, true)).toEqual({ ok: true });
    expect(h.player.view().capacity).toMatchObject({ unlockedLandSlots: 18, occupiedLandSlots: 18, emptyLandSlots: 0, maxActiveMonsters: 6, activeMonsters: 6 });
    return h;
  }

  it('swaps in one atomic transaction: count, active monsters and capacity unchanged; old tile returns to inventory', () => {
    const h = world18();
    const replacementIds = giveTiles(h, 1, tileType, 'rare');
    const replacementId = replacementIds[0]!;
    const target = h.state.collection.tiles.find((t) => t.placed && !t.starter && t.rarity === 'common')!;
    const targetSlot = { ...target.placed! };
    const targetId = target.id;
    const beforeOwned = h.state.collection.tiles.length;
    const beforePoints = h.state.points;
    const beforeCreatures = JSON.stringify(h.state.creatures);
    const beforeScenes = h.scenes().length;
    h.events.length = 0;
    const r = h.player.replaceTile(targetId, replacementId);
    expect(r).toEqual({ ok: true });
    const v = h.player.view();
    expect(v.capacity).toMatchObject({ unlockedLandSlots: 18, occupiedLandSlots: 18, emptyLandSlots: 0, ownedTiles: beforeOwned, availableInventoryTiles: 1, maxActiveMonsters: 6, activeMonsters: 6, earning: 6, landTier: 1 });
    expect(h.player.view().placedTiles).toHaveLength(18);
    expect(h.state.collection.tiles).toHaveLength(beforeOwned); // no duplicate, no deletion
    expect(h.state.points).toBe(beforePoints); // replacement never charges a land fee
    expect(h.state.collection.tier).toBe(1);
    const oldTile = h.state.collection.tiles.find((t) => t.id === targetId)!;
    const newTile = h.state.collection.tiles.find((t) => t.id === replacementId)!;
    expect(oldTile.placed).toBeNull(); // returned to inventory with rarity/identity preserved
    expect(oldTile.rarity).toBe('common');
    expect(newTile.placed).toEqual(targetSlot);
    expect(newTile.rarity).toBe('rare');
    expect(v.unplacedTiles.map((t) => t.id)).toContain(targetId);
    expect(v.placedTiles.map((t) => t.id)).toContain(replacementId);
    expect(v.unplacedTiles.map((t) => t.id)).not.toContain(replacementId);
    expect(JSON.stringify(h.state.creatures)).toBe(beforeCreatures); // no monster needlessly recalled
    expect(h.events.some((e) => e.type === 'capacity-rested')).toBe(false);
    expect(h.events.some((e) => e.type === 'tile-replaced')).toBe(true);
    expect(h.scenes().length).toBe(beforeScenes + 1); // one atomic scene application
    // Addressing the same land slot by coordinate performs the same validated swap.
    const next = giveTiles(h, 1)[0]!;
    expect(h.player.replaceTileAt(targetSlot.col, targetSlot.row, next)).toEqual({ ok: true });
    expect(h.state.collection.tiles.find((t) => t.id === replacementId)!.placed).toBeNull();
    expect(h.player.view().capacity).toMatchObject({ occupiedLandSlots: 18, maxActiveMonsters: 6, activeMonsters: 6 });
  });

  it('rejects invalid replacements without duplicating, deleting, charging or recalling anything', () => {
    const h = world18();
    const replacementId = giveTiles(h, 1)[0]!;
    const target = h.state.collection.tiles.find((t) => t.placed && !t.starter)!;
    const otherPlaced = h.state.collection.tiles.find((t) => t.placed && t.id !== target.id)!;
    const snapshot = JSON.stringify(h.state);
    const core = () => JSON.stringify({ points: h.state.points, lifetime: h.state.lifetime, creatures: h.state.creatures, collection: h.state.collection });
    const coreBefore = core();
    const points = h.state.points;
    expect(h.player.replaceTile('missing', replacementId)).toEqual({ ok: false, reason: 'unknown' });
    expect(h.player.replaceTile(target.id, 'missing')).toEqual({ ok: false, reason: 'unknown' });
    expect(h.player.replaceTile(target.id, otherPlaced.id)).toEqual({ ok: false, reason: 'locked' }); // replacement must be inventory
    expect(h.player.replaceTile(target.id, target.id)).toEqual({ ok: false, reason: 'owned' });
    h.setReject(() => true);
    expect(h.player.replaceTile(target.id, replacementId)).toEqual({ ok: false, reason: 'blocked' }); // host seam/validity gate
    h.setReject(() => false);
    expect(core()).toBe(coreBefore); // no tile duplicated/deleted/replaced and no monster recalled
    expect(h.state.points).toBe(points);
    expect(h.player.view().capacity).toMatchObject({ activeMonsters: 6, maxActiveMonsters: 6, occupiedLandSlots: 18 });
    // Commit-hook failure after execute rolls the whole swap back: neither tile is duplicated or lost.
    const beforeCommit = JSON.stringify(h.state);
    h.player.setCommitHook(() => ({ ok: false, error: 'disk full' }));
    expect(h.player.replaceTile(target.id, replacementId)).toEqual({ ok: false, reason: 'storage' });
    h.player.setCommitHook(null);
    expect(core()).toBe(coreBefore);
    expect(JSON.stringify(h.state)).toBe(beforeCommit); // commit failure rolls back even the receipt/transaction bookkeeping
    expect(h.player.replaceTile(target.id, replacementId)).toEqual({ ok: true });
  });

  it('works with mixed habitat tile definitions and any rarity: each placed tile counts equally', () => {
    const h = setup({ dew: 100_000 });
    expect(h.player.buy('capacity:1').ok).toBe(true);
    expect(h.player.buy('capacity:2').ok).toBe(true); // 27 unlocked -> 9 starter + 18 new positions
    const defs = Object.entries(content.collection.tileRewards).slice(0, 6);
    for (const [, def] of defs) h.state.collection.tiles.push({ id: `mix-${h.state.collection.tiles.length}`, defId: def.label, type: def.tile, rarity: def.rarity, starter: false, placed: null });
    const extra = giveTiles(h, 18 - defs.length, tileType, 'legendary');
    // Spread defs/extras across positions; superset of themes and rarities all place freely.
    const inventory = h.state.collection.tiles.filter((t) => !t.placed).map((t) => t.id);
    expect(h.player.view().capacity).toMatchObject({ unlockedLandSlots: 27, occupiedLandSlots: 9, maxActiveMonsters: 3 });
    place(h, inventory.slice(0, 18));
    expect(h.player.view().capacity).toMatchObject({ occupiedLandSlots: 27, maxActiveMonsters: 9, activeMonsters: 0 });
    expect(new Set(h.state.collection.tiles.filter((t) => t.placed).map((t) => t.type)).size).toBeGreaterThan(1);
    expect(h.player.view().placedTiles).toHaveLength(27);
  });
});

describe('dynamic recall, restoration and income', () => {
  it('removing the eighteenth tile recalls three of six, preserves everything and keeps all 18 purchased slots', () => {
    const h = setup({ dew: 100_000 });
    expect(h.player.buy('capacity:1').ok).toBe(true);
    place(h, giveTiles(h, 9));
    const ids = wake(h, 6);
    for (const id of ids) {
      h.state.creatures.find((c) => c.id === id)!.skinId = `skin-${id}`;
      expect(h.player.setActive(id, true)).toEqual({ ok: true });
    }
    const before = h.player.view();
    expect(before.capacity).toMatchObject({ occupiedLandSlots: 18, unlockedLandSlots: 18, maxActiveMonsters: 6, activeMonsters: 6, earning: 6 });
    const rateBefore = h.player.passiveRatePerMinute();
    expect(rateBefore).toBeGreaterThan(0);
    // Pick a removable leaf added after the start so connectivity is preserved.
    const leaf = h.state.collection.tiles.filter((t) => t.placed && !t.starter).find((t) => {
      const probe = setup({ state: JSON.parse(JSON.stringify(h.state)) });
      return probe.player.pickUpTile(t.id).ok;
    })!;
    expect(leaf).toBeTruthy();
    const tileSnapshot = JSON.parse(JSON.stringify(leaf));
    const impact = h.player.removalImpact(leaf.id);
    expect(impact).toEqual({ placedBefore: 18, placedAfter: 17, capacityBefore: 6, capacityAfter: 3, activeBefore: 6, monstersToRecall: 3 });
    h.events.length = 0;
    expect(h.player.pickUpTile(leaf.id)).toEqual({ ok: true });
    const after = h.player.view();
    expect(after.capacity).toMatchObject({ landTier: 1, unlockedLandSlots: 18, occupiedLandSlots: 17, emptyLandSlots: 1, maxActiveMonsters: 3, activeMonsters: 3, earning: 3, nextMonsterCapacity: 6, tilesRequiredForNextCapacity: 1 });
    expect(awake(h)).toBe(3);
    expect(h.state.creatures).toHaveLength(6); // recalled, never deleted
    const recalled = h.state.creatures.filter((c) => c.active === false).map((c) => c.id);
    expect(recalled).toEqual(['c3', 'c4', 'c5']); // deterministic roster-order recall of excess
    for (const c of h.state.creatures) {
      expect(c).toMatchObject({ species: 'curlet', variant: 'CUR-001', rarity: 'common', name: `Monster ${c.id}`, skinId: `skin-${c.id}` });
    }
    expect(after.creatures.filter((c) => c.active)).toHaveLength(3);
    expect(after.creatures.filter((c) => c.earning)).toHaveLength(3);
    expect(after.creatures.filter((c) => !c.active).every((c) => !c.earning && c.ratePerMinute === 0)).toBe(true);
    const rateAfter = h.player.passiveRatePerMinute();
    expect(rateAfter).toBeCloseTo(after.ratePerMinute, 9);
    expect(rateAfter).toBeCloseTo(rateBefore / 2, 9); // 3 earners instead of 6
    expect(rateAfter).toBeCloseTo(after.creatures.filter((c) => c.earning).reduce((n, c) => n + c.ratePerMinute, 0), 9);
    expect(h.events.some((e) => e.type === 'capacity-rested')).toBe(true);
    // Tile instance returned to inventory unchanged except its placement.
    const returned = h.state.collection.tiles.find((t) => t.id === leaf.id)!;
    expect(returned).toEqual({ ...tileSnapshot, placed: null });
    expect(after.unplacedTiles.map((t) => t.id)).toContain(leaf.id);
    // Recomputes live world spawns: agents are rebuilt without recalled monsters.
    expect(h.rebuilds()).toBeGreaterThan(0);
    // Restoring the tile raises capacity again automatically; no purchase, no permanent slot fee.
    const pointsBefore = h.state.points;
    const tile = returned.id;
    const cell = h.player.placementCells(tile)[0];
    expect(cell).toBeTruthy();
    expect(h.player.placeTile(tile, cell!.col, cell!.row)).toEqual({ ok: true });
    expect(h.player.view().capacity).toMatchObject({ unlockedLandSlots: 18, occupiedLandSlots: 18, emptyLandSlots: 0, maxActiveMonsters: 6, activeMonsters: 3, nextMonsterCapacity: 9, tilesRequiredForNextCapacity: 9 });
    expect(h.state.points).toBe(pointsBefore);
    expect(h.player.setActive(recalled[0]!, true)).toEqual({ ok: true });
    expect(h.player.setActive(recalled[1]!, true)).toEqual({ ok: true });
    expect(h.player.setActive(recalled[2]!, true)).toEqual({ ok: true });
    expect(h.player.view().capacity).toMatchObject({ maxActiveMonsters: 6, activeMonsters: 6, earning: 6 });
    expect(h.player.passiveRatePerMinute()).toBeCloseTo(rateBefore, 9);
  });

  it('removing the ninth tile drops capacity 3→0, recalls all three and restores on replacement at the same slot', () => {
    const h = setup();
    const ids = wake(h, 3);
    for (const id of ids) expect(h.player.setActive(id, true)).toEqual({ ok: true });
    const rateBefore = h.player.passiveRatePerMinute();
    expect(rateBefore).toBeGreaterThan(0);
    const corner = h.state.collection.tiles.find((t) => t.placed && t.id === 'meadow_west')!;
    expect(h.player.removalImpact(corner.id)).toEqual({ placedBefore: 9, placedAfter: 8, capacityBefore: 3, capacityAfter: 0, activeBefore: 3, monstersToRecall: 3 });
    expect(h.player.removeTile(corner.id)).toEqual({ ok: true });
    expect(h.player.view().capacity).toMatchObject({ unlockedLandSlots: 9, occupiedLandSlots: 8, emptyLandSlots: 1, maxActiveMonsters: 0, activeMonsters: 0, earning: 0, nextMonsterCapacity: 3, tilesRequiredForNextCapacity: 1 });
    expect(h.player.passiveRatePerMinute()).toBe(0);
    expect(h.player.view().ratePerMinute).toBe(0);
    expect(awake(h)).toBe(0);
    expect(h.state.creatures.map((c) => c.id)).toEqual(ids); // all kept
    expect(h.player.setActive(ids[0]!, true)).toEqual({ ok: false, reason: 'full' });
    // Restore: placing the returned tile back reaches 9 again and capacity returns to 3 without any purchase.
    expect(h.player.placeTile(corner.id, corner.origin!.col, corner.origin!.row)).toEqual({ ok: true });
    expect(h.player.view().capacity).toMatchObject({ occupiedLandSlots: 9, maxActiveMonsters: 3, activeMonsters: 0 });
    for (const id of ids) expect(h.player.setActive(id, true)).toEqual({ ok: true });
    expect(h.player.passiveRatePerMinute()).toBeCloseTo(rateBefore, 9);
    // Land ownership is persistent: unlocking more land then removing every removable tile never relocks it.
    const h2 = setup({ dew: 5000 });
    expect(h2.player.buy('capacity:1').ok).toBe(true);
    const leaf = h2.state.collection.tiles.find((t) => t.id === 'meadow_west')!;
    expect(h2.player.pickUpTile(leaf.id)).toEqual({ ok: true });
    expect(h2.player.view().capacity).toMatchObject({ landTier: 1, unlockedLandSlots: 18, occupiedLandSlots: 8, emptyLandSlots: 10 });
  });

  it('capacity thresholds 17→18 and 26→27 are dynamic in the running Player', () => {
    const h = setup({ dew: 100_000 });
    expect(h.player.buy('capacity:1').ok).toBe(true);
    const ids = giveTiles(h, 26);
    place(h, ids.slice(0, 8)); // 17 placed
    expect(h.player.view().capacity).toMatchObject({ occupiedLandSlots: 17, maxActiveMonsters: 3, nextMonsterCapacity: 6, tilesRequiredForNextCapacity: 1 });
    place(h, ids.slice(8, 9)); // 18
    expect(h.player.view().capacity).toMatchObject({ occupiedLandSlots: 18, maxActiveMonsters: 6, nextMonsterCapacity: 9, tilesRequiredForNextCapacity: 9 });
    expect(h.player.buy('capacity:2').ok).toBe(true); // 27 unlocked
    place(h, ids.slice(9, 17)); // 26
    expect(h.player.view().capacity).toMatchObject({ occupiedLandSlots: 26, maxActiveMonsters: 6, nextMonsterCapacity: 9, tilesRequiredForNextCapacity: 1 });
    place(h, ids.slice(17, 18)); // 27
    expect(h.player.view().capacity).toMatchObject({ occupiedLandSlots: 27, maxActiveMonsters: 9, nextMonsterCapacity: 12, tilesRequiredForNextCapacity: 9 });
  });
});

describe('authoritative save reconciliation and persistence', () => {
  it('boots a legacy save with 7 awake on 9 placed tiles as 3 awake / 3 capacity and keeps every creature', () => {
    const s = newSave(0); s.points = 1234; s.lifetime = 5678; s.onboarding = 'done';
    for (let i = 0; i < 7; i++) s.creatures.push(creature(`k${i}`, true));
    const h = setup({ state: parseSave(s, { sceneTiles: content.scene.tiles })! });
    expect(h.state.creatures).toHaveLength(7);
    expect(h.state.creatures.map((c) => c.active)).toEqual([true, true, true, false, false, false, false]);
    expect(h.player.capacityRepairAtBoot).toEqual({ rested: ['k3', 'k4', 'k5', 'k6'], capacity: 3 });
    expect(h.player.view().capacity).toMatchObject({ unlockedLandSlots: 9, occupiedLandSlots: 9, maxActiveMonsters: 3, activeMonsters: 3 });
    expect(h.state.points).toBe(1234);
    expect(h.state.lifetime).toBe(5678);
    expect(h.rebuilds()).toBe(0); // repaired before world spawned anyone
    // Reload of the repaired save is idempotent: no further repair, same creatures.
    const json = JSON.stringify(h.state);
    const again = setup({ state: parseSave(JSON.parse(json), { sceneTiles: content.scene.tiles })! });
    expect(again.player.capacityRepairAtBoot).toBeNull();
    expect(JSON.stringify(again.state.creatures)).toBe(JSON.stringify(h.state.creatures));
  });

  it('preserves legacy purchased land tiers while ignoring obsolete permanent spot entitlements and inflated values', () => {
    for (const [tier, expectedSlots] of [[1, 18], [2, 27], [3, 36], [99, 36]] as const) {
      const s = newSave(0); s.onboarding = 'done'; s.collection.tier = tier; s.collection.slots = 12;
      for (let i = 0; i < 9; i++) s.creatures.push(creature(`k${i}`, true));
      const h = setup({ state: s });
      const c = h.player.view().capacity;
      expect(c.unlockedLandSlots).toBe(expectedSlots);
      expect(c.landTier).toBe(Math.min(3, tier));
      expect(c).toMatchObject({ occupiedLandSlots: 9, maxActiveMonsters: 3, activeMonsters: 3, ownedTiles: 9 });
      expect(h.state.creatures).toHaveLength(9);
      expect(h.state.creatures.filter((x) => x.active).length).toBe(3);
      // Old slot entitlements are never consulted even at 12; owned land survives a round trip.
      expect(h.state.collection.slots).toBe(12);
      const reloaded = setup({ state: parseSave(JSON.parse(JSON.stringify(h.state)), { sceneTiles: content.scene.tiles })! });
      expect(reloaded.player.view().capacity).toMatchObject({ unlockedLandSlots: expectedSlots, maxActiveMonsters: 3, activeMonsters: 3 });
    }
  });

  it('safely reconciles invalid legacy placements: returns them to inventory, never deletes assets, clamps land and recalls excess', () => {
    const s = newSave(0); s.points = 777; s.lifetime = 999; s.onboarding = 'done';
    for (let i = 0; i < 8; i++) s.creatures.push(creature(`old${i}`, true, { rarity: 'epic', name: `Legacy ${i}` }));
    // Legacy trial save placed 12 tiles with tier 0: extras at (3,0),(3,1),(3,2) exceed the 9 unlocked starting slots.
    const extra = [0, 1, 2].map((z) => ({ id: `legacy-extra-${z}`, defId: 'legacy', type: tileType, rarity: 'rare', starter: false, placed: { col: 3, row: z, level: 0 } }));
    const duplicate = { id: 'legacy-duplicate', defId: 'legacy', type: tileType, rarity: 'uncommon', starter: false, placed: { col: 0, row: 0, level: 0 } };
    s.collection.tiles.push(...extra, duplicate);
    const h = setup({ state: s });
    expect(h.player.landRepairAtBoot).toMatchObject({ returnedTileIds: ['legacy-extra-0', 'legacy-extra-1', 'legacy-extra-2', 'legacy-duplicate'], landTier: 0, unlockedLandSlots: 9 });
    expect(h.state.collection.tiles).toHaveLength(9 + extra.length + 1); // all owned instances kept
    for (const id of [...extra.map((t) => t.id), duplicate.id]) {
      const t = h.state.collection.tiles.find((x) => x.id === id)!;
      expect(t.placed).toBeNull();
      expect(t).toMatchObject({ defId: 'legacy', type: tileType });
    }
    expect(h.state.collection.tiles.find((t) => t.id === extra[0]!.id)!.rarity).toBe('rare');
    expect(h.state.collection.tiles.find((t) => t.id === duplicate.id)!.rarity).toBe('uncommon');
    expect(h.player.view().capacity).toMatchObject({ unlockedLandSlots: 9, occupiedLandSlots: 9, emptyLandSlots: 0, availableInventoryTiles: 4, ownedTiles: 13, maxActiveMonsters: 3, activeMonsters: 3 });
    expect(h.state.creatures).toHaveLength(8);
    expect(h.state.creatures.filter((c) => c.active).length).toBe(3);
    expect(h.state.creatures.filter((c) => c.active).map((c) => c.rarity)).toEqual(['epic', 'epic', 'epic']);
    expect(h.player.capacityRepairAtBoot).toMatchObject({ rested: ['old3', 'old4', 'old5', 'old6', 'old7'], capacity: 3 });
    expect(h.state.points).toBe(777);
    expect(h.state.lifetime).toBe(999);
    // Idempotent second boot: nothing repaired and every tile/monster still present.
    const againJson = JSON.stringify(h.state);
    const again = setup({ state: parseSave(JSON.parse(againJson), { sceneTiles: content.scene.tiles })! });
    expect(again.player.landRepairAtBoot).toBeNull();
    expect(again.player.capacityRepairAtBoot).toBeNull();
    expect(again.state).toEqual(JSON.parse(againJson));
  });

  it('full purchase → placement → removal → restore → restart preserves ownership, land, inventory, monsters and world', () => {
    // Real acceptance sequence at state level, milestoned exactly as the user-facing scenario.
    const h = setup({ dew: 100_000 });
    expect(h.player.view().capacity).toMatchObject({ unlockedLandSlots: 9, occupiedLandSlots: 9, maxActiveMonsters: 3 });
    const six = wake(h, 6);
    for (const id of six.slice(0, 3)) expect(h.player.setActive(id, true)).toEqual({ ok: true });
    // Gacha tile rewards
    const beforeGacha = h.player.view().capacity;
    let gainedIds: string[] = [];
    for (let attempt = 0; attempt < 120 && !gainedIds.length; attempt++) {
      const known = new Set(h.state.collection.tiles.map((t) => t.id));
      expect(h.player.gacha!.draw('habitat', 'forest', undefined, false).ok).toBe(true);
      gainedIds = h.state.collection.tiles.filter((t) => !known.has(t.id)).map((t) => t.id);
    }
    expect(gainedIds.length).toBeGreaterThan(0);
    expect(h.player.view().capacity).toMatchObject({ unlockedLandSlots: 9, occupiedLandSlots: 9, maxActiveMonsters: 3, activeMonsters: 3, availableInventoryTiles: beforeGacha.availableInventoryTiles + gainedIds.length });
    // Replace an existing tile with the newly obtained Gacha tile; old returns to inventory; count/capacity unchanged.
    const target = h.state.collection.tiles.find((t) => t.placed)!;
    const replacement = gainedIds[0]!;
    expect(h.player.replaceTile(target.id, replacement)).toEqual({ ok: true });
    expect(h.player.view().capacity).toMatchObject({ unlockedLandSlots: 9, occupiedLandSlots: 9, maxActiveMonsters: 3, activeMonsters: 3 });
    expect(h.state.collection.tiles.find((t) => t.id === target.id)!.placed).toBeNull();
    expect(h.player.view().unplacedTiles.map((t) => t.id)).toContain(target.id);
    expect(h.player.view().placedTiles.map((t) => t.id)).toContain(replacement);
    // Buy nine additional land slots: no auto-placement, capacity unchanged.
    const dewBeforeLand = h.state.points;
    expect(h.player.buy('capacity:1')).toEqual({ ok: true });
    expect(dewBeforeLand - h.state.points).toBe(350);
    expect(h.player.view().capacity).toMatchObject({ unlockedLandSlots: 18, occupiedLandSlots: 9, emptyLandSlots: 9, maxActiveMonsters: 3, activeMonsters: 3 });
    // Fill eight additional slots; capacity remains 3 at 17 placed.
    const stock = giveTiles(h, 9);
    // Use a synthetic mix in unlocked land; the first 8 are legal adjacent slots.
    place(h, stock.slice(0, 8));
    expect(h.player.view().capacity).toMatchObject({ unlockedLandSlots: 18, occupiedLandSlots: 17, emptyLandSlots: 1, maxActiveMonsters: 3, activeMonsters: 3, nextMonsterCapacity: 6, tilesRequiredForNextCapacity: 1 });
    // Place the eighteenth: capacity becomes 6.
    place(h, stock.slice(8, 9));
    expect(h.player.view().capacity).toMatchObject({ occupiedLandSlots: 18, emptyLandSlots: 0, maxActiveMonsters: 6, activeMonsters: 3 });
    for (const id of six.slice(3)) expect(h.player.setActive(id, true)).toEqual({ ok: true });
    expect(h.player.view().capacity).toMatchObject({ activeMonsters: 6, maxActiveMonsters: 6, earning: 6 });
    // Remove one tile: 3 active monsters return to collection; all 18 land slots remain unlocked.
    const removable = stock.slice(0, 8).map((id) => h.state.collection.tiles.find((t) => t.id === id)!).find((t) => setup({ state: JSON.parse(JSON.stringify(h.state)) }).player.pickUpTile(t.id).ok)!;
    expect(removable).toBeTruthy();
    expect(h.player.removalImpact(removable!.id).monstersToRecall).toBe(3);
    expect(h.player.pickUpTile(removable!.id)).toEqual({ ok: true });
    expect(h.player.view().capacity).toMatchObject({ landTier: 1, unlockedLandSlots: 18, occupiedLandSlots: 17, emptyLandSlots: 1, maxActiveMonsters: 3, activeMonsters: 3, earning: 3 });
    expect(h.state.creatures).toHaveLength(6);
    expect(h.state.creatures.filter((c) => c.active).length).toBe(3);
    // Restore the missing tile: capacity returns to six, no repurchase.
    const dewBeforeRestore = h.state.points;
    const cell = h.player.placementCells(removable!.id)[0]!;
    expect(h.player.placeTile(removable!.id, cell.col, cell.row)).toEqual({ ok: true });
    expect(h.state.points).toBe(dewBeforeRestore);
    expect(h.player.view().capacity).toMatchObject({ unlockedLandSlots: 18, occupiedLandSlots: 18, maxActiveMonsters: 6, activeMonsters: 3 });
    for (const c of h.state.creatures.filter((x) => !x.active)) expect(h.player.setActive(c.id, true)).toEqual({ ok: true });
    expect(h.player.view().capacity).toMatchObject({ activeMonsters: 6, maxActiveMonsters: 6, earning: 6 });
    // Save → parseSave → new Player: full ownership, land, inventory, world, roster and progression intact.
    const saved = JSON.parse(JSON.stringify(h.state)) as SaveState;
    const before = h.player.view();
    const reloaded = setup({ state: parseSave(saved, { sceneTiles: content.scene.tiles })! });
    expect(reloaded.player.landRepairAtBoot).toBeNull();
    expect(reloaded.player.capacityRepairAtBoot).toBeNull();
    const after = reloaded.player.view();
    expect(after.capacity).toEqual(before.capacity);
    expect(after.placedTiles).toEqual(before.placedTiles);
    expect(after.unplacedTiles).toEqual(before.unplacedTiles);
    expect(after.creatures.map((c) => [c.id, c.species, c.variant, c.rarity, c.name, c.active, c.earning, c.skinId, c.ratePerMinute])).toEqual(before.creatures.map((c) => [c.id, c.species, c.variant, c.rarity, c.name, c.active, c.earning, c.skinId, c.ratePerMinute]));
    expect(after.ratePerMinute).toBeCloseTo(before.ratePerMinute, 9);
    expect(reloaded.state.collection.tiles).toEqual(h.state.collection.tiles);
    expect(reloaded.state.creatures).toEqual(h.state.creatures);
    expect(reloaded.state.collection.tier).toBe(1);
    // Second restart is stable and performs no repair.
    const again = setup({ state: parseSave(JSON.parse(JSON.stringify(reloaded.state)), { sceneTiles: content.scene.tiles })! });
    expect(again.player.landRepairAtBoot).toBeNull();
    expect(again.player.capacityRepairAtBoot).toBeNull();
    expect(JSON.stringify(again.state.collection.tiles)).toBe(JSON.stringify(h.state.collection.tiles));
  });
});
