import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng.ts';
import {
  GACHA_SCHEMA_VERSION, drawGacha, exchangeStardust, gachaDisclosure, gachaSaleIssues, grantGachoTickets, newGachaState,
  normalizeGachaState, validateGachaCatalog, validateGachaPolicy,
  type GachaCatalog, type GachaEntry, type GachaMachinePolicy, type GachaPolicy, type GachaState,
} from '../src/core/gacha.ts';

class FixedRng extends Rng {
  private readonly value: number;
  constructor(value: number) { super(1); this.value = value; }
  override next(): number { return this.value; }
}
class TrackingRng extends Rng {
  calls = 0;
  override next(): number { this.calls++; return super.next(); }
}

const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary'] as const;
const approved = (id: string, rarity: string, registry = 'approved/test-registry.jsonl'): GachaEntry => ({ id, rarity, approval: { status: 'approved', registry } });
const entries: GachaEntry[] = [
  approved('curlet', 'common'), approved('pipkin', 'common'), approved('puddlim', 'uncommon'),
  approved('cinderpuff', 'rare'), approved('nimbus', 'epic'), approved('noctule', 'legendary'),
];

function policy(over: Partial<GachaPolicy> = {}): GachaPolicy {
  return {
    schemaVersion: GACHA_SCHEMA_VERSION,
    rarities: [...RARITIES],
    stardust: {
      duplicateReturns: { common: 1, uncommon: 2, rare: 4, epic: 10, legendary: 25 },
      exchangeCosts: { common: 10, uncommon: 20, rare: 40, epic: 100, legendary: 250 },
    },
    historyLimit: 100,
    machines: {
      creature: { kind: 'creature', dewCost: 120, weights: { common: 60, uncommon: 25, rare: 10, epic: 4, legendary: 1 }, pity: { epic: 20, legendary: 60 }, newFirst: true, counterScope: 'machine' },
      habitat: { kind: 'habitat', dewCost: 150, weights: { common: 60, uncommon: 25, rare: 10, epic: 4, legendary: 1 }, pity: { rare: 10, epic: 20, legendary: 60 }, newFirst: true, counterScope: 'theme' },
      style: { kind: 'style', dewCost: 90, weights: { common: 60, uncommon: 25, rare: 10, epic: 4, legendary: 1 }, newFirst: true, counterScope: 'machine' },
    },
    ...over,
  };
}
function catalog(): GachaCatalog {
  return {
    schemaVersion: GACHA_SCHEMA_VERSION,
    machines: {
      creature: { pools: { default: { onSale: true, entries } } },
      habitat: { pools: { forest: { onSale: true, entries }, meadow: { onSale: true, entries } } },
      style: { pools: { default: { onSale: true, entries } } },
    },
  };
}
const req = (over: Partial<{ machineId: string; poolId: string; useTicket: boolean; dewBalance: number; at: number }> = {}) => ({ machineId: 'creature', dewBalance: 1000, at: 1700000000000, ...over });
const owned = (...ids: string[]) => new Set(ids);
const okDraw = (result: ReturnType<typeof drawGacha>) => { if (!result.ok) throw new Error('expected draw ok, got ' + result.reason); return result; };

/** A one-rarity machine fixture keeps duplicate/exchange tests independent of weighted rolls. */
function singleRarity(rarity: string, newFirst = false): { p: GachaPolicy; c: GachaCatalog } {
  const base = policy();
  const p: GachaPolicy = { ...base, machines: { test: { kind: 'style', dewCost: 10, weights: { [rarity]: 1 }, newFirst, counterScope: 'machine' } } };
  return { p, c: { schemaVersion: GACHA_SCHEMA_VERSION, machines: { test: { pools: { default: { onSale: true, entries: [approved('only', rarity)] } } } } } };
}

describe('R04 gacha policy and fail-closed eligibility', () => {
  it('ships a coherent versioned policy and catalog with trial wallet tables', () => {
    expect(newGachaState()).toEqual({ schemaVersion: 1, stardust: 0, tickets: {}, counters: {}, history: [], nextSeq: 0 });
    expect(validateGachaPolicy(policy())).toEqual([]);
    expect(validateGachaCatalog(policy(), catalog())).toEqual([]);
    expect(policy().stardust.duplicateReturns).toEqual({ common: 1, uncommon: 2, rare: 4, epic: 10, legendary: 25 });
    expect(policy().stardust.exchangeCosts).toEqual({ common: 10, uncommon: 20, rare: 40, epic: 100, legendary: 250 });
  });

  it('refuses every unapproved or incomplete pool without consuming RNG', () => {
    const base = catalog();
    for (const entry of [
      { id: 'draft', rarity: 'legendary', approval: { status: 'draft' as const } },
      { id: 'missing-registry', rarity: 'legendary', approval: { status: 'approved' as const } },
      { id: 'blank-registry', rarity: 'legendary', approval: { status: 'approved' as const, registry: '   ' } },
      { id: 'provisional', rarity: 'legendary', approval: { status: 'provisional' as const, registry: 'approved/test.jsonl' } },
    ]) {
      const c = { ...base, machines: { ...base.machines, creature: { pools: { default: { onSale: true, entries: [...entries.filter((e) => e.rarity !== 'legendary'), entry] } } } } };
      const rng = new TrackingRng(7);
      expect(gachaSaleIssues(policy(), c, 'creature').some((s) => s.includes('no approved rewards for legendary'))).toBe(true);
      expect(drawGacha(policy(), c, newGachaState(), owned(), req(), rng)).toEqual({ ok: false, reason: 'no-approved-rewards' });
      expect(rng.calls).toBe(0);
    }
    const off = base.machines.creature.pools.default;
    const closed = { ...base, machines: { ...base.machines, creature: { pools: { default: { ...off, onSale: false } } } } };
    const rng = new TrackingRng(7);
    expect(drawGacha(policy(), closed, newGachaState(), owned(), req(), rng)).toEqual({ ok: false, reason: 'unavailable' });
    expect(rng.calls).toBe(0);
    expect(gachaSaleIssues(policy(), closed, 'creature').some((s) => s.includes('not on sale'))).toBe(true);
    expect(gachaSaleIssues(policy(), closed, 'unknown')).toEqual(['unknown machine unknown']);
    expect(gachaSaleIssues(policy(), closed, 'creature', 'missing')).toEqual(['unknown pool creature:missing']);
  });

  it('treats an unapproved price as unavailable before RNG or dew movement', () => {
    const p = policy();
    const unpriced: GachaPolicy = { ...p, machines: { ...p.machines, creature: { ...p.machines.creature, dewCost: null } } };
    const rng = new TrackingRng(7);
    expect(validateGachaPolicy(unpriced)).toEqual([]);
    expect(gachaSaleIssues(unpriced, catalog(), 'creature')).toContain('creature: price not approved');
    expect(drawGacha(unpriced, catalog(), newGachaState(), owned(), req({ dewBalance: 999999 }), rng)).toEqual({ ok: false, reason: 'unavailable' });
    expect(rng.calls).toBe(0);
    expect(validateGachaPolicy({ ...p, rarities: ['common', 'common'] }).length).toBeGreaterThan(0);
    expect(validateGachaPolicy({ ...p, schemaVersion: 2 as never })).toEqual(['schemaVersion must be 1']);
    expect(validateGachaCatalog(p, { ...catalog(), schemaVersion: 2 as never })).toEqual(['catalog schemaVersion must be 1']);
  });

  it('only accepts approved exact entries and rejects malformed catalogs', () => {
    const p = policy();
    const c = catalog();
    const mixed: GachaCatalog = { ...c, machines: { ...c.machines, creature: { pools: { default: { onSale: true, entries: [...entries, approved('typed-but-unknown', 'mythic')] } } } } };
    expect(gachaSaleIssues(p, mixed, 'creature')).toContain('creature/default: entry typed-but-unknown has unknown rarity');
    expect(validateGachaCatalog(p, { ...c, machines: { ...c.machines, exotic: { pools: { default: { onSale: false, entries: [] } } } } })).toContain('catalog has unknown machine exotic');
  });
});

describe('immutable draw, tender and persisted-state semantics', () => {
  it('rolls an approved entry with two RNG draws, immutable inputs, dew delta and persisted outcome', () => {
    const p = policy();
    const c = catalog();
    const before = newGachaState();
    const snapshot = JSON.stringify(before);
    const rng = new TrackingRng(42);
    const r = okDraw(drawGacha(p, c, before, owned('curlet'), req(), rng));
    expect(rng.calls).toBe(2);
    expect(JSON.stringify(before)).toBe(snapshot);
    expect(r.dewDelta).toBe(-120);
    expect(r.state.stardust).toBe(0);
    expect(r.record).toMatchObject({ seq: 1, machineId: 'creature', poolId: 'default', rewardId: 'puddlim', rarity: 'uncommon', duplicate: false, ticketUsed: false, dewDelta: -120, guarantee: null });
    expect(r.state.history).toEqual([r.record]);
    expect(r.state.counters.creature).toEqual({ epic: 1, legendary: 1 });
    expect(r.state.nextSeq).toBe(1);
  });

  it('never charges or rolls on insufficient dew, but exact dew succeeds', () => {
    const rng = new TrackingRng(5);
    expect(drawGacha(policy(), catalog(), newGachaState(), owned(), req({ dewBalance: 119 }), rng)).toEqual({ ok: false, reason: 'insufficient-dew' });
    expect(drawGacha(policy(), catalog(), newGachaState(), owned(), req({ dewBalance: Number.NaN }), rng)).toEqual({ ok: false, reason: 'insufficient-dew' });
    expect(rng.calls).toBe(0);
    expect(okDraw(drawGacha(policy(), catalog(), newGachaState(), owned(), req({ dewBalance: 120 }), rng)).dewDelta).toBe(-120);
  });

  it('consumes a ticket instead of dew, decrements to zero and rejects an empty ticket tender', () => {
    const seeded = grantGachoTickets(grantGachoTickets(newGachaState(), 'creature', 1), 'style', 2);
    expect(seeded.tickets).toEqual({ creature: 1, style: 2 });
    const first = okDraw(drawGacha(policy(), catalog(), seeded, owned(), req({ useTicket: true, dewBalance: 0 }), new TrackingRng(2)));
    expect(first.record.ticketUsed).toBe(true);
    expect(first.dewDelta).toBe(0);
    expect(first.state.tickets).toEqual({ style: 2 });
    const rng = new TrackingRng(2);
    expect(drawGacha(policy(), catalog(), first.state, owned(), req({ useTicket: true, dewBalance: 9999 }), rng)).toEqual({ ok: false, reason: 'insufficient-tickets' });
    expect(rng.calls).toBe(0);
    expect(grantGachoTickets(seeded, 'creature', -1)).toBe(seeded);
  });

  it('retains bounded newest history and resumes sequence/pity/stardust exactly after JSON reload', () => {
    const p = policy({ historyLimit: 2 });
    let state: GachaState = newGachaState();
    for (let i = 0; i < 3; i++) state = okDraw(drawGacha(p, catalog(), state, owned('curlet', 'pipkin', 'puddlim', 'cinderpuff', 'nimbus', 'noctule'), req({ at: 100 + i }), new TrackingRng(10 + i))).state;
    expect(state.history.map((r) => r.seq)).toEqual([2, 3]);
    expect(state.nextSeq).toBe(3);
    const reloaded = normalizeGachaState(JSON.parse(JSON.stringify(state)));
    expect(reloaded).toEqual(state);
    const next = okDraw(drawGacha(p, catalog(), reloaded, owned('curlet', 'pipkin', 'puddlim', 'cinderpuff', 'nimbus', 'noctule'), req({ at: 500 }), new TrackingRng(22)));
    expect(next.record.seq).toBe(4);
    expect(next.state.history.map((r) => r.seq)).toEqual([3, 4]);
    expect(next.state.nextSeq).toBe(4);
  });

  it('normalizes malformed/null cached state inside draw, exchange and ticket helpers without throwing or leaking bad rows', () => {
    const nullDraw = okDraw(drawGacha(policy(), catalog(), null as unknown as GachaState, owned(), req(), new TrackingRng(42)));
    expect(nullDraw.state.counters).toEqual({ creature: { epic: 1, legendary: 1 } });
    expect(nullDraw.state.history).toHaveLength(1);
    const dirty = { stardust: Number.NaN, tickets: { creature: 1, style: -2 }, counters: { creature: { epic: -5, legendary: 2.5 }, style: { x: -2 }, ghost: 'bad' }, history: 'oops', nextSeq: -9 } as unknown as GachaState;
    const cleaned = okDraw(drawGacha(policy(), catalog(), dirty, owned(), req({ useTicket: true, dewBalance: 0 }), new TrackingRng(42)));
    expect(cleaned.dewDelta).toBe(0);
    expect(cleaned.state.stardust).toBe(0);
    expect(cleaned.state.tickets).toEqual({});
    expect(cleaned.state.counters).toEqual({ creature: { epic: 1, legendary: 1 }, style: {} });
    expect(cleaned.state.nextSeq).toBe(1);
    expect(cleaned.state.history.map((r) => r.seq)).toEqual([1]);
    for (const bad of [Number.NaN, Infinity, -Infinity, null]) {
      expect(exchangeStardust(policy(), { ...newGachaState(), stardust: bad } as GachaState, 'common')).toEqual({ ok: false, reason: 'insufficient-stardust' });
    }
    expect(exchangeStardust(policy(), null as unknown as GachaState, 'common')).toEqual({ ok: false, reason: 'insufficient-stardust' });
    const fractional = exchangeStardust(policy(), { ...newGachaState(), stardust: 15.7 }, 'common');
    expect(fractional.ok).toBe(true);
    if (fractional.ok) expect(fractional.state.stardust).toBe(5);
    const granted = grantGachoTickets({ stardust: 0 } as unknown as GachaState, 'creature', 2);
    expect(granted.tickets).toEqual({ creature: 2 });
    expect(granted.stardust).toBe(0);
  });

  it('bounds normalized history to the supplied policy limit and prevents sequence reuse from malformed counters', () => {
    const record = (seq: number) => ({ seq, at: seq, machineId: 'creature', poolId: 'default', rarity: 'common', rewardId: 'curlet', duplicate: false, stardustReturned: 0, ticketUsed: false, dewDelta: -120, guarantee: null });
    const many = Array.from({ length: 500 }, (_, i) => record(i + 1));
    const bounded = normalizeGachaState({ history: many, nextSeq: -4 }, 100);
    expect(bounded.history).toHaveLength(100);
    expect(bounded.history[0].seq).toBe(401);
    expect(bounded.history[99].seq).toBe(500);
    expect(bounded.nextSeq).toBe(500);
    const reopened = okDraw(drawGacha(policy(), catalog(), bounded, owned(), req(), new TrackingRng(6)));
    expect(reopened.record.seq).toBe(501);
    expect(reopened.state.history).toHaveLength(100);
    expect(reopened.state.history[0].seq).toBe(402);
    expect(reopened.state.history[99].seq).toBe(501);
    expect(normalizeGachaState({ history: [{ ...record(1), duplicate: 'yes' }, { ...record(2), at: Number.NaN }, record(3)] }, 2).history.map((r) => r.seq)).toEqual([3]);
  });

  it('treats prototype-chain identifiers as unknown without throwing or consuming RNG', () => {
    for (const poolId of ['__proto__', 'constructor', 'toString']) {
      const rng = new TrackingRng(3);
      expect(drawGacha(policy(), catalog(), newGachaState(), owned(), req({ poolId }), rng)).toEqual({ ok: false, reason: 'unknown-pool' });
      expect(rng.calls).toBe(0);
      expect(gachaSaleIssues(policy(), catalog(), 'creature', poolId)).toEqual(['unknown pool creature:' + poolId]);
    }
    expect(drawGacha(policy(), catalog(), newGachaState(), owned(), req({ machineId: 'toString' }), new TrackingRng(3))).toEqual({ ok: false, reason: 'unknown-machine' });
    expect(gachaDisclosure(policy(), newGachaState(), 'toString')).toBeNull();
    expect(gachaDisclosure(policy(), null as unknown as GachaState, 'creature')).not.toBeNull();
  });

  it('normalizes malformed cached state defensively without inventing balances', () => {
    const raw = { stardust: -9, tickets: { creature: -1, style: 2.5, valid: 3 }, counters: { creature: { epic: -2, legendary: 4.7, ok: 6 } }, history: [null, { bad: true }], nextSeq: -4 };
    const n = normalizeGachaState(raw);
    expect(n.stardust).toBe(0);
    expect(n.tickets).toEqual({ valid: 3 });
    expect(n.counters).toEqual({ creature: { ok: 6 } });
    expect(n.history).toEqual([]);
    expect(n.nextSeq).toBe(0);
  });
});

describe('first-new protection and duplicate Stardust', () => {
  it('prefers a missing reward within the rolled rarity before any duplicate', () => {
    const p = policy({ machines: { ...policy().machines, creature: { ...policy().machines.creature, weights: { common: 1, uncommon: 0, rare: 0, epic: 0, legendary: 0 }, pity: {} } } });
    const c = catalog();
    const first = okDraw(drawGacha(p, c, newGachaState(), owned('curlet'), req(), new FixedRng(0.01)));
    expect(first.record).toMatchObject({ rewardId: 'pipkin', duplicate: false, stardustReturned: 0 });
    const duplicate = okDraw(drawGacha(p, c, newGachaState(), owned('curlet', 'pipkin'), req(), new FixedRng(0.01)));
    expect(duplicate.record).toMatchObject({ rewardId: 'curlet', duplicate: true, stardustReturned: 1, rarity: 'common' });
    expect(duplicate.state.stardust).toBe(1);
  });

  it('does not upgrade rarity to find something new, and newFirst false permits duplicates before completion', () => {
    const p = policy({ machines: { ...policy().machines, creature: { ...policy().machines.creature, weights: { common: 1, uncommon: 1, rare: 0, epic: 0, legendary: 0 }, pity: {} } } });
    const c = catalog();
    // Fixed 0.01 chooses the first offered rarity (common). Both commons owned, uncommon is still missing.
    const r = okDraw(drawGacha(p, c, newGachaState(), owned('curlet', 'pipkin'), req(), new FixedRng(0.01)));
    expect(r.record).toMatchObject({ rarity: 'common', rewardId: 'curlet', duplicate: true, stardustReturned: 1 });
    const plain = policy({ machines: { ...policy().machines, creature: { ...policy().machines.creature, weights: { common: 1, epic: 0, legendary: 0, uncommon: 0, rare: 0 }, newFirst: false, pity: {} } } });
    const picked = okDraw(drawGacha(plain, c, newGachaState(), owned('pipkin'), req(), new FixedRng(0.01)));
    expect(picked.record).toMatchObject({ rewardId: 'curlet', duplicate: false, stardustReturned: 0 });
  });

  it.each([['common', 1], ['uncommon', 2], ['rare', 4], ['epic', 10], ['legendary', 25]] as const)('returns the trial Stardust for a duplicate %s reward (%i)', (rarity, expected) => {
    const { p, c } = singleRarity(rarity);
    const r = okDraw(drawGacha(p, c, { ...newGachaState(), stardust: 7 }, owned('only'), req({ machineId: 'test' }), new FixedRng(0.5)));
    expect(r.record).toMatchObject({ rarity, rewardId: 'only', duplicate: true, stardustReturned: expected });
    expect(r.state.stardust).toBe(7 + expected);
    expect(r.state.history[0]).toMatchObject({ duplicate: true, stardustReturned: expected });
  });
});

describe('pity counters, priority and resets', () => {
  const only = (): { p: GachaPolicy; c: GachaCatalog } => {
    const p: GachaPolicy = { ...policy(), rarities: [...RARITIES], machines: { creature: { kind: 'creature', dewCost: 1, weights: { common: 1, epic: 1, legendary: 1 }, pity: { epic: 20, legendary: 60 }, newFirst: false, counterScope: 'machine' } } };
    return { p, c: { schemaVersion: 1, machines: { creature: { pools: { default: { onSale: true, entries: [approved('c', 'common'), approved('e', 'epic'), approved('l', 'legendary')] } } } } } };
  };

  it('guarantees epic on draw 20, resets its counter, then gives legendary priority and resets every lower counter on draw 60', () => {
    const { p, c } = only();
    let state = newGachaState();
    const rarities: string[] = [];
    const guarantees: (string | null)[] = [];
    for (let draw = 1; draw <= 60; draw++) {
      const r = okDraw(drawGacha(p, c, state, owned(), req({ dewBalance: 999, at: draw }), new FixedRng(0.01)));
      state = r.state;
      rarities.push(r.record.rarity);
      guarantees.push(r.record.guarantee);
      if (draw === 19) expect(state.counters.creature).toEqual({ epic: 19, legendary: 19 });
      if (draw === 20) { expect(r.record).toMatchObject({ rarity: 'epic', guarantee: 'epic' }); expect(state.counters.creature).toEqual({ epic: 0, legendary: 20 }); }
      if (draw === 39) expect(state.counters.creature).toEqual({ epic: 19, legendary: 39 });
      if (draw === 40) { expect(r.record).toMatchObject({ rarity: 'epic', guarantee: 'epic' }); expect(state.counters.creature).toEqual({ epic: 0, legendary: 40 }); }
      if (draw === 59) expect(state.counters.creature).toEqual({ epic: 19, legendary: 59 });
    }
    expect(rarities.slice(0, 19).every((r) => r === 'common')).toBe(true);
    expect(rarities.filter((r) => r === 'epic')).toHaveLength(2);
    expect(rarities[19]).toBe('epic'); expect(rarities[39]).toBe('epic'); expect(rarities[59]).toBe('legendary');
    expect(guarantees[59]).toBe('legendary');
    expect(guarantees.filter((g) => g === 'epic')).toHaveLength(2);
    expect(state.counters.creature).toEqual({ epic: 0, legendary: 0 });
    expect(state.history[state.history.length - 1]).toMatchObject({ seq: 60, rarity: 'legendary', guarantee: 'legendary' });
  });

  it('a natural legendary resets epic pity too, and a natural epic does not reset legendary pity', () => {
    const epicRng = new FixedRng(0.34); // offered common(1)+epic(1)+legendary(1): r=1.02 → epic
    const e = okDraw(drawGacha(policy(), catalog(), { ...newGachaState(), counters: { creature: { epic: 19, legendary: 59 } } }, owned(), req(), epicRng));
    // Both thresholds are due here, so this is a forced legendary, not a natural epic.
    expect(e.record.rarity).toBe('legendary'); expect(e.record.guarantee).toBe('legendary');
    // Only epic is due; a natural legendary landing while epic is forced still resets both epic and legendary counters.
    const natural = okDraw(drawGacha(only().p, only().c, { ...newGachaState(), counters: { creature: { epic: 19, legendary: 3 } } }, owned(), req(), new FixedRng(0.8)));
    expect(natural.record.rarity).toBe('legendary');
    expect(natural.record.guarantee).toBe('epic');
    expect(natural.state.counters.creature).toEqual({ epic: 0, legendary: 0 });
    // Not forced: an ordinary epic resets epic pity but only advances legendary pity by one.
    const ordinaryEpic = okDraw(drawGacha(only().p, only().c, { ...newGachaState(), counters: { creature: { epic: 5, legendary: 3 } } }, owned(), req(), new FixedRng(0.5)));
    expect(ordinaryEpic.record).toMatchObject({ rarity: 'epic', guarantee: null });
    expect(ordinaryEpic.state.counters.creature).toEqual({ epic: 0, legendary: 4 });
  });

  it('keeps habitat pity counters per chosen theme and uses the same thresholds for disclosure', () => {
    const p = policy({ machines: { habitat: { ...policy().machines.habitat, weights: { common: 1, rare: 1, epic: 1, legendary: 1 } } } });
    const c = { ...catalog(), machines: { ...catalog().machines, habitat: { pools: { forest: { onSale: true, entries: [approved('c', 'common'), approved('r', 'rare'), approved('e', 'epic'), approved('l', 'legendary')] }, meadow: { onSale: true, entries: [approved('c', 'common'), approved('r', 'rare'), approved('e', 'epic'), approved('l', 'legendary')] } } } } };
    let state = newGachaState();
    for (let i = 1; i <= 9; i++) state = okDraw(drawGacha(p, c, state, owned(), req({ machineId: 'habitat', poolId: 'forest', at: i }), new FixedRng(0.01))).state;
    expect(state.counters['habitat:forest']).toEqual({ rare: 9, epic: 9, legendary: 9 });
    expect(state.counters['habitat:meadow']).toBeUndefined();
    const disclosure = gachaDisclosure(p, state, 'habitat', 'forest');
    expect(disclosure).toEqual({ basePercent: { common: 25, rare: 25, epic: 25, legendary: 25 }, pity: { rare: 10, epic: 20, legendary: 60 }, closeIn: { rare: 1, epic: 11, legendary: 51 }, newFirst: true });
    // Choosing another theme creates its own counter and does not disturb forest.
    const other = okDraw(drawGacha(p, c, state, owned(), req({ machineId: 'habitat', poolId: 'meadow', at: 10 }), new FixedRng(0.01)));
    expect(other.record.rarity).toBe('common');
    expect(other.state.counters['habitat:meadow']).toEqual({ rare: 1, epic: 1, legendary: 1 });
    expect(other.state.counters['habitat:forest']).toEqual({ rare: 9, epic: 9, legendary: 9 });
    const guaranteed = okDraw(drawGacha(p, c, state, owned(), req({ machineId: 'habitat', poolId: 'forest', at: 11 }), new FixedRng(0.01)));
    expect(guaranteed.record).toMatchObject({ rarity: 'rare', guarantee: 'rare', poolId: 'forest' });
    expect(guaranteed.state.counters['habitat:forest']).toEqual({ rare: 0, epic: 10, legendary: 10 });
    expect(guaranteed.state.counters['habitat:meadow']).toBeUndefined();
  });
});

describe('Stardust exchange sink and candidate trial table', () => {
  it.each([['common', 10], ['uncommon', 20], ['rare', 40], ['epic', 100], ['legendary', 250]] as const)('charges the exact trial exchange price for a %s reward and refuses one short', (rarity, cost) => {
    const p = policy();
    const oneShort = exchangeStardust(p, { ...newGachaState(), stardust: cost - 1 }, rarity);
    expect(oneShort).toEqual({ ok: false, reason: 'insufficient-stardust' });
    const before = { ...newGachaState(), stardust: cost + 3 };
    const r = exchangeStardust(p, before, rarity);
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.cost).toBe(cost); expect(r.state.stardust).toBe(3); expect(before.stardust).toBe(cost + 3); }
    expect(exchangeStardust(p, newGachaState(), 'mythic')).toEqual({ ok: false, reason: 'unknown-rarity' });
    expect(exchangeStardust({ ...p, historyLimit: 0 }, newGachaState(), rarity)).toEqual({ ok: false, reason: 'invalid-policy' });
  });

  it('keeps the non-live candidate direction document aligned with the engine trial tables', () => {
    const raw = JSON.parse(fs.readFileSync('docs/production/candidates/r04-gacha-trial-v1.json', 'utf8'));
    expect(raw).toMatchObject({ status: 'candidate-not-live', schemaVersion: 1, expectedStardust: { duplicateReturns: policy().stardust.duplicateReturns, exchangeCosts: policy().stardust.exchangeCosts } });
    expect(raw.machines.creature.pity).toEqual({ epic: 20, legendary: 60 });
    expect(raw.machines.habitat.pity).toEqual({ rare: 10, epic: 20, legendary: 60 });
    expect(raw.machines.creature.dewCost).toBeNull();
    expect(raw.machines.habitat.dewCost).toBeNull();
  });
});

