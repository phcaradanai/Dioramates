/**
 * WP-A player economy, Node-pure: the save format v2 + migration, the Ledger's spend rules, and
 * GamePlayer against a fake host (no three.js, no DOM). The full play flow lives in
 * tests/player.flow.test.ts; numbers come from content/ through loadContent().
 */
import { describe, expect, it } from 'vitest';
import type { Content, TilePlacementT } from '../src/core/schema.ts';
import type { PlayerEvent } from '../src/core/playerApi.ts';
import { Ledger, newSave, parseSave, type SaveState, type SavedCreature } from '../src/core/economy.ts';
import { Rng } from '../src/core/rng.ts';
import { GamePlayer, type PlayerWorldHost } from '../src/world/player.ts';
import { loadContent } from './helpers.ts';

const c = loadContent();
const eco = c.economy;

const seedCreature: SavedCreature = {
  id: 'curlet-1',
  species: c.creature.species,
  variant: 'peach',
  rarity: c.creature.variants.peach?.rarity ?? 'common',
  name: 'Sprig',
  spawnTile: 'log_rest',
};

interface HostCalls {
  rebuildCreatures: number;
  applyPlayerScene: { tiles: TilePlacementT[]; variants: Record<string, string> }[];
  setCreatureVariant: string[];
  setQuality: string[];
}

function makeHost(content: Content = c, state: SaveState = newSave(0)) {
  const ledger = new Ledger(content.economy, state);
  const calls: HostCalls = { rebuildCreatures: 0, applyPlayerScene: [], setCreatureVariant: [], setQuality: [] };
  const agents: { id: string; variant: string }[] = [];
  const host: PlayerWorldHost = {
    content,
    ledger,
    agents,
    rebuildCreatures: () => calls.rebuildCreatures++,
    applyPlayerScene: (tiles, variants) => calls.applyPlayerScene.push({ tiles: [...tiles], variants: { ...variants } }),
    setCreatureVariant: (agent, variant) => {
      agent.variant = variant;
      calls.setCreatureVariant.push(variant);
    },
    setQuality: (tier) => calls.setQuality.push(tier),
  };
  return { host, calls, ledger, state, agents };
}

function makePlayer(host: PlayerWorldHost, clock: { t: number }, seed = 42) {
  return new GamePlayer({ world: host, now: () => clock.t, rng: new Rng(seed) });
}

/** Grant exactly enough for a shop key and buy it, so tests read as the player's choices. */
function buyWith(player: GamePlayer, host: PlayerWorldHost, key: string, extra = 0) {
  const cost = player.view().shop.find((s) => s.key === key)!.cost + extra;
  host.ledger.grant(cost);
  return player.buy(key);
}

describe('save format v4 and legacy migrations', () => {
  it('starts fresh with the onboarding roster empty, one incubator slot and an empty transaction ledger', () => {
    const s = newSave(1000);
    expect(s).toMatchObject({ version: 4, points: 0, onboarding: 'welcome', collection: { tier: 0, tiles: [], objects: [], skins: [] }, objectVariants: {}, transactions: { nextSeq: 0, receipts: [] } });
    expect(s.incubator).toEqual({ slots: 1, eggs: [] });
    expect(s.creatures).toEqual([]);
  });

  it('parses a v4 save, keeping unknown fields (future writers) and the surface snapshot', () => {
    const raw = { ...newSave(5), points: 7, unknownFutureField: { keep: true }, surface: { version: 1, tiles: {} } };
    const s = parseSave(JSON.parse(JSON.stringify(raw)), {});
    expect(s).not.toBeNull();
    expect(s!.points).toBe(7);
    expect((s as unknown as Record<string, unknown>).unknownFutureField).toEqual({ keep: true });
    expect(s!.surface).toBeDefined();
  });

  it('migrates a real v3 save additively: keeps every field, receipts start empty, unknown fields survive', () => {
    const legacy = JSON.parse(JSON.stringify(newSave(5))) as Record<string, unknown>;
    legacy.version = 3; delete legacy.transactions;
    legacy.points = 41; legacy.lifetime = 77;
    legacy.unknownFutureField = { keep: true };
    legacy.creatures = [{ ...seedCreature, active: true, skinId: null }];
    legacy.onboarding = 'done';
    const s = parseSave(legacy, {})!;
    expect(s.version).toBe(4);
    expect(s.points).toBe(41);
    expect(s.lifetime).toBe(77);
    expect(s.creatures).toEqual([{ ...seedCreature, active: true, skinId: null }]);
    expect(s.transactions).toEqual({ nextSeq: 0, receipts: [] });
    expect((s as unknown as Record<string, unknown>).unknownFutureField).toEqual({ keep: true });
  });

  it('preserves saved species strings for safe runtime fallback instead of rewriting the ledger', () => {
    const raw = newSave(5);
    raw.creatures = [{ ...seedCreature, id: 'future-species', species: 'unknown-body' }];
    const parsed = parseSave(JSON.parse(JSON.stringify(raw)), {});
    expect(parsed?.creatures[0].species).toBe('unknown-body');
  });

  it('migrates a v1 save: keeps the balance, seeds the roster from the scene creature, onboarding done', () => {
    const v1 = { version: 1 as const, points: 5, lifetime: 9, lastSeen: 123, unlocks: ['x'], creatures: [] };
    const s = parseSave(v1, { seedCreature })!;
    expect(s.version).toBe(4);
    expect(s.transactions).toEqual({ nextSeq: 0, receipts: [] });
    expect(s.points).toBe(5);
    expect(s.lifetime).toBe(9);
    expect(s.unlocks).toEqual(['x']);
    expect(s.creatures).toEqual([{ ...seedCreature, active: true, skinId: null }]);
    expect(s.onboarding).toBe('done');
    expect(s.incubator).toEqual({ slots: 1, eggs: [] });
    expect(s.settings).toEqual({ sound: true, clickThrough: true, alwaysOnTop: true });
  });

  it('migrates a v1 save that already listed creatures, keeping them on the roster', () => {
    const v1 = { version: 1 as const, points: 1, lifetime: 1, lastSeen: 0, unlocks: [], creatures: [{ id: 'old', species: 'curlet', variant: 'mint', rarity: 'uncommon' }] };
    const s = parseSave(v1, { seedCreature })!;
    expect(s.creatures).toEqual([{ id: 'old', species: 'curlet', variant: 'mint', rarity: 'uncommon', name: 'old', spawnTile: '', isNew: false, active: true, skinId: null }]);
  });

  it('keeps a legacy placement and its unplaced shop copy without locking out their owner on upgrade', () => {
    const legacy = {
      ...newSave(0),
      version: 2,
      onboarding: 'done',
      creatures: Array.from({ length: 7 }, (_, i) => ({ ...seedCreature, id: `legacy-${i}` })),
      placedTiles: [{ id: 'old-path', unlockId: 'expand_path', type: 'path_straight', col: 3, row: 0, level: 0 }],
      unplacedTiles: ['expand_pond'],
    };
    const state = parseSave(legacy, { sceneTiles: c.scene.tiles, tileUnlocks: eco.tileUnlocks, capacities: c.collection.capacities })!;
    expect(state.collection.tier).toBe(1);
    expect(state.collection.tiles.find((tile) => tile.id === 'old-path')?.placed).toEqual({ col: 3, row: 0, level: 0 });
    expect(state.collection.tiles.find((tile) => tile.id === 'expand_pond')).toMatchObject({ type: 'pond', placed: null });
    expect(state.creatures.filter((creature) => creature.active).map((creature) => creature.id)).toEqual(legacy.creatures.slice(0, 6).map((creature) => creature.id));
  });

  it('returns null for an unreadable save, whatever is wrong with it', () => {
    expect(parseSave(null, {})).toBeNull();
    expect(parseSave('not an object', {})).toBeNull();
    expect(parseSave({ version: 3, points: 0 }, {})).toBeNull();
    expect(parseSave({ version: 2, points: 'many' }, {})).toBeNull();
    expect(parseSave({ version: 2, points: 1, lifetime: 1, lastSeen: 0, unlocks: [], creatures: [], onboarding: 'done', incubator: { slots: 0, eggs: [] }, placedTiles: [], unplacedTiles: [], objectVariants: {}, settings: { sound: true, clickThrough: true, alwaysOnTop: true } }, {})).toBeNull();
  });
});

describe('Ledger spending', () => {
  it('affords only what the balance covers, never goes negative', () => {
    const l = new Ledger(eco, newSave(0));
    l.grant(10);
    expect(l.afford(10)).toBe(true);
    expect(l.spend(11)).toBe(false);
    expect(l.state.points).toBe(10);
    expect(l.spend(-1)).toBe(false);
    expect(l.spend(Number.NaN)).toBe(false);
    expect(l.spend(10)).toBe(true);
    expect(l.state.points).toBe(0);
    expect(l.spend(0)).toBe(true);
  });
});

describe('onboarding', () => {
  it('hands out the first egg for free, then the steps walk to done', () => {
    const { host, calls } = makeHost();
    const clock = { t: 0 };
    const p = makePlayer(host, clock);
    expect(p.view().onboarding).toBe('welcome');
    p.advanceOnboarding();
    expect(p.view().onboarding).toBe('first_egg');
    expect(p.view().eggs).toHaveLength(0);
    p.advanceOnboarding();
    const v = p.view();
    expect(v.onboarding).toBe('hatching');
    expect(v.eggs).toHaveLength(1);
    expect(v.points).toBe(0); // free: the onboarding egg costs nothing
    expect(v.eggs[0].eggId).toBe(eco.onboarding.firstEgg);
    expect(v.eggs[0].ready).toBe(false);
    // hatching → meet (on hatch), meet → spend, spend → done
    clock.t += eco.onboarding.firstEggHatchMinutes * 60000 + 1;
    p.tick();
    expect(p.hatch(0)).toEqual({ ok: true });
    expect(p.view().onboarding).toBe('meet');
    p.advanceOnboarding();
    expect(p.view().onboarding).toBe('spend');
    p.advanceOnboarding();
    expect(p.view().onboarding).toBe('done');
    expect(calls.rebuildCreatures).toBe(1);
  });

  it('completes the spend step on the first successful purchase', () => {
    const { host } = makeHost();
    const p = makePlayer(host, { t: 0 });
    p.advanceOnboarding();
    p.advanceOnboarding();
    buyWith(p, host, 'incubator:slot');
    expect(p.view().onboarding).toBe('hatching'); // a purchase during hatching does not skip ahead
    const s = { ...newSave(0), onboarding: 'spend' as const };
    const { host: h2 } = makeHost(c, s);
    const p2 = makePlayer(h2, { t: 0 });
    buyWith(p2, h2, 'tile:expand_path');
    expect(p2.view().onboarding).toBe('done');
  });
});

describe('hatching', () => {
  it('refuses a not-ready egg, then rolls a creature of a content rarity with a fresh name', () => {
    const { host, calls } = makeHost();
    const clock = { t: 0 };
    const p = makePlayer(host, clock);
    p.advanceOnboarding();
    p.advanceOnboarding();
    expect(p.hatch(0)).toEqual({ ok: false, reason: 'busy' });
    expect(p.hatch(9)).toEqual({ ok: false, reason: 'unknown' });
    clock.t += eco.onboarding.firstEggHatchMinutes * 60000 + 1;
    const events: PlayerEvent[] = [];
    p.on((e) => events.push(e));
    p.tick();
    expect(events.some((e) => e.type === 'egg-ready' && e.slot === 0)).toBe(true);
    expect(p.hatch(0)).toEqual({ ok: true });
    const v = p.view();
    expect(v.creatures).toHaveLength(1);
    const hatched = events.find((e) => e.type === 'hatched')!;
    expect(hatched.type).toBe('hatched');
    if (hatched.type === 'hatched') {
      expect(hatched.firstOfKind).toBe(true);
      expect(hatched.rarityRank).toBe(eco.rarities[hatched.creature.rarity].order);
      const famVariants = c.families.families[hatched.creature.species]?.variants;
      const vDef = famVariants?.[hatched.creature.variant] ?? c.creature.variants[hatched.creature.variant];
      expect(vDef.rarity).toBe(hatched.creature.rarity);
      // Where a family has human-approved variants, an egg never hatches a provisional one.
      if (famVariants && Object.values(famVariants).some((v) => v.approval === 'approved')) expect('approval' in vDef ? vDef.approval : undefined).toBe('approved');
      expect(eco.hatchNames).toContain(hatched.creature.name);
    }
    expect(v.eggs).toHaveLength(0);
    expect(v.creatures[0].isNew).toBe(true);
    expect(v.ratePerMinute).toBeGreaterThan(0);
    expect(calls.rebuildCreatures).toBe(1);
    // acking the badge clears the new flag
    p.ackNew(v.creatures[0].id);
    expect(p.view().creatures[0].isNew).toBe(false);
  });

  it('is deterministic for a seed: the same actions hatch the same creatures', () => {
    const run = (seed: number) => {
      const { host } = makeHost();
      const clock = { t: 0 };
      const p = makePlayer(host, clock, seed);
      p.advanceOnboarding();
      p.advanceOnboarding();
      const out: string[] = [];
      for (let i = 0; i < 6; i++) {
        clock.t += eco.eggs.meadow_egg.hatchMinutes * 60000 + 1;
        p.tick();
        const ready = p.view().eggs.find((e) => e.ready)!;
        expect(p.hatch(ready.slot)).toEqual({ ok: true });
        out.push(p.view().creatures.at(-1)!.variant);
        buyWith(p, host, 'egg:meadow_egg');
      }
      return { out, names: p.view().creatures.map((x) => x.name), ids: p.view().creatures.map((x) => x.id) };
    };
    const a = run(2026);
    const b = run(2026);
    expect(a).toEqual(b);
    expect(new Set(a.names).size).toBe(a.names.length); // every hatch takes the next unused pool name
  });

  it('incubates offline: a reload after the hatch time shows the egg ready', () => {
    const { host } = makeHost();
    const p = makePlayer(host, { t: 0 });
    p.advanceOnboarding();
    p.advanceOnboarding();
    // the app closes and reopens after the egg was due (no tick ever ran for the gap)
    const reloaded = parseSave(JSON.parse(JSON.stringify(host.ledger.state)), { seedCreature })!;
    const { host: host2 } = makeHost(c, reloaded);
    const late = { t: eco.onboarding.firstEggHatchMinutes * 60000 + 60000 };
    const p2 = makePlayer(host2, late);
    expect(p2.view().eggs[0].ready).toBe(true);
    const events: PlayerEvent[] = [];
    p2.on((e) => events.push(e));
    p2.tick();
    expect(events.some((e) => e.type === 'egg-ready')).toBe(true);
    expect(p2.hatch(0)).toEqual({ ok: true });
  });

  it('reports point deltas from the ledger on tick', () => {
    const { host, ledger } = makeHost();
    const clock = { t: 0 };
    const p = makePlayer(host, clock);
    ledger.grant(3);
    const events: PlayerEvent[] = [];
    p.on((e) => events.push(e));
    p.tick();
    expect(events).toContainEqual({ type: 'points', points: 3, delta: 3 });
  });
});

describe('shop', () => {
  it('follows the reasons: poor, full, owned, unknown', () => {
    const { host } = makeHost();
    const p = makePlayer(host, { t: 0 });
    expect(p.buy('egg:meadow_egg')).toEqual({ ok: false, reason: 'poor' });
    expect(p.buy('egg:no_such_egg')).toEqual({ ok: false, reason: 'unknown' });
    expect(p.buy('not_a_key')).toEqual({ ok: false, reason: 'unknown' });
    buyWith(p, host, 'egg:meadow_egg');
    expect(p.buy('egg:meadow_egg')).toEqual({ ok: false, reason: 'full' }); // one slot at a fresh start
    buyWith(p, host, 'incubator:slot');
    expect(p.view().incubatorSlots).toBe(2);
    expect(p.buy('incubator:slot').ok).toBe(false); // cannot afford yet
    buyWith(p, host, 'incubator:slot');
    expect(p.view().incubatorSlots).toBe(3);
    expect(p.buy('incubator:slot')).toEqual({ ok: false, reason: 'owned' }); // maxSlots reached (no grant: the owned check fires before any spend)
    buyWith(p, host, 'tile:expand_path');
    expect(p.buy('tile:expand_path')).toEqual({ ok: false, reason: 'owned' });
    buyWith(p, host, 'object:bush_round:berry');
    expect(p.buy('object:bush_round:berry')).toEqual({ ok: false, reason: 'owned' });
    expect(p.buy('object:bush_round:nonexistent')).toEqual({ ok: false, reason: 'unknown' });
  });

  it('charges the colour reroll price only after the first roll for that creature', () => {
    const { host } = makeHost();
    const clock = { t: 0 };
    const p = makePlayer(host, clock);
    p.advanceOnboarding();
    p.advanceOnboarding();
    clock.t += eco.onboarding.firstEggHatchMinutes * 60000 + 1;
    p.tick();
    p.hatch(0);
    const id = p.view().creatures[0].id;
    const before = p.view().creatures[0].variant;
    buyWith(p, host, `color:${id}`);
    expect(p.view().creatures[0].variant).not.toBe(before); // a colour gacha always changes the coat
    expect(p.view().shop.find((s) => s.key === `color:${id}`)!.cost).toBe(eco.colorGacha.rerollCost);
    const before2 = p.view().creatures[0].variant;
    buyWith(p, host, `color:${id}`);
    expect(p.view().creatures[0].variant).not.toBe(before2);
    expect(p.buy('color:who')).toEqual({ ok: false, reason: 'unknown' });
  });

  it('updates the live agent when a colour roll lands', () => {
    const { host, agents } = makeHost();
    const clock = { t: 0 };
    const p = makePlayer(host, clock);
    p.advanceOnboarding();
    p.advanceOnboarding();
    clock.t += eco.onboarding.firstEggHatchMinutes * 60000 + 1;
    p.tick();
    p.hatch(0);
    const id = p.view().creatures[0].id;
    agents.push({ id, variant: p.view().creatures[0].variant });
    buyWith(p, host, `color:${id}`);
    expect(agents[0].variant).toBe(p.view().creatures[0].variant);
  });
});

describe('habitat: tiles and object looks', () => {
  it('offers only free cells 4-adjacent to the world, and refuses the rest', () => {
    const { host, calls } = makeHost();
    const p = makePlayer(host, { t: 0 });
    expect(p.placementCells('expand_path')).toEqual([]);
    buyWith(p, host, 'tile:expand_path');
    expect(p.placementCells('expand_path')).toEqual([]); // ownership does not raise the cap
    expect(p.placeTile('expand_path', -1, 0)).toEqual({ ok: false, reason: 'full' });
    buyWith(p, host, 'capacity:1');
    const cells = p.placementCells('expand_path');
    expect(cells.length).toBeGreaterThan(0);
    const sceneCells = new Set(c.scene.tiles.map((t) => `${t.x},${t.z}`));
    for (const cell of cells) {
      expect(sceneCells.has(`${cell.col},${cell.row}`)).toBe(false);
      expect(c.scene.tiles.some((t) => Math.abs(t.x - cell.col) + Math.abs(t.z - cell.row) === 1)).toBe(true);
    }
    const first = cells[0];
    expect(p.placeTile('expand_path', first.col, first.row)).toEqual({ ok: true });
    expect(p.view().unplacedTiles).toHaveLength(0);
    expect(calls.applyPlayerScene.at(-1)!.tiles).toHaveLength(1);
    const placed = calls.applyPlayerScene.at(-1)!.tiles[0];
    expect(placed.x).toBe(first.col);
    expect(placed.z).toBe(first.row);
    expect(placed.type).toBe('path_straight');
    // the placement steps down to the lowest adjacent tile level, within the standard range
    const adj = c.scene.tiles.filter((t) => Math.abs(t.x - first.col) + Math.abs(t.z - first.row) === 1).map((t) => t.level);
    expect(placed.level).toBe(Math.min(c.standards.tile.maxLevel, Math.max(c.standards.tile.minLevel, Math.min(...adj))));
    expect(p.placeTile('expand_path', 99, 99)).toEqual({ ok: false, reason: 'locked' }); // already placed
    expect(p.placeTile('expand_nope', 0, 0)).toEqual({ ok: false, reason: 'unknown' });
    buyWith(p, host, 'tile:expand_meadow');
    const far = { col: 99, row: 99 };
    expect(p.placeTile('expand_meadow', far.col, far.row)).toEqual({ ok: false, reason: 'blocked' });
    const occupiedCell = { col: c.scene.tiles[0].x, row: c.scene.tiles[0].z };
    expect(p.placeTile('expand_meadow', occupiedCell.col, occupiedCell.row)).toEqual({ ok: false, reason: 'blocked' });
  });

  it('hides paid object variants from the picker until bought, then applies the choice', () => {
    const { host, calls } = makeHost();
    const p = makePlayer(host, { t: 0 });
    const bushSlot = p.slots().find((s) => s.object === 'bush_round')!;
    expect(bushSlot.options).toContain('green');
    expect(bushSlot.options).not.toContain('berry'); // berry is a shop look
    expect(p.setObjectVariant(bushSlot.slotId, 'berry')).toEqual({ ok: false, reason: 'blocked' });
    buyWith(p, host, 'object:bush_round:berry');
    expect(p.slots().find((s) => s.slotId === bushSlot.slotId)!.options).toContain('berry');
    expect(p.setObjectVariant(bushSlot.slotId, 'berry')).toEqual({ ok: true });
    expect(p.slots().find((s) => s.slotId === bushSlot.slotId)!.variant).toBe('berry');
    expect(calls.applyPlayerScene.at(-1)!.variants[bushSlot.slotId]).toBe('berry');
    expect(p.setObjectVariant('no_tile:no_slot', 'berry')).toEqual({ ok: false, reason: 'unknown' });
  });
});

describe('collection', () => {
  it('counts each variant across the registered collection, discovered only when owned', () => {
    const { host } = makeHost();
    const clock = { t: 0 };
    const p = makePlayer(host, clock);
    const total = Object.values(c.families.families).reduce((n, f) => n + Object.keys(f.variants ?? {}).length, 0) || Object.keys(c.creature.variants).length;
    expect(p.view().collection).toHaveLength(total);
    expect(p.view().collection.every((s) => !s.discovered)).toBe(true);
    p.advanceOnboarding();
    p.advanceOnboarding();
    clock.t += eco.onboarding.firstEggHatchMinutes * 60000 + 1;
    p.tick();
    p.hatch(0);
    const v = p.view();
    const mine = v.collection.find((s) => s.count > 0)!;
    expect(mine.count).toBe(1);
    expect(mine.species).toBe(v.creatures[0].species);
    expect(mine.discovered).toBe(true);
    expect(v.collection.filter((s) => s.discovered)).toHaveLength(1);
  });
});

describe('settings & reset', () => {
  it('maps the quality setting onto world tiers and stores the rest', () => {
    const { host, calls } = makeHost();
    const p = makePlayer(host, { t: 0 });
    expect(p.view().settings).toMatchObject({ quality: 'balanced', sound: true, clickThrough: true, alwaysOnTop: true });
    p.setSetting('quality', 'eco');
    expect(calls.setQuality).toEqual(['eco']);
    p.setSetting('quality', 'high');
    expect(calls.setQuality).toEqual(['eco', 'high']);
    p.setSetting('sound', false);
    p.setSetting('clickThrough', false);
    p.setSetting('alwaysOnTop', false);
    expect(p.view().settings).toMatchObject({ quality: 'high', sound: false, clickThrough: false, alwaysOnTop: false });
  });

  it('resets progress but keeps the settings', () => {
    const { host, calls } = makeHost();
    const clock = { t: 0 };
    const p = makePlayer(host, clock);
    p.advanceOnboarding();
    p.advanceOnboarding();
    clock.t += eco.onboarding.firstEggHatchMinutes * 60000 + 1;
    p.tick();
    p.hatch(0);
    buyWith(p, host, 'tile:expand_path');
    p.setSetting('sound', false);
    p.setSetting('quality', 'high');
    p.resetProgress();
    const v = p.view();
    expect(v.onboarding).toBe('welcome');
    expect(v.creatures).toHaveLength(0);
    expect(v.eggs).toHaveLength(0);
    expect(v.unplacedTiles).toHaveLength(0);
    expect(v.collection.every((s) => !s.discovered)).toBe(true);
    expect(v.settings).toMatchObject({ sound: false, quality: 'high' });
    expect(v.capacity).toMatchObject({ placed: 9, tiles: 9, active: 0, earning: 0, creatures: 3, unlockedLandSlots: 9, occupiedLandSlots: 9, emptyLandSlots: 0, maxActiveMonsters: 3, nextMonsterCapacity: 6, nextCapacityAt: 18, tilesRequiredForNextCapacity: 9, landTier: 0 });
    expect(calls.applyPlayerScene.at(-1)!.tiles).toEqual([]); // reset clears the overlay, not the starter board
    expect(calls.rebuildCreatures).toBeGreaterThan(1);
  });

  it('renames a creature, trims and caps the name, ignores unknown ids', () => {
    const { host } = makeHost();
    const clock = { t: 0 };
    const p = makePlayer(host, clock);
    p.advanceOnboarding();
    p.advanceOnboarding();
    clock.t += eco.onboarding.firstEggHatchMinutes * 60000 + 1;
    p.tick();
    p.hatch(0);
    const id = p.view().creatures[0].id;
    p.rename(id, '  Truffle  ');
    expect(p.view().creatures[0].name).toBe('Truffle');
    p.rename(id, 'x'.repeat(60));
    expect(p.view().creatures[0].name).toHaveLength(24);
    p.rename(id, '   ');
    expect(p.view().creatures[0].name).toHaveLength(24); // blank never wipes a name
    p.rename('unknown', 'Nope');
  });
});
