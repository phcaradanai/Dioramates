/**
 * WP-B pure view-model tests (node-pure, no DOM — the overlay itself is exercised by screenshots
 * under reports/mvp/ui/). These pin the copy and state the player actually reads.
 */
import { describe, expect, it } from 'vitest';
import {
  DOCK, EMOTE_LINES, affordState, collectionStats, eggProgress, eggSummary, emoteLine, fmtClock,
  fmtOffline, fmtPoints, fmtRate, hatchCard, namedGreeting, onboardingCard, qualityChoices, rarityRank,
  shopSections, sortCollectionSlots,
} from '../src/desktop/player/viewModel.ts';
import type { CollectionSlot, EggView, PlayerView, ShopItem } from '../src/core/playerApi.ts';
import { loadContent } from './helpers.ts';

const c = loadContent();
const rarityOrder: Record<string, number> = Object.fromEntries(Object.entries(c.economy.rarities).map(([k, r]) => [k, r.order]));

const egg = (over: Partial<EggView> = {}): EggView => ({
  slot: 0, eggId: 'meadow_egg', label: 'Meadow Egg', progress: 0, secondsLeft: 1800, ready: false, ...over,
});

describe('fmt helpers', () => {
  it('formats dew points compactly and never negative', () => {
    expect(fmtPoints(0)).toBe('0');
    expect(fmtPoints(239)).toBe('239');
    expect(fmtPoints(9999)).toBe('9999');
    expect(fmtPoints(12345)).toBe('12.3k');
    expect(fmtPoints(-5)).toBe('0');
  });

  it('rates are +x/min and empty when idle', () => {
    expect(fmtRate(0)).toBe('');
    expect(fmtRate(8.4)).toBe('+8.4/min');
    expect(fmtRate(17.6)).toBe('+18/min');
  });

  it('counts down compactly', () => {
    expect(fmtClock(45.9)).toBe('45s');
    expect(fmtClock(720)).toBe('12m');
    expect(fmtClock(3900)).toBe('1h 05m');
    expect(fmtClock(-10)).toBe('0s');
  });

  it('offline copy is honest and skips non-events', () => {
    expect(fmtOffline(0, 3600)).toBe('');
    expect(fmtOffline(12, 30)).toBe('');
    expect(fmtOffline(120, 7200)).toBe('Welcome back! Your critters made 120 dew while you were away (2h 00m).');
  });
});

describe('egg progress', () => {
  it('bar and label come from the same number', () => {
    const p = eggProgress(egg({ progress: 0.5, secondsLeft: 900 }));
    expect(p.pct).toBe(50);
    expect(p.label).toBe('50% · 15m');
    expect(p.ready).toBe(false);
  });

  it('clamps and says ready', () => {
    expect(eggProgress(egg({ progress: 1.2, ready: true })).pct).toBe(100);
    expect(eggProgress(egg({ progress: 1, ready: true })).label).toBe('Ready!');
  });

  it('summarises the next thing worth tapping', () => {
    expect(eggSummary([], 2)).toBe('0/2 eggs');
    expect(eggSummary([egg({ secondsLeft: 300 }), egg({ secondsLeft: 60 })], 2)).toBe('Next egg 1m');
    expect(eggSummary([egg({ ready: true })], 2)).toBe('1 egg ready');
    expect(eggSummary([egg({ ready: true }), egg({ ready: true })], 2)).toBe('2 eggs ready');
  });
});

describe('shop', () => {
  const item = (over: Partial<ShopItem> = {}): ShopItem => ({
    key: 'k', kind: 'egg', label: 'L', description: 'D', cost: 10, affordable: true, owned: false, locked: false, ...over,
  });

  it('afford state prefers owned/locked over poor', () => {
    expect(affordState(item({ owned: true, affordable: false }))).toBe('owned');
    expect(affordState(item({ locked: true }))).toBe('locked');
    expect(affordState(item({ affordable: false }))).toBe('poor');
    expect(affordState(item())).toBe('ok');
  });

  it('sections keep the dock reading order and drop empty ones', () => {
    const sections = shopSections([
      item({ kind: 'color' }), item({ kind: 'egg', key: 'a' }), item({ kind: 'egg', key: 'b' }), item({ kind: 'tile' }),
    ]);
    expect(sections.map((s) => s.title)).toEqual(['Eggs', 'More world', 'Critter colours']);
    expect(sections[0].items.map((i) => i.key)).toEqual(['a', 'b']);
  });
});

describe('collection', () => {
  const slots = (over: Partial<CollectionSlot>): CollectionSlot => ({
    species: 'curlet', variant: 'peach', rarity: 'common', label: 'Peach', discovered: true, count: 1, ...over,
  });

  it('counts only what is found', () => {
    expect(collectionStats([slots({ discovered: true }), slots({ variant: 'mint', discovered: false, count: 0 })]))
      .toEqual({ discovered: 1, total: 2 });
  });

  it('sorts by rarity order, undiscovered last, then label', () => {
    const sorted = sortCollectionSlots([
      slots({ variant: 'a', rarity: 'epic', label: 'B', discovered: false, count: 0 }),
      slots({ variant: 'b', rarity: 'rare', label: 'Z', discovered: true }),
      slots({ variant: 'c', rarity: 'legendary', label: 'A', discovered: true }),
      slots({ variant: 'd', rarity: 'common', label: 'C', discovered: true }),
      slots({ variant: 'e', rarity: 'rare', label: 'A', discovered: true }),
    ], rarityOrder);
    expect(sorted.map((s) => s.variant)).toEqual(['d', 'e', 'b', 'c', 'a']);
  });
});

describe('onboarding cards', () => {
  const view = (over: Partial<PlayerView> = {}): PlayerView => ({
    points: 0, ratePerMinute: 0, lifetime: 0, onboarding: 'welcome', eggs: [], incubatorSlots: 2,
    creatures: [], collection: [], inventory: [], shop: [], placedTiles: [], unplacedTiles: [], offline: null,
    capacity: { tiles: 9, creatures: 3, placed: 9, active: 0 },
    settings: { quality: 'balanced', sound: true, clickThrough: true, alwaysOnTop: true }, version: 'test', ...over,
  });

  it('covers the MVP flow in order, then stops', () => {
    expect(onboardingCard('welcome', view())?.cta).toBe('Start with a free egg');
    expect(onboardingCard('first_egg', view())?.cta).toBe('Take the egg');
    expect(onboardingCard('hatching', view({ eggs: [egg({ ready: true })] }))?.body).toContain('1 egg ready');
    expect(onboardingCard('meet', view())).not.toBeNull();
    expect(onboardingCard('spend', view())?.cta).toBe('Peek at the shop');
    expect(onboardingCard('done', view())).toBeNull();
  });
});

describe('creature personality and hatch beats', () => {
  it('emote lines cycle without repeating a stale one', () => {
    expect(EMOTE_LINES.length).toBeGreaterThan(2);
    expect(emoteLine(0)).toBe(emoteLine(EMOTE_LINES.length));
    expect(emoteLine(-1)).toBe(emoteLine(1)); // abs(), so negatives mirror forward indices
  });

  it('greetings react to the chosen name and fall back gently', () => {
    expect(namedGreeting('Momo', 0)).toContain('Momo');
    expect(namedGreeting('  ', 1)).toContain('little one');
  });

  it('flourish is earned by rarity or a first look, never random', () => {
    expect(hatchCard({ name: 'A', variant: 'mint', rarity: 'common' }, 'Mint', 0, true).flourish).toBe(false);
    expect(hatchCard({ name: 'A', variant: 'mint', rarity: 'uncommon' }, 'Mint', 1, true).flourish).toBe(true);
    expect(hatchCard({ name: 'A', variant: 'mint', rarity: 'rare' }, 'Mint', 2, false).flourish).toBe(true);
    expect(hatchCard({ name: 'A', variant: 'mint', rarity: 'common' }, 'Mint', 0, false).rarityRank).toBe(0);
  });
});

describe('dock', () => {
  it('has the five panels the MVP flow needs', () => {
    expect(DOCK.map((d) => d.id)).toEqual(['eggs', 'collection', 'shop', 'habitat', 'settings']);
  });

  it('quality choices map onto the shell tiers', () => {
    expect(qualityChoices().map((q) => q.value)).toEqual(['eco', 'balanced', 'high']);
    expect(rarityRank('nope', rarityOrder)).toBe(-1);
  });
});
