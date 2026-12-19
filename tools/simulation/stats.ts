/**
 * R03 simulation aggregation: pure statistics over RunResult arrays (no I/O).
 */
import { RARITY_KEYS, type MachineKey, type RarityKey, type RunResult } from './types.ts';

export function mean(values: readonly number[]): number {
  if (!values.length) return NaN;
  let s = 0; for (const v of values) s += v; return s / values.length;
}

/** R type-7 linear-interpolated quantile over an ascending-sorted copy. */
export function quantile(values: readonly number[], p: number): number {
  if (!values.length) return NaN;
  if (!(p >= 0 && p <= 1)) throw new Error(`quantile p must be in 0..1, got ${p}`);
  const a = [...values].sort((x, y) => x - y);
  const pos = (a.length - 1) * p;
  const lo = Math.floor(pos); const hi = Math.ceil(pos);
  return lo === hi ? a[lo] : a[lo] + (a[hi] - a[lo]) * (pos - lo);
}

export function round(value: number, digits = 4): number {
  if (!Number.isFinite(value)) return value;
  const f = 10 ** digits;
  return Math.round((value + Number.EPSILON) * f) / f;
}

export interface DayStats {
  reached: number;
  reachedShare: number;
  p10: number | null; p50: number | null; p90: number | null; p95: number | null; p99: number | null; min: number | null; max: number | null; mean: number | null;
}

const DAY_KEYS = ['p10', 'p50', 'p90', 'p95', 'p99'] as const;
/** Day distribution over reached runs only. Censored runs (sentinel > horizonDays) are counted in reachedShare, never imputed as completions. */
export function dayStats(values: readonly number[], horizonDays: number): DayStats {
  const reached = values.filter((v) => v <= horizonDays + 1e-12);
  const out: DayStats = { reached: reached.length, reachedShare: round(reached.length / values.length, 6), p10: null, p50: null, p90: null, p95: null, p99: null, min: null, max: null, mean: null };
  if (!reached.length) return out;
  const sorted = [...reached].sort((a, b) => a - b);
  for (const key of DAY_KEYS) { const p = Number(key.slice(1)) / 100; const pos = (sorted.length - 1) * p; const lo = Math.floor(pos); const hi = Math.ceil(pos); out[key] = round(lo === hi ? sorted[lo] : sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo), 3); }
  out.min = round(sorted[0], 3); out.max = round(sorted[sorted.length - 1], 3); out.mean = round(mean(sorted), 3);
  return out;
}

export interface DistStats { mean: number; p10: number; p50: number; p90: number; p95?: number; p99?: number; }
export function distStats(values: readonly number[], extended = false): DistStats {
  const base: DistStats = { mean: round(mean(values), 3), p10: round(quantile(values, 0.1), 3), p50: round(quantile(values, 0.5), 3), p90: round(quantile(values, 0.9), 3) };
  if (extended) { base.p95 = round(quantile(values, 0.95), 3); base.p99 = round(quantile(values, 0.99), 3); }
  return base;
}

export interface RarityMeans { common: number; uncommon: number; rare: number; epic: number; legendary: number; total: number; }
function rarityMeans(runs: readonly RunResult[], pick: (r: RunResult) => readonly number[]): RarityMeans {
  const m: Record<RarityKey, number> = { common: 0, uncommon: 0, rare: 0, epic: 0, legendary: 0 };
  for (let i = 0; i < RARITY_KEYS.length; i++) { let s = 0; for (const r of runs) s += pick(r)[i]; m[RARITY_KEYS[i]] = round(s / runs.length, 3); }
  return { ...m, total: round(RARITY_KEYS.reduce((s, k) => s + m[k], 0), 3) };
}

export interface Day30SnapshotSummary {
  runs: number;
  means: { lifetimeEarned: number; offlineEarned: number; luckyIncome: number; lifetimeLuckyEvents: number; wallet: number; savings: number; optionalFund: number; dewBalance: number; dustBalance: number; dustEarned: number; dustSpent: number; spentTotal: number; spentCreature: number; spentHabitat: number; spentStyle: number; spentExpansion: number; spentCreative: number; spentExperiences: number; pullsCreature: number; pullsHabitat: number; pullsStyle: number; duplicatesTotal: number; exchangesTotal: number; tiersPurchased: number; activeTiles: number; activeCreatureCap: number; activeCreatures: number; creaturesOwned: number; habitatOwned: number; stylesOwned: number };
  medians: { dewBalance: number; dustBalance: number; creaturesOwned: number; habitatOwned: number; stylesOwned: number };
}

export interface CellSummary {
  meta: {
    fixtureId: string; synthetic: boolean; fixtureLabel: string; strategyId: string; strategyLabel: string; playHoursPerDay: number; offlineEfficiency: number; candidateVersion: string; candidateStatus: string; seedStart: number; seedCount: number; seedEnd: number; horizonDays: number; configHash: string; fixtureFingerprint: string; elapsedMs?: number; runsPerSecond?: number;
  };
  completion: { completed: number; completedShare: number; days: DayStats; byDay: Record<string, number>; meanCompletionDay?: number };
  components: { core: DayStats; creatures: DayStats; habitat: DayStats; styles: DayStats; capacity: DayStats };
  milestones: Record<string, DayStats>;
  expansion: { tierDays: DayStats[]; meanTiersPurchasedByDay30: number; meanTiersPurchasedFinal: number; slotDays?: DayStats[]; meanSlotsPurchasedByDay30?: number; meanSlotsPurchasedFinal?: number };
  pulls: { byMachine: Record<MachineKey, RarityMeans>; byRarity: RarityMeans; totalMean: number; byRarityShare: Record<string, number> };
  newFromPulls: Record<MachineKey, RarityMeans>;
  duplicates: { byMachine: Record<MachineKey, RarityMeans>; byRarity: RarityMeans; totalMean: number; distribution: DistStats; duplicateRate: number };
  pityForced: { creatureEpicPlus: number; creatureLegendary: number; habitatRarePlus: number; habitatEpicPlus: number; habitatLegendary: number; totalMean: number };
  stardust: { earnedMean: number; spentMean: number; balanceFinal: DistStats; exchangesByRarity: RarityMeans; exchangesByMachine: [number, number, number]; exchangesTotalMean: number };
  balances: { finalDew: DistStats; finalDewMean: number; walletMean: number; savingsMean: number; optionalFundMean: number; dustFinal: DistStats; lifetimeEarned: DistStats };
  spending: { totalMean: number; creature: number; habitat: number; style: number; expansion: number; creative: number; experiences: number; sharesOfSpent: { creature: number; habitat: number; style: number; expansion: number; creative: number; experiences: number } };
  offline: { offlineEarnedMean: number; onlineEarnedMean: number; shareOfIncome: DistStats; offlineShareOfLifetimeEarned: number };
  lucky: { eventsMean: number; incomeMean: number; shareOfLifetimeEarned: number };
  optional: { creativeSpendMean: number; experienceSpendMean: number; creativePurchasesMean: number; experiencePurchasesMean: number; countsMeanById: Record<string, number>; optionalFundLeftMean: number };
  finalState: { tiersPurchasedMean: number; activeTilesMean: number; activeCreatureCapMean: number; activeCreaturesMean: number; creaturesOwnedMean: number; habitatOwnedMean: number; stylesOwnedMean: number };
  day30: Day30SnapshotSummary | null;
  invariants: { dustConservationFailures: number; dewConservationFailures: number };
}

export function summarizeRuns(runs: readonly RunResult[], meta: CellSummary['meta']): CellSummary {
  const n = runs.length;
  if (!n) throw new Error('cannot summarize zero runs');
  const H = meta.horizonDays;
  const sums = (pick: (r: RunResult) => number): number => { let s = 0; for (const r of runs) s += pick(r); return s / n; };
  const comp = [runs.map((r) => r.completionDay), runs.map((r) => r.coreDay), runs.map((r) => r.creaturesDay), runs.map((r) => r.habitatDay), runs.map((r) => r.stylesDay), runs.map((r) => r.capacityDay)];
  const completed = runs.filter((r) => r.completed).length;
  const dayKeys = [5, 10, 15, 20, 25, 30, 45, 60, 90, 120, 180, 270, 365];
  const byDay: Record<string, number> = {};
  for (const d of dayKeys) byDay[String(d)] = round(runs.filter((r) => r.completed && r.completionDay <= d + 1e-12).length / n, 6);
  if (H >= 30) byDay['30'] = round(runs.filter((r) => r.completed && r.completionDay <= 30 + 1e-12).length / n, 6);
  const completedDays = runs.filter((r) => r.completed).map((r) => r.completionDay);
  const milestones: Record<string, DayStats> = {
    placed18: dayStats(runs.map((r) => r.placed18Day), H), placed27: dayStats(runs.map((r) => r.placed27Day), H), placed36: dayStats(runs.map((r) => r.placed36Day), H),
    activeCap3: dayStats(runs.map((r) => r.activeCap3Day), H), activeCap6: dayStats(runs.map((r) => r.activeCap6Day), H), activeCap9: dayStats(runs.map((r) => r.activeCap9Day), H), activeCap12: dayStats(runs.map((r) => r.activeCap12Day), H),
    activeCreatures12: dayStats(runs.map((r) => r.activeCreatures12Day), H),
  };
  const machineKeys: MachineKey[] = ['creature', 'habitat', 'style'];
  const pullsByMachine = {} as Record<MachineKey, RarityMeans>;
  for (const k of machineKeys) pullsByMachine[k] = rarityMeans(runs, (r) => r.pulls[k]);
  const pullsByRarity = rarityMeans(runs, (r) => [r.pulls.creature[0] + r.pulls.habitat[0] + r.pulls.style[0], r.pulls.creature[1] + r.pulls.habitat[1] + r.pulls.style[1], r.pulls.creature[2] + r.pulls.habitat[2] + r.pulls.style[2], r.pulls.creature[3] + r.pulls.habitat[3] + r.pulls.style[3], r.pulls.creature[4] + r.pulls.habitat[4] + r.pulls.style[4]]);
  const byRarityShare: Record<string, number> = {};
  for (const k of RARITY_KEYS) byRarityShare[k] = round(pullsByRarity[k] / (pullsByRarity.total || 1), 6);
  const newFromPulls = {} as Record<MachineKey, RarityMeans>;
  for (const k of machineKeys) newFromPulls[k] = rarityMeans(runs, (r) => r.newFromPulls[k]);
  const duplicatesByMachine = {} as Record<MachineKey, RarityMeans>;
  for (const k of machineKeys) duplicatesByMachine[k] = rarityMeans(runs, (r) => r.duplicates[k]);
  const duplicatesByRarity = rarityMeans(runs, (r) => [r.duplicates.creature[0] + r.duplicates.habitat[0] + r.duplicates.style[0], r.duplicates.creature[1] + r.duplicates.habitat[1] + r.duplicates.style[1], r.duplicates.creature[2] + r.duplicates.habitat[2] + r.duplicates.style[2], r.duplicates.creature[3] + r.duplicates.habitat[3] + r.duplicates.style[3], r.duplicates.creature[4] + r.duplicates.habitat[4] + r.duplicates.style[4]]);
  const dupTotals = runs.map((r) => machineKeys.reduce((s, k) => s + r.duplicates[k].reduce((a, b) => a + b, 0), 0));
  const totalDupSum = dupTotals.reduce((a, b) => a + b, 0);
  const totalPullsPerRun = runs.map((r) => machineKeys.reduce((s, k) => s + r.pulls[k].reduce((a, b) => a + b, 0), 0));
  const meanTierDay = (index: number): DayStats => dayStats(runs.map((r) => r.expandedTierDays[index]), H);
  // runtime-parity runs report every separately priced awake-slot purchase (slots beyond the starter entitlement).
  const parityRuns = runs.filter((r) => Array.isArray(r.slotPurchaseDays));
  const slotDays = parityRuns.length === runs.length && runs[0].slotPurchaseDays ? runs[0].slotPurchaseDays.map((_, index) => dayStats(runs.map((r) => r.slotPurchaseDays && r.slotPurchaseDays[index] !== undefined ? r.slotPurchaseDays[index] : H + 1), H)) : undefined;
  const meanSlotsPurchasedByDay30 = parityRuns.length === runs.length ? round(sums((r) => (r.slotPurchaseDays ?? []).filter((d) => d <= 30 + 1e-12).length), 4) : undefined;
  const meanSlotsPurchasedFinal = parityRuns.length === runs.length ? round(sums((r) => r.slotsPurchased ?? 0), 4) : undefined;
  const totalSpentMean = sums((r) => r.spentTotal);
  const spendShare = (v: number): number => round(v / (totalSpentMean || 1), 6);
  const spendMeans = { totalMean: round(totalSpentMean, 3), creature: round(sums((r) => r.spentCreature), 3), habitat: round(sums((r) => r.spentHabitat), 3), style: round(sums((r) => r.spentStyle), 3), expansion: round(sums((r) => r.spentExpansion), 3), creative: round(sums((r) => r.spentCreative), 3), experiences: round(sums((r) => r.spentExperiences), 3) };
  const spentShares = { creature: spendShare(spendMeans.creature), habitat: spendShare(spendMeans.habitat), style: spendShare(spendMeans.style), expansion: spendShare(spendMeans.expansion), creative: spendShare(spendMeans.creative), experiences: spendShare(spendMeans.experiences) };
  const offlineShareArr = runs.map((r) => (r.lifetimeEarned > 0 ? r.offlineEarned / r.lifetimeEarned : 0));
  const lifetimeEarnedSum = runs.reduce((s, r) => s + r.lifetimeEarned, 0);
  const dustBalanceArr = runs.map((r) => r.dustBalance);
  const countsMean: Record<string, number> = {};
  for (const id of Object.keys(runs[0].optionalPurchaseCounts)) { let s = 0; for (const r of runs) s += r.optionalPurchaseCounts[id] ?? 0; countsMean[id] = round(s / n, 4); }
  const optionalCreativeCounts = runs.reduce((s, r) => s + Object.entries(r.optionalPurchaseCounts).reduce((a, [id, c]) => a + (id.startsWith('creative_') ? c : 0), 0), 0) / n;
  const optionalExperienceCounts = runs.reduce((s, r) => s + Object.entries(r.optionalPurchaseCounts).reduce((a, [id, c]) => a + (id.startsWith('experience_') ? c : 0), 0), 0) / n;

  const snapRuns = runs.map((r) => r.day30).filter((s): s is NonNullable<RunResult['day30']> => s !== null);
  let day30: Day30SnapshotSummary | null = null;
  if (snapRuns.length) {
    const sm = (pick: (s: NonNullable<RunResult['day30']>) => number): number => round(snapRuns.reduce((a, s) => a + pick(s), 0) / snapRuns.length, 3);
    day30 = {
      runs: snapRuns.length,
      means: {
        lifetimeEarned: sm((s) => s.lifetimeEarned), offlineEarned: sm((s) => s.offlineEarned), luckyIncome: sm((s) => s.luckyIncome), lifetimeLuckyEvents: sm((s) => s.luckyEvents), wallet: sm((s) => s.wallet), savings: sm((s) => s.savings), optionalFund: sm((s) => s.optionalFund), dewBalance: sm((s) => s.dewBalance), dustBalance: sm((s) => s.dustBalance), dustEarned: sm((s) => s.dustEarned), dustSpent: sm((s) => s.dustSpent), spentTotal: sm((s) => s.spentTotal), spentCreature: sm((s) => s.spentCreature), spentHabitat: sm((s) => s.spentHabitat), spentStyle: sm((s) => s.spentStyle), spentExpansion: sm((s) => s.spentExpansion), spentCreative: sm((s) => s.spentCreative), spentExperiences: sm((s) => s.spentExperiences), pullsCreature: sm((s) => s.pullsCreature), pullsHabitat: sm((s) => s.pullsHabitat), pullsStyle: sm((s) => s.pullsStyle), duplicatesTotal: sm((s) => s.duplicatesTotal), exchangesTotal: sm((s) => s.exchangesTotal), tiersPurchased: sm((s) => s.tiersPurchased), activeTiles: sm((s) => s.activeTiles), activeCreatureCap: sm((s) => s.activeCreatureCap), activeCreatures: sm((s) => s.activeCreatures), creaturesOwned: sm((s) => s.creaturesOwned), habitatOwned: sm((s) => s.habitatOwned), stylesOwned: sm((s) => s.stylesOwned),
      },
      medians: { dewBalance: round(quantile(snapRuns.map((s) => s.dewBalance), 0.5), 3), dustBalance: round(quantile(snapRuns.map((s) => s.dustBalance), 0.5), 3), creaturesOwned: round(quantile(snapRuns.map((s) => s.creaturesOwned), 0.5), 2), habitatOwned: round(quantile(snapRuns.map((s) => s.habitatOwned), 0.5), 2), stylesOwned: round(quantile(snapRuns.map((s) => s.stylesOwned), 0.5), 2) },
    };
  }

  return {
    meta,
    completion: { completed, completedShare: round(completed / n, 6), days: dayStats(runs.map((r) => r.completionDay), H), byDay, meanCompletionDay: completedDays.length ? round(mean(completedDays), 3) : undefined },
    components: { core: dayStats(comp[1], H), creatures: dayStats(comp[2], H), habitat: dayStats(comp[3], H), styles: dayStats(comp[4], H), capacity: dayStats(comp[5], H) },
    milestones,
    expansion: { tierDays: [meanTierDay(0), meanTierDay(1), meanTierDay(2)], meanTiersPurchasedByDay30: round(sums((r) => r.expandedTierDays.filter((d) => d <= 30 + 1e-12).length), 4), meanTiersPurchasedFinal: round(sums((r) => r.tiersPurchased), 4), ...(slotDays ? { slotDays, meanSlotsPurchasedByDay30, meanSlotsPurchasedFinal } : {}) },
    pulls: { byMachine: pullsByMachine, byRarity: pullsByRarity, totalMean: round(mean(totalPullsPerRun), 3), byRarityShare },
    newFromPulls,
    duplicates: { byMachine: duplicatesByMachine, byRarity: duplicatesByRarity, totalMean: round(mean(dupTotals), 3), distribution: distStats(dupTotals, true), duplicateRate: round(totalDupSum / (totalPullsPerRun.reduce((a, b) => a + b, 0) || 1), 6) },
    pityForced: { creatureEpicPlus: round(sums((r) => r.pityForced.creatureEpicPlus), 4), creatureLegendary: round(sums((r) => r.pityForced.creatureLegendary), 4), habitatRarePlus: round(sums((r) => r.pityForced.habitatRarePlus), 4), habitatEpicPlus: round(sums((r) => r.pityForced.habitatEpicPlus), 4), habitatLegendary: round(sums((r) => r.pityForced.habitatLegendary), 4), totalMean: round(sums((r) => Object.values(r.pityForced).reduce((a, b) => a + b, 0)), 4) },
    stardust: { earnedMean: round(sums((r) => r.dustEarned), 3), spentMean: round(sums((r) => r.dustSpent), 3), balanceFinal: distStats(dustBalanceArr), exchangesByRarity: rarityMeans(runs, (r) => r.exchanges), exchangesByMachine: [round(sums((r) => r.exchangesByMachine[0]), 3), round(sums((r) => r.exchangesByMachine[1]), 3), round(sums((r) => r.exchangesByMachine[2]), 3)], exchangesTotalMean: round(sums((r) => r.exchanges.reduce((a, b) => a + b, 0)), 3) },
    balances: { finalDew: distStats(runs.map((r) => r.dewBalance), true), finalDewMean: round(sums((r) => r.dewBalance), 3), walletMean: round(sums((r) => r.wallet), 3), savingsMean: round(sums((r) => r.savings), 3), optionalFundMean: round(sums((r) => r.optionalFund), 3), dustFinal: distStats(dustBalanceArr), lifetimeEarned: distStats(runs.map((r) => r.lifetimeEarned), true) },
    spending: { ...spendMeans, sharesOfSpent: spentShares },
    offline: { offlineEarnedMean: round(sums((r) => r.offlineEarned), 3), onlineEarnedMean: round(sums((r) => r.onlineEarned), 3), shareOfIncome: distStats(offlineShareArr.map((v) => v * 100)), offlineShareOfLifetimeEarned: round(100 * runs.reduce((s, r) => s + r.offlineEarned, 0) / (lifetimeEarnedSum || 1), 3) },
    lucky: { eventsMean: round(sums((r) => r.luckyEvents), 4), incomeMean: round(sums((r) => r.luckyIncome), 3), shareOfLifetimeEarned: round(100 * runs.reduce((s, r) => s + r.luckyIncome, 0) / (lifetimeEarnedSum || 1), 4) },
    optional: { creativeSpendMean: spendMeans.creative, experienceSpendMean: spendMeans.experiences, creativePurchasesMean: round(optionalCreativeCounts, 4), experiencePurchasesMean: round(optionalExperienceCounts, 4), countsMeanById: countsMean, optionalFundLeftMean: round(sums((r) => r.optionalFund), 3) },
    finalState: { tiersPurchasedMean: round(sums((r) => r.tiersPurchased), 4), activeTilesMean: round(sums((r) => r.activeTiles), 3), activeCreatureCapMean: round(sums((r) => r.activeCreatureCap), 3), activeCreaturesMean: round(sums((r) => r.activeCreatures), 3), creaturesOwnedMean: round(sums((r) => r.creaturesOwned), 3), habitatOwnedMean: round(sums((r) => r.habitatOwned), 3), stylesOwnedMean: round(sums((r) => r.stylesOwned), 3) },
    day30,
    invariants: { dustConservationFailures: runs.filter((r) => !r.dustConservationOk).length, dewConservationFailures: runs.filter((r) => !r.dewConservationOk).length },
  };
}
