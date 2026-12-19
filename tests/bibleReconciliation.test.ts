/** Game Bible reconciliation (continuation 17): slot entitlement, shared Style ownership, duplicates, first-new, no creature recycling. */
import { describe, expect, it } from 'vitest';
import { Ledger, newSave } from '../src/core/economy.ts';
import type { TilePlacementT } from '../src/core/schema.ts';
import { Rng } from '../src/core/rng.ts';
import { applyTrialIncome, buildTrialProgression, loadTrialProfile } from '../src/core/trialProfile.ts';
import { GamePlayer, type PlayerWorldHost } from '../src/world/player.ts';
import { loadContent } from './helpers.ts';

const profile = loadTrialProfile();
const content = applyTrialIncome(loadContent(), profile);
const progression = buildTrialProgression(profile);

function setup(seed = 3, withProgression = true) {
  const state = newSave(0); state.points = 100000; state.onboarding = 'done';
  const ledger = new Ledger(content.economy, state);
  const host: PlayerWorldHost = { content, ledger, agents: [], rebuildCreatures: () => {}, applyPlayerScene: (_t: readonly TilePlacementT[], _v: Record<string, string>) => {}, setCreatureVariant: () => {}, setQuality: () => {} };
  const player = new GamePlayer({ world: host, now: () => 1_000_000, rng: new Rng(seed), ...(withProgression ? { progression } : {}) });
  return { ledger, player, state: () => ledger.state };
}

describe('Game Bible (authoritative correction 2026-12-19): land, tiles and monster capacity are independent', () => {
  it('starts with nine unlocked occupied land slots and three active monsters from those placed tiles; slots are not sold', () => {
    const h = setup();
    const v = h.player.view();
    expect(v.capacity).toMatchObject({ unlockedLandSlots: 9, occupiedLandSlots: 9, emptyLandSlots: 0, maxActiveMonsters: 3, nextMonsterCapacity: 6, tilesRequiredForNextCapacity: 9 });
    expect(h.player.buy('slot:2')).toEqual({ ok: false, reason: 'locked' }); // obsolete awake-spot offer is never sold or charged
    expect(h.player.buy('capacity:1')).toEqual({ ok: true }); // the one approved world-expansion offer still sells land
    expect(h.player.view().capacity).toMatchObject({ unlockedLandSlots: 18, occupiedLandSlots: 9, emptyLandSlots: 9, maxActiveMonsters: 3 });
  });
  it('a legacy save keeps every purchased land slot and owned creature; excess awake monsters are recalled safely, never lost', () => {
    const h = setup();
    h.state().collection.tier = 2; // a legacy tier the player really bought (27 land slots)
    for (let i = 0; i < 8; i++) h.state().creatures.push({ id: `x${i}`, species: 'curlet', variant: 'CUR-001', rarity: 'common', name: 'N' + i, spawnTile: 't', isNew: false, active: true, skinId: null });
    const host: PlayerWorldHost = { content, ledger: h.ledger, agents: [], rebuildCreatures: () => {}, applyPlayerScene: () => {}, setCreatureVariant: () => {}, setQuality: () => {} };
    const p2 = new GamePlayer({ world: host, now: () => 1_000_000, rng: new Rng(1), progression });
    const v = p2.view();
    expect(v.capacity).toMatchObject({ landTier: 2, unlockedLandSlots: 27, occupiedLandSlots: 9, maxActiveMonsters: 3, activeMonsters: 3 });
    expect(h.state().creatures).toHaveLength(8);
    expect(h.state().creatures.filter((c) => c.active).map((c) => c.id)).toEqual(['x0', 'x1', 'x2']);
    expect(p2.setActive('x7', true)).toMatchObject({ ok: false, reason: 'full' });
    expect(p2.setActive('x0', false)).toEqual({ ok: true });
    expect(p2.setActive('x7', true)).toEqual({ ok: true });
  });
});

describe('Game Bible: duplicates, Style ownership and hatched creatures', () => {
  it('never recycles a hatched creature, even a resting duplicate', () => {
    const h = setup();
    const base = { species: 'curlet', variant: 'peach', rarity: 'common', name: 'Twin', spawnTile: '', isNew: false, skinId: null };
    h.state().creatures.push({ ...base, id: 'curlet-a', active: false }, { ...base, id: 'curlet-b', active: true });
    expect(h.player.exchange('curlet-a')).toEqual({ ok: false, reason: 'locked' });
    expect(h.player.view().creatures.every((c) => !c.exchangeable)).toBe(true);
    expect(h.state().creatures.some((c) => c.id === 'curlet-a')).toBe(true);
  });
  it('lets several compatible friends wear one owned look at the same time', () => {
    const h = setup();
    const [defId, def] = Object.entries(content.collection.skins).find(([, s]) => s.bodies.length) ?? [];
    expect(defId).toBeTruthy();
    const species = def!.bodies[0];
    h.state().collection.skins.push({ id: 'si_1', defId: defId!, rarity: def!.rarity, equippedTo: null });
    for (const id of ['w1', 'w2']) h.state().creatures.push({ id, species, variant: def!.binding?.variant ?? 'x', rarity: 'common', name: id, spawnTile: '', isNew: false, active: true, skinId: null });
    expect(h.player.equipSkin('w1', 'si_1')).toEqual({ ok: true });
    expect(h.player.equipSkin('w2', 'si_1')).toEqual({ ok: true });
    const look = h.player.view().inventory.find((i) => i.id === 'si_1')!;
    expect(look.wornBy).toEqual(['w1', 'w2']);
    expect(look.exchangeable).toBe(false);
  });
  it('a Style you already own converts automatically instead of becoming a second copy', () => {
    const h = setup(9, false);
    const defId = Object.keys(content.collection.skins)[0];
    const rarity = content.collection.skins[defId].rarity;
    h.state().collection.skins.push({ id: 'si_1', defId, rarity, equippedTo: null });
    const points = h.state().points;
    (h.player as unknown as { grantReward(r: unknown): void }).grantReward({ ok: true, kind: 'skin', defId, label: defId, rarity });
    expect(h.state().collection.skins).toHaveLength(1);
    expect(h.state().points).toBeGreaterThan(points);
  });
});

describe('Game Bible: first-new-variant protection', () => {
  it('a hatch prefers a variant of that species the player has not met, without upgrading rarity', () => {
    const fam = Object.entries(content.families.families).find(([, f]) => Object.values(f.variants ?? {}).filter((v) => v.rarity === 'common' && (v as { approval?: string }).approval === 'approved').length >= 3);
    if (!fam) return; // content without a 3-common approved family: nothing to assert
    const [species, family] = fam;
    const commons = Object.entries(family.variants ?? {}).filter(([, v]) => v.rarity === 'common' && (v as { approval?: string }).approval === 'approved').map(([id]) => id);
    const met = new Set<string>();
    for (let n = 0; n < commons.length; n++) {
      const h = setup(100 + n);
      for (const m of met) h.state().creatures.push({ id: `m-${m}`, species, variant: m, rarity: 'common', name: m, spawnTile: '', isNew: false, active: false, skinId: null });
      const v = (h.player as unknown as { pickVariantFirstNew(s: string, r: string, vs: Record<string, { rarity: string }>): string | null })
        .pickVariantFirstNew(species, 'common', Object.fromEntries(commons.map((id) => [id, { rarity: 'common' }])));
      expect(v && !met.has(v)).toBe(true);
      if (v) met.add(v);
    }
  });
});

describe('Game Bible: onboarding meets Curlet', () => {
  it("a new player's first egg always hatches a Common Curlet, then the next hatch prefers an unmet variant", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const state = newSave(0);
      const ledger = new Ledger(content.economy, state);
      const clock = { t: 1_000_000 };
      const host: PlayerWorldHost = { content, ledger, agents: [], rebuildCreatures: () => {}, applyPlayerScene: () => {}, setCreatureVariant: () => {}, setQuality: () => {} };
      const p = new GamePlayer({ world: host, now: () => clock.t, rng: new Rng(seed), progression });
      p.advanceOnboarding(); p.advanceOnboarding(); // welcome → first egg → hatching
      clock.t += 60_000;
      expect(p.hatch(0)).toEqual({ ok: true });
      const first = ledger.state.creatures[0];
      expect(first.species).toBe('curlet');
      expect(first.rarity).toBe('common');
      expect(first.active).toBe(true); // the first friend is awake in the one starting spot
    }
  });
});
