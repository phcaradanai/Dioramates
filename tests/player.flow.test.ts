/**
 * The WP-A acceptance flow, Node-pure against a fake host and a fake clock: fresh save →
 * onboarding → free egg → hatch → passive points → buy egg → hatch → buy + place a tile →
 * buy + apply an object look → serialize → reload → the view is identical.
 */
import { describe, expect, it } from 'vitest';
import { Ledger, newSave, parseSave, type SaveState } from '../src/core/economy.ts';
import { Rng } from '../src/core/rng.ts';
import { GamePlayer, type PlayerWorldHost } from '../src/world/player.ts';
import type { Content, TilePlacementT } from '../src/core/schema.ts';
import { loadContent } from './helpers.ts';

const c = loadContent();
const eco = c.economy;

function boot(state: SaveState = newSave(0)) {
  const ledger = new Ledger(eco, state);
  const host: PlayerWorldHost = {
    content: c,
    ledger,
    agents: [],
    rebuildCreatures: () => {},
    applyPlayerScene: () => {},
    setCreatureVariant: () => {},
    setQuality: () => {},
  };
  return { host, ledger, state };
}

describe('the playable flow, fresh save to reload', () => {
  it('walks every playtest moment and reloads byte-identical', () => {
    const clock = { t: 1_700_000_000_000 };
    const { host, ledger } = boot();
    const p = new GamePlayer({ world: host, now: () => clock.t, rng: new Rng(2026) });

    // fresh save
    let v = p.view();
    expect(v).toMatchObject({ points: 0, onboarding: 'welcome', incubatorSlots: 1, ratePerMinute: 0, capacity: { placed: 9, tiles: 9, active: 0, creatures: 3 } });
    expect(v.creatures).toHaveLength(0);
    expect(v.collection.every((s) => !s.discovered)).toBe(true);

    // onboarding: the free egg
    p.advanceOnboarding();
    p.advanceOnboarding();
    v = p.view();
    expect(v.onboarding).toBe('hatching');
    expect(v.points).toBe(0);
    expect(v.eggs).toHaveLength(1);

    // it hatches
    clock.t += eco.onboarding.firstEggHatchMinutes * 60000 + 1000;
    p.tick();
    const ready = p.view().eggs.find((e) => e.ready)!;
    expect(ready).toBeDefined();
    expect(p.hatch(ready.slot)).toEqual({ ok: true });
    v = p.view();
    expect(v.creatures).toHaveLength(1);
    expect(v.onboarding).toBe('meet');
    expect(v.ratePerMinute).toBeGreaterThan(0);
    const first = v.creatures[0];
    expect(first.isNew).toBe(true);
    expect(v.collection.filter((s) => s.discovered)).toHaveLength(1);
    p.ackNew(first.id);
    p.advanceOnboarding(); // meet → spend

    // passive dew accrues while the world runs (the world ticks the ledger, the player watches it)
    const earn = (target: number) => {
      const producers = () => p.view().creatures.map((cr) => ({ basePerMinute: c.creature.economy.basePointsPerMinute, rarity: cr.rarity, joy: 0, sleeping: false }));
      let guard = 0;
      while (p.view().points < target && guard++ < 600) {
        clock.t += 60000;
        ledger.tick(60, producers(), clock.t);
        p.tick();
      }
      expect(p.view().points).toBeGreaterThanOrEqual(target);
    };

    // the shop egg
    earn(eco.eggs.meadow_egg.cost);
    const pointsBefore = p.view().points;
    expect(p.buy('egg:meadow_egg')).toEqual({ ok: true });
    expect(p.view().points).toBe(pointsBefore - eco.eggs.meadow_egg.cost);
    clock.t += eco.eggs.meadow_egg.hatchMinutes * 60000 + 1000;
    p.tick();
    expect(p.view().onboarding).toBe('done'); // the first purchase completed the spend card
    const second = p.view().eggs.find((e) => e.ready)!;
    expect(p.hatch(second.slot)).toEqual({ ok: true });
    expect(p.view().creatures).toHaveLength(2);
    expect(p.view().ratePerMinute).toBeGreaterThan(v.ratePerMinute); // the second critter adds its own rate

    // capacity is a separate purchase from ownership
    earn(c.collection.capacities[1].cost);
    expect(p.buy('capacity:1')).toEqual({ ok: true });
    earn(eco.tileUnlocks.find((u) => u.id === 'expand_path')!.cost);
    expect(p.buy('tile:expand_path')).toEqual({ ok: true });
    expect(p.view().unplacedTiles.map((t) => t.id)).toEqual(['expand_path']);
    const cells = p.placementCells('expand_path');
    expect(cells.length).toBeGreaterThan(0);
    const cell = cells[Math.floor(cells.length / 2)];
    expect(p.placeTile('expand_path', cell.col, cell.row)).toEqual({ ok: true });
    expect(p.view().unplacedTiles).toHaveLength(0);
    expect(p.view().incubatorSlots).toBe(1); // untouched by tiles

    // an object look, bought and applied
    earn(eco.objectVariants.find((o) => o.object === 'bush_round' && o.variant === 'berry')!.cost);
    expect(p.buy('object:bush_round:berry')).toEqual({ ok: true });
    const bushSlot = p.slots().find((s) => s.object === 'bush_round')!;
    expect(bushSlot.options).toContain('berry');
    expect(p.setObjectVariant(bushSlot.slotId, 'berry')).toEqual({ ok: true });
    expect(p.slots().find((s) => s.slotId === bushSlot.slotId)!.variant).toBe('berry');

    // settings live in the save too
    p.setSetting('sound', false);
    p.setSetting('quality', 'high');

    // serialize → reload → identical state
    const before = p.view();
    const raw = JSON.parse(JSON.stringify(ledger.state));
    const reloaded = parseSave(raw, {});
    expect(reloaded).not.toBeNull();
    const { host: host2, ledger: ledger2 } = boot(reloaded!);
    const p2 = new GamePlayer({ world: host2, now: () => clock.t, rng: new Rng(77) });
    expect(p2.view()).toEqual(before);
    expect(ledger2.state.creatures.map((cr) => cr.id)).toEqual(before.creatures.map((cr) => cr.id));
    expect(ledger2.state.collection.tiles.find((tile) => tile.id === 'expand_path')).toMatchObject({
      defId: 'shop:expand_path', placed: { col: cell.col, row: cell.row },
    });
    expect(ledger2.state.settings).toMatchObject({ sound: false, quality: 'high' });
    // and the reloaded player keeps playing: the roster produces, the placed tile is still legal state
    clock.t += 60000;
    ledger2.tick(60, p2.view().creatures.map((cr) => ({ basePerMinute: c.creature.economy.basePointsPerMinute, rarity: cr.rarity, joy: 0, sleeping: false })), clock.t);
    expect(p2.view().points).toBe(before.points + Math.floor(before.ratePerMinute));
  });
});
