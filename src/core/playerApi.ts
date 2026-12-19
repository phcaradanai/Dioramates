/**
 * Player-facing game API: the one contract between the shared game logic (WP-A, implemented in
 * `src/world/player.ts` and exposed by `PocketWorld.player`) and the desktop UI overlay (WP-B,
 * `src/desktop/player/**`). Pure types only; both sides code to this file. Changing it needs the lead.
 */

export type PlayerFailureReason = 'poor' | 'busy' | 'owned' | 'locked' | 'unknown' | 'full' | 'blocked' | 'storage' | 'conflict';
export type PlayerResult = { ok: true } | { ok: false; reason: PlayerFailureReason };

import type { LocalizedMessage } from './journal.ts';
export type { LocalizedMessage };

export type OnboardingStep = 'welcome' | 'first_egg' | 'hatching' | 'meet' | 'spend' | 'done';

export interface EggView {
  slot: number;
  eggId: string;
  label: string;
  /** Stable catalog key for the egg name (`egg.<eggId>.name`; gacha machine eggs use `wish.machine.creature.name`). */
  nameKey?: string;
  /** 0..1 incubation progress; `ready` when it can be hatched (tap) */
  progress: number;
  secondsLeft: number;
  ready: boolean;
  /** Creature Egg machine eggs only: a duplicate may be traded for Stardust before it hatches. Identity stays a surprise. */
  machine?: { duplicate: boolean; stardust: number };
}

export interface CreatureEntry {
  id: string;
  species: string;
  variant: string;
  rarity: string;
  name: string;
  /** Stable catalog keys for the body form and this look (`creature.<species>.name`, `creature.<species>.variant.<slug>.name`). */
  speciesNameKey?: string;
  variantSlug?: string;
  variantNameKey?: string;
  /** points per minute this creature currently adds */
  ratePerMinute: number;
  isNew: boolean;
  /** Only active creatures occupy a world slot and generate dew. */
  active: boolean;
  /** True only while this awake friend is inside the usable awake-slot cap and therefore generating dew. */
  earning: boolean;
  /** Unique owned skin instance, not its reusable design. */
  skinId: string | null;
  exchangeable: boolean;
  /** Journal only: how close this creature and the player are. `levelId`/`levelKey` let any card localize the label without the Journal view. */
  bond?: { levelLabel: string; progress: number; levelId?: string; levelKey?: string };
}

/** One owned copy. Multiple copies can share a design but cannot share placement or equipment. */
export type OwnedRewardView = {
  readonly id: string;
  readonly definition: string;
  readonly kind: 'tile' | 'object' | 'skin';
  readonly rarity: string;
  readonly label: string;
  /** Stable catalog key for the owned item name (`tile_reward.*`, `tile.*`, `tile_unlock.*`, `decor_reward.*` or `skin.*`). */
  readonly nameKey?: string;
  readonly exchangeable: boolean;
  readonly placed?: boolean;
  placedAt?: string;
  readonly object?: string;
  /** The tile type (key of `tiles.types`) a tile copy is built from; lets the UI draw its slab. */
  readonly tileType?: string;
  /** Creature ids wearing this look (looks are shared: several friends may wear one). */
  wornBy?: readonly string[];
  compatibleWith?: readonly string[];
};

export interface ShopItem {
  /** stable key: `egg:<eggId>`, `capsule:<pool>`, `capacity:<tier>`, or a legacy shop offer */
  key: string;
  kind: 'capacity' | 'color' | 'egg' | 'habitat' | 'object' | 'style' | 'tile';
  /** Non-random offers omit a rarity table. */
  odds?: readonly { rarity: string; percent: number }[];
  label: string;
  description: string;
  /** Structured localization refs for the offer (catalogs `shop.*`); `label`/`description` stay as the English fallback. */
  labelMessage?: LocalizedMessage;
  descriptionMessage?: LocalizedMessage;
  lockedReasonMessage?: LocalizedMessage;
  cost: number;
  affordable: boolean;
  /** already bought (tile/object) */
  owned: boolean;
  /** cannot be bought yet (needs an unlock first / incubator full) */
  locked: boolean;
  lockedReason?: string;
}

export interface CollectionSlot {
  species: string;
  variant: string;
  rarity: string;
  label: string;
  /** Stable look slug (native `families.variants[*].slug`, or legacy Curlet colour id) and its catalog key. */
  slug?: string;
  nameKey?: string;
  approval?: 'approved' | 'provisional';
  /** false = silhouette in the collection ("not discovered") */
  discovered: boolean;
  count: number;
}

export interface CelebrationView {
  id: string;
  label: string;
  blurb: string;
  /** Stable catalog keys (`celebration.<id>.name`, `celebration.<id>.blurb`). */
  nameKey?: string;
  blurbKey?: string;
  cost: number;
  seconds: number;
  /** Local-clock hours [from, to) when it can be hosted (absent = any time). */
  hours?: [number, number];
  /** Why it cannot start right now; null = ready. */
  block: 'poor' | 'nobody' | 'busy' | 'hour' | null;
}

export interface PlayerView {
  points: number;
  ratePerMinute: number;
  lifetime: number;
  onboarding: OnboardingStep;
  eggs: EggView[];
  incubatorSlots: number;
  creatures: CreatureEntry[];
  collection: CollectionSlot[];
  inventory: OwnedRewardView[];
  /**
   * Authoritative world counters. Land ownership, tile inventory and monster capacity are separate:
   * `unlockedLandSlots` is owned land, `occupiedLandSlots` is valid placed tiles, `availableInventoryTiles` is owned
   * but unplaced stock, and `maxActiveMonsters = floor(occupied / tilesPerCapacityGroup) * monstersPerCapacityGroup`.
   */
  capacity: CapacityView;
  /** Bonds, biography and milestones; present only when the runtime supplied journal rules (trial profile). */
  journal?: JournalView;
  shop: ShopItem[];
  placedTiles: { id: string; label: string; nameKey?: string; col: number; row: number }[];
  /** Each row represents a separately owned tile instance. */
  unplacedTiles: { id: string; label: string; nameKey?: string; type: string }[];
  /** offline report shown once after boot, then cleared by `ackOffline` */
  offline: { points: number; seconds: number } | null;
  settings: PlayerSettings;
  version: string;
  /** Present only when a trusted runtime configured gacha machines (trial profile today). */
  gacha?: GachaView;
  /** Hostable celebrations (the optional Experience Economy): only with trial/approved rules. */
  celebrations?: CelebrationView[];
}

export interface GachaPoolView {
  id: string;
  label: string;
  /** `wish.pool.<id>.name` for theme pools; absent for the default pool (no pool label is shown). */
  nameKey?: string;
  lockedMessage?: LocalizedMessage;
  available: boolean;
  lockedReason?: string;
  odds: { rarity: string; percent: number }[];
  /** `since` = draws since this tier-or-better; the guarantee lands on draw `threshold`. */
  pity: { rarity: string; threshold: number; since: number; closeIn: number }[];
  newFirst: boolean;
  /** Distinct approved rewards owned / total approved in this pool. */
  owned: number;
  total: number;
}
export interface GachaMachineView {
  id: string;
  label: string;
  blurb: string;
  nameKey?: string;
  blurbKey?: string;
  blockedMessage?: LocalizedMessage;
  kind: 'creature' | 'habitat' | 'style';
  price: number | null;
  affordable: boolean;
  tickets: number;
  /** Where a duplicate goes: kept for the player ('keep') or converted to Stardust on the spot ('recycle'). */
  duplicate: 'keep' | 'recycle';
  /** A machine-wide reason it cannot be drawn right now (e.g. full incubator); the pool-level lock is separate. */
  blockedReason?: string;
  pools: GachaPoolView[];
}
export interface GachaHistoryView {
  seq: number;
  machineId: string;
  machineLabel: string;
  poolLabel: string;
  rewardLabel: string;
  /** Stable identity of the drawn reward, independent of the English labels above. */
  rewardId: string;
  rewardKind: 'creature' | 'tile' | 'decor' | 'skin';
  /** Tile/decor/skin definition id (catalog keys `tile_reward.<id>.name`, `decor_reward.<id>.name`, `skin.<id>.name`). */
  rewardDefId?: string;
  /** Non-creature reward name key (`tile_reward.*`, `decor_reward.*`, `skin.*`); creature labels compose two name keys. */
  nameKey?: string;
  /** Creature rewards only: native key, look slug and species for the portrait and `creature.<species>.variant.<slug>.name`. */
  creature?: { species: string; variant: string; slug: string };
  poolId: string;
  machineNameKey?: string;
  /** Absent for the default pool (which has no pool label). */
  poolNameKey?: string;
  rarity: string;
  duplicate: boolean;
  kept: boolean;
  stardustReturned: number;
  ticketUsed: boolean;
  dewSpent: number;
  guarantee: string | null;
}
export interface GachaChoiceView {
  id: string;
  machineId: string;
  poolId: string;
  label: string;
  owned: boolean;
  poolLabel: string;
  rewardId?: string;
  rewardKind?: 'creature' | 'tile' | 'decor' | 'skin';
  rewardDefId?: string;
  creature?: { species: string; variant: string; slug: string };
  /** Non-creature reward name key; creature labels compose `creature.<species>.name` + `creature.<species>.variant.<slug>.name`. */
  nameKey?: string;
}
export interface GachaExchangeView { rarity: string; cost: number; affordable: boolean; choices: GachaChoiceView[] }
export interface GachaView {
  /** Honest label while the numbers are a candidate; absent once a Human-approved production configuration exists. */
  trial: { label: string; banner: string; labelKey?: string; bannerKey?: string } | null;
  stardust: number;
  machines: GachaMachineView[];
  exchange: GachaExchangeView[];
  history: GachaHistoryView[];
}

export interface PlayerSettings {
  quality: 'eco' | 'balanced' | 'high';
  /** User-configurable frame cap forwarded to the shell/runtime power policy: auto = policy target, or 60/30/15. */
  frameCap?: 'auto' | '60' | '30' | '15';
  sound: boolean;
  clickThrough: boolean;
  alwaysOnTop: boolean;
  /** Opt-in: keep a bounded automatic snapshot when a real rendered moment happens (off by default). */
  autoSnapshots?: boolean;
  /** Presentation preset of the very same world and save: diorama (default) or a calm close-up companion view. */
  presentation?: 'diorama' | 'companion';
}

export interface BondView {
  creatureId: string;
  name: string;
  /** Body-form id of this friend (catalog keys `dialogue.personality.<species>.*`, `creature.<species>.name`). */
  species?: string;
  levelId: string;
  levelLabel: string;
  /** Stable key for the level label (`journal.bond_level.<levelId>.label`). */
  levelKey?: string;
  points: number;
  /** Points at the next level, or null at the top. */
  nextAt: number | null;
  /** 0..1 progress to the next level (1 at the top). */
  progress: number;
  /** What this friend keeps doing on its own, learned from real shared time (empty until it shows). */
  loves: string[];
  /** Stable ids for `loves`, same order: `dialogue.liking.<id>` catalogs the localized activity phrase. */
  loveIds?: string[];
  /** The species' authored personality line, when it has one. */
  about?: string;
  aboutKey?: string;
  /** Friends this one keeps company with, closest first (only with friendship rules). */
  companions?: { name: string; label: string; meetings: number; creatureId?: string; levelId?: string; levelKey?: string; levelIndex?: number }[];
  /** The established identity word for this friend's body form (Gardener, Explorer, …). */
  talent?: string;
  talentKey?: string;
  /** One of the body form's quirks, stable per friend. */
  quirk?: string;
  quirkIndex?: number;
  quirkKey?: string;
}
export type JournalEntryKindView = 'moment' | 'hatch' | 'bond' | 'achievement' | 'plot' | 'event' | 'offline' | 'snapshot' | 'blueprint';
export interface JournalEntryView { seq: number; at: number; kind: JournalEntryKindView; text: string; creatureId?: string; creatureName?: string; favorite: boolean; snapshotId?: string; /** Structured key + params for the same line as `text`; legacy entries without it render `text`. */ message?: LocalizedMessage }
export interface AchievementView { id: string; label: string; description: string; titleKey?: string; descriptionKey?: string; done: boolean; at?: number }
/** A kept rendered-scene memory. `image` is the actual frame; `url` is the same data URL for display. */
export interface SnapshotView { id: string; at: number; caption: string; /** Structured ref for generated captions only; user captions stay exactly as written. */ captionMessage?: LocalizedMessage; image: string; auto: boolean; favorite: boolean; width?: number; height?: number }
/** Discovery of a theme blueprint: owning at least one copy of every unique tile in the theme unlocks it once. */
export interface BlueprintView { habitatId: string; label: string; nameKey?: string; tiles: number; owned: number; discovered: boolean; at?: number }
export interface JournalView {
  trial?: string;
  trialKey?: string;
  bonds: BondView[];
  /** Newest first, bounded. */
  entries: JournalEntryView[];
  achievements: AchievementView[];
  blueprints: BlueprintView[];
  /** The actual rendered-scene album, oldest first. */
  snapshots: SnapshotView[];
  stats: { moments: number; entries: number; favorites: number; achievementsDone: number; achievementsTotal: number; blueprints: number; snapshots: number };
}

/** The next land expansion sold in the existing approved economy (unlocks slots only, never tiles or monsters). */
export interface LandExpansionView {
  /** Existing shop key (`capacity:<tier>`). */
  key: string;
  tier: number;
  cost: number;
  slotsAdded: number;
  unlockedAfter: number;
  affordable: boolean;
}

/** Player-facing world state counters. All values come from validated ownership + placed tiles in GamePlayer. */
export interface CapacityView {
  /** @deprecated alias of `unlockedLandSlots` kept for older views. */
  tiles: number;
  /** @deprecated alias of `maxActiveMonsters`. */
  creatures: number;
  /** @deprecated alias of `occupiedLandSlots`. */
  placed: number;
  active: number;
  earning: number;
  unlockedLandSlots: number;
  occupiedLandSlots: number;
  emptyLandSlots: number;
  ownedTiles: number;
  availableInventoryTiles: number;
  activeMonsters: number;
  maxActiveMonsters: number;
  tilesPerCapacityGroup: number;
  monstersPerCapacityGroup: number;
  /** The capacity reached when `nextCapacityAt` valid tiles are placed. */
  nextMonsterCapacity: number;
  /** Total placed tiles required for the next capacity increase. */
  nextCapacityAt: number;
  /** Extra valid tiles that must currently be placed for the next increase (always > 0). */
  tilesRequiredForNextCapacity: number;
  /** Purchased land expansion tier (index into the approved expansion table). */
  landTier: number;
  maxLandTier: number;
  nextExpansion: LandExpansionView | null;
  /** English fallback and structured localization ref explaining how to raise the maximum. */
  fullMessage: string;
  fullMessageRef?: LocalizedMessage;
}

export type PlayerEvent =
  | { type: 'points'; points: number; delta: number }
  | { type: 'egg-bought'; slot: number; eggId: string }
  | { type: 'egg-ready'; slot: number }
  | { type: 'hatched'; creature: CreatureEntry; firstOfKind: boolean; rarityRank: number }
  | { type: 'bought'; key: string }
  | { type: 'reward'; duplicate: boolean; item: OwnedRewardView; source: 'capsule' | 'gacha' }
  | { type: 'gacha-result'; detail: GachaReceiptDetail }
  | { type: 'tile-placed'; tileId: string }
  | { type: 'tile-replaced'; fromTileId: string; toTileId: string; col: number; row: number }
  | { type: 'tile-removed'; tileId: string }
  | { type: 'land-expanded'; tier: number; unlockedLandSlots: number; slotsAdded: number }
  /** Awake monsters beyond the current tile-derived capacity were recalled into the collection (removal or legacy reconciliation). Nobody is removed. */
  | { type: 'capacity-rested'; names: string[]; capacity: number }
  | { type: 'journal'; kind: 'bond' | 'achievement' | 'blueprint'; text: string; message?: LocalizedMessage }
  | { type: 'garden-event'; id: string; label: string; text: string; dew: number; message?: LocalizedMessage }
  | { type: 'celebration'; id: string; label: string; text: string; seconds: number; message?: LocalizedMessage }
  | { type: 'onboarding'; step: OnboardingStep }
  | { type: 'changed' };

import type { GachaDrawRecord } from './gacha.ts';

export type GachaReceiptDetail =
  | { kind: 'draw'; record: GachaDrawRecord }
  | { kind: 'exchange'; rarity: string; rewardId: string };
export type GachaPlayerResult = { ok: true; detail: GachaReceiptDetail } | { ok: false; reason: PlayerFailureReason };

/** Optional value-bearing commands: present only when a trusted runtime supplied a fully grantable approved catalog. */
export interface GachaPlayerApi {
  draw(machineId: string, poolId?: string, opId?: string, useTicket?: boolean): GachaPlayerResult;
  exchange(rarity: string, rewardId: string, poolId?: string, opId?: string): GachaPlayerResult;
  /** Trade an unhatched duplicate Creature Egg for Stardust. Only duplicate eggs; never a hatched creature. */
  exchangeEgg(slot: number, opId?: string): PlayerResult;
}

export interface PlayerApi {
  /** Absent in the shipping runtime until real approved machine catalogs are wired; no live gacha is enabled by this type. */
  readonly gacha?: GachaPlayerApi;
  /** Host a celebration for the awake friends (only with celebration rules). */
  celebrate?(id: string, opId?: string): PlayerResult;
  view(): PlayerView;
  on(cb: (e: PlayerEvent) => void): () => void;

  /** advance onboarding (`welcome` -> `first_egg`); the first egg is free during onboarding */
  advanceOnboarding(opId?: string): PlayerResult;
  /** `opId` keys a durable transaction receipt: retrying the same id returns the stored result without charging twice. */
  buy(key: string, opId?: string): PlayerResult;
  /** hatch a ready egg: rolls species/rarity/variant, adds the creature to the live roster and the save */
  hatch(slot: number, opId?: string): PlayerResult;
  rename(creatureId: string, name: string): void;
  ackNew(creatureId: string): void;
  ackOffline(): void;

  /** Placement takes an owned inventory instance and returns empty, adjacent, unlocked land slots that can accept it. */
  placementCells(id: string): { col: number; row: number }[];
  /** Place an owned inventory tile into one empty unlocked land slot. Occupied land is rejected; use replaceTile. */
  placeTile(id: string, col: number, row: number): PlayerResult;
  /** Atomically swap an owned inventory tile into a currently placed tile's unlocked slot. Never lowers capacity. */
  replaceTile(placedTileId: string, replacementTileId: string): PlayerResult;
  /** Same atomic replacement, addressing the existing land slot by coordinate. */
  replaceTileAt(col: number, row: number, replacementTileId: string): PlayerResult;
  /** Remove a placed tile back to inventory; excess active monsters are recalled immediately and purchased land stays owned. */
  pickUpTile(tileId: string): PlayerResult;
  /** Explicit synonym for pickUpTile used by the authoritative removal rule. */
  removeTile(tileId: string): PlayerResult;
  /** Preview of the capacity and recall consequence of removing a tile (for the mandatory warning before confirming). */
  removalImpact(tileId: string): { placedBefore: number; placedAfter: number; capacityBefore: number; capacityAfter: number; activeBefore: number; monstersToRecall: number };
  setActive(creatureId: string, active: boolean): PlayerResult;
  /** Passing null returns the currently worn copy to inventory. */
  equipSkin(creatureId: string, ownedSkinId: string | null): PlayerResult;
  /** Only spare copies not in use can be exchanged. */
  exchange(ownedId: string, opId?: string): PlayerResult;
  /** Put one object instance in a compatible prop slot, or return it to inventory. */
  placeObject(id: string, slotId: string | null): PlayerResult;
  /** Pick a built-in or legacy unlocked variant for an unoccupied prop slot. */
  setObjectVariant(slotId: string, variant: string): PlayerResult;
  /** Existing looks, or compatible occupied and empty slots for an owned object kind. */
  slots(objectId?: string): { slotId: string; object: string; variant: string; options: string[] }[];

  /** Journal only: keep an entry safe from the bounded history (or let it go again). */
  toggleFavorite?(seq: number): PlayerResult;
  /** Journal only: keep the actual rendered scene as a memory (manual album, bounded, never uploaded). */
  takeSnapshot?(caption?: string, opId?: string): PlayerResult;
  /** Journal only: let an album image go. The memory's text line stays. */
  removeSnapshot?(id: string): PlayerResult;
  setSetting<K extends keyof PlayerSettings>(key: K, value: PlayerSettings[K]): void;
  /** wipe save back to a fresh start (settings kept) */
  resetProgress(): void;
}
