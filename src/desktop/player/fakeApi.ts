/**
 * Stub PlayerApi (WP-B) so the overlay can be developed and screenshotted before WP-A's
 * `PocketWorld.player` lands. Node-pure: no DOM, no window, no timers — the mount (index.ts) drives
 * `advance()` on an interval, and tests drive it by hand. Not shipped behaviour: the real API
 * replaces it via `playerApiFor()`.
 *
 * Numbers come from content/economy.json through the real pure rolls in src/core/economy.ts, so the
 * UI is exercised against the same weights the shipped economy will use.
 */
import type { Content } from '../../core/schema.ts';
import type {
  CollectionSlot, CreatureEntry, EggView, OnboardingStep, PlayerApi, PlayerEvent, PlayerResult,
  PlayerSettings, PlayerView, ShopItem,
} from '../../core/playerApi.ts';
import { rollColor, rollRarity } from '../../core/economy.ts';
import { Rng } from '../../core/rng.ts';

export interface FakeOptions {
  /** wall-clock seconds are multiplied by this before they reach the incubator */
  speed?: number;
  /** injectable clock for tests */
  now?: () => number;
  seed?: number;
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
  const variantOverrides = new Map<string, string>();
  let settings: PlayerSettings = { quality: 'balanced', sound: true, clickThrough: true, alwaysOnTop: true };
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
    creatures.reduce((s, c) => s + (c.active ? creature.economy.basePointsPerMinute * (eco.rarities[c.rarity]?.pointsMultiplier ?? 1) : 0), 0);

  const eggViews = (): EggView[] =>
    eggs.map((e) => {
      const done = wall() * speed - e.startedAt;
      const progress = Math.min(1, done / e.hatchSeconds);
      return {
        slot: e.slot,
        eggId: e.eggId,
        label: eco.eggs[e.eggId]?.label ?? e.eggId,
        progress,
        secondsLeft: Math.max(0, e.hatchSeconds - done),
        ready: progress >= 1,
      };
    });

  const collection = (): CollectionSlot[] =>
    Object.entries(creature.variants).map(([variant, def]) => {
      const mine = creatures.filter((c) => c.variant === variant);
      return { species: 'curlet', variant, rarity: def.rarity, label: def.label, discovered: mine.length > 0, count: mine.length };
    });

  const shop = (): ShopItem[] => {
    const items: ShopItem[] = [];
    for (const [eggId, def] of Object.entries(eco.eggs)) {
      const full = eggs.length >= 2;
      items.push({
        key: `egg:${eggId}`, kind: 'egg', label: def.label, description: 'Shakes gently. Something small is inside.',
        cost: def.cost, affordable: points >= def.cost && !full, owned: false, locked: full, lockedReason: full ? 'The incubator is full' : undefined,
      });
    }
    for (const t of eco.tileUnlocks) {
      items.push({
        key: `tile:${t.id}`, kind: 'tile', label: t.label, description: 'Adds a place to wander.',
        cost: t.cost, affordable: points >= t.cost, owned: owned.has(`tile:${t.id}`), locked: false,
      });
    }
    for (const v of eco.objectVariants) {
      items.push({
        key: `object:${v.object}:${v.variant}`, kind: 'object', label: `${content.objects.objects[v.object]?.label ?? v.object} — ${v.variant}`,
        description: 'A new look for a thing that is already there.', cost: v.cost, affordable: points >= v.cost,
        owned: owned.has(`object:${v.object}:${v.variant}`), locked: false,
      });
    }
    for (const c of creatures) {
      items.push({
        key: `color:${c.id}`, kind: 'color', label: `New colour for ${c.name}`, description: 'A fresh coat, same dear face.',
        cost: eco.colorGacha.cost, affordable: points >= eco.colorGacha.cost, owned: false, locked: false,
      });
    }
    return items;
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
    capacity: { tiles: 18, creatures: 6, placed: sceneTiles.length + placedTiles.size, active: creatures.filter((c) => c.active).length },
    inventory: [...unplacedTiles, ...eco.tileUnlocks.filter((tile) => placedTiles.has(tile.id))].map((tile) => ({
      id: tile.id, kind: 'tile', label: tile.label, definition: tile.id, rarity: 'common', placed: placedTiles.has(tile.id), exchangeable: false,
    })),
    shop: shop(),
    placedTiles: [...placedTiles].map(([id, coord]) => ({ id, label: eco.tileUnlocks.find((tile) => tile.id === id)?.label ?? id, ...coord })),
    unplacedTiles: [...unplacedTiles],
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
      const entry: CreatureEntry = {
        id, species: 'curlet', variant, rarity, active: true, skinId: null, exchangeable: false,
        name: `${creature.variants[variant]?.label ?? variant} Curlet`, ratePerMinute: creature.economy.basePointsPerMinute * (eco.rarities[rarity]?.pointsMultiplier ?? 1), isNew: true,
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
      const taken = occupiedCells();
      const free = new Map<string, { col: number; row: number }>();
      for (const t of sceneTiles) {
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const col = t.x + dx;
          const row = t.z + dz;
          if (taken.has(`${col},${row}`)) continue;
          free.set(`${col},${row}`, { col, row });
        }
      }
      return [...free.values()].sort((a, b) => a.row - b.row || a.col - b.col);
    },

    placeTile(unlockId, col, row) {
      const i = unplacedTiles.findIndex((t) => t.id === unlockId);
      if (i < 0) return { ok: false, reason: 'unknown' };
      if (occupiedCells().has(`${col},${row}`)) return { ok: false, reason: 'blocked' };
      unplacedTiles.splice(i, 1);
      placedTiles.set(unlockId, { col, row });
      sceneTiles.push({ x: col, z: row });
      emit({ type: 'tile-placed', tileId: unlockId });
      changed();
      return { ok: true };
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
      if (!def || !placedTiles.delete(id)) return { ok: false, reason: 'unknown' };
      unplacedTiles.push({ id, label: def.label, type: def.type });
      changed();
      return { ok: true };
    },

    setActive(id, active) {
      const c = creatures.find((entry) => entry.id === id);
      if (!c) return { ok: false, reason: 'unknown' };
      c.active = active;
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
