/** R06 trial profile: the real catalog adapter + Player playing the full machine loop with candidate numbers. */
import { describe, expect, it } from 'vitest';
import { validateGachaCatalog, validateGachaPolicy } from '../src/core/gacha.ts';
import { Ledger, newSave } from '../src/core/economy.ts';
import type { PlayerEvent } from '../src/core/playerApi.ts';
import type { TilePlacementT } from '../src/core/schema.ts';
import { Rng } from '../src/core/rng.ts';
import { applyTrialIncome, buildGachaCatalog, buildTrialGachaConfig, loadTrialProfile } from '../src/core/trialProfile.ts';
import { GamePlayer, type PlayerWorldHost } from '../src/world/player.ts';
import { loadContent } from './helpers.ts';

const base = loadContent();
const profile = loadTrialProfile();
const content = applyTrialIncome(base, profile);

function setup(seed = 7, dew = 5000, now = { t: 1_000_000 }) {
  const initial = newSave(0);
  initial.points = dew;
  initial.onboarding = 'done';
  const ledger = new Ledger(content.economy, initial);
  const rebuilt: number[] = [];
  const host: PlayerWorldHost = { content, ledger, agents: [], rebuildCreatures: () => { rebuilt.push(1); }, applyPlayerScene: (_t: readonly TilePlacementT[], _v: Record<string, string>) => {}, setCreatureVariant: () => {}, setQuality: () => {} };
  const player = new GamePlayer({ world: host, now: () => now.t, rng: new Rng(seed), gacha: buildTrialGachaConfig(content, profile) });
  const events: PlayerEvent[] = [];
  player.on((e) => events.push(e));
  return { get state() { return ledger.state; }, ledger, player, events, now };
}

describe('trial profile and catalog adapter', () => {
  it('parses, validates, and never touches the live content', () => {
    const cfg = buildTrialGachaConfig(content, profile);
    expect(validateGachaPolicy(cfg.policy)).toEqual([]);
    expect(validateGachaCatalog(cfg.policy, cfg.catalog)).toEqual([]);
    expect(base.creature.economy.basePointsPerMinute).not.toBe(content.creature.economy.basePointsPerMinute);
    expect(content.creature.economy.basePointsPerMinute).toBe(5);
    expect(cfg.presentation.trial?.banner).toMatch(/not final/i);
  });

  it('creature machine rolls only human-approved native variants (the 8 provisional Grubbin stay out)', () => {
    const cfg = buildTrialGachaConfig(content, profile);
    const entries = cfg.catalog.machines.creature.pools.default.entries;
    const approved = entries.filter((e) => e.approval?.status === 'approved');
    expect(approved).toHaveLength(52);
    expect(entries.filter((e) => e.approval?.status !== 'approved').every((e) => e.grant?.kind === 'creature' && e.grant.species === 'grubbin')).toBe(true);
    expect(new Set(approved.map((e) => e.approval?.registry))).toEqual(new Set(['approved/approvals.jsonl']));
  });

  it('production mode fails closed: capsules are not on sale and no entry borrows trial approval', () => {
    const prod = buildGachaCatalog(base, 'production');
    expect(Object.values(prod.machines.habitat.pools).every((p) => !p.onSale)).toBe(true);
    expect(prod.machines.style.pools.default.onSale).toBe(false);
    const all = Object.values(prod.machines).flatMap((m) => Object.values(m.pools).flatMap((p) => p.entries));
    expect(all.some((e) => /TRIAL/.test(e.approval?.registry ?? ''))).toBe(false);
    const trial = buildGachaCatalog(base, 'trial');
    const trialEntries = trial.machines.habitat.pools.forest.entries;
    expect(trialEntries.every((e) => e.approval?.status === 'approved' && /TRIAL-FIXTURE/.test(e.approval.registry ?? ''))).toBe(true);
  });
});

describe('trial Player: complete machine loop', () => {
  it('seeds exactly one starter creature ticket and exposes all three machines with disclosed odds and pity', () => {
    const h = setup();
    const v = h.player.view().gacha!;
    expect(v.trial?.label).toBe('Trial economy');
    expect(v.machines.map((m) => m.id)).toEqual(['creature', 'habitat', 'style']);
    expect(v.machines[0].tickets).toBe(1);
    expect(v.machines.every((m) => m.pools.every((p) => p.available && p.odds.length === 5))).toBe(true);
    expect(v.machines[1].pools.map((p) => p.id).sort()).toEqual(['forest', 'park']);
    expect(v.machines[0].pools[0].pity.map((x) => [x.rarity, x.threshold, x.closeIn])).toEqual([['epic', 20, 20], ['legendary', 60, 60]]);
    expect(v.machines[1].pools[0].pity.map((x) => x.rarity)).toEqual(['rare', 'epic', 'legendary']);
    // re-creating the player on the same save never grants the starter ticket twice
    const again = new GamePlayer({ world: { content, ledger: h.ledger, agents: [], rebuildCreatures: () => {}, applyPlayerScene: () => {}, setCreatureVariant: () => {}, setQuality: () => {} }, rng: new Rng(1), gacha: buildTrialGachaConfig(content, profile) });
    expect(again.view().gacha!.machines[0].tickets).toBe(1);
  });

  it('a Creature Egg draw puts the decided result in the incubator; hatching reveals it without re-rolling', () => {
    const h = setup();
    const r = h.player.gacha!.draw('creature', 'default', 'op-egg-1', true);
    expect(r.ok).toBe(true);
    if (!r.ok || r.detail.kind !== 'draw') throw new Error('draw');
    expect(h.ledger.state.points).toBe(5000); // a ticket pays, no dew
    expect(h.player.view().gacha!.machines[0].tickets).toBe(0);
    const egg = h.state.incubator.eggs.find((e) => e.eggId === 'gacha:creature');
    expect(egg).toBeDefined();
    const [species, variant] = r.detail.record.rewardId.split(':');
    expect(egg!.fixed).toMatchObject({ species, variant, duplicate: false });
    // Candidate trial profile: no mandatory incubation wait. The egg is hatch-ready immediately (progress 100%), but is never auto-hatched.
    expect(h.player.view().eggs[0]).toMatchObject({ label: 'Creature Egg', ready: true, progress: 1, secondsLeft: 0, machine: { duplicate: false } });
    h.player.tick(); expect(h.events.some((e) => e.type === 'egg-ready' && e.slot === egg!.slot)).toBe(true);
    h.now.t += 30 * 60_000; expect(h.state.incubator.eggs.some((e) => e.slot === egg!.slot)).toBe(true); // optional holding: waiting never consumes the egg
    expect(h.player.hatch(egg!.slot).ok).toBe(true); // real reveal can happen at any time, without waiting
    const hatched = h.events.find((e) => e.type === 'hatched');
    expect(hatched).toMatchObject({ type: 'hatched', firstOfKind: true });
    const made = h.state.creatures.find((c) => c.species === species && c.variant === variant);
    expect(made).toBeDefined();
    expect(h.state.incubator.eggs).toHaveLength(0);
    // same opId replays the stored outcome with no second charge/egg
    expect(h.player.gacha!.draw('creature', 'default', 'op-egg-1', true)).toEqual(r);
    expect(h.state.incubator.eggs).toHaveLength(0);
  });

  it('refuses a Creature Egg draw before charging when the incubator is full', () => {
    const h = setup();
    h.state.incubator.slots = 1;
    expect(h.player.gacha!.draw('creature', 'default', 'a')).toMatchObject({ ok: true });
    const before = h.ledger.state.points;
    const denied = h.player.gacha!.draw('creature', 'default', 'b');
    expect(denied).toEqual({ ok: false, reason: 'full' });
    expect(h.ledger.state.points).toBe(before);
    expect(h.player.view().gacha!.machines[0].blockedReason).toMatch(/incubator is full/i);
  });

  it('duplicate eggs are kept (not auto-converted) and can be traded for Stardust before hatching — never once hatched', () => {
    const h = setup(3, 1_000_000);
    h.state.incubator.slots = 3;
    let dupSlot = -1;
    for (let i = 0; i < 400 && dupSlot < 0; i++) {
      const r = h.player.gacha!.draw('creature', 'default', `d${i}`);
      if (!r.ok || r.detail.kind !== 'draw') throw new Error('draw ' + JSON.stringify(r));
      const egg = h.state.incubator.eggs[h.state.incubator.eggs.length - 1];
      if (r.detail.record.duplicate) {
        expect(r.detail.record.kept).toBe(true);
        expect(r.detail.record.stardustReturned).toBe(0);
        expect(egg.fixed!.duplicate).toBe(true);
        dupSlot = egg.slot;
      } else {
        h.now.t += 3 * 60_000;
        expect(h.player.hatch(egg.slot).ok).toBe(true); // own it so a later roll of it is a duplicate
      }
    }
    expect(dupSlot).toBeGreaterThanOrEqual(0);
    const star = h.ledger.state.gacha.stardust;
    expect(h.player.view().eggs.find((e) => e.slot === dupSlot)!.machine).toMatchObject({ duplicate: true });
    expect(h.player.gacha!.exchangeEgg(dupSlot, 'x1')).toEqual({ ok: true });
    expect(h.ledger.state.gacha.stardust).toBeGreaterThan(star);
    expect(h.state.incubator.eggs.find((e) => e.slot === dupSlot)).toBeUndefined();
    // a first-of-kind egg is never destroyed
    h.state.incubator.eggs = [];
    const first = h.player.gacha!.draw('creature', 'default', 'first-new');
    expect(first.ok).toBe(true);
    const slot = h.state.incubator.eggs[0].slot;
    if (!h.state.incubator.eggs[0].fixed!.duplicate) expect(h.player.gacha!.exchangeEgg(slot)).toEqual({ ok: false, reason: 'locked' });
  });

  it('habitat draw keeps a duplicate as a placeable copy, spare copies recycle into Stardust, hatched creatures cannot be exchanged', () => {
    const h = setup(11, 1_000_000);
    let dupId: string | null = null;
    const inventory = () => h.player.view().inventory;
    for (let i = 0; i < 300 && !dupId; i++) {
      const r = h.player.gacha!.draw('habitat', 'forest', `h${i}`);
      if (!r.ok || r.detail.kind !== 'draw') throw new Error('draw ' + JSON.stringify(r));
      if (r.detail.record.duplicate) {
        expect(r.detail.record.kept).toBe(true);
        dupId = r.detail.record.rewardId;
      }
    }
    expect(dupId).not.toBeNull();
    const spare = inventory().find((i) => i.exchangeable);
    expect(spare).toBeDefined();
    const star = h.ledger.state.gacha.stardust;
    const dew = h.ledger.state.points;
    expect(h.player.exchange(spare!.id)).toEqual({ ok: true });
    expect(h.ledger.state.gacha.stardust).toBeGreaterThan(star);
    expect(h.ledger.state.points).toBe(dew); // recycling pays Stardust, never Dew
    h.state.creatures.push({ id: 'c1', species: 'curlet', variant: 'CUR-001', rarity: 'common', name: 'A', spawnTile: 't', isNew: false, active: false, skinId: null }, { id: 'c2', species: 'curlet', variant: 'CUR-001', rarity: 'common', name: 'B', spawnTile: 't', isNew: false, active: false, skinId: null });
    expect(h.player.view().creatures.every((c) => !c.exchangeable)).toBe(true);
    expect(h.player.exchange('c1')).toEqual({ ok: false, reason: 'locked' });
  });

  it('Stardust exchange picks a missing approved reward (instant creature) and lists choices per rarity', () => {
    const h = setup();
    h.ledger.state.gacha = { ...h.ledger.state.gacha, stardust: 300 };
    const common = h.player.view().gacha!.exchange.find((x) => x.rarity === 'common')!;
    expect(common.cost).toBe(10);
    const pick = common.choices.find((c) => c.machineId === 'creature' && !c.owned)!;
    const r = h.player.gacha!.exchange('common', pick.id, 'default', 'ex1');
    expect(r.ok).toBe(true);
    expect(h.ledger.state.gacha.stardust).toBe(290);
    const [species, variant] = pick.id.split(':');
    expect(h.state.creatures.some((c) => c.species === species && c.variant === variant)).toBe(true);
    expect(h.player.view().gacha!.exchange.find((x) => x.rarity === 'common')!.choices.find((c) => c.id === pick.id)!.owned).toBe(true);
  });

  it('theme pity is tracked per habitat theme and shown as progress', () => {
    const h = setup(5, 1_000_000);
    for (let i = 0; i < 5; i++) h.player.gacha!.draw('habitat', 'forest', `p${i}`);
    const v = h.player.view().gacha!.machines.find((m) => m.id === 'habitat')!;
    const forest = v.pools.find((p) => p.id === 'forest')!;
    const park = v.pools.find((p) => p.id === 'park')!;
    expect(park.pity.every((x) => x.since === 0)).toBe(true);
    expect(forest.pity.find((x) => x.rarity === 'rare')!.since).toBeLessThanOrEqual(5);
    expect(h.player.view().gacha!.history.length).toBe(5);
    expect(h.player.view().gacha!.history[0].seq).toBe(5);
  });
});
