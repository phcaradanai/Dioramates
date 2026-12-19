import { describe, expect, it } from 'vitest';
import { readRaw } from '../tools/content-io.ts';
import { Ledger, newSave, type SaveState } from '../src/core/economy.ts';
import { mergeScene } from '../src/core/sceneOps.ts';
import type { Content } from '../src/core/schema.ts';
import { GamePlayer, type PlayerWorldHost } from '../src/world/player.ts';
import { loadContent } from './helpers.ts';

function boot(content: Content, state: SaveState) {
  const ledger = new Ledger(content.economy, state);
  let visible = content.scene;
  const host: PlayerWorldHost = {
    content, ledger, agents: [], rebuildCreatures() {}, setCreatureVariant() {}, setQuality() {},
    applyPlayerScene: (tiles, variants, removed) => { visible = mergeScene(content.scene, tiles, variants, removed); },
  };
  const player = new GamePlayer({ world: host, now: () => 0 });
  return { player, ledger, visible: () => visible };
}

describe('authored habitat layout updates', () => {
  it('keeps existing Hollow tile positions, slot choices and picked-up tiles across the landmark move', () => {
    const content = loadContent();
    const revised = structuredClone(content);
    revised.scene = readRaw('scene', 'working', 'forgotten-hollow') as Content['scene'];
    const old = structuredClone(revised);
    const gate = old.scene.tiles.find((t) => t.id === 'hush_ruined_gate')!;
    const glowcap = old.scene.tiles.find((t) => t.id === 'hush_glowcap_bend')!;
    [gate.x, glowcap.x] = [glowcap.x, gate.x];
    const original = boot(old, newSave(0));
    const saved = structuredClone(original.ledger.state);
    saved.objectVariants['hush_ruined_gate:c'] = 'classic';
    const loaded = boot(revised, saved);
    const tiles = loaded.visible().tiles;
    expect(new Set(tiles.map((t) => t.id)).size).toBe(tiles.length);
    expect(tiles.find((t) => t.id === gate.id)).toMatchObject({ x: gate.x, z: gate.z, slots: gate.slots });
    expect(tiles.find((t) => t.id === glowcap.id)).toMatchObject({ x: glowcap.x, z: glowcap.z });
    expect(loaded.ledger.state.objectVariants).toEqual(saved.objectVariants);
    expect(loaded.ledger.state.collection.tiles).toEqual(original.ledger.state.collection.tiles);

    const fresh = boot(revised, newSave(0));
    expect(fresh.visible().tiles.find((t) => t.id === gate.id)?.x).toBe(glowcap.x);
    const pickedUp = structuredClone(saved);
    pickedUp.collection.tiles.find((t) => t.id === gate.id)!.placed = null;
    const reloaded = boot(revised, pickedUp);
    expect(reloaded.visible().tiles.some((t) => t.id === gate.id)).toBe(false);
    expect(reloaded.ledger.state.collection.tiles.find((t) => t.id === gate.id)?.placed).toBeNull();
  });
});
