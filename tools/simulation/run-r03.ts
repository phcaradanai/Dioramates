/**
 * R03 / BL-0014 CLI — run the seeded Generous Economy candidate simulation and write evidence.
 * Usage (from repo root):  node tools/simulation/run-r03.ts
 * Optional: --out <directory>  (default reports/production/r03-simulation)
 * Pure simulation: reads configs/content/results only; never writes content/, src/, electron/ or package.json.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { arch, platform, release } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getStrategy, hashValue, loadCandidateFile, loadStrategyFile, readJsonFile, resolveCandidate, sha256Hex, validateStrategyFile } from './config.ts';
import { ACTUAL_FIXTURE_ID, REPO_ROOT, SYNTHETIC_FIXTURE_ID, loadActualCatalog, loadSyntheticFixture } from './fixtures.ts';
import { simulateRun } from './engine.ts';
import { summarizeRuns, type CellSummary } from './stats.ts';
import type { CandidateConfig, CatalogFixture, Scenario, StrategyConfig } from './types.ts';
import { renderMarkdownReport, type R03EvidenceBundle, type SummaryWithArm } from './markdown.ts';

interface MatrixConfig {
  schema: string; schemaVersion: number; matrixVersion: string; candidateFile: string; strategiesFile: string; syntheticFixtureFile: string;
  seeds: { start: number; count: number }; horizonDays: number; primaryFixture: string; actualFixture: string;
  main: { fixtures: string[]; playHoursPerDay: number[]; strategies: string[]; offlineEfficiencies: number[] };
  sensitivities: { label: string; fixture: string; reference: { playHoursPerDay: number; strategy: string; offlineEfficiency: number }; arms: { id: string; label: string; override: Record<string, unknown> }[] };
}

const SIM_DIR = fileURLToPath(new URL('./', import.meta.url));
const CONFIG_DIR = path.join(SIM_DIR, 'configs');

let matrixFile = 'r03-matrix.v1.json';
function parseOutDir(argv: string[]): string {
  let out = path.join(REPO_ROOT, 'reports', 'production', 'r03-simulation');
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out') { if (!argv[i + 1]) throw new Error('--out needs a directory'); out = path.resolve(argv[i + 1]); i++; }
    else if (argv[i] === '--matrix') { if (!argv[i + 1] || /[\\/]/.test(argv[i + 1])) throw new Error('--matrix needs a file name inside tools/simulation/configs'); matrixFile = argv[i + 1]; i++; }
    else throw new Error(`Unknown argument: ${argv[i]}`);
  }
  return out;
}

function requireMatrix(raw: unknown): MatrixConfig {
  const m = raw as MatrixConfig;
  if (!m || m.schema !== 'dioramates.r03.simulation-matrix' || m.schemaVersion !== 1) throw new Error('unsupported matrix schema');
  if (!Number.isSafeInteger(m.seeds.start) || !Number.isInteger(m.seeds.count) || m.seeds.count < 10000) throw new Error('the R03 evidence matrix requires at least 10,000 seeds per evaluated configuration');
  if (!Number.isInteger(m.horizonDays) || m.horizonDays < 30) throw new Error('horizonDays must be an integer >= 30');
  if (m.primaryFixture !== SYNTHETIC_FIXTURE_ID) throw new Error('primaryFixture must be the explicitly synthetic full-base fixture');
  if (m.actualFixture !== ACTUAL_FIXTURE_ID) throw new Error('actualFixture id mismatch');
  if (!m.main || !Array.isArray(m.main.fixtures) || !m.main.fixtures.includes(SYNTHETIC_FIXTURE_ID) || !m.main.fixtures.includes(ACTUAL_FIXTURE_ID)) throw new Error('main matrix must cover both synthetic and actual fixtures');
  if (!Array.isArray(m.sensitivities?.arms) || !m.sensitivities.arms.length) throw new Error('matrix has no sensitivity arms');
  return m;
}

function main(): void {
  const outDir = parseOutDir(process.argv.slice(2));
  const startedAt = new Date();
  const tAll = performance.now();
  const matrixPath = path.join(CONFIG_DIR, matrixFile);
  const matrix = requireMatrix(readJsonFile(matrixPath));
  const candidatePath = path.join(CONFIG_DIR, matrix.candidateFile);
  const strategiesPath = path.join(CONFIG_DIR, matrix.strategiesFile);
  const candidateRawText = readFileSync(candidatePath, 'utf8');
  const strategiesRawText = readFileSync(strategiesPath, 'utf8');
  const strategyFile = validateStrategyFile(JSON.parse(strategiesRawText.replace(/^\uFEFF/, '')));
  const baseCandidate = loadCandidateFile(candidatePath);
  if (baseCandidate.schemaVersion !== 1) throw new Error('unsupported candidate schemaVersion');
  const synthetic = loadSyntheticFixture(path.resolve(path.dirname(matrixPath), matrix.syntheticFixtureFile));
  if (synthetic.id !== SYNTHETIC_FIXTURE_ID || synthetic.synthetic !== true) throw new Error('synthetic fixture is not labeled correctly');
  const actualLoaded = loadActualCatalog(REPO_ROOT);
  const fixtures = new Map<string, CatalogFixture>([[synthetic.id, synthetic], [actualLoaded.fixture.id, actualLoaded.fixture]]);

  const count = matrix.seeds.count; const start = matrix.seeds.start; const horizon = matrix.horizonDays;
  const mainCells: SummaryWithArm[] = [];
  const sensitivityCells: SummaryWithArm[] = [];
  const log = (line: string): void => { console.log(line); };
  log(`R03 seeded simulation — ${matrix.matrixVersion}; ${count} seeds per evaluated configuration (${start}..${start + count - 1}); horizon ${horizon} days`);
  log(`Candidate ${baseCandidate.configVersion} [${baseCandidate.status}] — fully separate from content/economy.json`);

  const runCell = (
    fixture: CatalogFixture, effectiveCandidate: CandidateConfig, strategy: StrategyConfig, playHours: number, offlineEff: number,
  ): { summary: CellSummary; ms: number } => {
    const scenario: Scenario = { strategy, playHoursPerDay: playHours, offlineEfficiency: offlineEff };
    const runs = new Array(count);
    const t0 = performance.now();
    for (let i = 0; i < count; i++) runs[i] = simulateRun(effectiveCandidate, fixture, scenario, start + i, horizon);
    const ms = performance.now() - t0;
    const configHash = hashValue({ candidate: effectiveCandidate, strategy, playHoursPerDay: playHours, offlineEfficiency: offlineEff, fixtureFingerprint: fixture.fingerprint, horizonDays: horizon, seedStart: start, seedCount: count });
    const summary = summarizeRuns(runs, {
      fixtureId: fixture.id, synthetic: fixture.synthetic, fixtureLabel: fixture.label, strategyId: strategy.id, strategyLabel: strategy.label,
      playHoursPerDay: playHours, offlineEfficiency: offlineEff, candidateVersion: effectiveCandidate.configVersion, candidateStatus: effectiveCandidate.status,
      seedStart: start, seedCount: count, seedEnd: start + count - 1, horizonDays: horizon, configHash, fixtureFingerprint: fixture.fingerprint,
      elapsedMs: Math.round(ms), runsPerSecond: Math.round(count / (ms / 1000)),
    });
    if (summary.invariants.dewConservationFailures || summary.invariants.dustConservationFailures) throw new Error(`conservation invariant failed in ${fixture.id}/${strategy.id}/${playHours}h/${offlineEff}`);
    if (summary.completion.completed !== count) { /* censored runs are valid evidence; reported explicitly, not treated as failures */ }
    return { summary, ms };
  };

  let cellsDone = 0;
  const totalMain = matrix.main.fixtures.length * matrix.main.playHoursPerDay.length * matrix.main.strategies.length * matrix.main.offlineEfficiencies.length;
  for (const fixtureId of matrix.main.fixtures) {
    const fixture = fixtures.get(fixtureId);
    if (!fixture) throw new Error(`matrix references unknown fixture ${fixtureId}`);
    for (const playHours of matrix.main.playHoursPerDay) {
      for (const strategyId of matrix.main.strategies) {
        const strategy = getStrategy(strategyFile, strategyId);
        for (const offlineEff of matrix.main.offlineEfficiencies) {
          const { summary, ms } = runCell(fixture, baseCandidate, strategy, playHours, offlineEff);
          mainCells.push({ ...summary, arm: null });
          cellsDone++;
          const d = summary.completion.days;
          log(`[main ${cellsDone}/${totalMain}] ${fixture.synthetic ? 'SYNTHETIC' : 'ACTUAL'} ${playHours}h/d ${strategyId} offline=${(offlineEff * 100).toFixed(1).replace(/\.0$/, '')}% -> done ${(summary.completion.completedShare * 100).toFixed(1)}% | P10/P50/P90/P95/P99 ${[d.p10, d.p50, d.p90, d.p95, d.p99].map((v) => v === null ? 'censored' : v.toFixed(2)).join('/')} d | by d30 ${(summary.completion.byDay['30'] * 100).toFixed(1)}% | dups ${summary.duplicates.totalMean.toFixed(1)} | ${(ms / 1000).toFixed(2)}s`);
        }
      }
    }
  }

  const sensCfg = matrix.sensitivities;
  const sensFixture = fixtures.get(sensCfg.fixture);
  if (!sensFixture || !sensFixture.synthetic) throw new Error('sensitivity arms must run on the synthetic full-base fixture');
  const sensStrategy = getStrategy(strategyFile, sensCfg.reference.strategy);
  log(`Sensitivity arms at reference: SYNTHETIC ${sensFixture.id}, ${sensCfg.reference.playHoursPerDay}h/d ${sensStrategy.id} offline=${(sensCfg.reference.offlineEfficiency * 100).toFixed(1).replace(/\.0$/, '')}% — ${sensCfg.arms.length} arms × ${count} seeds`);
  for (const [idx, arm] of sensCfg.arms.entries()) {
    const effectiveCandidate = resolveCandidate(baseCandidate, arm.override);
    const { summary, ms } = runCell(sensFixture, effectiveCandidate, sensStrategy, sensCfg.reference.playHoursPerDay, sensCfg.reference.offlineEfficiency);
    sensitivityCells.push({ ...summary, arm: { id: arm.id, label: arm.label, override: arm.override, overrideHash: hashValue(arm.override) } });
    const d = summary.completion.days;
    log(`[sensitivity ${idx + 1}/${sensCfg.arms.length}] ${arm.id} -> done ${(summary.completion.completedShare * 100).toFixed(1)}% | P10/P50/P90/P95/P99 ${[d.p10, d.p50, d.p90, d.p95, d.p99].map((v) => v === null ? 'censored' : v.toFixed(2)).join('/')} d | by d30 ${(summary.completion.byDay['30'] * 100).toFixed(1)}% | core P50 ${summary.components.core.p50?.toFixed(2)} | ${(ms / 1000).toFixed(2)}s`);
  }

  const durationMs = Math.round(performance.now() - tAll);
  const stripTiming = (cells: SummaryWithArm[]): SummaryWithArm[] => cells.map((c) => { const { elapsedMs: _e, runsPerSecond: _r, ...restMeta } = c.meta; return { ...c, meta: restMeta }; });
  const resultsDigest = hashValue({ main: stripTiming(mainCells), sensitivities: stripTiming(sensitivityCells) });
  const bundle: R03EvidenceBundle = {
    schema: 'dioramates.r03.simulation-evidence',
    schemaVersion: 1,
    title: 'R03 / BL-0014 seeded Generous Economy candidate simulation evidence',
    generatedAt: startedAt.toISOString(),
    command: 'node tools/simulation/run-r03.ts',
    durationMs,
    environment: { node: process.version, platform: platform(), release: release(), arch: arch() },
    candidate: { file: `tools/simulation/configs/${matrix.candidateFile}`, rawSha256: sha256Hex(candidateRawText), configVersion: baseCandidate.configVersion, status: baseCandidate.status, title: baseCandidate.title, canonicalHash: hashValue(baseCandidate) },
    strategies: { file: `tools/simulation/configs/${matrix.strategiesFile}`, rawSha256: sha256Hex(strategiesRawText), version: strategyFile.version, status: strategyFile.status, canonicalHash: hashValue(strategyFile), strategies: strategyFile.strategies },
    matrix: { file: `tools/simulation/configs/${matrixFile}`, rawSha256: sha256Hex(readFileSync(matrixPath, 'utf8')), version: matrix.matrixVersion, seeds: matrix.seeds, horizonDays: matrix.horizonDays, primaryFixture: matrix.primaryFixture, actualFixture: matrix.actualFixture },
    syntheticFixture: { id: synthetic.id, label: synthetic.label, synthetic: true, fingerprint: synthetic.fingerprint, notice: synthetic.notice, counts: synthetic.counts },
    actualFixture: { id: actualLoaded.fixture.id, label: actualLoaded.fixture.label, synthetic: false, fingerprint: actualLoaded.fixture.fingerprint, notice: actualLoaded.fixture.notice, counts: actualLoaded.fixture.counts },
    actualEvidence: actualLoaded.evidence,
    candidateConfig: baseCandidate,
    resultsDigest,
    main: mainCells,
    sensitivities: sensitivityCells,
  };
  mkdirSync(outDir, { recursive: true });
  const summaryPath = path.join(outDir, 'summary.json');
  const reportPath = path.join(outDir, 'REPORT.md');
  writeFileSync(summaryPath, `${JSON.stringify(bundle, null, 2)}\n`, 'utf8');
  const markdown = renderMarkdownReport(bundle);
  writeFileSync(reportPath, markdown, 'utf8');
  log(`Wrote ${path.relative(REPO_ROOT, summaryPath)} (${Buffer.byteLength(JSON.stringify(bundle), 'utf8')} bytes JSON) and ${path.relative(REPO_ROOT, reportPath)}`);
  log(`Total runtime ${(durationMs / 1000).toFixed(2)}s; resultsDigest ${resultsDigest}`);
}

main();
