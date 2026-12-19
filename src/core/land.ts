/**
 * Authoritative land ownership, land-slot layout and expansion offers (2026-12-19).
 *
 * - Every new player starts with the first expansion group unlocked (9 slots = the approved 3×3 starting area).
 * - Expansion tiers and prices come from `collection.capacities`; owning a higher tier only unlocks land slots. It never
 *   places tiles, grants tiles or grants monster capacity.
 * - Unlocked land coordinates are derived from `environment.world.capacity.grid` and `collection.habitatCapacity`, so
 *   future grids/expansions extend through content rather than a current-habitat or 36-tile hardcode.
 * - Land ownership is persistent: removing a tile never touches the unlocked tier.
 */
import type { Content } from './schema.ts';
import { normalizeCapacityRule, type CapacityRule } from './capacity.ts';

export interface LandSlot {
  /** Stable slot id (`land:<col>:<row>`), independent of the content scene that may later decorate this region. */
  readonly id: string;
  readonly col: number;
  readonly row: number;
  /** Zero-based expansion group this slot belongs to. */
  readonly expansion: number;
  /** Global row-major index in the expansion order. */
  readonly index: number;
}

export interface LandTier {
  readonly tier: number;
  /** Cumulative unlocked land slots after purchasing this tier. */
  readonly unlockedSlots: number;
  /** Additional slots unlocked by this tier over the previous one. */
  readonly slotsAdded: number;
  /** Dew price from `collection.capacities`; tier 0 is the free starter. */
  readonly cost: number;
}

export interface LandRules {
  readonly grid: readonly [number, number];
  readonly capacityRule: CapacityRule;
  readonly slots: readonly LandSlot[];
  readonly tiers: readonly LandTier[];
  readonly maxTier: number;
  readonly maxUnlockedSlots: number;
}

export interface LandExpansionOffer {
  /** Existing shop key (`capacity:<tier>`) kept for transaction/UI compatibility. */
  readonly key: string;
  readonly tier: number;
  readonly cost: number;
  readonly slotsAdded: number;
  readonly unlockedAfter: number;
  readonly affordable: boolean;
}

const intAtLeast = (n: unknown, fallback: number, min = 0): number => (typeof n === 'number' && Number.isFinite(n) && Math.floor(n) >= min ? Math.floor(n) : fallback);

/**
 * Derive the full land-slot catalog and purchasable tiers from content. Expansion regions are square blocks of
 * `side = sqrt(tilesPerHabitat)` tiles in row-major block order: a 6×6 world with the standard 3×3 group produces
 * [0,0] → [3,0] → [0,3] → [3,3], the existing approved connected-world origins. Within a region slots are unlocked
 * row by row, always adjacent to land that is already available.
 */
export function landRules(content: Pick<Content, 'environment' | 'collection'>): LandRules {
  const coll = content.collection as Pick<Content['collection'], 'capacities' | 'habitatCapacity'> | undefined;
  const env = content.environment as { world?: { capacity?: { grid?: readonly number[]; tilesPerHabitat?: number; maxTiles?: number } } } | undefined;
  const capacityRule = normalizeCapacityRule(coll?.habitatCapacity);
  const per = capacityRule.tilesPerHabitat;
  const gridRaw = env?.world?.capacity?.grid;
  const grid: readonly [number, number] = [intAtLeast(gridRaw?.[0], 6, 1), intAtLeast(gridRaw?.[1], 6, 1)];
  const side = Math.max(1, Math.round(Math.sqrt(per)));
  const region = side * side;
  const slots: LandSlot[] = [];
  for (let blockRow = 0; blockRow < grid[1]; blockRow += side) {
    for (let blockCol = 0; blockCol < grid[0]; blockCol += side) {
      for (let dr = 0; dr < side; dr++) {
        for (let dc = 0; dc < side; dc++) {
          const col = blockCol + dc;
          const row = blockRow + dr;
          if (col >= grid[0] || row >= grid[1]) continue;
          const index = slots.length;
          slots.push({ id: `land:${col}:${row}`, col, row, expansion: Math.floor(index / region), index });
        }
      }
    }
  }
  const rawTiers = Array.isArray(coll?.capacities) ? coll.capacities : [];
  let previous = 0;
  const tiers: LandTier[] = [];
  for (let i = 0; i < rawTiers.length; i++) {
    const entry = rawTiers[i]!;
    const requested = intAtLeast(entry.tiles, previous + region, 1);
    const unlockedSlots = Math.min(slots.length, requested);
    tiers.push({ tier: i, unlockedSlots, slotsAdded: Math.max(0, unlockedSlots - previous), cost: intAtLeast(entry.cost, 0, 0) });
    previous = Math.max(previous, unlockedSlots);
  }
  if (!tiers.length) {
    const unlockedSlots = Math.min(slots.length, region);
    tiers.push({ tier: 0, unlockedSlots, slotsAdded: unlockedSlots, cost: 0 });
  }
  const maxTier = tiers.length - 1;
  return { grid, capacityRule, slots, tiers, maxTier, maxUnlockedSlots: tiers[maxTier]!.unlockedSlots };
}

/** Clamp any persisted tier into the supported content range (invalid/legacy values never unlock beyond the world). */
export function normalizeLandTier(rules: LandRules, tier: unknown): number {
  return Math.min(rules.maxTier, Math.max(0, intAtLeast(tier, 0, 0)));
}

export function unlockedLandSlotCount(rules: LandRules, tier: unknown): number {
  return rules.tiers[normalizeLandTier(rules, tier)]!.unlockedSlots;
}

/** Ordered unlocked slots for a purchased tier. Land remains unlocked even when every tile is removed. */
export function unlockedLandSlots(rules: LandRules, tier: unknown): LandSlot[] {
  return rules.slots.slice(0, unlockedLandSlotCount(rules, tier));
}

export function isUnlockedLandSlot(rules: LandRules, tier: unknown, col: number, row: number): boolean {
  if (!Number.isInteger(col) || !Number.isInteger(row)) return false;
  const count = unlockedLandSlotCount(rules, tier);
  for (let i = 0; i < count; i++) {
    const s = rules.slots[i]!;
    if (s.col === col && s.row === row) return true;
  }
  return false;
}

/** The next land expansion in purchase order, or null when every tier the content defines is already owned. */
export function nextLandOffer(rules: LandRules, tier: unknown, points: number): LandExpansionOffer | null {
  const owned = normalizeLandTier(rules, tier);
  const next = owned + 1;
  if (next > rules.maxTier) return null;
  const offer = rules.tiers[next]!;
  return {
    key: `capacity:${next}`,
    tier: next,
    cost: offer.cost,
    slotsAdded: offer.slotsAdded,
    unlockedAfter: offer.unlockedSlots,
    affordable: Number.isFinite(points) && points >= offer.cost,
  };
}

/** What the player's land, inventory and world currently hold — the single source for the player-facing counters. */
export interface WorldLandSnapshot {
  readonly landTier: number;
  readonly unlockedSlots: number;
  readonly occupiedSlots: number;
  readonly emptySlots: number;
  readonly ownedTiles: number;
  readonly availableTiles: number;
}

export function landSnapshot(rules: LandRules, tier: unknown, tiles: readonly { readonly placed: unknown }[]): WorldLandSnapshot {
  const landTier = normalizeLandTier(rules, tier);
  const unlockedSlots = rules.tiers[landTier]!.unlockedSlots;
  const ownedTiles = tiles.length;
  const placed = tiles.reduce((n, t) => n + (t.placed ? 1 : 0), 0);
  const occupiedSlots = Math.min(placed, unlockedSlots);
  return { landTier, unlockedSlots, occupiedSlots, emptySlots: unlockedSlots - occupiedSlots, ownedTiles, availableTiles: Math.max(0, ownedTiles - placed) };
}
