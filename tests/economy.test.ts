import { describe, expect, it } from 'vitest';
import { Ledger, newSave, parseSave, rollColor, rollEgg, rollRarity } from '../src/core/economy.ts';
import { approvedVariantFilter, variantPool, variantRarity } from '../src/core/families.ts';
import { Rng } from '../src/core/rng.ts';
import { loadContent } from './helpers.ts';

const c = loadContent();
const eco = c.economy;
const variants = c.creature.variants;

describe('rollRarity', () => {
  it('follows the weights', () => {
    const rng = new Rng(123);
    const n = { a: 0, b: 0, c: 0 };
    const N = 20000;
    for (let i = 0; i < N; i++) n[rollRarity({ a: 70, b: 25, c: 5 }, rng) as 'a' | 'b' | 'c']++;
    expect(Math.abs(n.a / N - 0.7)).toBeLessThan(0.015);
    expect(Math.abs(n.b / N - 0.25)).toBeLessThan(0.015);
    expect(Math.abs(n.c / N - 0.05)).toBeLessThan(0.01);
  });

  it('is repeatable for a seed', () => {
    const roll = (seed: number) => {
      const rng = new Rng(seed);
      return Array.from({ length: 50 }, () => rollRarity({ a: 1, b: 1, c: 1 }, rng));
    };
    expect(roll(8)).toEqual(roll(8));
  });

  it('ignores zero and negative weights, and falls back to "common" when nothing has weight', () => {
    const rng = new Rng(1);
    for (let i = 0; i < 200; i++) expect(rollRarity({ a: 0, b: -5, c: 1 }, rng)).toBe('c');
    expect(rollRarity({}, rng)).toBe('common');
    expect(rollRarity({ a: 0 }, rng)).toBe('common');
  });

  it('gives the shipped economy a common-heavy curve with a rare but real top end', () => {
    const weights = Object.fromEntries(Object.entries(eco.rarities).map(([k, r]) => [k, r.weight]));
    const rng = new Rng(2025);
    const n: Record<string, number> = {};
    for (let i = 0; i < 50000; i++) {
      const r = rollRarity(weights, rng);
      n[r] = (n[r] ?? 0) + 1;
    }
    const order = Object.entries(eco.rarities).sort((a, b) => a[1].order - b[1].order).map(([k]) => k);
    for (let i = 1; i < order.length; i++) expect(n[order[i - 1]], `${order[i - 1]} more common than ${order[i]}`).toBeGreaterThan(n[order[i]]);
    expect(n[order[order.length - 1]]).toBeGreaterThan(0);
  });
});

describe('rollEgg', () => {
  it('rolls a species from the pool and a rarity the economy knows', () => {
    const rng = new Rng(4);
    for (let i = 0; i < 500; i++) {
      const hatch = rollEgg(eco, 'meadow_egg', rng)!;
      expect(eco.eggs.meadow_egg.pool.map((p) => p.species)).toContain(hatch.species);
      expect(Object.keys(eco.rarities)).toContain(hatch.rarity);
    }
  });

  it('says null for an unknown egg or an empty pool', () => {
    expect(rollEgg(eco, 'no_such_egg', new Rng(1))).toBeNull();
    const empty = structuredClone(eco);
    empty.eggs.meadow_egg.pool = [];
    expect(rollEgg(empty, 'meadow_egg', new Rng(1))).toBeNull();
  });

  it('uses the global rarity weights when an egg has none of its own', () => {
    const def = structuredClone(eco);
    def.eggs.meadow_egg.rarityWeights = {};
    const rng = new Rng(9);
    const seen = new Set<string>();
    for (let i = 0; i < 2000; i++) seen.add(rollEgg(def, 'meadow_egg', rng)!.rarity);
    expect(seen.has('common')).toBe(true);
    for (const r of seen) expect(Object.keys(def.rarities)).toContain(r);
  });
});

describe('rollColor', () => {
  it('picks a variant of the rolled rarity when there is one', () => {
    const rng = new Rng(6);
    const rarities = new Set(Object.values(variants).map((v) => v.rarity));
    expect(rarities.size).toBeGreaterThan(1);
    for (const rarity of rarities)
      for (let i = 0; i < 100; i++) expect(variants[rollColor(variants, rarity, rng)].rarity, rarity).toBe(rarity);
  });

  it('is repeatable, and reaches every variant of a rarity over enough rolls', () => {
    const common = Object.keys(variants).filter((k) => variants[k].rarity === 'common');
    const rng = new Rng(77);
    const seen = new Set(Array.from({ length: 500 }, () => rollColor(variants, 'common', rng)));
    expect([...seen].sort()).toEqual(common.sort());
    expect(rollColor(variants, 'common', new Rng(3))).toBe(rollColor(variants, 'common', new Rng(3)));
  });

  it('falls back to any variant when the rolled rarity has none (an egg may list a rarity before a creature exists for it)', () => {
    const few = { a: { rarity: 'common' }, b: { rarity: 'rare' } };
    const rng = new Rng(1);
    for (let i = 0; i < 50; i++) expect(Object.keys(few)).toContain(rollColor(few, 'legendary', rng));
  });

  it('does the same with the shipped creature, whichever economy rarity it has no variant for yet', () => {
    const hatchable = new Set<string>(Object.values(variants).map((v) => v.rarity));
    const missing = Object.keys(eco.rarities).find((r) => !hatchable.has(r));
    if (!missing) return; // every rarity has a variant: nothing to fall back from
    const rng = new Rng(1);
    for (let i = 0; i < 50; i++) expect(Object.keys(variants)).toContain(rollColor(variants, missing, rng));
  });
});

describe('Creature Egg native variant pool', () => {
  it('single-sources the registry and filters it to the human-approved set', () => {
    const curletPool = variantPool(c, 'curlet');
    expect(Object.keys(curletPool).sort()).toEqual(Object.keys(c.families.families.curlet.variants ?? {}).sort());
    const eligible = (species: string) => {
      const pool = variantPool(c, species);
      const filter = approvedVariantFilter(pool);
      return Object.keys(pool).filter((id) => !filter || filter(id));
    };
    expect(eligible('curlet')).toHaveLength(10);
    expect(eligible('pipkin')).toHaveLength(9);
    expect(eligible('cinderpuff')).toHaveLength(8);
    expect(eligible('nimbus')).toHaveLength(8);
    expect(eligible('noctule')).toHaveLength(8);
    for (const egg of Object.values(c.economy.eggs)) {
      expect(egg.pool.some(p => p.species === 'nimbus')).toBe(true);
      expect(egg.pool.some(p => p.species === 'noctule')).toBe(true);
      expect(egg.pool.some(p => p.species === 'grubbin')).toBe(false);
    }
    expect(eligible('puddlim')).toHaveLength(9);
    for (const id of eligible('curlet')) expect(c.families.families.curlet.variants?.[id].approval).toBe('approved');
    for (const id of eligible('pipkin')) expect(c.families.families.pipkin.variants?.[id].approval).toBe('approved');
    for (const id of eligible('puddlim')) expect(c.families.families.puddlim.variants?.[id].approval).toBe('approved');
  });

  it('reaches every approved variant at its registry rarity under the shipped weights', () => {
    for (const [species, fam] of Object.entries(c.families.families)) {
      const pool = variantPool(c, species);
      const filter = approvedVariantFilter(pool)!;
      if (!filter) continue; // provisional-only family: no approved set, existing pool kept
      for (const [id, def] of Object.entries(fam.variants ?? {})) {
        if (def.approval !== 'approved') {
          for (let seed = 0; seed < 200; seed++) expect(rollColor(pool, def.rarity, new Rng(seed), filter)).not.toBe(id);
          continue;
        }
        let hit; for (let seed = 0; seed < 2000 && !hit; seed++) hit = rollColor(pool, def.rarity, new Rng(seed), filter) === id;
        expect(hit, `${id} (${def.rarity}) rollable`).toBe(true);
      }
    }
  });

  it('keeps a family with no approved variant on its existing provisional pool', () => {
    for (const species of ['grubbin']) {
      const pool = variantPool(c, species);
      expect(approvedVariantFilter(pool), species).toBeUndefined();
      const rng = new Rng(11);
      const seen = new Set(Array.from({ length: 200 }, () => rollColor(pool, 'common', rng, approvedVariantFilter(pool))));
      expect(seen.size, species).toBeGreaterThan(0);
      for (const id of seen) expect(Object.keys(pool)).toContain(id);
    }
  });

  it('resolves native and legacy variant rarities, and falls back for an unknown id', () => {
    expect(variantRarity(c, 'curlet', 'CUR-010')).toBe('legendary');
    expect(variantRarity(c, 'pipkin', 'PIP-009')).toBe('legendary');
    expect(variantRarity(c, 'curlet', 'peach')).toBe(c.creature.variants.peach.rarity);
    expect(variantRarity(c, 'curlet', 'sprout')).toBe('common');
    expect(variantRarity(c, 'pipkin', 'no-such-variant')).toBe('common');
  });
});

describe('save compatibility', () => {
  it('migrates a v2 save with legacy colour, native and unknown variant ids without losing anything', () => {
    const v2 = {
      version: 2,
      points: 123.5,
      lifetime: 900,
      lastSeen: 1000,
      unlocks: ['object:bush_round:berry'],
      creatures: [
        { id: 'curlet-1', species: 'curlet', variant: 'peach', rarity: 'common', name: 'Sprig', spawnTile: 'log_rest' },
        { id: 'curlet-2', species: 'curlet', variant: 'CUR-001', rarity: 'common', name: 'Bean', spawnTile: '' },
        { id: 'pipkin-1', species: 'pipkin', variant: 'PIP-009', rarity: 'legendary', name: 'Celes', spawnTile: '' },
        { id: 'curlet-3', species: 'curlet', variant: 'sprout', rarity: 'common', name: 'Moss', spawnTile: '' },
      ],
      onboarding: 'done',
      incubator: { slots: 2, eggs: [{ slot: 0, eggId: 'meadow_egg', boughtAt: 5, hatchMs: 60000 }] },
      placedTiles: [{ unlockId: 'expand_meadow', id: 't1', type: 'meadow', col: 0, row: 0, level: 0 }],
      unplacedTiles: ['expand_pond'],
      objectVariants: { 't1:0': 'berry' },
      recolored: ['curlet-1'],
      settings: { sound: false, clickThrough: true, alwaysOnTop: false },
    };
    const s = parseSave(v2, {
      sceneTiles: c.scene.tiles,
      tileUnlocks: c.economy.tileUnlocks,
      capacities: c.collection.capacities,
    })!;
    expect(s).not.toBeNull();
    expect(s.creatures.map((x) => [x.id, x.species, x.variant, x.rarity])).toEqual(v2.creatures.map((x) => [x.id, x.species, x.variant, x.rarity]));
    expect(s.points).toBe(123.5);
    expect(s.lifetime).toBe(900);
    expect(s.unlocks).toEqual(v2.unlocks);
    expect(s.incubator.eggs).toEqual(v2.incubator.eggs);
    expect(s.objectVariants).toEqual(v2.objectVariants);
    expect(s.settings.sound).toBe(false);
    expect(s.collection.tiles.some((t) => t.id === 't1')).toBe(true);
    expect(s.collection.tiles.some((t) => t.defId === 'shop:expand_pond' && !t.placed)).toBe(true);
  });
});

describe('Ledger', () => {
  const { moodBonus, sleepMultiplier, offlineCapHours, offlineEfficiency } = eco.passive;
  const awake = { basePerMinute: 10, rarity: 'common', joy: 0, sleeping: false };

  it('rates a creature by rarity, mood and sleep', () => {
    const l = new Ledger(eco, newSave(0));
    expect(l.rateOf(awake)).toBeCloseTo(10 * eco.rarities.common.pointsMultiplier);
    expect(l.rateOf({ ...awake, joy: 1 })).toBeCloseTo(10 * (1 + moodBonus));
    expect(l.rateOf({ ...awake, sleeping: true })).toBeCloseTo(10 * sleepMultiplier);
    expect(l.rateOf({ ...awake, rarity: 'rare' })).toBeCloseTo(10 * eco.rarities.rare.pointsMultiplier);
    expect(l.rateOf({ ...awake, rarity: 'not_a_rarity' })).toBeCloseTo(10);
  });

  it('banks whole points and carries the remainder', () => {
    const l = new Ledger(eco, newSave(0));
    const one = { basePerMinute: 60, rarity: 'common', joy: 0, sleeping: false }; // exactly 1 point a second
    l.tick(0.5, [one], 1);
    expect(l.state.points).toBe(0);
    l.tick(0.5, [one], 2);
    expect(l.state.points).toBe(1);
    for (let i = 0; i < 4; i++) l.tick(0.5, [one], 3 + i);
    expect(l.state.points).toBe(3);
    expect(l.state.lifetime).toBe(3);
    expect(l.state.lastSeen).toBe(6);
  });

  it('shows a popup now and then, never for nothing', () => {
    const l = new Ledger(eco, newSave(0));
    expect(l.tick(eco.passive.popupEvery[1] + 1, [{ ...awake, basePerMinute: 6 }], 1)).toBeGreaterThanOrEqual(1);
    const idle = new Ledger(eco, newSave(0));
    expect(idle.tick(1, [], 1)).toBe(0);
    expect(idle.state.points).toBe(0);
  });

  it('pays for time away at the offline efficiency, up to the cap', () => {
    const minute = 60000;
    const l = new Ledger(eco, { ...newSave(0), lastSeen: 0 });
    expect(l.offline(30 * minute, 10)).toEqual({ minutes: 30, points: Math.floor(30 * 10 * offlineEfficiency) });
    const long = l.offline(20 * 60 * minute, 10);
    expect(long.minutes).toBe(1200);
    expect(long.points).toBe(Math.floor(offlineCapHours * 60 * 10 * offlineEfficiency));
    expect(l.offline(-5 * minute, 10)).toEqual({ minutes: 0, points: 0 });
  });

  it('can be granted points directly', () => {
    const l = new Ledger(eco, newSave(0));
    l.grant(25);
    expect(l.state).toMatchObject({ points: 25, lifetime: 25 });
  });
});
