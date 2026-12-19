/**
 * Dioramates R03 — PURE deterministic seeded economy simulation engine.
 * No filesystem, clock, Math.random, network or game-runtime imports. One call = one independent player run.
 * The candidate values it consumes live only under tools/simulation/configs and are never read by the live game.
 */
import { SimRng } from './prng.ts';
import type { CandidateConfig, CatalogFixture, MachineKey, RarityCounts, RarityKey, RunResult, Scenario, Snapshot } from './types.ts';
import { RARITY_KEYS } from './types.ts';
import { dueGuarantee, nextPitySince, parityCapacity, paritySlotCosts, runtimeOfflinePoints, weightedPickAtOrAbove, type PityRule } from './parity.ts';

function rarityTuple(): RarityCounts { return [0, 0, 0, 0, 0]; }
function sum5(a: readonly number[]): number { return a[0] + a[1] + a[2] + a[3] + a[4]; }

/** Validate runtime scenario inputs that are not part of the versioned candidate JSON. */
export function validateScenario(scenario: Scenario, horizonDays: number): void {
  if (!Number.isInteger(horizonDays) || horizonDays <= 0) throw new Error(`horizonDays must be a positive integer, got ${horizonDays}`);
  if (!Number.isInteger(scenario.playHoursPerDay) || scenario.playHoursPerDay <= 0 || scenario.playHoursPerDay > 24) throw new Error(`playHoursPerDay must be an integer in 1..24, got ${scenario.playHoursPerDay}`);
  if (!Number.isFinite(scenario.offlineEfficiency) || scenario.offlineEfficiency < 0 || scenario.offlineEfficiency > 1) throw new Error(`offlineEfficiency must be within 0..1, got ${scenario.offlineEfficiency}`);
  const s = scenario.strategy;
  if (s.optionalShare < 0 || s.savingsShare < 0 || s.optionalShare + s.savingsShare > 1 + 1e-9) throw new Error('strategy allocation shares are invalid');
}

export function simulateRun(candidate: CandidateConfig, fixture: CatalogFixture, scenario: Scenario, seed: number, horizonDays: number): RunResult {
  validateScenario(scenario, horizonDays);
  const cfg = candidate;
  const strategy = scenario.strategy;
  const parity = cfg.modelRules === 'runtime-parity-c18';
  const pityModel = cfg.rules?.pity ?? (parity ? 'runtime-guarantee-floor' : 'legacy-natural-then-floor');
  const rng = new SimRng(seed);
  const CENSOR = horizonDays + 1;
  const playHours = scenario.playHoursPerDay;
  const offlineEff = scenario.offlineEfficiency;
  const precision = 1e-9;

  // ------------------------------------------------------------------ static resolved config
  const creatureWeights = RARITY_KEYS.map((k) => cfg.machines.creature.rarityWeights[k as RarityKey]);
  const habitatWeights = RARITY_KEYS.map((k) => cfg.machines.habitat.rarityWeights[k as RarityKey]);
  const styleWeights = RARITY_KEYS.map((k) => cfg.machines.style.rarityWeights[k as RarityKey]);
  const totalWeight = (w: number[]): number => w.reduce((a, b) => a + b, 0);
  const creatureWeightTotal = totalWeight(creatureWeights);
  const habitatWeightTotal = totalWeight(habitatWeights);
  const styleWeightTotal = totalWeight(styleWeights);
  const mult = RARITY_KEYS.map((k) => cfg.income.rarityMultipliers[k as RarityKey]);
  const returnByRarity = RARITY_KEYS.map((k) => cfg.duplicates.stardustReturn[k as RarityKey]);
  const costByRarity = RARITY_KEYS.map((k) => cfg.duplicates.exchangeCost[k as RarityKey]);
  const rarityPriority = cfg.duplicates.exchange.rarityPriority.map((k) => RARITY_KEYS.indexOf(k));
  const machinePriority = cfg.duplicates.exchange.machinePriority.map((m) => (m === 'creature' ? 0 : m === 'habitat' ? 1 : 2));
  const machineKeys: MachineKey[] = ['creature', 'habitat', 'style'];
  const costs = [cfg.machines.creature.cost, cfg.machines.habitat.cost, cfg.machines.style.cost];
  const runtimeSlots = parity && cfg.expansion.mode === 'runtime-slots';
  if (parity && !runtimeSlots) throw new Error('runtime-parity-c18 requires expansion.mode runtime-slots');
  if (parity && !cfg.duplicates.sparePolicies) throw new Error('runtime-parity-c18 requires duplicates.sparePolicies');
  const legacyTiers = cfg.expansion.tiers ?? [];
  const tierCosts = legacyTiers.map((t) => Math.round(t.cost * cfg.expansion.costScale));
  const slotCosts = runtimeSlots ? paritySlotCosts(cfg.expansion.slotPrices ?? [], cfg.expansion.costScale) : [];
  const runtimeEdition = cfg.expansion.edition;
  const starterSlotEntitlements = cfg.expansion.starterSlots ?? cfg.expansion.starter.activeCreatureSlots;
  if (runtimeSlots && !runtimeEdition) throw new Error('runtime-slots expansion needs an edition rule');
  const creatureSparePolicy = cfg.duplicates.sparePolicies?.creature ?? 'exchange-pre-hatch';
  const habitatSparePolicy = cfg.duplicates.sparePolicies?.habitat ?? 'place-first-then-recycle';
  const optionalItems = new Map(cfg.optionalSpending.items.map((it) => [it.id, it]));
  const optionalMenu: typeof cfg.optionalSpending.items = strategy.optionalMenu === 'none' ? [] : cfg.optionalSpending.menus[strategy.optionalMenu].map((id) => {
    const it = optionalItems.get(id);
    if (!it) throw new Error(`optional menu references unknown item ${id}`);
    return it;
  });
  if (strategy.optionalShare > 0 && optionalMenu.length === 0) throw new Error('strategy has optionalShare > 0 without a menu');

  // ------------------------------------------------------------------ mutable run state
  const creatureRemaining: RarityCounts = [...fixture.creature.totalByRarity] as RarityCounts;
  const starterCount = fixture.creature.starterOwned.count;
  if (creatureRemaining[fixture.creature.starterOwned.rarity] < starterCount) throw new Error('fixture starter creature is not contained in its rarity pool');
  creatureRemaining[fixture.creature.starterOwned.rarity] -= starterCount;
  const creatureOwnedByRarity: RarityCounts = rarityTuple();
  creatureOwnedByRarity[fixture.creature.starterOwned.rarity] = starterCount;
  let creaturesOwned = starterCount;
  // Roster copies available to occupy awake slots. Equal to unique ownership unless a parity run hatches duplicate creature spares.
  const creatureCopiesByRarity: RarityCounts = [...creatureOwnedByRarity] as RarityCounts;
  let creatureCopiesTotal = starterCount;
  let creatureMissingTotal = sum5(creatureRemaining);

  const themeRemaining: RarityCounts[] = fixture.habitat.themes.map((t) => (t.starterOwned ? rarityTuple() : [...t.totalByRarity]) as RarityCounts);
  const themeRemainingTiles: RarityCounts[] = fixture.habitat.themes.map((t) => (t.starterOwned ? rarityTuple() : [...t.tileByRarity]) as RarityCounts);
  const themeOriginal: RarityCounts[] = fixture.habitat.themes.map((t) => [...t.totalByRarity] as RarityCounts);
  const themeOriginalTiles: RarityCounts[] = fixture.habitat.themes.map((t) => [...t.tileByRarity] as RarityCounts);
  const habitatRemaining: RarityCounts = rarityTuple();
  const habitatRemainingTiles: RarityCounts = rarityTuple();
  let habitatOwned = 0;
  for (let t = 0; t < fixture.habitat.themes.length; t++) {
    for (let r = 0; r < 5; r++) {
      if (fixture.habitat.themes[t].starterOwned) habitatOwned += themeOriginal[t][r];
      habitatRemaining[r] += themeRemaining[t][r];
      habitatRemainingTiles[r] += themeRemainingTiles[t][r];
      if (themeRemainingTiles[t][r] > themeRemaining[t][r] || themeOriginalTiles[t][r] > themeOriginal[t][r]) throw new Error('fixture theme tile counts exceed total counts');
    }
  }
  for (let r = 0; r < 5; r++) if (habitatRemaining[r] !== habitatRemainingTiles[r] && habitatRemaining[r] < habitatRemainingTiles[r]) throw new Error('invalid habitat remaining counters');
  let habitatMissingTotal = sum5(habitatRemaining);
  const styleRemaining: RarityCounts = [...fixture.style.totalByRarity] as RarityCounts;
  let stylesOwned = 0;
  let stylesMissingTotal = sum5(styleRemaining);

  let dust = 0;
  let dustEarned = 0;
  let dustSpent = 0;
  let exchangesTotal = 0;
  const dustSources = { creatureSparesExchanged: 0, habitatSparesRecycled: 0, styleDuplicates: 0 };
  let habitatSparesKeptAsTiles = 0;
  let creatureSparesHatched = 0;

  let lifetimeEarned = 0;
  let onlineEarned = 0;
  let offlineEarned = 0;
  let luckyIncome = 0;
  let luckyEvents = 0;
  let wallet = 0;
  let savings = 0;
  let optionalFund = 0;
  let spentCreature = 0;
  let spentHabitat = 0;
  let spentStyle = 0;
  let spentExpansion = 0;
  let spentCreative = 0;
  let spentExperiences = 0;

  const pulls: Record<MachineKey, RarityCounts> = { creature: rarityTuple(), habitat: rarityTuple(), style: rarityTuple() };
  const duplicates: Record<MachineKey, RarityCounts> = { creature: rarityTuple(), habitat: rarityTuple(), style: rarityTuple() };
  const newFromPulls: Record<MachineKey, RarityCounts> = { creature: rarityTuple(), habitat: rarityTuple(), style: rarityTuple() };
  const pullsTotal: [number, number, number] = [0, 0, 0];
  let duplicatesTotal = 0;
  const pityForced = { creatureEpicPlus: 0, creatureLegendary: 0, habitatRarePlus: 0, habitatEpicPlus: 0, habitatLegendary: 0 };
  const exchanges: RarityCounts = rarityTuple();
  const exchangesByMachine: [number, number, number] = [0, 0, 0];
  const optionalPurchaseCounts: Record<string, number> = {};
  for (const it of cfg.optionalSpending.items) optionalPurchaseCounts[it.id] = 0;
  let optionalMenuIndex = 0;

  // Pity counters (misses since the last qualifying tier). Creature: epic+ / legendary. Habitat per selected theme: rare+ / epic+ / legendary.
  let cEpicMiss = 0; let cLegendMiss = 0;
  let hRareMiss = 0; let hEpicMiss = 0; let hLegendMiss = 0; let hPityTheme = -1;
  // Runtime-parity counters store draws since the tracked tier-or-higher (reset to 0 by a qualifying hit), keyed per theme for the habitat machine.
  const creaturePityRules: PityRule[] = [
    { key: 'epic', rank: 3, threshold: cfg.machines.creature.pity.epicPlus },
    { key: 'legendary', rank: 4, threshold: cfg.machines.creature.pity.legendary },
  ];
  const habitatPityRules: PityRule[] = [
    { key: 'rare', rank: 2, threshold: cfg.machines.habitat.pity.rarePlus },
    { key: 'epic', rank: 3, threshold: cfg.machines.habitat.pity.epicPlus },
    { key: 'legendary', rank: 4, threshold: cfg.machines.habitat.pity.legendary },
  ];
  let creatureSince: Record<string, number> = { epic: 0, legendary: 0 };
  const habitatSinceByTheme: Record<string, number>[] = fixture.habitat.themes.map(() => ({ rare: 0, epic: 0, legendary: 0 }));

  // Expansion / placement state.
  const starterPlaced = cfg.expansion.starter.placedTiles;
  if (starterPlaced !== fixture.habitat.starterOwnedTiles) throw new Error('candidate expansion.starter.placedTiles must match fixture.habitat.starterOwnedTiles');
  let tileCopiesOwned = starterPlaced;
  let unlockedTileCapacity = runtimeSlots && runtimeEdition ? runtimeEdition.maxTiles : starterPlaced;
  let purchasedActiveSlots = runtimeSlots ? starterSlotEntitlements : cfg.expansion.starter.activeCreatureSlots;
  let tiersPurchased = 0;
  let slotsPurchased = 0;
  const slotPurchaseDays: number[] = [];
  let placedTiles = starterPlaced;
  let activeCreatureCap = runtimeSlots && runtimeEdition
    ? parityCapacity({ tilesPerPlot: cfg.expansion.tilesPerPlot, slotsSupportedPerCompletedPlot: cfg.expansion.slotsSupportedPerCompletedPlot, starterSlots: starterSlotEntitlements, edition: runtimeEdition }, placedTiles, 0).activeSlots
    : Math.min(purchasedActiveSlots, Math.floor(placedTiles / cfg.expansion.tilesPerPlot) * cfg.expansion.slotsSupportedPerCompletedPlot);
  let activeCreaturesNow = Math.min(creatureCopiesTotal, activeCreatureCap);

  // Milestone days use -1 while not reached; converted to CENSOR at the end.
  let creaturesDay = -1; let habitatDay = -1; let stylesDay = -1; let capacityDay = -1;
  const expandedTierDays: [number, number, number] = [-1, -1, -1];
  let placed18Day = -1; let placed27Day = -1; let placed36Day = -1;
  let activeCap3Day = -1; let activeCap6Day = -1; let activeCap9Day = -1; let activeCap12Day = -1;
  let activeCreatures12Day = -1;
  let completed = false;
  let completionDay = CENSOR;
  let day30: Snapshot | null = null;
  let daysSimulated = 0;
  let awakeTicks = 0;

  const placedThreshold2 = cfg.expansion.tilesPerPlot * 2;
  const placedThreshold3 = cfg.expansion.tilesPerPlot * 3;
  const placedThreshold4 = cfg.expansion.tilesPerPlot * 4;
  const capThresholds = [1, 2, 3, 4].map((k) => k * cfg.expansion.slotsSupportedPerCompletedPlot);

  /** Recompute derived capacity/milestones after any acquisition or expansion. Also detects goal completion. */
  function sync(now: number): void {
    placedTiles = Math.min(tileCopiesOwned, unlockedTileCapacity);
    if (runtimeSlots && runtimeEdition) {
      const cap = parityCapacity({ tilesPerPlot: cfg.expansion.tilesPerPlot, slotsSupportedPerCompletedPlot: cfg.expansion.slotsSupportedPerCompletedPlot, starterSlots: starterSlotEntitlements, edition: runtimeEdition }, placedTiles, slotsPurchased);
      activeCreatureCap = cap.activeSlots;
    } else {
      const completedPlots = Math.floor(placedTiles / cfg.expansion.tilesPerPlot);
      activeCreatureCap = Math.min(purchasedActiveSlots, completedPlots * cfg.expansion.slotsSupportedPerCompletedPlot);
    }
    activeCreaturesNow = Math.min(creatureCopiesTotal, activeCreatureCap);
    if (creaturesDay < 0 && creatureMissingTotal === 0) creaturesDay = now;
    if (habitatDay < 0 && habitatMissingTotal === 0) habitatDay = now;
    if (stylesDay < 0 && stylesMissingTotal === 0) stylesDay = now;
    if (placed18Day < 0 && placedTiles >= placedThreshold2) placed18Day = now;
    if (placed27Day < 0 && placedTiles >= placedThreshold3) placed27Day = now;
    if (placed36Day < 0 && placedTiles >= placedThreshold4) placed36Day = now;
    if (activeCap3Day < 0 && activeCreatureCap >= capThresholds[0]) activeCap3Day = now;
    if (activeCap6Day < 0 && activeCreatureCap >= capThresholds[1]) activeCap6Day = now;
    if (activeCap9Day < 0 && activeCreatureCap >= capThresholds[2]) activeCap9Day = now;
    if (activeCap12Day < 0 && activeCreatureCap >= capThresholds[3]) activeCap12Day = now;
    if (activeCreatures12Day < 0 && activeCreaturesNow >= fixture.goal.requiredActiveCreatures) activeCreatures12Day = now;
    if (capacityDay < 0 && placedTiles >= fixture.goal.requiredPlacedTiles && activeCreaturesNow >= fixture.goal.requiredActiveCreatures) capacityDay = now;
    if (!completed && creatureMissingTotal === 0 && habitatMissingTotal === 0 && stylesMissingTotal === 0 && (!fixture.goal.requiresCapacityForCompletion || capacityDay >= 0)) {
      completed = true;
      completionDay = now;
    }
  }

  /** Highest-multiplier owned roster up to the current usable slot cap. */
  function roster(): { rate: number; active: number } {
    let slots = activeCreatureCap;
    let weighted = 0;
    let active = 0;
    for (let r = 4; r >= 0 && slots > 0; r--) {
      const owned = creatureCopiesByRarity[r];
      if (owned <= 0) continue;
      const take = owned < slots ? owned : slots;
      weighted += take * mult[r];
      active += take;
      slots -= take;
    }
    return { rate: weighted * cfg.income.commonPerHour, active };
  }

  function creditEarned(amount: number, offline: boolean): void {
    lifetimeEarned += amount;
    if (offline) offlineEarned += amount; else onlineEarned += amount;
    const toOptional = amount * strategy.optionalShare;
    const toSavings = amount * strategy.savingsShare;
    optionalFund += toOptional;
    savings += toSavings;
    wallet += amount - toOptional - toSavings;
  }

  /** Optional fund buys the next item in its cycling menu as soon as it can afford it. */
  function tryBuyOptional(): void {
    if (optionalMenu.length === 0) return;
    let guard = 0;
    while (optionalFund + precision >= optionalMenu[optionalMenuIndex].cost) {
      const item = optionalMenu[optionalMenuIndex];
      optionalFund -= item.cost;
      if (optionalFund < 0 && optionalFund > -1e-7) optionalFund = 0;
      optionalPurchaseCounts[item.id] = (optionalPurchaseCounts[item.id] ?? 0) + 1;
      if (item.kind === 'creative') spentCreative += item.cost; else spentExperiences += item.cost;
      optionalMenuIndex = (optionalMenuIndex + 1) % optionalMenu.length;
      if (++guard > 1000000) throw new Error('optional purchase loop guard exceeded');
    }
  }

  /** Weighted natural rarity roll. */
  function rollNatural(weights: number[], total: number): number {
    const tick = rng.weightedIndex(total);
    let acc = 0;
    for (let r = 0; r < weights.length; r++) {
      acc += weights[r];
      if (tick < acc) return r;
    }
    return weights.length - 1;
  }

  function currentThemeIndex(): number {
    for (let t = 0; t < themeRemaining.length; t++) if (sum5(themeRemaining[t]) > 0) return t;
    return -1;
  }

  /** Grant one tile copy; placement happens automatically in the next sync. */
  function addTileCopy(): void { tileCopiesOwned++; }

  function resolveCreatureTier(tier: number): void {
    if (creatureRemaining[tier] > 0) {
      creatureRemaining[tier]--; creatureMissingTotal--;
      creatureOwnedByRarity[tier]++; creaturesOwned++;
      creatureCopiesByRarity[tier]++; creatureCopiesTotal++;
      newFromPulls.creature[tier]++;
    } else {
      duplicates.creature[tier]++; duplicatesTotal++;
      // Runtime keeps duplicate creature eggs (duplicate: 'keep'). The simulated player either trades the spare before it hatches for Stardust
      // (exchange-pre-hatch) or hatches it into an extra roster copy (hatch). A hatched creature can never be recycled.
      if (creatureSparePolicy === 'hatch') {
        creatureCopiesByRarity[tier]++; creatureCopiesTotal++; creatureSparesHatched++;
      } else {
        const ret = returnByRarity[tier]; dust += ret; dustEarned += ret; dustSources.creatureSparesExchanged += ret;
      }
    }
  }

  function resolveHabitatTier(themeIdx: number, tier: number): void {
    const remaining = themeRemaining[themeIdx][tier];
    if (remaining > 0) {
      const remTile = themeRemainingTiles[themeIdx][tier];
      let isTile: boolean;
      if (remTile <= 0) isTile = false;
      else if (remTile === remaining) isTile = true;
      else isTile = rng.nextFloat() < remTile / remaining;
      themeRemaining[themeIdx][tier] = remaining - 1;
      habitatRemaining[tier]--; habitatMissingTotal--; habitatOwned++;
      newFromPulls.habitat[tier]++;
      if (isTile) { themeRemainingTiles[themeIdx][tier] = remTile - 1; habitatRemainingTiles[tier]--; addTileCopy(); }
    } else {
      duplicates.habitat[tier]++; duplicatesTotal++;
      const ret = returnByRarity[tier];
      const totalItems = themeOriginal[themeIdx][tier];
      const totalTiles = themeOriginalTiles[themeIdx][tier];
      if (parity) {
        // Runtime keeps duplicate habitat rewards (duplicate: 'keep'): a spare copy is handed over and no Stardust is credited at draw time.
        // The spare is an actual owned entry of that rarity, picked uniformly among all entries; it is a tile with probability totalTiles/totalItems.
        const isTile = totalTiles <= 0 ? false : totalTiles === totalItems ? true : rng.nextFloat() < totalTiles / totalItems;
        if (habitatSparePolicy === 'recycle-immediately') {
          // Unplaced spares can be recycled immediately for the same return table; the recycled instance is gone and adds no tile.
          dust += ret; dustEarned += ret; dustSources.habitatSparesRecycled += ret;
        } else if (isTile && runtimeEdition && tileCopiesOwned < runtimeEdition.maxTiles) {
          // Keep useful tile copies until the board can be filled; no Stardust for a kept spare.
          addTileCopy(); habitatSparesKeptAsTiles++;
        } else {
          // Objects (never placed as tiles) and tile spares beyond the board ceiling are recycled for Stardust instead of kept.
          dust += ret; dustEarned += ret; dustSources.habitatSparesRecycled += ret;
        }
      } else {
        // LEGACY v1/v2 MODEL (kept only for archived candidate reruns): a duplicate roll returning Stardust that resolves to a tile reward
        // still supplies one placeable copy; duplicates that resolve to decorative objects do not. Synthetic fixture is all tiles.
        dust += ret; dustEarned += ret;
        if (totalTiles > 0) {
          const isTile = totalTiles === totalItems ? true : rng.nextFloat() < totalTiles / totalItems;
          if (isTile) addTileCopy();
        }
      }
    }
  }

  function resolveStyleTier(tier: number): void {
    if (styleRemaining[tier] > 0) {
      styleRemaining[tier]--; stylesMissingTotal--; stylesOwned++;
      newFromPulls.style[tier]++;
    } else {
      duplicates.style[tier]++; duplicatesTotal++;
      const ret = returnByRarity[tier]; dust += ret; dustEarned += ret; dustSources.styleDuplicates += ret;
    }
  }

  /** Creature rarity with epic+ / legendary hard pity. Natural higher tiers reset lower counters. */
  function chooseCreatureTier(): number {
    if (pityModel === 'runtime-guarantee-floor') {
      // Runtime drawGacha: if any tracked counter is due, the roll is re-weighted among tiers at or above the highest due floor.
      const due = dueGuarantee(creaturePityRules, creatureSince);
      if (due) {
        if (due.key === 'legendary') pityForced.creatureLegendary++; else pityForced.creatureEpicPlus++;
      }
      const tier = weightedPickAtOrAbove(creatureWeights, due ? due.rank : -1, rng.nextFloat());
      creatureSince = nextPitySince(creaturePityRules, creatureSince, tier);
      return tier;
    }
    const natural = rollNatural(creatureWeights, creatureWeightTotal);
    let force = -1;
    if (cLegendMiss + 1 >= cfg.machines.creature.pity.legendary) force = 4;
    else if (cEpicMiss + 1 >= cfg.machines.creature.pity.epicPlus) force = 3;
    let tier = natural;
    if (force > tier) {
      tier = force;
      if (tier === 4) pityForced.creatureLegendary++; else pityForced.creatureEpicPlus++;
    }
    if (tier >= 3) cEpicMiss = 0; else cEpicMiss++;
    if (tier === 4) cLegendMiss = 0; else cLegendMiss++;
    return tier;
  }

  /** Habitat rarity with rare+ (10) / epic+ (20) / legendary (60) hard pity, counters per selected theme. */
  function chooseHabitatTier(themeIdx: number): number {
    if (pityModel === 'runtime-guarantee-floor') {
      // Runtime keeps independent counters per theme pool; the floor is the highest due tier and the draw is re-weighted among tiers >= floor.
      const since = habitatSinceByTheme[themeIdx];
      const due = dueGuarantee(habitatPityRules, since);
      if (due) {
        if (due.key === 'legendary') pityForced.habitatLegendary++;
        else if (due.key === 'epic') pityForced.habitatEpicPlus++;
        else pityForced.habitatRarePlus++;
      }
      const tier = weightedPickAtOrAbove(habitatWeights, due ? due.rank : -1, rng.nextFloat());
      habitatSinceByTheme[themeIdx] = nextPitySince(habitatPityRules, since, tier);
      return tier;
    }
    if (hPityTheme !== themeIdx) { hRareMiss = 0; hEpicMiss = 0; hLegendMiss = 0; hPityTheme = themeIdx; }
    const natural = rollNatural(habitatWeights, habitatWeightTotal);
    let force = -1;
    if (hLegendMiss + 1 >= cfg.machines.habitat.pity.legendary) force = 4;
    else if (hEpicMiss + 1 >= cfg.machines.habitat.pity.epicPlus) force = 3;
    else if (hRareMiss + 1 >= cfg.machines.habitat.pity.rarePlus) force = 2;
    let tier = natural;
    if (force > tier) {
      tier = force;
      if (tier === 4) pityForced.habitatLegendary++;
      else if (tier === 3) pityForced.habitatEpicPlus++;
      else pityForced.habitatRarePlus++;
    }
    if (tier >= 2) hRareMiss = 0; else hRareMiss++;
    if (tier >= 3) hEpicMiss = 0; else hEpicMiss++;
    if (tier === 4) hLegendMiss = 0; else hLegendMiss++;
    return tier;
  }

  /** Exchange Stardust for missing collectibles, saving for the highest-priority missing rarity until affordable. */
  function tryRedeem(now: number): void {
    if (!cfg.duplicates.exchange.enabled || !strategy.stardustExchange) return;
    let guard = 0;
    while (!completed) {
      let chosenRarity = -1;
      for (const r of rarityPriority) {
        if (creatureRemaining[r] > 0 || habitatRemaining[r] > 0 || styleRemaining[r] > 0) { chosenRarity = r; break; }
      }
      if (chosenRarity < 0) break;
      const cost = costByRarity[chosenRarity];
      if (!(cost > 0) || dust + precision < cost) break;
      let redeemed = false;
      for (const machine of machinePriority) {
        if (machine === 0 && creatureRemaining[chosenRarity] > 0) {
          dust -= cost; dustSpent += cost; exchanges[chosenRarity]++; exchangesByMachine[0]++; exchangesTotal++;
          creatureRemaining[chosenRarity]--; creatureMissingTotal--; creatureOwnedByRarity[chosenRarity]++; creaturesOwned++;
          creatureCopiesByRarity[chosenRarity]++; creatureCopiesTotal++;
          redeemed = true; break;
        }
        if (machine === 1 && habitatRemaining[chosenRarity] > 0) {
          let themeIdx = -1;
          for (let t = 0; t < themeRemaining.length; t++) if (themeRemaining[t][chosenRarity] > 0) { themeIdx = t; break; }
          if (themeIdx >= 0) {
            dust -= cost; dustSpent += cost; exchanges[chosenRarity]++; exchangesByMachine[1]++; exchangesTotal++;
            themeRemaining[themeIdx][chosenRarity]--; habitatRemaining[chosenRarity]--; habitatMissingTotal--; habitatOwned++;
            // Prefer a placeable tile within the chosen rarity while any tile reward of that rarity is still missing.
            if (themeRemainingTiles[themeIdx][chosenRarity] > 0) { themeRemainingTiles[themeIdx][chosenRarity]--; habitatRemainingTiles[chosenRarity]--; addTileCopy(); }
            redeemed = true; break;
          }
        }
        if (machine === 2 && styleRemaining[chosenRarity] > 0) {
          dust -= cost; dustSpent += cost; exchanges[chosenRarity]++; exchangesByMachine[2]++; exchangesTotal++;
          styleRemaining[chosenRarity]--; stylesMissingTotal--; stylesOwned++;
          redeemed = true; break;
        }
      }
      if (!redeemed) break;
      if (dust < 0 && dust > -1e-7) dust = 0;
      sync(now);
      if (++guard > 1000000) throw new Error('stardust redemption loop guard exceeded');
    }
  }

  function buyPull(machine: number, now: number): void {
    const cost = costs[machine];
    wallet -= cost;
    if (machine === 0) spentCreature += cost; else if (machine === 1) spentHabitat += cost; else spentStyle += cost;
    pullsTotal[machine]++;
    if (machine === 0) {
      const tier = chooseCreatureTier(); pulls.creature[tier]++;
      resolveCreatureTier(tier);
    } else if (machine === 1) {
      const themeIdx = currentThemeIndex();
      if (themeIdx < 0) throw new Error('habitat pull requested with no incomplete theme');
      const tier = chooseHabitatTier(themeIdx); pulls.habitat[tier]++;
      resolveHabitatTier(themeIdx, tier);
    } else {
      const tier = parity ? weightedPickAtOrAbove(styleWeights, -1, rng.nextFloat()) : rollNatural(styleWeights, styleWeightTotal); pulls.style[tier]++;
      resolveStyleTier(tier);
    }
    sync(now);
    tryRedeem(now);
  }

  function machineMissing(machine: number): number {
    return machine === 0 ? creatureMissingTotal : machine === 1 ? habitatMissingTotal : stylesMissingTotal;
  }

  let interleavePointer = 0;
  /** Spend the spendable wallet: next expansion tier first (whenever affordable), then pulls by the strategy's policy. */
  function trySpend(now: number): void {
    let guard = 0;
    while (!completed) {
      if (runtimeSlots && slotsPurchased < slotCosts.length && wallet + precision >= slotCosts[slotsPurchased]) {
        // Runtime Player.nextSlotOffer(): one entitlement at a time, in slotPrices order, charged when the next key is bought.
        const cost = slotCosts[slotsPurchased];
        wallet -= cost; if (wallet < 0 && wallet > -1e-7) wallet = 0;
        spentExpansion += cost;
        slotsPurchased++; tiersPurchased = slotsPurchased;
        slotPurchaseDays.push(now);
        if (slotPurchaseDays.length <= 3) expandedTierDays[slotPurchaseDays.length - 1] = now;
        // Entitlements may run ahead of completed plots; they never raise the tile ceiling (edition.maxTiles is fixed by the runtime).
        purchasedActiveSlots = starterSlotEntitlements + slotsPurchased;
        sync(now);
        if (++guard > 1000000) throw new Error('spending loop guard exceeded');
        continue;
      }
      if (!runtimeSlots && tiersPurchased < legacyTiers.length && wallet + precision >= tierCosts[tiersPurchased]) {
        const cost = tierCosts[tiersPurchased];
        const tier = legacyTiers[tiersPurchased];
        wallet -= cost; if (wallet < 0 && wallet > -1e-7) wallet = 0;
        spentExpansion += cost;
        expandedTierDays[tiersPurchased] = now;
        tiersPurchased++;
        unlockedTileCapacity = tier.tileCapacity;
        purchasedActiveSlots = tier.purchasedActiveSlots;
        sync(now);
        if (++guard > 1000000) throw new Error('spending loop guard exceeded');
        continue;
      }
      if (strategy.pullPolicy === 'creature-first') {
        let machine = -1;
        if (creatureMissingTotal > 0) machine = 0; else if (habitatMissingTotal > 0) machine = 1; else if (stylesMissingTotal > 0) machine = 2;
        if (machine < 0 || wallet + precision < costs[machine]) break;
        buyPull(machine, now);
      } else {
        let machine = -1;
        for (let k = 0; k < 3; k++) {
          const idx = (interleavePointer + k) % 3;
          if (machineMissing(idx) > 0) { machine = idx; break; }
        }
        if (machine < 0) break;
        if (wallet + precision < costs[machine]) break; // waits/saves for the next machine in the rotation
        interleavePointer = (machine + 1) % 3;
        buyPull(machine, now);
      }
      if (++guard > 1000000) throw new Error('spending loop guard exceeded');
    }
  }

  function capture(day: number): Snapshot {
    return {
      day,
      lifetimeEarned, offlineEarned, luckyIncome, luckyEvents,
      wallet, savings, optionalFund, dewBalance: wallet + savings + optionalFund,
      dustBalance: dust, dustEarned, dustSpent,
      spentTotal: spentCreature + spentHabitat + spentStyle + spentExpansion + spentCreative + spentExperiences,
      spentCreature, spentHabitat, spentStyle, spentExpansion, spentCreative, spentExperiences,
      pullsCreature: pullsTotal[0], pullsHabitat: pullsTotal[1], pullsStyle: pullsTotal[2],
      duplicatesTotal, exchangesTotal, tiersPurchased,
      activeTiles: placedTiles, activeCreatureCap, activeCreatures: activeCreaturesNow,
      creaturesOwned, habitatOwned, stylesOwned,
    };
  }

  // ------------------------------------------------------------------ deterministic day/hour loop
  sync(0);
  if (parity) {
    // Trial profile starterTickets: one free Creature Egg ticket for a save that has never touched the machines. It is drawn before the first awake hour.
    const freeCreatureTickets = cfg.starterTickets?.creature ?? 0;
    for (let i = 0; i < freeCreatureTickets; i++) {
      pullsTotal[0]++;
      const tier = chooseCreatureTier(); pulls.creature[tier]++;
      resolveCreatureTier(tier);
      sync(0);
    }
    if (freeCreatureTickets > 0) tryRedeem(0);
  }
  const luckyShare = cfg.income.shares.lucky;
  const stochasticLucky = cfg.income.luckyEvents.mode === 'stochastic-mean-preserving';
  const luckyChance = cfg.income.luckyEvents.chancePerAwakeHour;
  const luckyPayout = cfg.income.luckyEvents.payoutMultipleOfHourlyRate;
  let lastDayRun = 0;
  for (let day = 1; day <= horizonDays && !completed; day++) {
    lastDayRun = day;
    const dayStart = day - 1;
    for (let h = 1; h <= playHours && !completed; h++) {
      const now = dayStart + h / 24;
      awakeTicks++;
      const fullRate = roster().rate;
      let earned: number;
      if (stochasticLucky) {
        earned = fullRate * (1 - luckyShare);
        if (luckyChance > 0 && rng.nextFloat() < luckyChance) {
          const windfall = fullRate * luckyPayout;
          earned += windfall; luckyIncome += windfall; luckyEvents++;
        }
      } else {
        earned = fullRate; // deterministic mode pays the reference total every awake hour with no lucky variance
      }
      creditEarned(earned, false);
      tryBuyOptional();
      trySpend(now);
    }
    if (completed) break;
    const gap = 24 - playHours;
    if (gap > 0 && offlineEff > 0) {
      const fullRate = roster().rate;
      let offlineAmount: number;
      if (parity) {
        // Ledger.offline: floor(min(gap minutes, cap hours x 60) x ratePerMinute x efficiency); cap168h in the trial runtime profile.
        offlineAmount = runtimeOfflinePoints(fullRate, gap, offlineEff, cfg.income.offlineCapHours);
      } else {
        let hours = gap;
        if (cfg.income.offlineCapHours !== null) hours = Math.min(hours, cfg.income.offlineCapHours);
        offlineAmount = fullRate * offlineEff * hours;
      }
      if (offlineAmount > 0) {
        creditEarned(offlineAmount, true);
        tryBuyOptional();
      }
    }
    if (day === 30 && !completed) day30 = capture(30);
  }
  daysSimulated = completed ? Math.ceil(completionDay - 1e-12) : lastDayRun;

  const dayOrCensor = (d: number): number => (d < 0 ? CENSOR : d);
  const creaturesDayOut = dayOrCensor(creaturesDay);
  const habitatDayOut = dayOrCensor(habitatDay);
  const stylesDayOut = dayOrCensor(stylesDay);
  const capacityDayOut = dayOrCensor(capacityDay);
  let coreDay = Math.max(creaturesDayOut, habitatDayOut);
  if (fixture.goal.requiresCapacityForCompletion) coreDay = Math.max(coreDay, capacityDayOut);

  const spentTotal = spentCreature + spentHabitat + spentStyle + spentExpansion + spentCreative + spentExperiences;
  const dewBalance = wallet + savings + optionalFund;
  const dustConservationOk = Math.abs(dustEarned - dustSpent - dust) <= 1e-7;
  const dewConservationOk = Math.abs(lifetimeEarned - spentTotal - dewBalance) <= Math.max(1e-6, lifetimeEarned * 1e-12);
  return {
    seed,
    completed,
    completionDay: completed ? completionDay : CENSOR,
    coreDay,
    creaturesDay: creaturesDayOut,
    habitatDay: habitatDayOut,
    stylesDay: stylesDayOut,
    capacityDay: capacityDayOut,
    daysSimulated,
    awakeTicks,
    expandedTierDays: [dayOrCensor(expandedTierDays[0]), dayOrCensor(expandedTierDays[1]), dayOrCensor(expandedTierDays[2])],
    ...(runtimeSlots ? { slotPurchaseDays: [...slotPurchaseDays], slotsPurchased } : {}),
    ...(parity ? { dustSources: { ...dustSources }, habitatSparesKeptAsTiles, creatureSparesHatched } : {}),
    placed18Day: placed18Day, placed27Day: placed27Day, placed36Day: placed36Day,
    activeCap3Day: activeCap3Day, activeCap6Day: activeCap6Day, activeCap9Day: activeCap9Day, activeCap12Day: activeCap12Day,
    activeCreatures12Day: activeCreatures12Day,
    lifetimeEarned, offlineEarned, luckyIncome, luckyEvents, onlineEarned,
    wallet, savings, optionalFund, dewBalance,
    spentTotal, spentCreature, spentHabitat, spentStyle, spentExpansion, spentCreative, spentExperiences,
    pulls, duplicates, newFromPulls, pityForced,
    dustEarned, dustSpent, dustBalance: dust,
    exchanges, exchangesByMachine,
    optionalPurchaseCounts,
    tiersPurchased, activeTiles: placedTiles, activeCreatureCap, activeCreatures: activeCreaturesNow,
    creaturesOwned, habitatOwned, stylesOwned,
    dustConservationOk, dewConservationOk, day30,
  };
}
