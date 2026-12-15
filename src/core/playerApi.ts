/**
 * Player-facing game API: the one contract between the shared game logic (WP-A, implemented in
 * `src/world/player.ts` and exposed by `PocketWorld.player`) and the desktop UI overlay (WP-B,
 * `src/desktop/player/**`). Pure types only; both sides code to this file. Changing it needs the lead.
 */

export type PlayerResult = { ok: true } | { ok: false; reason: 'poor' | 'busy' | 'owned' | 'locked' | 'unknown' | 'full' | 'blocked' };

export type OnboardingStep = 'welcome' | 'first_egg' | 'hatching' | 'meet' | 'spend' | 'done';

export interface EggView {
  slot: number;
  eggId: string;
  label: string;
  /** 0..1 incubation progress; `ready` when it can be hatched (tap) */
  progress: number;
  secondsLeft: number;
  ready: boolean;
}

export interface CreatureEntry {
  id: string;
  species: string;
  variant: string;
  rarity: string;
  name: string;
  /** points per minute this creature currently adds */
  ratePerMinute: number;
  isNew: boolean;
  /** Only active creatures occupy a world slot and generate dew. */
  active: boolean;
  /** Unique owned skin instance, not its reusable design. */
  skinId: string | null;
  exchangeable: boolean;
}

/** One owned copy. Multiple copies can share a design but cannot share placement or equipment. */
export type OwnedRewardView = {
  readonly id: string;
  readonly definition: string;
  readonly kind: 'tile' | 'object' | 'skin';
  readonly rarity: string;
  readonly label: string;
  readonly exchangeable: boolean;
  readonly placed?: boolean;
  placedAt?: string;
  readonly object?: string;
  equippedTo?: string;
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
  approval?: 'approved' | 'provisional';
  /** false = silhouette in the collection ("not discovered") */
  discovered: boolean;
  count: number;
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
  capacity: { tiles: number; creatures: number; placed: number; active: number };
  shop: ShopItem[];
  placedTiles: { id: string; label: string; col: number; row: number }[];
  /** Each row represents a separately owned tile instance. */
  unplacedTiles: { id: string; label: string; type: string }[];
  /** offline report shown once after boot, then cleared by `ackOffline` */
  offline: { points: number; seconds: number } | null;
  settings: PlayerSettings;
  version: string;
}

export interface PlayerSettings {
  quality: 'eco' | 'balanced' | 'high';
  /** User-configurable frame cap forwarded to the shell/runtime power policy: auto = policy target, or 60/30/15. */
  frameCap?: 'auto' | '60' | '30' | '15';
  sound: boolean;
  clickThrough: boolean;
  alwaysOnTop: boolean;
}

export type PlayerEvent =
  | { type: 'points'; points: number; delta: number }
  | { type: 'egg-bought'; slot: number; eggId: string }
  | { type: 'egg-ready'; slot: number }
  | { type: 'hatched'; creature: CreatureEntry; firstOfKind: boolean; rarityRank: number }
  | { type: 'bought'; key: string }
  | { type: 'reward'; duplicate: boolean; item: OwnedRewardView }
  | { type: 'tile-placed'; tileId: string }
  | { type: 'onboarding'; step: OnboardingStep }
  | { type: 'changed' };

export interface PlayerApi {
  view(): PlayerView;
  on(cb: (e: PlayerEvent) => void): () => void;

  /** advance onboarding (`welcome` -> `first_egg`); the first egg is free during onboarding */
  advanceOnboarding(): void;
  buy(key: string): PlayerResult;
  /** hatch a ready egg: rolls species/rarity/variant, adds the creature to the live roster and the save */
  hatch(slot: number): PlayerResult;
  rename(creatureId: string, name: string): void;
  ackNew(creatureId: string): void;
  ackOffline(): void;

  /** Placement takes an owned instance and returns candidate grid coordinates, before physical seam validation. */
  placementCells(id: string): { col: number; row: number }[];
  placeTile(id: string, col: number, row: number): PlayerResult;
  pickUpTile(tileId: string): PlayerResult;
  setActive(creatureId: string, active: boolean): PlayerResult;
  /** Passing null returns the currently worn copy to inventory. */
  equipSkin(creatureId: string, ownedSkinId: string | null): PlayerResult;
  /** Only spare copies not in use can be exchanged. */
  exchange(ownedId: string): PlayerResult;
  /** Put one object instance in a compatible prop slot, or return it to inventory. */
  placeObject(id: string, slotId: string | null): PlayerResult;
  /** Pick a built-in or legacy unlocked variant for an unoccupied prop slot. */
  setObjectVariant(slotId: string, variant: string): PlayerResult;
  slots(): { slotId: string; object: string; variant: string; options: string[] }[];

  setSetting<K extends keyof PlayerSettings>(key: K, value: PlayerSettings[K]): void;
  /** wipe save back to a fresh start (settings kept) */
  resetProgress(): void;
}
