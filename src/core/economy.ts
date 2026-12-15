/**
 * Economy (Bible 08): passive Dewdrop generation, egg gacha, rarity, colour gacha, object variants
 * and tile unlocks, plus the save that carries them. Pure roll functions and the Ledger are shared by
 * the player runtime (src/world/player.ts) and the tests; the UI consumes them through PlayerApi.
 *
 * Save v3 (User's Content & Collection V1): `collection` carries owned instances — tiles, objects
 * and skins — plus the capacity tier; v2's placedTiles/unplacedTiles migrate into tile instances.
 * Only active creatures occupy a world slot and produce. Old saves keep every point, unlock and
 * creature; a denied action never costs anything.
 */
import type { EconomyDefT } from './schema.ts';
import type { OnboardingStep } from './playerApi.ts';
import { Rng } from './rng.ts';
import type { SurfaceSnapshot } from './surfaces.ts';
import { z } from 'zod';

/** One creature of the saved roster. `spawnTile` empty = fall back to the first resolved tile. */
export interface SavedCreature {
  id: string;
  species: string;
  variant: string;
  rarity: string;
  name: string;
  spawnTile: string;
  isNew?: boolean;
  /** only active creatures occupy a world slot and produce (migration activates the first N) */
  active?: boolean;
  /** owned skin instance id dressing this creature (null = species default look) */
  skinId?: string | null;
}

/** An incubating egg. Absolute timestamps: offline time advances incubation for free. */
export interface IncubatingEgg {
  slot: number;
  eggId: string;
  /** epoch ms when the egg entered the slot */
  boughtAt: number;
  hatchMs: number;
}

/** One owned tile. Starters reuse their authored tile id; rolled/bought tiles get fresh ids. */
export interface TileInstance {
  id: string;
  /** `starter:<type>` | `shop:<unlockId>` | collection tileReward id */
  defId: string;
  type: string;
  rarity: string;
  starter: boolean;
  /** authored placement (starters): preserved so a moved tile keeps its authored slots and rot */
  origin?: { col: number; row: number; level: number; rot: number };
  placed: { col: number; row: number; level: number } | null;
}

/** One owned object instance. `placedAt` = `tileId:slotKey`, null = in inventory. */
export interface ObjectInstance {
  id: string;
  defId: string;
  object: string;
  variant: string;
  rarity: string;
  placedAt: string | null;
}

/** One owned skin instance. `equippedTo` = creature id, null = unequipped. */
export interface SkinInstance {
  id: string;
  defId: string;
  rarity: string;
  equippedTo: string | null;
}

export interface CollectionState {
  /** index into content.collection.capacities */
  tier: number;
  tiles: TileInstance[];
  objects: ObjectInstance[];
  skins: SkinInstance[];
}

export interface SaveState {
  version: 3;
  points: number;
  lifetime: number;
  lastSeen: number;
  unlocks: string[];
  creatures: SavedCreature[];
  surface?: SurfaceSnapshot;
  onboarding: OnboardingStep;
  incubator: { slots: number; eggs: IncubatingEgg[] };
  collection: CollectionState;
  /** `tileId:slotKey` → object variant shown (built-in picks and instance placements share this render truth) */
  objectVariants: Record<string, string>;
  /** creature ids that have been colour-rolled at least once (reroll pricing) */
  recolored?: string[];
  settings: { quality?: 'eco' | 'balanced' | 'high'; frameCap?: 'auto' | '60' | '30' | '15'; sound: boolean; clickThrough: boolean; alwaysOnTop: boolean };
}

/** Any in-memory save the runtime can be handed: a complete v3, a legacy v2, or a partial. */
export type SaveStateAny = Partial<SaveState> & {
  version?: number;
  placedTiles?: { unlockId: string; id: string; type: string; col: number; row: number; level: number }[];
  unplacedTiles?: string[];
};

export function newSave(now: number): SaveState {
  return {
    version: 3,
    points: 0,
    lifetime: 0,
    lastSeen: now,
    unlocks: [],
    creatures: [],
    onboarding: 'welcome',
    incubator: { slots: 1, eggs: [] },
    collection: { tier: 0, tiles: [], objects: [], skins: [] },
    objectVariants: {},
    settings: { sound: true, clickThrough: true, alwaysOnTop: true },
  };
}

// ───────────────────────────────────────────── save parsing & migration

/** What a migration needs to know about the world it is migrating into. */
export interface MigrationOpts {
  /** the scene's authored starter creature (v1 saves with no roster) */
  seedCreature?: SavedCreature;
  /** the scene's authored tiles: they become owned starter instances */
  sceneTiles?: { id: string; type: string; x: number; z: number; rot: number; level: number }[];
  /** the economy's tile unlocks: types for v2 unplaced tile ids */
  tileUnlocks?: { id: string; type: string }[];
  /** capacity tier 0 creature count; creatures beyond it stay inactive (undefined = all active) */
  creatureCapacity?: number;
  capacities?: readonly { tiles: number; creatures: number }[];
}

const CreatureSaveV2 = z.object({
  id: z.string(),
  species: z.string(),
  variant: z.string(),
  rarity: z.string(),
  name: z.string(),
  spawnTile: z.string(),
  isNew: z.boolean().optional(),
});

const CreatureSaveV3 = CreatureSaveV2.extend({
  active: z.boolean().optional(),
  skinId: z.string().nullable().optional(),
});

const SettingsSave = z.object({
  quality: z.enum(['eco', 'balanced', 'high']).optional(),
  frameCap: z.enum(['auto', '60', '30', '15']).optional(),
  sound: z.boolean(),
  clickThrough: z.boolean(),
  alwaysOnTop: z.boolean(),
});

const IncubatorSave = z.object({
  slots: z.number().int().min(1),
  eggs: z.array(z.object({ slot: z.number().int().min(0), eggId: z.string(), boughtAt: z.number(), hatchMs: z.number().positive() })),
});

/** v1 (passive-only milestone): unknown fields are preserved via passthrough. */
const SaveV1 = z
  .object({
    version: z.literal(1),
    points: z.number().finite(),
    lifetime: z.number().finite(),
    lastSeen: z.number(),
    unlocks: z.array(z.string()),
    creatures: z.array(z.object({ id: z.string(), species: z.string(), variant: z.string(), rarity: z.string() })),
  })
  .passthrough();

const SaveV2 = z
  .object({
    version: z.literal(2),
    points: z.number().finite(),
    lifetime: z.number().finite(),
    lastSeen: z.number(),
    unlocks: z.array(z.string()),
    creatures: z.array(CreatureSaveV2),
    onboarding: z.enum(['welcome', 'first_egg', 'hatching', 'meet', 'spend', 'done']),
    incubator: IncubatorSave,
    placedTiles: z.array(
      z.object({ unlockId: z.string(), id: z.string(), type: z.string(), col: z.number().int(), row: z.number().int(), level: z.number().int() }),
    ),
    unplacedTiles: z.array(z.string()),
    objectVariants: z.record(z.string(), z.string()),
    recolored: z.array(z.string()).optional(),
    settings: SettingsSave,
  })
  .passthrough();

type SaveV2Data = z.infer<typeof SaveV2>;

const SaveV3 = z
  .object({
    version: z.literal(3),
    points: z.number().finite(),
    lifetime: z.number().finite(),
    lastSeen: z.number(),
    unlocks: z.array(z.string()),
    creatures: z.array(CreatureSaveV3),
    onboarding: z.enum(['welcome', 'first_egg', 'hatching', 'meet', 'spend', 'done']),
    incubator: IncubatorSave,
    collection: z.object({
      tier: z.number().int().min(0),
      tiles: z.array(
        z.object({
          id: z.string(),
          defId: z.string(),
          type: z.string(),
          rarity: z.string(),
          starter: z.boolean(),
          origin: z.object({ col: z.number().int(), row: z.number().int(), level: z.number().int(), rot: z.number().int() }).optional(),
          placed: z.object({ col: z.number().int(), row: z.number().int(), level: z.number().int() }).nullable(),
        }),
      ),
      objects: z.array(z.object({ id: z.string(), defId: z.string(), object: z.string(), variant: z.string(), rarity: z.string(), placedAt: z.string().nullable() })),
      skins: z.array(z.object({ id: z.string(), defId: z.string(), rarity: z.string(), equippedTo: z.string().nullable() })),
    }),
    objectVariants: z.record(z.string(), z.string()),
    recolored: z.array(z.string()).optional(),
    settings: SettingsSave,
  })
  .passthrough();

/** v2 roster → v3 roster: activate the first `creatureCapacity` (all when undefined), default skin. */
function migrateCreatures(creatures: readonly SavedCreature[], opts: MigrationOpts): SavedCreature[] {
  const cap = opts.creatureCapacity;
  return creatures.map((c, i) => ({
    ...c,
    active: c.active ?? (cap === undefined ? true : i < cap),
    skinId: c.skinId ?? null,
  }));
}

/** v2 → v3: placed and unplaced tiles become owned instances; the v2 fields are dropped. */
function migrateV2ToV3(v2: SaveV2Data, opts: MigrationOpts): SaveState {
  const tiles: TileInstance[] = [];
  for (const t of opts.sceneTiles ?? [])
    tiles.push({
      id: t.id,
      defId: `starter:${t.type}`,
      type: t.type,
      rarity: 'common',
      starter: true,
      origin: { col: t.x, row: t.z, level: t.level, rot: t.rot },
      placed: { col: t.x, row: t.z, level: t.level },
    });
  for (const p of v2.placedTiles)
    tiles.push({ id: p.id, defId: `shop:${p.unlockId}`, type: p.type, rarity: 'common', starter: false, placed: { col: p.col, row: p.row, level: p.level } });
  for (const u of v2.unplacedTiles)
    tiles.push({
      id: u,
      defId: `shop:${u}`,
      type: opts.tileUnlocks?.find((t) => t.id === u)?.type ?? '',
      rarity: 'common',
      starter: false,
      placed: null,
    });

  const footprint = tiles.filter((tile) => tile.placed).length;
  const matchingTier = opts.capacities?.findIndex((capacity) => capacity.tiles >= footprint) ?? 0;
  const tier = matchingTier < 0 ? (opts.capacities?.length ?? 1) - 1 : matchingTier;
  const capacity = opts.capacities?.[tier];
  if (capacity) {
    let placed = 0;
    for (const tile of tiles) if (tile.placed && ++placed > capacity.tiles) tile.placed = null;
  }
  const { version: _version, placedTiles: _placed, unplacedTiles: _unplaced, ...rest } = v2;
  return {
    ...rest,
    version: 3,
    creatures: migrateCreatures(v2.creatures, { creatureCapacity: capacity?.creatures ?? opts.creatureCapacity }),
    collection: { tier, tiles, objects: [], skins: [] },
  };
}

/** v1 (passive-only) → v2 shape so the one v2→v3 migration covers both legacy versions. */
function migrateV1ToV2(base: z.infer<typeof SaveV1>, opts: MigrationOpts): SaveV2Data {
  const creatures: SaveV2Data['creatures'] = base.creatures.length
    ? base.creatures.map((c) => ({ ...c, name: c.id, spawnTile: '', isNew: false }))
    : opts.seedCreature
      ? [opts.seedCreature]
      : [];
  return {
    ...base,
    version: 2,
    creatures,
    onboarding: 'done',
    incubator: { slots: 1, eggs: [] },
    placedTiles: [],
    unplacedTiles: [],
    objectVariants: {},
    settings: { sound: true, clickThrough: true, alwaysOnTop: true },
  };
}

/**
 * Parse a raw save of any version (v3, v2, v1). Older saves migrate without losing points, unlocks,
 * creatures, eggs or settings; the scene's authored tiles become owned starter instances when the
 * caller passes them. Returns null when the save is unreadable: the caller backs it up and starts
 * fresh. Over-capacity rosters and boards are preserved and merely block new placements/activations.
 */
export function parseSave(raw: unknown, opts: MigrationOpts = {}): SaveState | null {
  const v3 = SaveV3.safeParse(raw);
  if (v3.success) return v3.data as SaveState;
  const v2 = SaveV2.safeParse(raw);
  if (v2.success) return migrateV2ToV3(v2.data, opts);
  const v1 = SaveV1.safeParse(raw);
  if (!v1.success) return null;
  return migrateV2ToV3(migrateV1ToV2(v1.data, opts), opts);
}

/**
 * The authored scene tiles are the player's own: a collection that lacks them (a fresh save, or a
 * writer that never stored instances) gets them back as owned starters at their authored cells.
 * Idempotent — matching ids are never duplicated.
 */
function seedStarterInstances(state: SaveState, sceneTiles: MigrationOpts['sceneTiles']): void {
  if (!sceneTiles?.length) return;
  const known = new Set(state.collection.tiles.map((t) => t.id));
  for (const t of sceneTiles) {
    if (known.has(t.id)) continue;
    state.collection.tiles.push({
      id: t.id,
      defId: `starter:${t.type}`,
      type: t.type,
      rarity: 'common',
      starter: true,
      origin: { col: t.x, row: t.z, level: t.level, rot: t.rot },
      placed: { col: t.x, row: t.z, level: t.level },
    });
  }
}

/**
 * Normalize an in-memory save the runtime was handed directly (tests, Studio tools, a host that
 * skipped `parseSave`): complete v3 saves pass through, legacy v2/v2-shaped states migrate, and an
 * unreadable shape never crashes the boot — the collection simply starts empty, keeping any
 * salvageable points. Same tolerance as `parseSave`: over-capacity state is kept, not destroyed.
 */
export function ensureCollection(state: SaveStateAny, opts: MigrationOpts = {}): SaveState {
  let out: SaveState;
  const v3 = SaveV3.safeParse(state);
  if (v3.success) out = v3.data as SaveState;
  else {
    const v2 = SaveV2.safeParse(state);
    if (v2.success) out = migrateV2ToV3(v2.data, opts);
    else {
      const v1 = SaveV1.safeParse(state);
      if (v1.success) out = migrateV2ToV3(migrateV1ToV2(v1.data, opts), opts);
      else {
        const points = typeof state.points === 'number' && Number.isFinite(state.points) ? state.points : 0;
        const fresh = newSave(typeof state.lastSeen === 'number' ? state.lastSeen : 0);
        fresh.points = points;
        fresh.lifetime = typeof state.lifetime === 'number' ? state.lifetime : points;
        if (state.settings) fresh.settings = state.settings;
        out = fresh;
      }
    }
  }
  seedStarterInstances(out, opts.sceneTiles);
  return out;
}

export interface Producer {
  basePerMinute: number;
  rarity: string;
  joy: number;
  sleeping: boolean;
}

export class Ledger {
  def: EconomyDefT;
  state: SaveState;
  private frac = 0;
  private popupIn: number;
  private rng = new Rng(77);
  /** last computed total rate (points / minute) */
  rate = 0;

  constructor(def: EconomyDefT, state: SaveState) {
    this.def = def;
    this.state = state;
    this.popupIn = this.nextPopup();
  }

  private nextPopup(): number {
    const [a, b] = this.def.passive.popupEvery;
    return this.rng.range(a, b);
  }

  rateOf(p: Producer): number {
    const mult = this.def.rarities[p.rarity]?.pointsMultiplier ?? 1;
    const mood = 1 + this.def.passive.moodBonus * p.joy;
    return p.basePerMinute * mult * mood * (p.sleeping ? this.def.passive.sleepMultiplier : 1);
  }

  /** Advance by dt seconds. Returns how many points to visualise as a popup (0 most frames). */
  tick(dt: number, producers: Producer[], now: number): number {
    this.rate = producers.reduce((s, p) => s + this.rateOf(p), 0);
    this.frac += (this.rate * dt) / 60;
    const whole = Math.floor(this.frac);
    if (whole > 0) {
      this.frac -= whole;
      this.state.points += whole;
      this.state.lifetime += whole;
    }
    this.state.lastSeen = now;
    this.popupIn -= dt;
    if (this.popupIn <= 0) {
      this.popupIn = this.nextPopup();
      return Math.max(1, Math.round((this.rate * this.def.passive.popupEvery[0]) / 60));
    }
    return 0;
  }

  /** Points earned while the app was closed (efficiency + cap from the economy file). */
  offline(now: number, ratePerMinute: number): { minutes: number; points: number } {
    const minutes = Math.max(0, (now - this.state.lastSeen) / 60000);
    const capped = Math.min(minutes, this.def.passive.offlineCapHours * 60);
    const points = Math.floor(capped * ratePerMinute * this.def.passive.offlineEfficiency);
    return { minutes, points };
  }

  grant(points: number): void {
    this.state.points += points;
    this.state.lifetime += points;
  }

  afford(cost: number): boolean {
    return Number.isFinite(cost) && this.state.points >= cost;
  }

  /** Pay for a purchase; false (and no deduction) when the balance can never cover it. */
  spend(cost: number): boolean {
    if (cost < 0 || !this.afford(cost)) return false;
    this.state.points -= cost;
    return true;
  }
}

/** Weighted rarity roll (weights need not sum to 100). */
export function rollRarity(weights: Record<string, number>, rng: Rng): string {
  const entries = Object.entries(weights).filter(([, w]) => w > 0);
  return rng.weighted(entries, ([, w]) => w)?.[0] ?? entries[0]?.[0] ?? 'common';
}

/** Egg gacha roll: species from the pool, rarity from the egg (or global) weights. */
export function rollEgg(def: EconomyDefT, eggId: string, rng: Rng): { species: string; rarity: string } | null {
  const egg = def.eggs[eggId];
  if (!egg || !egg.pool.length) return null;
  const species = rng.weighted(egg.pool, (p) => p.weight)!.species;
  const weights = Object.keys(egg.rarityWeights).length ? egg.rarityWeights : Object.fromEntries(Object.entries(def.rarities).map(([k, r]) => [k, r.weight]));
  return { species, rarity: rollRarity(weights, rng) };
}

/**
 * Colour gacha: pick a variant of the rolled rarity (falls back to any variant). `eligible` filters
 * candidates (planned variants stay unrolled); when it leaves nothing, the filter is ignored rather
 * than returning an impossible pick.
 */
export function rollColor(variants: Record<string, { rarity: string }>, rarity: string, rng: Rng, eligible?: (id: string) => boolean): string {
  const ids = Object.keys(variants).filter((id) => !eligible || eligible(id));
  const pool = ids.length ? ids : Object.keys(variants);
  const same = pool.filter((id) => variants[id].rarity === rarity);
  return rng.pick(same.length ? same : pool);
}
