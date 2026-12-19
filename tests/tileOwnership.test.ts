import { describe, expect, it } from 'vitest';
import { GACHA_SCHEMA_VERSION, type GachaCatalog, type GachaEntry, type GachaPolicy } from '../src/core/gacha.ts';
import { Ledger, newSave, parseSave } from '../src/core/economy.ts';
import { mergeScene } from '../src/core/sceneOps.ts';
import { resolveSlots, resolveTiles } from '../src/core/tiles.ts';
import { Rng } from '../src/core/rng.ts';
import { GamePlayer, type PlayerWorldHost } from '../src/world/player.ts';
import { loadContent } from './helpers.ts';
import { readRaw } from '../tools/content-io.ts';
import type { Content } from '../src/core/schema.ts';

const c = loadContent();
const entry = (id: string, grant: GachaEntry['grant']): GachaEntry => ({
  id, rarity: 'common', approval: { status: 'approved', registry: 'approved/test-fixture.jsonl' }, grant,
});
const policy: GachaPolicy = {
  schemaVersion: GACHA_SCHEMA_VERSION, rarities: ['common', 'uncommon', 'rare', 'epic', 'legendary'],
  stardust: { duplicateReturns: { common: 1, uncommon: 2, rare: 4, epic: 10, legendary: 25 }, exchangeCosts: { common: 10, uncommon: 20, rare: 40, epic: 100, legendary: 250 } },
  historyLimit: 100, machines: { style: { kind: 'style', dewCost: 25, weights: { common: 1 }, newFirst: true, counterScope: 'machine' } },
};
const catalog: GachaCatalog = { schemaVersion: 1, machines: { style: { pools: { default: { onSale: true, entries: [
  entry('forest_clearing', { kind: 'tile', defId: 'forest_clearing' }),
  entry('park_lawn', { kind: 'tile', defId: 'park_lawn' }),
  entry('flower_white', { kind: 'object', defId: 'flower_white' }),
] } } } } };

function setup(state = newSave(0)) {
  const ledger = new Ledger(c.economy, state);
  let allow = true;
  const host: PlayerWorldHost = {
    content: c, ledger, agents: [], rebuildCreatures() {}, applyPlayerScene() {}, setCreatureVariant() {}, setQuality() {},
    acceptsPlayerScene: () => allow ? { ok: true } : { ok: false, reason: 'blocked' },
  };
  const player = new GamePlayer({ world: host, rng: new Rng(11), now: () => 5000, gacha: { policy, catalog } });
  return { player, ledger, setAllowed: (v: boolean) => { allow = v; } };
}

describe('owned decorations follow their tile', () => {
  it('moves each corrected authored foundation and orientation with its owning tile', () => {
    const targets = [
      ['moonbell-springs', 'cozy_nest', 'nw'], ['sakura-retreat', 'cozy_retreat', 'c'],
      ['autumn-hollow', 'hollow_log_retreat', 'c'], ['coral-lagoon', 'seashell_retreat', 'c'],
      ['frostveil-village', 'igloo_retreat', 'c'], ['clockwork-botanical-garden', 'brass_dome_gazebo', 'c'],
    ];
    for (const [id, tileId, slot] of targets) {
      const scene = readRaw('scene', 'working', id) as Content['scene'];
      const tile = scene.tiles.find((t) => t.id === tileId)!;
      const original = resolveSlots(c, resolveTiles({ ...c, scene }).tiles).slots.find((s) => s.tileId === tileId && s.slotId === slot)!;
      const moved = { ...tile, x: 20, z: 20 };
      const overlay = mergeScene(scene, [moved], {}, [tileId]);
      const matches = resolveSlots(c, resolveTiles({ ...c, scene: overlay }).tiles).slots.filter((s) => s.tileId === tileId && s.slotId === slot);
      expect(matches).toHaveLength(1);
      expect(matches[0].fill).toEqual(original.fill);
      expect(matches[0].yaw).toBe(original.yaw);
      const size = c.standards.tile.size;
      expect(matches[0].pos[0] - original.pos[0]).toBeCloseTo((moved.x - tile.x) * size);
      expect(matches[0].pos[2] - original.pos[2]).toBeCloseTo((moved.z - tile.z) * size);
    }
  });
  it('keeps a gacha decoration and its ground placement through moving, replacing, parking and reload', () => {
    const state = newSave(0);
    state.points = 1000;
    const { player, ledger, setAllowed } = setup(state);
    for (let i = 0; i < 3; i++) expect(player.gacha!.draw('style', 'default', 'draw-' + i).ok).toBe(true);
    const [a, b] = ledger.state.collection.tiles.filter((t) => !t.starter);
    const object = ledger.state.collection.objects.find((o) => o.defId === 'flower_white')!;
    expect(a && b && object).toBeTruthy();
    expect(player.buy('capacity:1').ok).toBe(true);
    const first = player.placementCells(a.id)[0]!;
    expect(player.placeTile(a.id, first.col, first.row).ok).toBe(true);
    const slot = a.id + ':c';
    expect(player.slots(object.object).some((s) => s.slotId === slot)).toBe(true);
    expect(player.placeObject(object.id, slot).ok).toBe(true);

    function rendered() {
      const st = ledger.state;
      const removed = st.collection.tiles.filter((t) => t.starter && (!t.placed || t.placed.col !== t.origin?.col || t.placed.row !== t.origin?.row)).map((t) => t.id);
      const placed = st.collection.tiles.filter((t) => t.placed && (!t.starter || removed.includes(t.id))).map((t) => ({
        id: t.id, type: t.type, x: t.placed!.col, z: t.placed!.row, level: t.placed!.level, rot: t.origin?.rot ?? 0,
        slots: t.starter ? c.scene.tiles.find((s) => s.id === t.id)?.slots ?? {} : {},
      }));
      const scene = mergeScene(c.scene, placed, st.objectVariants, removed, st.collection.objects, Object.keys(c.standards.tile.slots));
      const tiles = resolveTiles({ ...c, scene }).tiles;
      return resolveSlots(c, tiles).slots.filter((s) => s.tileId === a.id && s.slotId === 'c');
    }
    expect(rendered()).toHaveLength(1);
    expect(rendered()[0].variant).toBe(object.variant);
    const before = structuredClone(ledger.state);
    setAllowed(false);
    expect(player.pickUpTile(a.id).ok).toBe(false);
    expect(ledger.state.collection).toEqual(before.collection);
    expect(ledger.state.objectVariants).toEqual(before.objectVariants);
    setAllowed(true);
    expect(player.pickUpTile(a.id).ok).toBe(true);
    expect(object.placedAt).toBe(slot);
    expect(rendered()).toHaveLength(0);
    const parked = parseSave(JSON.parse(JSON.stringify(ledger.state)))!;
    expect(parked.collection.objects.find((o) => o.id === object.id)?.placedAt).toBe(slot);
    const reloaded = setup(parked);
    expect(reloaded.ledger.state.collection.objects.find((o) => o.id === object.id)?.placedAt).toBe(slot);
    const reloadCell = reloaded.player.placementCells(a.id)[0]!;
    expect(reloaded.player.placeTile(a.id, reloadCell.col, reloadCell.row).ok).toBe(true);
    expect(reloaded.player.slots(object.object).some((s) => s.slotId === slot)).toBe(true);
    const second = player.placementCells(a.id).find((p) => p.col !== first.col || p.row !== first.row)!;
    expect(second).toBeTruthy();
    expect(player.placeTile(a.id, second.col, second.row).ok).toBe(true);
    expect(rendered()).toHaveLength(1);
    expect(player.replaceTile(a.id, b.id).ok).toBe(true);
    expect(object.placedAt).toBe(slot);
    expect(rendered()).toHaveLength(0);
    expect(player.replaceTile(b.id, a.id).ok).toBe(true);
    expect(rendered()).toHaveLength(1);
    expect(player.removeTile(a.id).ok).toBe(true);
    expect(object.placedAt).toBe(slot);
    ledger.state.collection.tiles.push({ ...structuredClone(a), id: 'ti_999', placed: null, starter: false });
    expect(player.exchange(a.id).ok).toBe(false);
    expect(ledger.state.collection.tiles.some((tile) => tile.id === a.id)).toBe(true);
    expect(player.placeObject(object.id, null).ok).toBe(true);
    expect(ledger.state.collection.objects.find((o) => o.id === object.id)?.placedAt).toBeNull();
    expect(ledger.state.objectVariants[slot]).toBeUndefined();
    expect(player.exchange(a.id).ok).toBe(true);
  });

  it('preserves a selected tile look beneath an owned instance and restores it on detachment', () => {
    const state = newSave(0);
    state.points = 1000;
    const { player, ledger } = setup(state);
    for (let i = 0; i < 3; i++) player.gacha!.draw('style', 'default', 'look-' + i);
    const object = ledger.state.collection.objects.find((o) => o.defId === 'flower_white')!;
    const authored = player.slots(object.object).find((s) => s.variant === 'yellow')!;
    expect(authored).toBeTruthy();
    ledger.state.objectVariants[authored.slotId] = 'lilac';
    expect(player.placeObject(object.id, authored.slotId).ok).toBe(true);
    expect(player.slots().find((s) => s.slotId === authored.slotId)?.variant).toBe('white');
    expect(ledger.state.objectVariants[authored.slotId]).toBe('lilac');
    expect(player.placeObject(object.id, null).ok).toBe(true);
    expect(player.slots().find((s) => s.slotId === authored.slotId)?.variant).toBe('lilac');
  });

  it('rejects invalid, occupied and incompatible slots without changing ownership', () => {
    const state = newSave(0);
    state.points = 1000;
    const { player, ledger } = setup(state);
    for (let i = 0; i < 3; i++) player.gacha!.draw('style', 'default', 'other-' + i);
    const o = ledger.state.collection.objects[0]!;
    const before = structuredClone(ledger.state);
    expect(player.placeObject(o.id, 'missing:c').ok).toBe(false);
    expect(player.placeObject(o.id, c.scene.tiles[0].id + ':missing').ok).toBe(false);
    expect(ledger.state.collection).toEqual(before.collection);
    expect(ledger.state.objectVariants).toEqual(before.objectVariants);
  });
});
