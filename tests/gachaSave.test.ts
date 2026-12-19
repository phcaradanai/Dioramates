/** Continuation 06: additive gacha state survives save normalization, legacy v4 migration and real Player transactions. */
import { describe, expect, it } from 'vitest';
import { Ledger, ensureCollection, newSave, parseSave, type SaveState } from '../src/core/economy.ts';
import { newGachaState, type GachaDrawRecord, type GachaState } from '../src/core/gacha.ts';
import { Rng } from '../src/core/rng.ts';
import { GamePlayer, type PlayerWorldHost } from '../src/world/player.ts';
import type { Content, TilePlacementT } from '../src/core/schema.ts';
import { loadContent } from './helpers.ts';

const content: Content = loadContent();
const sampleRecord: GachaDrawRecord = {
  seq: 1, at: 1700000000000, machineId: 'creature', poolId: 'default', rarity: 'common', rewardId: 'curlet',
  duplicate: false, stardustReturned: 0, ticketUsed: false, dewDelta: -120, guarantee: null,
};
const populated: GachaState = {
  schemaVersion: 1, stardust: 15, tickets: { creature: 2 }, counters: { creature: { epic: 3, legendary: 7 } }, history: [sampleRecord], nextSeq: 1,
};
function host(content: Content, state: SaveState): PlayerWorldHost {
  const ledger = new Ledger(content.economy, state);
  return {
    content, ledger, agents: [],
    rebuildCreatures: () => {}, applyPlayerScene: (_t: readonly TilePlacementT[], _v: Record<string, string>) => {},
    setCreatureVariant: () => {}, setQuality: () => {},
  };
}

describe('additive gacha save state (v4-compatible, not a live machine)', () => {
  it('new saves start empty and JSON round-trip preserves wallet, tickets, pity and history', () => {
    const fresh = newSave(123);
    expect(fresh.version).toBe(4);
    expect(fresh.gacha).toEqual(newGachaState());
    const saved: SaveState = { ...fresh, gacha: populated };
    const reloaded = parseSave(JSON.parse(JSON.stringify(saved)));
    expect(reloaded?.gacha).toEqual(populated);
    expect(reloaded?.transactions).toEqual({ nextSeq: 0, receipts: [] });
  });

  it('legacy v4 saves without gacha gain an empty additive state and keep points/receipts', () => {
    const old = newSave(77) as unknown as Record<string, unknown>;
    delete old.gacha;
    old.points = 321;
    old.transactions = { nextSeq: 4, receipts: [{ opId: 'old-op', kind: 'buy', fingerprint: 'buy:["egg:meadow_egg"]', result: { ok: true }, at: 5, seq: 3 }] };
    const migrated = parseSave(old);
    expect(migrated).not.toBeNull();
    expect(migrated?.points).toBe(321);
    expect(migrated?.transactions.nextSeq).toBe(4);
    expect(migrated?.transactions.receipts).toHaveLength(1);
    expect(migrated?.gacha).toEqual(newGachaState());
    const legacyV3 = { ...old, version: 3 };
    delete (legacyV3 as Record<string, unknown>).transactions;
    const fromV3 = parseSave(legacyV3);
    expect(fromV3?.points).toBe(321);
    expect(fromV3?.gacha).toEqual(newGachaState());
    expect(fromV3?.transactions).toEqual({ nextSeq: 0, receipts: [] });
  });

  it('malformed optional gacha fields normalize safely without rejecting the core save or polluting prototypes', () => {
    const base = newSave(5) as unknown as Record<string, unknown>;
    base.points = 88;
    base.gacha = JSON.parse('{"schemaVersion":1,"stardust":-5,"tickets":{"__proto__":{"polluted":true},"creature":2,"ghost":1.5},"counters":{"__proto__":{"x":4},"style":{"x":-2,"ok":2.5},"ghost":"bad"},"history":"oops","nextSeq":-8}');
    const cleaned = parseSave(base);
    expect(cleaned?.points).toBe(88);
    expect(cleaned?.gacha).toEqual({ schemaVersion: 1, stardust: 0, tickets: { creature: 2 }, counters: { style: {} }, history: [], nextSeq: 0 });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(cleaned?.gacha.tickets).not.toHaveProperty('__proto__');
    // Even wholly unusable gacha data cannot invalidate the points/collection save.
    expect(parseSave({ ...base, gacha: undefined })?.gacha).toEqual(newGachaState());
    expect(parseSave({ ...base, gacha: 'not-an-object' })?.gacha).toEqual(newGachaState());
  });

  it('bounds untrusted persisted history to the trial cap and floors the draw sequence to retained valid records', () => {
    const base = newSave(9) as unknown as Record<string, unknown>;
    base.gacha = { ...populated, history: Array.from({ length: 500 }, (_, i) => ({ ...sampleRecord, seq: i + 1 })), nextSeq: -10 };
    const loaded = parseSave(base);
    expect(loaded?.gacha.history).toHaveLength(100);
    expect(loaded?.gacha.history[0].seq).toBe(401);
    expect(loaded?.gacha.history[99].seq).toBe(500);
    expect(loaded?.gacha.nextSeq).toBe(500);
    expect(loaded?.gacha.stardust).toBe(15);
    expect(loaded?.gacha.counters).toEqual(populated.counters);
    const ensured = ensureCollection({ ...newSave(10), gacha: populated });
    expect(ensured.gacha).toEqual(populated);
    const missing = newSave(11) as unknown as Record<string, unknown>;
    delete missing.gacha;
    expect(ensureCollection(missing as unknown as SaveState).gacha).toEqual(newGachaState());
  });

  it('real Player boot and a successful purchase commit preserve gacha state through receipt serialization', () => {
    const state: SaveState = { ...newSave(0), points: 500, gacha: populated };
    const h = host(content, state);
    const player = new GamePlayer({ world: h, now: () => 1234, rng: new Rng(42) });
    expect(h.ledger.state.gacha.stardust).toBe(15);
    let committed: SaveState | null = null;
    player.setCommitHook((s) => { committed = structuredClone(s); return { ok: true }; });
    expect(player.buy('egg:meadow_egg', 'op-with-gacha')).toEqual({ ok: true });
    const saved = committed as unknown as SaveState | null;
    expect(saved?.gacha).toEqual(populated);
    expect(saved?.transactions.receipts[0]).toMatchObject({ opId: 'op-with-gacha', result: { ok: true } });
    expect(parseSave(JSON.parse(JSON.stringify(h.ledger.state)))?.gacha).toEqual(populated);
    expect(h.ledger.state.gacha).not.toBe(populated); // normalized copy, original fixture untouched
    expect(populated.stardust).toBe(15);
  });
});

