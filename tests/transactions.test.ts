/**
 * BL-0011 durable transaction contracts (Node-pure): additive SaveState v4 receipts, idempotent retry,
 * conflict detection, commit-before-events, rollback on commit failure and relaunch persistence.
 */
import { describe, expect, it } from 'vitest';
import type { Content, TilePlacementT } from '../src/core/schema.ts';
import type { PlayerEvent, PlayerResult } from '../src/core/playerApi.ts';
import { Ledger, MAX_TRANSACTION_RECEIPTS, newSave, parseSave, type SaveState } from '../src/core/economy.ts';
import { Rng } from '../src/core/rng.ts';
import { GamePlayer, type PlayerCommitHook, type PlayerWorldHost } from '../src/world/player.ts';
import { loadContent } from './helpers.ts';

const c = loadContent();
const EGG = 'egg:meadow_egg';

function makeHost(content: Content = c, state: SaveState = newSave(0)) {
  const ledger = new Ledger(content.economy, state);
  const agents: { id: string; variant: string }[] = [];
  let rebuilds = 0;
  const host: PlayerWorldHost = {
    content, ledger, agents,
    rebuildCreatures: () => { rebuilds++; },
    applyPlayerScene: (_tiles: readonly TilePlacementT[], _variants: Record<string, string>) => {},
    setCreatureVariant: (agent, variant) => { agent.variant = variant; },
    setQuality: () => {},
  };
  return { host, ledger, state, get rebuilds() { return rebuilds; } };
}

function makePlayer(host: PlayerWorldHost, clock = { t: 1000 }, seed = 42) {
  return new GamePlayer({ world: host, now: () => clock.t, rng: new Rng(seed) });
}

const ok = (r: PlayerResult) => expect(r).toEqual({ ok: true });

describe('durable command receipts (BL-0011)', () => {
  it('commits state + receipt before releasing success events, and replay never charges twice', () => {
    const h = makeHost(); const clock = { t: 1000 }; const p = makePlayer(h.host, clock);
    h.ledger.grant(200);
    const order: string[] = [];
    let committed: SaveState | null = null;
    p.on((e: PlayerEvent) => { if (e.type === 'changed') order.push('event'); });
    p.setCommitHook((state, receipt) => { order.push('commit'); committed = structuredClone(state); order.push(receipt?.opId ?? 'none'); return { ok: true }; });
    ok(p.buy(EGG, 'op-buy-1'));
    const cost = c.economy.eggs.meadow_egg.cost;
    expect(order.slice(0, 3)).toEqual(['commit', 'op-buy-1', 'event']);
    expect(committed).not.toBeNull();
    expect((committed as unknown as SaveState).incubator.eggs).toHaveLength(1);
    expect((committed as unknown as SaveState).points).toBe(200 - cost);
    expect((committed as unknown as SaveState).transactions.receipts[0]).toMatchObject({ opId: 'op-buy-1', kind: 'buy', fingerprint: 'buy:["egg:meadow_egg"]', result: { ok: true }, seq: 0 });
    // Retry the same operation id: same success, no second charge, no second egg, no new receipt.
    const after = structuredClone(h.ledger.state);
    ok(p.buy(EGG, 'op-buy-1'));
    expect(h.ledger.state).toEqual(after);
    expect(h.ledger.state.points).toBe(200 - cost);
    expect(h.ledger.state.incubator.eggs).toHaveLength(1);
    expect(h.ledger.state.transactions.nextSeq).toBe(1);
  });

  it('rejects reusing an opId for a different command or arguments without side effects', () => {
    const h = makeHost(); const p = makePlayer(h.host); h.ledger.grant(500);
    ok(p.buy(EGG, 'op-shared'));
    const after = structuredClone(h.ledger.state);
    expect(p.buy(EGG, 'op-shared')).toEqual({ ok: true }); // same replay
    expect(h.ledger.state).toEqual(after);
    const conflict = p.buy('incubator:slot', 'op-shared');
    expect(conflict).toEqual({ ok: false, reason: 'conflict' });
    expect(h.ledger.state).toEqual(after);
  });

  it('stores deterministic failures so a retry cannot later turn into a duplicate charge', () => {
    const h = makeHost(); const p = makePlayer(h.host); // zero dew
    expect(p.buy(EGG, 'op-poor')).toEqual({ ok: false, reason: 'poor' });
    expect(h.ledger.state.points).toBe(0);
    expect(h.ledger.state.transactions.receipts).toHaveLength(1);
    h.ledger.grant(200);
    const afterGrant = structuredClone(h.ledger.state);
    expect(p.buy(EGG, 'op-poor')).toEqual({ ok: false, reason: 'poor' }); // replay of stored failure
    expect(h.ledger.state).toEqual(afterGrant);
    ok(p.buy(EGG, 'op-good'));
    expect(h.ledger.state.incubator.eggs).toHaveLength(1);
    expect(h.ledger.state.points).toBe(200 - c.economy.eggs.meadow_egg.cost);
  });

  it('rolls state and presentation back and emits nothing when durable commit fails; retry succeeds once', () => {
    const h = makeHost(); const p = makePlayer(h.host); h.ledger.grant(200);
    let fail = true; const acked: string[] = [];
    p.on((e) => { if (e.type === 'changed' || e.type === 'egg-bought') acked.push(e.type); });
    p.setCommitHook(() => fail ? { ok: false, error: 'disk unavailable' } : { ok: true });
    const before = structuredClone(h.ledger.state);
    expect(p.buy(EGG, 'op-retry')).toEqual({ ok: false, reason: 'storage' });
    expect(acked).toEqual([]);
    expect(h.ledger.state).toEqual(before);
    expect(h.ledger.state.points).toBe(200);
    expect(h.ledger.state.incubator.eggs).toHaveLength(0);
    expect(h.ledger.state.transactions).toEqual({ nextSeq: 0, receipts: [] });
    fail = false;
    ok(p.buy(EGG, 'op-retry'));
    expect(h.ledger.state.points).toBe(200 - c.economy.eggs.meadow_egg.cost);
    expect(h.ledger.state.incubator.eggs).toHaveLength(1);
    expect(h.ledger.state.transactions.receipts).toHaveLength(1);
    expect(acked).toContain('egg-bought');
  });

  it('rolls back a hatch when commit fails, including roster and presentation', () => {
    const h = makeHost(); const clock = { t: 1000 }; const p = makePlayer(h.host, clock); h.ledger.grant(200);
    ok(p.buy(EGG, 'op-egg'));
    clock.t += 10 * 60_000; p.tick(); // make the egg ready
    expect(p.view().eggs[0].ready).toBe(true);
    let fail = true; const events: string[] = [];
    p.on((e) => events.push(e.type));
    p.setCommitHook(() => fail ? { ok: false, error: 'full disk' } : { ok: true });
    const before = structuredClone(h.ledger.state); const rebuildsBefore = h.rebuilds;
    expect(p.hatch(0, 'op-hatch')).toEqual({ ok: false, reason: 'storage' });
    expect(h.ledger.state).toEqual(before);
    expect(h.ledger.state.creatures).toHaveLength(0);
    expect(h.ledger.state.incubator.eggs).toHaveLength(1);
    expect(events).toEqual([]);
    expect(h.rebuilds).toBeGreaterThan(rebuildsBefore); // rebuilt back to the original roster after rollback
    p.tick();
    expect(events).not.toContain('egg-ready'); // ready-slot runtime state also rolled back; no duplicate ready announcement
    fail = false;
    ok(p.hatch(0, 'op-hatch'));
    expect(h.ledger.state.creatures).toHaveLength(1);
    expect(h.ledger.state.incubator.eggs).toHaveLength(0);
    expect(p.hatch(0, 'op-hatch')).toEqual({ ok: true }); // replay after success
    expect(h.ledger.state.creatures).toHaveLength(1);
  });

  it('survives save/reload: retry after relaunch is a no-op and receipts validate through parseSave', () => {
    const h = makeHost(); const clock = { t: 1000 }; const p = makePlayer(h.host, clock); h.ledger.grant(300);
    ok(p.buy(EGG, 'op-relaunch'));
    const persisted = JSON.parse(JSON.stringify(h.ledger.state));
    expect(persisted.version).toBe(4);
    const loaded = parseSave(persisted, {})!;
    expect(loaded.transactions.receipts).toHaveLength(1);
    const h2 = makeHost(c, loaded); const p2 = makePlayer(h2.host, { t: 5000 }, 99);
    const before = structuredClone(h2.ledger.state);
    ok(p2.buy(EGG, 'op-relaunch'));
    expect(h2.ledger.state).toEqual(before);
    expect(h2.ledger.state.incubator.eggs).toHaveLength(1);
    // A new operation id is a new intentional purchase attempt (full incubator here, still no charge).
    const second = p2.buy(EGG, 'op-new');
    expect(second).toEqual({ ok: false, reason: 'full' });
    expect(h2.ledger.state.points).toBe(before.points);
  });

  it('makes exchange idempotent and never grants duplicate dew on retry', () => {
    const state = newSave(0);
    state.onboarding = 'done';
    const h = makeHost(c, state); const p = makePlayer(h.host);
    const defId = Object.keys(c.collection.skins)[0];
    const rarity = c.collection.skins[defId].rarity;
    h.ledger.state.collection.skins.push({ id: 'si_a', defId, rarity, equippedTo: null }, { id: 'si_b', defId, rarity, equippedTo: null });
    const before = h.ledger.state.points;
    ok(p.exchange('si_a', 'op-exchange'));
    const afterFirst = structuredClone(h.ledger.state);
    expect(h.ledger.state.points).toBeGreaterThan(before);
    expect(h.ledger.state.collection.skins.map((x) => x.id)).toEqual(['si_b']);
    ok(p.exchange('si_a', 'op-exchange'));
    expect(h.ledger.state).toEqual(afterFirst);
    expect(h.ledger.state.points).toBe(afterFirst.points);
    // the last copy of a look is never exchangeable, and a hatched creature is never recycled
    expect(p.exchange('si_b')).toEqual({ ok: false, reason: 'locked' });
  });

  it('bounds receipt history while keeping nextSeq monotonic', () => {
    const h = makeHost(); const p = makePlayer(h.host);
    for (let i = 0; i < MAX_TRANSACTION_RECEIPTS + 12; i++) {
      expect(p.buy('missing-item', `op-${i}`)).toEqual({ ok: false, reason: 'unknown' });
    }
    expect(h.ledger.state.transactions.receipts).toHaveLength(MAX_TRANSACTION_RECEIPTS);
    expect(h.ledger.state.transactions.nextSeq).toBe(MAX_TRANSACTION_RECEIPTS + 12);
    expect(h.ledger.state.transactions.receipts[0].opId).toBe('op-12');
    expect(h.ledger.state.transactions.receipts.at(-1)?.opId).toBe(`op-${MAX_TRANSACTION_RECEIPTS + 11}`);
  });

  it('auto-keys calls without an explicit opId, so the existing UI needs no change to get commit-before-success', () => {
    const h = makeHost(); const clock = { t: 777 }; const p = makePlayer(h.host, clock); h.ledger.grant(200);
    const seen: string[] = [];
    p.setCommitHook((_state, receipt) => { if (receipt) seen.push(receipt.opId); return { ok: true }; });
    ok(p.buy(EGG));
    expect(seen).toHaveLength(1); expect(seen[0]).toMatch(/^auto:/);
    expect(h.ledger.state.transactions.receipts[0].opId).toBe(seen[0]);
  });

  it('never spins when a caller reserves an auto-looking opId under a frozen clock', () => {
    const h = makeHost(); const p = makePlayer(h.host, { t: 777 }); h.ledger.grant(200);
    expect(p.buy('missing-item', 'auto:2:777')).toEqual({ ok: false, reason: 'unknown' });
    ok(p.buy(EGG));
    expect(h.ledger.state.transactions.receipts.map((r) => r.opId)).toEqual(['auto:2:777', 'auto:3:777']);
    expect(h.ledger.state.transactions.nextSeq).toBe(2);
    expect(h.ledger.state.incubator.eggs).toHaveLength(1);
    // Even a deliberately reserved next-looking key cannot trap a later auto-key.
    expect(p.buy('missing-item', 'auto:4:777')).toEqual({ ok: false, reason: 'unknown' });
    expect(p.buy('missing-item')).toEqual({ ok: false, reason: 'unknown' });
    expect(h.ledger.state.transactions.receipts.at(-1)?.opId).toBe('auto:5:777');
  });
});
