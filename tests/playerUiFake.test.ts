/**
 * Fake PlayerApi invariants (WP-B dev stub). Node-pure: the fake has no timers, tests drive the
 * injected clock and `advance()` by hand. These pin the flows the MVP demo walks end to end:
 * onboarding free egg → hatch → dew accrual → spend → place a tile.
 */
import { describe, expect, it } from 'vitest';
import { createFakeApi } from '../src/desktop/player/fakeApi.ts';
import type { PlayerEvent } from '../src/core/playerApi.ts';
import { loadContent } from './helpers.ts';

const c = loadContent();
const eco = c.economy;

function freshApi() {
  let now = 1_000_000; // fixed epoch so egg progress is a pure function of the injected clock
  const api = createFakeApi(c, { now: () => now, seed: 7 });
  return {
    api,
    tick: (seconds: number) => {
      now += seconds * 1000;
    },
    now: () => now,
  };
}

describe('onboarding', () => {
  it('walks welcome → first_egg → a free egg → hatching', () => {
    const { api } = freshApi();
    expect(api.view().onboarding).toBe('welcome');
    api.advanceOnboarding();
    expect(api.view().onboarding).toBe('first_egg');
    expect(api.view().eggs).toHaveLength(0);
    api.advanceOnboarding();
    const v = api.view();
    expect(v.onboarding).toBe('hatching');
    expect(v.eggs).toHaveLength(1); // free: no dew was needed
    expect(v.points).toBe(0);
    expect(v.eggs[0].eggId).toBe('meadow_egg');
  });

  it('does not hand out a second free egg', () => {
    const { api } = freshApi();
    api.advanceOnboarding();
    api.advanceOnboarding();
    api.advanceOnboarding();
    expect(api.view().eggs).toHaveLength(1);
  });
});

describe('hatch', () => {
  it('refuses before the egg is ready, then reveals a creature and starts dew', () => {
    const { api, tick } = freshApi();
    api.advanceOnboarding();
    api.advanceOnboarding();
    const slot = api.view().eggs[0].slot;
    expect(api.hatch(slot)).toEqual({ ok: false, reason: 'busy' });

    const hatchSeconds = eco.eggs.meadow_egg.hatchMinutes * 60;
    tick(hatchSeconds);
    const v = api.view();
    expect(v.eggs[0].ready).toBe(true);

    const events: PlayerEvent[] = [];
    api.on((e) => events.push(e));
    expect(api.hatch(slot)).toEqual({ ok: true });
    const after = api.view();
    expect(after.eggs).toHaveLength(0);
    expect(after.creatures).toHaveLength(1);
    expect(after.creatures[0].isNew).toBe(true);
    expect(after.onboarding).toBe('meet');
    expect(after.ratePerMinute).toBeGreaterThan(0);
    expect(events.map((e) => e.type)).toContain('hatched');
    // the collection discovers exactly the hatched variant
    expect(after.collection.find((s) => s.variant === after.creatures[0].variant)?.discovered).toBe(true);
    expect(after.collection.every((s) => s.discovered === (s.variant === after.creatures[0].variant))).toBe(true);
  });

  it('is repeatable for a seed', () => {
    const run = () => {
      const { api, tick } = freshApi();
      api.advanceOnboarding();
      api.advanceOnboarding();
      tick(eco.eggs.meadow_egg.hatchMinutes * 60);
      api.hatch(api.view().eggs[0].slot);
      const v = api.view();
      return `${v.creatures[0].rarity}/${v.creatures[0].variant}`;
    };
    expect(run()).toBe(run());
  });
});

describe('economy', () => {
  it('refuses purchases the player cannot afford, then allows them', () => {
    const { api, tick } = freshApi();
    api.advanceOnboarding();
    api.advanceOnboarding();
    tick(eco.eggs.meadow_egg.hatchMinutes * 60);
    api.hatch(api.view().eggs[0].slot);
    expect(api.buy('egg:meadow_egg')).toEqual({ ok: false, reason: 'poor' });

    const v0 = api.view().points;
    api.advance(60); // one minute of dew from the one critter
    expect(api.view().points).toBe(v0 + api.view().ratePerMinute);

    // fast-forward to affording a second egg
    api.advance(60 * 60 * 24);
    const beforeBuy = api.view().points;
    expect(beforeBuy).toBeGreaterThanOrEqual(eco.eggs.meadow_egg.cost);
    expect(api.buy('egg:meadow_egg')).toEqual({ ok: true });
    expect(api.view().eggs).toHaveLength(1);
    expect(api.view().points).toBe(beforeBuy - eco.eggs.meadow_egg.cost);
    expect(api.buy('egg:meadow_egg')).toEqual({ ok: true });
    // incubator cap of 2
    expect(api.buy('egg:meadow_egg')).toEqual({ ok: false, reason: 'full' });
  });

  it('accrues offline dew only through advance (no hidden timers)', () => {
    const { api } = freshApi();
    api.advanceOnboarding();
    api.advanceOnboarding();
    // no creatures yet: nothing accrues
    const before = api.view().points;
    api.advance(600);
    expect(api.view().points).toBe(before);
  });

  it('reports and clears offline progress', () => {
    const { api } = freshApi();
    expect(api.view().offline).toBeNull();
    api.stageOffline(120, 7200);
    expect(api.view().offline).toEqual({ points: 120, seconds: 7200 });
    api.ackOffline();
    expect(api.view().offline).toBeNull();
  });
});

describe('tiles', () => {
  it('sells a tile, offers only adjacent free cells, then locks placement to one spot', () => {
    const { api } = freshApi();
    api.advanceOnboarding();
    api.advanceOnboarding();
    const unlock = eco.tileUnlocks[0];
    const key = `tile:${unlock.id}`;
    expect(api.buy(key)).toEqual({ ok: false, reason: 'poor' });

    // seed points directly via a hatch + long advance
    const f = freshApi();
    f.api.advanceOnboarding();
    f.api.advanceOnboarding();
    f.tick(eco.eggs.meadow_egg.hatchMinutes * 60);
    f.api.hatch(f.api.view().eggs[0].slot);
    f.api.advance(60 * 60 * 24 * 7);
    expect(f.api.buy(key)).toEqual({ ok: true });
    expect(f.api.view().unplacedTiles.map((t) => t.id)).toContain(unlock.id);

    // A tile alone does not expand the world: all nine starter slots are occupied, so purchase land first.
    expect(f.api.placementCells(unlock.id)).toEqual([]);
    expect(f.api.buy('capacity:1')).toEqual({ ok: true });
    expect(f.api.view().capacity).toMatchObject({ unlockedLandSlots: 18, occupiedLandSlots: 9, emptyLandSlots: 9, maxActiveMonsters: 3 });
    const cells = f.api.placementCells(unlock.id);
    expect(cells.length).toBeGreaterThan(0);
    // every cell is adjacent to the scene grid, none overlaps a placed tile
    const sceneCells = new Set(c.scene.tiles.map((t) => `${t.x},${t.z}`));
    for (const cell of cells) {
      expect(sceneCells.has(`${cell.col},${cell.row}`)).toBe(false);
      expect(cells.some((o) => o.col === cell.col + 1 && o.row === cell.row) || cells.some((o) => o.col === cell.col - 1 && o.row === cell.row)
        || cells.some((o) => o.col === cell.col && o.row === cell.row + 1) || cells.some((o) => o.col === cell.col && o.row === cell.row - 1)
        || [...sceneCells].some((s) => {
          const [x, z] = s.split(',').map(Number);
          return Math.abs(x - cell.col) + Math.abs(z - cell.row) === 1;
        })).toBe(true);
    }

    const taken = cells[0];
    expect(f.api.placeTile(unlock.id, 0, 0)).toEqual({ ok: false, reason: 'blocked' }); // part of the scene
    expect(f.api.placeTile(unlock.id, taken.col, taken.row)).toEqual({ ok: true });
    expect(f.api.view().unplacedTiles).toHaveLength(0);
    // the placed cell is now occupied for the next tile
    expect(f.api.placementCells(unlock.id)).toHaveLength(0);
  });
});

describe('object looks and settings', () => {
  it('switches a variant through slots()', () => {
    const { api } = freshApi();
    const slots = api.slots();
    expect(slots.length).toBeGreaterThan(0);
    const s = slots[0];
    const other = s.options.find((o) => o !== s.variant);
    if (!other) return; // single-variant object: nothing to switch
    expect(api.setObjectVariant(s.slotId, other)).toEqual({ ok: true });
    expect(api.slots().find((x) => x.slotId === s.slotId)?.variant).toBe(other);
    expect(api.setObjectVariant(s.slotId, 'no-such-variant')).toEqual({ ok: false, reason: 'blocked' });
  });

  it('stores settings and resets progress', () => {
    const { api } = freshApi();
    api.setSetting('sound', false);
    expect(api.view().settings.sound).toBe(false);
    api.setSetting('quality', 'eco');
    expect(api.view().settings.quality).toBe('eco');
    api.advanceOnboarding();
    api.advanceOnboarding();
    api.resetProgress();
    const v = api.view();
    expect(v.onboarding).toBe('welcome');
    expect(v.eggs).toHaveLength(0);
    expect(v.creatures).toHaveLength(0);
    expect(v.collection.every((s) => !s.discovered)).toBe(true);
  });
});
