/**
 * R03 / BL-0014 focused tests: deterministic seeds, pure engine invariants, fixture counts and candidate/config isolation.
 * Full 10,000-seed evidence is produced by `node tools/simulation/run-r03.ts`; these tests keep only tiny representative runs.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyOverride, getStrategy, hashValue, loadCandidateFile, loadStrategyFile, readJsonFile, resolveCandidate, sha256Hex, validateCandidateConfig, validateStrategyFile } from '../tools/simulation/config.ts';
import { simulateRun } from '../tools/simulation/engine.ts';
import { ACTUAL_FIXTURE_ID, REPO_ROOT, SYNTHETIC_FIXTURE_ID, loadActualCatalog, loadSyntheticFixture } from '../tools/simulation/fixtures.ts';
import { SimRng } from '../tools/simulation/prng.ts';
import { dayStats, quantile, summarizeRuns } from '../tools/simulation/stats.ts';
import type { CandidateConfig, RunResult, Scenario } from '../tools/simulation/types.ts';

const CONFIG_DIR = path.join(REPO_ROOT, 'tools', 'simulation', 'configs');
const candidatePath = path.join(CONFIG_DIR, 'generous-direction.candidate-r03-v1.json');
const strategiesPath = path.join(CONFIG_DIR, 'play-strategies.candidate-r03-v1.json');
const matrixPath = path.join(CONFIG_DIR, 'r03-matrix.v1.json');
const base = loadCandidateFile(candidatePath);
const strategyFile = loadStrategyFile(strategiesPath);
const collector = getStrategy(strategyFile, 'collection-first');
const synthetic = loadSyntheticFixture();

interface MatrixShape { schema: string; schemaVersion: number; matrixVersion: string; seeds: { start: number; count: number }; horizonDays: number; primaryFixture: string; actualFixture: string; main: { fixtures: string[]; playHoursPerDay: number[]; strategies: string[]; offlineEfficiencies: number[] }; sensitivities: { fixture: string; reference: { playHoursPerDay: number; strategy: string; offlineEfficiency: number }; arms: { id: string; label: string; override: Record<string, unknown> }[] }; }
const matrix = readJsonFile(matrixPath) as MatrixShape;

function scenario(strategyId: string, playHoursPerDay: number, offlineEfficiency: number): Scenario {
  return { strategy: getStrategy(strategyFile, strategyId), playHoursPerDay, offlineEfficiency };
}

describe('R03 fixtures — synthetic full base is labeled synthetic and has pinned counts', () => {
  it('synthetic full-base fixture declares 60 native variants, 18 themes, 162 unique tiles, 36 active tiles, 12 active creatures', () => {
    expect(synthetic.id).toBe(SYNTHETIC_FIXTURE_ID);
    expect(synthetic.synthetic).toBe(true);
    expect(synthetic.kind).toBe('synthetic-full-base');
    expect(synthetic.label).toMatch(/SYNTHETIC/i);
    expect(synthetic.notice).toMatch(/SYNTHETIC/);
    expect(synthetic.creature.totalByRarity).toEqual([21, 14, 10, 8, 7]);
    expect(synthetic.creature.totalByRarity.reduce((a, b) => a + b, 0)).toBe(60);
    expect(synthetic.habitat.themes).toHaveLength(18);
    let tiles = 0;
    for (const theme of synthetic.habitat.themes) { expect(theme.totalByRarity).toEqual([3, 2, 2, 1, 1]); expect(theme.totalByRarity.reduce((a, b) => a + b, 0)).toBe(9); expect(theme.tileByRarity).toEqual(theme.totalByRarity); tiles += theme.totalByRarity.reduce((a, b) => a + b, 0); }
    expect(tiles).toBe(162);
    expect(synthetic.habitat.themes[0].starterOwned).toBe(true);
    expect(synthetic.habitat.themes.slice(1).every((t) => !t.starterOwned)).toBe(true);
    expect(synthetic.habitat.starterOwnedTiles).toBe(9);
    expect(synthetic.style.totalByRarity).toEqual([15, 13, 13, 10, 9]);
    expect(synthetic.style.totalByRarity.reduce((a, b) => a + b, 0)).toBe(60);
    expect(synthetic.goal.requiredPlacedTiles).toBe(36);
    expect(synthetic.goal.requiredActiveCreatures).toBe(12);
    expect(synthetic.counts.nativeVariants).toBe(60); expect(synthetic.counts.themes).toBe(18); expect(synthetic.counts.uniqueTiles).toBe(162); expect(synthetic.counts.activeTilesTarget).toBe(36); expect(synthetic.counts.activeCreaturesTarget).toBe(12); expect(synthetic.counts.styleCountIsSyntheticAssumption).toBe(true);
    expect(synthetic.fingerprint).toMatch(/^[0-9a-f]{64}$/);
  });

  it('actual catalog snapshot pins 52 approved native variants, 18 eligible provisional habitat rewards and 8 acquirable styles from live content', () => {
    const { fixture, evidence } = loadActualCatalog(REPO_ROOT);
    expect(fixture.id).toBe(ACTUAL_FIXTURE_ID);
    expect(fixture.synthetic).toBe(false);
    expect(fixture.kind).toBe('actual-catalog-snapshot');
    expect(evidence.native.registered).toBe(60);
    expect(evidence.native.approved).toBe(52);
    expect(evidence.native.provisional).toBe(8);
    expect(evidence.native.approvedByRarity).toEqual({ common: 18, uncommon: 12, rare: 9, epic: 7, legendary: 6 });
    expect(evidence.native.provisionalVariantIds.every((id) => id.startsWith('GRU-'))).toBe(true);
    expect(Object.keys(evidence.native.approvedByFamily)).toHaveLength(7);
    expect(fixture.creature.totalByRarity).toEqual([18, 12, 9, 7, 6]);
    expect(fixture.creature.totalByRarity.reduce((a, b) => a + b, 0)).toBe(52);
    expect(evidence.skins.authored).toBe(60);
    expect(evidence.skins.byStatus).toEqual({ playable: 7, planned: 52, provisional: 1 });
    expect(evidence.skins.currentlyAcquirable).toBe(8);
    expect(fixture.style.totalByRarity).toEqual([2, 2, 2, 1, 1]);
    expect(evidence.rewards.tileRewardsEligible).toBe(9);
    expect(evidence.rewards.objectRewardsEligible).toBe(9);
    expect(evidence.rewards.allEligibleAreProvisional).toBe(true);
    expect(evidence.rewards.eligibleByRarity).toEqual({ common: 7, uncommon: 4, rare: 4, epic: 2, legendary: 1 });
    expect(evidence.rewards.eligibleTileByRarity).toEqual({ common: 5, uncommon: 2, rare: 2, epic: 0, legendary: 0 });
    expect(evidence.habitats.authoredDefinitions).toBe(18);
    expect(evidence.habitats.logicalTileEntries).toBe(162);
    expect(evidence.habitats.byStatus).toEqual({ playable: 1, provisional: 1, planned: 16 });
    expect(fixture.habitat.themes).toHaveLength(1);
    expect(fixture.habitat.themes[0].totalByRarity).toEqual([7, 4, 4, 2, 1]);
    expect(fixture.habitat.themes[0].tileByRarity).toEqual([5, 2, 2, 0, 0]);
    expect(fixture.goal.requiresCapacityForCompletion).toBe(false);
    expect(fixture.counts.nativeApproved).toBe(52); expect(fixture.counts.eligibleHabitatRewards).toBe(18); expect(fixture.counts.eligibleStyles).toBe(8);
    expect(fixture.fingerprint).toMatch(/^[0-9a-f]{64}$/);
    for (const [rel, hash] of Object.entries(evidence.sourceHashes)) { expect(rel.startsWith('content/')).toBe(true); expect(hash).toMatch(/^[0-9a-f]{64}$/); expect(hash).toBe(sha256Hex(readFileSync(path.join(REPO_ROOT, rel), 'utf8'))); }
  });

  it('two fixture loads are byte-stable fingerprints', () => {
    expect(loadSyntheticFixture().fingerprint).toBe(synthetic.fingerprint);
    expect(loadActualCatalog(REPO_ROOT).fixture.fingerprint).toBe(loadActualCatalog(REPO_ROOT).fixture.fingerprint);
  });
});

describe('R03 configuration — approved trial direction is candidate-only, versioned and validated', () => {
  it('pins the approved trial values in the candidate without touching the live legacy economy', () => {
    expect(base.schemaVersion).toBe(1);
    expect(base.configVersion).toBe('r03-candidate-v1.0.0');
    expect(base.status).toBe('direction-candidate-not-live');
    expect(base.income.commonPerHour).toBe(300);
    expect(base.income.rarityMultipliers).toEqual({ common: 1, uncommon: 1.05, rare: 1.1, epic: 1.2, legendary: 1.3 });
    expect(base.income.shares).toEqual({ passive: 0.75, activity: 0.15, harmony: 0.07, lucky: 0.03 });
    expect(base.machines.creature.cost).toBe(600); expect(base.machines.habitat.cost).toBe(420); expect(base.machines.style.cost).toBe(600);
    for (const key of ['creature', 'habitat', 'style'] as const) expect(base.machines[key].rarityWeights).toEqual({ common: 50, uncommon: 28, rare: 15, epic: 6, legendary: 1 });
    expect(base.machines.creature.pity).toEqual({ epicPlus: 20, legendary: 60 });
    expect(base.machines.habitat.pity).toEqual({ rarePlus: 10, epicPlus: 20, legendary: 60 });
    expect(base.machines.style.pity).toBeNull();
    expect(base.duplicates.stardustReturn).toEqual({ common: 1, uncommon: 2, rare: 4, epic: 10, legendary: 25 });
    expect(base.duplicates.exchangeCost).toEqual({ common: 10, uncommon: 20, rare: 40, epic: 100, legendary: 250 });
    expect(base.income.offlineEfficiency).toBe(0.15); // primary trial arm; matrix also evaluates 0.10 and 0
    // live default is deliberately different and stays legacy provisional MVP v2
    const live = JSON.parse(readFileSync(path.join(REPO_ROOT, 'content', 'economy.json'), 'utf8')) as { meta: { version: number; status: string }; rarities: Record<string, { weight: number; pointsMultiplier: number }>; passive: { offlineEfficiency: number; offlineCapHours: number }; eggs: Record<string, { cost: number }> };
    expect(live.meta.version).toBe(2); expect(live.meta.status).toBe('provisional');
    expect(live.rarities.common.pointsMultiplier).toBe(1); expect(live.rarities.legendary.pointsMultiplier).toBe(3);
    expect(live.passive.offlineEfficiency).toBe(0.5); expect(live.passive.offlineCapHours).toBe(8);
    expect(live.eggs.meadow_egg.cost).toBe(40); expect(live.eggs.gilded_egg.cost).toBe(120);
    expect(base.income.offlineCapHours).toBeNull(); expect(base.income.offlineEfficiency).toBe(0.15);
    expect(path.resolve(candidatePath).startsWith(path.join(REPO_ROOT, 'content'))).toBe(false);
  });

  it('rejects malformed candidate configurations and typo overrides', () => {
    const a = structuredClone(base); a.income.shares.passive = 0.80; expect(() => validateCandidateConfig(a)).toThrow(/shares/);
    const b = structuredClone(base); (b.machines.creature.rarityWeights as Record<string, number>).common = 51; expect(() => validateCandidateConfig(b)).toThrow(/sum to 100/);
    const c = structuredClone(base); c.machines.creature.cost = -1; expect(() => validateCandidateConfig(c)).toThrow(/must be >= 0/);
    const d = structuredClone(base); (d.machines.habitat.pity as { rarePlus: number }).rarePlus = 30; expect(() => validateCandidateConfig(d)).toThrow(/rare\+ <= epic\+/);
    const e = structuredClone(base); (e.duplicates.exchange.rarityPriority as string[])[0] = 'mythic'; expect(() => validateCandidateConfig(e)).toThrow(/permutation/);
    const f = structuredClone(base); (f.optionalSpending.menus as Record<string, string[]>).mixed = ['missing_item']; expect(() => validateCandidateConfig(f)).toThrow(/unknown item/);
    const g = structuredClone(base); g.income.luckyEvents.chancePerAwakeHour = 0.04; expect(() => validateCandidateConfig(g)).toThrow(/mean-preserving/);
    expect(() => applyOverride(base, { income: { notARealKey: 1 } })).toThrow(/unknown config key/);
  });

  it('validates the strategy archetypes and the ≥10k-seed experiment matrix', () => {
    expect(strategyFile.version).toBe('r03-strategies-v1.0.0');
    expect(strategyFile.strategies.map((s) => s.id)).toEqual(['collection-first', 'balanced', 'savings-creative', 'experience-first']);
    expect(collector.optionalShare).toBe(0); expect(collector.savingsShare).toBe(0); expect(collector.pullPolicy).toBe('creature-first');
    for (const s of strategyFile.strategies) { expect(s.optionalShare + s.savingsShare).toBeLessThanOrEqual(1); expect(() => getStrategy(strategyFile, s.id)).not.toThrow(); }
    expect(() => validateStrategyFile({ ...structuredClone(strategyFile), schema: 'wrong' })).toThrow(/expected/);
    expect(matrix.schemaVersion).toBe(1);
    expect(matrix.primaryFixture).toBe(SYNTHETIC_FIXTURE_ID); expect(matrix.actualFixture).toBe(ACTUAL_FIXTURE_ID);
    expect(matrix.seeds).toEqual({ start: 1, count: 10000 });
    expect(matrix.seeds.count).toBeGreaterThanOrEqual(10000);
    expect(matrix.horizonDays).toBe(365);
    expect(matrix.main.fixtures).toEqual([SYNTHETIC_FIXTURE_ID, ACTUAL_FIXTURE_ID]);
    expect(matrix.main.playHoursPerDay).toEqual([2, 4, 8, 16]);
    expect(matrix.main.strategies).toHaveLength(4);
    expect(matrix.main.offlineEfficiencies).toEqual([0, 0.10, 0.15]);
    expect(matrix.main.fixtures.length * matrix.main.playHoursPerDay.length * matrix.main.strategies.length * matrix.main.offlineEfficiencies.length).toBe(96);
    expect(matrix.sensitivities.fixture).toBe(SYNTHETIC_FIXTURE_ID);
    expect(matrix.sensitivities.arms.length).toBeGreaterThanOrEqual(8);
    const hashes = new Set<string>();
    for (const arm of matrix.sensitivities.arms) { const eff = resolveCandidate(base, arm.override); hashes.add(hashValue(eff)); expect(eff.machines.creature.cost).toBeGreaterThan(0); }
    expect(hashes.size).toBe(matrix.sensitivities.arms.length);
      expect(resolveCandidate(base, { machines: { creature: { cost: 650 } } }).machines.creature.cost).toBe(650);
      expect(resolveCandidate(base, { duplicates: { exchange: { enabled: false } } }).duplicates.exchange.enabled).toBe(false);
      expect(resolveCandidate(base, { income: { luckyEvents: { mode: 'deterministic' } } }).income.luckyEvents.mode).toBe('deterministic');
      expect(resolveCandidate(base, { income: { offlineCapHours: 8 } }).income.offlineCapHours).toBe(8);
      expect(resolveCandidate(base, { expansion: { costScale: 4 } }).expansion.costScale).toBe(4);
  });
});

describe('R03 seeded engine — deterministic, pure and conserving currency', () => {
  it('PRNG is pinned to known xoshiro128** output words for seed 1', () => {
    const r = new SimRng(1);
    expect([r.nextU32(), r.nextU32(), r.nextU32()]).toEqual([3419807058, 345877377, 4195585175]);
    const r2 = new SimRng(1);
    expect([r2.nextU32(), r2.nextU32(), r2.nextU32()]).toEqual([3419807058, 345877377, 4195585175]);
    expect(r.nextU32()).toBe(r2.nextU32());
    expect(new SimRng(2).nextU32()).not.toBe(new SimRng(1).nextU32());
    expect(() => new SimRng(1.5)).toThrow(/safe integer/);
  });

  it('same seed and inputs reproduce the exact same full run; a different seed changes the gacha stream', () => {
    const sc = scenario('collection-first', 8, 0.15);
    const a = simulateRun(base, synthetic, sc, 42, 365);
    const b = simulateRun(loadCandidateFile(candidatePath), loadSyntheticFixture(), scenario('collection-first', 8, 0.15), 42, 365);
    expect(b).toEqual(a);
    const c = simulateRun(base, synthetic, sc, 43, 365);
    expect(c.pulls).not.toEqual(a.pulls);
    expect(c.completionDay).not.toBe(a.completionDay);
  });

  it('first awake hour pays the expected 300 Dew reference for the single starter common at deterministic luck', () => {
    const deterministic = resolveCandidate(base, { income: { luckyEvents: { mode: 'deterministic' } } });
    const r = simulateRun(deterministic, synthetic, scenario('collection-first', 1, 0), 1, 1);
    expect(r.completed).toBe(false);
    expect(r.lifetimeEarned).toBeCloseTo(300, 9);
    expect(r.wallet).toBeCloseTo(300, 9);
    expect(r.dewBalance).toBeCloseTo(300, 9);
    expect(r.offlineEarned).toBe(0); // horizon ended before the day's offline gap credit
    expect(r.pulls.creature.reduce((x, y) => x + y, 0)).toBe(0);
    expect(r.tiersPurchased).toBe(0);
    expect(r.dewConservationOk).toBe(true); expect(r.dustConservationOk).toBe(true);
  });

  it('offline none earns zero offline Dew; positive efficiency credits offline income and increases lifetime earned', () => {
    const det = resolveCandidate(base, { income: { luckyEvents: { mode: 'deterministic' } } });
    const scNone: Scenario = { strategy: collector, playHoursPerDay: 2, offlineEfficiency: 0 };
    const sc15: Scenario = { strategy: collector, playHoursPerDay: 2, offlineEfficiency: 0.15 };
    const none = simulateRun(det, synthetic, scNone, 7, 3);
    const withOff = simulateRun(det, synthetic, sc15, 7, 3);
    expect(none.offlineEarned).toBe(0); expect(withOff.offlineEarned).toBeGreaterThan(0);
    expect(withOff.lifetimeEarned).toBeGreaterThan(none.lifetimeEarned);
    expect(none.dewConservationOk && withOff.dewConservationOk).toBe(true);
    // With efficiency 0 the offline share is exactly zero; with 15% it is positive.
    expect(none.offlineEarned / none.lifetimeEarned).toBe(0);
    expect(withOff.offlineEarned / withOff.lifetimeEarned).toBeGreaterThan(0);
  });

  it('validates scenario bounds', () => {
    expect(() => simulateRun(base, synthetic, { strategy: collector, playHoursPerDay: 25, offlineEfficiency: 0.15 }, 1, 30)).toThrow(/playHoursPerDay/);
    expect(() => simulateRun(base, synthetic, { strategy: collector, playHoursPerDay: 8, offlineEfficiency: 1.5 }, 1, 30)).toThrow(/offlineEfficiency/);
    expect(() => simulateRun(base, synthetic, scenario('collection-first', 8, 0.15), 1, 0)).toThrow(/horizonDays/);
  });

  it('starter run: activity plus duplicate pity, Stardust exchange and conservation are all live in a full synthetic run', () => {
    const r: RunResult = simulateRun(base, synthetic, scenario('collection-first', 8, 0.15), 1, 365);
    expect(r.seed).toBe(1);
    expect(r.completed).toBe(true);
    expect(r.completionDay).toBeGreaterThan(0); expect(r.completionDay).toBeLessThan(365);
    expect(r.creaturesOwned).toBe(60); expect(r.habitatOwned).toBe(162); expect(r.stylesOwned).toBe(60);
    expect(r.activeTiles).toBe(36); expect(r.activeCreatures).toBe(12); expect(r.tiersPurchased).toBe(3);
    expect(r.offlineEarned).toBeGreaterThan(0);
    expect(r.duplicates.creature.reduce((a, b) => a + b, 0) + r.duplicates.habitat.reduce((a, b) => a + b, 0) + r.duplicates.style.reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
    expect(r.dustEarned).toBeGreaterThan(0); expect(r.exchanges.reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
    expect(r.pityForced.creatureLegendary).toBeGreaterThan(0); expect(r.pityForced.creatureEpicPlus).toBeGreaterThan(0);
    expect(r.pityForced.habitatRarePlus + r.pityForced.habitatEpicPlus + r.pityForced.habitatLegendary).toBeGreaterThan(0);
    expect(r.dustBalance).toBeCloseTo(r.dustEarned - r.dustSpent, 7);
    expect(r.dewBalance).toBeCloseTo(r.lifetimeEarned - r.spentTotal, 6);
    expect(r.dustConservationOk).toBe(true); expect(r.dewConservationOk).toBe(true);
    for (const key of ['placed18Day', 'placed27Day', 'placed36Day', 'activeCap3Day', 'activeCap12Day', 'capacityDay'] as const) { expect(r[key]).toBeLessThanOrEqual(r.completionDay); }
    expect(r.day30).toBeNull(); // this seeded run completes before day 30, so no still-collecting day-30 snapshot exists
  });

  it('dayStats and quantile helpers are deterministic and do not count censored sentinel values as completions', () => {
    expect(quantile([4, 1, 3, 2], 0.5)).toBe(2.5);
    const d = dayStats([10, 20, 30, 366], 365);
    expect(d.reached).toBe(3); expect(d.reachedShare).toBe(0.75); expect(d.p50).toBe(20); expect(d.p10).toBe(12);
    expect(dayStats([366, 366], 365)).toMatchObject({ reached: 0, reachedShare: 0, p50: null });
  });

  it('summary of a tiny seeded slice reproduces itself and reports zero conservation failures', () => {
    const runs = [1, 2, 3, 4].map((seed) => simulateRun(base, synthetic, scenario('balanced', 16, 0.10), seed, 365));
    const meta = { fixtureId: synthetic.id, synthetic: true, fixtureLabel: synthetic.label, strategyId: 'balanced', strategyLabel: 'Balanced', playHoursPerDay: 16, offlineEfficiency: 0.10, candidateVersion: base.configVersion, candidateStatus: base.status, seedStart: 1, seedCount: 4, seedEnd: 4, horizonDays: 365, configHash: 'slice-test', fixtureFingerprint: synthetic.fingerprint };
    const a = summarizeRuns(runs, meta); const b = summarizeRuns([...runs].reverse(), meta);
    expect(a).toEqual(b);
    expect(a.meta.seedCount).toBe(4); expect(a.completion.completed).toBeGreaterThan(0);
    expect(a.invariants).toEqual({ dustConservationFailures: 0, dewConservationFailures: 0 });
    expect(a.duplicates.totalMean).toBeGreaterThan(0); expect(a.stardust.earnedMean).toBeGreaterThan(0);
    expect(a.offline.shareOfIncome.p50).toBeGreaterThan(0);
  });
});
