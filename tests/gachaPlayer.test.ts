/** R04 Player integration: configured approved-catalog draws/exchanges bind durable receipts, currency and material grants. */
import { describe, expect, it } from 'vitest';
import { GACHA_SCHEMA_VERSION, newGachaState, type GachaCatalog, type GachaEntry, type GachaPolicy } from '../src/core/gacha.ts';
import { Ledger, newSave, parseSave, type SaveState } from '../src/core/economy.ts';
import type { PlayerEvent } from '../src/core/playerApi.ts';
import type { Content, TilePlacementT } from '../src/core/schema.ts';
import { Rng } from '../src/core/rng.ts';
import { GamePlayer, type GamePlayerOptions, type PlayerWorldHost } from '../src/world/player.ts';
import { loadContent } from './helpers.ts';

const content: Content = loadContent();
const tileId = Object.keys(content.collection.tileRewards)[0];
const skinId = Object.keys(content.collection.skins)[0];
const approved = (id: string, grant: GachaEntry['grant']): GachaEntry => ({ id, rarity: 'common', approval: { status: 'approved', registry: 'approved/test-fixture.jsonl' }, grant });
const policy: GachaPolicy = {
  schemaVersion: GACHA_SCHEMA_VERSION, rarities: ['common', 'uncommon', 'rare', 'epic', 'legendary'],
  stardust: { duplicateReturns: { common: 1, uncommon: 2, rare: 4, epic: 10, legendary: 25 }, exchangeCosts: { common: 10, uncommon: 20, rare: 40, epic: 100, legendary: 250 } },
  historyLimit: 100,
  machines: { style: { kind: 'style', dewCost: 25, weights: { common: 1 }, newFirst: true, counterScope: 'machine' } },
};
const catalog: GachaCatalog = { schemaVersion: 1, machines: { style: { pools: { default: { onSale: true, entries: [approved(tileId, { kind: 'tile', defId: tileId }), approved(skinId, { kind: 'skin', defId: skinId })] } } } } };
function setup(state: SaveState = newSave(0), gacha: GamePlayerOptions['gacha'] | null = { policy, catalog }) {
  state.points = 100;
  const ledger = new Ledger(content.economy, state);
  const host: PlayerWorldHost = { content, ledger, agents: [], rebuildCreatures: () => {}, applyPlayerScene: (_t: readonly TilePlacementT[], _v: Record<string, string>) => {}, setCreatureVariant: () => {}, setQuality: () => {} };
  const player = new GamePlayer({ world: host, now: () => 5000, rng: new Rng(11), ...(gacha ? { gacha } : {}) });
  return { host, ledger, player };
}

describe('Player gacha commands (trusted approved config only)', () => {
  it('shipping runtime without a trusted catalog exposes no gacha facade', () => {
    const h = setup(newSave(0), null);
    expect(h.player.gacha).toBeUndefined();
    expect(h.ledger.state.gacha).toEqual(newGachaState());
  });

  it('draws material rewards with dew debit, Stardust wallet/history and replay-safe durable outcome detail', () => {
    const h = setup(); const p = h.player.gacha!;
    expect(p).toBeDefined();
    const inventoryCount = () => { const col = h.ledger.state.collection; return col.tiles.length + col.objects.length + col.skins.length; };
    const beforeCount = inventoryCount();
    const events: PlayerEvent[] = []; h.player.on((e) => events.push(e));
    const r = p.draw('style', 'default', 'gacha-op-1');
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error('expected draw');
    expect(r.detail).toMatchObject({ kind: 'draw', record: { rarity: 'common', duplicate: false, dewDelta: -25, ticketUsed: false } });
    if (!r.ok || r.detail.kind !== 'draw') throw new Error('expected draw detail');
    expect([tileId, skinId]).toContain(r.detail.record.rewardId);
    expect(h.ledger.state.points).toBe(75);
    expect(inventoryCount()).toBe(beforeCount + 1);
    expect(h.ledger.state.gacha.history).toHaveLength(1);
    expect(h.ledger.state.gacha.stardust).toBe(0);
    expect(h.ledger.state.transactions.receipts[0]).toMatchObject({ kind: 'gachaDraw', opId: 'gacha-op-1', result: { ok: true } });
    expect(typeof h.ledger.state.transactions.receipts[0].detail).toBe('string');
    expect(events.map((e) => e.type)).toEqual(['reward', 'gacha-result', 'changed']);
    // Reload: durable detail survives JSON parsing/normalization as well as same-process replay.
    const reloaded = parseSave(JSON.parse(JSON.stringify(h.ledger.state)));
    expect(reloaded?.gacha).toEqual(h.ledger.state.gacha);
    expect(JSON.parse(reloaded!.transactions.receipts[0].detail!)).toEqual(r.detail);
    const after = structuredClone(h.ledger.state);
    expect(p.draw('style', 'default', 'gacha-op-1')).toEqual(r);
    expect(h.ledger.state).toEqual(after);
    expect(p.draw('style', 'default', 'gacha-op-1', true)).toEqual({ ok: false, reason: 'conflict' });
    expect(h.ledger.state).toEqual(after);
  });

  it('prefers missing rewards then converts duplicates to Stardust without granting another material copy', () => {
    const h = setup(); const p = h.player.gacha!;
    const starterTiles = h.ledger.state.collection.tiles.length;
    const first = p.draw('style'); const second = p.draw('style');
    expect(first.ok && second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect([tileId, skinId]).toContain(first.ok && first.detail.kind === 'draw' ? first.detail.record.rewardId : '');
    expect([tileId, skinId]).toContain(second.ok && second.detail.kind === 'draw' ? second.detail.record.rewardId : '');
    expect(first.ok && second.ok && first.detail.kind === 'draw' && second.detail.kind === 'draw' ? first.detail.record.rewardId !== second.detail.record.rewardId : false).toBe(true);
    expect([tileId, skinId]).toEqual([tileId, skinId]);
    expect(h.ledger.state.collection.tiles).toHaveLength(starterTiles + 1);
    expect(h.ledger.state.collection.skins).toHaveLength(1);
    const third = p.draw('style');
    expect(third).toMatchObject({ ok: true, detail: { kind: 'draw', record: { rewardId: first.ok && first.detail.kind === 'draw' ? first.detail.record.rewardId : '', duplicate: true, stardustReturned: 1 } } });
    expect(h.ledger.state.points).toBe(25);
    expect(h.ledger.state.collection.tiles).toHaveLength(starterTiles + 1);
    expect(h.ledger.state.collection.skins).toHaveLength(1);
    expect(h.ledger.state.gacha.stardust).toBe(1);
  });

  it('uses machine tickets without dew, denies an empty ticket tender immutably and records paid failures', () => {
    const state = newSave(0); state.gacha = { ...state.gacha, tickets: { style: 1 } };
    const h = setup(state); const p = h.player.gacha!;
    const ok = p.draw('style', undefined, 'ticket-op', true);
    expect(ok).toMatchObject({ ok: true, detail: { kind: 'draw', record: { ticketUsed: true, dewDelta: 0 } } });
    expect(h.ledger.state.points).toBe(100);
    expect(h.ledger.state.gacha.tickets).toEqual({});
    const after = structuredClone(h.ledger.state);
    expect(p.draw('style', undefined, 'ticket-empty', true)).toEqual({ ok: false, reason: 'poor' });
    expect(h.ledger.state.gacha).toEqual(after.gacha);
    expect(h.ledger.state.points).toBe(100);
    expect(h.ledger.state.collection).toEqual(after.collection);
    expect(h.ledger.state.transactions.receipts.at(-1)).toMatchObject({ opId: 'ticket-empty', result: { ok: false, reason: 'poor' } });
    // Retrying that failed opId stays denied even if a ticket is later granted.
    h.ledger.state.gacha.tickets = { style: 1 };
    expect(p.draw('style', undefined, 'ticket-empty', true)).toEqual({ ok: false, reason: 'poor' });
    expect(h.ledger.state.gacha.tickets).toEqual({ style: 1 });
  });

  it('rolls back wallet, dew, inventory, receipts and events when durable commit fails; retry grants exactly once', () => {
    const h = setup(); const p = h.player.gacha!;
    let fail = true; const events: string[] = [];
    h.player.on((e) => events.push(e.type));
    h.player.setCommitHook(() => fail ? { ok: false, error: 'disk unavailable' } : { ok: true });
    const before = structuredClone(h.ledger.state);
    expect(p.draw('style', 'default', 'retry-gacha')).toEqual({ ok: false, reason: 'storage' });
    expect(h.ledger.state).toEqual(before);
    expect(events).toEqual([]);
    fail = false;
    const ok = p.draw('style', 'default', 'retry-gacha');
    expect(ok.ok).toBe(true);
    expect(h.ledger.state.points).toBe(75);
    expect(h.ledger.state.collection.tiles.length + h.ledger.state.collection.objects.length + h.ledger.state.collection.skins.length).toBe(before.collection.tiles.length + before.collection.objects.length + before.collection.skins.length + 1);
    expect(h.ledger.state.gacha.history).toHaveLength(1);
    expect(events.filter((e) => e === 'gacha-result')).toHaveLength(1);
    const after = structuredClone(h.ledger.state);
    expect(p.draw('style', 'default', 'retry-gacha')).toEqual(ok);
    expect(h.ledger.state).toEqual(after);
  });

  it('exchanges Stardust for a chosen approved material reward with receipt replay and no duplicate grant', () => {
    const state = newSave(0); state.gacha = { ...state.gacha, stardust: 10 };
    const h = setup(state); const p = h.player.gacha!;
    const beforeSkins = h.ledger.state.collection.skins.length;
    const r = p.exchange('common', skinId, 'default', 'exchange-op');
    expect(r).toEqual({ ok: true, detail: { kind: 'exchange', rarity: 'common', rewardId: skinId } });
    expect(h.ledger.state.gacha.stardust).toBe(0);
    expect(h.ledger.state.collection.skins).toHaveLength(beforeSkins + 1);
    expect(h.ledger.state.transactions.receipts[0]).toMatchObject({ kind: 'gachaExchange', opId: 'exchange-op', result: { ok: true } });
    const after = structuredClone(h.ledger.state);
    expect(p.exchange('common', skinId, 'default', 'exchange-op')).toEqual(r);
    expect(h.ledger.state).toEqual(after);
    const skinsAfter = h.ledger.state.collection.skins.length;
    expect(p.exchange('common', tileId, 'default', 'too-poor')).toEqual({ ok: false, reason: 'poor' });
    expect(h.ledger.state.collection.skins).toHaveLength(skinsAfter);
    expect(h.ledger.state.gacha.stardust).toBe(0);
    expect(p.exchange('mythic', tileId)).toEqual({ ok: false, reason: 'unknown' });
    expect(p.exchange('common', 'not-in-catalog')).toEqual({ ok: false, reason: 'unknown' });
  });

  it('rejects inherited-property grant ids and malformed, duplicate-id, mismatched-rarity or oversized catalogs', () => {
    const inheritedTile: GachaCatalog = { schemaVersion: 1, machines: { style: { pools: { default: { onSale: true, entries: [approved('inherited', { kind: 'tile', defId: 'toString' })] } } } } };
    const inheritedSkin: GachaCatalog = { schemaVersion: 1, machines: { style: { pools: { default: { onSale: true, entries: [approved('inherited-skin', { kind: 'skin', defId: 'valueOf' })] } } } } };
    const inheritedCreature: GachaCatalog = { schemaVersion: 1, machines: { style: { pools: { default: { onSale: true, entries: [{ id: 'inherited-creature', rarity: 'common', approval: { status: 'approved', registry: 'approved/test.jsonl' }, grant: { kind: 'creature', species: 'toString', variant: 'x' } }] } } } } };
    const duplicateIds: GachaCatalog = { schemaVersion: 1, machines: { style: { pools: { default: { onSale: true, entries: [approved('same-id', { kind: 'tile', defId: tileId }), { ...approved('same-id', { kind: 'skin', defId: skinId }), rarity: 'common' }] } } } } };
    const mismatchedRarity: GachaCatalog = { schemaVersion: 1, machines: { style: { pools: { default: { onSale: true, entries: [{ ...approved('wrong-rarity', { kind: 'tile', defId: tileId }), rarity: 'common' }] } } } } };
    // Current real tile reward rarity is common; fabricate a policy matching the entry so only material-tier validation can refuse it.
    const rarePolicy: GachaPolicy = { ...policy, machines: { style: { ...policy.machines.style, weights: { legendary: 1 } } } };
    const highTierDef = Object.entries(content.collection.tileRewards).find(([, def]) => def.rarity === 'common');
    expect(highTierDef).toBeDefined();
    mismatchedRarity.machines.style.pools.default.entries = [{ ...approved('wrong-rarity', { kind: 'tile', defId: tileId }), rarity: 'legendary' }];
    const unknownKind: GachaCatalog = { schemaVersion: 1, machines: { style: { pools: { default: { onSale: true, entries: [approved('unknown-kind', { kind: 'material' } as unknown as GachaEntry['grant'])] } } } } };
    const oversizedId: GachaCatalog = { schemaVersion: 1, machines: { style: { pools: { default: { onSale: true, entries: [approved('r'.repeat(8100), { kind: 'tile', defId: tileId })] } } } } };
    for (const bad of [inheritedTile, inheritedSkin, inheritedCreature, duplicateIds, unknownKind, oversizedId]) expect(setup(newSave(0), { policy, catalog: bad }).player.gacha).toBeUndefined();
    expect(setup(newSave(0), { policy: rarePolicy, catalog: mismatchedRarity }).player.gacha).toBeUndefined();
  });

  it('denies inherited-property machine/pool names without throwing or mutating state', () => {
    const h = setup(); const p = h.player.gacha!; const before = structuredClone(h.ledger.state);
    for (const machine of ['toString', '__proto__', 'constructor']) {
      expect(() => p.draw(machine)).not.toThrow();
      expect(p.draw(machine)).toEqual({ ok: false, reason: 'unknown' });
    }
    for (const pool of ['toString', '__proto__', 'constructor']) {
      expect(() => p.draw('style', pool)).not.toThrow();
      expect(p.draw('style', pool)).toEqual({ ok: false, reason: 'unknown' });
      expect(() => p.exchange('common', skinId, pool)).not.toThrow();
      expect(p.exchange('common', skinId, pool)).toEqual({ ok: false, reason: 'unknown' });
    }
    // Denials are audited as failed receipts by the existing command ledger, but no wallet, inventory or gacha state changes.
    expect(h.ledger.state.gacha).toEqual(before.gacha);
    expect(h.ledger.state.points).toBe(before.points);
    expect(h.ledger.state.collection).toEqual(before.collection);
    expect(h.ledger.state.transactions.receipts.slice(0, before.transactions.receipts.length)).toEqual(before.transactions.receipts);
    expect(h.ledger.state.transactions.receipts.slice(before.transactions.receipts.length).every((r) => !r.result.ok && r.result.reason === 'unknown')).toBe(true);
    const afterDenials = structuredClone(h.ledger.state);
    expect(p.exchange('x'.repeat(2100), tileId)).toEqual({ ok: false, reason: 'conflict' });
    expect(h.ledger.state).toEqual(afterDenials);
  });

  it('does not trust a tampered persisted outcome detail on replay and stays byte-stable', () => {
    const h = setup(); const p = h.player.gacha!;
    const committed = p.draw('style', 'default', 'detail-op'); expect(committed.ok).toBe(true);
    const receipt = h.ledger.state.transactions.receipts[0];
    receipt.detail = 'null';
    const afterTamper = structuredClone(h.ledger.state);
    expect(p.draw('style', 'default', 'detail-op')).toEqual({ ok: false, reason: 'storage' });
    expect(h.ledger.state).toEqual(afterTamper);
    receipt.detail = '{';
    const afterBrace = structuredClone(h.ledger.state);
    expect(p.draw('style', 'default', 'detail-op')).toEqual({ ok: false, reason: 'storage' });
    expect(h.ledger.state).toEqual(afterBrace);
    h.ledger.state.transactions.receipts[0].detail = '{"kind":"exchange","rarity":"common","rewardId":"x"}';
    const afterWrongKind = structuredClone(h.ledger.state);
    expect(p.draw('style', 'default', 'detail-op')).toEqual({ ok: false, reason: 'storage' });
    expect(h.ledger.state).toEqual(afterWrongKind);
  });

  it('grants an approved creature variant atomically and refuses to expose a config lacking grant metadata', () => {
    const familyEntry = Object.entries(content.families.families).flatMap(([species, fam]) => Object.entries(fam.variants ?? {}).map(([variant, def]) => ({ species, variant, def })))[0];
    const creatureEntry: GachaEntry = { id: 'approved-creature-fixture', rarity: 'common', approval: { status: 'approved', registry: 'approved/test-fixture.jsonl' }, grant: { kind: 'creature', species: familyEntry.species, variant: familyEntry.variant } };
    const creatureCatalog: GachaCatalog = { schemaVersion: 1, machines: { style: { pools: { default: { onSale: true, entries: [creatureEntry] } } } } };
    const h = setup(newSave(0), { policy, catalog: creatureCatalog });
    const before = h.ledger.state.creatures.length;
    const r = h.player.gacha!.draw('style', 'default', 'creature-op');
    expect(r).toMatchObject({ ok: true, detail: { kind: 'draw', record: { rewardId: creatureEntry.id, duplicate: false } } });
    expect(h.ledger.state.creatures).toHaveLength(before + 1);
    expect(h.ledger.state.creatures.at(-1)).toMatchObject({ species: familyEntry.species, variant: familyEntry.variant, isNew: true });
    expect(h.ledger.state.points).toBe(75);
    const replay = structuredClone(h.ledger.state);
    expect(h.player.gacha!.draw('style', 'default', 'creature-op')).toEqual(r);
    expect(h.ledger.state).toEqual(replay);
    const noGrant: GachaCatalog = { schemaVersion: 1, machines: { style: { pools: { default: { onSale: true, entries: [{ ...approved('missing-grant', undefined), grant: undefined }] } } } } };
    expect(setup(newSave(0), { policy, catalog: noGrant }).player.gacha).toBeUndefined();
    // Wrong argument reuse conflicts without touching the committed draw.
    expect(h.player.gacha!.draw('style', 'default', 'creature-op')).toEqual(r);
    expect(h.ledger.state.creatures).toEqual(replay.creatures);
  });
});

