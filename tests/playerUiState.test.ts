/**
 * WP-B pure view-model tests (node-pure, no DOM — the overlay itself is exercised by screenshots
 * under reports/mvp/ui/). These pin the copy and state the player actually reads.
 */
import { describe, expect, it } from 'vitest';
import {
  DOCK, EMOTE_LINES, HABITAT_TABS, SETTINGS_TABS, affordState, balanceCue, balanceSnapshot, collectionLooksLabel, collectionStats, effectiveStatus, eggProgress,
  eggSummary, emoteLine, fmtClock, fmtOffline, fmtPoints, fmtRate, fpsFeelLabel, groupDecorationLooks, groupOwnedTiles, hatchCard,
  humanizeSlug, namedGreeting, oddsSignature, onboardingCard, qualityChoices, qualitySummary, rarityRank, readableLabel,
  shopOddsGroups, shopSections, shortageCopy, slotDirection, slotLocationLabel, sortCollectionSlots, tileSpotLabel,
  worldStatusRows, worldGuidance, expandLandLabel,
  type SlotLookOption,
} from '../src/desktop/player/viewModel.ts';
import type { CapacityView, CollectionSlot, EggView, OwnedRewardView, PlayerView, ShopItem } from '../src/core/playerApi.ts';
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
      item({ kind: 'color' }), item({ kind: 'egg', key: 'a' }), item({ kind: 'egg', key: 'b' }), item({ kind: 'tile' }), item({ kind: 'capacity', key: 'capacity:1' }),
    ]);
    expect(sections.map((s) => s.title)).toEqual(['Eggs', 'Land expansion', 'Tiles', 'Critter colours']);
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
    capacity: capacityFixture(),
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

  it('guides with warm, jargon-free copy for every step', () => {
    expect(onboardingCard('welcome', view())?.body).toContain('keeps you company');
    expect(onboardingCard('first_egg', view())?.body).toContain('little time to hatch');
    expect(onboardingCard('meet', view())?.title).toBe('Name your new friend');
    expect(onboardingCard('meet', view())?.body).toContain('A new little friend has hatched');
    expect(onboardingCard('spend', view())?.title).toBe('Dew well spent');
    expect(onboardingCard('spend', view())?.body).toContain('nothing here expires');
    for (const step of ['welcome', 'first_egg', 'hatching', 'meet', 'spend'] as const) {
      const card = onboardingCard(step, view({ eggs: [egg({ ready: true })] }));
      expect(JSON.stringify(card)).not.toMatch(/genetic|variant|[A-Z]{3}-\d{3}/);
    }
  });
});

describe('settings progressive disclosure helpers', () => {
  it('offers Graphics first, then Frame rate, Window and the dedicated Language tab', () => {
    // Language is its own tab (not a header section) so Graphics remains the default and the verified
    // Mini/Standard Adaptive Graphics controls stay above the fold. Native names are shown in the tab.
    expect(SETTINGS_TABS.map((t) => t.id)).toEqual(['graphics', 'framerate', 'window', 'language']);
    expect(SETTINGS_TABS.map((t) => t.label)).toEqual(['Graphics', 'Frame rate', 'Window', 'Language']);
  });

  it('summarises the effective state compactly and keeps the full wording accessible', () => {
    const focused = effectiveStatus({ mode: 'focused', effectiveFps: 60, presetLabel: 'Balanced', graphicsLabel: 'Medium' });
    expect(focused.shortLabel).toBe('Focused · 60 FPS');
    expect(focused.facts).toBe('Balanced · Medium');
    expect(focused.full).toBe('Now: Focused · 60 FPS limit · preset Balanced · graphics Medium');
    expect(focused.eased).toBe(false);

    const eased = effectiveStatus({ mode: 'focused', effectiveFps: 60, presetLabel: 'Balanced', graphicsLabel: 'High', eased: true });
    expect(eased.shortLabel).toBe('Focused · 60 FPS');
    expect(eased.facts).toBe('Balanced · High · eased by Adaptive');
    expect(eased.full).toContain('graphics High (eased by Adaptive Graphics)');
    expect(eased.eased).toBe(true);

    const unfocused = effectiveStatus({ mode: 'unfocused', effectiveFps: 22, presetLabel: 'Balanced', graphicsLabel: 'Medium' });
    expect(unfocused.shortLabel).toBe('Unfocused · 22 FPS');
    expect(unfocused.full).toBe('Now: Unfocused · 22 FPS limit · preset Balanced · graphics Medium');

    const hidden = effectiveStatus({ mode: 'hidden', effectiveFps: 0, presetLabel: 'Custom', graphicsLabel: 'Low' });
    expect(hidden.shortLabel).toBe('Hidden · paused');
    expect(hidden.facts).toBe('Custom · Low');
    expect(hidden.full).toBe('Now: Hidden — rendering paused · preset Custom · graphics Low');
  });

  it('keeps the selected quality and frame-rate feel to one calm line', () => {
    expect(qualitySummary('low')).toContain('75% sharpness');
    expect(qualitySummary('low')).toContain('50% effects');
    expect(qualitySummary('medium')).toContain('90% sharpness');
    expect(qualitySummary('medium')).toContain('75% effects');
    expect(qualitySummary('high')).toContain('Native sharpness');
    expect(qualitySummary('ultra')).toBe('');
    expect(fpsFeelLabel(15)).toBe('Most efficient');
    expect(fpsFeelLabel(22)).toBe('Low-power middle ground');
    expect(fpsFeelLabel(30)).toBe('Balanced smoothness');
    expect(fpsFeelLabel(60)).toBe('Most responsive');
    expect(fpsFeelLabel(99)).toBe('99 FPS');
  });
});

describe('shop hierarchy helpers', () => {
  const item = (over: Partial<ShopItem> = {}): ShopItem => ({
    key: 'k', kind: 'egg', label: 'L', description: 'D', cost: 10, affordable: true, owned: false, locked: false, ...over,
  });
  const standard = [
    { rarity: 'common', percent: 55 }, { rarity: 'uncommon', percent: 28 }, { rarity: 'rare', percent: 12 },
    { rarity: 'epic', percent: 4 }, { rarity: 'legendary', percent: 1 },
  ];

  it('signs rarity tables independently of entry order and ignores fixed-price rows', () => {
    expect(oddsSignature(undefined)).toBe('');
    expect(oddsSignature([])).toBe('');
    expect(oddsSignature(standard)).toBe('common:55|epic:4|legendary:1|rare:12|uncommon:28');
    expect(oddsSignature([...standard].reverse())).toBe(oddsSignature(standard));
  });

  it('discloses one shared table once for a section with matching rows', () => {
    const groups = shopOddsGroups([
      item({ key: 'egg:meadow_egg', odds: standard }),
      item({ key: 'incubator:slot' }),
      item({ key: 'egg:gilded_egg', odds: [...standard].reverse() }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].keys).toEqual(['egg:meadow_egg', 'egg:gilded_egg']);
    expect(groups[0].allShare).toBe(true);
    expect(groups[0].odds).toEqual(standard);
  });

  it('keeps different tables separate so only mixed sections need per-row odds', () => {
    const other = [{ rarity: 'common', percent: 80 }, { rarity: 'rare', percent: 20 }];
    const groups = shopOddsGroups([
      item({ key: 'a', odds: standard }),
      item({ key: 'fixed' }),
      item({ key: 'b', odds: other }),
    ]);
    expect(groups).toHaveLength(2);
    expect(groups.every((g) => !g.allShare)).toBe(true);
    expect(groups.map((g) => g.keys)).toEqual([['a'], ['b']]);
    expect(shopOddsGroups([item({ key: 'fixed' })])).toEqual([]);
  });

  it('puts affordability in gentle shortage copy instead of a second price state', () => {
    expect(shortageCopy(38)).toBe('A little more dew — 38 to go.');
    expect(shortageCopy(1200)).toBe('A little more dew — 1200 to go.');
    expect(shortageCopy(0)).toBe('');
    expect(shortageCopy(-4)).toBe('');
    expect(shortageCopy(1.2)).toBe('A little more dew — 2 to go.');
    expect(shortageCopy(Number.NaN)).toBe('');
  });
});

describe('habitat friendly labels and grouping', () => {
  it('humanises slug ids for fallback labels and never returns internal art codes', () => {
    expect(humanizeSlug('meadow_west')).toBe('Meadow West');
    expect(humanizeSlug('log_rest')).toBe('Log Rest');
    expect(humanizeSlug('')).toBe('');
    expect(readableLabel('Round Bush')).toBe('Round Bush');
    expect(readableLabel('Path, end')).toBe('Path, end');
    expect(readableLabel('meadow_west')).toBe('Meadow West');
    expect(readableLabel('aurora-veil')).toBe('Aurora Veil');
    expect(readableLabel('CIN-006')).toBe('');
    expect(readableLabel(undefined)).toBe('');
  });

  it('turns tile:slot ids into friendly place and compass names', () => {
    expect(HABITAT_TABS.map((t) => t.id)).toEqual(['tiles', 'decorations', 'looks']);
    expect(HABITAT_TABS.map((t) => t.label)).toEqual(['Tiles', 'Decorations', 'Looks']);
    expect(slotLocationLabel('meadow_west:nw')).toBe('Meadow West · North-west');
    expect(slotLocationLabel('sakura:e')).toBe('Sakura · East');
    expect(slotLocationLabel('pond:c')).toBe('Pond · Centre');
    expect(slotLocationLabel('secret_grove:sw')).toBe('Secret Grove · South-west');
    expect(slotLocationLabel('no_slot')).toBe('No Slot');
    expect(slotDirection('NE')).toBe('North-east');
    expect(slotLocationLabel('')).toBe('');
    expect(tileSpotLabel(0, 0)).toBe('Column 1 · Row 1');
    expect(tileSpotLabel(2, 1)).toBe('Column 3 · Row 2');
  });

  it('groups repeated owned tiles while each instance keeps its own placement and id', () => {
    const tile = (id: string, label: string, placed = false): OwnedRewardView => ({
      id, definition: 'starter:' + label.toLowerCase(), kind: 'tile', rarity: 'common', label, exchangeable: false, placed,
    });
    const tiles: OwnedRewardView[] = [
      tile('a', 'Meadow', true), tile('b', 'Meadow', true), tile('c', 'Pond', true), tile('d', 'Extra meadow slab'),
      tile('e', 'Meadow', true), tile('f', 'Meadow'),
      { id: 'skin-1', definition: 'morning-peach', kind: 'skin', rarity: 'common', label: 'Morning Peach', exchangeable: false },
    ];
    const placed = [
      { id: 'a', col: 0, row: 0 }, { id: 'b', col: 1, row: 1 }, { id: 'c', col: 2, row: 1 }, { id: 'e', col: 2, row: 2 },
    ];
    const groups = groupOwnedTiles(tiles, placed);
    expect(groups.map((g) => [g.label, g.total, g.summary])).toEqual([
      ['Meadow', 4, '3 placed · 1 in inventory'],
      ['Pond', 1, 'All placed'],
      ['Extra meadow slab', 1, 'In your inventory'],
    ]);
    expect(groups[0].entries.map((entry) => entry.spot?.id ?? null)).toEqual(['a', 'b', 'e', null]);
    expect(groups[0].entries.map((entry) => entry.tile.id)).toEqual(['a', 'b', 'e', 'f']);
    expect(groups[2].entries[0].tile.id).toBe('d');
    expect(groups[2].entries[0].spot).toBeNull();
    expect(groups.flatMap((g) => g.entries).some((entry) => entry.tile.kind === 'skin')).toBe(false);
  });

  it('groups built-in looks by authored object and variant names with friendly spots', () => {
    const c = loadContent();
    const slots: SlotLookOption[] = [
      { slotId: 'meadow_west:nw', object: 'bush_round', variant: 'green', options: ['green', 'blossom'] },
      { slotId: 'pines:nw', object: 'bush_round', variant: 'green', options: ['green', 'berry', 'blossom'] },
      { slotId: 'pond:nw', object: 'bush_round', variant: 'green', options: ['green', 'berry'] },
      { slotId: 'pond:n', object: 'mushroom_cluster', variant: 'coral', options: ['coral'] },
      { slotId: 'trailhead:ne', object: 'flower_patch', variant: 'lilac', options: ['pink', 'white', 'yellow', 'lilac'] },
      { slotId: 'sakura:e', object: 'flower_patch', variant: 'yellow', options: ['pink', 'white', 'yellow', 'lilac'] },
      { slotId: 'path_east:s', object: 'flower_patch', variant: 'yellow', options: ['pink', 'white', 'yellow', 'lilac'] },
      { slotId: 'pond:ne', object: 'rock_cluster', variant: 'mossy', options: ['plain', 'mossy'] },
    ];
    const groups = groupDecorationLooks(slots, c.objects.objects, ['pond:nw']);
    expect(groups.map((g) => g.label)).toEqual(['Round Bush', 'Flower Patch', 'Rock Cluster']);
    expect(groups[0].spots.map((s) => s.slotId)).toEqual(['meadow_west:nw', 'pines:nw']);
    expect(groups[0].spots[0].placeLabel).toBe('Meadow West · North-west');
    expect(groups[0].summary).toBe('Leafy ×2');
    expect(groups[0].spots[0].variantLabel).toBe('Leafy');
    expect(groups[0].spots[0].options).toEqual([{ value: 'green', label: 'Leafy' }, { value: 'blossom', label: 'Blossom' }]);
    expect(groups[1].spots).toHaveLength(3);
    expect(groups[1].spots[0].placeLabel).toBe('Trailhead · North-east');
    expect(groups[1].spots[0].variantLabel).toBe('Lilac');
    expect(groups[1].spots[0].options.map((o) => o.label)).toEqual(['Pink', 'White', 'Buttercup', 'Lilac']);
    expect(groups[1].summary).toBe('Buttercup ×2 · Lilac ×1');
    expect(groups[2].summary).toBe('Mossy ×1');
    // Single-option ornaments and slots occupied by an owned decoration are not restyling targets.
    expect(groups.flatMap((g) => g.spots).some((s) => s.slotId === 'pond:n' || s.slotId === 'pond:nw')).toBe(false);
    const visible = groups.flatMap((g) => [g.label, g.summary, ...g.spots.flatMap((s) => [s.placeLabel, s.variantLabel, ...s.options.map((o) => o.label)])]).join(' | ');
    expect(visible).not.toContain(':');
    expect(visible).not.toContain('_');
  });

  it('humanises unknown definitions instead of showing raw keys, while option values stay intact for the API', () => {
    const groups = groupDecorationLooks([
      { slotId: 'secret_grove:sw', object: 'lantern_post', variant: 'warm_glow', options: ['warm_glow', 'soft_blue'] },
    ], {});
    expect(groups).toHaveLength(1);
    expect(groups[0].label).toBe('Lantern Post');
    expect(groups[0].spots[0].placeLabel).toBe('Secret Grove · South-west');
    expect(groups[0].spots[0].variantLabel).toBe('Warm Glow');
    expect(groups[0].summary).toBe('Warm Glow ×1');
    expect(groups[0].spots[0].options).toEqual([{ value: 'warm_glow', label: 'Warm Glow' }, { value: 'soft_blue', label: 'Soft Blue' }]);
    expect(groups[0].spots[0].slotId).toBe('secret_grove:sw');
  });
});

describe('collection wording', () => {
  it('uses a friendly looks-found ladder rather than genetics jargon', () => {
    expect(collectionLooksLabel({ discovered: 1, total: 60 })).toBe('Looks found · 1 of 60');
    expect(collectionLooksLabel({ discovered: 0, total: 0 })).toBe('Looks found · 0 of 0');
    expect(collectionLooksLabel({ discovered: 12, total: 60 })).not.toMatch(/genetic/i);
  });
});


describe('creature personality and hatch beats', () => {
  it('emote lines cycle without repeating a stale one', () => {
    expect(EMOTE_LINES.length).toBeGreaterThan(2);
    expect(emoteLine(0)).toBe(emoteLine(EMOTE_LINES.length));
    expect(emoteLine(-1)).toBe(emoteLine(1)); // abs(), so negatives mirror forward indices
    expect(EMOTE_LINES.every((line) => /\p{L}/u.test(line))).toBe(true); // friendly words, never punctuation-only garnish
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

describe('dew balance game-feel cue', () => {
  it('signals gain only when the displayed balance actually rises', () => {
    const start = balanceSnapshot(10);
    expect(balanceCue(null, start)).toBeNull();
    expect(balanceCue(start, balanceSnapshot(10.4))).toBeNull(); // fractional passive tick changes no visible digit
    expect(balanceCue(start, balanceSnapshot(11))).toBe('gain');
    expect(balanceCue(balanceSnapshot(12345), balanceSnapshot(12445))).toBe('gain');
  });

  it('signals a soft spend when shown dew falls, including compact-label rounding boundaries', () => {
    expect(balanceCue(balanceSnapshot(100), balanceSnapshot(60))).toBe('spend');
    expect(balanceCue(balanceSnapshot(9999), balanceSnapshot(12345))).toBe('gain');
    expect(balanceCue(balanceSnapshot(12345), balanceSnapshot(9999))).toBe('spend');
    expect(balanceCue(balanceSnapshot(50), balanceSnapshot(50))).toBeNull();
  });

  it('sanitizes non-finite snapshots and never cues from an unchanged displayed label', () => {
    expect(balanceSnapshot(Number.NaN)).toEqual({ shown: fmtPoints(0), points: 0 });
    expect(balanceCue(balanceSnapshot(12340), balanceSnapshot(12349))).toBeNull();
    expect(balanceCue(balanceSnapshot(-2), balanceSnapshot(0))).toBeNull(); // both display as zero
  });
});

function capacityFixture(over: Partial<CapacityView> = {}): CapacityView {
  return {
    tiles: 9, creatures: 3, placed: 9, active: 0, earning: 0, unlockedLandSlots: 9, occupiedLandSlots: 9, emptyLandSlots: 0,
    ownedTiles: 9, availableInventoryTiles: 0, activeMonsters: 0, maxActiveMonsters: 3, tilesPerCapacityGroup: 9, monstersPerCapacityGroup: 3,
    nextMonsterCapacity: 6, nextCapacityAt: 18, tilesRequiredForNextCapacity: 9, landTier: 0, maxLandTier: 3,
    nextExpansion: { key: 'capacity:1', tier: 1, cost: 350, slotsAdded: 9, unlockedAfter: 18, affordable: true },
    fullMessage: 'All unlocked land slots are occupied. Expand land, then place 9 more tiles to increase monster capacity to 6.',
    fullMessageRef: { key: 'capacity.guidance', params: { mode: 'expandFirst', count: 9, next: 6, empty: 0, available: 0, need: 9, placed: 9, max: 3 } },
    ...over,
  };
}

describe('authoritative world status copy', () => {
  it('distinguishes unlocked, occupied, empty, inventory, active monsters and next capacity', () => {
    const rows = worldStatusRows(capacityFixture());
    expect(rows.map((r) => r.id)).toEqual(['unlocked', 'occupied', 'empty', 'available', 'active', 'next']);
    expect(rows.map((r) => [r.label, r.value])).toEqual([
      ['Unlocked land slots', '9'], ['Occupied land slots', '9'], ['Empty land slots', '0'],
      ['Available inventory tiles', '0'], ['Active monsters', '0 / 3'], ['Next monster capacity', '6'],
    ]);
  });
  it('uses localized guidance for the next capacity group and distinct expand-land label', () => {
    const base = capacityFixture();
    expect(worldGuidance(base)).toMatch(/^All unlocked land slots are occupied\. Expand land, then place 9 more tiles to increase monster capacity to 6\.$/);
    expect(expandLandLabel(base.nextExpansion!)).toMatch(/^Expand Land .*350/);
    const almost = capacityFixture({
      tiles: 18, creatures: 3, placed: 17, unlockedLandSlots: 18, occupiedLandSlots: 17, emptyLandSlots: 1, ownedTiles: 41,
      availableInventoryTiles: 24, active: 3, earning: 3, activeMonsters: 3, nextMonsterCapacity: 6, nextCapacityAt: 18,
      tilesRequiredForNextCapacity: 1, landTier: 1, nextExpansion: { key: 'capacity:2', tier: 2, cost: 800, slotsAdded: 9, unlockedAfter: 27, affordable: true },
      fullMessage: 'Place 1 more tile to increase monster capacity to 6.',
      fullMessageRef: { key: 'capacity.guidance', params: { mode: 'place', count: 1, next: 6, empty: 1, available: 24, need: 0, placed: 17, max: 3 } },
    });
    expect(almost).toMatchObject({ unlockedLandSlots: 18, occupiedLandSlots: 17, emptyLandSlots: 1, availableInventoryTiles: 24, activeMonsters: 3, maxActiveMonsters: 3, nextMonsterCapacity: 6 });
    expect(worldGuidance(almost)).toBe('Place 1 more tile to increase monster capacity to 6.');
    const rows = worldStatusRows(almost);
    expect(rows.find((r) => r.id === 'available')?.value).toBe('24');
    expect(rows.find((r) => r.id === 'active')?.value).toBe('3 / 3');
    expect(rows.find((r) => r.id === 'next')?.value).toBe('6');
  });
  it('explains the collect, expand and final-land cases in plain language', () => {
    const collect = capacityFixture({
      unlockedLandSlots: 18, occupiedLandSlots: 9, emptyLandSlots: 9, ownedTiles: 11, availableInventoryTiles: 2,
      fullMessage: 'You have 9 empty land slots, but only 2 available tiles. Obtain 7 more tiles to increase monster capacity to 6.',
      fullMessageRef: { key: 'capacity.guidance', params: { mode: 'collect', count: 9, next: 6, empty: 9, available: 2, need: 7, placed: 9, max: 3 } },
    });
    expect(worldGuidance(collect)).toMatch(/Obtain 7 more tiles to increase monster capacity to 6/);
    const expand = capacityFixture({
      unlockedLandSlots: 12, occupiedLandSlots: 10, emptyLandSlots: 2, availableInventoryTiles: 20,
      fullMessage: 'Place 8 more tiles to increase monster capacity to 6. Expand land to unlock enough slots for them.',
      fullMessageRef: { key: 'capacity.guidance', params: { mode: 'expand', count: 8, next: 6, empty: 2, available: 20, need: 0, placed: 10, max: 3 } },
    });
    expect(worldGuidance(expand)).toMatch(/Expand land to unlock enough slots for them/);
    const last = capacityFixture({
      tiles: 36, creatures: 12, placed: 36, unlockedLandSlots: 36, occupiedLandSlots: 36, emptyLandSlots: 0, ownedTiles: 36, availableInventoryTiles: 0,
      active: 12, earning: 12, activeMonsters: 12, maxActiveMonsters: 12, nextMonsterCapacity: 15, nextCapacityAt: 45, tilesRequiredForNextCapacity: 9,
      landTier: 3, nextExpansion: null,
      fullMessage: 'All land the world can unlock is occupied. At 36 placed tiles your maximum is 12 active monsters; more capacity arrives with future land expansion.',
      fullMessageRef: { key: 'capacity.guidance', params: { mode: 'max', count: 9, next: 15, empty: 0, available: 0, need: 9, placed: 36, max: 12 } },
    });
    expect(worldGuidance(last)).toMatch(/maximum is 12 active monsters/);
  });
});

describe('onboarding spend card in the trial profile', () => {
  it('points at the free wish ticket when one is waiting, and at the shop otherwise', () => {
    const view = (): PlayerView => ({ points: 0, eggs: [], incubatorSlots: 2, onboarding: 'spend' } as unknown as PlayerView);
    const machine = { id: 'egg', label: 'Creature Egg', blurb: '', kind: 'creature', price: 100, affordable: true, tickets: 1 };
    const withTicket = onboardingCard('spend', { ...view(), gacha: { machines: [machine] } } as unknown as PlayerView);
    expect(withTicket?.cta).toBe('Open Wishes');
    expect(withTicket?.body).toMatch(/ticket/i);
    expect(onboardingCard('spend', view())?.cta).toBe('Peek at the shop');
    const none = onboardingCard('spend', { ...view(), gacha: { machines: [{ ...machine, tickets: 0 }] } } as unknown as PlayerView);
    expect(none?.cta).toBe('Peek at the shop');
  });
});
