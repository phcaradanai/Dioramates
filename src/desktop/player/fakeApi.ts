/**
 * Stub PlayerApi (WP-B) so the overlay can be developed and screenshotted before WP-A's
 * `PocketWorld.player` lands. Node-pure: no DOM, no window, no timers — the mount (index.ts) drives
 * `advance()` on an interval, and tests drive it by hand. Not shipped behaviour: the real API
 * replaces it via `playerApiFor()`.
 *
 * Numbers come from content/economy.json through the real pure rolls in src/core/economy.ts, so the
 * UI is exercised against the same weights the shipped economy will use.
 */
import { capacityProgress, maxActiveMonsters } from '../../core/capacity.ts';
import { isUnlockedLandSlot, landRules, landSnapshot, nextLandOffer, normalizeLandTier, unlockedLandSlots } from '../../core/land.ts';
import type { Content } from '../../core/schema.ts';
import type {
  CapacityView, CollectionSlot, CreatureEntry, EggView, OnboardingStep, PlayerApi, PlayerEvent, PlayerResult,
  PlayerSettings, PlayerView, ShopItem,
} from '../../core/playerApi.ts';
import { rollColor, rollRarity } from '../../core/economy.ts';
import { Rng } from '../../core/rng.ts';
import {
  CAPACITY_GUIDANCE_KEY, SHOP_CAPACITY_DESCRIPTION_KEY, SHOP_CAPACITY_LABEL_KEY, SHOP_COLOR_DESCRIPTION_KEY, SHOP_COLOR_LABEL_KEY, SHOP_EGG_DESCRIPTION_KEY, SHOP_EGG_LOCKED_INCUBATOR_FULL_KEY, SHOP_OBJECT_DESCRIPTION_KEY,
  SHOP_TILE_DESCRIPTION_KEY, creatureVariantKey, eggNameKey, shopObjectLabelKey, tileUnlockNameKey,
} from '../../i18n/content-keys.ts';
import { createTrialFakeApi } from './fakeTrialApi.ts';

export interface FakeOptions {
  /** wall-clock seconds are multiplied by this before they reach the incubator */
  speed?: number;
  /** injectable clock for tests */
  now?: () => number;
  seed?: number;
  /** Mirror the isolated trial profile's real Player surfaces (machines, plots, journal, ceremonies, retired legacy shop). */
  trial?: boolean;
}

export type FakePlayerApi = PlayerApi & {
  /** advance the fake economy by `dt` wall seconds (already speed-multiplied by the caller) */
  advance(dt: number): void;
  /** stage an offline report so the toast can be developed and screenshotted */
  stageOffline(points: number, seconds: number): void;
};

interface FakeEgg { slot: number; eggId: string; startedAt: number; hatchSeconds: number; notified?: boolean }

const CREATURE_NAME_MAX = 24;

export function createFakeApi(content: Content, opts: FakeOptions = {}): FakePlayerApi {
  if (opts.trial) return createTrialFakeApi(content, { now: opts.now, seed: opts.seed });
  const eco = content.economy;
  const creature = content.creature;
  const speed = opts.speed ?? 1;
  const rng = new Rng(opts.seed ?? 2026);
  const t0 = opts.now?.() ?? Date.now();
  const wall = () => ((opts.now?.() ?? Date.now()) - t0) / 1000;

  // ── state
  let points = 0;
  let lifetime = 0;
  let frac = 0;
  let step: OnboardingStep = 'welcome';
  let eggs: FakeEgg[] = [];
  let nextSlot = 0;
  let creatures: CreatureEntry[] = [];
  const owned = new Set<string>();
  const seenVariants = new Set<string>();
  const unplacedTiles: { id: string; label: string; type: string }[] = [];
  const placedTiles = new Map<string, { col: number; row: number }>();
  let landTier = 0;
  const fakeLand = landRules(content);
  const variantOverrides = new Map<string, string>();
  let settings: PlayerSettings = { quality: 'balanced', sound: true, clickThrough: true, alwaysOnTop: true, autoSnapshots: false, presentation: 'diorama' };
  let offlineReport: { points: number; seconds: number } | null = null;
  let offlineStaged: { points: number; seconds: number } | null = null;
  let spendDone = false;

  const listeners = new Set<(e: PlayerEvent) => void>();
  const emit = (e: PlayerEvent) => listeners.forEach((l) => l(e));
  const changed = () => emit({ type: 'changed' });

  const sceneTiles = content.scene.tiles.map((t) => ({ x: t.x, z: t.z }));
  const occupiedCells = () => {
    const cells = new Set<string>();
    for (const t of sceneTiles) cells.add(`${t.x},${t.z}`);
    for (const p of placedTiles.values()) cells.add(`${p.col},${p.row}`);
    return cells;
  };

  const hatchSecondsOf = (eggId: string) => {
    const def = eco.eggs[eggId];
    return (def?.hatchMinutes ?? 30) * 60;
  };

  const rateNow = () =>
    creatures.reduce((s, c) => s + (c.active && c.earning ? creature.economy.basePointsPerMinute * (eco.rarities[c.rarity]?.pointsMultiplier ?? 1) : 0), 0);

  const eggViews = (): EggView[] =>
    eggs.map((e) => {
      const done = wall() * speed - e.startedAt;
      const progress = Math.min(1, done / e.hatchSeconds);
      return {
        slot: e.slot,
        eggId: e.eggId,
        label: eco.eggs[e.eggId]?.label ?? e.eggId,
        nameKey: eggNameKey(e.eggId),
        progress,
        secondsLeft: Math.max(0, e.hatchSeconds - done),
        ready: progress >= 1,
      };
    });

  const collection = (): CollectionSlot[] =>
    Object.entries(creature.variants).map(([variant, def]) => {
      const mine = creatures.filter((c) => c.variant === variant);
      return { species: 'curlet', variant, rarity: def.rarity, label: def.label, slug: variant, nameKey: creatureVariantKey(content.families, 'curlet', variant), discovered: mine.length > 0, count: mine.length };
    });

  const shop = (): ShopItem[] => {
    const items: ShopItem[] = [];
    for (const [eggId, def] of Object.entries(eco.eggs)) {
      const full = eggs.length >= 2;
      items.push({
        key: `egg:${eggId}`, kind: 'egg', label: def.label, description: 'Shakes gently. Something small is inside.',
        labelMessage: { key: eggNameKey(eggId) }, descriptionMessage: { key: SHOP_EGG_DESCRIPTION_KEY },
        cost: def.cost, affordable: points >= def.cost && !full, owned: false, locked: full, lockedReason: full ? 'The incubator is full' : undefined,
        ...(full ? { lockedReasonMessage: { key: SHOP_EGG_LOCKED_INCUBATOR_FULL_KEY } } : {}),
      });
    }
    for (const t of eco.tileUnlocks) {
      items.push({
        key: `tile:${t.id}`, kind: 'tile', label: t.label, description: 'Adds one tile to your inventory. It does not unlock land or add monster capacity.',
        labelMessage: { key: tileUnlockNameKey(t.id) }, descriptionMessage: { key: SHOP_TILE_DESCRIPTION_KEY },
        cost: t.cost, affordable: points >= t.cost, owned: owned.has(`tile:${t.id}`), locked: false,
      });
    }
    for (const v of eco.objectVariants) {
      const objectDef = content.objects.objects[v.object];
      const variantLabel = objectDef?.variants?.[v.variant]?.label ?? v.variant;
      items.push({
        key: `object:${v.object}:${v.variant}`, kind: 'object', label: `${objectDef?.label ?? v.object} — ${variantLabel}`,
        description: 'A new look for a thing that is already there.', cost: v.cost, affordable: points >= v.cost,
        labelMessage: { key: shopObjectLabelKey(v.object, v.variant) }, descriptionMessage: { key: SHOP_OBJECT_DESCRIPTION_KEY },
        owned: owned.has(`object:${v.object}:${v.variant}`), locked: false,
      });
    }
    for (const c of creatures) {
      items.push({
        key: `color:${c.id}`, kind: 'color', label: `New colour for ${c.name}`, labelMessage: { key: SHOP_COLOR_LABEL_KEY, params: { name: c.name } },
        description: 'A fresh coat, same dear face.', descriptionMessage: { key: SHOP_COLOR_DESCRIPTION_KEY },
        cost: eco.colorGacha.cost, affordable: points >= eco.colorGacha.cost, owned: false, locked: false,
      });
    }
    const offer = nextLandOffer(fakeLand, landTier, points);
    if (offer) {
      items.push({
        key: offer.key, kind: 'capacity', label: 'Expand Land', labelMessage: { key: SHOP_CAPACITY_LABEL_KEY },
        description: `Unlock ${offer.slotsAdded} more land slots (${offer.unlockedAfter} total) for ${offer.cost} dew. Land only — tiles and monster capacity are separate.`,
        descriptionMessage: { key: SHOP_CAPACITY_DESCRIPTION_KEY, params: { slots: offer.slotsAdded, unlocked: offer.unlockedAfter, cost: offer.cost } },
        cost: offer.cost, affordable: offer.affordable, owned: false, locked: false,
      });
    }
    return items;
  };

  const capacityNow = (): CapacityView => {
    const occupied = sceneTiles.length + placedTiles.size;
    const snap = landSnapshot(fakeLand, landTier, [
      ...Array.from({ length: occupied }, () => ({ placed: true })),
      ...Array.from({ length: unplacedTiles.length }, () => ({ placed: null })),
    ]);
    const progress = capacityProgress(snap.occupiedSlots, fakeLand.capacityRule);
    const offer = nextLandOffer(fakeLand, landTier, points);
    const active = creatures.filter((c) => c.active).length;
    let mode: 'place' | 'collect' | 'expand' | 'expandFirst' | 'max';
    if (progress.tilesRequiredForNext > snap.emptySlots) mode = offer ? (snap.emptySlots === 0 ? 'expandFirst' : 'expand') : 'max';
    else mode = snap.availableTiles >= progress.tilesRequiredForNext ? 'place' : 'collect';
    const params = { mode, count: progress.tilesRequiredForNext, next: progress.nextCapacity, empty: snap.emptySlots, available: snap.availableTiles, need: Math.max(0, progress.tilesRequiredForNext - snap.availableTiles), placed: snap.occupiedSlots, max: progress.capacity };
    const count = progress.tilesRequiredForNext;
    const next = progress.nextCapacity;
    const fullMessage = mode === 'place' ? `Place ${count} more ${count === 1 ? 'tile' : 'tiles'} to increase monster capacity to ${next}.`
      : mode === 'collect' ? `You have ${snap.emptySlots} empty land ${snap.emptySlots === 1 ? 'slot' : 'slots'}, but only ${snap.availableTiles} available ${snap.availableTiles === 1 ? 'tile' : 'tiles'}. Obtain ${params.need} more ${params.need === 1 ? 'tile' : 'tiles'} to increase monster capacity to ${next}.`
        : mode === 'expand' ? `Place ${count} more ${count === 1 ? 'tile' : 'tiles'} to increase monster capacity to ${next}. Expand land to unlock enough slots for them.`
          : mode === 'expandFirst' ? `All unlocked land slots are occupied. Expand land, then place ${count} more ${count === 1 ? 'tile' : 'tiles'} to increase monster capacity to ${next}.`
            : `All land the world can unlock is occupied. At ${snap.occupiedSlots} placed tiles your maximum is ${progress.capacity} active monsters; more capacity arrives with future land expansion.`;
    return {
      tiles: snap.unlockedSlots, creatures: progress.capacity, placed: snap.occupiedSlots, active, earning: creatures.filter((c) => c.active && c.earning).length,
      unlockedLandSlots: snap.unlockedSlots, occupiedLandSlots: snap.occupiedSlots, emptyLandSlots: snap.emptySlots, ownedTiles: snap.ownedTiles, availableInventoryTiles: snap.availableTiles,
      activeMonsters: active, maxActiveMonsters: progress.capacity, tilesPerCapacityGroup: fakeLand.capacityRule.tilesPerHabitat, monstersPerCapacityGroup: fakeLand.capacityRule.creaturesPerHabitat,
      nextMonsterCapacity: progress.nextCapacity, nextCapacityAt: progress.nextCapacityAt, tilesRequiredForNextCapacity: progress.tilesRequiredForNext, landTier: snap.landTier, maxLandTier: fakeLand.maxTier, nextExpansion: offer,
      fullMessage, fullMessageRef: { key: CAPACITY_GUIDANCE_KEY, params },
    };
  };

  const view = (): PlayerView => ({
    points: Math.floor(points),
    ratePerMinute: rateNow(),
    lifetime: Math.floor(lifetime),
    onboarding: step,
    eggs: eggViews(),
    incubatorSlots: 2,
    creatures,
    collection: collection(),
    capacity: capacityNow(),
    inventory: [...unplacedTiles, ...eco.tileUnlocks.filter((tile) => placedTiles.has(tile.id))].map((tile) => ({
      id: tile.id, kind: 'tile', label: tile.label, nameKey: tileUnlockNameKey(tile.id.replace(/^shop:/, '')), definition: tile.id, rarity: 'common', placed: placedTiles.has(tile.id), exchangeable: false,
    })),
    shop: shop(),
    placedTiles: [...placedTiles].map(([id, coord]) => ({ id, label: eco.tileUnlocks.find((tile) => tile.id === id)?.label ?? id, nameKey: tileUnlockNameKey(id.replace(/^shop:/, '')), ...coord })),
    unplacedTiles: unplacedTiles.map((t) => ({ ...t, nameKey: tileUnlockNameKey(t.id.replace(/^shop:/, '')) })),
    offline: offlineStaged ?? offlineReport,
    settings: { ...settings },
    version: 'fake',
  });

  const addEgg = (eggId: string, free: boolean): PlayerResult => {
    if (eggs.length >= 2) return { ok: false, reason: 'full' };
    const def = eco.eggs[eggId];
    if (!def) return { ok: false, reason: 'unknown' };
    if (!free) {
      if (points < def.cost) return { ok: false, reason: 'poor' };
      points -= def.cost;
    }
    const slot = nextSlot++;
    eggs.push({ slot, eggId, startedAt: wall() * speed, hatchSeconds: hatchSecondsOf(eggId) });
    emit({ type: 'egg-bought', slot, eggId });
    changed();
    return { ok: true };
  };

  const api: FakePlayerApi = {
    view,
    on(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },

    advanceOnboarding() {
      if (step === 'welcome') {
        step = 'first_egg';
        emit({ type: 'onboarding', step });
        changed();
      } else if (step === 'first_egg') {
        addEgg('meadow_egg', true);
        step = 'hatching';
        emit({ type: 'onboarding', step });
        changed();
      } else if (step === 'meet') {
        step = 'spend';
        emit({ type: 'onboarding', step });
        changed();
      } else if (step === 'spend') {
        step = 'done';
        emit({ type: 'onboarding', step });
        changed();
      }
      return { ok: true };
    },

    buy(key) {
      const item = shop().find((i) => i.key === key);
      if (!item) return { ok: false, reason: 'unknown' };
      if (item.owned) return { ok: false, reason: 'owned' };
      if (item.kind === 'egg' && eggs.length >= 2) return { ok: false, reason: 'full' };
      if (item.locked) return { ok: false, reason: 'locked' };
      if (points < item.cost) return { ok: false, reason: 'poor' };
      points -= item.cost;
      owned.add(key);
      if (item.kind === 'egg') {
        // the cost was already deducted above; `free` only skips addEgg's own charge
        const res = addEgg(key.slice('egg:'.length), true);
        if (!res.ok) return res;
      } else if (item.kind === 'tile') {
        const t = eco.tileUnlocks.find((u) => `tile:${u.id}` === key);
        if (t) unplacedTiles.push({ id: t.id, label: t.label, type: t.type });
      } else if (item.kind === 'capacity') {
        const tier = Number(key.replace(/^(capacity|land):/, ''));
        landTier = normalizeLandTier(fakeLand, tier);
      } else if (item.kind === 'object') {
        // matches the real API: buying marks it owned; applying a look goes through setObjectVariant
      } else if (item.kind === 'color') {
        const id = key.slice('color:'.length);
        const c = creatures.find((x) => x.id === id);
        if (!c) return { ok: false, reason: 'unknown' };
        const variant = rollColor(creature.variants, rollRarity(eco.eggs.meadow_egg.rarityWeights, rng), rng);
        c.variant = variant;
        c.rarity = creature.variants[variant]?.rarity ?? c.rarity;
      }
      if (step === 'spend' && !spendDone) {
        spendDone = true;
        step = 'done';
        emit({ type: 'onboarding', step });
      }
      emit({ type: 'bought', key });
      changed();
      return { ok: true };
    },

    hatch(slot) {
      const egg = eggs.find((e) => e.slot === slot);
      if (!egg) return { ok: false, reason: 'unknown' };
      const eView = eggViews().find((v) => v.slot === slot);
      if (!eView?.ready) return { ok: false, reason: 'busy' };
      eggs = eggs.filter((e) => e.slot !== slot);
      const rarity = rollRarity(eco.eggs[egg.eggId]?.rarityWeights ?? {}, rng);
      const variant = rollColor(creature.variants, rarity, rng);
      const id = `c${creatures.length + 1}`;
      const active = creatures.filter((c) => c.active).length < maxActiveMonsters(sceneTiles.length + placedTiles.size, fakeLand.capacityRule);
      const entry: CreatureEntry = {
        id, species: 'curlet', variant, rarity, active, earning: active, skinId: null, exchangeable: false,
        speciesNameKey: 'creature.curlet.name', variantSlug: variant, variantNameKey: creatureVariantKey(content.families, 'curlet', variant),
        name: `${creature.variants[variant]?.label ?? variant} Curlet`, ratePerMinute: active ? creature.economy.basePointsPerMinute * (eco.rarities[rarity]?.pointsMultiplier ?? 1) : 0, isNew: true,
      };
      creatures.push(entry);
      const firstOfKind = !seenVariants.has(variant);
      seenVariants.add(variant);
      emit({ type: 'hatched', creature: { ...entry }, firstOfKind, rarityRank: eco.rarities[rarity]?.order ?? 0 });
      if (step === 'hatching') {
        step = 'meet';
        emit({ type: 'onboarding', step });
      }
      changed();
      return { ok: true };
    },

    rename(creatureId, name) {
      const c = creatures.find((x) => x.id === creatureId);
      if (!c) return;
      const clean = name.trim().slice(0, CREATURE_NAME_MAX);
      if (clean) c.name = clean;
      changed();
    },

    ackNew(creatureId) {
      const c = creatures.find((x) => x.id === creatureId);
      if (c?.isNew) {
        c.isNew = false;
        changed();
      }
    },

    ackOffline() {
      offlineReport = null;
      offlineStaged = null;
      changed();
    },

    placementCells(unlockId) {
      if (!unplacedTiles.some((t) => t.id === unlockId)) return [];
      const occupied = sceneTiles.length + placedTiles.size;
      if (occupied >= unlockedLandSlots(fakeLand, landTier).length) return [];
      const taken = occupiedCells();
      const free = new Map<string, { col: number; row: number }>();
      for (const t of sceneTiles) {
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const col = t.x + dx;
          const row = t.z + dz;
          if (taken.has(`${col},${row}`)) continue;
          if (!isUnlockedLandSlot(fakeLand, landTier, col, row)) continue;
          free.set(`${col},${row}`, { col, row });
        }
      }
      return [...free.values()].sort((a, b) => a.row - b.row || a.col - b.col);
    },

    placeTile(unlockId, col, row) {
      const i = unplacedTiles.findIndex((t) => t.id === unlockId);
      if (i < 0) return { ok: false, reason: 'unknown' };
      if (sceneTiles.length + placedTiles.size >= unlockedLandSlots(fakeLand, landTier).length) return { ok: false, reason: 'full' };
      if (!isUnlockedLandSlot(fakeLand, landTier, col, row) || occupiedCells().has(`${col},${row}`)) return { ok: false, reason: 'blocked' };
      unplacedTiles.splice(i, 1);
      placedTiles.set(unlockId, { col, row });
      sceneTiles.push({ x: col, z: row });
      emit({ type: 'tile-placed', tileId: unlockId });
      changed();
      return { ok: true };
    },

    replaceTile(placedTileId, replacementTileId) {
      const slot = placedTiles.get(placedTileId);
      if (!slot) return { ok: false, reason: 'unknown' };
      const i = unplacedTiles.findIndex((t) => t.id === replacementTileId);
      if (i < 0 || placedTileId === replacementTileId) return { ok: false, reason: 'unknown' };
      const replacement = unplacedTiles[i]!;
      const oldDef = eco.tileUnlocks.find((t) => t.id === placedTileId);
      unplacedTiles.splice(i, 1);
      placedTiles.delete(placedTileId);
      placedTiles.set(replacement.id, { ...slot });
      unplacedTiles.push({ id: placedTileId, label: oldDef?.label ?? placedTileId, type: oldDef?.type ?? 'meadow' });
      emit({ type: 'tile-replaced', fromTileId: placedTileId, toTileId: replacement.id, col: slot.col, row: slot.row });
      changed();
      return { ok: true };
    },

    replaceTileAt(col, row, replacementTileId) {
      const hit = [...placedTiles].find(([, slot]) => slot.col === col && slot.row === row);
      if (!hit) return { ok: false, reason: 'unknown' };
      return api.replaceTile(hit[0], replacementTileId);
    },

    slots() {
      const out: { slotId: string; object: string; variant: string; options: string[] }[] = [];
      for (const t of content.scene.tiles) {
        for (const [slot, fill] of Object.entries(t.slots ?? {})) {
          const def = content.objects.objects[fill.object];
          if (!def || Object.keys(def.variants).length < 2) continue;
          const slotId = `${t.id}:${slot}`;
          out.push({ slotId, object: fill.object, variant: variantOverrides.get(slotId) ?? fill.variant ?? def.defaultVariant, options: Object.keys(def.variants) });
        }
      }
      return out;
    },

    pickUpTile(id) {
      const def = eco.tileUnlocks.find((tile) => tile.id === id);
      const slot = placedTiles.get(id);
      if (!def || !slot) return { ok: false, reason: 'unknown' };
      placedTiles.delete(id);
      const at = sceneTiles.findIndex((t, index) => index >= content.scene.tiles.length && t.x === slot.col && t.z === slot.row);
      if (at >= 0) sceneTiles.splice(at, 1);
      unplacedTiles.push({ id, label: def.label, type: def.type });
      const cap = maxActiveMonsters(sceneTiles.length + placedTiles.size, fakeLand.capacityRule);
      const names: string[] = [];
      let awake = 0;
      for (const c of creatures) {
        if (!c.active) continue;
        if (awake < cap) { awake++; continue; }
        c.active = false; c.earning = false; c.ratePerMinute = 0; names.push(c.name);
      }
      emit({ type: 'tile-removed', tileId: id });
      if (names.length) emit({ type: 'capacity-rested', names, capacity: cap });
      changed();
      return { ok: true };
    },

    removeTile(id) {
      return api.pickUpTile(id);
    },

    removalImpact(id) {
      const placedBefore = sceneTiles.length + placedTiles.size;
      const placedAfter = placedTiles.has(id) ? placedBefore - 1 : placedBefore;
      const capacityBefore = maxActiveMonsters(placedBefore, fakeLand.capacityRule);
      const capacityAfter = maxActiveMonsters(placedAfter, fakeLand.capacityRule);
      const activeBefore = creatures.filter((c) => c.active).length;
      return { placedBefore, placedAfter, capacityBefore, capacityAfter, activeBefore, monstersToRecall: Math.max(0, activeBefore - capacityAfter) };
    },

    setActive(id, active) {
      const c = creatures.find((entry) => entry.id === id);
      if (!c) return { ok: false, reason: 'unknown' };
      // the same capacity rule as the real Player: a dev mock must not show more awake friends than the world holds
      const cap = maxActiveMonsters(sceneTiles.length + placedTiles.size, fakeLand.capacityRule);
      if (active && !c.active && creatures.filter((x) => x.active).length >= cap) return { ok: false, reason: 'full' };
      c.active = active;
      c.earning = active;
      changed();
      return { ok: true };
    },

    equipSkin: () => ({ ok: false, reason: 'unknown' }),
    exchange: () => ({ ok: false, reason: 'unknown' }),
    placeObject: () => ({ ok: false, reason: 'unknown' }),

    setObjectVariant(slotId, variant) {
      const s = api.slots().find((x) => x.slotId === slotId);
      if (!s) return { ok: false, reason: 'unknown' };
      if (!s.options.includes(variant)) return { ok: false, reason: 'blocked' };
      variantOverrides.set(slotId, variant);
      changed();
      return { ok: true };
    },

    setSetting(key, value) {
      settings = { ...settings, [key]: value };
      changed();
    },

    resetProgress() {
      points = lifetime = frac = 0;
      step = 'welcome';
      eggs = [];
      nextSlot = 0;
      creatures = [];
      owned.clear();
      seenVariants.clear();
      unplacedTiles.length = 0;
      placedTiles.clear();
      landTier = 0;
      variantOverrides.clear();
      offlineReport = null;
      spendDone = false;
      changed();
    },

    advance(dt) {
      const rate = rateNow();
      if (rate > 0) {
        frac += (rate * dt) / 60;
        if (frac >= 1) {
          const whole = Math.floor(frac);
          frac -= whole;
          points += whole;
          lifetime += whole;
          emit({ type: 'points', points: Math.floor(points), delta: whole });
        }
      }
      for (const egg of eggs) {
        if (!egg.notified && wall() * speed - egg.startedAt >= egg.hatchSeconds) {
          egg.notified = true;
          emit({ type: 'egg-ready', slot: egg.slot });
        }
      }
    },

    stageOffline(points_, seconds) {
      offlineStaged = { points: points_, seconds };
      changed();
    },
  };

  return api;
}
