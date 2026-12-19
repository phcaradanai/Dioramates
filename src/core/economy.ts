/**
 * Economy (Bible 08): passive Dewdrop generation, egg gacha, rarity, colour gacha, object variants
 * and tile unlocks, plus the save that carries them. Pure roll functions and the Ledger are shared by
 * the player runtime (src/world/player.ts) and the tests; the UI consumes them through PlayerApi.
 *
 * Save v4 adds the bounded durable transaction receipt ledger on top of v3 (owned tile/object/skin
 * instances, capacity tier, active creatures). v1/v2/v3 saves migrate additively; old saves keep every
 * point, unlock, creature and egg, receipts start empty, and a denied action never costs anything.
 */
import type { EconomyDefT } from './schema.ts';
import type { OnboardingStep, PlayerResult } from './playerApi.ts';
import { Rng } from './rng.ts';
import { newGachaState, normalizeGachaState, type GachaState } from './gacha.ts';
import { normalizeJournalState, type JournalState } from './journal.ts';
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
  /**
   * Set by a Creature Egg machine draw: the outcome was decided (and recorded in the draw history) at purchase time, so
   * hatching reveals it without re-rolling. `duplicate` marks a spare that may be traded for Stardust before it hatches.
   */
  fixed?: { species: string; variant: string; rarity: string; duplicate: boolean };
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
  /** Purchased awake-slot entitlements under the plot/slot progression model (absent = not migrated yet). */
  slots?: number;
  tiles: TileInstance[];
  objects: ObjectInstance[];
  skins: SkinInstance[];
}

export const MAX_TRANSACTION_RECEIPTS = 128;

/** One durable command receipt. The result and arguments are replayed for a repeated opId. */
export interface TransactionReceipt {
  opId: string;
  kind: string;
  /** Stable argument fingerprint; the same opId with different arguments is a conflict. */
  fingerprint: string;
  result: PlayerResult;
  at: number;
  seq: number;
  /** Bounded JSON result payload for value-bearing commands whose caller needs the persisted outcome on replay. */
  detail?: string;
}

/** Bounded idempotency ledger carried inside the save (v4+). */
export interface TransactionState {
  nextSeq: number;
  receipts: TransactionReceipt[];
}

/** A hosted celebration currently under way (additive, optional): persisted so busy timing survives reload and recovers. */
export interface ActiveCelebration {
  id: string;
  startedAt: number;
  until: number;
  guests: string[];
}

export function newTransactionState(): TransactionState {
  return { nextSeq: 0, receipts: [] };
}

export interface SaveState {
  version: 4;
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
  /** Durable operation receipts used for idempotent retry and commit-before-acknowledgement. */
  transactions: TransactionState;
  /** Additive R04 wallet/pity/history state. Older saves gain an empty state; no machine is live or sellable from its presence. */
  gacha: GachaState;
  /** Optional bonds/biography/milestones (additive); present only once a journal-enabled runtime has recorded something. */
  journal?: JournalState;
  /** Optional ongoing celebration (trial profile). Cleared when it ends or when its rule no longer exists. */
  activeCelebration?: ActiveCelebration;
  /** Opt-in automatic rendered-scene snapshots (off unless the player turns it on). */
  autoSnapshots?: boolean;
  /** Player-chosen presentation preset for the same world/save (default diorama; companion = close follow-cam with calm chrome). */
  presentation?: 'diorama' | 'companion';
}

/** Any in-memory save the runtime can be handed: a complete v3, a legacy v2, or a partial. */
export type SaveStateAny = Partial<SaveState> & {
  version?: number;
  placedTiles?: { unlockId: string; id: string; type: string; col: number; row: number; level: number }[];
  unplacedTiles?: string[];
};

export function newSave(now: number): SaveState {
  return {
    version: 4,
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
    transactions: newTransactionState(),
    gacha: newGachaState(),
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
  eggs: z.array(z.object({
    slot: z.number().int().min(0), eggId: z.string(), boughtAt: z.number(), hatchMs: z.number().positive(),
    fixed: z.object({ species: z.string().min(1).max(80), variant: z.string().min(1).max(80), rarity: z.string().min(1).max(40), duplicate: z.boolean() }).optional(),
  })),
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

const SaveV3Fields = z.object({
  points: z.number().finite(),
  lifetime: z.number().finite(),
  lastSeen: z.number(),
  unlocks: z.array(z.string()),
  creatures: z.array(CreatureSaveV3),
  onboarding: z.enum(['welcome', 'first_egg', 'hatching', 'meet', 'spend', 'done']),
  incubator: IncubatorSave,
  collection: z.object({
    tier: z.number().int().min(0),
    slots: z.number().int().min(0).max(1000).optional(),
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
});

/** v3 saves keep parsing exactly as before and migrate additively to v4 with an empty receipt ledger. */
const SaveV3 = SaveV3Fields.extend({ version: z.literal(3) }).passthrough();
type SaveV3Data = z.infer<typeof SaveV3>;

const PlayerResultSchema = z.union([
  z.object({ ok: z.literal(true) }),
  z.object({ ok: z.literal(false), reason: z.enum(['poor', 'busy', 'owned', 'locked', 'unknown', 'full', 'blocked', 'storage', 'conflict']) }),
]);
const TransactionReceiptSchema = z.object({
  opId: z.string().min(1).max(200),
  kind: z.string().min(1).max(80),
  fingerprint: z.string().min(1).max(2048),
  result: PlayerResultSchema,
  at: z.number().finite(),
  seq: z.number().int().min(0),
  detail: z.string().max(8192).optional(),
});
const TransactionStateSchema = z.object({
  nextSeq: z.number().int().min(0),
  receipts: z.array(TransactionReceiptSchema).max(MAX_TRANSACTION_RECEIPTS),
});
const SaveV4 = SaveV3Fields.extend({ version: z.literal(4), transactions: TransactionStateSchema }).passthrough();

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
function migrateV2ToV3(v2: SaveV2Data, opts: MigrationOpts): SaveV3Data {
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

/** v3 → v4: additive only. Existing state is preserved byte-for-byte in meaning; the idempotency ledger starts empty. */
function migrateV3ToV4(v3: SaveV3Data): SaveState {
  return { ...(v3 as unknown as Record<string, unknown>), version: 4, transactions: newTransactionState(), gacha: newGachaState() } as unknown as SaveState;
}

const safeSaveKey = (k: unknown): k is string => typeof k === 'string' && k.length > 0 && k.length <= 80 && k !== '__proto__' && k !== 'constructor' && k !== 'prototype';

/** Normalize the optional ongoing celebration; corrupt data is dropped without touching anything else. */
export function normalizeActiveCelebration(raw: unknown): ActiveCelebration | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  if (!safeSaveKey(r.id) || typeof r.startedAt !== 'number' || !Number.isFinite(r.startedAt) || typeof r.until !== 'number' || !Number.isFinite(r.until)) return undefined;
  if (r.until < r.startedAt) return undefined;
  const guests = Array.isArray(r.guests) ? r.guests.filter((g): g is string => safeSaveKey(g)).slice(0, 64) : [];
  return { id: r.id, startedAt: r.startedAt, until: r.until, guests: Array.from(new Set(guests)) };
}

/** Older v4 saves have no gacha field; corrupt optional wallet data is normalized without rejecting the core save. */
function withNormalizedGacha(state: SaveState): SaveState {
  const journal = (state as { journal?: unknown }).journal;
  const out: SaveState = { ...state, gacha: normalizeGachaState((state as { gacha?: unknown }).gacha, 100), ...(journal !== undefined ? { journal: normalizeJournalState(journal) } : {}) };
  const rawActive = (state as { activeCelebration?: unknown }).activeCelebration;
  if (rawActive !== undefined) {
    const active = normalizeActiveCelebration(rawActive);
    if (active) out.activeCelebration = active; else delete out.activeCelebration;
  }
  if ((state as { autoSnapshots?: unknown }).autoSnapshots !== true) delete out.autoSnapshots;
  if ((state as { presentation?: unknown }).presentation !== 'companion') delete out.presentation;
  return out;
}

/**
 * Parse a raw save of any version (v4, v3, v2, v1). Older saves migrate without losing points, unlocks,
 * creatures, eggs, receipts or settings; the scene's authored tiles become owned starter instances when
 * the caller passes them. Returns null when the save is unreadable: the caller backs it up and gates
 * recovery. Over-capacity rosters and boards are preserved and merely block new placements/activations.
 */
export function parseSave(raw: unknown, opts: MigrationOpts = {}): SaveState | null {
  const v4 = SaveV4.safeParse(raw);
  if (v4.success) return withNormalizedGacha(v4.data as unknown as SaveState);
  const v3 = SaveV3.safeParse(raw);
  if (v3.success) return migrateV3ToV4(v3.data);
  const v2 = SaveV2.safeParse(raw);
  if (v2.success) return migrateV3ToV4(migrateV2ToV3(v2.data, opts));
  const v1 = SaveV1.safeParse(raw);
  if (!v1.success) return null;
  return migrateV3ToV4(migrateV2ToV3(migrateV1ToV2(v1.data, opts), opts));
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
 * skipped `parseSave`): complete v4 saves pass through, v3/v2/v1-shaped states migrate additively,
 * and an unreadable shape never crashes the boot — the collection simply starts empty, keeping any
 * salvageable points. Same tolerance as `parseSave`: over-capacity state is kept, not destroyed.
 */
export function ensureCollection(state: SaveStateAny, opts: MigrationOpts = {}): SaveState {
  let out: SaveState;
  const v4 = SaveV4.safeParse(state);
  if (v4.success) out = v4.data as unknown as SaveState;
  else {
    const v3 = SaveV3.safeParse(state);
    if (v3.success) out = migrateV3ToV4(v3.data);
    else {
      const v2 = SaveV2.safeParse(state);
      if (v2.success) out = migrateV3ToV4(migrateV2ToV3(v2.data, opts));
      else {
        const v1 = SaveV1.safeParse(state);
        if (v1.success) out = migrateV3ToV4(migrateV2ToV3(migrateV1ToV2(v1.data, opts), opts));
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
  }
  seedStarterInstances(out, opts.sceneTiles);
  return withNormalizedGacha(out);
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
    // Wall-clock watermark only moves forward: a clock rollback must never re-open an offline window.
    if (Number.isFinite(now) && now > this.state.lastSeen) this.state.lastSeen = now;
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

  /**
   * Reconcile an elapsed wall-time gap (return from closed app, OS sleep or a long suspended frame): credit the
   * offline amount once and advance the watermark monotonically. Sub-minute gaps are real time away and are
   * credited too; rolling the clock back leaves the future watermark intact, so moving it forward again cannot
   * grant the same offline window twice.
   */
  reconcileOffline(now: number, ratePerMinute: number): { minutes: number; points: number; clockRollbackSeconds?: number } {
    const off = this.offline(now, ratePerMinute);
    const rollback = Number.isFinite(now) && Number.isFinite(this.state.lastSeen) ? Math.max(0, this.state.lastSeen - now) : 0;
    if (off.points > 0) this.grant(off.points);
    if (Number.isFinite(now)) this.state.lastSeen = Number.isFinite(this.state.lastSeen) ? Math.max(this.state.lastSeen, now) : now;
    return rollback > 0 ? { ...off, clockRollbackSeconds: rollback / 1000 } : off;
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

/**
 * Fail-closed colour roll for paid acquisition: only ids accepted by the (mandatory) predicate AND belonging to the
 * already-rolled rarity are candidates. Returns null when nothing is approved or that rarity has no approved variant —
 * never falls back to provisional/planned art and never silently substitutes another rarity. Consumes no RNG on refusal.
 */
export function rollColorStrict(variants: Record<string, { rarity: string }>, rarity: string, rng: Rng, eligible: (id: string) => boolean): string | null {
  const ids = Object.keys(variants).filter((id) => eligible(id) && variants[id].rarity === rarity);
  return ids.length ? rng.pick(ids) : null;
}
