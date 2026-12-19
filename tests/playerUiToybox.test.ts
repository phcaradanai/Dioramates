/**
 * V02 toybox view-model helpers (node-pure): responsive layout tiers, collection filters, family counts, rarity stars
 * and the panel identity map that drives the dock / sheet accents.
 */
import { describe, expect, it } from 'vitest';
import { DOCK, PANEL_IDENTITY, familyCounts, friendMatches, layoutTier, nextPresetId, rarityStars, slotMatches } from '../src/desktop/player/viewModel.ts';
import type { CollectionSlot } from '../src/core/playerApi.ts';
import { ICON_NAMES } from '../src/desktop/player/icons.ts';

const slot = (over: Partial<CollectionSlot>): CollectionSlot => ({ species: 'curlet', variant: 'a', rarity: 'common', discovered: false, ...over } as CollectionSlot);

describe('layoutTier', () => {
  it('each fixed window preset gets its own layout', () => {
    expect(layoutTier(480, 460)).toBe('mini');
    expect(layoutTier(640, 600)).toBe('standard');
    expect(layoutTier(960, 720)).toBe('max');
  });
  it('in-between sizes take the nearest smaller layout', () => {
    expect(layoutTier(900, 500)).toBe('mini');
    expect(layoutTier(800, 650)).toBe('standard');
    expect(layoutTier(1280, 900)).toBe('max');
  });
  it('the window control cycles Mini → Standard → Max → Mini', () => {
    const ids = ['mini', 'standard', 'max'];
    expect(nextPresetId(ids, 'mini')).toBe('standard');
    expect(nextPresetId(ids, 'max')).toBe('mini');
    expect(nextPresetId(ids, null)).toBe('mini');
    expect(nextPresetId([], 'mini')).toBe(null);
  });
});

describe('collection filters', () => {
  const slots = [
    slot({ variant: 'a', discovered: true }),
    slot({ variant: 'b', rarity: 'rare' }),
    slot({ species: 'pipkin', variant: 'c', discovered: true, rarity: 'uncommon' }),
  ];
  const friends = [{ species: 'curlet', variant: 'a', active: true }, { species: 'pipkin', variant: 'c', active: false }];
  it('owned / undiscovered / family / rarity split the catalog', () => {
    expect(slots.filter((s) => slotMatches(s, 'all')).length).toBe(3);
    expect(slots.filter((s) => slotMatches(s, 'owned')).map((s) => s.variant)).toEqual(['a', 'c']);
    expect(slots.filter((s) => slotMatches(s, 'undiscovered')).map((s) => s.variant)).toEqual(['b']);
    expect(slots.filter((s) => slotMatches(s, 'family:pipkin')).map((s) => s.variant)).toEqual(['c']);
    expect(slots.filter((s) => slotMatches(s, 'rarity:rare')).map((s) => s.variant)).toEqual(['b']);
  });
  it('awake / resting follow the owned friends', () => {
    expect(slots.filter((s) => slotMatches(s, 'awake', friends)).map((s) => s.variant)).toEqual(['a']);
    expect(slots.filter((s) => slotMatches(s, 'resting', friends)).map((s) => s.variant)).toEqual(['c']);
  });
  it('friend filters never hide a friend for catalog-only filters except "not yet"', () => {
    const f = { species: 'curlet', rarity: 'common', active: false };
    expect(friendMatches(f, 'owned')).toBe(true);
    expect(friendMatches(f, 'undiscovered')).toBe(false);
    expect(friendMatches(f, 'resting')).toBe(true);
    expect(friendMatches(f, 'awake')).toBe(false);
    expect(friendMatches(f, 'family:pipkin')).toBe(false);
  });
  it('familyCounts gives found/total per family in catalog order', () => {
    expect(familyCounts(slots)).toEqual([{ species: 'curlet', found: 1, total: 2 }, { species: 'pipkin', found: 1, total: 1 }]);
  });
});

describe('rarityStars', () => {
  it('uses the economy order, clamped to 1..5', () => {
    const orders = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4 };
    expect(rarityStars('common', orders)).toBe(1);
    expect(rarityStars('legendary', orders)).toBe(5);
    expect(rarityStars('mystery', orders)).toBe(1);
  });
});

describe('panel identity', () => {
  it('every dock destination (and Home, Wishes, Journal) has an accent and a real illustrated icon', () => {
    for (const id of [...DOCK.map((d) => d.id), 'home', 'wishes', 'journal']) {
      const ident = PANEL_IDENTITY[id as keyof typeof PANEL_IDENTITY];
      expect(ident, id).toBeTruthy();
      expect(ICON_NAMES).toContain(ident.icon);
    }
  });
});
