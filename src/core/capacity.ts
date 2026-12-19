/**
 * Authoritative active-monster capacity (2026-12-19, supersedes the earlier purchased/min model).
 *
 *   maxActiveMonsters = floor(placedTileCount / tilesPerCapacityGroup) * monstersPerCapacityGroup
 *
 * Only valid tiles CURRENTLY placed in unlocked land slots contribute. Land ownership, owned tiles, inventory,
 * purchased expansions, legacy tier values, historically placed tiles, completed 3×3 blocks and permanent slot
 * entitlements never add capacity. The rule is monotonic but fully reversible: removing enough tiles always lowers
 * the ceiling and restores the same ceiling when the tiles are placed again.
 */
import { z } from 'zod';

/** Defaults mirrored by `collection.habitatCapacity` in content; the content values override these at runtime. */
export const TILES_PER_CAPACITY_GROUP = 9;
export const MONSTERS_PER_CAPACITY_GROUP = 3;

export interface CapacityRule {
  /** Currently placed valid tiles that make one capacity group (default 9). */
  readonly tilesPerHabitat: number;
  /** Active monsters each complete group supports (default 3). */
  readonly creaturesPerHabitat: number;
}

export const DEFAULT_CAPACITY_RULE: CapacityRule = Object.freeze({
  tilesPerHabitat: TILES_PER_CAPACITY_GROUP,
  creaturesPerHabitat: MONSTERS_PER_CAPACITY_GROUP,
});

export const CapacityRuleSchema = z
  .object({
    tilesPerHabitat: z.number().int().min(1).describe('Placed valid tiles required for each capacity group (9 by default)'),
    creaturesPerHabitat: z.number().int().min(1).describe('Active monsters each complete group supports (3 by default)'),
  })
  .default({ tilesPerHabitat: TILES_PER_CAPACITY_GROUP, creaturesPerHabitat: MONSTERS_PER_CAPACITY_GROUP })
  .describe('Authoritative capacity rule: maxActiveMonsters = floor(placedTileCount / tilesPerHabitat) * creaturesPerHabitat. Only currently placed valid tiles count.');

const whole = (n: number) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
const positive = (n: number, fallback: number) => (Number.isFinite(n) && n >= 1 ? Math.floor(n) : fallback);

/** Normalize a possibly partial/legacy/content rule to positive whole numbers. */
export function normalizeCapacityRule(rule?: Partial<CapacityRule> | null): CapacityRule {
  return {
    tilesPerHabitat: positive(rule?.tilesPerHabitat ?? TILES_PER_CAPACITY_GROUP, TILES_PER_CAPACITY_GROUP),
    creaturesPerHabitat: positive(rule?.creaturesPerHabitat ?? MONSTERS_PER_CAPACITY_GROUP, MONSTERS_PER_CAPACITY_GROUP),
  };
}

/** The one authoritative formula. Invalid/negative inputs contribute zero placed tiles. */
export function maxActiveMonsters(placedTiles: number, rule: CapacityRule = DEFAULT_CAPACITY_RULE): number {
  const { tilesPerHabitat, creaturesPerHabitat } = normalizeCapacityRule(rule);
  return Math.floor(whole(placedTiles) / tilesPerHabitat) * creaturesPerHabitat;
}

/** Compatibility name for callers that still speak of one habitat's worth of placed tiles. */
export function habitatCapacity(placedTiles: number, rule: CapacityRule = DEFAULT_CAPACITY_RULE): number {
  return maxActiveMonsters(placedTiles, rule);
}

export interface CapacityProgress {
  readonly placedTiles: number;
  /** Current authoritative maximum active monsters. */
  readonly capacity: number;
  /** Capacity once the next full group of placed tiles is reached. */
  readonly nextCapacity: number;
  /** Total placed tiles required for that next increase. */
  readonly nextCapacityAt: number;
  /** How many more valid tiles must currently be placed for the next increase. */
  readonly tilesRequiredForNext: number;
}

/** Current ceiling plus the next threshold; the next group always exists so future expansion needs no code change. */
export function capacityProgress(placedTiles: number, rule: CapacityRule = DEFAULT_CAPACITY_RULE): CapacityProgress {
  const { tilesPerHabitat, creaturesPerHabitat } = normalizeCapacityRule(rule);
  const placed = whole(placedTiles);
  const groups = Math.floor(placed / tilesPerHabitat);
  const capacity = groups * creaturesPerHabitat;
  const nextCapacityAt = (groups + 1) * tilesPerHabitat;
  return {
    placedTiles: placed,
    capacity,
    nextCapacity: capacity + creaturesPerHabitat,
    nextCapacityAt,
    tilesRequiredForNext: nextCapacityAt - placed,
  };
}

/**
 * The awake monsters that must be recalled into the collection so at most `capacity` stay active. Deterministic and
 * idempotent: the first `capacity` awake friends in roster order stay active (the same order income uses), every later
 * awake friend is recalled. Nobody is removed; recalled friends keep identity, progression, equipment and collection
 * state and wake again when capacity returns.
 */
export function restOverflow(creatures: readonly { readonly id: string; readonly active?: boolean }[], capacity: number): string[] {
  const cap = whole(capacity);
  const out: string[] = [];
  let awake = 0;
  for (const c of creatures) {
    if (c.active === false) continue;
    if (awake < cap) awake++;
    else out.push(c.id);
  }
  return out;
}
