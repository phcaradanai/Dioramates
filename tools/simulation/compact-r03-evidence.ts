/**
 * R03 compact evidence extractor (Continuation 18). Reads the full run-r03 summary.json and writes a small derived evidence JSON
 * with the exact command, deterministic digest, candidate hashes and selected headline numbers. Never touches content/, src/ or approvals.
 * Usage: node tools/simulation/compact-r03-evidence.ts --summary reports/production/r03-parity-c18/summary.json --out reports/production/r03-parity-c18/evidence.json --matrix r03-matrix.v3.json --outdir reports/production/r03-parity-c18
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

function arg(name: string): string | undefined { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined; }
const summaryPath = arg('--summary'); const outPath = arg('--out');
if (!summaryPath || !outPath) throw new Error('usage: --summary <summary.json> --out <evidence.json> [--matrix r03-matrix.v3.json] [--outdir reports/production/r03-parity-c18]');
const matrixFile = arg('--matrix') ?? 'r03-matrix.v3.json';
const outDir = arg('--outdir') ?? path.dirname(summaryPath).replace(/\\/g, '/');
const b = JSON.parse(readFileSync(summaryPath, 'utf8')) as any;
const r3 = (v: number | null | undefined): number | null => (v === null || v === undefined ? null : Math.round(v * 1000) / 1000);
const inf = (v: number | undefined): number | null => (v === undefined || !Number.isFinite(v) ? null : Math.round(v * 1000) / 1000);

function compactCell(c: any) {
  const d = c.completion.days;
  return {
    fixture: c.meta.synthetic ? 'synthetic-full-base' : 'actual-catalog-snapshot',
    playHoursPerDay: c.meta.playHoursPerDay, strategyId: c.meta.strategyId, offlineEfficiency: c.meta.offlineEfficiency, offlineCapHours: c.meta.offlineCapHours ?? null,
    seeds: c.meta.seedCount, configHash: c.meta.configHash,
    completedShare: c.completion.completedShare,
    p10: r3(d.p10), p50: r3(d.p50), p90: r3(d.p90), p95: r3(d.p95), p99: r3(d.p99), mean: r3(d.mean),
    byDay30: c.completion.byDay['30'] ?? null,
    coreP50: r3(c.components.core.p50), creaturesP50: r3(c.components.creatures.p50), habitatP50: r3(c.components.habitat.p50), stylesP50: r3(c.components.styles.p50), capacityP50: r3(c.components.capacity.p50),
    capacityReachedShare: c.components.capacity.reachedShare,
    milestonesP50: { placed36: r3(c.milestones.placed36.p50), activeCap6: r3(c.milestones.activeCap6.p50), activeCap9: r3(c.milestones.activeCap9.p50), activeCap12: r3(c.milestones.activeCap12.p50), activeCreatures12: r3(c.milestones.activeCreatures12.p50) },
    slots: { meanPurchasedByDay30: inf(c.expansion.meanSlotsPurchasedByDay30), meanPurchasedFinal: inf(c.expansion.meanSlotsPurchasedFinal), purchaseDayP50: c.expansion.slotDays?.map((x: any) => r3(x.p50)) ?? null },
    pullsTotalMean: r3(c.pulls.totalMean), duplicatesTotalMean: r3(c.duplicates.totalMean), duplicateRate: r3(c.duplicates.duplicateRate),
    duplicatesByMachine: { creature: r3(c.duplicates.byMachine.creature.total), habitat: r3(c.duplicates.byMachine.habitat.total), style: r3(c.duplicates.byMachine.style.total) },
    pityForced: { creatureEpicPlus: c.pityForced.creatureEpicPlus, creatureLegendary: c.pityForced.creatureLegendary, habitatRarePlus: c.pityForced.habitatRarePlus, habitatEpicPlus: c.pityForced.habitatEpicPlus, habitatLegendary: c.pityForced.habitatLegendary },
    stardust: { earnedMean: r3(c.stardust.earnedMean), spentMean: r3(c.stardust.spentMean), exchangesTotalMean: r3(c.stardust.exchangesTotalMean), exchangesByMachine: c.stardust.exchangesByMachine },
    spendingMean: { total: r3(c.spending.totalMean), expansion: r3(c.spending.expansion), experiences: r3(c.spending.experiences), creative: r3(c.spending.creative), creature: r3(c.spending.creature), habitat: r3(c.spending.habitat), style: r3(c.spending.style) },
    optional: { experienceSpendMean: r3(c.optional.experienceSpendMean), experiencePurchasesMean: r3(c.optional.experiencePurchasesMean), creativeSpendMean: r3(c.optional.creativeSpendMean), optionalFundLeftMean: r3(c.optional.optionalFundLeftMean) },
    offline: { earnedMean: r3(c.offline.offlineEarnedMean), shareOfLifetimeEarnedPct: r3(c.offline.offlineShareOfLifetimeEarned), shareOfIncomeP50: r3(c.offline.shareOfIncome.p50) },
    lifetimeEarnedP50: r3(c.balances.lifetimeEarned.p50), finalDewP50: r3(c.balances.finalDew.p50),
    finalState: { slotsOrTiersPurchasedMean: r3(c.finalState.tiersPurchasedMean), activeTilesMean: r3(c.finalState.activeTilesMean), activeCreatureCapMean: r3(c.finalState.activeCreatureCapMean), activeCreaturesMean: r3(c.finalState.activeCreaturesMean), creaturesOwnedMean: r3(c.finalState.creaturesOwnedMean), habitatOwnedMean: r3(c.finalState.habitatOwnedMean), stylesOwnedMean: r3(c.finalState.stylesOwnedMean) },
    day30StillCollectingRuns: c.day30?.runs ?? 0,
    invariants: c.invariants,
  };
}

const main = b.main.map(compactCell);
const baseline = b.sensitivities[0];
const sensitivities = b.sensitivities.map((c: any) => ({ arm: { id: c.arm.id, label: c.arm.label, override: c.arm.override, overrideHash: c.arm.overrideHash }, ...compactCell(c), deltaP50VsBaseline: c.completion.days.p50 !== null && baseline.completion.days.p50 !== null ? Math.round((c.completion.days.p50 - baseline.completion.days.p50) * 1000) / 1000 : null }));
const cfg = b.candidateConfig;
const compact = {
  schema: 'dioramates.r03.compact-parity-evidence', schemaVersion: 1,
  title: 'R03 / BL-0026 runtime-parity Generous Economy evidence (Continuation 18) — evidence only, nothing approved or live',
  generatedAt: b.generatedAt, durationMs: b.durationMs, node: b.environment.node,
  command: `node tools/simulation/run-r03.ts --matrix ${matrixFile} --out ${outDir}`,
  compactExtractorCommand: `node tools/simulation/compact-r03-evidence.ts --summary ${outDir}/summary.json --out ${outPath.replace(/\\/g, '/')} --matrix ${matrixFile} --outdir ${outDir}`,
  resultsDigest: b.resultsDigest,
  candidate: { file: b.candidate.file, configVersion: b.candidate.configVersion, status: b.candidate.status, canonicalHash: b.candidate.canonicalHash, rawSha256: b.candidate.rawSha256, modelRules: cfg.modelRules, pityModel: cfg.rules?.pity, note: 'direction candidate, trial values not approved, not read by runtime' },
  strategies: { file: b.strategies.file, version: b.strategies.version, status: b.strategies.status, canonicalHash: b.strategies.canonicalHash, rawSha256: b.strategies.rawSha256, ids: b.strategies.strategies.map((s: any) => s.id) },
  matrix: { file: b.matrix.file, version: b.matrix.version, rawSha256: b.matrix.rawSha256, seeds: b.matrix.seeds, horizonDays: b.matrix.horizonDays },
  fixtures: { synthetic: { id: b.syntheticFixture.id, label: b.syntheticFixture.label, fingerprint: b.syntheticFixture.fingerprint }, actual: { id: b.actualFixture.id, label: b.actualFixture.label, fingerprint: b.actualFixture.fingerprint } },
  parityConfig: {
    machines: Object.fromEntries(Object.entries(cfg.machines).map(([k, m]: [string, any]) => [k, { cost: m.cost, weights: m.rarityWeights, pity: m.pity }])),
    duplicates: { stardustReturn: cfg.duplicates.stardustReturn, exchangeCost: cfg.duplicates.exchangeCost, sparePolicies: cfg.duplicates.sparePolicies },
    expansion: { mode: cfg.expansion.mode, starterSlots: cfg.expansion.starterSlots, slotPrices: cfg.expansion.slotPrices, costScale: cfg.expansion.costScale, tilesPerPlot: cfg.expansion.tilesPerPlot, slotsSupportedPerCompletedPlot: cfg.expansion.slotsSupportedPerCompletedPlot, starterPlacedTiles: cfg.expansion.starter.placedTiles, edition: cfg.expansion.edition },
    starterTickets: cfg.starterTickets ?? null, configuredOfflineEfficiency: cfg.income.offlineEfficiency, offlineCapHours: cfg.income.offlineCapHours,
    optionalExperiencePrices: cfg.optionalSpending.items.filter((i: any) => i.kind === 'experience').map((i: any) => ({ id: i.id, cost: i.cost })),
  },
  runs: { mainCells: b.main.length, sensitivityCells: b.sensitivities.length, seedsPerCell: b.matrix.seeds.count, totalRuns: (b.main.length + b.sensitivities.length) * b.matrix.seeds.count, dewConservationFailures: [...b.main, ...b.sensitivities].reduce((n: number, c: any) => n + c.invariants.dewConservationFailures, 0), dustConservationFailures: [...b.main, ...b.sensitivities].reduce((n: number, c: any) => n + c.invariants.dustConservationFailures, 0) },
  main,
  sensitivities,
};
writeFileSync(outPath, `${JSON.stringify(compact, null, 2)}\n`, 'utf8');
console.log(`wrote ${outPath}: ${Buffer.byteLength(JSON.stringify(compact), 'utf8')} bytes; digest ${b.resultsDigest}`);
