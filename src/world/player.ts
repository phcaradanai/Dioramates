/**
 * The player-facing economy runtime (WP-A): eggs and the incubator, hatching into the saved roster,
 * the shop (eggs, incubator slots, tiles, habitat/style capsules, capacity tiers, object looks,
 * colour gacha), instance placement (tiles, prop slots, skins), duplicate exchange, onboarding,
 * collection, offline reporting and settings. Implements PlayerApi (src/core/playerApi.ts); the
 * desktop overlay (WP-B) consumes the view and events, the world ticks it once per frame.
 *
 * Structural host interface instead of importing PocketWorld: no three.js in the type graph, so the
 * tests (tests/player*.test.ts) run Node-pure against a trivial fake host. Before any placement or
 * slot mutation commits, the world gets `acceptsPlayerScene` — the one physical validity gate — and
 * a denial leaves the save byte-identical.
 */
import { capacityProgress, maxActiveMonsters, restOverflow } from '../core/capacity.ts';
import { isUnlockedLandSlot, landRules, landSnapshot, nextLandOffer, normalizeLandTier, unlockedLandSlotCount, unlockedLandSlots, type LandRules } from '../core/land.ts';
import type { Content, SlotFillT, TilePlacementT } from '../core/schema.ts';
import { strictApprovedVariantFilter, variantPool } from '../core/families.ts';
import type {
  CollectionSlot, CreatureEntry, EggView, GachaChoiceView, GachaExchangeView, GachaHistoryView, GachaMachineView, GachaPlayerApi, GachaPoolView, GachaView, GachaPlayerResult, GachaReceiptDetail, OwnedRewardView,
  PlayerApi, PlayerEvent, PlayerFailureReason, PlayerResult, PlayerSettings, PlayerView, CapacityView, ShopItem, AchievementView, BondView, CelebrationView, JournalEntryView, JournalView,
} from '../core/playerApi.ts';
import {
  MAX_TRANSACTION_RECEIPTS, ensureCollection, newSave, rollColorStrict, rollEgg, rollRarity,
  type Ledger, type ObjectInstance, type SaveState, type SavedCreature, type SkinInstance, type TileInstance,
  type TransactionReceipt, type TransactionState,
} from '../core/economy.ts';
import { Rng } from '../core/rng.ts';
import {
  GACHA_SCHEMA_VERSION, creditStardust, drawGacha, exchangeStardust, gachaDisclosure, gachaSaleIssues, grantGachoTickets, spareStardust, validateGachaCatalog, validateGachaPolicy,
  type GachaCatalog, type GachaDenial, type GachaDrawRecord, type GachaEntry, type GachaPolicy,
} from '../core/gacha.ts';
import type { GachaPresentation } from '../core/trialProfile.ts';
import { mergeScene, placementCells, placementLevel } from '../core/sceneOps.ts';
import { validateProgressionRules, type ProgressionRuntimeConfig } from '../core/progressionContract.ts';
import { giftDew, nextGapSeconds, pickEvent, validateGardenRules, type GardenEventEffect, type GardenEventRules } from '../core/gardenEvents.ts';
import { quirkOf } from '../core/personality.ts';
import { celebrationBlock, joinNames, type CelebrationEffect, validateCelebrationRules, type CelebrationRules } from '../core/celebrations.ts';
import { applyBlueprintDiscovery, applyCelebration, applyFriendMeeting, applyGardenEvent, applyHatch, applyMoment, applyOffline, applyTogether, addSnapshot, blueprintThemes, boundJournalState, companionsOf, favoriteIds, favoriteThings, bondLevelIndex, newJournalState, normalizeSnapshots, raiseCounter, removeSnapshot, toggleFavorite, validateJournalRules, type JournalOutcome, type JournalRules, type JournalState, type LocalizedMessage } from '../core/journal.ts';
import {
  CAPACITY_GUIDANCE_KEY, JOURNAL_MESSAGE_PLOT_KEY, SHOP_CAPACITY_DESCRIPTION_KEY, SHOP_CAPACITY_LABEL_KEY, SHOP_CAPSULE_LOCKED_KEY, SHOP_COLOR_DESCRIPTION_KEY,
  SHOP_COLOR_LABEL_KEY, SHOP_EGG_DESCRIPTION_KEY, SHOP_EGG_LOCKED_INCUBATOR_FULL_KEY, SHOP_EGG_LOCKED_UNAVAILABLE_KEY, SHOP_INCUBATOR_DESCRIPTION_KEY,
  SHOP_INCUBATOR_LABEL_KEY, SHOP_OBJECT_DESCRIPTION_KEY, SHOP_TILE_DESCRIPTION_KEY,
  SNAPSHOT_CAPTION_BOND_KEY, SNAPSHOT_CAPTION_DEFAULT_KEY, WISH_POOL_LOCKED_KEY, achievementDescriptionKey, achievementEntryKey, achievementTitleKey, bondLevelLabelKey,
  capsuleNameKey, celebrationKey, creatureDescriptionKey, creatureNameKey, creatureVariantKey, creatureVariantNameKey, creatureVariantSlug, decorRewardNameKey, eggNameKey,
  eventKey, friendshipLevelId, friendshipLevelLabelKey, habitatNameKey, journalBondLevelMessageKey, objectNameKey, objectVariantNameKey, personalityKey, skinNameKey,
  snapshotCelebrationCaptionKey, tileRewardNameKey, tileTypeNameKey, tileUnlockNameKey, trialBannerKey, trialLabelKey, wishMachineBlurbKey, wishMachineBlockedKey,
  wishMachineNameKey, wishPoolNameKey, shopCapsuleDescriptionKey, shopObjectLabelKey,
} from '../i18n/content-keys.ts';
import { resolveSlots, resolveTiles, rotateLocal } from '../core/tiles.ts';
import { deriveSpatialProfile, validatePlacement } from '../core/placement.ts';
import { buildPhysicalLayout } from '../core/physical.ts';
import {
  capsuleAvailable, capsuleOdds, dewFor, isAcquirable, oddsPercent, rollCapsule, skinFitsCreature,
  type CapsuleRoll,
} from '../core/collection.ts';

const NAME_MAX = 24;

/** Stable identity/keys for a gacha reward, independent of the English label shown as fallback. */
interface RewardIdentity {
  rewardId: string;
  rewardKind: 'creature' | 'tile' | 'decor' | 'skin';
  rewardDefId?: string;
  creature?: { species: string; variant: string; slug: string };
  /** Non-creature reward name key (`tile_reward.*`, `decor_reward.*`, `skin.*`); creature labels compose two name keys. */
  nameKey?: string;
}

function isGachaReceiptDetail(raw: unknown): raw is GachaReceiptDetail {
  if (!raw || typeof raw !== 'object') return false;
  const d = raw as Record<string, unknown>;
  if (d.kind === 'exchange') return typeof d.rarity === 'string' && typeof d.rewardId === 'string';
  if (d.kind !== 'draw' || !d.record || typeof d.record !== 'object') return false;
  const r = d.record as Record<string, unknown>;
  return typeof r.seq === 'number' && Number.isFinite(r.seq) && typeof r.at === 'number' && Number.isFinite(r.at)
    && typeof r.machineId === 'string' && typeof r.poolId === 'string' && typeof r.rarity === 'string' && typeof r.rewardId === 'string'
    && typeof r.duplicate === 'boolean' && typeof r.stardustReturned === 'number' && typeof r.ticketUsed === 'boolean'
    && typeof r.dewDelta === 'number' && (r.guarantee === null || typeof r.guarantee === 'string');
}

const QUALITY_TIER: Record<PlayerSettings['quality'], string> = { eco: 'eco', balanced: 'medium', high: 'high' };

/** What GamePlayer needs from its world. PocketWorld satisfies this; tests provide a fake. */
export interface PlayerWorldHost {
  readonly content: Content;
  readonly ledger: Ledger;
  readonly agents: readonly { id: string; variant: string }[];
  rebuildCreatures(): void;
  /** Store the player overlay (placed tiles, slot variants, removed starters) and rebuild the diorama from it. */
  applyPlayerScene(tiles: readonly TilePlacementT[], variants: Record<string, string>, removedStarterIds?: readonly string[]): void;
  /** Physical pre-check before a placement mutation commits. Deny = no mutation at all. */
  acceptsPlayerScene?(tiles: readonly TilePlacementT[], variants: Record<string, string>, removedStarterIds: readonly string[]): PlayerResult;
  /** A creature's skin changed; refresh its presentation. */
  updateCreaturePresentation?(creatureId: string): void;
  setCreatureVariant(agent: { variant: string }, variant: string): void;
  setQuality(tierId: string): void;
  /** Local world clock (0..24) and whether precipitation is falling, for garden visits. */
  gardenContext?(): { hour: number; precipitating: boolean };
  personalityOf?(species: string): import('../core/personality.ts').PersonalityCandidate | undefined;
  /** Play a visit's visible effect (weather for a while, sparkling dew). */
  playCelebration?(effect: import('../core/celebrations.ts').CelebrationEffect, seconds: number, guestIds: readonly string[]): void;
  playGardenEffect?(effect: GardenEventEffect): void;
  /** The actual rendered scene as a bounded image data URL, or null when nothing is on screen (manual/auto snapshot memories). */
  captureSceneSnapshot?(): { dataUrl: string; width?: number; height?: number } | null;
  /** Frame the same world as a calm close-up companion (or return to the default diorama). */
  setPresentation?(preset: 'diorama' | 'companion', creatureId?: string | null): { ok: boolean };
}

export interface GamePlayerOptions {
  world: PlayerWorldHost;
  now?: () => number;
  rng?: Rng;
  /** Trusted approved machine config resolved by the host. Omitted in the shipping runtime = no gacha commands exposed. */
  gacha?: { policy: GachaPolicy; catalog: GachaCatalog; presentation?: GachaPresentation };
  /** Legacy trial rules (candidate profile), kept only for optional journal flavor and honesty labels. They never gate land, placement or capacity. */
  progression?: ProgressionRuntimeConfig;
  /** Bond, biography and milestone rules. Omitted in the shipping runtime = no journal, no bonds. */
  journal?: JournalRules;
  /** Garden visit rules (rain, dew shower, golden hour). Omitted in the shipping runtime = no visits. */
  events?: GardenEventRules;
  /** Hostable celebrations (the optional Experience Economy). Omitted in the shipping runtime = none. */
  celebrations?: CelebrationRules;
  /** Player-visible honesty label for non-final journal rules. */
  journalLabel?: string;
  /** Trial profile only: retire legacy random eggs, colour rerolls and capsule sales; owned eggs and creatures stay intact. */
  retireLegacy?: boolean;
}

/** Synchronous commit acknowledgement from the host/shell. Must return only after the state is durable. */
export interface PlayerCommitAck { ok: boolean; error?: string }
export type PlayerCommitHook = (state: SaveState, receipt: TransactionReceipt | null) => PlayerCommitAck;

export class GamePlayer implements PlayerApi {
  readonly gacha?: GachaPlayerApi;
  private readonly world: PlayerWorldHost;
  private readonly nowFn: () => number;
  private readonly rng: Rng;
  private readonly listeners = new Set<(e: PlayerEvent) => void>();
  private readySlots = new Set<number>();
  private lastPoints = 0;
  private offlineReport: { points: number; seconds: number } | null = null;
  private commitHook: PlayerCommitHook | null = null;
  private bufferedEvents: PlayerEvent[] | null = null;
  private gachaConfig: { policy: GachaPolicy; catalog: GachaCatalog; presentation?: GachaPresentation } | null = null;
  private lastCommandDetail: string | null = null;
  /** Content-derived land catalog and capacity rule (never hardcoded to current scene/habitat counts). */
  private readonly land: LandRules;

  constructor(opts: GamePlayerOptions) {
    this.world = opts.world;
    this.nowFn = opts.now ?? Date.now;
    this.rng = opts.rng ?? new Rng(Math.floor(Math.random() * 2 ** 31));
    // normalize whatever save the host handed us (fresh, migrated, or a legacy v2 shape)
    const content = this.world.content;
    this.world.ledger.state = ensureCollection(this.world.ledger.state, {
      sceneTiles: content.scene.tiles,
      tileUnlocks: content.economy.tileUnlocks,
      capacities: content.collection.capacities,
    });
    const st = this.state;
    if (!st.recolored) st.recolored = [];
    const inc = content.economy.incubator;
    st.incubator.slots = Math.min(inc.maxSlots, Math.max(inc.startSlots, st.incubator.slots));
    this.lastPoints = Math.floor(st.points);
    this.land = landRules(content);
    // Reconcile legacy/invalid persisted placement against owned land BEFORE the world or any monster is created:
    // invalid tiles return to inventory (never deleted), and excess awake monsters are recalled (never deleted).
    this.reconcileLandOnBoot();
    this.progression = opts.progression && validateProgressionRules(opts.progression.rules).length === 0 ? opts.progression : null;
    this.celebrationRules = opts.celebrations && validateCelebrationRules(opts.celebrations).length === 0 ? opts.celebrations : null;
    this.garden = opts.events && validateGardenRules(opts.events).length === 0 ? opts.events : null;
    if (this.garden) this.gardenIn = this.garden.firstAfterSeconds;
    // Rules with duplicate achievement ids or malformed levels fail closed: no journal rather than ambiguous milestones.
    this.journal = opts.journal && validateJournalRules(opts.journal).length === 0 ? opts.journal : null;
    if (this.journal) boundJournalState(this.journalState(), this.journal.friendship?.maxPairs, this.journal.album);
    this.journalLabel = opts.journalLabel ?? opts.progression?.trial;
    this.lastJournalTick = this.nowFn();
    this.lastGardenTick = this.lastJournalTick;
    if (this.journal && this.progression) this.journalOutcome(raiseCounter(this.journalState(), this.journal, 'plots', this.legacyPlotCount(), this.nowFn()), '');
    this.retireLegacy = opts.retireLegacy === true;
    if (this.journal) this.checkBlueprints(true); // existing saves: discovery is idempotent and never a second tile set
    this.recoverCelebrationState(); // a celebration that was under way when the app closed resumes as timing, not a rerun
    this.gachaConfig = opts.gacha ?? null;
    if (this.gachaConfig && this.gachaConfigUsable()) {
      this.gacha = {
        draw: (machineId, poolId, opId, useTicket) => this.gachaDraw(machineId, poolId, opId, useTicket),
        exchange: (rarity, rewardId, poolId, opId) => this.gachaExchange(rarity, rewardId, poolId, opId),
        exchangeEgg: (slot, opId) => this.gachaExchangeEgg(slot, opId),
      };
      this.seedStarterTickets();
    }
    // Tile-derived capacity is the only ceiling. Legacy saves with more awake monsters than their VALID placed tiles
    // support are reconciled here before any monster spawns; the host backs the original up before writing the repair.
    this.reconcileCapacity({ boot: true });
    this.applyScene(); // restore the reconciled overlay; the world rebuilds with it once it is built
  }

  private get state(): SaveState {
    return this.world.ledger.state;
  }

  private get coll(): SaveState['collection'] {
    return this.state.collection;
  }

  private get catalog(): Content['collection'] {
    return this.world.content.collection;
  }

  /** Maximum active monsters derived ONLY from valid tiles currently placed in unlocked land slots. */
  private maxActive(): number {
    return maxActiveMonsters(this.placedCount(), this.land.capacityRule);
  }

  /** Owned land slots for the purchased expansion tier. Independent from placed tiles and inventory. */
  private unlockedLand(): number {
    return unlockedLandSlotCount(this.land, this.coll.tier);
  }

  private resetOverlays(): { tiles: string[]; landTier: number; unlockedSlots: number; tierChanged: boolean } {
    const rawTier = this.coll.tier;
    const tier = normalizeLandTier(this.land, rawTier);
    if (tier !== rawTier) this.coll.tier = tier;
    const unlocked = new Set(unlockedLandSlots(this.land, tier).map((s) => `${s.col},${s.row}`));
    const occupied = new Set<string>();
    const returnedTileIds: string[] = [];
    // Approved starter tiles at their authored positions have priority when an invalid legacy save collides with them.
    const ordered = [...this.coll.tiles].sort((a, b) => Number(!this.starterOnOrigin(a)) - Number(!this.starterOnOrigin(b)));
    for (const t of ordered) {
      if (!t.placed) continue;
      const { col, row } = t.placed;
      const key = `${col},${row}`;
      if (!Number.isInteger(col) || !Number.isInteger(row) || !unlocked.has(key) || occupied.has(key)) {
        // Preserve the owned instance and its collection/rarity data: it simply returns to tile inventory.
        t.placed = null;
        returnedTileIds.push(t.id);
        continue;
      }
      occupied.add(key);
    }
    return { tiles: returnedTileIds, landTier: tier, unlockedSlots: unlocked.size, tierChanged: tier !== rawTier };
  }

  /** Invalid legacy placements (outside owned land or duplicate cells) return to inventory; no owned tile is deleted. */
  private reconcileLandOnBoot(): void {
    const r = this.resetOverlays();
    if (r.tiles.length || r.tierChanged) {
      this.landRepairAtBoot = { returnedTileIds: r.tiles, landTier: r.landTier, unlockedLandSlots: r.unlockedSlots };
    }
  }

  private capacityCheckAt = 0;
  /** What the boot-time repair did (the host backs the original save up before persisting it). */
  capacityRepairAtBoot: { rested: string[]; capacity: number } | null = null;
  /** Legacy land reconciliation at boot (invalid old placements returned to inventory). */
  landRepairAtBoot: { returnedTileIds: string[]; landTier: number; unlockedLandSlots: number } | null = null;

  /**
   * Enforce the capacity on the saved roster: awake friends beyond it are put to rest (deterministic, idempotent,
   * nobody removed). Runs at load and whenever the capacity could have dropped (a content reload, a save edit).
   */
  reconcileCapacity(opts: { boot?: boolean } = {}): string[] {
    const cap = this.maxActive();
    const rest = restOverflow(this.state.creatures, cap);
    if (!rest.length) return rest;
    const names: string[] = [];
    for (const id of rest) {
      const sc = this.state.creatures.find((c) => c.id === id);
      if (sc) { sc.active = false; names.push(sc.name); }
    }
    if (opts.boot) this.capacityRepairAtBoot = { rested: rest, capacity: cap };
    else this.world.rebuildCreatures();
    this.emitEvent({ type: 'capacity-rested', names, capacity: cap });
    this.emitEvent({ type: 'changed' });
    return rest;
  }

  /** Build the authoritative world counters and the one localized next-step sentence from validated state. */
  private capacityView(earners: number): CapacityView {
    const snap = landSnapshot(this.land, this.coll.tier, this.coll.tiles);
    const progress = capacityProgress(snap.occupiedSlots, this.land.capacityRule);
    const offer = nextLandOffer(this.land, this.coll.tier, this.state.points);
    const count = progress.tilesRequiredForNext;
    const next = progress.nextCapacity;
    let mode: 'place' | 'collect' | 'expand' | 'expandFirst' | 'max';
    if (count > snap.emptySlots) mode = offer ? (snap.emptySlots === 0 ? 'expandFirst' : 'expand') : 'max';
    else mode = snap.availableTiles >= count ? 'place' : 'collect';
    const need = Math.max(0, count - snap.availableTiles);
    const params = { mode, count, next, empty: snap.emptySlots, available: snap.availableTiles, need, placed: snap.occupiedSlots, max: progress.capacity };
    let text: string;
    if (mode === 'place') text = `Place ${count} more ${count === 1 ? 'tile' : 'tiles'} to increase monster capacity to ${next}.`;
    else if (mode === 'collect') text = `You have ${snap.emptySlots} empty land ${snap.emptySlots === 1 ? 'slot' : 'slots'}, but only ${snap.availableTiles} available ${snap.availableTiles === 1 ? 'tile' : 'tiles'}. Obtain ${need} more ${need === 1 ? 'tile' : 'tiles'} to increase monster capacity to ${next}.`;
    else if (mode === 'expand') text = `Place ${count} more ${count === 1 ? 'tile' : 'tiles'} to increase monster capacity to ${next}. Expand land to unlock enough slots for them.`;
    else if (mode === 'expandFirst') text = `All unlocked land slots are occupied. Expand land, then place ${count} more ${count === 1 ? 'tile' : 'tiles'} to increase monster capacity to ${next}.`;
    else text = `All land the world can unlock is occupied. At ${snap.occupiedSlots} placed tiles your maximum is ${progress.capacity} active monsters; more capacity arrives with future land expansion.`;
    const active = this.activeCount();
    return {
      tiles: snap.unlockedSlots,
      creatures: progress.capacity,
      placed: snap.occupiedSlots,
      active,
      earning: earners,
      unlockedLandSlots: snap.unlockedSlots,
      occupiedLandSlots: snap.occupiedSlots,
      emptyLandSlots: snap.emptySlots,
      ownedTiles: snap.ownedTiles,
      availableInventoryTiles: snap.availableTiles,
      activeMonsters: active,
      maxActiveMonsters: progress.capacity,
      tilesPerCapacityGroup: this.land.capacityRule.tilesPerHabitat,
      monstersPerCapacityGroup: this.land.capacityRule.creaturesPerHabitat,
      nextMonsterCapacity: progress.nextCapacity,
      nextCapacityAt: progress.nextCapacityAt,
      tilesRequiredForNextCapacity: count,
      landTier: snap.landTier,
      maxLandTier: this.land.maxTier,
      nextExpansion: offer,
      fullMessage: text,
      fullMessageRef: { key: CAPACITY_GUIDANCE_KEY, params },
    };
  }

  /** Legacy trial-only journal milestone counter. Never participates in capacity, land ownership or placement validity. */
  private legacyPlotCount(): number {
    const p = this.progression;
    if (!p) return 0;
    const side = p.rules.plotSide;
    return Math.min(p.rules.editions[p.edition].maxPlots, Math.floor(this.placedCount() / (side * side)));
  }

  /** Legacy trial rules (candidate profile) retained only for optional journal flavor and honesty labels. */
  private progression: ProgressionRuntimeConfig | null = null;

  // ───────────────────────────────────────────── journal: bonds, biography, milestones (only with configured rules)

  private journal: JournalRules | null = null;
  private journalLabel: string | undefined;
  private lastJournalTick = 0;
  private lastGardenTick = 0;
  private together = new Map<string, number>();
  private retireLegacy = false;
  private snapshotSeq = 0;

  // ───────────────────────────────────────────── earning capacity (one shared rule for economy, offline and bonds)

  /**
   * The friends who may generate dew right now: awake AND inside the usable awake-slot cap, in roster order.
   * Legacy saves that kept more friends awake than their approved capacity keep every friend safe and visible;
   * the surplus simply cannot earn until the player rests someone or completes/purchases more slots.
   */
  earningIds(): string[] {
    const cap = Math.max(0, Math.floor(this.maxActive()));
    const out: string[] = [];
    for (const c of this.state.creatures) {
      if (c.active === false) continue;
      if (out.length >= cap) break;
      out.push(c.id);
    }
    return out;
  }

  private isEarningId(id: string): boolean {
    return this.earningIds().includes(id);
  }

  /** Same producers the live tick uses (joy 0, awake), capped to the earners: the honest rate for offline reconciliation. */
  passiveRatePerMinute(): number {
    const earners = new Set(this.earningIds());
    const base = this.world.content.creature.economy.basePointsPerMinute;
    return this.state.creatures.reduce((s, sc) => s + (earners.has(sc.id) ? this.world.ledger.rateOf({ basePerMinute: base, rarity: sc.rarity, joy: 0, sleeping: false }) : 0), 0);
  }

  private journalState(): JournalState {
    return (this.state.journal ??= newJournalState());
  }

  /** Surface what a journal change produced: warm toasts for new levels and milestones, and a refresh for the panels. */
  private journalOutcome(o: JournalOutcome, name: string): void {
    if (o.levelUp) {
      const who = o.levelUp.name || name;
      this.emitEvent({ type: 'journal', kind: 'bond', text: `${who} and you are now ${o.levelUp.label.toLowerCase()}.`, message: { key: journalBondLevelMessageKey(o.levelUp.to), params: { name: who } } });
    }
    for (const a of o.achievements) this.emitEvent({ type: 'journal', kind: 'achievement', text: `${a.label} — ${a.description}`, message: { key: achievementEntryKey(a.id) } });
    if (o.levelUp && this.state.autoSnapshots === true) this.keepSnapshot(true, `A bond grew: ${o.levelUp.name || name}`, { key: SNAPSHOT_CAPTION_BOND_KEY, params: { name: o.levelUp.name || name } });
    if (o.entries.length || o.levelUp) this.changed();
  }

  /** A real thing happened to an awake creature in the live world (called by the world; ignored without journal rules). */
  noteMoment(creatureId: string, kind: string): void {
    const rules = this.journal;
    if (!rules) return;
    const sc = this.state.creatures.find((x) => x.id === creatureId);
    if (!sc || sc.active === false || !this.isEarningId(creatureId)) return;
    this.journalOutcome(applyMoment(this.journalState(), rules, { creatureId, name: sc.name, kind, at: this.nowFn() }), sc.name);
  }

  friendshipRule(): import('../core/journal.ts').FriendshipRule | null {
    return this.journal?.friendship ?? null;
  }

  /** Two awake friends spent a while side by side in the live world (called by the world). Returns whether a meeting was recorded. */
  noteFriendMeeting(aId: string, bId: string): boolean {
    const rules = this.journal;
    if (!rules?.friendship) return false;
    const a = this.state.creatures.find((x) => x.id === aId);
    const b = this.state.creatures.find((x) => x.id === bId);
    if (!a || !b || a.active === false || b.active === false) return false;
    if (!this.isEarningId(aId) || !this.isEarningId(bId)) return false; // over-capacity friends do not deepen bonds until they hold a usable spot
    const before = this.journalState().counters.meetings ?? 0;
    this.journalOutcome(applyFriendMeeting(this.journalState(), rules, { aId, aName: a.name, bId, bName: b.name, at: this.nowFn() }), a.name);
    return (this.journalState().counters.meetings ?? 0) > before;
  }

  // ───────────────────────────────────────────── garden visits (rare, optional, never missed)

  // ───────────────────────────────────────────── celebrations: optional, player-hosted, a memory and nothing else

  private celebrationRules: CelebrationRules | null = null;
  private pendingCelebrationFx: { effect: CelebrationEffect; seconds: number; guests: string[]; id: string } | null = null;
  /** Whether the visual effect of a persisted, still-running celebration has already been resumed this session. */
  private celebrationResumed = false;

  private celebrationGuests(): SavedCreature[] {
    // Only awake friends inside the usable capacity join: a big migrated roster can never turn a gathering into mass bonding.
    const earners = new Set(this.earningIds());
    return this.state.creatures.filter((c) => c.active !== false && earners.has(c.id));
  }

  private celebrationRule(id: string): import('../core/celebrations.ts').CelebrationRule | undefined {
    const rules = this.celebrationRules;
    return rules && rules.celebrations.some((c) => c.id === id) ? rules.celebrations.find((c) => c.id === id) : undefined;
  }

  /** Is a paid gathering still under way? Timing lives in the save, so reloading never refunds or double-books it. */
  private celebrationRunning(): boolean {
    const a = this.state.activeCelebration;
    return !!a && !!this.celebrationRule(a.id) && this.nowFn() < a.until;
  }

  /** Validate recovered timing against the rule (never longer than the rule allows) and drop vanished rules. */
  private recoverCelebrationState(): void {
    const a = this.state.activeCelebration;
    if (!a) return;
    // A "started in the future" record can only come from a tampered save or a large clock jump: it must never lock busy.
    if (a.startedAt > this.nowFn() + 5000) { delete this.state.activeCelebration; return; }
    const rule = this.celebrationRule(a.id);
    if (!rule) { delete this.state.activeCelebration; return; }
    a.until = Math.min(a.until, a.startedAt + rule.seconds * 1000);
    if (a.until < a.startedAt) delete this.state.activeCelebration;
    this.celebrationResumed = false;
  }

  /** On the first live tick after a reload: resume the gathering's visual effect for the remaining time, or let it end. */
  private celebrateTick(): void {
    const a = this.state.activeCelebration;
    if (!a) return;
    const rule = this.celebrationRule(a.id);
    if (!rule) { delete this.state.activeCelebration; this.changed(); return; }
    const now = this.nowFn();
    if (now < a.startedAt) { delete this.state.activeCelebration; this.celebrationResumed = false; this.changed(); return; } // clock stepped back before it began: let it end
    if (now >= a.until) { delete this.state.activeCelebration; this.celebrationResumed = false; this.changed(); return; }
    if (this.celebrationResumed) return;
    this.celebrationResumed = true;
    const remaining = Math.max(0.1, Math.min(rule.seconds, (a.until - now) / 1000));
    const guests = this.celebrationGuests().map((g) => g.id);
    this.world.playCelebration?.(rule.effect, remaining, guests);
  }

  private celebrationViews(): CelebrationView[] {
    const rules = this.celebrationRules;
    if (!rules) return [];
    const hour = (this.world.gardenContext?.() ?? { hour: 12 }).hour;
    const ctx = { hour, guests: this.celebrationGuests().length, dew: this.state.points, running: this.celebrationRunning() };
    return rules.celebrations.map((c) => ({ id: c.id, label: c.label, blurb: c.blurb, nameKey: celebrationKey(c.id, 'name'), blurbKey: celebrationKey(c.id, 'blurb'), cost: c.dewCost, seconds: c.seconds, ...(c.hours ? { hours: [c.hours[0], c.hours[1]] as [number, number] } : {}), block: celebrationBlock(c, ctx) }));
  }

  /** Host a celebration for the awake friends: dew for a memory. Repeatable, optional, never pays anything back. */
  celebrate(id: string, opId?: string): PlayerResult {
    if (!this.celebrationRules) return { ok: false, reason: 'locked' };
    this.pendingCelebrationFx = null;
    const r = this.runCommand('celebrate', `celebrate:${JSON.stringify([id])}`, opId, () => this.celebrateNow(id));
    const fx = this.pendingCelebrationFx as { effect: CelebrationEffect; seconds: number; guests: string[]; id: string } | null;
    this.pendingCelebrationFx = null;
    if (r.ok && fx) {
      this.world.playCelebration?.(fx.effect, fx.seconds, fx.guests); // only after the command is durable; a replay never plays it twice
      if (this.state.autoSnapshots === true) this.keepSnapshot(true, `A celebration: ${fx.id}`, { key: snapshotCelebrationCaptionKey(fx.id) }); // opt-in only: keeps the actual rendered moment
    }
    return r;
  }

  private celebrateNow(id: string): PlayerResult {
    const rules = this.celebrationRules;
    const rule = rules && rules.celebrations.some((c) => c.id === id) ? rules.celebrations.find((c) => c.id === id) : undefined;
    if (!rule) return { ok: false, reason: 'unknown' };
    const guests = this.celebrationGuests();
    const hour = (this.world.gardenContext?.() ?? { hour: 12 }).hour;
    const block = celebrationBlock(rule, { hour, guests: guests.length, dew: this.state.points, running: this.celebrationRunning() });
    if (block === 'poor') return { ok: false, reason: 'poor' };
    if (block === 'busy') return { ok: false, reason: 'busy' };
    if (block) return { ok: false, reason: 'locked' };
    if (!this.world.ledger.spend(rule.dewCost)) return { ok: false, reason: 'poor' };
    const startedAt = this.nowFn();
    // Durable timing: the end of the gathering is part of the committed save, so reload/replay cannot bypass 'busy' or extend it.
    this.state.activeCelebration = { id: rule.id, startedAt, until: startedAt + rule.seconds * 1000, guests: guests.map((g) => g.id) };
    this.celebrationResumed = true;
    const guestNames = joinNames(guests.map((g) => g.name));
    const text = rule.line.replace('{names}', guestNames);
    this.pendingCelebrationFx = { effect: rule.effect, seconds: rule.seconds, guests: guests.map((g) => g.id), id: rule.id };
    if (this.journal) this.journalOutcome(applyCelebration(this.journalState(), this.journal, { id: rule.id, text, at: this.nowFn(), guests: guests.map((g) => ({ id: g.id, name: g.name })), bondPoints: rule.bondPoints }), '');
    // Structured params carry the raw guest names: the overlay joins them in the player's language (the legacy `text`
    // above keeps the English joinNames() string). One guest, two guests and larger gatherings all read naturally.
    this.emitEvent({ type: 'celebration', id: rule.id, label: rule.label, text, seconds: rule.seconds, message: { key: celebrationKey(rule.id, 'line'), params: { names: guests.map((g) => g.name) } } });
    this.changed();
    return { ok: true };
  }

  private garden: GardenEventRules | null = null;
  private gardenIn = 0;

  /** Live play time only: capped ticks, and only while someone is awake to enjoy it. */
  private gardenTick(dt: number): void {
    const rules = this.garden;
    if (!rules || dt <= 0 || this.activeCount() === 0) return;
    this.gardenIn -= dt;
    if (this.gardenIn > 0) return;
    this.gardenIn = this.startGardenEvent(null) ? nextGapSeconds(rules, this.rng.next()) : rules.retrySeconds;
  }

  /** Start a visit now (`id` forces a specific one; used by tests and the e2e). Returns whether one began. */
  startGardenEvent(id: string | null): boolean {
    const rules = this.garden;
    if (!rules) return false;
    const ctx = this.world.gardenContext?.() ?? { hour: 12, precipitating: false };
    const counts: Record<string, number> = {};
    for (const e of rules.events) counts[e.id] = this.state.journal?.counters['event:' + e.id] ?? 0;
    const rule = id ? rules.events.find((e) => e.id === id) ?? null : pickEvent(rules, ctx, counts, this.rng.next());
    if (!rule) return false;
    const rate = this.passiveRatePerMinute(); // same earning cap as live/offline income: a visit gift can never be farmed by surplus friends
    const dew = giftDew(rules, rule, rate);
    if (dew > 0) this.world.ledger.grant(dew);
    if (rule.effect) this.world.playGardenEffect?.(rule.effect);
    if (this.journal) this.journalOutcome(applyGardenEvent(this.journalState(), this.journal, { id: rule.id, text: rule.line, at: this.nowFn() }), '');
    this.emitEvent({ type: 'garden-event', id: rule.id, label: rule.label, text: rule.toast, dew, message: { key: eventKey(rule.id, 'toast') } });
    this.changed();
    return true;
  }

  private journalTick(now: number): void {
    const rules = this.journal;
    if (!rules) return;
    const dt = Math.min(5, Math.max(0, (now - this.lastJournalTick) / 1000));
    this.lastJournalTick = now;
    if (dt <= 0) return;
    const earners = new Set(this.earningIds());
    for (const sc of this.state.creatures) {
      if (sc.active === false || !earners.has(sc.id)) continue; // resting/over-capacity friends neither earn nor deepen bonds
      const acc = (this.together.get(sc.id) ?? 0) + dt;
      if (acc < 60) { this.together.set(sc.id, acc); continue; }
      this.together.set(sc.id, 0);
      this.journalOutcome(applyTogether(this.journalState(), rules, { creatureId: sc.id, name: sc.name, minutes: acc / 60, at: now }), sc.name);
    }
  }

  toggleFavorite(seq: number): PlayerResult {
    if (!this.journal || !this.state.journal) return { ok: false, reason: 'unknown' };
    if (!toggleFavorite(this.state.journal, seq)) return { ok: false, reason: 'unknown' };
    this.changed();
    return { ok: true };
  }

  /** Completing a theme (owning every unique tile) unlocks its blueprint once. Discovery, never a second tile set. */
  private checkBlueprints(silent: boolean): void {
    const rules = this.journal;
    if (!rules) return;
    const coll = this.world.content.collection;
    const themes = blueprintThemes(coll);
    const owned = new Set(this.coll.tiles.filter((t) => Object.hasOwn(coll.tileRewards, t.defId)).map((t) => t.defId));
    for (const theme of themes) {
      const r = applyBlueprintDiscovery(this.journalState(), rules, { at: this.nowFn(), theme, ownedTileDefIds: owned });
      if (!r.unlocked || silent) continue;
      for (const a of r.outcome.achievements) this.emitEvent({ type: 'journal', kind: 'achievement', text: `${a.label} — ${a.description}`, message: { key: achievementEntryKey(a.id) } });
      // The blueprint line is announced last so its own toast stays on screen after any milestone toast.
      const line = r.outcome.entries.find((e) => e.kind === 'blueprint');
      if (line) this.emitEvent({ type: 'journal', kind: 'blueprint', text: line.text, ...(line.message ? { message: line.message } : {}) });
      this.changed();
    }
  }

  /** Capture the actual rendered scene (never a fabricated image). Only works when a renderer is on screen. */
  private keepSnapshot(auto: boolean, caption: string, captionMessage?: LocalizedMessage): PlayerResult {
    const rules = this.journal;
    if (!rules) return { ok: false, reason: 'locked' };
    let cap: { dataUrl: string; width?: number; height?: number } | null = null;
    try { cap = this.world.captureSceneSnapshot?.() ?? null; } catch { cap = null; }
    if (!cap || typeof cap.dataUrl !== 'string' || !cap.dataUrl) return { ok: false, reason: 'blocked' };
    const st = this.journalState();
    const id = `snap_${st.nextSeq}_${Math.floor(this.nowFn()).toString(36)}`;
    const res = addSnapshot(st, rules, { id, at: this.nowFn(), caption, ...(captionMessage ? { captionMessage } : {}), image: cap.dataUrl, auto, ...(cap.width ? { width: cap.width } : {}), ...(cap.height ? { height: cap.height } : {}) });
    if (!res.ok) return { ok: false, reason: res.reason === 'full' ? 'full' : 'blocked' };
    this.journalOutcome(res.outcome, '');
    return { ok: true };
  }

  /** Keep the current rendered garden as a manual snapshot memory. Local only, bounded album. */
  takeSnapshot(caption?: string, opId?: string): PlayerResult {
    if (!this.journal) return { ok: false, reason: 'locked' };
    const clean = String(caption ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
    // A caption the player wrote stays exactly as written (no structured ref); only the generated default is localizable.
    return this.runCommand('takeSnapshot', 'takeSnapshot:' + JSON.stringify([clean]), opId, () => this.keepSnapshot(false, clean || 'A moment in the garden', clean ? undefined : { key: SNAPSHOT_CAPTION_DEFAULT_KEY }));
  }

  /** Let an album image go; the journal's text memory of that moment stays. */
  removeSnapshot(id: string): PlayerResult {
    if (!this.journal || !this.state.journal) return { ok: false, reason: 'unknown' };
    if (!removeSnapshot(this.state.journal, id)) return { ok: false, reason: 'unknown' };
    this.changed();
    return { ok: true };
  }

  private bondOf(id: string): { levelLabel: string; progress: number; levelId: string; levelKey: string } {
    const rules = this.journal!;
    const points = this.state.journal?.bonds[id]?.points ?? 0;
    const i = bondLevelIndex(rules, points);
    const next = rules.levels[i + 1];
    return { levelLabel: rules.levels[i].label, progress: next ? Math.min(1, (points - rules.levels[i].at) / (next.at - rules.levels[i].at)) : 1, levelId: rules.levels[i].id, levelKey: bondLevelLabelKey(rules.levels[i].id) };
  }

  /** The authored personality line of a species, with stable keys for every value that comes from the trial profile. */
  private aboutOf(species: string, creatureId: string): { about?: string; aboutKey?: string; talent?: string; talentKey?: string; quirk?: string; quirkIndex?: number; quirkKey?: string } {
    const c = this.world.content.creature;
    const cand = this.world.personalityOf?.(species);
    const text = cand?.summary ?? (c.species === species ? c.personality?.summary : undefined);
    const quirk = quirkOf(cand, creatureId);
    const quirkIndex = quirk !== undefined && cand ? cand.quirks.indexOf(quirk) : -1;
    return {
      ...(text ? { about: text } : {}),
      ...(cand ? { aboutKey: personalityKey(species, 'summary'), talent: cand.talent, talentKey: personalityKey(species, 'talent') } : {}),
      ...(quirk ? { quirk, ...(quirkIndex >= 0 ? { quirkIndex, quirkKey: personalityKey(species, 'quirk', quirkIndex) } : {}) } : {}),
    };
  }

  /** Friend-to-friend company with stable friendship-level ids for the localized label. */
  private companionViews(rules: JournalRules, j: JournalState, creatureId: string, names: Map<string, string>): NonNullable<BondView['companions']> {
    const f = rules.friendship;
    if (!f) return [];
    return companionsOf(j, rules, creatureId).flatMap((c) => {
      if (!names.has(c.id)) return [];
      let levelIndex = 0;
      f.levels.forEach((l, k) => { if (c.meetings >= l.at) levelIndex = k; });
      const levelId = friendshipLevelId(f.levels[levelIndex].label);
      return [{ name: names.get(c.id)!, label: c.label, meetings: c.meetings, creatureId: c.id, levelId, levelKey: friendshipLevelLabelKey(levelId), levelIndex }];
    });
  }

  private journalView(): JournalView {
    const rules = this.journal!;
    const j = this.journalState();
    const names = new Map(this.state.creatures.map((c) => [c.id, c.name]));
    const bonds: BondView[] = this.state.creatures.map((sc) => {
      const points = j.bonds[sc.id]?.points ?? 0;
      const i = bondLevelIndex(rules, points);
      const next = rules.levels[i + 1];
      return { creatureId: sc.id, name: sc.name, species: sc.species, levelId: rules.levels[i].id, levelLabel: rules.levels[i].label, levelKey: bondLevelLabelKey(rules.levels[i].id), points: Math.floor(points), nextAt: next ? next.at : null, progress: next ? Math.min(1, (points - rules.levels[i].at) / (next.at - rules.levels[i].at)) : 1, loves: favoriteThings(j, rules, sc.id), loveIds: favoriteIds(j, rules, sc.id), ...(rules.friendship ? { companions: this.companionViews(rules, j, sc.id, names) } : {}), ...this.aboutOf(sc.species, sc.id) };
    });
    const entries = [...j.entries].reverse().slice(0, 60).map((e): JournalEntryView => ({
      seq: e.seq, at: e.at, kind: e.kind, text: e.text,
      ...(e.creatureId ? { creatureId: e.creatureId } : {}),
      ...(e.creatureId && names.has(e.creatureId) ? { creatureName: names.get(e.creatureId)! } : {}),
      ...(e.snapshotId ? { snapshotId: e.snapshotId } : {}),
      ...(e.message ? { message: e.message } : {}),
      favorite: !!e.favorite,
    }));
    const achievements: AchievementView[] = rules.achievements.map((a) => ({ id: a.id, label: a.label, description: a.description, titleKey: achievementTitleKey(a.id), descriptionKey: achievementDescriptionKey(a.id), done: Object.hasOwn(j.achievements, a.id), ...(Object.hasOwn(j.achievements, a.id) ? { at: j.achievements[a.id] } : {}) }));
    const coll = this.world.content.collection;
    const ownedDefs = new Set(this.coll.tiles.filter((t) => Object.hasOwn(coll.tileRewards, t.defId)).map((t) => t.defId));
    const blueprints = blueprintThemes(coll).map((th) => {
      const have = Object.hasOwn(j.discoveries, th.habitatId);
      return { habitatId: th.habitatId, label: th.label, nameKey: habitatNameKey(th.habitatId), tiles: th.tiles.length, owned: th.tiles.filter((id) => ownedDefs.has(id)).length, discovered: have, ...(have ? { at: j.discoveries[th.habitatId] } : {}) };
    });
    const snapshots = j.snapshots.map((s) => ({ id: s.id, at: s.at, caption: s.caption, ...(s.captionMessage ? { captionMessage: s.captionMessage } : {}), image: s.image, auto: s.auto, favorite: s.favorite, ...(s.width ? { width: s.width } : {}), ...(s.height ? { height: s.height } : {}) }));
    return {
      ...(this.journalLabel ? { trial: this.journalLabel, trialKey: trialLabelKey() } : {}),
      bonds, entries, achievements, blueprints, snapshots,
      stats: { moments: j.counters.moments ?? 0, entries: j.entries.length, favorites: j.entries.filter((e) => e.favorite).length, achievementsDone: achievements.filter((a) => a.done).length, achievementsTotal: achievements.length, blueprints: blueprints.filter((b) => b.discovered).length, snapshots: snapshots.length },
    };
  }

  private placedCount(): number {
    return this.coll.tiles.reduce((n, t) => n + (t.placed ? 1 : 0), 0);
  }

  private activeCount(): number {
    return this.state.creatures.reduce((n, c) => n + (c.active !== false ? 1 : 0), 0);
  }

  /** Fresh instance ids: `ti_4`, `oi_2`, `si_7` — one sequence per kind, starters keep authored ids. */
  private nextId(items: readonly { id: string }[], prefix: string): string {
    let max = 0;
    for (const it of items) {
      const m = it.id.match(new RegExp(`^${prefix}_(\\d+)$`));
      if (m) max = Math.max(max, Number(m[1]));
    }
    return `${prefix}_${max + 1}`;
  }

  private skinWorn(skinId: string): boolean {
    return this.state.creatures.some((c) => c.skinId === skinId);
  }

  private ownedDefCount(kind: 'tile' | 'object' | 'skin', defId: string): number {
    const list = kind === 'tile' ? this.coll.tiles : kind === 'object' ? this.coll.objects : this.coll.skins;
    return list.reduce((n, x) => n + (x.defId === defId ? 1 : 0), 0);
  }

  private tileHasAttachedObjects(tileId: string): boolean {
    return this.coll.objects.some((object) => object.placedAt?.startsWith(`${tileId}:`));
  }

  /** Register the shell commit boundary. Without a hook (Node tests, Studio preview) commands stay in memory. */
  setCommitHook(hook: PlayerCommitHook | null): void {
    this.commitHook = hook;
  }

  private emitEvent(e: PlayerEvent): void {
    if (this.bufferedEvents) { this.bufferedEvents.push(e); return; }
    for (const l of this.listeners) l(e);
  }

  private txState(): TransactionState {
    const st = this.state as SaveState & { transactions?: TransactionState };
    if (!st.transactions || !Array.isArray(st.transactions.receipts) || !Number.isSafeInteger(st.transactions.nextSeq) || st.transactions.nextSeq < 0) {
      st.transactions = { nextSeq: 0, receipts: [] };
    }
    return st.transactions;
  }

  /**
   * Run one value-bearing command as an idempotent transaction.
   *  1. A repeated opId returns its stored result (or conflict if reused for a different command/arguments).
   *  2. The state before the command is snapshotted; emitted events are held back.
   *  3. The receipt is appended to the save and the host commit hook must durably acknowledge it.
   *  4. Only after acknowledgement are success events released to the world/UI. A failed commit rolls back
   *     state, scene and roster, emits nothing, and returns `{ok:false, reason:'storage'}`.
   */
  private runCommand<T extends PlayerResult>(kind: string, fingerprint: string, opId: string | undefined, execute: () => T, detailOf?: () => unknown): T {
    this.lastCommandDetail = null;
    if (fingerprint.length > 2048 || kind.length > 80) return { ok: false, reason: 'conflict' } as unknown as T;
    const tx = this.txState();
    const supplied = typeof opId === 'string' ? opId.trim() : '';
    if (supplied.length > 200) return { ok: false, reason: 'conflict' } as unknown as T;
    if (supplied) {
      const prior = tx.receipts.find((r) => r.opId === supplied);
      if (prior) {
        if (prior.kind !== kind || prior.fingerprint !== fingerprint) return { ok: false, reason: 'conflict' } as unknown as T;
        this.lastCommandDetail = typeof prior.detail === 'string' ? prior.detail : null;
        return (prior.result.ok ? { ok: true } : { ok: false, reason: prior.result.reason }) as unknown as T;
      }
    }
    let id = supplied;
    if (!id) {
      // Advance a local nonce on every collision so a caller-supplied `auto:` id or a frozen clock can never spin forever.
      let nonce = tx.nextSeq + 1;
      do { id = `auto:${nonce}:${this.nowFn()}`; nonce += 1; } while (tx.receipts.some((r) => r.opId === id));
    }
    const snapshot = structuredClone(this.state);
    const readyBefore = new Set(this.readySlots);
    const outerBuffer = this.bufferedEvents;
    const collected: PlayerEvent[] = [];
    this.bufferedEvents = collected;
    let result: T;
    let detailJson: string | undefined;
    try {
      result = execute();
      if (result.ok && detailOf) {
        const detail = detailOf();
        if (detail !== undefined) detailJson = JSON.stringify(detail);
      }
      if (detailJson !== undefined && detailJson.length > 8192) detailJson = undefined; // never commit a payload the save schema rejects
    } catch (err) {
      this.bufferedEvents = outerBuffer;
      this.restoreSnapshot(snapshot);
      this.readySlots = readyBefore;
      throw err;
    }
    this.bufferedEvents = outerBuffer;
    if (result.ok && detailOf && detailJson === undefined) {
      this.restoreSnapshot(snapshot);
      this.readySlots = readyBefore;
      return { ok: false, reason: 'conflict' } as unknown as T;
    }
    const live = this.txState();
    const receipt: TransactionReceipt = {
      opId: id,
      kind,
      fingerprint,
      result: result.ok ? { ok: true } : { ok: false, reason: result.reason },
      at: this.nowFn(),
      seq: live.nextSeq,
      ...(detailJson !== undefined ? { detail: detailJson } : {}),
    };
    live.nextSeq += 1;
    live.receipts.push(receipt);
    if (live.receipts.length > MAX_TRANSACTION_RECEIPTS) live.receipts.splice(0, live.receipts.length - MAX_TRANSACTION_RECEIPTS);
    let ack: PlayerCommitAck = { ok: true };
    if (this.commitHook) {
      try { ack = this.commitHook(this.state, receipt); } catch (err) { ack = { ok: false, error: String(err) }; }
    }
    if (!ack || !ack.ok) {
      this.restoreSnapshot(snapshot);
      this.readySlots = readyBefore;
      return { ok: false, reason: 'storage' } as unknown as T;
    }
    for (const e of collected) this.emitEvent(e);
    this.lastCommandDetail = detailJson ?? null;
    return result;
  }

  /** Roll back state and presentation after a synchronous commit failure. */
  private restoreSnapshot(snapshot: SaveState): void {
    this.world.ledger.state = snapshot;
    this.lastPoints = Math.floor(snapshot.points);
    try { this.world.rebuildCreatures(); } catch { /* host without world visuals (Node tests) */ }
    try { this.applyScene(); } catch { /* host without scene overlay */ }
  }

  private changed(): void {
    this.emitEvent({ type: 'changed' });
  }

  on(cb: (e: PlayerEvent) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  // ───────────────────────────────────────────── fair paid-pool eligibility

  /** Approved native variants for a species; empty for provisional-only families (e.g. Grubbin today). */
  private approvedVariantsFor(species: string): Record<string, { rarity: string; approval?: string }> {
    const pool = variantPool(this.world.content, species);
    const allow = strictApprovedVariantFilter(pool);
    return Object.fromEntries(Object.entries(pool).filter(([id]) => allow(id)));
  }

  /**
   * An egg may be sold only when every weighted species has an approved variant for EVERY rarity the egg can roll.
   * Advertising, charging and hatching must agree: otherwise a rarer roll could be paid for but refused at hatch (or
   * worse, silently borrow another rarity's art). Fail closed and hide odds when that coverage is incomplete.
   */
  private eggAvailable(eggId: string): boolean {
    if (this.retireLegacy) return false; // trial profile: legacy random eggs are retired; owned eggs already incubating still hatch
    const egg = this.world.content.economy.eggs[eggId];
    if (!egg || !egg.pool.some((p) => p.weight > 0)) return false;
    const weights = Object.keys(egg.rarityWeights).length ? egg.rarityWeights : this.rarityWeights();
    const rollable = Object.entries(weights).filter(([, w]) => w > 0).map(([rarity]) => rarity);
    if (!rollable.length) rollable.push('common'); // rollRarity's no-positive-weight fallback
    return egg.pool.filter((p) => p.weight > 0).every((p) => {
      const approved = Object.values(this.approvedVariantsFor(p.species));
      return rollable.every((rarity) => approved.some((v) => v.rarity === rarity));
    });
  }

  private colorRerollAvailable(species: string): boolean {
    if (this.retireLegacy) return false;
    const variants = this.approvedVariantsFor(species);
    const approved = Object.values(variants);
    if (!approved.length) return false;
    // The legacy reroll rolls rarity by the global weights first. Only advertise it when every rarity that can be
    // rolled actually has an approved variant of that same rarity; otherwise a denomination could silently change.
    const weights = this.rarityWeights();
    return Object.entries(weights).every(([rarity, weight]) => !(weight > 0) || approved.some((v) => v.rarity === rarity));
  }

  // ───────────────────────────────────────────── scene overlay (the starter overlay rule)

  /** A starter that sits on its authored cell is rendered by the authored scene itself. */
  private starterOnOrigin(t: TileInstance): boolean {
    const authored = this.world.content.scene.tiles.find((tile) => tile.id === t.id);
    return !!t.placed && !!t.origin && !!authored && t.type === authored.type &&
      t.placed.col === authored.x && t.placed.row === authored.z && t.placed.level === authored.level &&
      t.origin.rot === authored.rot;
  }

  /**
   * Tiles the authored scene does not already show: moved starters (authored slots and rot kept,
   * id preserved so slot overrides follow the tile) and placed non-starter instances.
   */
  private playerPlacements(): TilePlacementT[] {
    const scene = this.world.content.scene;
    const out: TilePlacementT[] = [];
    for (const t of this.coll.tiles) {
      if (!t.placed) continue;
      if (t.starter) {
        if (this.starterOnOrigin(t)) continue;
        const authored = scene.tiles.find((s) => s.id === t.id);
        out.push({ id: t.id, type: t.type, x: t.placed.col, z: t.placed.row, rot: t.origin?.rot ?? 0, level: t.placed.level, slots: { ...(authored?.slots ?? {}) } });
      } else {
        out.push({ id: t.id, type: t.type, x: t.placed.col, z: t.placed.row, rot: 0, level: t.placed.level, slots: {} });
      }
    }
    return out;
  }

  /** Starters the authored scene must not draw: picked up, or moved (a placement replaces them). */
  private removedStarterIds(): string[] {
    return this.coll.tiles.filter((t) => t.starter && !this.starterOnOrigin(t)).map((t) => t.id);
  }

  /** The board as a grid: authored tiles minus removed starters, plus every placed instance. */
  private gridTiles(): { id: string; x: number; z: number; level: number }[] {
    const removed = new Set(this.removedStarterIds());
    return [
      ...this.world.content.scene.tiles.filter((t) => !removed.has(t.id)).map((t) => ({ id: t.id, x: t.x, z: t.z, level: t.level })),
      ...this.coll.tiles.flatMap((t) => (t.placed && !this.starterOnOrigin(t) ? [{ id: t.id, x: t.placed.col, z: t.placed.row, level: t.placed.level }] : [])),
    ];
  }

  private applyScene(): void {
    this.world.applyPlayerScene(this.playerPlacements(), { ...this.state.objectVariants }, this.removedStarterIds());
  }

  /** The world's physical verdict on the staged scene. Absent hook = the grid checks were enough. */
  private hostAccepts(): PlayerResult {
    if (!this.world.acceptsPlayerScene) return { ok: true };
    return this.world.acceptsPlayerScene(this.playerPlacements(), { ...this.state.objectVariants }, this.removedStarterIds());
  }

  /** 4-connectivity of the board without one tile: picking up may never strand a neighbour. */
  private boardConnectedWithout(skip: TileInstance): boolean {
    const cells = this.gridTiles().filter((g) => g.id !== skip.id);
    if (!cells.length) return true;
    const key = (x: number, z: number) => `${x},${z}`;
    const at = new Map(cells.map((g) => [key(g.x, g.z), g]));
    const seen = new Set<string>([key(cells[0].x, cells[0].z)]);
    const queue = [cells[0]];
    while (queue.length) {
      const cur = queue.pop()!;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const k = key(cur.x + dx, cur.z + dz);
        if (at.has(k) && !seen.has(k)) {
          seen.add(k);
          queue.push(at.get(k)!);
        }
      }
    }
    return seen.size === at.size;
  }

  // ───────────────────────────────────────────── onboarding

  advanceOnboarding(opId?: string): PlayerResult {
    return this.runCommand('advanceOnboarding', 'advanceOnboarding', opId, () => this.advanceOnboardingNow());
  }

  private advanceOnboardingNow(): PlayerResult {
    const st = this.state;
    const eco = this.world.content.economy;
    switch (st.onboarding) {
      case 'welcome':
        st.onboarding = 'first_egg';
        this.emitEvent({ type: 'onboarding', step: 'first_egg' });
        this.changed();
        break;
      case 'first_egg': {
        const slot = this.freeSlot();
        if (slot < 0) return { ok: false, reason: 'full' };
        st.incubator.eggs.push({ slot, eggId: eco.onboarding.firstEgg, boughtAt: this.nowFn(), hatchMs: eco.onboarding.firstEggHatchMinutes * 60000 });
        this.readySlots.delete(slot);
        st.onboarding = 'hatching';
        this.emitEvent({ type: 'egg-bought', slot, eggId: eco.onboarding.firstEgg });
        this.emitEvent({ type: 'onboarding', step: 'hatching' });
        this.changed();
        break;
      }
      case 'meet':
        st.onboarding = 'spend';
        this.emitEvent({ type: 'onboarding', step: 'spend' });
        this.changed();
        break;
      case 'spend':
        st.onboarding = 'done';
        this.emitEvent({ type: 'onboarding', step: 'done' });
        this.changed();
        break;
      default:
        break;
    }
    return { ok: true };
  }

  /** First successful shop purchase ends the "spend" onboarding card (matching the overlay's flow). */
  private completeSpendStep(): void {
    const st = this.state;
    if (st.onboarding === 'spend') {
      st.onboarding = 'done';
      this.emitEvent({ type: 'onboarding', step: 'done' });
    }
  }

  // ───────────────────────────────────────────── eggs

  private freeSlot(): number {
    const used = new Set(this.state.incubator.eggs.map((e) => e.slot));
    for (let i = 0; i < this.state.incubator.slots; i++) if (!used.has(i)) return i;
    return -1;
  }

  /** Candidate trial profiles can retire mandatory incubation waits: an owned egg is hatch-ready at once, yet nothing
   * auto-hatches it. The player may hold the egg, trade a spare, or tap whenever they want the reveal. Shipping / legacy
   * configs without the explicit 'optional' setting keep their timed incubation unchanged. */
  private optionalIncubation(): boolean {
    return this.gachaConfig?.presentation?.eggIncubation === 'optional';
  }

  private eggViews(): EggView[] {
    const eco = this.world.content.economy;
    const now = this.nowFn();
    const optional = this.optionalIncubation();
    return this.state.incubator.eggs
      .map((e) => {
        const done = now - e.boughtAt;
        const progress = optional ? 1 : Math.min(1, Math.max(0, done / e.hatchMs));
        return {
          slot: e.slot,
          eggId: e.eggId,
          label: eco.eggs[e.eggId]?.label ?? (e.fixed ? (this.gachaConfig?.presentation?.machines.creature?.label ?? 'Creature Egg') : e.eggId),
          // Gacha machine eggs are creature-machine eggs (their display name is the machine's); shop/onboarding eggs use their own id.
          nameKey: e.fixed ? wishMachineNameKey('creature') : eggNameKey(e.eggId),
          progress,
          secondsLeft: optional ? 0 : Math.max(0, (e.hatchMs - done) / 1000),
          ready: optional || progress >= 1,
          ...(e.fixed ? { machine: { duplicate: e.fixed.duplicate, stardust: this.gachaConfig ? spareStardust(this.gachaConfig.policy, e.fixed.rarity) : 0 } } : {}),
        };
      })
      .sort((a, b) => a.slot - b.slot);
  }

  // ───────────────────────────────────────────── R04 gacha commands (only with an explicitly configured, grantable catalog)

  /** Is every approved catalog entry materializable by this Player, with exact existing definitions? */
  private gachaConfigUsable(): boolean {
    const cfg = this.gachaConfig;
    const collC = this.catalog;
    if (!cfg || !collC) return false;
    if (validateGachaPolicy(cfg.policy).length || validateGachaCatalog(cfg.policy, cfg.catalog).length) return false;
    const safeId = (id: unknown, max: number) => typeof id === 'string' && id.length > 0 && id.length <= max && !(id in Object.prototype);
    for (const [machineId, machine] of Object.entries(cfg.catalog.machines)) {
      if (!safeId(machineId, 64)) return false;
      const seen = new Set<string>();
      for (const [poolId, pool] of Object.entries(machine.pools)) {
        if (!safeId(poolId, 64)) return false;
        for (const e of pool.entries) {
          if (!safeId(e.id, 128) || seen.has(e.id)) return false; // one stable id maps to one reward in this machine
          seen.add(e.id);
          const g = e.grant;
          if (!g) { if (e.approval?.status === 'approved') return false; continue; }
          let actualRarity: string | undefined;
          if (g.kind === 'creature') {
            if (!safeId(g.species, 80) || !safeId(g.variant, 80)) return false;
            const fam = Object.hasOwn(this.world.content.families.families, g.species) ? this.world.content.families.families[g.species] : undefined;
            const def = fam && fam.variants && Object.hasOwn(fam.variants, g.variant) ? fam.variants[g.variant] : undefined;
            if (!def) return false;
            actualRarity = def.rarity;
          } else if (g.kind === 'tile' || g.kind === 'object' || g.kind === 'skin') {
            if (!safeId(g.defId, 128)) return false;
            const table = g.kind === 'tile' ? collC.tileRewards : g.kind === 'object' ? collC.objectRewards : collC.skins;
            const def = table && Object.hasOwn(table, g.defId) ? table[g.defId] : undefined;
            if (!def) return false;
            actualRarity = def.rarity;
          } else return false;
          // Unapproved entries may still be curated for later, but any entry a roll can actually choose must be fully grantable and match its material tier.
          if (e.approval?.status === 'approved' && (actualRarity !== e.rarity || typeof actualRarity !== 'string')) return false;
        }
      }
    }
    return true;
  }

  private gachaDenialReason(reason: GachaDenial): PlayerFailureReason {
    if (reason === 'insufficient-dew' || reason === 'insufficient-tickets') return 'poor';
    if (reason === 'unknown-machine' || reason === 'unknown-pool') return 'unknown';
    return 'locked';
  }

  private readGachaDetail(kind: GachaReceiptDetail['kind']): GachaPlayerResult {
    try {
      if (!this.lastCommandDetail) return { ok: false, reason: 'storage' };
      const raw: unknown = JSON.parse(this.lastCommandDetail);
      if (!isGachaReceiptDetail(raw) || raw.kind !== kind) return { ok: false, reason: 'storage' };
      return { ok: true, detail: raw };
    } catch {
      return { ok: false, reason: 'storage' };
    }
  }

  private gachaOwnedIds(machineId: string, poolId: string): Set<string> {
    const owned = new Set<string>();
    const machines = this.gachaConfig?.catalog.machines;
    const pools = machines && Object.hasOwn(machines, machineId) ? machines[machineId].pools : undefined;
    const entries = pools && Object.hasOwn(pools, poolId) ? pools[poolId].entries : [];
    for (const e of entries) {
      const g = e.grant;
      if (!g) continue;
      const has = g.kind === 'creature'
        ? this.state.creatures.some((c) => c.species === g.species && c.variant === g.variant)
          || this.state.incubator.eggs.some((egg) => egg.fixed?.species === g.species && egg.fixed.variant === g.variant)
        : this.ownedDefCount(g.kind, g.defId) > 0;
      if (has) owned.add(e.id);
    }
    return owned;
  }

  /** Materialize a chosen reward in the transaction snapshot. Returns false only for an unresolved definition (throws to roll back). */
  private grantGachaEntry(entry: GachaEntry, rarity: string): boolean {
    const g = entry.grant;
    if (!g) return false;
    if (g.kind === 'creature') {
      const c = this.world.content;
      const st = this.state;
      const fam = Object.hasOwn(c.families.families, g.species) ? c.families.families[g.species] : undefined;
      const variantDef = fam?.variants && Object.hasOwn(fam.variants, g.variant) ? fam.variants[g.variant] : undefined;
      if (!variantDef) return false;
      const firstOfKind = !st.creatures.some((x) => x.species === g.species && x.variant === g.variant);
      const active = this.activeCount() < this.maxActive();
      const sc: SavedCreature = {
        id: this.nextCreatureId(g.species), species: g.species, variant: g.variant,
        rarity: String(variantDef.rarity ?? rarity), name: this.pickName(),
        spawnTile: c.scene.creatures[0]?.spawnTile ?? c.scene.tiles[0]?.id ?? '',
        isNew: true, active, skinId: null,
      };
      st.creatures.push(sc);
      if (this.journal) this.journalOutcome(applyHatch(this.journalState(), this.journal, { creatureId: sc.id, name: sc.name, at: this.nowFn() }), sc.name);
      this.world.rebuildCreatures();
      const item: CreatureEntry = {
        id: sc.id, species: sc.species, variant: sc.variant, rarity: sc.rarity, name: sc.name,
        ratePerMinute: active && this.isEarningId(sc.id) ? this.world.ledger.rateOf({ basePerMinute: c.creature.economy.basePointsPerMinute, rarity: sc.rarity, joy: 0, sleeping: false }) : 0,
        isNew: true, active, earning: active && this.isEarningId(sc.id), skinId: null, exchangeable: false,
      };
      this.emitEvent({ type: 'hatched', creature: item, firstOfKind, rarityRank: c.economy.rarities[sc.rarity]?.order ?? 0 });
      return true;
    }
    if (g.kind !== 'tile' && g.kind !== 'object' && g.kind !== 'skin') return false;
    this.grantReward({ ok: true, kind: g.kind, defId: g.defId, label: g.defId, rarity }, true);
    return true;
  }

  /** A Creature Egg draw needs a free incubator slot; checked before anything is rolled or spent. */
  private gachaMachineKind(machineId: string): 'creature' | 'habitat' | 'style' | undefined {
    const m = this.gachaConfig && Object.hasOwn(this.gachaConfig.policy.machines, machineId) ? this.gachaConfig.policy.machines[machineId] : undefined;
    return m?.kind;
  }

  /** Put the already-decided result into an incubator slot; hatching reveals it without re-rolling. */
  private grantGachaEgg(entry: GachaEntry, duplicate: boolean): boolean {
    const g = entry.grant;
    if (!g || g.kind !== 'creature') return false;
    const def = Object.hasOwn(this.world.content.families.families, g.species) ? this.world.content.families.families[g.species]?.variants?.[g.variant] : undefined;
    if (!def) return false;
    const slot = this.freeSlot();
    if (slot < 0) return false;
    const minutes = this.gachaConfig?.presentation?.eggHatchMinutes ?? this.world.content.economy.eggs.meadow_egg?.hatchMinutes ?? 2.5;
    this.state.incubator.eggs.push({ slot, eggId: 'gacha:creature', boughtAt: this.nowFn(), hatchMs: minutes * 60000, fixed: { species: g.species, variant: g.variant, rarity: String(def.rarity), duplicate } });
    this.readySlots.delete(slot);
    this.emitEvent({ type: 'egg-bought', slot, eggId: 'gacha:creature' });
    return true;
  }

  /** Trial profiles seed one starter ticket per machine, once: only a save that has never touched the machines gets them. */
  private seedStarterTickets(): void {
    const tickets = this.gachaConfig?.presentation?.starterTickets;
    const g = this.state.gacha;
    if (!tickets || g.nextSeq > 0 || g.stardust > 0 || Object.keys(g.tickets).length > 0) return;
    let next = g;
    for (const [machineId, n] of Object.entries(tickets)) if (this.gachaMachineKind(machineId)) next = grantGachoTickets(next, machineId, n);
    this.state.gacha = next;
  }

  private gachaDrawNow(machineId: string, poolId: string, useTicket: boolean): PlayerResult {
    const cfg = this.gachaConfig;
    if (!cfg) return { ok: false, reason: 'locked' };
    const isCreature = this.gachaMachineKind(machineId) === 'creature';
    if (isCreature && this.freeSlot() < 0) return { ok: false, reason: 'full' };
    const r = drawGacha(cfg.policy, cfg.catalog, this.state.gacha, this.gachaOwnedIds(machineId, poolId), {
      machineId, poolId, useTicket, dewBalance: this.state.points, at: this.nowFn(),
    }, this.rng);
    if (!r.ok) return { ok: false, reason: this.gachaDenialReason(r.reason) };
    const machines = Object.hasOwn(cfg.catalog.machines, machineId) ? cfg.catalog.machines[machineId] : undefined;
    const pools = machines && Object.hasOwn(machines.pools, poolId) ? machines.pools : undefined;
    const entry = pools && Object.hasOwn(pools, poolId) ? pools[poolId].entries.find((e) => e.id === r.record.rewardId) : undefined;
    if (!entry?.grant) return { ok: false, reason: 'locked' };
    if ((r.record.machineId !== machineId || r.record.poolId !== poolId || r.record.rewardId !== entry.id) || (r.dewDelta < 0 && !this.world.ledger.spend(-r.dewDelta))) return { ok: false, reason: r.dewDelta < 0 && r.record.machineId === machineId && r.record.poolId === poolId ? 'poor' : 'blocked' };
    this.state.gacha = r.state;
    // A 'recycle' duplicate already became Stardust inside the reducer; a 'keep' duplicate is handed over as a spare copy
    // (tile/decoration/costume) or an unhatched duplicate egg the player may hatch or trade before it hatches.
    if (isCreature) {
      if (!this.grantGachaEgg(entry, r.record.duplicate)) throw new Error('gacha egg could not be placed');
    } else if ((!r.record.duplicate || r.record.kept === true) && !this.grantGachaEntry(entry, r.record.rarity)) throw new Error('gacha grant could not be resolved');
    this.emitEvent({ type: 'gacha-result', detail: { kind: 'draw', record: r.record } });
    this.completeSpendStep(); // a first wish is a first spend
    this.changed();
    return { ok: true };
  }

  private gachaDraw(machineId: string, poolId?: string, opId?: string, useTicket?: boolean): GachaPlayerResult {
    if (!this.gacha) return { ok: false, reason: 'locked' };
    const pool = poolId ?? 'default';
    const ticket = useTicket === true;
    let lastRecord: GachaDrawRecord | undefined;
    const result = this.runCommand('gachaDraw', 'gachaDraw:' + JSON.stringify([machineId, pool, ticket]), opId, () => {
      lastRecord = undefined;
      const before = this.state.gacha.history.length;
      const done = this.gachaDrawNow(machineId, pool, ticket);
      if (done.ok) lastRecord = this.state.gacha.history[this.state.gacha.history.length - 1] ?? (before === 0 ? undefined : this.state.gacha.history[before - 1]);
      return done;
    }, () => lastRecord ? { kind: 'draw', record: lastRecord } : undefined);
    return result.ok ? this.readGachaDetail('draw') : { ok: false, reason: result.reason };
  }

  private gachaExchangeNow(rarity: string, rewardId: string, poolId: string | undefined): PlayerResult {
    const cfg = this.gachaConfig;
    if (!cfg) return { ok: false, reason: 'locked' };
    let entry: GachaEntry | undefined;
    for (const machine of Object.values(cfg.catalog.machines)) {
      const pools = poolId === undefined ? Object.values(machine.pools) : Object.hasOwn(machine.pools, poolId) ? [machine.pools[poolId]] : [];
      for (const pool of pools) {
        const hit = pool.entries.find((e) => e.id === rewardId && e.rarity === rarity && e.approval?.status === 'approved');
        if (hit) { entry = hit; break; }
      }
      if (entry) break;
    }
    if (!entry?.grant) return { ok: false, reason: 'unknown' };
    if (entry.grant.kind === 'skin' && this.ownedDefCount('skin', entry.grant.defId) > 0) return { ok: false, reason: 'locked' }; // an owned look is shared already: never charge for it
    const next = exchangeStardust(cfg.policy, this.state.gacha, rarity);
    if (!next.ok) return { ok: false, reason: next.reason === 'invalid-policy' ? 'locked' : next.reason === 'unknown-rarity' ? 'unknown' : 'poor' };
    this.state.gacha = next.state;
    if (!this.grantGachaEntry(entry, rarity)) throw new Error('gacha exchange grant could not be resolved');
    this.emitEvent({ type: 'gacha-result', detail: { kind: 'exchange', rarity, rewardId } });
    this.changed();
    return { ok: true };
  }

  private gachaExchangeEgg(slot: number, opId?: string): PlayerResult {
    if (!this.gacha || !this.gachaConfig) return { ok: false, reason: 'locked' };
    const cfg = this.gachaConfig;
    return this.runCommand('gachaExchangeEgg', 'gachaExchangeEgg:' + JSON.stringify([slot]), opId, () => {
      const egg = this.state.incubator.eggs.find((e) => e.slot === slot);
      if (!egg) return { ok: false, reason: 'unknown' };
      if (!egg.fixed?.duplicate) return { ok: false, reason: 'locked' }; // only a spare may be traded; a first-of-kind egg is never destroyed
      const amount = spareStardust(cfg.policy, egg.fixed.rarity);
      if (amount < 1) return { ok: false, reason: 'locked' };
      this.state.incubator.eggs = this.state.incubator.eggs.filter((e) => e !== egg);
      this.readySlots.delete(slot);
      this.state.gacha = creditStardust(this.state.gacha, amount);
      this.changed();
      return { ok: true };
    });
  }

  private gachaExchange(rarity: string, rewardId: string, poolId?: string, opId?: string): GachaPlayerResult {
    if (!this.gacha) return { ok: false, reason: 'locked' };
    const result = this.runCommand('gachaExchange', 'gachaExchange:' + JSON.stringify([rarity, rewardId, poolId ?? null]), opId, () => this.gachaExchangeNow(rarity, rewardId, poolId), () => ({ kind: 'exchange', rarity, rewardId }));
    return result.ok ? this.readGachaDetail('exchange') : { ok: false, reason: result.reason };
  }


  // ───────────────────────────────────────────── gacha presentation (player-facing view of the machines)

  /** Stable identity + catalog keys for a reward, independent of the English label. History ids whose catalog entry vanished degrade to the stored id. */
  private rewardIdentity(entry: GachaEntry | undefined, rewardId: string): RewardIdentity {
    const c = this.world.content;
    const grant = entry?.grant;
    if (grant?.kind === 'creature') {
      return { rewardId, rewardKind: 'creature', creature: { species: grant.species, variant: grant.variant, slug: creatureVariantSlug(c.families, grant.species, grant.variant) } };
    }
    if (grant?.kind === 'tile') return { rewardId, rewardKind: 'tile', rewardDefId: grant.defId, nameKey: tileRewardNameKey(grant.defId) };
    if (grant?.kind === 'object') return { rewardId, rewardKind: 'decor', rewardDefId: grant.defId, nameKey: decorRewardNameKey(grant.defId) };
    if (grant?.kind === 'skin') return { rewardId, rewardKind: 'skin', rewardDefId: grant.defId, nameKey: skinNameKey(grant.defId) };
    if (Object.hasOwn(c.collection.tileRewards, rewardId)) return { rewardId, rewardKind: 'tile', rewardDefId: rewardId, nameKey: tileRewardNameKey(rewardId) };
    if (Object.hasOwn(c.collection.objectRewards, rewardId)) return { rewardId, rewardKind: 'decor', rewardDefId: rewardId, nameKey: decorRewardNameKey(rewardId) };
    if (Object.hasOwn(c.collection.skins, rewardId)) return { rewardId, rewardKind: 'skin', rewardDefId: rewardId, nameKey: skinNameKey(rewardId) };
    if (rewardId.includes(':')) return { rewardId, rewardKind: 'creature' };
    return { rewardId, rewardKind: 'tile' };
  }

  private rewardLabel(entry: GachaEntry): string {
    const g = entry.grant;
    const c = this.world.content;
    if (!g) return entry.id;
    if (g.kind === 'creature') {
      const fam = Object.hasOwn(c.families.families, g.species) ? c.families.families[g.species] : undefined;
      const v = fam?.variants?.[g.variant];
      return v ? `${fam?.label ?? g.species} — ${v.label}` : entry.id;
    }
    const coll = c.collection;
    const table = g.kind === 'tile' ? coll.tileRewards : g.kind === 'object' ? coll.objectRewards : coll.skins;
    return (Object.hasOwn(table, g.defId) ? table[g.defId]?.label : undefined) ?? entry.id;
  }

  private gachaView(): GachaView | undefined {
    const cfg = this.gachaConfig;
    if (!cfg || !this.gacha) return undefined;
    const pres = cfg.presentation;
    const gs = this.state.gacha;
    const points = this.state.points;
    const poolLabel = (machineId: string, poolId: string): string => pres?.poolLabels?.[machineId]?.[poolId] ?? (poolId === 'default' ? '' : poolId);
    const machines: GachaMachineView[] = [];
    const entryFor = (machineId: string, poolId: string, rewardId: string): GachaEntry | undefined => {
      const ms = Object.hasOwn(cfg.catalog.machines, machineId) ? cfg.catalog.machines[machineId] : undefined;
      const pool = ms && Object.hasOwn(ms.pools, poolId) ? ms.pools[poolId] : undefined;
      return pool?.entries.find((e) => e.id === rewardId);
    };
    const approvedEntries = (pool: { entries: readonly GachaEntry[] }) => pool.entries.filter((e) => e.approval?.status === 'approved' && !!e.grant);
    for (const [machineId, mp] of Object.entries(cfg.policy.machines)) {
      const ms = Object.hasOwn(cfg.catalog.machines, machineId) ? cfg.catalog.machines[machineId] : undefined;
      if (!ms) continue;
      const pools: GachaPoolView[] = [];
      for (const [poolId, pool] of Object.entries(ms.pools)) {
        const issues = gachaSaleIssues(cfg.policy, cfg.catalog, machineId, poolId);
        const disc = gachaDisclosure(cfg.policy, gs, machineId, poolId);
        const owned = this.gachaOwnedIds(machineId, poolId);
        const entries = approvedEntries(pool);
        pools.push({
          id: poolId,
          label: poolLabel(machineId, poolId),
          ...(poolId === 'default' ? {} : { nameKey: wishPoolNameKey(poolId) }),
          available: issues.length === 0,
          ...(issues.length ? { lockedReason: 'Not on sale yet — new treasures are on the way', lockedMessage: { key: WISH_POOL_LOCKED_KEY } } : {}),
          odds: disc ? oddsPercent(disc.basePercent) : [],
          pity: disc ? Object.entries(disc.pity).map(([rarity, threshold]) => ({ rarity, threshold, since: Math.max(0, threshold - disc.closeIn[rarity]), closeIn: disc.closeIn[rarity] })) : [],
          newFirst: disc?.newFirst === true,
          owned: entries.filter((e) => owned.has(e.id)).length,
          total: entries.length,
        });
      }
      const price = typeof mp.dewCost === 'number' ? mp.dewCost : null;
      machines.push({
        id: machineId,
        label: pres?.machines[machineId]?.label ?? machineId,
        blurb: pres?.machines[machineId]?.blurb ?? '',
        nameKey: wishMachineNameKey(machineId),
        blurbKey: wishMachineBlurbKey(machineId),
        kind: mp.kind,
        price,
        affordable: price !== null && points >= price,
        tickets: gs.tickets[machineId] ?? 0,
        duplicate: mp.duplicate === 'keep' ? 'keep' : 'recycle',
        ...(mp.kind === 'creature' && this.freeSlot() < 0 ? { blockedReason: 'Your incubator is full — hatch or trade an egg first.', blockedMessage: { key: wishMachineBlockedKey('creature', 'incubator_full') } } : {}),
        pools,
      });
    }
    const history: GachaHistoryView[] = gs.history.slice(-20).reverse().map((r) => {
      const entry = entryFor(r.machineId, r.poolId, r.rewardId);
      return {
        seq: r.seq,
        machineId: r.machineId,
        machineLabel: pres?.machines[r.machineId]?.label ?? r.machineId,
        poolLabel: poolLabel(r.machineId, r.poolId),
        rewardLabel: entry ? this.rewardLabel(entry) : r.rewardId,
        ...this.rewardIdentity(entry, r.rewardId),
        poolId: r.poolId,
        machineNameKey: wishMachineNameKey(r.machineId),
        ...(r.poolId === 'default' ? {} : { poolNameKey: wishPoolNameKey(r.poolId) }),
        rarity: r.rarity,
        duplicate: r.duplicate,
        kept: r.kept === true,
        stardustReturned: r.stardustReturned,
        ticketUsed: r.ticketUsed,
        dewSpent: Math.max(0, -r.dewDelta),
        guarantee: r.guarantee,
      };
    });
    const exchange: GachaExchangeView[] = cfg.policy.rarities.map((rarity) => {
      const cost = cfg.policy.stardust.exchangeCosts[rarity];
      const choices: GachaChoiceView[] = [];
      for (const [machineId, ms] of Object.entries(cfg.catalog.machines)) {
        for (const [poolId, pool] of Object.entries(ms.pools)) {
          if (gachaSaleIssues(cfg.policy, cfg.catalog, machineId, poolId).length) continue;
          const owned = this.gachaOwnedIds(machineId, poolId);
          for (const e of approvedEntries(pool)) {
            if (e.rarity !== rarity) continue;
            choices.push({ id: e.id, machineId, poolId, label: this.rewardLabel(e), owned: owned.has(e.id), poolLabel: poolLabel(machineId, poolId), ...this.rewardIdentity(e, e.id) });
          }
        }
      }
      return { rarity, cost, affordable: gs.stardust >= cost, choices };
    });
    return { trial: pres?.trial ? { ...pres.trial, labelKey: trialLabelKey(), bannerKey: trialBannerKey() } : null, stardust: gs.stardust, machines, exchange, history };
  }

  // ───────────────────────────────────────────── shop

  buy(key: string, opId?: string): PlayerResult {
    return this.runCommand('buy', `buy:${JSON.stringify([key])}`, opId, () => this.buyNow(key));
  }

  private buyNow(key: string): PlayerResult {
    const c = this.world.content;
    const eco = c.economy;
    const st = this.state;
    // Safe retirement (trial profile): no new legacy random egg, colour reroll or capsule sale. Existing eggs/creatures/variants are untouched.
    if (this.retireLegacy && (key.startsWith('egg:') || key.startsWith('color:') || key.startsWith('capsule:'))) return { ok: false, reason: 'locked' };
    if (key.startsWith('egg:')) {
      const eggId = key.slice(4);
      const def = eco.eggs[eggId];
      if (!def) return { ok: false, reason: 'unknown' };
      if (!this.eggAvailable(eggId)) return { ok: false, reason: 'locked' }; // fail closed: no approved friend in this pool
      const slot = this.freeSlot();
      if (slot < 0) return { ok: false, reason: 'full' };
      if (!this.world.ledger.spend(def.cost)) return { ok: false, reason: 'poor' };
      st.incubator.eggs.push({ slot, eggId, boughtAt: this.nowFn(), hatchMs: def.hatchMinutes * 60000 });
      this.readySlots.delete(slot);
      this.emitEvent({ type: 'egg-bought', slot, eggId });
    } else if (key === 'incubator:slot') {
      if (st.incubator.slots >= eco.incubator.maxSlots) return { ok: false, reason: 'owned' };
      if (!this.world.ledger.spend(eco.incubator.slotCost)) return { ok: false, reason: 'poor' };
      st.incubator.slots++;
    } else if (key.startsWith('tile:')) {
      const id = key.slice(5);
      const def = eco.tileUnlocks.find((u) => u.id === id);
      if (!def) return { ok: false, reason: 'unknown' };
      if (this.coll.tiles.some((t) => t.defId === `shop:${id}`)) return { ok: false, reason: 'owned' };
      if (!this.world.ledger.spend(def.cost)) return { ok: false, reason: 'poor' };
      this.coll.tiles.push({ id, defId: `shop:${id}`, type: def.type, rarity: 'common', starter: false, placed: null });
    } else if (key === 'capsule:habitat' || key === 'capsule:style') {
      const kind = key === 'capsule:habitat' ? 'habitat' : 'style';
      const collC = this.catalog;
      if (!collC) return { ok: false, reason: 'unknown' };
      if (!capsuleAvailable(c, kind)) return { ok: false, reason: 'locked' }; // unapproved/unavailable machine never sells or rolls
      const def = collC.capsules[kind];
      if (!this.world.ledger.afford(def.cost)) return { ok: false, reason: 'poor' };
      const roll = rollCapsule(c, kind, this.rng);
      if (!roll.ok) return roll; // a rollable tier with no entry is a content error; nothing is spent
      this.world.ledger.spend(def.cost);
      this.grantReward(roll);
    } else if (key.startsWith('slot:')) {
      // Retired obsolete permanent awake-spot offers: never sold, never charged, never consulted for capacity.
      return { ok: false, reason: 'locked' };
    } else if (key.startsWith('capacity:') || key.startsWith('land:')) {
      // World expansion: purchases ONLY unlock additional land slots. It never places tiles or increases capacity.
      const raw = key.startsWith('land:') ? key.slice(5) : key.slice(9);
      const n = Number(raw);
      const owned = normalizeLandTier(this.land, this.coll.tier);
      if (!Number.isInteger(n) || n < 0 || n > this.land.maxTier) return { ok: false, reason: 'unknown' };
      if (n <= owned) return { ok: false, reason: 'owned' };
      if (n !== owned + 1) return { ok: false, reason: 'locked' }; // expansion tiers are bought in order
      const tier = this.land.tiers[n]!;
      if (!this.world.ledger.spend(tier.cost)) return { ok: false, reason: 'poor' };
      this.coll.tier = n;
      this.emitEvent({ type: 'land-expanded', tier: n, unlockedLandSlots: tier.unlockedSlots, slotsAdded: tier.slotsAdded });
    } else if (key.startsWith('object:')) {
      const [, object, variant] = key.split(':');
      const def = eco.objectVariants.find((v) => v.object === object && v.variant === variant);
      if (!def) return { ok: false, reason: 'unknown' };
      if (st.unlocks.includes(key)) return { ok: false, reason: 'owned' };
      if (!this.world.ledger.spend(def.cost)) return { ok: false, reason: 'poor' };
      st.unlocks.push(key);
    } else if (key.startsWith('color:')) {
      const id = key.slice(6);
      const sc = st.creatures.find((x) => x.id === id);
      if (!sc) return { ok: false, reason: 'unknown' };
      if (!this.colorRerollAvailable(sc.species)) return { ok: false, reason: 'locked' }; // every rollable rarity must have approved native art of that same rarity
      const variants = this.approvedVariantsFor(sc.species);
      const cost = st.recolored!.includes(id) ? eco.colorGacha.rerollCost : eco.colorGacha.cost;
      if (!this.world.ledger.afford(cost)) return { ok: false, reason: 'poor' };
      const rarity = rollRarity(this.rarityWeights(), this.rng);
      const variant = rollColorStrict(variants, rarity, this.rng, () => true);
      if (!variant) return { ok: false, reason: 'locked' }; // fail closed before charging: never substitute a different rarity
      if (!this.world.ledger.spend(cost)) return { ok: false, reason: 'poor' };
      sc.variant = variant;
      sc.rarity = variants[variant].rarity;
      if (!st.recolored!.includes(id)) st.recolored!.push(id);
      const agent = this.world.agents.find((a) => a.id === id);
      if (agent) this.world.setCreatureVariant(agent, variant);
    } else return { ok: false, reason: 'unknown' };
    this.emitEvent({ type: 'bought', key });
    this.completeSpendStep();
    this.changed();
    return { ok: true };
  }

  /** Create the instance a capsule roll granted and announce it (duplicate = defId already owned). */
  private grantReward(roll: Extract<CapsuleRoll, { ok: true }>, viaGacha = false): void {
    const collC = this.catalog;
    if (!collC) return;
    const duplicate = this.ownedDefCount(roll.kind, roll.defId) > 0;
    let item: OwnedRewardView;
    if (roll.kind === 'tile') {
      const def = collC.tileRewards[roll.defId];
      const id = this.nextId(this.coll.tiles, 'ti');
      this.coll.tiles.push({ id, defId: roll.defId, type: def.tile, rarity: roll.rarity, starter: false, placed: null });
      item = { id, kind: 'tile', label: def.label, nameKey: tileRewardNameKey(roll.defId), rarity: roll.rarity, definition: roll.defId, tileType: def.tile, exchangeable: false };
    } else if (roll.kind === 'object') {
      const def = collC.objectRewards[roll.defId];
      const id = this.nextId(this.coll.objects, 'oi');
      this.coll.objects.push({ id, defId: roll.defId, object: def.object, variant: def.variant, rarity: roll.rarity, placedAt: null });
      item = { id, kind: 'object', label: def.label, nameKey: decorRewardNameKey(roll.defId), rarity: roll.rarity, definition: roll.defId, object: def.object, exchangeable: false };
    } else {
      const def = collC.skins[roll.defId];
      if (duplicate) {
        // Style ownership is permanent and shared, so a look you already own converts automatically (Stardust with machines, else dew).
        const owned = this.coll.skins.find((s) => s.defId === roll.defId);
        // A machine draw already settled its duplicate inside the reducer (Stardust and the history record); only the legacy capsule path pays here.
        if (!viaGacha) this.world.ledger.grant(dewFor(collC, roll.rarity));
        item = { id: owned?.id ?? roll.defId, kind: 'skin', label: def.label, nameKey: skinNameKey(roll.defId), rarity: roll.rarity, definition: roll.defId, compatibleWith: def.bodies, exchangeable: false };
      } else {
        const id = this.nextId(this.coll.skins, 'si');
        this.coll.skins.push({ id, defId: roll.defId, rarity: roll.rarity, equippedTo: null });
        item = { id, kind: 'skin', label: def.label, nameKey: skinNameKey(roll.defId), rarity: roll.rarity, definition: roll.defId, compatibleWith: def.bodies, exchangeable: false };
      }
    }
    this.emitEvent({ type: 'reward', item, duplicate, source: viaGacha ? 'gacha' : 'capsule' });
    if (roll.kind === 'tile') this.checkBlueprints(false); // completing a theme's unique tiles discovers its blueprint once
  }

  private rarityWeights(): Record<string, number> {
    const rarities = this.world.content.economy.rarities;
    return Object.fromEntries(Object.entries(rarities).map(([k, r]) => [k, r.weight]));
  }

  // ───────────────────────────────────────────── hatch

  private pickName(): string {
    const c = this.world.content;
    const used = new Set(this.state.creatures.map((x) => x.name));
    return c.economy.hatchNames.find((n) => !used.has(n)) ?? `${c.creature.name} ${this.state.creatures.length + 1}`;
  }

  private nextCreatureId(species: string): string {
    const max = this.state.creatures.reduce((m, x) => Math.max(m, Number(x.id.match(/\d+$/)?.[0] ?? 0) || 0), 0);
    return `${species}-${max + 1}`;
  }

  hatch(slot: number, opId?: string): PlayerResult {
    return this.runCommand('hatch', `hatch:${JSON.stringify([slot])}`, opId, () => this.hatchNow(slot));
  }

  /** Approved variants only; an unmet variant of the rolled rarity first, never a rarity upgrade; otherwise the ordinary roll. */
  private pickVariantFirstNew(species: string, rarity: string, variants: Record<string, { rarity: string }>): string | null {
    const met = new Set(this.state.creatures.filter((x) => x.species === species).map((x) => x.variant));
    for (const e of this.state.incubator.eggs) if (e.fixed?.species === species) met.add(e.fixed.variant);
    const unmet = Object.keys(variants).filter((id) => variants[id].rarity === rarity && !met.has(id));
    return unmet.length ? this.rng.pick(unmet) : rollColorStrict(variants, rarity, this.rng, () => true);
  }

  private hatchNow(slot: number): PlayerResult {
    const c = this.world.content;
    const st = this.state;
    const egg = st.incubator.eggs.find((e) => e.slot === slot);
    if (!egg) return { ok: false, reason: 'unknown' };
    if (!this.optionalIncubation() && this.nowFn() - egg.boughtAt < egg.hatchMs) return { ok: false, reason: 'busy' }; // no forced wait in optional-incubation trials; held eggs still never auto-hatch
    let rolled: { species: string; rarity: string };
    let variants: Record<string, { rarity: string; approval?: string }>;
    let variant: string | null;
    if (egg.fixed) {
      // A Creature Egg machine egg: the outcome was drawn (and recorded) at purchase, so hatching only reveals it.
      const def = Object.hasOwn(c.families.families, egg.fixed.species) ? c.families.families[egg.fixed.species]?.variants?.[egg.fixed.variant] : undefined;
      if (!def) return { ok: false, reason: 'unknown' };
      rolled = { species: egg.fixed.species, rarity: def.rarity };
      variants = { [egg.fixed.variant]: def };
      variant = egg.fixed.variant;
    } else {
      const intro = c.economy.onboarding.firstCreature;
      const welcomeEgg = !!intro && st.onboarding === 'hatching' && egg.eggId === c.economy.onboarding.firstEgg && st.creatures.length === 0;
      const roll = welcomeEgg ? { species: intro.species, rarity: intro.rarity } : rollEgg(c.economy, egg.eggId, this.rng);
      if (!roll) return { ok: false, reason: 'unknown' }; // the egg's definition vanished with a content edit
      rolled = roll;
      // Paid pools are FAIL-CLOSED: only native variants explicitly marked human-approved may hatch. A provisional-only
      // family (e.g. Grubbin today) yields no eligible art; the ready egg stays intact rather than becoming unapproved art.
      variants = this.approvedVariantsFor(rolled.species);
      if (!Object.keys(variants).length) return { ok: false, reason: 'locked' };
      // First-new-variant protection (approved E10): within the rolled rarity, a variant the player has not met yet comes first.
      // No rarity is ever upgraded for it; with nothing unmet in that rarity the ordinary roll applies.
      variant = this.pickVariantFirstNew(rolled.species, rolled.rarity, variants);
    }
    if (!variant) return { ok: false, reason: 'locked' };
    const firstOfKind = !st.creatures.some((x) => x.species === rolled.species && x.variant === variant);
    // hatching always succeeds; a full roster simply greets an inactive critter
    const active = this.activeCount() < this.maxActive();
    const sc: SavedCreature = {
      id: this.nextCreatureId(rolled.species),
      species: rolled.species,
      variant,
      rarity: variants[variant]?.rarity ?? rolled.rarity,
      name: this.pickName(),
      spawnTile: c.scene.creatures[0]?.spawnTile ?? c.scene.tiles[0]?.id ?? '',
      isNew: true,
      active,
      skinId: null,
    };
    st.incubator.eggs = st.incubator.eggs.filter((e) => e !== egg);
    this.readySlots.delete(slot);
    st.creatures.push(sc);
    if (this.journal) this.journalOutcome(applyHatch(this.journalState(), this.journal, { creatureId: sc.id, name: sc.name, at: this.nowFn() }), sc.name);
    this.world.rebuildCreatures();
    const entry: CreatureEntry = {
      id: sc.id,
      species: sc.species,
      variant: sc.variant,
      rarity: sc.rarity,
      name: sc.name,
      ratePerMinute: active && this.isEarningId(sc.id)
        ? this.world.ledger.rateOf({ basePerMinute: c.creature.economy.basePointsPerMinute, rarity: sc.rarity, joy: 0, sleeping: false })
        : 0,
      isNew: true,
      active,
      earning: active && this.isEarningId(sc.id),
      skinId: null,
      exchangeable: false,
    };
    this.emitEvent({
      type: 'hatched',
      creature: entry,
      firstOfKind,
      rarityRank: c.economy.rarities[sc.rarity]?.order ?? 0,
    });
    if (st.onboarding === 'hatching') {
      st.onboarding = 'meet';
      this.emitEvent({ type: 'onboarding', step: 'meet' });
    }
    this.changed();
    return { ok: true };
  }

  // ───────────────────────────────────────────── roster: names, activation, skins, exchange

  rename(creatureId: string, name: string): void {
    const sc = this.state.creatures.find((x) => x.id === creatureId);
    if (!sc) return;
    const clean = name.trim().slice(0, NAME_MAX);
    if (clean) sc.name = clean;
    this.changed();
  }

  ackNew(creatureId: string): void {
    const sc = this.state.creatures.find((x) => x.id === creatureId);
    if (sc?.isNew) {
      sc.isNew = false;
      this.changed();
    }
  }

  /** Only active creatures occupy a world slot; activating is capped by the owned capacity tier. */
  setActive(id: string, active: boolean): PlayerResult {
    return this.runCommand('setActive', `setActive:${JSON.stringify([id, active])}`, undefined, () => this.setActiveNow(id, active));
  }

  private setActiveNow(id: string, active: boolean): PlayerResult {
    const sc = this.state.creatures.find((x) => x.id === id);
    if (!sc) return { ok: false, reason: 'unknown' };
    if ((sc.active ?? true) === active) return { ok: true };
    if (active && this.activeCount() >= this.maxActive()) return { ok: false, reason: 'full' };
    sc.active = active;
    this.world.rebuildCreatures();
    this.changed();
    return { ok: true };
  }

  /** Dress a creature with an owned skin instance (null undresses). An incompatible skin is `blocked`. */
  equipSkin(creatureId: string, skinId: string | null): PlayerResult {
    return this.runCommand('equipSkin', `equipSkin:${JSON.stringify([creatureId, skinId])}`, undefined, () => this.equipSkinNow(creatureId, skinId));
  }

  private equipSkinNow(creatureId: string, skinId: string | null): PlayerResult {
    const st = this.state;
    const sc = st.creatures.find((x) => x.id === creatureId);
    if (!sc) return { ok: false, reason: 'unknown' };
    if (skinId === null) {
      if (!sc.skinId) return { ok: true };
      sc.skinId = null;
    } else {
      const skin = this.coll.skins.find((s) => s.id === skinId);
      const def = skin && this.catalog?.skins[skin.defId];
      if (!skin || !def) return { ok: false, reason: 'unknown' };
      if (!skinFitsCreature(def, sc.species)) return { ok: false, reason: 'blocked' };
      // Style ownership is permanent and shared: any number of compatible friends may wear the same look at once.
      sc.skinId = skinId;
    }
    this.world.updateCreaturePresentation?.(creatureId);
    this.changed();
    return { ok: true };
  }

  /**
   * Exchange a surplus duplicate for dew: a creature (inactive, and never the last of its kind), or
   * an unplaced/unequipped tile, object or skin instance that owns a twin. Starters and shop tiles
   * are not exchangeable; ownership of anything else is never destroyed by another action.
   */
  exchange(id: string, opId?: string): PlayerResult {
    return this.runCommand('exchange', `exchange:${JSON.stringify([id])}`, opId, () => this.exchangeNow(id));
  }

  private exchangeNow(id: string): PlayerResult {
    const st = this.state;
    const collC = this.catalog;
    const sc = st.creatures.find((x) => x.id === id);
    const pay = (rarity: string): void => {
      if (this.gachaConfig) this.state.gacha = creditStardust(this.state.gacha, spareStardust(this.gachaConfig.policy, rarity)); // recycling feeds Stardust
      else if (collC) this.world.ledger.grant(dewFor(collC, rarity));
    };
    if (sc) return { ok: false, reason: 'locked' }; // Game Bible: a hatched creature is never recycled (only an unhatched spare egg may be traded)
    const t = this.coll.tiles.find((x) => x.id === id);
    if (t) {
      if (!collC || t.placed || this.tileHasAttachedObjects(t.id) || !collC.tileRewards[t.defId]) return { ok: false, reason: 'locked' };
      if (this.ownedDefCount('tile', t.defId) < 2) return { ok: false, reason: 'locked' }; // never the last of a definition
      this.coll.tiles = this.coll.tiles.filter((x) => x !== t);
      pay(t.rarity);
      this.changed();
      return { ok: true };
    }
    const o = this.coll.objects.find((x) => x.id === id);
    if (o) {
      if (!collC || o.placedAt || !collC.objectRewards[o.defId]) return { ok: false, reason: 'locked' };
      if (this.ownedDefCount('object', o.defId) < 2) return { ok: false, reason: 'locked' };
      this.coll.objects = this.coll.objects.filter((x) => x !== o);
      pay(o.rarity);
      this.changed();
      return { ok: true };
    }
    const s = this.coll.skins.find((x) => x.id === id);
    if (s) {
      if (!collC || this.skinWorn(s.id) || !collC.skins[s.defId]) return { ok: false, reason: 'locked' };
      if (this.ownedDefCount('skin', s.defId) < 2) return { ok: false, reason: 'locked' };
      this.coll.skins = this.coll.skins.filter((x) => x !== s);
      pay(s.rarity);
      this.changed();
      return { ok: true };
    }
    return { ok: false, reason: 'unknown' };
  }

  // ───────────────────────────────────────────── habitat: tile instances

  placementCells(id: string): { col: number; row: number }[] {
    const t = this.coll.tiles.find((x) => x.id === id);
    if (!t || t.placed) return [];
    if (this.placedCount() >= this.unlockedLand()) return []; // every owned land slot is occupied
    const unlocked = new Set(unlockedLandSlots(this.land, this.coll.tier).map((s) => `${s.col},${s.row}`));
    // Existing construction/connectivity rule: a new tile must touch the current board. Ownership alone never expands
    // it; the adjacency candidate must also be an empty slot in land the player actually owns.
    return placementCells(this.gridTiles()).filter((cell) => unlocked.has(`${cell.col},${cell.row}`));
  }

  placeTile(id: string, col: number, row: number): PlayerResult {
    return this.runCommand('placeTile', `placeTile:${JSON.stringify([id, col, row])}`, undefined, () => this.placeTileNow(id, col, row));
  }

  private placeTileNow(id: string, col: number, row: number): PlayerResult {
    const c = this.world.content;
    const t = this.coll.tiles.find((x) => x.id === id);
    if (!t) return { ok: false, reason: 'unknown' };
    if (t.placed) return { ok: false, reason: 'locked' }; // pick it up first
    if (this.placedCount() >= this.unlockedLand()) return { ok: false, reason: 'full' };
    if (!isUnlockedLandSlot(this.land, this.coll.tier, col, row)) return { ok: false, reason: 'blocked' }; // locked land / outside the owned world
    const grid = this.gridTiles();
    if (!placementCells(grid).some((cell) => cell.col === col && cell.row === row)) return { ok: false, reason: 'blocked' };
    const std = c.standards.tile;
    const level = placementLevel(grid, col, row, std.minLevel, std.maxLevel);
    t.placed = { col, row, level };
    const verdict = this.hostAccepts();
    if (!verdict.ok) {
      t.placed = null;
      return verdict;
    }
    this.applyScene();
    this.emitEvent({ type: 'tile-placed', tileId: id });
    if (this.progression && this.journal) {
      const plots = this.legacyPlotCount();
      if (plots > 0) this.journalOutcome(raiseCounter(this.journalState(), this.journal, 'plots', plots, this.nowFn(), { floor: 1, text: `A new plot is complete — your garden now has ${plots}.`, message: { key: JOURNAL_MESSAGE_PLOT_KEY, params: { plots } } }), '');
    }
    this.changed();
    return { ok: true };
  }

  /**
   * Atomically replace one currently placed tile with an owned inventory tile in the SAME land slot. No fee, no land
   * change, no occupied-count change and therefore no momentary capacity loss or monster recall. The existing tile
   * returns to inventory (never deleted); incompatible replacement art is rejected by the host before any mutation shows.
   */
  replaceTile(placedTileId: string, replacementTileId: string): PlayerResult {
    return this.runCommand('replaceTile', `replaceTile:${JSON.stringify([placedTileId, replacementTileId])}`, undefined, () => this.replaceTileNow(placedTileId, replacementTileId));
  }

  replaceTileAt(col: number, row: number, replacementTileId: string): PlayerResult {
    return this.runCommand('replaceTileAt', `replaceTileAt:${JSON.stringify([col, row, replacementTileId])}`, undefined, () => {
      const target = this.coll.tiles.find((t) => t.placed && t.placed.col === col && t.placed.row === row);
      if (!target) return { ok: false, reason: 'unknown' } as PlayerResult;
      return this.replaceTileNow(target.id, replacementTileId);
    });
  }

  private replaceTileNow(placedTileId: string, replacementTileId: string): PlayerResult {
    const target = this.coll.tiles.find((t) => t.id === placedTileId);
    if (!target) return { ok: false, reason: 'unknown' };
    if (!target.placed) return { ok: false, reason: 'unknown' };
    const replacement = this.coll.tiles.find((t) => t.id === replacementTileId);
    if (!replacement) return { ok: false, reason: 'unknown' };
    if (replacement.id === target.id) return { ok: false, reason: 'owned' }; // already the tile in that slot
    if (replacement.placed) return { ok: false, reason: 'locked' }; // replacement must come from owned inventory
    const slot = { ...target.placed };
    if (!isUnlockedLandSlot(this.land, this.coll.tier, slot.col, slot.row)) return { ok: false, reason: 'blocked' };
    // A land slot contains at most one tile, and the existing board already owns this coordinate.
    const liar = this.gridTiles().find((g) => g.x === slot.col && g.z === slot.row && g.id !== target.id);
    if (liar) return { ok: false, reason: 'blocked' };
    target.placed = null;
    replacement.placed = { col: slot.col, row: slot.row, level: slot.level };
    const verdict = this.hostAccepts();
    if (!verdict.ok) {
      target.placed = slot;
      replacement.placed = null;
      return verdict;
    }
    this.applyScene();
    this.emitEvent({ type: 'tile-replaced', fromTileId: target.id, toTileId: replacement.id, col: slot.col, row: slot.row });
    this.changed();
    return { ok: true };
  }

  pickUpTile(id: string): PlayerResult {
    return this.runCommand('pickUpTile', `pickUpTile:${JSON.stringify([id])}`, undefined, () => this.pickUpTileNow(id));
  }

  removeTile(id: string): PlayerResult {
    return this.pickUpTile(id);
  }

  removalImpact(tileId: string): { placedBefore: number; placedAfter: number; capacityBefore: number; capacityAfter: number; activeBefore: number; monstersToRecall: number } {
    const t = this.coll.tiles.find((x) => x.id === tileId);
    const placedBefore = this.placedCount();
    const placedAfter = t?.placed ? placedBefore - 1 : placedBefore;
    const capacityBefore = maxActiveMonsters(placedBefore, this.land.capacityRule);
    const capacityAfter = maxActiveMonsters(placedAfter, this.land.capacityRule);
    const activeBefore = this.activeCount();
    return { placedBefore, placedAfter, capacityBefore, capacityAfter, activeBefore, monstersToRecall: Math.max(0, activeBefore - capacityAfter) };
  }

  private pickUpTileNow(id: string): PlayerResult {
    const t = this.coll.tiles.find((x) => x.id === id);
    if (!t || !t.placed) return { ok: false, reason: 'unknown' };
    if (this.placedCount() <= 1) return { ok: false, reason: 'blocked' }; // the board never goes empty
    if (!this.boardConnectedWithout(t)) return { ok: false, reason: 'blocked' }; // and never strands a neighbour
    const was = t.placed;
    t.placed = null;
    const verdict = this.hostAccepts();
    if (!verdict.ok) {
      t.placed = was;
      return verdict;
    }
    this.applyScene();
    this.emitEvent({ type: 'tile-removed', tileId: id });
    // Dynamic, reversible capacity: any monsters beyond the new ceiling are recalled immediately (kept in Collection).
    this.reconcileCapacity();
    this.changed();
    return { ok: true };
  }

  // ───────────────────────────────────────────── objects: instances in prop slots

  /** Every resolved slot in the live scene (single-variant objects included). */
  private allSlots(): { slotId: string; fill: SlotFillT; variant: string }[] {
    const c = this.world.content;
    const { tiles } = resolveTiles({ ...c, scene: this.placementScene() });
    const { slots } = resolveSlots({ standards: c.standards, objects: c.objects }, tiles);
    return slots.map((s) => ({ slotId: `${s.tileId}:${s.slotId}`, fill: s.fill, variant: s.variant }));
  }

  /** Parked tiles retain their owned decorations and looks, and render them again when placed. */
  private placementScene(excludeObject?: ObjectInstance) {
    const c = this.world.content;
    return mergeScene(c.scene, this.playerPlacements(), this.state.objectVariants, this.removedStarterIds(),
      this.coll.objects.filter((o) => o !== excludeObject), Object.keys(c.standards.tile.slots));
  }

  private variantSelectable(object: string, variant: string): boolean {
    const eco = this.world.content.economy;
    const paid = eco.objectVariants.some((v) => v.object === object && v.variant === variant);
    return !paid || this.state.unlocks.includes(`object:${object}:${variant}`);
  }

  slots(objectId?: string): { slotId: string; object: string; variant: string; options: string[] }[] {
    const c = this.world.content;
    const out: { slotId: string; object: string; variant: string; options: string[] }[] = [];
    for (const s of this.allSlots()) {
      if (objectId && s.fill.object !== objectId) continue;
      const def = c.objects.objects[s.fill.object];
      if (!def) continue;
      const options = Object.keys(def.variants).filter((v) => this.variantSelectable(s.fill.object, v));
      if (!options.length) continue;
      out.push({ slotId: s.slotId, object: s.fill.object, variant: s.variant, options });
    }
    if (objectId && c.objects.objects[objectId]) {
      const def = c.objects.objects[objectId];
      const profile = deriveSpatialProfile(c, objectId);
      const { tiles } = resolveTiles({ ...c, scene: this.placementScene() });
      const resolved = resolveSlots(c, tiles).slots;
      const layout = buildPhysicalLayout(c, tiles, resolved);
      const options = Object.keys(def.variants).filter((v) => this.variantSelectable(objectId, v));
      for (const tile of tiles) for (const [key, anchor] of Object.entries(c.standards.tile.slots)) {
        if (tile.placement.slots[key]) continue;
        const [x, z] = rotateLocal(anchor[0], anchor[1], tile.placement.rot);
        const surface = layout.sample(tile.origin[0] + x, tile.origin[2] + z);
        if (!surface) continue;
        const kind = tile.frozenLake && surface.water ? 'ice' : surface.water ? 'water' : /ice/.test(surface.id) ? 'ice' : /sand/.test(surface.id) ? 'sand' : /snow/.test(surface.id) ? 'snow' : tile.level > 0 ? 'raised' : 'ground';
        if (!profile.surfaces.includes('any') && !profile.surfaces.includes(kind)) continue;
        out.push({ slotId: `${tile.id}:${key}`, object: objectId, variant: def.defaultVariant, options });
      }
    }
    return out;
  }

  setObjectVariant(slotId: string, variant: string): PlayerResult {
    return this.runCommand('setObjectVariant', `setObjectVariant:${JSON.stringify([slotId, variant])}`, undefined, () => this.setObjectVariantNow(slotId, variant));
  }

  private setObjectVariantNow(slotId: string, variant: string): PlayerResult {
    const st = this.state;
    const s = this.slots().find((x) => x.slotId === slotId);
    if (!s) return { ok: false, reason: 'unknown' };
    if (this.coll.objects.some((o) => o.placedAt === slotId)) return { ok: false, reason: 'blocked' }; // an instance owns this slot: move it first
    if (!s.options.includes(variant)) return { ok: false, reason: 'blocked' };
    const prevVariant = st.objectVariants[slotId];
    st.objectVariants[slotId] = variant;
    const verdict = this.hostAccepts();
    if (!verdict.ok) {
      if (prevVariant === undefined) delete st.objectVariants[slotId];
      else st.objectVariants[slotId] = prevVariant;
      return verdict;
    }
    this.applyScene();
    this.changed();
    return { ok: true };
  }

  /**
   * Put one owned object instance into a compatible prop slot (null returns it to inventory).
   * Empty slots and matching authored objects are available. An owned instance cannot displace another.
   */
  placeObject(id: string, slotId: string | null): PlayerResult {
    return this.runCommand('placeObject', `placeObject:${JSON.stringify([id, slotId])}`, undefined, () => this.placeObjectNow(id, slotId));
  }

  private placeObjectNow(id: string, slotId: string | null): PlayerResult {
    const o = this.coll.objects.find((x) => x.id === id);
    if (!o) return { ok: false, reason: 'unknown' };
    if (slotId === null) {
      if (!o.placedAt) return { ok: true };
      const was = o.placedAt;
      o.placedAt = null;
      const verdict = this.hostAccepts();
      if (!verdict.ok) {
        o.placedAt = was;
        return verdict;
      }
      this.applyScene();
      this.changed();
      return { ok: true };
    }
    if (o.placedAt === slotId) return { ok: true };
    if (this.coll.objects.some((x) => x.placedAt === slotId)) return { ok: false, reason: 'blocked' };
    const c = this.world.content;
    const split = slotId.lastIndexOf(':');
    const tileId = slotId.slice(0, split), slot = slotId.slice(split + 1);
    const scene = this.placementScene(o);
    const tile = scene.tiles.find((t) => t.id === tileId);
    if (split < 1 || !tile || !c.standards.tile.slots[slot] || !c.objects.objects[o.object]) return { ok: false, reason: 'blocked' };
    const fill = tile.slots[slot];
    if (fill && fill.object !== o.object) return { ok: false, reason: 'blocked' };
    if (!fill && validatePlacement({ ...c, scene }, { tileId, slot, object: o.object, variant: o.variant }).counts.error) return { ok: false, reason: 'blocked' };
    const oldSlot = o.placedAt;
    o.placedAt = slotId;
    const verdict = this.hostAccepts();
    if (!verdict.ok) {
      o.placedAt = oldSlot;
      return verdict;
    }
    this.applyScene();
    this.changed();
    return { ok: true };
  }

  // ───────────────────────────────────────────── settings & reset

  setSetting<K extends keyof PlayerSettings>(key: K, value: PlayerSettings[K]): void {
    const st = this.state;
    if (key === 'quality') st.settings.quality = value as PlayerSettings['quality'];
    else if (key === 'sound') st.settings.sound = value as boolean;
    else if (key === 'clickThrough') st.settings.clickThrough = value as boolean;
    else if (key === 'alwaysOnTop') st.settings.alwaysOnTop = value as boolean;
    else if (key === 'frameCap') st.settings.frameCap = value as PlayerSettings['frameCap'];
    else if (key === 'autoSnapshots') { if (value === true) st.autoSnapshots = true; else delete st.autoSnapshots; }
    else if (key === 'presentation') {
      if (value === 'companion') { st.presentation = 'companion'; this.world.setPresentation?.('companion'); }
      else { delete st.presentation; this.world.setPresentation?.('diorama'); }
    }
    if (key === 'quality') this.world.setQuality(QUALITY_TIER[value as PlayerSettings['quality']]);
    this.changed();
  }

  resetProgress(): void {
    const st = this.state as unknown as Record<string, unknown>;
    const settings = this.state.settings;
    for (const k of Object.keys(st)) delete st[k];
    Object.assign(st, ensureCollection(newSave(this.nowFn()), { sceneTiles: this.world.content.scene.tiles }), { settings });
    this.readySlots.clear();
    this.offlineReport = null;
    this.lastPoints = 0;
    this.applyScene();
    this.world.rebuildCreatures();
    this.changed();
  }

  // ───────────────────────────────────────────── offline & frame tick

  /** Stage the catch-up report (desktop boot) so the overlay can show it once. */
  noteOffline(points: number, seconds: number): void {
    this.offlineReport = { points, seconds };
    const rules = this.journal;
    if (rules && points > 0 && seconds >= 60) {
      // Honest text memory of what the reconciliation really simulated: the time away and the friends who were earning.
      const friends = this.celebrationGuests().map((c) => c.name);
      this.journalOutcome(applyOffline(this.journalState(), rules, { at: this.nowFn(), seconds, points, friends }), '');
    }
    this.changed();
  }

  ackOffline(): void {
    this.offlineReport = null;
    this.changed();
  }

  /** Called by the world once per frame: egg readiness events and point deltas. */
  tick(): void {
    const st = this.state;
    const now = this.nowFn();
    // capacity guard: a content reload or a lowered capacity can never leave extra friends awake in the world
    if (now - this.capacityCheckAt >= 1000 || now < this.capacityCheckAt) { this.capacityCheckAt = now; this.reconcileCapacity(); }
    this.celebrateTick();
    this.journalTick(now);
    this.gardenTick(Math.min(5, Math.max(0, (now - this.lastGardenTick) / 1000)));
    this.lastGardenTick = now;
    const optional = this.optionalIncubation();
    for (const e of st.incubator.eggs) {
      if (!this.readySlots.has(e.slot) && (optional || now - e.boughtAt >= e.hatchMs)) {
        this.readySlots.add(e.slot);
        this.emitEvent({ type: 'egg-ready', slot: e.slot });
      }
    }
    const points = Math.floor(st.points);
    if (points !== this.lastPoints) {
      const delta = points - this.lastPoints;
      this.lastPoints = points;
      this.emitEvent({ type: 'points', points, delta });
    }
  }

  // ───────────────────────────────────────────── view

  private tileLabel(t: TileInstance): string {
    const c = this.world.content;
    if (t.defId.startsWith('starter:')) return c.tiles.types[t.type]?.label ?? t.type;
    if (t.defId.startsWith('shop:')) return c.economy.tileUnlocks.find((u) => u.id === t.defId.slice(5))?.label ?? t.id;
    return this.catalog?.tileRewards[t.defId]?.label ?? t.id;
  }

  /** Catalog key for an owned tile: starter slabs use `tile.<type>.name`, shop tiles `tile_unlock.<id>.name`, capsule rewards `tile_reward.<defId>.name`. */
  private tileNameKey(t: TileInstance): string {
    const c = this.world.content;
    if (t.defId.startsWith('starter:')) return tileTypeNameKey(t.type);
    if (t.defId.startsWith('shop:')) {
      const u = c.economy.tileUnlocks.find((x) => x.id === t.defId.slice(5));
      return u ? tileUnlockNameKey(u.id) : tileTypeNameKey(t.type);
    }
    return Object.hasOwn(c.collection.tileRewards, t.defId) ? tileRewardNameKey(t.defId) : tileTypeNameKey(t.type);
  }

  view(): PlayerView {
    const c = this.world.content;
    const eco = c.economy;
    const st = this.state;
    const collC = this.catalog;
    const points = Math.floor(st.points);
    const earners = new Set(this.earningIds());
    const creatures: CreatureEntry[] = st.creatures.map((sc) => {
      const active = sc.active !== false;
      const earning = active && earners.has(sc.id);
      return {
        id: sc.id,
        species: sc.species,
        variant: sc.variant,
        speciesNameKey: creatureNameKey(sc.species),
        variantSlug: creatureVariantSlug(c.families, sc.species, sc.variant),
        variantNameKey: creatureVariantKey(c.families, sc.species, sc.variant),
        rarity: sc.rarity,
        name: sc.name,
        ratePerMinute: earning
          ? this.world.ledger.rateOf({ basePerMinute: c.creature.economy.basePointsPerMinute, rarity: sc.rarity, joy: 0, sleeping: false })
          : 0,
        isNew: !!sc.isNew,
        active,
        earning,
        skinId: sc.skinId ?? null,
        ...(this.journal ? { bond: this.bondOf(sc.id) } : {}),
        exchangeable: false, // hatched creatures are never recycled
      };
    });
    const ratePerMinute = creatures.reduce((s, x) => s + (x.earning ? x.ratePerMinute : 0), 0);
    const familyVariants = Object.entries(c.families.families).flatMap(([species, fam]) =>
      Object.entries(fam.variants ?? {}).map(([variant, def]) => ({ species, variant, def })),
    );
    const collection: CollectionSlot[] = familyVariants.length
      ? familyVariants.map(({ species, variant, def }) => {
          const count = st.creatures.filter((x) => x.species === species && x.variant === variant).length;
          const slug = def.slug ?? variant;
          return { species, variant, rarity: def.rarity, label: def.label, slug, nameKey: creatureVariantNameKey(species, slug), approval: def.approval, discovered: count > 0, count };
        })
      : Object.entries(c.creature.variants).map(([variant, def]) => {
          const count = st.creatures.filter((x) => x.species === c.creature.species && x.variant === variant).length;
          return { species: c.creature.species, variant, rarity: def.rarity, label: def.label, slug: variant, nameKey: creatureVariantNameKey(c.creature.species, variant), discovered: count > 0, count };
        });
    const shop: ShopItem[] = [];
    for (const [eggId, def] of (this.retireLegacy ? [] : Object.entries(eco.eggs))) {
      const full = this.freeSlot() < 0;
      const available = this.eggAvailable(eggId);
      const weights = Object.keys(def.rarityWeights).length ? def.rarityWeights : this.rarityWeights();
      shop.push({
        key: `egg:${eggId}`,
        kind: 'egg',
        odds: available ? oddsPercent(weights) : undefined,
        label: def.label,
        labelMessage: { key: eggNameKey(eggId) },
        description: 'Shakes gently. Something small is inside.',
        descriptionMessage: { key: SHOP_EGG_DESCRIPTION_KEY },
        cost: def.cost,
        affordable: points >= def.cost,
        owned: false,
        locked: !available || full,
        lockedReason: !available ? 'Not available just yet' : full ? 'The incubator is full' : undefined,
        ...(!available || full ? { lockedReasonMessage: { key: !available ? SHOP_EGG_LOCKED_UNAVAILABLE_KEY : SHOP_EGG_LOCKED_INCUBATOR_FULL_KEY } } : {}),
      });
    }
    if (st.incubator.slots < eco.incubator.maxSlots) {
      shop.push({
        key: 'incubator:slot',
        kind: 'egg',
        label: 'Incubator slot',
        labelMessage: { key: SHOP_INCUBATOR_LABEL_KEY },
        description: `One more egg at a time, up to ${eco.incubator.maxSlots}.`,
        descriptionMessage: { key: SHOP_INCUBATOR_DESCRIPTION_KEY, params: { maxSlots: eco.incubator.maxSlots } },
        cost: eco.incubator.slotCost,
        affordable: points >= eco.incubator.slotCost,
        owned: false,
        locked: false,
      });
    }
    if (collC) {
      if (!this.retireLegacy) for (const kind of ['habitat', 'style'] as const) {
        const def = collC.capsules[kind];
        const available = capsuleAvailable(c, kind);
        shop.push({
          key: `capsule:${kind}`,
          kind,
          odds: available ? oddsPercent(capsuleOdds(collC, kind)) : undefined,
          label: def.label ?? (kind === 'habitat' ? 'Habitat capsule' : 'Style capsule'),
          labelMessage: { key: capsuleNameKey(kind) },
          description: kind === 'habitat' ? 'One tile or decoration.' : 'One collectible creature look.',
          descriptionMessage: { key: shopCapsuleDescriptionKey(kind) },
          cost: def.cost,
          affordable: points >= def.cost,
          owned: false,
          locked: !available,
          lockedReason: !available ? 'Not on sale yet — new treasures are on the way' : undefined,
          ...(!available ? { lockedReasonMessage: { key: SHOP_CAPSULE_LOCKED_KEY } } : {}),
        });
      }
    }
    // Existing approved world-expansion progression: the next tier unlocks land slots only. There is deliberately no
    // separately purchasable monster-slot offer; monster capacity comes only from currently placed tiles.
    const landOffer = nextLandOffer(this.land, this.coll.tier, points);
    if (landOffer) {
      const tierCopy = { slots: landOffer.slotsAdded, unlocked: landOffer.unlockedAfter, cost: landOffer.cost };
      shop.push({
        key: landOffer.key,
        kind: 'capacity',
        label: 'Expand Land',
        labelMessage: { key: SHOP_CAPACITY_LABEL_KEY },
        description: `Unlock ${tierCopy.slots} more land slots (${tierCopy.unlocked} total) for ${tierCopy.cost} dew. Land only — tiles and monster capacity are separate.`,
        descriptionMessage: { key: SHOP_CAPACITY_DESCRIPTION_KEY, params: { slots: tierCopy.slots, unlocked: tierCopy.unlocked, cost: tierCopy.cost } },
        cost: landOffer.cost,
        affordable: landOffer.affordable,
        owned: false,
        locked: false,
      });
    }
    for (const u of eco.tileUnlocks) {
      const owned = this.coll.tiles.some((t) => t.defId === `shop:${u.id}`);
      shop.push({
        key: `tile:${u.id}`,
        kind: 'tile',
        label: u.label,
        labelMessage: { key: tileUnlockNameKey(u.id) },
        description: 'Adds one tile to your inventory. It does not unlock land or add monster capacity.',
        descriptionMessage: { key: SHOP_TILE_DESCRIPTION_KEY },
        cost: u.cost,
        affordable: points >= u.cost,
        owned,
        locked: false,
      });
    }
    for (const v of eco.objectVariants) {
      const key = `object:${v.object}:${v.variant}`;
      const def = c.objects.objects[v.object];
      const label = def?.label ?? v.object;
      const variantLabel = def?.variants[v.variant]?.label ?? v.variant;
      shop.push({
        key,
        kind: 'object',
        label: `${label} — ${variantLabel}`,
        labelMessage: { key: shopObjectLabelKey(v.object, v.variant) },
        description: 'A new look for a thing that is already there.',
        descriptionMessage: { key: SHOP_OBJECT_DESCRIPTION_KEY },
        cost: v.cost,
        affordable: points >= v.cost,
        owned: st.unlocks.includes(key),
        locked: false,
      });
    }
    for (const sc of st.creatures) {
      if (!this.colorRerollAvailable(sc.species)) continue; // never advertise a reroll that cannot deliver approved art
      const cost = st.recolored?.includes(sc.id) ? eco.colorGacha.rerollCost : eco.colorGacha.cost;
      shop.push({
        key: `color:${sc.id}`,
        kind: 'color',
        label: `New colour for ${sc.name}`,
        labelMessage: { key: SHOP_COLOR_LABEL_KEY, params: { name: sc.name } },
        description: 'A fresh coat, same dear face.',
        descriptionMessage: { key: SHOP_COLOR_DESCRIPTION_KEY },
        cost,
        affordable: points >= cost,
        owned: false,
        locked: false,
      });
    }
    const inventory: OwnedRewardView[] = [];
    for (const t of this.coll.tiles)
      inventory.push({
        id: t.id,
        kind: 'tile',
        label: this.tileLabel(t),
        nameKey: this.tileNameKey(t),
        rarity: t.rarity,
        definition: t.defId,
        tileType: t.type,
        placed: !!t.placed,
        exchangeable: !t.placed && !t.starter && !this.tileHasAttachedObjects(t.id) && !!collC?.tileRewards[t.defId] && isAcquirable(collC.tileRewards[t.defId].status) && this.ownedDefCount('tile', t.defId) >= 2,
      });
    for (const o of this.coll.objects) {
      const item: OwnedRewardView = {
        id: o.id,
        kind: 'object',
        label: collC?.objectRewards[o.defId]?.label ?? o.defId,
        nameKey: collC?.objectRewards[o.defId] ? decorRewardNameKey(o.defId) : objectNameKey(o.object),
        rarity: o.rarity,
        definition: o.defId,
        object: o.object,
        exchangeable: !o.placedAt && !!collC?.objectRewards[o.defId] && this.ownedDefCount('object', o.defId) >= 2,
      };
      if (o.placedAt) item.placedAt = o.placedAt;
      inventory.push(item);
    }
    for (const s of this.coll.skins) {
      const def = collC?.skins[s.defId];
      const item: OwnedRewardView = {
        id: s.id,
        kind: 'skin',
        label: def?.label ?? s.defId,
        ...(def ? { nameKey: skinNameKey(s.defId) } : {}),
        rarity: s.rarity,
        definition: s.defId,
        exchangeable: !this.skinWorn(s.id) && !!def && this.ownedDefCount('skin', s.defId) >= 2,
      };
      if (def?.bodies.length) item.compatibleWith = def.bodies;
      const wornBy = st.creatures.filter((c) => c.skinId === s.id).map((c) => c.id);
      if (wornBy.length) item.wornBy = wornBy;
      inventory.push(item);
    }
    const placedTiles = this.coll.tiles
      .filter((t) => t.placed)
      .map((t) => ({ id: t.id, label: this.tileLabel(t), nameKey: this.tileNameKey(t), col: t.placed!.col, row: t.placed!.row }));
    const unplacedTiles = this.coll.tiles
      .filter((t) => !t.placed)
      .map((t) => ({ id: t.id, label: this.tileLabel(t), nameKey: this.tileNameKey(t), type: t.type }));
    return {
      ...(this.journal ? { journal: this.journalView() } : {}),
      points,
      ratePerMinute,
      lifetime: Math.floor(st.lifetime),
      onboarding: st.onboarding,
      eggs: this.eggViews(),
      incubatorSlots: st.incubator.slots,
      creatures,
      collection,
      inventory,
      capacity: this.capacityView(earners.size),
      shop,
      placedTiles,
      unplacedTiles,
      offline: this.offlineReport,
      settings: {
        quality: st.settings.quality ?? 'balanced',
        frameCap: st.settings.frameCap ?? 'auto',
        sound: st.settings.sound,
        clickThrough: st.settings.clickThrough,
        alwaysOnTop: st.settings.alwaysOnTop,
        autoSnapshots: st.autoSnapshots === true,
        presentation: st.presentation === 'companion' ? 'companion' : 'diorama',
      },
      version: String(st.version),
      ...(this.gacha ? { gacha: this.gachaView() } : {}),
      ...(this.celebrationRules ? { celebrations: this.celebrationViews() } : {}),
    };
  }
}
