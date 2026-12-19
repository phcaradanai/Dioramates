/**
 * R08 bounded fresh desktop performance measurements (Workstream D, continuation 02).
 *
 * Measures the CURRENT integrated build in dist/ through the real Electron 45.7.0 dev runtime and the desktop
 * page's existing selftest harness. It does not build, modify dist/, change source, or touch the real player profile.
 *
 * What it does:
 *  1. Records dist/ provenance (every file's SHA-256, sizes, timestamps, aggregate hash) and git HEAD before/after.
 *  2. Runs a bounded set of focused selftest scenarios (solo H01 forest-glade 9-tile overview + World Lab 36-tile
 *     connected overview, foreground/unfocused, Low/Medium/High graphics at selected frame caps; active camera tour
 *     unless labelled static). `--perf=<json>` applies the requested PerformanceSettings through the real page
 *     runtime; Adaptive Graphics is OFF for controlled budget rows, except the explicit Balanced-default row.
 *  3. Runs two separate Playwright-attached probe launches to collect window.pb.world.runtimeProbe() snapshots
 *     (renderBreakdown + gpuEstimate). Probe-run timing is NOT used as a benchmark row.
 *  4. Writes raw Electron reports/logs/screenshots under raw/ and an aggregate summary.json.
 *
 * Environment note (same workaround as tools/evidence/user-graphics-suite.mjs and r07-player-polish.mjs): in this
 * Windows session Electron's normal sandbox is unavailable, so Electron is launched with --no-sandbox (Low integrity).
 * Isolated PB_USER_DATA profiles and all Electron write targets live under a dedicated Low-integrity temp staging dir;
 * this normal-integrity Node script copies raw outputs into reports/production/r08-performance/ and never uses the
 * real player profile. Outputs are evidence for Electron 45.7.0 dev runtime on built dist/, not a packaged portable exe.
 *
 * Usage:
 *   node tools/evidence/r08-performance.mjs --label=fresh-r08 --out=reports/production/r08-performance
 *   node tools/evidence/r08-performance.mjs --only=world-lab-medium-fg60 --skip-probes
 *   node tools/evidence/r08-performance.mjs --resume --out=reports/production/r08-performance
 */
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ELECTRON = path.join(ROOT, 'node_modules/electron/dist/electron.exe');
const DIST = path.join(ROOT, 'dist');
const args = process.argv.slice(2);
const val = (name, fallback = null) => {
  const i = args.findIndex((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (i < 0) return fallback;
  const a = args[i];
  return a.includes('=') ? a.slice(a.indexOf('=') + 1) : args[i + 1] ?? fallback;
};
const has = (name) => args.some((a) => a === `--${name}` || a.startsWith(`--${name}=`));
const only = (val('only') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const ONLY_IDS = only.length ? new Set(only) : null;
const SKIP_PROBES = has('skip-probes');
const RESUME = has('resume');
const LABEL = val('label', 'fresh-r08');
const OUT_DIR = path.resolve(ROOT, val('out', 'reports/production/r08-performance'));
const RAW_DIR = path.join(OUT_DIR, 'raw');
const RUN_STAMP = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
const STAGE = path.resolve(val('stage', path.join(os.tmpdir(), `pb-r08-performance-${RUN_STAMP}-${process.pid}`)));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const round = (v, d = 2) => (typeof v === 'number' && Number.isFinite(v) ? +v.toFixed(d) : null);
const mean = (arr, d = 2) => { const a = arr.filter((v) => typeof v === 'number' && Number.isFinite(v)); return a.length ? round(a.reduce((s, v) => s + v, 0) / a.length, d) : null; };

// Requested settings passed as the real desktop page's --perf=<json> payload. Adaptive Graphics is OFF for
// controlled budget rows so the requested graphics ceiling is what is measured; the explicit Balanced-default row
// turns it ON (actual default preset) and should stay at Medium when calm.
const controlled = (graphicsQuality, focusedFps, unfocusedFps = 22, backgroundPolicy = 'adaptive', adaptiveGraphics = false) => ({
  graphicsQuality, focusedFps, unfocusedFps, backgroundPolicy, adaptiveGraphics,
});
const autumn = { weather: 'autumn', hour: '16.2' };

const scenarios = [
  {
    id: 'solo-h01-low-fg30', group: 'solo-h01-foreground',
    note: 'Solo H01 forest-glade (9 tiles, --view=world overview) — Low graphics, focused target 30 FPS; Adaptive background policy (unfocused 22 retained but not exercised), Adaptive Graphics OFF; camera tour ON; clear autumn 16.2 h; foreground active.',
    seconds: 6, phases: 'active', perf: controlled('low', 30), scene: 'forest-glade', view: 'world', tour: true, ...autumn,
  },
  {
    id: 'solo-h01-medium-focus-cycle', group: 'solo-h01-background',
    note: 'Solo H01 forest-glade (9 tiles, world overview) — Medium graphics, focused target 60 FPS / unfocused target 22 FPS, Adaptive background policy, Adaptive Graphics OFF; camera tour ON; clear autumn 16.2 h. Real win focus → unfocused → focus return; each phase 6 s after 4.5 s warm-up.',
    seconds: 18, phases: 'active,unfocused,active', perf: controlled('medium', 60, 22), scene: 'forest-glade', view: 'world', tour: true, ...autumn,
  },
  {
    id: 'solo-h01-high-fg60', group: 'solo-h01-foreground',
    note: 'Solo H01 forest-glade (9 tiles, world overview) — High graphics, focused target 60 FPS; Adaptive background policy, Adaptive Graphics OFF; camera tour ON; clear autumn 16.2 h; foreground active.',
    seconds: 8, phases: 'active', perf: controlled('high', 60, 22), scene: 'forest-glade', view: 'world', tour: true, ...autumn,
  },
  {
    id: 'world-lab-low-fg30', group: 'world-lab-foreground',
    note: 'Connected World Lab (--world=lab: forest-glade + moonbell-springs + sakura-retreat + autumn-hollow, 36 tiles, world overview) — Low graphics, focused target 30 FPS; Adaptive background policy, Adaptive Graphics OFF; camera tour ON; clear autumn 16.2 h; foreground active.',
    seconds: 6, phases: 'active', perf: controlled('low', 30), worldLab: true, view: 'world', tour: true, ...autumn,
  },
  {
    id: 'world-lab-low-fg60', group: 'world-lab-foreground',
    note: 'Connected World Lab 36 tiles, world overview — Low graphics, focused target 60 FPS; Adaptive background policy, Adaptive Graphics OFF; camera tour ON; clear autumn 16.2 h; foreground active.',
    seconds: 6, phases: 'active', perf: controlled('low', 60, 22), worldLab: true, view: 'world', tour: true, ...autumn,
  },
  {
    id: 'world-lab-medium-fg60', group: 'world-lab-foreground',
    note: 'Connected World Lab 36 tiles, world overview — PRIMARY fresh max-world row: Medium graphics, focused target 60 FPS; Adaptive background policy, Adaptive Graphics OFF; camera tour ON; clear autumn 16.2 h; foreground active; 10 s measured window after 4.5 s warm-up.',
    seconds: 10, phases: 'active', perf: controlled('medium', 60, 22), worldLab: true, view: 'world', tour: true, ...autumn,
  },
  {
    id: 'world-lab-medium-focus-cycle', group: 'world-lab-background',
    note: 'Connected World Lab 36 tiles, world overview — Medium graphics, focused target 60 FPS / unfocused target 22 FPS, Adaptive background policy, Adaptive Graphics OFF; camera tour ON; clear autumn 16.2 h. Real win focus → unfocused → focus return; each phase 6 s after 4.5 s warm-up.',
    seconds: 18, phases: 'active,unfocused,active', perf: controlled('medium', 60, 22), worldLab: true, view: 'world', tour: true, ...autumn,
  },
  {
    id: 'world-lab-medium-static-fg60', group: 'world-lab-foreground',
    note: 'Connected World Lab 36 tiles, world overview — Medium graphics, focused target 60 FPS; same controlled settings as world-lab-medium-fg60 but camera tour OFF (static overview), so it is not a tour row; clear autumn 16.2 h; foreground active.',
    seconds: 6, phases: 'active', perf: controlled('medium', 60, 22), worldLab: true, view: 'world', tour: false, ...autumn,
  },
  {
    id: 'world-lab-balanced-default-fg60', group: 'world-lab-foreground',
    note: 'Connected World Lab 36 tiles, world overview — actual Balanced default preset settings (Medium graphics, focused 60 / unfocused 22, adaptive background, Adaptive Graphics ON) to observe the default controller under quiet conditions; camera tour ON; clear autumn 16.2 h; foreground active.',
    seconds: 6, phases: 'active', perf: { graphicsQuality: 'medium', focusedFps: 60, unfocusedFps: 22, backgroundPolicy: 'adaptive', adaptiveGraphics: true }, worldLab: true, view: 'world', tour: true, ...autumn,
  },
  {
    id: 'world-lab-high-fg30', group: 'world-lab-foreground',
    note: 'Connected World Lab 36 tiles, world overview — High graphics, focused target 30 FPS; Adaptive background policy, Adaptive Graphics OFF; camera tour ON; clear autumn 16.2 h; foreground active.',
    seconds: 6, phases: 'active', perf: controlled('high', 30, 22), worldLab: true, view: 'world', tour: true, ...autumn,
  },
  {
    id: 'world-lab-high-fg60', group: 'world-lab-foreground',
    note: 'Connected World Lab 36 tiles, world overview — High graphics, focused target 60 FPS; Adaptive background policy, Adaptive Graphics OFF; camera tour ON; clear autumn 16.2 h; foreground active. Direct fresh check of the historically reported High@60 shortfall.',
    seconds: 8, phases: 'active', perf: controlled('high', 60, 22), worldLab: true, view: 'world', tour: true, ...autumn,
  },
  {
    id: 'world-lab-medium-constant-unfocused', group: 'world-lab-background',
    note: 'Connected World Lab 36 tiles, world overview — Medium graphics, focused 60, Constant background policy (unfocused stored limit 60 is inert under Constant), Adaptive Graphics OFF; camera tour ON; clear autumn 16.2 h. Real focus → unfocused; each phase 6 s after 4.5 s warm-up; checks rendering stays at the focused limit while visible but unfocused.',
    seconds: 12, phases: 'active,unfocused', perf: controlled('medium', 60, 60, 'constant', false), worldLab: true, view: 'world', tour: true, ...autumn,
  },
];

// Separate, short Playwright-attached probe launches for scene-to-scene attribution (runtimeProbe/renderBreakdown/gpuEstimate).
const probeRuns = [
  {
    id: 'probe-solo-h01-medium-fg60', group: 'solo-h01-foreground',
    note: 'Read-only runtimeProbe snapshots (renderBreakdown + gpuEstimate) during a separate Medium/60 solo H01 forest-glade 9-tile overview tour run. This Playwright-attached probe run is NOT used for FPS/timing rows.',
    seconds: 8, phases: 'active', perf: controlled('medium', 60, 22), scene: 'forest-glade', view: 'world', tour: true, ...autumn,
  },
  {
    id: 'probe-world-lab-medium-fg60', group: 'world-lab-foreground',
    note: 'Read-only runtimeProbe snapshots (renderBreakdown + gpuEstimate) during a separate Medium/60 World Lab 36-tile overview tour run. This Playwright-attached probe run is NOT used for FPS/timing rows.',
    seconds: 8, phases: 'active', perf: controlled('medium', 60, 22), worldLab: true, view: 'world', tour: true, ...autumn,
  },
];

function setLowIntegrity(dir) {
  fs.mkdirSync(dir, { recursive: true });
  if (process.platform !== 'win32') return;
  // Only the dedicated temp staging directory (isolated profiles, raw reports and screenshots written by the
  // Low-integrity Electron process). Never the real profile or repository files.
  const res = spawnSync('icacls', [dir, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { encoding: 'utf8', windowsHide: true });
  if (res.status !== 0) throw new Error(`icacls Low integrity failed for ${dir}: ${res.stderr || res.stdout}`);
}

function sha256Buf(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }
function sha256File(file) { return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'); }
function walkFiles(dir, base = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) walkFiles(abs, base, out);
    else if (e.isFile()) out.push({ abs, rel: path.relative(base, abs).split(path.sep).join('/') });
  }
  return out;
}
function distProvenance() {
  const files = [];
  for (const { abs, rel } of walkFiles(DIST).sort((a, b) => a.rel.localeCompare(b.rel))) {
    const st = fs.statSync(abs);
    files.push({ rel, bytes: st.size, mtime: st.mtime.toISOString(), sha256: sha256File(abs) });
  }
  const aggInput = files.map((f) => `${f.rel}\0${f.bytes}\0${f.sha256}\n`).join('');
  const keyAssets = files.filter((f) => /^assets\/(desktop-|performanceRuntime-|studio-|worldLayout-|index-).*\.(js|css)$/.test(f.rel) || /^(desktop|index)\.html$/.test(f.rel));
  const mtimes = files.map((f) => f.mtime).sort();
  return {
    distPath: DIST, capturedAt: new Date().toISOString(), fileCount: files.length,
    totalBytes: files.reduce((s, f) => s + f.bytes, 0),
    earliestMtime: mtimes[0] ?? null, latestMtime: mtimes[mtimes.length - 1] ?? null,
    aggregateSha256: sha256Buf(aggInput), hashMethod: 'sha256 over sorted lines rel\\0bytes\\0sha256\\n for every file under dist/',
    keyAssets, files,
  };
}
function gitInfo() {
  const run = (a) => { const r = spawnSync('git', a, { cwd: ROOT, encoding: 'utf8', windowsHide: true }); return r.status === 0 ? r.stdout.trim() : null; };
  return { head: run(['rev-parse', 'HEAD']), shortHead: run(['rev-parse', '--short', 'HEAD']), headSubject: run(['log', '-1', '--format=%h %ad %s', '--date=iso']), branch: run(['rev-parse', '--abbrev-ref', 'HEAD']), statusShort: run(['status', '--short']) };
}
function buildArgs(s, outFile, shotsDir) {
  const eargs = ['.', '--no-sandbox', `--selftest=${s.seconds}`, '--tiers=user', `--phases=${s.phases}`, `--out=${outFile}`, `--shots=${shotsDir}`];
  if (s.worldLab) eargs.push('--world=lab'); else if (s.scene) eargs.push(`--scene=${s.scene}`);
  if (s.view) eargs.push(`--view=${s.view}`);
  if (s.weather) eargs.push(`--weather=${s.weather}`, `--hour=${s.hour ?? '16.2'}`);
  if (s.tour) eargs.push('--tour');
  if (s.perf) eargs.push(`--perf=${JSON.stringify(s.perf)}`);
  return eargs;
}
function cleanEnv(profile) {
  const env = { ...process.env, PB_USER_DATA: profile };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.PB_IPC_DEBUG;
  return env;
}
function copyShots(shotsDir, destDir) {
  if (!fs.existsSync(shotsDir)) return [];
  fs.mkdirSync(destDir, { recursive: true });
  const names = fs.readdirSync(shotsDir).filter((f) => f.endsWith('.png'));
  for (const f of names) fs.copyFileSync(path.join(shotsDir, f), path.join(destDir, f));
  return names;
}
function pickBudget(b) {
  if (!b) return null;
  const keys = ['label', 'requestedQuality', 'effectiveQuality', 'adaptiveApplied', 'adaptiveLevel', 'effectivePixelRatio', 'renderPixels', 'renderScale', 'shadows', 'shadowMapSize', 'shadowCasterBudget', 'overviewShadows', 'ambientOcclusion', 'antialias', 'postProcessing', 'textureResolution', 'contactShadows', 'vegetationDensity', 'waterComplexity', 'particleDensity', 'effectComplexity', 'lod1BelowPx', 'hideBelowPx', 'hysteresisPx', 'overviewVegetationScale', 'overviewParticleScale'];
  const out = {};
  for (const k of keys) if (b[k] !== undefined) out[k] = b[k];
  return out;
}
function extractResult(r) {
  const p = r.performance ?? null;
  const procSeries = Array.isArray(r.process?.series) ? r.process.series : [];
  const ws = procSeries.map((x) => x.memMB);
  const cpu = procSeries.map((x) => x.cpuPercent);
  return {
    tier: r.tier, phase: r.phase, requestedPhase: r.requestedPhase ?? null,
    fps: r.fps, measuredFpsRing: p?.measuredFps ?? null,
    cpuFrameMs: { meanResult: r.frameMs, simMs: r.simMs, renderMs: r.renderMs, ring: p?.cpuFrameMs ?? null },
    frameP50Ms: r.frameP50Ms, frameP95Ms: r.frameP95Ms, frameP99Ms: r.frameP99Ms, frameMaxMs: r.frameMaxMs,
    frameIntervalMsRing: p?.frameIntervalMs ?? null,
    gpuMs: r.gpuMs, gpuMaxMs: r.gpuMaxMs, gpuDiag: p?.gpu ?? null, gpuTimerAvailable: p?.gpu?.available ?? null,
    calls: r.calls, triangles: r.triangles, callsLastSeries: r.series?.length ? r.series[r.series.length - 1].calls : null, trianglesLastSeries: r.series?.length ? r.series[r.series.length - 1].triangles : null,
    heapMBMean: r.heapMB, heapLastMB: r.heapLastMB ?? null,
    workingSetMeanMB: mean(ws, 2), workingSetMinMB: ws.length ? round(Math.min(...ws), 2) : null, workingSetMaxMB: ws.length ? round(Math.max(...ws), 2) : null,
    electronProcessCpuPercentMean: mean(cpu, 2), electronProcessCpuPercentSeries: cpu,
    electronProcessMemorySeriesMB: ws,
    processFinal: r.process?.service ?? null,
    gpuResourceEstimateMB: p?.memory?.gpuResourceEstimateMB ?? null, diagnosticsMemory: p?.memory ?? null,
    renderer: p?.renderer ?? null,
    presetId: p?.presetId ?? null, presetLabel: p?.presetLabel ?? null, requestedSettings: p?.settings ?? null, backgroundPolicy: p?.backgroundPolicy ?? null,
    policy: p?.policy ?? null, activity: p?.activity ?? null, electronActivityAfter: r.activityElectron ?? null, electronActivityBefore: r.activityElectronBefore ?? null,
    effectiveBudget: pickBudget(p?.graphics?.effectiveBudget), adaptiveState: p?.graphics?.adaptive ? { effective: p.graphics.adaptive.effective, enabled: p.graphics.adaptive.enabled, downgrades: p.graphics.adaptive.downgrades, upgrades: p.graphics.adaptive.upgrades, changesCount: Array.isArray(p.graphics.adaptive.changes) ? p.graphics.adaptive.changes.length : null, changes: p.graphics.adaptive.changes ?? null } : null,
    graphicsQuality: r.graphicsQuality ?? null, powerMode: r.powerMode ?? null, frameCap: r.frameCap ?? null, powerTargetFps: r.powerTargetFps ?? null,
    world: r.world ?? null, camera: r.camera ?? null, tour: r.tour ?? null, viewport: r.viewport ?? null, dpr: r.dpr ?? null, view: r.view ?? null, worldModeReport: null,
    logicalWork: r.logical?.work ?? null, renderedFramesRing: p?.renderedFrames ?? null,
  };
}

const metaFor = (id) => path.join(RAW_DIR, id, 'run-meta.json');
function runScenario(s) {
  const id = s.id;
  const scRaw = path.join(RAW_DIR, id);
  const reportPath = path.join(scRaw, 'report.json');
  if (RESUME && fs.existsSync(reportPath) && fs.existsSync(metaFor(id))) {
    console.log(`[r08] resume skip ${id} (existing raw report)`);
    return;
  }
  const scStage = path.join(STAGE, 'scenarios', id);
  const shots = path.join(scStage, 'shots');
  const profile = path.join(STAGE, 'profiles', id);
  fs.mkdirSync(shots, { recursive: true });
  fs.mkdirSync(profile, { recursive: true });
  setLowIntegrity(STAGE);
  const outFile = path.join(scStage, 'report.json');
  const eargs = buildArgs(s, outFile, shots);
  const env = cleanEnv(profile);
  const t0 = Date.now();
  const res = spawnSync(ELECTRON, eargs, { cwd: ROOT, env, encoding: 'utf8', timeout: Math.max(120000, (s.seconds + 75) * 1000), windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  const elapsed = +((Date.now() - t0) / 1000).toFixed(1);
  fs.mkdirSync(scRaw, { recursive: true });
  fs.writeFileSync(path.join(scRaw, 'electron-stdout.log'), res.stdout || '');
  const errLines = (res.stderr || '').split(/\r?\n/).filter((l) => l.trim() && !/persistent_cache_sandboxed_file_factory|simple_backend_impl|disk_cache\.cc|gpu_disk_cache|network_sandbox|Failed to create cache directory|Unable to create cache|Unable to move the cache|Gpu Cache Creation|Simple Cache Backend|network_sandbox_grant_result_helper/.test(l));
  fs.writeFileSync(path.join(scRaw, 'electron-stderr-filtered.log'), errLines.join('\n') + (errLines.length ? '\n' : ''));
  let report = null;
  if (fs.existsSync(outFile)) {
    try { report = JSON.parse(fs.readFileSync(outFile, 'utf8')); } catch (e) { report = null; }
  }
  if (report) {
    fs.copyFileSync(outFile, reportPath);
    const copied = copyShots(shots, path.join(scRaw, 'shots'));
    const meta = { id, elapsedSeconds: elapsed, exitCode: res.status, signal: res.signal ?? null, timedOut: res.error?.code === 'ETIMEDOUT' || false, launchedArgs: eargs, reportKind: report.kind ?? null, at: report.at ?? null, shots: copied, stdoutTail: (res.stdout || '').split(/\r?\n/).filter((l) => l.includes('[selftest-fail]') || l.includes('Uncaught') || l.includes('[page-error]')).slice(0, 8) };
    fs.writeFileSync(metaFor(id), JSON.stringify(meta, null, 2));
  } else {
    fs.writeFileSync(metaFor(id), JSON.stringify({ id, elapsedSeconds: elapsed, exitCode: res.status, signal: res.signal ?? null, timedOut: res.error?.code === 'ETIMEDOUT' || false, launchedArgs: eargs, reportProduced: false, stderrTail: errLines.slice(-15) }, null, 2));
  }
  console.log(`[r08] ${id}: exit ${res.status}${res.error?.code === 'ETIMEDOUT' ? ' TIMEOUT' : ''} in ${elapsed}s — ${report?.results ? report.results.map((r) => `${r.phase}: ${r.fps} fps, CPU ${r.frameMs} ms, GPU ${r.gpuMs ?? 'n/a'} ms, ${Math.round(r.calls)} calls, ${r.triangles} tris`).join(' | ') : 'NO REPORT'}`);
}

function summarizeEntry(s) {
  const scRaw = path.join(RAW_DIR, s.id);
  const reportPath = path.join(scRaw, 'report.json');
  let report = null; let meta = null;
  try { report = JSON.parse(fs.readFileSync(reportPath, 'utf8')); } catch { report = null; }
  try { meta = JSON.parse(fs.readFileSync(metaFor(s.id), 'utf8')); } catch { meta = null; }
  const phaseCount = s.phases.split(',').length;
  return {
    id: s.id, group: s.group, note: s.note, seconds: s.seconds, phases: s.phases, phaseCount, perPhaseSeconds: s.seconds / phaseCount, warmupMsPerPhase: s.perf ? 4500 : 2600, perfMode: !!s.perf,
    requestedSettings: s.perf, worldLab: !!s.worldLab, scene: s.worldLab ? null : (s.scene ?? null), view: s.view ?? null, tour: !!s.tour, weather: s.weather ?? null, hour: s.hour ?? null,
    elapsedSeconds: meta?.elapsedSeconds ?? null, exitCode: meta?.exitCode ?? null, timedOut: meta?.timedOut ?? false, rawReport: report ? `raw/${s.id}/report.json` : null, rawDir: `raw/${s.id}/`, status: report && meta?.exitCode === 0 ? 'measured' : (meta ? 'failed' : 'not-run'),
    reportAt: report?.at ?? null, reportKind: report?.kind ?? null,
    results: report?.results ? report.results.map(extractResult) : [],
  };
}

async function runProbe(p) {
  const id = p.id;
  const rawDir = path.join(RAW_DIR, 'probes', id);
  fs.mkdirSync(rawDir, { recursive: true });
  const outJson = path.join(rawDir, 'runtime-probes.json');
  if (RESUME && fs.existsSync(outJson)) { console.log(`[r08] resume skip probe ${id} (existing snapshots)`); return; }
  const probeStage = path.join(STAGE, 'probes', id);
  const profile = path.join(STAGE, 'profiles', id);
  const shots = path.join(probeStage, 'shots');
  fs.mkdirSync(profile, { recursive: true }); fs.mkdirSync(shots, { recursive: true });
  setLowIntegrity(STAGE);
  const outFile = path.join(probeStage, 'report.json');
  const eargs = buildArgs(p, outFile, shots);
  const env = cleanEnv(profile);
  const t0 = Date.now();
  let app = null; let page = null; let exitPromise = null;
  const snapshots = []; const consoleErrors = []; const pageErrors = []; let failure = null; let exitCode = null;
  try {
    app = await _electron.launch({ args: eargs, cwd: ROOT, env, timeout: 90000 });
    const proc = app.process();
    exitPromise = new Promise((resolve) => { if (proc.exitCode !== null) resolve(proc.exitCode); else proc.once('exit', (code) => resolve(code)); });
    page = await app.firstWindow();
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 500)); });
    page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 500)));
    let done = false; exitPromise.then((code) => { exitCode = code; done = true; });
    let lastSampleAt = 0; const maxLoops = Math.ceil(((p.seconds + 80) * 1000) / 400);
    for (let i = 0; i < maxLoops && !done; i++) {
      await sleep(400);
      if (done) break;
      let snap = null;
      try {
        snap = await page.evaluate(() => {
          const w = window.pb?.world; const st = window.pbStats;
          if (!w?.runtimeProbe) return null;
          const probe = w.runtimeProbe();
          const perf = st?.performance ?? null;
          return {
            statsAt: st ? { phase: st.phase, fps: st.fps, frameMs: st.frameMs, calls: st.calls, triangles: st.triangles, heapMB: st.heapMB, gpuMs: st.gpuMs, frameP50Ms: st.frameP50Ms, frameP95Ms: st.frameP95Ms, frameP99Ms: st.frameP99Ms, effectiveFpsCap: perf?.effectiveFpsCap ?? null, presetId: perf?.presetId ?? null, activity: perf?.activity ?? null, policyMode: perf?.policy?.mode ?? null, renderer: perf?.renderer ?? null, memory: perf?.memory ?? null, graphics: perf ? { effectiveQuality: perf.graphics?.effectiveBudget?.effectiveQuality ?? null, effectivePixelRatio: perf.graphics?.effectiveBudget?.effectivePixelRatio ?? null, renderPixels: perf.graphics?.effectiveBudget?.renderPixels ?? null, shadows: perf.graphics?.effectiveBudget?.shadows ?? null, shadowMapSize: perf.graphics?.effectiveBudget?.shadowMapSize ?? null } : null } : null,
            probe,
          };
        });
      } catch (e) { snap = null; }
      if (snap) {
        const elapsed = Date.now() - t0;
        if (elapsed - lastSampleAt >= 1500 && snapshots.length < 10) { snapshots.push({ elapsedMs: elapsed, ...snap }); lastSampleAt = elapsed; }
      }
    }
    if (!done) { failure = 'probe loop ended without observed process exit'; }
    if (!exitCode && exitCode !== 0) exitCode = await Promise.race([exitPromise, sleep(6000).then(() => null)]);
  } catch (e) {
    failure = String(e?.stack ?? e);
  } finally {
    try { if (app) await app.close(); } catch { /* already closed */ }
  }
  if (fs.existsSync(outFile)) fs.copyFileSync(outFile, path.join(rawDir, 'selftest-report.json'));
  const copied = copyShots(shots, path.join(rawDir, 'shots'));
  const report = {
    id, note: p.note, requested: { ...p }, launchedArgs: eargs, elapsedSeconds: +((Date.now() - t0) / 1000).toFixed(1), exitCode, failure: failure ?? (snapshots.length ? null : 'no runtimeProbe snapshots captured'), consoleErrors, pageErrors, shots: copied, snapshotCount: snapshots.length, snapshots,
    timingNote: 'Playwright-attached probe run only: its FPS/timings are NOT benchmark rows; use the main selftest scenarios for timing. runtimeProbe() is read-only.',
  };
  fs.writeFileSync(outJson, JSON.stringify(report, null, 2));
  console.log(`[r08] probe ${id}: exit ${exitCode} in ${report.elapsedSeconds}s, snapshots ${snapshots.length}${report.failure ? ' failure=' + report.failure : ''}`);
}

function summarizeProbe(p) {
  const rawDir = path.join(RAW_DIR, 'probes', p.id);
  let report = null;
  try { report = JSON.parse(fs.readFileSync(path.join(rawDir, 'runtime-probes.json'), 'utf8')); } catch { report = null; }
  if (!report) return { id: p.id, note: p.note, status: 'not-run', rawDir: `raw/probes/${p.id}/` };
  const snaps = report.snapshots ?? [];
  const last = snaps.length ? snaps[snaps.length - 1] : null;
  const pickSnap = (s) => s ? { elapsedMs: s.elapsedMs, statsAt: s.statsAt, world: s.probe?.world ?? null, renderer: s.probe?.renderer ?? null, gpuEstimate: s.probe?.gpuEstimate ?? null, renderBreakdown: s.probe?.renderBreakdown ?? null, adaptive: s.probe?.adaptive ?? null, camera: s.probe?.camera ?? null, habitatIds: Array.isArray(s.probe?.habitats) ? s.probe.habitats.map((h) => h.id) : null, chunksVisible: Array.isArray(s.probe?.chunks) ? s.probe.chunks.filter((c) => c.visible).length : null } : null;
  return { id: p.id, note: p.note, status: report.failure ? 'failed' : 'measured', elapsedSeconds: report.elapsedSeconds, exitCode: report.exitCode, snapshotCount: snaps.length, raw: `raw/probes/${p.id}/runtime-probes.json`, consoleErrors: report.consoleErrors ?? [], pageErrors: report.pageErrors ?? [], failure: report.failure ?? null, firstSnapshot: pickSnap(snaps[0] ?? null), latestSnapshot: pickSnap(last), snapshotsCompact: snaps.map((s) => pickSnap(s)) };
}

async function main() {
  if (!fs.existsSync(ELECTRON)) throw new Error(`Electron binary missing: ${ELECTRON}`);
  if (!fs.existsSync(path.join(DIST, 'desktop.html'))) throw new Error('dist/desktop.html missing; this script never builds — use the current existing dist/');
  const selected = scenarios.filter((s) => !ONLY_IDS || ONLY_IDS.has(s.id));
  if (!selected.length) throw new Error(`No matching scenarios. Known ids: ${scenarios.map((s) => s.id).join(', ')}`);
  fs.mkdirSync(RAW_DIR, { recursive: true });
  setLowIntegrity(STAGE);
  const distBefore = distProvenance();
  const gitBefore = gitInfo();
  const startedAt = new Date().toISOString();
  console.log(`[r08] label=${LABEL} out=${OUT_DIR} stage=${STAGE}`);
  console.log(`[r08] dist: ${distBefore.fileCount} files, ${distBefore.totalBytes} bytes, latest mtime ${distBefore.latestMtime}, aggregate sha256 ${distBefore.aggregateSha256}`);
  console.log(`[r08] git: ${gitBefore.branch} ${gitBefore.head} — ${gitBefore.headSubject}`);
  for (const s of selected) runScenario(s);
  if (!SKIP_PROBES) for (const p of probeRuns) { if (ONLY_IDS && selected.length !== scenarios.length && !ONLY_IDS.has(p.id)) continue; await runProbe(p); }
  const distAfter = distProvenance();
  const gitAfter = gitInfo();
  const distUnchanged = distBefore.aggregateSha256 === distAfter.aggregateSha256 && distBefore.fileCount === distAfter.fileCount;
  const entries = scenarios.map(summarizeEntry);
  const probes = probeRuns.map(summarizeProbe);
  const firstRaw = entries.find((e) => e.status === 'measured');
  let rawMachine = null, rawGpu = null, rawDisplay = null, rawWindow = null, rawGpuAux = null;
  try { const rr = JSON.parse(fs.readFileSync(path.join(OUT_DIR, firstRaw.rawReport), 'utf8')); rawMachine = rr.machine ?? null; rawGpu = rr.gpu ?? null; rawDisplay = rr.display ?? null; rawWindow = rr.window ?? null; rawGpuAux = rr.gpuAux ?? null; } catch { /* none */ }
  const summary = {
    kind: 'r08-bounded-fresh-performance', label: LABEL, startedAt, finishedAt: new Date().toISOString(), elapsedWallSeconds: +((Date.now() - new Date(startedAt).getTime()) / 1000).toFixed(1),
    runtime: 'Electron dev runtime on built dist/ (node_modules/electron/dist/electron.exe .), NOT a packaged portable exe',
    launchWorkaround: '--no-sandbox because the Windows session lacks normal Electron sandbox availability; isolated PB_USER_DATA + all Electron write targets live in a Low-integrity temp staging directory; normal-integrity Node copies raw outputs into the repo. No real player profile used.',
    framework: 'Current electron/main.cjs selftest harness in PERF_MODE (--tiers=user --phases=… --perf=<json>) + page runtime diagnostics; probes use Playwright-attached read-only runtimeProbe snapshots.',
    methodology: {
      selftestMeasuredWindow: 'After each phase payload is applied, the shell sleeps 4500 ms warm-up (PERF_MODE), then clears latestStats and calls window.pb.performance.restartMeasurement(), then averages 1 Hz page reports for seconds/phases.length. fps = rendered frames per wall second; cpu frame = page time for world.update + render submission; gpuMs = GPU timer query mean where the driver exposes it (never inferred from CPU); frame interval percentiles = rendered-frame rAF pacing over the page ring.',
      warmupMsPerPhase: 4500, samplingIntervalMs: 1000, adaptiveGraphics: 'OFF for controlled rows so requested quality budget is measured unchanged; ON only for world-lab-balanced-default-fg60 actual Balanced default preset.',
      processMetrics: 'Working set = sum over Electron processes of workingSetSize sampled by the shell 1 Hz (includes browser/GPU/utility/tab; not private bytes and not VRAM). CPU percent = sum over Electron processes percentCPUUsage over the window (100 = one core), only an auxiliary whole-app figure.',
      gpuMemory: 'gpuResourceEstimateMB is the existing JS-side estimate from src/render/gpuBudget.ts (unique geometry/index buffers + instance buffers + material texture RGBA8 mip estimate + shadow map + PMREM env). It is NOT measured VRAM and excludes driver overhead, shader program storage, padding/compression/transients. Actual VRAM/power not measurable here.',
      tour: 'tour rows use the selftest camera tour (continuous ground-target orbit at the current overview height). Static rows are labelled static. All fresh rows are foreground/unfocused active rendering, not idle/ambient/eco/hidden/minimized.',
      probes: 'runtimeProbe/renderBreakdown/gpuEstimate snapshots come from separate Playwright-attached probe launches; those runs are not used for FPS timing. renderBreakdown is the existing world.runtimeProbe() diagnostics grouped by scene part, cached up to 4 s in the page; triangles/drawCalls are counted from visible mesh buffers (main pass, shadow triangles counted separately).',
    },
    dist: { distUnchangedDuringRun: distUnchanged, before: distBefore, after: { capturedAt: distAfter.capturedAt, aggregateSha256: distAfter.aggregateSha256, latestMtime: distAfter.latestMtime } },
    git: { before: gitBefore, after: gitAfter },
    environment: { machine: rawMachine, gpu: rawGpu, gpuAux: rawGpuAux, display: rawDisplay, defaultWindowBounds: rawWindow, node: process.version, platform: process.platform, cpus: os.cpus().length, cpuModel: os.cpus()[0]?.model, totalMemGB: round(os.totalmem() / 2 ** 30, 1), stage: STAGE },
    scenarioCount: entries.length, scenarios: entries, probes,
    honestScope: 'Bounded fresh subset only: solo H01 9-tile overview + World Lab 36-tile connected overview, foreground and selected unfocused rows, Low/Medium/High at selected caps. It is NOT the full R08 B01–B07 matrix, not weather/rain/snow, not idle/ambient/eco/hidden/minimized, not a packaged .exe, not VRAM/power measurement, not an 8 h/24 h soak. Historical numbers in prior reports are not fresh and are not restated here as such.',
  };
  fs.writeFileSync(path.join(OUT_DIR, 'summary.json'), JSON.stringify(summary, null, 2));
  fs.writeFileSync(path.join(OUT_DIR, 'dist-provenance-before.json'), JSON.stringify(distBefore, null, 2));
  const selectedIdSet = new Set(selected.map((s) => s.id));
  const failed = entries.filter((e) => selectedIdSet.has(e.id) && (e.status !== 'measured' || e.exitCode !== 0));
  const probeFailed = probes.filter((p) => p.status === 'failed');
  console.log(`[r08] wrote ${path.join(OUT_DIR, 'summary.json')} — measured ${entries.filter((e) => e.status === 'measured').length}/${entries.length} scenarios, probes ok ${probes.filter((p) => p.status === 'measured').length}/${probes.length}, distUnchanged=${distUnchanged}, wall=${summary.elapsedWallSeconds}s`);
  if (failed.length) { console.error('[r08] failed scenarios:', failed.map((f) => `${f.id} (${f.status}, exit ${f.exitCode})`).join(', ')); process.exitCode = 1; }
  if (probeFailed.length) { console.error('[r08] failed probes:', probeFailed.map((f) => `${f.id}: ${f.failure}`).join(', ')); process.exitCode = 1; }
  if (!distUnchanged) { console.error('[r08] ERROR: dist/ changed during measurement'); process.exitCode = 1; }
}

try { await main(); } catch (e) { console.error('[r08] fatal:', e?.stack || e); process.exitCode = 1; }
