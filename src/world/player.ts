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
import type { Content, SlotFillT, TilePlacementT } from '../core/schema.ts';
import { approvedVariantFilter, variantPool } from '../core/families.ts';
import type {
  CollectionSlot, CreatureEntry, EggView, OwnedRewardView, PlayerApi, PlayerEvent, PlayerResult,
  PlayerSettings, PlayerView, ShopItem,
} from '../core/playerApi.ts';
import {
  ensureCollection, newSave, rollColor, rollEgg, rollRarity,
  type Ledger, type ObjectInstance, type SaveState, type SavedCreature, type SkinInstance, type TileInstance,
} from '../core/economy.ts';
import { Rng } from '../core/rng.ts';
import { mergeScene, placementCells, placementLevel } from '../core/sceneOps.ts';
import { resolveSlots, resolveTiles } from '../core/tiles.ts';
import {
  capsuleOdds, capacityAt, dewFor, isAcquirable, oddsPercent, rollCapsule, skinFitsCreature,
  type CapsuleRoll,
} from '../core/collection.ts';

const NAME_MAX = 24;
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
}

export interface GamePlayerOptions {
  world: PlayerWorldHost;
  now?: () => number;
  rng?: Rng;
}

export class GamePlayer implements PlayerApi {
  private readonly world: PlayerWorldHost;
  private readonly nowFn: () => number;
  private readonly rng: Rng;
  private readonly listeners = new Set<(e: PlayerEvent) => void>();
  private readySlots = new Set<number>();
  private lastPoints = 0;
  private offlineReport: { points: number; seconds: number } | null = null;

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
    this.applyScene(); // restore the saved overlay; the world rebuilds with it once it is built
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

  /** Capacity is independent of how many rewards are owned. */
  private capacity(): { tiles: number; creatures: number } {
    return capacityAt(this.catalog, this.coll.tier);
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

  private ownedDefCount(kind: 'tile' | 'object' | 'skin', defId: string): number {
    const list = kind === 'tile' ? this.coll.tiles : kind === 'object' ? this.coll.objects : this.coll.skins;
    return list.reduce((n, x) => n + (x.defId === defId ? 1 : 0), 0);
  }

  private emitEvent(e: PlayerEvent): void {
    for (const l of this.listeners) l(e);
  }

  private changed(): void {
    this.emitEvent({ type: 'changed' });
  }

  on(cb: (e: PlayerEvent) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  // ───────────────────────────────────────────── scene overlay (the starter overlay rule)

  /** A starter that sits on its authored cell is rendered by the authored scene itself. */
  private starterOnOrigin(t: TileInstance): boolean {
    const o = t.origin;
    return !!t.placed && !!o && t.placed.col === o.col && t.placed.row === o.row && t.placed.level === o.level;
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

  /** Release every object instance bound to a tile's slots (a pick-up hides them; ownership stays). */
  private releaseObjectsOn(tileId: string): { instance: ObjectInstance; slot: string }[] {
    const released: { instance: ObjectInstance; slot: string }[] = [];
    const prefix = `${tileId}:`;
    for (const o of this.coll.objects)
      if (o.placedAt?.startsWith(prefix)) {
        released.push({ instance: o, slot: o.placedAt });
        o.placedAt = null;
      }
    return released;
  }

  // ───────────────────────────────────────────── onboarding

  advanceOnboarding(): void {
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
        if (slot < 0) return;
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
    }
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

  private eggViews(): EggView[] {
    const eco = this.world.content.economy;
    const now = this.nowFn();
    return this.state.incubator.eggs
      .map((e) => {
        const done = now - e.boughtAt;
        const progress = Math.min(1, Math.max(0, done / e.hatchMs));
        return {
          slot: e.slot,
          eggId: e.eggId,
          label: eco.eggs[e.eggId]?.label ?? e.eggId,
          progress,
          secondsLeft: Math.max(0, (e.hatchMs - done) / 1000),
          ready: progress >= 1,
        };
      })
      .sort((a, b) => a.slot - b.slot);
  }

  // ───────────────────────────────────────────── shop

  buy(key: string): PlayerResult {
    const c = this.world.content;
    const eco = c.economy;
    const st = this.state;
    if (key.startsWith('egg:')) {
      const eggId = key.slice(4);
      const def = eco.eggs[eggId];
      if (!def) return { ok: false, reason: 'unknown' };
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
      const def = collC.capsules[kind];
      if (!this.world.ledger.afford(def.cost)) return { ok: false, reason: 'poor' };
      const roll = rollCapsule(c, kind, this.rng);
      if (!roll.ok) return roll; // a rollable tier with no entry is a content error; nothing is spent
      this.world.ledger.spend(def.cost);
      this.grantReward(roll);
    } else if (key.startsWith('capacity:')) {
      const n = Number(key.slice(9));
      const collC = this.catalog;
      if (!collC || !Number.isInteger(n) || n < 0 || n >= collC.capacities.length) return { ok: false, reason: 'unknown' };
      if (n <= this.coll.tier) return { ok: false, reason: 'owned' };
      if (n !== this.coll.tier + 1) return { ok: false, reason: 'locked' }; // tiers are bought in order
      if (!this.world.ledger.spend(collC.capacities[n].cost)) return { ok: false, reason: 'poor' };
      this.coll.tier = n;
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
      const cost = st.recolored!.includes(id) ? eco.colorGacha.rerollCost : eco.colorGacha.cost;
      if (!this.world.ledger.spend(cost)) return { ok: false, reason: 'poor' };
      const variants = variantPool(c, sc.species);
      const rarity = rollRarity(this.rarityWeights(), this.rng);
      const variant = rollColor(variants, rarity, this.rng, approvedVariantFilter(variants));
      sc.variant = variant;
      sc.rarity = variants[variant]?.rarity ?? sc.rarity;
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
  private grantReward(roll: Extract<CapsuleRoll, { ok: true }>): void {
    const collC = this.catalog;
    if (!collC) return;
    const duplicate = this.ownedDefCount(roll.kind, roll.defId) > 0;
    let item: OwnedRewardView;
    if (roll.kind === 'tile') {
      const def = collC.tileRewards[roll.defId];
      const id = this.nextId(this.coll.tiles, 'ti');
      this.coll.tiles.push({ id, defId: roll.defId, type: def.tile, rarity: roll.rarity, starter: false, placed: null });
      item = { id, kind: 'tile', label: def.label, rarity: roll.rarity, definition: roll.defId, exchangeable: false };
    } else if (roll.kind === 'object') {
      const def = collC.objectRewards[roll.defId];
      const id = this.nextId(this.coll.objects, 'oi');
      this.coll.objects.push({ id, defId: roll.defId, object: def.object, variant: def.variant, rarity: roll.rarity, placedAt: null });
      item = { id, kind: 'object', label: def.label, rarity: roll.rarity, definition: roll.defId, object: def.object, exchangeable: false };
    } else {
      const def = collC.skins[roll.defId];
      const id = this.nextId(this.coll.skins, 'si');
      this.coll.skins.push({ id, defId: roll.defId, rarity: roll.rarity, equippedTo: null });
      item = { id, kind: 'skin', label: def.label, rarity: roll.rarity, definition: roll.defId, compatibleWith: def.bodies, exchangeable: false };
    }
    this.emitEvent({ type: 'reward', item, duplicate });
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

  hatch(slot: number): PlayerResult {
    const c = this.world.content;
    const st = this.state;
    const egg = st.incubator.eggs.find((e) => e.slot === slot);
    if (!egg) return { ok: false, reason: 'unknown' };
    if (this.nowFn() - egg.boughtAt < egg.hatchMs) return { ok: false, reason: 'busy' };
    const rolled = rollEgg(c.economy, egg.eggId, this.rng);
    if (!rolled) return { ok: false, reason: 'unknown' }; // the egg's definition vanished with a content edit
    // The egg pool is species-level content; the native variant pool is single-sourced from families.json. Only the
    // human-approved set can hatch where a family has approvals; a species with none keeps its previous pool
    // (approvedVariantFilter returns undefined, and rollColor ignores a filter that would empty the pool).
    const variants = variantPool(c, rolled.species);
    const variant = rollColor(variants, rolled.rarity, this.rng, approvedVariantFilter(variants));
    const firstOfKind = !st.creatures.some((x) => x.species === rolled.species && x.variant === variant);
    // hatching always succeeds; a full roster simply greets an inactive critter
    const active = this.activeCount() < this.capacity().creatures;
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
    this.world.rebuildCreatures();
    const entry: CreatureEntry = {
      id: sc.id,
      species: sc.species,
      variant: sc.variant,
      rarity: sc.rarity,
      name: sc.name,
      ratePerMinute: active
        ? this.world.ledger.rateOf({ basePerMinute: c.creature.economy.basePointsPerMinute, rarity: sc.rarity, joy: 0, sleeping: false })
        : 0,
      isNew: true,
      active,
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
    const sc = this.state.creatures.find((x) => x.id === id);
    if (!sc) return { ok: false, reason: 'unknown' };
    if ((sc.active ?? true) === active) return { ok: true };
    if (active && this.activeCount() >= this.capacity().creatures) return { ok: false, reason: 'full' };
    sc.active = active;
    this.world.rebuildCreatures();
    this.changed();
    return { ok: true };
  }

  /** Dress a creature with an owned skin instance (null undresses). An incompatible skin is `blocked`. */
  equipSkin(creatureId: string, skinId: string | null): PlayerResult {
    const st = this.state;
    const sc = st.creatures.find((x) => x.id === creatureId);
    if (!sc) return { ok: false, reason: 'unknown' };
    if (skinId === null) {
      if (!sc.skinId) return { ok: true };
      const prev = this.coll.skins.find((s) => s.id === sc.skinId);
      if (prev) prev.equippedTo = null;
      sc.skinId = null;
    } else {
      const skin = this.coll.skins.find((s) => s.id === skinId);
      const def = skin && this.catalog?.skins[skin.defId];
      if (!skin || !def) return { ok: false, reason: 'unknown' };
      if (!skinFitsCreature(def, sc.species)) return { ok: false, reason: 'blocked' };
      if (skin.equippedTo && skin.equippedTo !== creatureId) return { ok: false, reason: 'blocked' };
      const prev = this.coll.skins.find((s) => s.id === sc.skinId);
      if (prev) prev.equippedTo = null;
      skin.equippedTo = creatureId;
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
  exchange(id: string): PlayerResult {
    const st = this.state;
    const collC = this.catalog;
    const sc = st.creatures.find((x) => x.id === id);
    if (sc) {
      if (!collC) return { ok: false, reason: 'locked' };
      if (sc.active !== false) return { ok: false, reason: 'locked' }; // an active critter never leaves
      if (st.creatures.filter((x) => x.species === sc.species && x.variant === sc.variant).length < 2) return { ok: false, reason: 'locked' };
      if (sc.skinId) {
        const worn = this.coll.skins.find((s) => s.id === sc.skinId);
        if (worn) worn.equippedTo = null; // the skin returns to the wardrobe
      }
      st.creatures = st.creatures.filter((x) => x !== sc);
      this.world.ledger.grant(dewFor(collC, sc.rarity));
      this.world.rebuildCreatures();
      this.changed();
      return { ok: true };
    }
    const t = this.coll.tiles.find((x) => x.id === id);
    if (t) {
      if (!collC || t.placed || !collC.tileRewards[t.defId]) return { ok: false, reason: 'locked' };
      if (this.ownedDefCount('tile', t.defId) < 2) return { ok: false, reason: 'locked' }; // never the last of a definition
      this.coll.tiles = this.coll.tiles.filter((x) => x !== t);
      this.world.ledger.grant(dewFor(collC, t.rarity));
      this.changed();
      return { ok: true };
    }
    const o = this.coll.objects.find((x) => x.id === id);
    if (o) {
      if (!collC || o.placedAt || !collC.objectRewards[o.defId]) return { ok: false, reason: 'locked' };
      if (this.ownedDefCount('object', o.defId) < 2) return { ok: false, reason: 'locked' };
      this.coll.objects = this.coll.objects.filter((x) => x !== o);
      this.world.ledger.grant(dewFor(collC, o.rarity));
      this.changed();
      return { ok: true };
    }
    const s = this.coll.skins.find((x) => x.id === id);
    if (s) {
      if (!collC || s.equippedTo || !collC.skins[s.defId]) return { ok: false, reason: 'locked' };
      if (this.ownedDefCount('skin', s.defId) < 2) return { ok: false, reason: 'locked' };
      this.coll.skins = this.coll.skins.filter((x) => x !== s);
      this.world.ledger.grant(dewFor(collC, s.rarity));
      this.changed();
      return { ok: true };
    }
    return { ok: false, reason: 'unknown' };
  }

  // ───────────────────────────────────────────── habitat: tile instances

  placementCells(id: string): { col: number; row: number }[] {
    const t = this.coll.tiles.find((x) => x.id === id);
    if (!t || t.placed) return [];
    if (this.placedCount() >= this.capacity().tiles) return []; // the board is full: nowhere to put it
    return placementCells(this.gridTiles());
  }

  placeTile(id: string, col: number, row: number): PlayerResult {
    const c = this.world.content;
    const t = this.coll.tiles.find((x) => x.id === id);
    if (!t) return { ok: false, reason: 'unknown' };
    if (t.placed) return { ok: false, reason: 'locked' }; // pick it up first
    if (this.placedCount() >= this.capacity().tiles) return { ok: false, reason: 'full' };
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
    this.changed();
    return { ok: true };
  }

  pickUpTile(id: string): PlayerResult {
    const t = this.coll.tiles.find((x) => x.id === id);
    if (!t || !t.placed) return { ok: false, reason: 'unknown' };
    if (this.placedCount() <= 1) return { ok: false, reason: 'blocked' }; // the board never goes empty
    if (!this.boardConnectedWithout(t)) return { ok: false, reason: 'blocked' }; // and never strands a neighbour
    const was = t.placed;
    t.placed = null;
    const released = this.releaseObjectsOn(t.id);
    const verdict = this.hostAccepts();
    if (!verdict.ok) {
      t.placed = was;
      for (const r of released) r.instance.placedAt = r.slot;
      return verdict;
    }
    for (const { slot } of released) delete this.state.objectVariants[slot];
    this.applyScene();
    this.changed();
    return { ok: true };
  }

  // ───────────────────────────────────────────── objects: instances in prop slots

  /** Every resolved slot in the live scene (single-variant objects included). */
  private allSlots(): { slotId: string; fill: SlotFillT; variant: string }[] {
    const c = this.world.content;
    const { tiles } = resolveTiles({ standards: c.standards, tiles: c.tiles, scene: mergeScene(c.scene, this.playerPlacements(), this.state.objectVariants, this.removedStarterIds()) });
    const { slots } = resolveSlots({ standards: c.standards, objects: c.objects }, tiles);
    return slots.map((s) => ({ slotId: `${s.tileId}:${s.slotId}`, fill: s.fill, variant: s.variant }));
  }

  private variantSelectable(object: string, variant: string): boolean {
    const eco = this.world.content.economy;
    const paid = eco.objectVariants.some((v) => v.object === object && v.variant === variant);
    return !paid || this.state.unlocks.includes(`object:${object}:${variant}`);
  }

  slots(): { slotId: string; object: string; variant: string; options: string[] }[] {
    const c = this.world.content;
    const out: { slotId: string; object: string; variant: string; options: string[] }[] = [];
    for (const s of this.allSlots()) {
      const def = c.objects.objects[s.fill.object];
      if (!def) continue;
      const options = Object.keys(def.variants).filter((v) => this.variantSelectable(s.fill.object, v));
      if (!options.length) continue;
      out.push({ slotId: s.slotId, object: s.fill.object, variant: s.variant, options });
    }
    return out;
  }

  setObjectVariant(slotId: string, variant: string): PlayerResult {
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
   * Put one owned object instance into a compatible prop slot (null returns it to inventory). The
   * slot must be filled by the same object kind and cannot displace another owned instance.
   * Render and nav reuse the variant map — ownership remembers which instance sits where.
   */
  placeObject(id: string, slotId: string | null): PlayerResult {
    const st = this.state;
    const o = this.coll.objects.find((x) => x.id === id);
    if (!o) return { ok: false, reason: 'unknown' };
    if (slotId === null) {
      if (!o.placedAt) return { ok: true };
      const was = o.placedAt;
      const prevVariant = st.objectVariants[was];
      o.placedAt = null;
      delete st.objectVariants[was]; // the slot returns to its authored look
      const verdict = this.hostAccepts();
      if (!verdict.ok) {
        o.placedAt = was;
        if (prevVariant !== undefined) st.objectVariants[was] = prevVariant;
        return verdict;
      }
      this.applyScene();
      this.changed();
      return { ok: true };
    }
    const s = this.allSlots().find((x) => x.slotId === slotId);
    if (!s || s.fill.object !== o.object) return { ok: false, reason: 'blocked' };
    if (o.placedAt === slotId) return { ok: true };
    if (this.coll.objects.some((x) => x.placedAt === slotId)) return { ok: false, reason: 'blocked' };
    const oldSlot = o.placedAt;
    const oldLook = oldSlot ? st.objectVariants[oldSlot] : undefined;
    const newLook = st.objectVariants[slotId];
    if (oldSlot) delete st.objectVariants[oldSlot];
    o.placedAt = slotId;
    st.objectVariants[slotId] = o.variant;
    const verdict = this.hostAccepts();
    if (!verdict.ok) {
      o.placedAt = oldSlot;
      if (oldSlot && oldLook !== undefined) st.objectVariants[oldSlot] = oldLook;
      if (newLook === undefined) delete st.objectVariants[slotId];
      else st.objectVariants[slotId] = newLook;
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
  }

  ackOffline(): void {
    this.offlineReport = null;
    this.changed();
  }

  /** Called by the world once per frame: egg readiness events and point deltas. */
  tick(): void {
    const st = this.state;
    const now = this.nowFn();
    for (const e of st.incubator.eggs) {
      if (!this.readySlots.has(e.slot) && now - e.boughtAt >= e.hatchMs) {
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

  view(): PlayerView {
    const c = this.world.content;
    const eco = c.economy;
    const st = this.state;
    const collC = this.catalog;
    const points = Math.floor(st.points);
    const creatures: CreatureEntry[] = st.creatures.map((sc) => {
      const active = sc.active !== false;
      return {
        id: sc.id,
        species: sc.species,
        variant: sc.variant,
        rarity: sc.rarity,
        name: sc.name,
        ratePerMinute: active
          ? this.world.ledger.rateOf({ basePerMinute: c.creature.economy.basePointsPerMinute, rarity: sc.rarity, joy: 0, sleeping: false })
          : 0,
        isNew: !!sc.isNew,
        active,
        skinId: sc.skinId ?? null,
        exchangeable: sc.active === false && st.creatures.filter((x) => x.species === sc.species && x.variant === sc.variant).length >= 2,
      };
    });
    const ratePerMinute = creatures.reduce((s, x) => s + (x.active ? x.ratePerMinute : 0), 0);
    const familyVariants = Object.entries(c.families.families).flatMap(([species, fam]) =>
      Object.entries(fam.variants ?? {}).map(([variant, def]) => ({ species, variant, def })),
    );
    const collection: CollectionSlot[] = familyVariants.length
      ? familyVariants.map(({ species, variant, def }) => {
          const count = st.creatures.filter((x) => x.species === species && x.variant === variant).length;
          return { species, variant, rarity: def.rarity, label: def.label, approval: def.approval, discovered: count > 0, count };
        })
      : Object.entries(c.creature.variants).map(([variant, def]) => {
          const count = st.creatures.filter((x) => x.species === c.creature.species && x.variant === variant).length;
          return { species: c.creature.species, variant, rarity: def.rarity, label: def.label, discovered: count > 0, count };
        });
    const shop: ShopItem[] = [];
    for (const [eggId, def] of Object.entries(eco.eggs)) {
      const full = this.freeSlot() < 0;
      const weights = Object.keys(def.rarityWeights).length ? def.rarityWeights : this.rarityWeights();
      shop.push({
        key: `egg:${eggId}`,
        kind: 'egg',
        odds: oddsPercent(weights),
        label: def.label,
        description: 'Shakes gently. Something small is inside.',
        cost: def.cost,
        affordable: points >= def.cost,
        owned: false,
        locked: full,
        lockedReason: full ? 'The incubator is full' : undefined,
      });
    }
    if (st.incubator.slots < eco.incubator.maxSlots) {
      shop.push({
        key: 'incubator:slot',
        kind: 'egg',
        label: 'Incubator slot',
        description: `One more egg at a time, up to ${eco.incubator.maxSlots}.`,
        cost: eco.incubator.slotCost,
        affordable: points >= eco.incubator.slotCost,
        owned: false,
        locked: false,
      });
    }
    if (collC) {
      for (const kind of ['habitat', 'style'] as const) {
        const def = collC.capsules[kind];
        shop.push({
          key: `capsule:${kind}`,
          kind,
          odds: oddsPercent(capsuleOdds(collC, kind)),
          label: def.label ?? (kind === 'habitat' ? 'Habitat capsule' : 'Style capsule'),
          description: kind === 'habitat' ? 'One tile or decoration.' : 'One collectible creature look.',
          cost: def.cost,
          affordable: points >= def.cost,
          owned: false,
          locked: false,
        });
      }
      const next = this.coll.tier + 1;
      const tier = collC.capacities[next];
      if (tier)
        shop.push({
          key: `capacity:${next}`,
          kind: 'capacity',
          label: 'A wider world',
          description: `${tier.tiles} tiles, ${tier.creatures} critters awake.`,
          cost: tier.cost,
          affordable: points >= tier.cost,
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
        description: 'Adds a place to wander.',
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
        description: 'A new look for a thing that is already there.',
        cost: v.cost,
        affordable: points >= v.cost,
        owned: st.unlocks.includes(key),
        locked: false,
      });
    }
    for (const sc of st.creatures) {
      const cost = st.recolored?.includes(sc.id) ? eco.colorGacha.rerollCost : eco.colorGacha.cost;
      shop.push({
        key: `color:${sc.id}`,
        kind: 'color',
        label: `New colour for ${sc.name}`,
        description: 'A fresh coat, same dear face.',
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
        rarity: t.rarity,
        definition: t.defId,
        placed: !!t.placed,
        exchangeable: !t.placed && !t.starter && !!collC?.tileRewards[t.defId] && isAcquirable(collC.tileRewards[t.defId].status) && this.ownedDefCount('tile', t.defId) >= 2,
      });
    for (const o of this.coll.objects) {
      const item: OwnedRewardView = {
        id: o.id,
        kind: 'object',
        label: collC?.objectRewards[o.defId]?.label ?? o.defId,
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
        rarity: s.rarity,
        definition: s.defId,
        exchangeable: !s.equippedTo && !!def && this.ownedDefCount('skin', s.defId) >= 2,
      };
      if (def?.bodies.length) item.compatibleWith = def.bodies;
      if (s.equippedTo) item.equippedTo = s.equippedTo;
      inventory.push(item);
    }
    const placedTiles = this.coll.tiles
      .filter((t) => t.placed)
      .map((t) => ({ id: t.id, label: this.tileLabel(t), col: t.placed!.col, row: t.placed!.row }));
    const unplacedTiles = this.coll.tiles
      .filter((t) => !t.placed)
      .map((t) => ({ id: t.id, label: this.tileLabel(t), type: t.type }));
    const cap = this.capacity();
    return {
      points,
      ratePerMinute,
      lifetime: Math.floor(st.lifetime),
      onboarding: st.onboarding,
      eggs: this.eggViews(),
      incubatorSlots: st.incubator.slots,
      creatures,
      collection,
      inventory,
      capacity: { tiles: cap.tiles, creatures: cap.creatures, placed: this.placedCount(), active: this.activeCount() },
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
      },
      version: String(st.version),
    };
  }
}
