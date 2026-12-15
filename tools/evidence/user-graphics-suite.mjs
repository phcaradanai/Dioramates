/**
 * User-Controlled Graphics, Frame Rate & Desktop Power — acceptance suite (ADR 0040).
 *
 * Each scenario launches the actual Electron shell against the production `dist/` build with an isolated PB_USER_DATA
 * profile (never the real player profile), drives the built-in selftest harness through the real page runtime and
 * writes raw report JSON + screenshots. Run `npm run build` first.
 *
 * Usage:
 *   node tools/evidence/user-graphics-suite.mjs                 # all scenarios (~5-8 min)
 *   node tools/evidence/user-graphics-suite.mjs --only=m-low-15,constant-unfocused
 *   node tools/evidence/user-graphics-suite.mjs --label=final --out=reports/user-graphics
 *
 * Notes
 * - Runtime: Electron 45.7.0 dev runtime on built dist/ (not a packaged portable exe).
 * - In this Windows session Electron's normal sandbox is unavailable (Chromium returns EXCEPTION_BREAKPOINT); the
 *   suite therefore launches with `--no-sandbox`, which makes the Electron process run at Low integrity. Electron's
 *   write targets (isolated profile + raw report/screenshot staging) are placed under a dedicated Low-integrity staging
 *   directory (`icacls <stage> /setintegritylevel (OI)(CI)Low`); the harness then copies raw outputs into the repo as the
 *   normal user. This is an execution-environment workaround, recorded honestly in the evidence report.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ELECTRON = path.join(ROOT, 'node_modules/electron/dist/electron.exe');
const args = process.argv.slice(2);
const val = (name, fallback = null) => {
  const i = args.findIndex((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (i < 0) return fallback;
  const a = args[i];
  return a.includes('=') ? a.slice(a.indexOf('=') + 1) : args[i + 1] ?? fallback;
};
const has = (name) => args.some((a) => a === `--${name}` || a.startsWith(`--${name}=`));
const only = (val('only') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const LABEL = val('label', 'run');
const OUT_DIR = path.resolve(ROOT, val('out', 'reports/user-graphics'));
const STAGE = path.resolve(val('stage', path.join(os.tmpdir(), 'pb-user-graphics-stage')));
const RAW_DIR = path.join(OUT_DIR, 'raw');
const ONLY_IDS = only.length ? new Set(only) : null;

const settings = (over = {}) => ({ graphicsQuality: 'medium', focusedFps: 60, unfocusedFps: 22, backgroundPolicy: 'adaptive', adaptiveGraphics: false, ...over });

/** Matrix: every graphics quality × every focused FPS cap, 36-tile world overview with continuous camera tour. */
const matrix = [];
for (const graphicsQuality of ['low', 'medium', 'high']) {
  for (const focusedFps of [15, 22, 30, 60]) {
    matrix.push({
      id: `m-${graphicsQuality}-${focusedFps}`, group: 'matrix', note: `${graphicsQuality} graphics @ ${focusedFps} FPS focused (adaptive background policy, focused; Adaptive Graphics off; camera tour on)`,
      seconds: 6, phases: 'active', perf: settings({ graphicsQuality, focusedFps, unfocusedFps: 22, backgroundPolicy: 'adaptive', adaptiveGraphics: false }), tour: true, profile: 'matrix',
    });
  }
}

const scenarios = [
  ...matrix,
  {
    id: 'focus-transitions', group: 'background', note: 'Balanced defaults (Medium 60/22 Adaptive, Adaptive Graphics off for deterministic caps): real win.focus()/win.blur() transitions focused → unfocused → focused.',
    seconds: 9, phases: 'active,unfocused,active', perf: settings({ adaptiveGraphics: false }), tour: true, profile: 'focus',
  },
  {
    id: 'constant-unfocused', group: 'background', note: 'Constant policy: Medium graphics, 60 FPS focused, unfocused stored limit 15 (ignored by Constant); real blur keeps 60 FPS while visible.',
    seconds: 8, phases: 'active,unfocused', perf: settings({ graphicsQuality: 'medium', focusedFps: 60, unfocusedFps: 15, backgroundPolicy: 'constant', adaptiveGraphics: false }), tour: true, profile: 'constant',
  },
  {
    id: 'adaptive-background-30', group: 'background', note: 'Adaptive background with independent unfocused limit 30 (High graphics, focused 60, unfocused 30): real blur uses 30 FPS, focus returns to 60.',
    seconds: 8, phases: 'active,unfocused,active', perf: settings({ graphicsQuality: 'high', focusedFps: 60, unfocusedFps: 30, backgroundPolicy: 'adaptive', adaptiveGraphics: false }), tour: true, profile: 'adaptivebg',
  },
  {
    id: 'hidden-minimized', group: 'window', note: 'Real win.hide() → 3 s → showInactive() and win.minimize() → 3 s → restore(): no rendering; logical-only hidden ticks advance world time/points; presentation/particle/animation counters frozen; bounded reconciliation on restore.',
    seconds: 8, phases: 'hidden,minimized', perf: settings({ adaptiveGraphics: false }), profile: 'hidden',
  },
  {
    id: 'persist-1-save', group: 'persistence', note: 'Persistence launch 1: set a non-default custom policy with --persist-settings on an isolated profile; Electron writes settings.json[performance].',
    seconds: 4, phases: 'active', perf: settings({ graphicsQuality: 'high', focusedFps: 30, unfocusedFps: 15, backgroundPolicy: 'constant', adaptiveGraphics: false }), profile: 'persist',
    extraArgs: ['--persist-settings'], persistOverride: true,
  },
  {
    id: 'persist-2-reboot', group: 'persistence', note: 'Persistence launch 2 on the same isolated profile without --perf: boots from persisted settings.json[performance] and runs the High / 30 FPS / Constant / Adaptive Graphics off policy.',
    seconds: 4, phases: 'active', perf: null, profile: 'persist', extraArgs: ['--persist-settings', '--perf-mode'], expectSettings: settings({ graphicsQuality: 'high', focusedFps: 30, unfocusedFps: 15, backgroundPolicy: 'constant', adaptiveGraphics: false }),
  },
  {
    id: 'adaptive-graphics-recovery', group: 'adaptive', note: 'Real Adaptive Graphics under transient CPU contention: requested High @ 60 FPS with camera tour. Eight CPU-bound Node worker processes (external to Electron, 28 s) simulate other applications using the machine; the controller sees only real frame timings. Consecutive pressured windows must step down within the High ceiling (High→Medium→Low), cooldown must space changes, and once the load ends consecutive calm windows must recover gradually (Low→Medium→High). No synthetic samples or forced quality state.',
    seconds: 56, phases: 'active', perf: settings({ graphicsQuality: 'high', focusedFps: 60, unfocusedFps: 22, backgroundPolicy: 'adaptive', adaptiveGraphics: true }), profile: 'adaptive', tour: true, cpuLoad: { workers: 8, seconds: 28 },
  },
  {
    id: 'preset-cycle', group: 'leak', note: 'Repeated preset changes every 1.1 s (Eco → Balanced → Beautiful → Performance → …) for ~17 s on one world: memory/calls/programs must not leak monotonically across quality transitions.',
    seconds: 17, phases: 'active', perf: settings({ adaptiveGraphics: false }), profile: 'cycle', presetCycle: true,
  },
  {
    id: 'weather-rain-30', group: 'weather', note: 'Rain at Medium / 30 FPS with camera tour: wetness accumulation, rain impacts, no frozen frames; state continuous.',
    seconds: 7, phases: 'active', weather: 'rain', hour: '17', perf: settings({ focusedFps: 30, adaptiveGraphics: false }), tour: true, profile: 'rain',
  },
  {
    id: 'weather-snow-15', group: 'weather', note: 'Snow at High / 15 FPS with camera tour: snow cover accumulation, snow impacts, no frozen frames; state continuous at the lowest cap + highest quality combination.',
    seconds: 7, phases: 'active', weather: 'snow', hour: '16', perf: settings({ graphicsQuality: 'high', focusedFps: 15, adaptiveGraphics: false }), tour: true, profile: 'snow',
  },
  {
    id: 'ui-settings', group: 'ui', note: 'Real Electron player UI: open Settings via the rendered dock button, click Eco, High, focused 30, Constant (unfocused disabled), Adaptive Graphics Off, focused 22, attempt disabled unfocused 60, Adaptive, unfocused 60, then Restore Defaults — reading shared runtime state and labels back from the page; captures the open Graphics & Performance sheet.',
    seconds: 8, phases: 'active', perf: null, profile: 'ui', uiTest: true,
  },
];

function setLowIntegrity(dir) {
  fs.mkdirSync(dir, { recursive: true });
  if (process.platform !== 'win32') return;
  // Never touch the user's real profile or repository files: only the dedicated staging directory (isolated profiles,
  // raw reports and screenshots written by the Low-integrity Electron process).
  const res = spawnSync('icacls', [dir, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { encoding: 'utf8', windowsHide: true });
  if (res.status !== 0) throw new Error(`icacls Low integrity failed for ${dir}: ${res.stderr || res.stdout}`);
}
setLowIntegrity(STAGE);
fs.mkdirSync(RAW_DIR, { recursive: true });
fs.mkdirSync(path.join(OUT_DIR, 'visual'), { recursive: true });
const selected = scenarios.filter((s) => !ONLY_IDS || ONLY_IDS.has(s.id));
if (!selected.length) { console.error('No matching scenarios. Known ids:', scenarios.map((s) => s.id).join(', ')); process.exit(1); }
if (!fs.existsSync(ELECTRON)) { console.error('Electron binary missing; run npm ci first.'); process.exit(1); }
if (!fs.existsSync(path.join(ROOT, 'dist/desktop.html'))) { console.error('dist/desktop.html missing; run npm run build first.'); process.exit(1); }

const summary = {
  kind: 'user-graphics-acceptance-suite', label: LABEL, startedAt: new Date().toISOString(),
  runtime: 'Electron dev runtime on built dist/ (node_modules/electron/dist/electron.exe + dist/)', launchArgs: '--no-sandbox (environment workaround; see tools/evidence/user-graphics-suite.mjs)',
  stage: STAGE, rawDir: RAW_DIR, scenarios: [], note: 'Raw reports and screenshots are written by the real Electron app; summary aggregates them. No real player profile is used (PB_USER_DATA points into the staging dir).',
};
// --merge keeps earlier scenarios in the aggregate summary and raw/ folder while re-running only the selected ids.
if (has('merge') && fs.existsSync(path.join(OUT_DIR, 'user-graphics-summary.json'))) {
  try {
    const prior = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'user-graphics-summary.json'), 'utf8'));
    if (Array.isArray(prior.scenarios)) summary.prior = prior.scenarios;
  } catch { /* fresh summary */ }
}

function runScenario(s) {
  const id = s.id;
  const scStage = path.join(STAGE, 'scenarios', id);
  const shots = path.join(scStage, 'shots');
  const profile = path.join(STAGE, 'profiles', s.profile || id);
  fs.mkdirSync(shots, { recursive: true });
  // The persistence test must start from a clean isolated profile (no previous settings.json) on launch 1.
  if (id === 'persist-1-save' && fs.existsSync(profile)) fs.rmSync(profile, { recursive: true, force: true });
  fs.mkdirSync(profile, { recursive: true });
  setLowIntegrity(STAGE);
  const outFile = path.join(scStage, 'report.json');
  const eargs = ['.', '--no-sandbox', `--selftest=${s.seconds}`, '--world=lab', '--view=world', '--tiers=user', `--phases=${s.phases}`, `--out=${outFile}`, `--shots=${shots}`,
    ...(s.weather ? [`--weather=${s.weather}`, `--hour=${s.hour ?? '16.2'}`] : s.weather === undefined ? ['--weather=autumn', '--hour=16.2'] : []),
    ...(s.tour ? ['--tour'] : []), ...(s.presetCycle ? ['--preset-cycle'] : []),
    ...(s.windowSize ? [`--window-size=${s.windowSize}`] : []), ...(s.shrinkAfter !== undefined ? [`--shrink-after=${s.shrinkAfter}`] : []),
    ...(s.perf ? [`--perf=${JSON.stringify(s.perf)}`] : []), ...(s.extraArgs ?? [])];
  if (s.cpuLoad) eargs.push(`--cpu-load=${s.cpuLoad.workers}`, `--cpu-load-seconds=${s.cpuLoad.seconds}`);
  if (s.uiTest) eargs.push('--ui-test');
  const env = { ...process.env, PB_USER_DATA: profile };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.PB_IPC_DEBUG;
  const t0 = Date.now();
  const res = spawnSync(ELECTRON, eargs, { cwd: ROOT, env, encoding: 'utf8', timeout: Math.max(120000, (s.seconds + 75) * 1000), windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  const elapsed = +((Date.now() - t0) / 1000).toFixed(1);
  const scRaw = path.join(RAW_DIR, id);
  fs.mkdirSync(scRaw, { recursive: true });
  fs.writeFileSync(path.join(scRaw, 'electron-stdout.log'), res.stdout || '');
  // Keep only non-cache-noise stderr lines (cache warnings are expected under the Low-integrity staging profile).
  const errLines = (res.stderr || '').split(/\r?\n/).filter((l) => l.trim() && !/persistent_cache_sandboxed_file_factory|simple_backend_impl|disk_cache\.cc|gpu_disk_cache|network_sandbox|Failed to create cache directory|Unable to create cache|Unable to move the cache|Gpu Cache Creation|Simple Cache Backend|network_sandbox_grant_result_helper/.test(l));
  fs.writeFileSync(path.join(scRaw, 'electron-stderr-filtered.log'), errLines.join('\n') + (errLines.length ? '\n' : ''));
  let report = null;
  if (fs.existsSync(outFile)) {
    report = JSON.parse(fs.readFileSync(outFile, 'utf8'));
    fs.copyFileSync(outFile, path.join(scRaw, 'report.json'));
    fs.writeFileSync(path.join(RAW_DIR, `${id}.json`), JSON.stringify(report, null, 2));
  }
  if (fs.existsSync(shots)) for (const f of fs.readdirSync(shots)) if (f.endsWith('.png')) fs.copyFileSync(path.join(shots, f), path.join(scRaw, f));
  // Copy the first active screenshot of the matrix as a named visual review image.
  const shotName = s.group === 'matrix' && fs.existsSync(path.join(shots, 'desktop-user-autumn.png')) ? `matrix-${id}.png` : null;
  if (shotName) fs.copyFileSync(path.join(shots, 'desktop-user-autumn.png'), path.join(OUT_DIR, 'visual', shotName));
  if (s.uiTest && fs.existsSync(path.join(shots, 'desktop-settings-ui.png'))) {
    fs.copyFileSync(path.join(shots, 'desktop-settings-ui.png'), path.join(OUT_DIR, 'visual', 'settings-ui.png'));
    fs.copyFileSync(path.join(shots, 'desktop-settings-ui.png'), path.join(scRaw, 'desktop-settings-ui.png'));
  }
  if (id === 'persist-1-save' || id === 'persist-2-reboot') {
    const settingsFile = path.join(profile, 'settings.json');
    if (fs.existsSync(settingsFile)) fs.copyFileSync(settingsFile, path.join(scRaw, 'profile-settings.json'));
  }
  const entry = {
    id, group: s.group, note: s.note, elapsedSeconds: elapsed, exitCode: res.status, signal: res.signal, timedOut: res.error?.code === 'ETIMEDOUT' || false,
    reportProduced: !!report, reportKind: report?.kind ?? null, seconds: s.seconds, phases: s.phases, perfRequested: s.perf, tour: !!s.tour,
    persistOverride: !!s.persistOverride, expectSettings: s.expectSettings ?? null,
    rawReport: report ? path.relative(OUT_DIR, path.join(scRaw, 'report.json')).replace(/\\/g, '/') : null,
    results: report?.results ? report.results.map((r) => summarizeResult(r)) : [], ui: report?.ui ?? null, uiError: report?.error ?? null, stdoutTail: (res.stdout || '').split(/\r?\n/).filter((l) => l.includes('[selftest-fail]') || l.includes('Uncaught') || l.includes('[page-error]')).slice(0, 8),
  };
  summary.scenarios.push(entry);
  const first = entry.results[0];
  console.log(`[suite] ${id}: exit ${res.status}${entry.timedOut ? ' TIMEOUT' : ''} in ${elapsed}s — ${entry.results.map((r) => `${r.phase}: ${r.fps ?? '?'} fps (${r.effectiveCap ?? '?'} cap) gpu ${r.gpuMs ?? 'n/a'} calls ${r.calls ?? '?'}`).join(' | ') || 'NO RESULT'}`);
  return entry;
}

function summarizeResult(r) {
  const p = r.performance ?? null;
  return {
    tier: r.tier, phase: r.phase, fps: r.fps, frameMs: r.frameMs, frameP50Ms: r.frameP50Ms, frameP95Ms: r.frameP95Ms, frameP99Ms: r.frameP99Ms, frameMaxMs: r.frameMaxMs, gpuMs: r.gpuMs, gpuMaxMs: r.gpuMaxMs,
    simMs: r.simMs, renderMs: r.renderMs, calls: r.calls !== undefined ? Math.round(r.calls) : null, triangles: r.triangles, heapMB: r.heapMB, heapLastMB: r.heapLastMB,
    frameCap: r.frameCap, powerMode: r.powerMode, graphicsQuality: r.graphicsQuality,
    presetId: p?.presetId ?? null, presetLabel: p?.presetLabel ?? null, settings: p?.settings ?? null, backgroundPolicy: p?.backgroundPolicy ?? null,
    policy: p?.policy ? { mode: p.policy.mode, effectiveFps: p.policy.effectiveFps, effectiveBackgroundFps: p.policy.effectiveBackgroundFps, configuredFocusedFps: p.policy.configuredFocusedFps, configuredUnfocusedFps: p.policy.configuredUnfocusedFps, clampedToForeground: p.policy.clampedToForeground, renderSuspended: p.policy.renderSuspended, reason: p.policy.reason } : null,
    activity: p?.activity ?? null, activityElectron: r.activityElectron ?? null, activityElectronBefore: r.activityElectronBefore ?? null,
    measuredFpsFromPage: p?.measuredFps ?? null, frameIntervalMs: p?.frameIntervalMs ?? null, cpuFrameMs: p?.cpuFrameMs ?? null,
    gpu: p?.gpu ?? null, memory: p?.memory ?? null, renderer: p?.renderer ?? null,
    requestedFpsCap: p?.requestedFpsCap ?? null, effectiveFpsCap: p?.effectiveFpsCap ?? null,
    budgetEffective: p?.graphics?.effectiveBudget ?? null, adaptive: p?.graphics?.adaptive ?? null, adaptiveChanges: p?.graphics?.adaptive?.changes ?? [],
    camera: r.camera ?? null, adaptiveOverview: r.adaptive ?? null, world: r.world ?? null, viewport: r.viewport ?? null, dpr: r.dpr ?? null, tour: r.tour ?? null,
    logical: r.logical ?? null, series: r.series ?? [], process: r.process ?? null,
    ...(r.surface ? { surface: r.surface, surfaceEvents: r.surfaceEvents } : {}),
    hidden: r.phase === 'hidden' || r.phase === 'minimized' ? {
      mechanism: r.mechanism, hiddenWallSeconds: r.hiddenWallSeconds, pointsBefore: r.pointsBefore, pointsDuring: r.pointsDuring, pointsDuring2: r.pointsDuring2, pointsAfter: r.pointsAfter, pointsResumed: r.pointsResumed,
      worldTimeBefore: r.worldTimeBefore, worldTimeDuring: r.worldTimeDuring, worldTimeDuring2: r.worldTimeDuring2, worldTimeAfter: r.worldTimeAfter, worldTimeResumed: r.worldTimeResumed,
      hiddenPlan: r.hiddenPlan, hiddenStateDuring: r.hiddenStateDuring, focusedAfterResume: r.focusedAfterResume, logicalBefore: r.logicalBefore, logicalDuring1: r.logicalDuring1, logicalDuring: r.logicalDuring, logicalAfter: r.logicalAfter, windowDuring: r.windowDuring, windowAfter: r.windowAfter,
    } : null,
    ...(r.presetCycle ? { presetCycle: r.presetCycle } : {}),
    ...(r.cpuLoad ? { cpuLoad: r.cpuLoad } : {}),
  };
}

try {
  for (const s of selected) runScenario(s);
  summary.finishedAt = new Date().toISOString();
  if (summary.prior) {
    const byId = new Map(summary.prior.map((s) => [s.id, s]));
    for (const s of summary.scenarios) byId.set(s.id, s);
    summary.scenarios = scenarios.map((s) => byId.get(s.id)).filter(Boolean);
    delete summary.prior;
  }
  summary.raw = undefined;
  // summary.json is the compact aggregate; each full raw report is kept at raw/<id>.json and raw/<id>/report.json
  fs.writeFileSync(path.join(OUT_DIR, `user-graphics-summary-${LABEL}.json`), JSON.stringify(summary, null, 2));
  fs.writeFileSync(path.join(OUT_DIR, 'user-graphics-summary.json'), JSON.stringify(summary, null, 2));
  console.log(`[suite] wrote ${path.join(OUT_DIR, 'user-graphics-summary.json')} (${summary.scenarios.length} scenarios)`);
} catch (e) {
  console.error('[suite] failed:', e?.stack || e);
  process.exitCode = 1;
}
