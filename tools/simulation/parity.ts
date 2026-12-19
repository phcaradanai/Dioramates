/**
 * R03 runtime-parity pure rules (Continuation 18) — small deterministic helpers shared by the parity engine branch and tests.
 * No runtime/browser/three imports: tests compare these helpers against the real pure runtime modules.
 * They encode the observed rules of src/core/gacha.ts, src/core/progressionContract.ts and Ledger.offline at the time of writing.
 */

export interface PityRule {
  /** Stable counter key, e.g. 'epic' or 'legendary' (the tracked tier-or-higher). */
  key: string;
  /** Rarity rank low→high (common 0 … legendary 4). */
  rank: number;
  /** Guarantee threshold: a draw is due when the stored count + 1 >= threshold. */
  threshold: number;
}

/** Highest-rarity pity tier that is due on this draw given the stored 'draws since tier-or-higher' counters. */
export function dueGuarantee(rules: readonly PityRule[], since: Readonly<Record<string, number>>): PityRule | null {
  let best: PityRule | null = null;
  for (const rule of rules) {
    const current = since[rule.key] ?? 0;
    if (current + 1 >= rule.threshold && (best === null || rule.rank > best.rank)) best = rule;
  }
  return best;
}

/** Runtime counter update: a hit at or above a tracked tier resets its counter, otherwise it increments up to the threshold. */
export function nextPitySince(rules: readonly PityRule[], since: Readonly<Record<string, number>>, pickedRank: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const rule of rules) {
    const current = since[rule.key] ?? 0;
    out[rule.key] = pickedRank >= rule.rank ? 0 : Math.min(current + 1, rule.threshold);
  }
  return out;
}

/**
 * Runtime weighted pick restricted to ranks >= minRank (minRank -1 = all ranks). `u` is a uniform draw in [0,1).
 * Mirrors Rng.weighted: r = u × total; subtract each positive weight in rank order; first r <= 0 wins.
 */
export function weightedPickAtOrAbove(weights: readonly number[], minRank: number, u: number): number {
  if (!(u >= 0 && u < 1)) throw new Error(`weightedPickAtOrAbove expects u in [0,1), got ${u}`);
  const start = Math.max(0, minRank);
  let total = 0;
  for (let r = start; r < weights.length; r++) total += Math.max(0, weights[r]);
  if (!(total > 0)) throw new Error(`weightedPickAtOrAbove has no positive weight at ranks >= ${start}`);
  let r = u * total;
  let last = start;
  for (let rank = start; rank < weights.length; rank++) {
    const w = Math.max(0, weights[rank]);
    if (w <= 0) continue;
    last = rank;
    r -= w;
    if (r <= 0) return rank;
  }
  return last;
}

/**
 * Offline Dew for one absence, matching Ledger.offline exactly:
 *   floor(min(gapMinutes, capHours×60) × ratePerMinute × efficiency), ratePerMinute = ratePerHour / 60.
 * capHours null means no cap beyond the actual absence. Sub-minute gaps are real (callers may pass fractional hours).
 */
export function runtimeOfflinePoints(ratePerHour: number, gapHours: number, efficiency: number, capHours: number | null): number {
  const minutes = Math.max(0, gapHours * 60);
  const capped = capHours === null ? minutes : Math.min(minutes, capHours * 60);
  return Math.floor(capped * (ratePerHour / 60) * efficiency);
}

export interface ParityExpansionRules {
  readonly tilesPerPlot: number;
  readonly slotsSupportedPerCompletedPlot: number;
  readonly starterSlots: number;
  readonly edition: { readonly maxPlots: number; readonly maxTiles: number; readonly activeCap: number };
}

/**
 * Runtime capacity for a best-case placed board: completed plots = min(floor(placedTiles / tilesPerPlot), maxPlots);
 * usable awake slots = min(completedPlots × slotsPerCompletedPlot, starterSlots + slotsPurchased, edition activeCap).
 * Mirrors deriveCapacity() once completedPlots has been established by the board/plot detector.
 */
export function parityCapacity(exp: ParityExpansionRules, placedTiles: number, slotsPurchased: number): { completedPlots: number; plotSupportedSlots: number; totalSlotEntitlements: number; activeSlots: number } {
  const completedPlots = Math.min(Math.floor(Math.max(0, placedTiles) / exp.tilesPerPlot), exp.edition.maxPlots);
  const plotSupportedSlots = completedPlots * exp.slotsSupportedPerCompletedPlot;
  const totalSlotEntitlements = exp.starterSlots + Math.max(0, slotsPurchased);
  const activeSlots = Math.min(plotSupportedSlots, totalSlotEntitlements, exp.edition.activeCap);
  return { completedPlots, plotSupportedSlots, totalSlotEntitlements, activeSlots };
}

/** Trial slot prices scaled by the simulation's fee-uncertainty arm (rounded to whole Dew). costScale 1 = the trial schedule. */
export function paritySlotCosts(slotPrices: readonly number[], costScale: number): number[] {
  return slotPrices.map((p) => Math.round(p * costScale));
}
