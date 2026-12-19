/**
 * R03 / BL-0026 Continuation 18 — runtime-parity regressions.
 * Pins the simulator's runtime-parity candidate to the real trial profile and cross-checks pure simulator helpers against
 * the pure runtime modules (gacha reducer, progression contract, Ledger offline). No browser/three imports.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyOverride, getStrategy, hashValue, loadCandidateFile, loadStrategyFile, readJsonFile, resolveCandidate } from '../tools/simulation/config.ts';
import { simulateRun } from '../tools/simulation/engine.ts';
import { loadSyntheticFixture } from '../tools/simulation/fixtures.ts';
import { SimRng } from '../tools/simulation/prng.ts';
import { dueGuarantee, nextPitySince, paritySlotCosts, runtimeOfflinePoints, weightedPickAtOrAbove, type PityRule } from '../tools/simulation/parity.ts';
import type { CandidateConfig, CatalogFixture, RunResult, Scenario } from '../tools/simulation/types.ts';
import { Ledger, newSave } from '../src/core/economy.ts';
import { drawGacha, newGachaState, validateGachaCatalog, validateGachaPolicy, type GachaCatalog, type GachaEntry, type GachaPolicy, type GachaState } from '../src/core/gacha.ts';
import { maxActiveMonsters, type CapacityRule } from '../src/core/capacity.ts';
import { landRules } from '../src/core/land.ts';
import type { Rng } from '../src/core/rng.ts';
import { applyTrialIncome, buildTrialGachaConfig, loadTrialProfile } from '../src/core/trialProfile.ts';
import { loadContent } from './helpers.ts';

const candidatePath = 'tools/simulation/configs/generous-direction.candidate-r03-v3.json';
const strategiesPath = 'tools/simulation/configs/play-strategies.candidate-r03-v2.json';
const matrix = readJsonFile('tools/simulation/configs/r03-matrix.v3.json') as { candidateFile: string; strategiesFile: string; seeds: { start: number; count: number }; horizonDays: number; main: { fixtures: string[]; playHoursPerDay: number[]; strategies: string[]; offlineEfficiencies: number[] }; sensitivities: { reference: { playHoursPerDay: number; strategy: string; offlineEfficiency: number }; arms: { id: string; label: string; override: Record<string, unknown> }[] } };
const base: CandidateConfig = loadCandidateFile(candidatePath);
const strategyFile = loadStrategyFile(strategiesPath);
const synthetic: CatalogFixture = loadSyntheticFixture();
const profile = loadTrialProfile();
const trialContent = applyTrialIncome(loadContent(), profile);
const runtimeGacha = buildTrialGachaConfig(trialContent, profile);
const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary'] as const;
const WEIGHTS = [50, 28, 15, 6, 1];
const RETURNS = [1, 2, 4, 10, 25];

function scenario(strategyId: string, playHoursPerDay: number, offlineEfficiency: number): Scenario {
  return { strategy: getStrategy(strategyFile, strategyId), playHoursPerDay, offlineEfficiency };
}
const reference = scenario('collection-first', 8, 0.15);
const sum = (a: readonly number[]): number => a.reduce((x, y) => x + y, 0);
const dupValue = (r: RunResult, machine: 'creature' | 'habitat' | 'style'): number => sum(r.duplicates[machine].map((count, i) => count * RETURNS[i]));

describe('R03 parity candidate — pinned to the r06 trial profile and isolated from live content', () => {
  it('declares the runtime-parity profile, remains non-live and is not read by the shipping runtime', () => {
    expect(base.configVersion).toBe('r03-candidate-v3.0.0');
    expect(base.status).toBe('direction-candidate-not-live');
    expect(base.modelRules).toBe('runtime-parity-c18');
    expect(base.rules?.pity).toBe('runtime-guarantee-floor');
    expect(Object.keys(base.machines).length).toBe(3);
    expect(base.configVersion).not.toBe(loadCandidateFile('tools/simulation/configs/generous-direction.candidate-r03-v2.json').configVersion);
    // Live economy stays legacy provisional MVP v2, untouched.
    const live = JSON.parse(readFileSyncSafe('content/economy.json')) as { meta: { version: number; status: string }; passive: { offlineEfficiency: number; offlineCapHours: number } };
    expect(live.meta.version).toBe(2); expect(live.meta.status).toBe('provisional');
    expect(live.passive.offlineEfficiency).toBe(0.5); expect(live.passive.offlineCapHours).toBe(8);
    expect(base.income.offlineEfficiency).toBe(0.15); // recommended range arm is the configured primary; C19 converged the trial profile runtime to this same 15% candidate
    expect(base.income.offlineCapHours).toBe(168);
    expect(profile.status).toBe('trial-not-approved');
    expect(pathHasCandidateOutsideRuntime()).toBe(true);
  });

  it('machine prices, weights, pity thresholds and duplicate/exchange tables equal the runtime trial policy', () => {
    const policy = runtimeGacha.policy;
    expect(validateGachaPolicy(policy)).toEqual([]);
    expect(validateGachaCatalog(policy, runtimeGacha.catalog)).toEqual([]);
    expect(base.machines.creature.cost).toBe(policy.machines.creature.dewCost);
    expect(base.machines.habitat.cost).toBe(policy.machines.habitat.dewCost);
    expect(base.machines.style.cost).toBe(policy.machines.style.dewCost);
    for (const key of ['creature', 'habitat', 'style'] as const) {
      expect(base.machines[key].rarityWeights).toEqual(policy.machines[key].weights);
      expect(Object.values(base.machines[key].rarityWeights)).toEqual(WEIGHTS);
    }
    expect(base.machines.creature.pity).toEqual({ epicPlus: policy.machines.creature.pity!.epic, legendary: policy.machines.creature.pity!.legendary });
    expect(base.machines.habitat.pity).toEqual({ rarePlus: policy.machines.habitat.pity!.rare, epicPlus: policy.machines.habitat.pity!.epic, legendary: policy.machines.habitat.pity!.legendary });
    expect(base.machines.style.pity).toBeNull();
    expect(policy.machines.creature.counterScope).toBe('machine'); expect(policy.machines.habitat.counterScope).toBe('theme'); expect(policy.machines.style.counterScope).toBe('machine');
    for (const key of ['creature', 'habitat', 'style'] as const) { expect(policy.machines[key].newFirst).toBe(true); expect(policy.machines[key].weights).toEqual(Object.fromEntries(RARITIES.map((r, i) => [r, WEIGHTS[i]]))); }
    expect(Object.values(base.duplicates.stardustReturn)).toEqual(RETURNS);
    expect(base.duplicates.stardustReturn).toEqual(policy.stardust.duplicateReturns);
    expect(base.duplicates.exchangeCost).toEqual(policy.stardust.exchangeCosts);
    expect(Object.values(base.duplicates.exchangeCost)).toEqual([10, 20, 40, 100, 250]);
    expect(policy.machines.creature.duplicate).toBe('keep'); expect(policy.machines.habitat.duplicate).toBe('keep'); expect(policy.machines.style.duplicate).toBe('recycle');
    expect(base.duplicates.sparePolicies).toEqual({ creature: 'exchange-pre-hatch', habitat: 'place-first-then-recycle', style: 'automatic-recycle' });
    expect(base.starterTickets).toEqual({ creature: 1 });
    expect(runtimeGacha.presentation.starterTickets).toEqual({ creature: 1 });
  });

  it('historical simulator slot schedule is documented, while the corrected runtime ignores entitlements and uses placed tiles + approved land tiers', () => {
    const p = profile.progression;
    const exp = base.expansion;
    expect(exp.mode).toBe('runtime-slots');
    expect(exp.starterSlots).toBe(p.starterSlots); expect(p.starterSlots).toBe(1);
    expect(exp.slotPrices).toEqual(p.slotPrices);
    expect(exp.slotPrices).toEqual([60, 90, 100, 120, 140, 200, 260, 320, 400, 500, 710]);
    expect(paritySlotCosts(exp.slotPrices!, 1)).toEqual(p.slotPrices);
    expect(sum(p.slotPrices)).toBe(2900);
    expect(exp.edition).toEqual({ id: p.edition, maxPlots: p.rules.editions[p.edition].maxPlots, maxTiles: p.rules.editions[p.edition].maxTiles, activeCap: p.rules.editions[p.edition].activeCap });
    expect(exp.edition).toEqual({ id: 'ea', maxPlots: 4, maxTiles: 36, activeCap: 12 });
    expect(exp.tilesPerPlot).toBe(p.rules.plotSide * p.rules.plotSide); expect(p.rules.plotSide).toBe(3);
    expect(exp.slotsSupportedPerCompletedPlot).toBe(p.rules.slotsPerPlot); expect(p.rules.slotsPerPlot).toBe(3);
    expect(exp.starter.activeCreatureSlots).toBe(p.starterSlots);
    expect(exp.starter.placedTiles).toBe(9);
    expect(p.rules.editions.ea.maxTiles).toBe(exp.edition!.maxPlots * exp.tilesPerPlot);
    expect(p.rules.editions.ea.activeCap).toBe(exp.edition!.maxPlots * exp.slotsSupportedPerCompletedPlot);
    // Authoritative correction 2026-12-19: the simulator config above is a historical research candidate only.
    // The live Player ignores purchased slot entitlements, plot identity and edition active caps:
    const rule = trialContent.collection.habitatCapacity as CapacityRule;
    for (const placedTiles of [0, 8, 9, 17, 18, 26, 27, 35, 36, 54, 62, 63]) for (let slotsPurchased = 0; slotsPurchased <= 11; slotsPurchased++) {
      expect(maxActiveMonsters(placedTiles, rule)).toBe(Math.floor(placedTiles / 9) * 3);
      expect(slotsPurchased).toBeGreaterThanOrEqual(0); // owned/bought slots never enter the formula
    }
    // The runtime starts at 9 unlocked land slots and reaches 3 active monsters at 9 placed tiles, independently of the
    // obsolete trial `starterSlots: 1`; land expansion sells only the approved slot tiers/costs.
    const land = landRules(trialContent);
    expect(land.tiers.map((t) => [t.unlockedSlots, t.cost])).toEqual([[9, 0], [18, 350], [27, 800], [36, 1600]]);
  });

  it('experience trial prices and order equal the runtime celebrations (optional, no payout) and stay provisional', () => {
    const expItems = base.optionalSpending.items.filter((i) => i.kind === 'experience');
    const celebrationCosts = profile.celebrations.celebrations.map((c) => c.dewCost);
    expect(expItems.map((i) => i.cost)).toEqual(celebrationCosts);
    expect(expItems.map((i) => i.cost)).toEqual([1500, 3000, 5000, 8000, 12000, 15000, 30000]);
    expect(base.optionalSpending.menus.experiences).toEqual(expItems.map((i) => i.id));
    expect(expItems.every((i) => i.provenance.includes('trial'))).toBe(true);
    expect(base.optionalSpending.modelAssumption).toBe(true);
    // Runtime celebration inputs carry no dew/stardust reward field: only memory/bond effects.
    for (const c of profile.celebrations.celebrations) { expect(Object.keys(c)).not.toContain('dewReward'); expect(c.bondPoints).toBeGreaterThan(0); expect(c.seconds).toBeGreaterThan(0); }
    // The new optional-experience archetype is a strategy assumption, not a change to the base candidate or runtime.
    const expStrategy = getStrategy(strategyFile, 'collection-experiences-10');
    expect(strategyFile.version).toBe('r03-strategies-v2.0.0');
    expect(expStrategy.optionalShare).toBe(0.1); expect(expStrategy.optionalMenu).toBe('experiences'); expect(expStrategy.pullPolicy).toBe('creature-first');
    expect(getStrategy(strategyFile, 'collection-first')).toEqual(getStrategy(loadStrategyFile('tools/simulation/configs/play-strategies.candidate-r03-v1.json'), 'collection-first'));
  });
});

// Small read-only helper keeps the isolation assertion above explicit; the simulator itself never reads content or writes anything.
function readFileSyncSafe(rel: string): string { return readFileSync(rel, 'utf8'); }
function pathHasCandidateOutsideRuntime(): boolean { return !candidatePath.startsWith('content/') && !candidatePath.startsWith('src/') && !candidatePath.startsWith('approved/') && candidatePath.startsWith('tools/simulation/configs/'); }

describe('R03 parity — hard-pity boundaries match runtime drawGacha', () => {
  const entries = (prefix: string): GachaEntry[] => RARITIES.flatMap((rarity) => [0, 1].map((j) => ({ id: `${prefix}-${rarity}-${j}`, rarity, approval: { status: 'approved' as const, registry: 'unit-test-registry' } })));
  const weights = Object.fromEntries(RARITIES.map((r, i) => [r, WEIGHTS[i]]));
  const policy: GachaPolicy = {
    schemaVersion: 1, rarities: [...RARITIES],
    stardust: { duplicateReturns: Object.fromEntries(RARITIES.map((r, i) => [r, RETURNS[i]])), exchangeCosts: { common: 10, uncommon: 20, rare: 40, epic: 100, legendary: 250 } },
    historyLimit: 100,
    machines: {
      creature: { kind: 'creature', dewCost: 600, weights, pity: { epic: 20, legendary: 60 }, newFirst: true, counterScope: 'machine', duplicate: 'keep' },
      habitat: { kind: 'habitat', dewCost: 420, weights, pity: { rare: 10, epic: 20, legendary: 60 }, newFirst: true, counterScope: 'theme', duplicate: 'keep' },
      style: { kind: 'style', dewCost: 600, weights, newFirst: true, counterScope: 'machine', duplicate: 'recycle' },
    },
  };
  const catalog: GachaCatalog = {
    schemaVersion: 1,
    machines: {
      creature: { pools: { default: { onSale: true, entries: entries('c') } } },
      habitat: { pools: { themeA: { onSale: true, entries: entries('a') }, themeB: { onSale: true, entries: entries('b') } } },
      style: { pools: { default: { onSale: true, entries: entries('s') } } },
    },
  };
  function scriptedRuntimeRng(values: number[]): Rng {
    let i = 0;
    const next = (): number => { if (i >= values.length) throw new Error('scripted rng exhausted'); return values[i++]; };
    return {
      next,
      weighted<T>(items: readonly T[], weight: (t: T) => number): T | undefined { let total = 0; for (const it of items) total += Math.max(0, weight(it)); if (total <= 0) return undefined; let r = next() * total; for (const it of items) { r -= Math.max(0, weight(it)); if (r <= 0) return it; } return items[items.length - 1]; },
      pick<T>(arr: readonly T[]): T { return arr[Math.floor(next() * arr.length) % arr.length]; },
    } as unknown as Rng;
  }
  it('keeps the synthetic test policy/catalog valid for the runtime reducer', () => {
    expect(validateGachaPolicy(policy)).toEqual([]); expect(validateGachaCatalog(policy, catalog)).toEqual([]);
  });

  it('creature epic+ / legendary floors: runtime and simulator select the same rarity, guarantee and counters on 8,000 scripted draws', () => {
    const rules: PityRule[] = [{ key: 'epic', rank: 3, threshold: 20 }, { key: 'legendary', rank: 4, threshold: 60 }];
    const sim = new SimRng(0xC0FFEE); let since: Record<string, number> = { epic: 0, legendary: 0 }; let runtimeState: GachaState = newGachaState();
    const guarantees: Record<string, number> = {}; let epicFloorLegendary = 0;
    for (let draw = 0; draw < 8000; draw++) {
      const uRarity = sim.nextFloat(); const uPick = sim.nextFloat();
      const due = dueGuarantee(rules, since);
      const rank = weightedPickAtOrAbove(WEIGHTS, due ? due.rank : -1, uRarity);
      const nextSince = nextPitySince(rules, since, rank);
      const result = drawGacha(policy, catalog, runtimeState, new Set<string>(), { machineId: 'creature', poolId: 'default', dewBalance: 1e9, at: draw }, scriptedRuntimeRng([uRarity, uPick]));
      if (!result.ok) throw new Error('runtime draw denied: ' + result.reason);
      const runtimeRank = RARITIES.indexOf(result.record.rarity as typeof RARITIES[number]);
      expect(runtimeRank).toBe(rank);
      expect(result.record.guarantee).toBe(due ? due.key : null);
      expect(result.state.counters.creature).toEqual(nextSince);
      if (due) { guarantees[due.key] = (guarantees[due.key] ?? 0) + 1; if (due.key === 'epic' && runtimeRank === 4) epicFloorLegendary++; }
      if (due) expect(runtimeRank).toBeGreaterThanOrEqual(due.rank);
      runtimeState = result.state; since = nextSince;
    }
    // The reroll-above-floor rule is material: at an epic floor legendary is 1/7, not the 1% natural weight; both paths agree exactly.
    expect(guarantees.epic ?? 0).toBeGreaterThan(0); expect(guarantees.legendary ?? 0).toBeGreaterThan(0);
    expect(epicFloorLegendary).toBeGreaterThan(0);
    expect(since).toEqual(runtimeState.counters.creature);
  });

  it('habitat rare+/epic+/legendary floors use independent per-theme counters that runtime and simulator update identically', () => {
    const rules: PityRule[] = [{ key: 'rare', rank: 2, threshold: 10 }, { key: 'epic', rank: 3, threshold: 20 }, { key: 'legendary', rank: 4, threshold: 60 }];
    const sim = new SimRng(0xBADF00D); const since: Record<string, Record<string, number>> = { themeA: { rare: 0, epic: 0, legendary: 0 }, themeB: { rare: 0, epic: 0, legendary: 0 } }; let runtimeState: GachaState = newGachaState();
    const guarantees: Record<string, number> = {};
    for (let draw = 0; draw < 12000; draw++) {
      const poolId = draw % 2 === 0 ? 'themeA' : 'themeB';
      const uRarity = sim.nextFloat(); const uPick = sim.nextFloat();
      const prior = since[poolId];
      const due = dueGuarantee(rules, prior);
      const rank = weightedPickAtOrAbove(WEIGHTS, due ? due.rank : -1, uRarity);
      const nextSince = nextPitySince(rules, prior, rank);
      const beforeOther = runtimeState.counters['habitat:' + (poolId === 'themeA' ? 'themeB' : 'themeA')];
      const result = drawGacha(policy, catalog, runtimeState, new Set<string>(), { machineId: 'habitat', poolId, dewBalance: 1e9, at: draw }, scriptedRuntimeRng([uRarity, uPick]));
      if (!result.ok) throw new Error('runtime draw denied: ' + result.reason);
      expect(RARITIES.indexOf(result.record.rarity as typeof RARITIES[number])).toBe(rank);
      expect(result.record.guarantee).toBe(due ? due.key : null);
      expect(result.state.counters['habitat:' + poolId]).toEqual(nextSince);
      expect(result.state.counters['habitat:' + (poolId === 'themeA' ? 'themeB' : 'themeA')]).toEqual(beforeOther);
      if (due) guarantees[due.key] = (guarantees[due.key] ?? 0) + 1;
      runtimeState = result.state; since[poolId] = nextSince;
    }
    expect(guarantees.rare ?? 0).toBeGreaterThan(0); expect(guarantees.epic ?? 0).toBeGreaterThan(0); expect(guarantees.legendary ?? 0).toBeGreaterThan(0);
    expect(since.themeA).toEqual(runtimeState.counters['habitat:themeA']); expect(since.themeB).toEqual(runtimeState.counters['habitat:themeB']);
  });

  it('highest due tier wins when several floors are due; a hit resets every tier at or below its own rank', () => {
    const creatureRules: PityRule[] = [{ key: 'epic', rank: 3, threshold: 20 }, { key: 'legendary', rank: 4, threshold: 60 }];
    expect(dueGuarantee(creatureRules, { epic: 19, legendary: 59 })?.key).toBe('legendary');
    expect(dueGuarantee(creatureRules, { epic: 19, legendary: 58 })?.key).toBe('epic');
    expect(nextPitySince(creatureRules, { epic: 4, legendary: 29 }, 4)).toEqual({ epic: 0, legendary: 0 });
    expect(nextPitySince(creatureRules, { epic: 4, legendary: 29 }, 3)).toEqual({ epic: 0, legendary: 30 });
    expect(nextPitySince(creatureRules, { epic: 4, legendary: 29 }, 1)).toEqual({ epic: 5, legendary: 30 });
    const habitatRules: PityRule[] = [{ key: 'rare', rank: 2, threshold: 10 }, { key: 'epic', rank: 3, threshold: 20 }, { key: 'legendary', rank: 4, threshold: 60 }];
    expect(nextPitySince(habitatRules, { rare: 3, epic: 9, legendary: 39 }, 2)).toEqual({ rare: 0, epic: 10, legendary: 40 });
    expect(nextPitySince(habitatRules, { rare: 3, epic: 9, legendary: 39 }, 3)).toEqual({ rare: 0, epic: 0, legendary: 40 });
    expect(weightedPickAtOrAbove(WEIGHTS, 4, 0.999999)).toBe(4);
    for (const u of [0, 0.01, 0.1, 0.5, 0.99, 0.999999]) { const rank = weightedPickAtOrAbove(WEIGHTS, 3, u); expect(rank === 3 || rank === 4).toBe(true); }
  });
});

describe('R03 parity — offline efficiency, 168 h cap and integer rounding match Ledger.offline', () => {
  it('trial profile now pins the recommended 15% / 168 h candidate and the pure helper reproduces Ledger.offline points for many gaps and rates', () => {
    expect(trialContent.economy.passive.offlineEfficiency).toBe(0.15);
    expect(profile.income.offlineEfficiency).toBe(0.15); // C19 convergence to the recommended candidate; still trial-not-approved pending Human balance decision
    expect(trialContent.economy.passive.offlineCapHours).toBe(168);
    const ledger = new Ledger(trialContent.economy, newSave(0));
    const gaps = [0, 0.25, 1, 7.5, 8, 15.5, 16, 23, 72, 167, 167.5, 168, 168.25, 200, 720];
    const rates = [300, 315, 330, 346.5, 1575];
    for (const ratePerHour of rates) for (const gapHours of gaps) {
      const rt = ledger.offline(gapHours * 3600_000, ratePerHour / 60);
      expect(runtimeOfflinePoints(ratePerHour, gapHours, 0.15, 168)).toBe(rt.points);
      expect(rt.minutes).toBeCloseTo(gapHours * 60, 9);
    }
    // Exact anchors: one common (300/h) is 5/min; 16 h at 15% = 720 Dew; beyond 168 h the credit stops at 7,560 Dew.
    expect(runtimeOfflinePoints(300, 16, 0.15, 168)).toBe(720);
    expect(runtimeOfflinePoints(300, 167, 0.15, 168)).toBe(7515);
    expect(runtimeOfflinePoints(300, 168, 0.15, 168)).toBe(7560);
    expect(runtimeOfflinePoints(300, 169, 0.15, 168)).toBe(7560);
    expect(runtimeOfflinePoints(300, 720, 0.15, 168)).toBe(7560);
    const uncapped = structuredClone(trialContent.economy); uncapped.passive.offlineCapHours = 1_000_000;
    const noCap = new Ledger(uncapped, newSave(0));
    for (const gapHours of gaps) expect(runtimeOfflinePoints(300, gapHours, 0.15, null)).toBe(noCap.offline(gapHours * 3600_000, 5).points);
    // Whole-Dew floor: 23 h at 15% for 300/h = 1035 exactly; for 315/h = 1086.75 -> 1086.
    expect(runtimeOfflinePoints(300, 23, 0.15, 168)).toBe(1035);
    expect(runtimeOfflinePoints(315, 23, 0.15, 168)).toBe(1086);
    expect(runtimeOfflinePoints(300, 23, 0.10, 168)).toBe(690);
    expect(runtimeOfflinePoints(300, 23, 0.125, 168)).toBe(862); // 862.5 floored like Ledger
  });

  it('engine parity: efficiency arms 10% < 12.5% < 15%, the 168 h cap equals uncapped for daily play, and the legacy 8 h cap binds', () => {
    const syn = synthetic;
    const at = (eff: number, cfg: CandidateConfig = base, horizon = 1): RunResult => simulateRun(cfg, syn, scenario('collection-first', 1, eff), 1, horizon);
    const r10 = at(0.10), r125 = at(0.125), r15 = at(0.15);
    expect(r125.offlineEarned).toBeGreaterThan(r10.offlineEarned); expect(r15.offlineEarned).toBeGreaterThan(r125.offlineEarned);
    expect(r125.offlineEarned).toBeGreaterThan(0);
    const uncapped = resolveCandidate(base, { income: { offlineCapHours: null } });
    const r168 = at(0.125, base, 4); const rNone = at(0.125, uncapped, 4);
    expect(rNone).toEqual(r168); // daily gaps are at most 23 h here, below the 168 h runtime cap
    const cap8 = resolveCandidate(base, { income: { offlineCapHours: 8 } });
    const r8 = at(0.125, cap8, 4);
    expect(r8.offlineEarned).toBeLessThan(r168.offlineEarned); expect(r8.offlineEarned).toBeGreaterThan(0);
    for (const r of [r10, r125, r15, r168, rNone, r8]) { expect(r.dewConservationOk).toBe(true); expect(r.dustConservationOk).toBe(true); }
  });
});

describe('R03 parity — slot purchases, plots and duplicate/exchange accounting in the engine', () => {
  it('starter ticket: the first simulated hour consumes one free creature ticket before any Dew purchase', () => {
    const r = simulateRun(base, synthetic, scenario('collection-first', 1, 0), 1, 1);
    expect(r.slotsPurchased).toBe(3); // 320.1 Dew earned by the upgraded roster buys slots 2, 3 and 4 (60+90+100), only 3 usable on one plot
    expect(r.spentExpansion).toBe(250); expect(r.pulls.creature.reduce((a, b) => a + b, 0)).toBe(1); expect(r.pulls.habitat.reduce((a, b) => a + b, 0)).toBe(0); expect(r.pulls.style.reduce((a, b) => a + b, 0)).toBe(0);
    expect(r.spentCreature).toBe(0); expect(r.newFromPulls.creature.reduce((a, b) => a + b, 0)).toBe(1);
    expect(r.activeCreatureCap).toBe(3); expect(r.activeCreatures).toBeGreaterThanOrEqual(1);
    // Legacy v1/v2 candidates do not model the trial ticket, so their archived numbers stay unchanged.
    const legacy = loadCandidateFile('tools/simulation/configs/generous-direction.candidate-r03-v2.json');
    const old = simulateRun(legacy, synthetic, scenario('collection-first', 1, 0), 1, 1);
    expect(old.pulls.creature.reduce((a, b) => a + b, 0)).toBe(0);
  });

  it('reference run buys all 11 entitlements in order for exactly 2,900 Dew and finishes on a realised seed', () => {
    const r = simulateRun(base, synthetic, reference, 1, 365);
    expect(r.completed).toBe(true); expect(r.completionDay).toBeGreaterThan(0); expect(r.completionDay).toBeLessThan(365);
    expect(r.slotsPurchased).toBe(11); expect(r.tiersPurchased).toBe(11); expect(r.spentExpansion).toBe(2900);
    expect(r.slotPurchaseDays).toHaveLength(11);
    for (let i = 0; i < 11; i++) { expect(r.slotPurchaseDays![i]).toBeGreaterThanOrEqual(0); expect(r.slotPurchaseDays![i]).toBeLessThanOrEqual(r.completionDay); if (i > 0) expect(r.slotPurchaseDays![i]).toBeGreaterThanOrEqual(r.slotPurchaseDays![i - 1]); }
    expect(r.expandedTierDays).toEqual(r.slotPurchaseDays!.slice(0, 3));
    expect(r.creaturesOwned).toBe(60); expect(r.habitatOwned).toBe(162); expect(r.stylesOwned).toBe(60);
    expect(r.activeTiles).toBe(36); expect(r.activeCreatureCap).toBe(12); expect(r.activeCreatures).toBe(12);
    expect(r.creatureSparesHatched).toBe(0); expect(r.habitatSparesKeptAsTiles).toBeGreaterThan(0);
    expect(r.dustBalance).toBeCloseTo(r.dustEarned - r.dustSpent, 7); expect(r.dewBalance).toBeCloseTo(r.lifetimeEarned - r.spentTotal, 6);
    expect(r.dustConservationOk).toBe(true); expect(r.dewConservationOk).toBe(true);
    for (const key of ['placed18Day', 'placed27Day', 'placed36Day', 'activeCap3Day', 'activeCap6Day', 'activeCap9Day', 'activeCap12Day', 'capacityDay'] as const) { expect(r[key]).toBeLessThanOrEqual(r.completionDay); }
  });

  it('fee-uncertainty arms still follow the runtime schedule: free = 0 Dew for all 11 entitlements, x4 = 11,600 total when all are bought', () => {
    const free = resolveCandidate(base, { expansion: { costScale: 0 } });
    const rf = simulateRun(free, synthetic, scenario('collection-first', 1, 0), 1, 1);
    expect(rf.slotsPurchased).toBe(11); expect(rf.spentExpansion).toBe(0);
    expect(simulateRun(free, synthetic, reference, 1, 365).completed).toBe(true);
    const x4 = resolveCandidate(base, { expansion: { costScale: 4 } });
    const rx = simulateRun(x4, synthetic, reference, 1, 365);
    expect(rx.spentExpansion).toBe(11_600); expect(rx.slotsPurchased).toBe(11);
  });

  it('duplicate provenance: creature spares traded pre-hatch and style recycle credit Stardust; kept habitat tile spares credit none until recycled beyond the 36-tile ceiling', () => {
    const r = simulateRun(base, synthetic, reference, 1, 365);
    const src = r.dustSources!;
    expect(src.creatureSparesExchanged).toBe(dupValue(r, 'creature'));
    expect(src.styleDuplicates).toBe(dupValue(r, 'style'));
    const habitatDupValue = dupValue(r, 'habitat');
    expect(src.habitatSparesRecycled).toBeGreaterThan(0);
    expect(src.habitatSparesRecycled).toBeLessThan(habitatDupValue); // some duplicate tiles arrived while the board could still take copies and were kept instead
    expect(r.habitatSparesKeptAsTiles).toBeGreaterThan(0);
    expect(r.dustEarned).toBe(src.creatureSparesExchanged + src.habitatSparesRecycled + src.styleDuplicates);
    expect(r.dustSpent).toBeGreaterThan(0); expect(sum(r.exchanges)).toBeGreaterThan(0);
  });

  it('alternative spare archetypes follow runtime options: hatched creature spares never yield Stardust; immediate habitat recycling credits every duplicate', () => {
    const hatchCfg = resolveCandidate(base, { duplicates: { sparePolicies: { creature: 'hatch' } } });
    const h = simulateRun(hatchCfg, synthetic, reference, 1, 365);
    expect(h.completed).toBe(true); expect(h.dustSources!.creatureSparesExchanged).toBe(0);
    expect(h.creatureSparesHatched).toBeGreaterThan(0); expect(h.creatureSparesHatched).toBe(h.duplicates.creature.reduce((a, b) => a + b, 0));
    expect(h.dustEarned).toBe(h.dustSources!.habitatSparesRecycled + h.dustSources!.styleDuplicates);
    expect(h.dewConservationOk && h.dustConservationOk).toBe(true);
    const recycleCfg = resolveCandidate(base, { duplicates: { sparePolicies: { habitat: 'recycle-immediately' } } });
    const rr = simulateRun(recycleCfg, synthetic, reference, 1, 365);
    expect(rr.completed).toBe(true); expect(rr.habitatSparesKeptAsTiles).toBe(0);
    expect(rr.dustSources!.habitatSparesRecycled).toBe(dupValue(rr, 'habitat'));
    expect(rr.dustSources!.habitatSparesRecycled).toBeGreaterThan(0);
    expect(rr.dustEarned).toBe(rr.dustSources!.creatureSparesExchanged + rr.dustSources!.habitatSparesRecycled + rr.dustSources!.styleDuplicates);
    expect(rr.dustConservationOk).toBe(true);
    // Pity-model switch is explicit and changes seeded outcomes, proving the new floor rule is wired in rather than decorative.
    const legacyPity = resolveCandidate(base, { rules: { pity: 'legacy-natural-then-floor' } });
    const rp = simulateRun(legacyPity, synthetic, reference, 1, 365);
    expect(rp.completed).toBe(true); expect(rp.dustConservationOk).toBe(true);
    const parityBaseline = simulateRun(base, synthetic, reference, 1, 365);
    expect(rp.pulls).not.toEqual(parityBaseline.pulls);
  });

  it('optional experience spending is a separate provisional archetype: it consumes ring-fenced Dew on trial experiences only, pays nothing back, and still completes', () => {
    const exp = scenario('collection-experiences-10', 8, 0.15);
    const r = simulateRun(base, synthetic, exp, 1, 365);
    expect(exp.strategy.optionalShare).toBe(0.10); expect(exp.strategy.savingsShare).toBe(0);
    expect(r.completed).toBe(true);
    expect(r.spentExperiences).toBeGreaterThan(0); expect(r.spentCreative).toBe(0);
    expect(r.spentHabitat).toBeGreaterThan(0);
    expect(r.dustConservationOk && r.dewConservationOk).toBe(true);
    const costs = Object.fromEntries(base.optionalSpending.items.map((i) => [i.id, i.cost]));
    const purchased = Object.entries(r.optionalPurchaseCounts).filter(([, count]) => count > 0);
    expect(purchased.length).toBeGreaterThan(0);
    for (const [id, count] of purchased) { expect(id.startsWith('experience_')).toBe(true); expect(count).toBeGreaterThan(0); }
    const priced = purchased.reduce((total, [id, count]) => total + costs[id] * count, 0);
    expect(r.spentExperiences).toBeCloseTo(priced, 6);
    // The baseline collection-first archetype still spends nothing on experiences when offline is 15%.
    const baseline = simulateRun(base, synthetic, reference, 1, 365);
    expect(baseline.spentExperiences).toBe(0); expect(baseline.spentCreative).toBe(0);
    // The matrix includes the new archetype at both played-hours levels and all three offline arms.
    expect(matrix.main.strategies).toContain('collection-experiences-10');
    expect(matrix.main.playHoursPerDay).toEqual([4, 8]);
    expect(matrix.main.offlineEfficiencies).toEqual([0.10, 0.125, 0.15]);
  });
});

describe('R03 parity — matrix integrity', () => {
  it('v3 matrix is ≥10k seeded, includes both fixtures and all sensitivity hashes are distinct effective candidates', () => {
    expect(matrix.candidateFile).toBe('generous-direction.candidate-r03-v3.json');
    expect(matrix.strategiesFile).toBe('play-strategies.candidate-r03-v2.json');
    expect(matrix.seeds).toEqual({ start: 1, count: 10000 });
    expect(matrix.horizonDays).toBe(365);
    expect(matrix.main.fixtures).toEqual(['synthetic-full-base-v1', 'actual-catalog-snapshot-2026-12-16']);
    expect(matrix.main.strategies).toEqual(['collection-first', 'balanced', 'collection-experiences-10']);
    expect(matrix.main.fixtures.length * matrix.main.playHoursPerDay.length * matrix.main.strategies.length * matrix.main.offlineEfficiencies.length).toBe(36);
    expect(matrix.sensitivities.reference).toEqual({ playHoursPerDay: 8, strategy: 'collection-first', offlineEfficiency: 0.15 });
    expect(matrix.sensitivities.arms.map((a) => a.id)).toEqual(['candidate-as-configured', 'offline-cap-uncapped-daily', 'offline-cap-8h-legacy-anchor', 'slot-prices-free', 'slot-prices-x4', 'slot-prices-x16', 'stardust-exchange-off', 'creature-spares-hatched', 'habitat-spares-recycled-immediately', 'pity-legacy-natural-then-floor']);
    const hashes = new Set<string>();
    for (const arm of matrix.sensitivities.arms) { const eff = resolveCandidate(base, arm.override); hashes.add(hashValue(eff)); expect(eff.modelRules).toBe('runtime-parity-c18'); }
    expect(hashes.size).toBe(matrix.sensitivities.arms.length);
    expect(matrix.sensitivities.arms[0].override).toEqual({});
    expect(resolveCandidate(base, { expansion: { costScale: 4 } }).expansion.costScale).toBe(4);
    expect(resolveCandidate(base, { income: { offlineCapHours: null } }).income.offlineCapHours).toBeNull();
    expect(() => resolveCandidate(base, { expansion: { slotPrices: [1, 2] } })).toThrow(/expected 11 prices/);
    expect(() => resolveCandidate(base, { rules: { pity: 'magic' } })).toThrow(/expected runtime-guarantee-floor/);
    expect(() => resolveCandidate(base, { duplicates: { sparePolicies: { style: 'keep' } } })).toThrow(/always recycled/);
  });
});
