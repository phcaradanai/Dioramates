/**
 * Dioramates R03 simulation — shared types. Pure data shapes only; no runtime I/O.
 * These are SIMULATION contracts for the candidate-model harness, not live game schema.
 */

export const RARITY_KEYS = ['common', 'uncommon', 'rare', 'epic', 'legendary'] as const;
export type RarityKey = (typeof RARITY_KEYS)[number];
export type RarityCounts = [number, number, number, number, number];
export type MachineKey = 'creature' | 'habitat' | 'style';
export type OptionalKind = 'creative' | 'experience';
export type OptionalMenuId = 'creative' | 'experiences' | 'mixed';
export type PullPolicy = 'creature-first' | 'interleaved';
export type ModelRulesProfile = 'legacy-v2' | 'runtime-parity-c18';
export type PityModel = 'legacy-natural-then-floor' | 'runtime-guarantee-floor';
export type CreatureSparePolicy = 'exchange-pre-hatch' | 'hatch';
export type HabitatSparePolicy = 'place-first-then-recycle' | 'recycle-immediately';

export interface CandidateConfig {
  schema: string;
  schemaVersion: number;
  configVersion: string;
  status: string;
  title: string;
  /** Optional rules profile. Absent = legacy-v2 (keeps archived v1/v2 candidates reproducible). runtime-parity-c18 switches on runtime-observed rules. */
  modelRules?: ModelRulesProfile;
  provenance: { source: string; value: string }[];
  currencies: Record<string, string>;
  income: {
    commonPerHour: number;
    rarityMultipliers: Record<RarityKey, number>;
    shares: { passive: number; activity: number; harmony: number; lucky: number };
    luckyEvents: {
      mode: 'stochastic-mean-preserving' | 'deterministic';
      chancePerAwakeHour: number;
      payoutMultipleOfHourlyRate: number;
      note: string;
    };
    offlineEfficiency: number;
    offlineCapHours: number | null;
    note: string;
  };
  machines: {
    creature: {
      label: string;
      cost: number;
      rarityWeights: Record<RarityKey, number>;
      pity: { epicPlus: number; legendary: number };
    };
    habitat: {
      label: string;
      cost: number;
      rarityWeights: Record<RarityKey, number>;
      pity: { rarePlus: number; epicPlus: number; legendary: number };
    };
    style: {
      label: string;
      cost: number;
      rarityWeights: Record<RarityKey, number>;
      pity: null;
    };
  };
  /** runtime-parity-c18 only: free trial starter machine tickets consumed once before the first awake hour (r06 trial profile: one creature ticket). */
  starterTickets?: { creature?: number; habitat?: number; style?: number };
  selection: { policy: string; note: string };
  duplicates: {
    stardustReturn: Record<RarityKey, number>;
    exchangeCost: Record<RarityKey, number>;
    /** runtime-parity-c18 only: how real runtime spare copies are handled by the simulated player. */
    sparePolicies?: {
      /** Runtime keeps duplicate creature eggs unhatched; the player may trade the spare pre-hatch for Stardust or hatch it (then it can never be recycled). */
      creature: CreatureSparePolicy;
      /** Runtime keeps duplicate habitat copies; unplaced spares can be recycled for Stardust, or placed. */
      habitat: HabitatSparePolicy;
      /** Runtime style duplicates are recycled to Stardust inside the draw. */
      style: 'automatic-recycle';
    };
    exchange: {
      enabled: boolean;
      rarityPriority: RarityKey[];
      machinePriority: MachineKey[];
      note: string;
    };
  };
  expansion: {
    modelAssumption: boolean;
    label: string;
    /** Absent = bundled-tiers (legacy-v2). runtime-slots = separately priced entitlements + plot-supported capacity. */
    mode?: 'bundled-tiers' | 'runtime-slots';
    starter: { placedTiles: number; activeCreatureSlots: number };
    tilesPerPlot: number;
    slotsSupportedPerCompletedPlot: number;
    costScale: number;
    /** Legacy bundled packages (bundled-tiers mode only). */
    tiers?: ExpansionTier[];
    /** runtime-slots mode: awake-slot entitlements owned at the start (same as starter.activeCreatureSlots). */
    starterSlots?: number;
    /** runtime-slots mode: Dew price of each further entitlement, in purchase order. */
    slotPrices?: number[];
    /** runtime-slots mode: edition rule (plot ceiling, tile ceiling, active cap). */
    edition?: { id: string; maxPlots: number; maxTiles: number; activeCap: number };
    purchasePolicy: string;
    placementPolicy: string;
  };
  /** runtime-parity-c18: rarity-floor semantics. Default in that profile is runtime-guarantee-floor. */
  rules?: { pity: PityModel };
  optionalSpending: {
    modelAssumption: boolean;
    label: string;
    items: OptionalItem[];
    menus: Record<OptionalMenuId, string[]>;
  };
}

export interface ExpansionTier {
  id: string;
  label: string;
  cost: number;
  tileCapacity: number;
  purchasedActiveSlots: number;
}

export interface OptionalItem {
  id: string;
  kind: OptionalKind;
  label: string;
  cost: number;
  provenance: string;
}

export interface StrategyConfig {
  id: string;
  label: string;
  description: string;
  expansionPolicy: 'asap';
  pullPolicy: PullPolicy;
  optionalShare: number;
  savingsShare: number;
  optionalMenu: 'none' | OptionalMenuId;
  stardustExchange: boolean;
}

export interface StrategyFile {
  schema: string;
  schemaVersion: number;
  version: string;
  status: string;
  note: string;
  strategies: StrategyConfig[];
}

export interface FixtureTheme {
  id: string;
  /** Items authored in this theme/pool by rarity. */
  totalByRarity: RarityCounts;
  /** How many of those are placeable tile rewards (the rest are decorative objects). */
  tileByRarity: RarityCounts;
  /** True when the starter world already owns every item of this theme. */
  starterOwned: boolean;
}

export interface FixtureGoal {
  requiresCapacityForCompletion: boolean;
  requiredPlacedTiles: number;
  requiredActiveCreatures: number;
  completionDefinition: string;
  coreDefinition: string;
}

export interface CatalogFixture {
  id: string;
  label: string;
  synthetic: boolean;
  kind: 'synthetic-full-base' | 'actual-catalog-snapshot';
  notice: string;
  creature: {
    totalByRarity: RarityCounts;
    starterOwned: { rarity: number; count: number; label: string };
  };
  habitat: {
    themes: FixtureTheme[];
    starterOwnedTiles: number;
    selection: 'sequential-selected-theme' | 'single-compatibility-pool';
    note: string;
  };
  style: { totalByRarity: RarityCounts };
  goal: FixtureGoal;
  /** Counts displayed in evidence; never inferred by the engine. */
  counts: Record<string, number | boolean | string>;
  fingerprint: string;
}

export interface Scenario {
  strategy: StrategyConfig;
  playHoursPerDay: number;
  offlineEfficiency: number;
}

export interface Snapshot {
  day: number;
  lifetimeEarned: number;
  offlineEarned: number;
  luckyIncome: number;
  luckyEvents: number;
  wallet: number;
  savings: number;
  optionalFund: number;
  dewBalance: number;
  dustBalance: number;
  dustEarned: number;
  dustSpent: number;
  spentTotal: number;
  spentCreature: number;
  spentHabitat: number;
  spentStyle: number;
  spentExpansion: number;
  spentCreative: number;
  spentExperiences: number;
  pullsCreature: number;
  pullsHabitat: number;
  pullsStyle: number;
  duplicatesTotal: number;
  exchangesTotal: number;
  tiersPurchased: number;
  activeTiles: number;
  activeCreatureCap: number;
  activeCreatures: number;
  creaturesOwned: number;
  habitatOwned: number;
  stylesOwned: number;
}

export interface RunResult {
  seed: number;
  /** Completed primary goal within the horizon. */
  completed: boolean;
  /** Completion day (fractional, day 1 = first day) or horizonDays + 1 when censored. */
  completionDay: number;
  coreDay: number;
  creaturesDay: number;
  habitatDay: number;
  stylesDay: number;
  capacityDay: number;
  daysSimulated: number;
  awakeTicks: number;
  expandedTierDays: [number, number, number];
  /** runtime-parity mode only: fractional day of every awake-slot entitlement purchase, in order. */
  slotPurchaseDays?: number[];
  /** runtime-parity mode only: number of awake-slot entitlements purchased beyond the starter grant. */
  slotsPurchased?: number;
  /** runtime-parity mode only: Stardust provenance so conservation and spare policies can be checked directly. */
  dustSources?: { creatureSparesExchanged: number; habitatSparesRecycled: number; styleDuplicates: number };
  /** runtime-parity mode only: duplicate habitat tile copies that were kept as placeable copies instead of recycled. */
  habitatSparesKeptAsTiles?: number;
  /** runtime-parity mode only: duplicate creature eggs that were hatched (kept as extra roster copies) instead of traded. */
  creatureSparesHatched?: number;
  placed18Day: number;
  placed27Day: number;
  placed36Day: number;
  activeCap3Day: number;
  activeCap6Day: number;
  activeCap9Day: number;
  activeCap12Day: number;
  activeCreatures12Day: number;
  /** Lifetime income at completion/censor. */
  lifetimeEarned: number;
  offlineEarned: number;
  luckyIncome: number;
  luckyEvents: number;
  onlineEarned: number;
  wallet: number;
  savings: number;
  optionalFund: number;
  dewBalance: number;
  spentTotal: number;
  spentCreature: number;
  spentHabitat: number;
  spentStyle: number;
  spentExpansion: number;
  spentCreative: number;
  spentExperiences: number;
  pulls: Record<MachineKey, RarityCounts>;
  duplicates: Record<MachineKey, RarityCounts>;
  newFromPulls: Record<MachineKey, RarityCounts>;
  pityForced: {
    creatureEpicPlus: number;
    creatureLegendary: number;
    habitatRarePlus: number;
    habitatEpicPlus: number;
    habitatLegendary: number;
  };
  dustEarned: number;
  dustSpent: number;
  dustBalance: number;
  exchanges: RarityCounts;
  exchangesByMachine: [number, number, number];
  optionalPurchaseCounts: Record<string, number>;
  tiersPurchased: number;
  activeTiles: number;
  activeCreatureCap: number;
  activeCreatures: number;
  creaturesOwned: number;
  habitatOwned: number;
  stylesOwned: number;
  dustConservationOk: boolean;
  dewConservationOk: boolean;
  /** State at the end of day 30 when the run was still collecting then; null when completion happened on/before day 30. */
  day30: Snapshot | null;
}
