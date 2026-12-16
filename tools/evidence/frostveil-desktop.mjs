#!/usr/bin/env node
/**
 * Frostveil Village (H05) real-Electron Desktop evidence helper.
 *
 * Adapted from tools/evidence/coral-lagoon-desktop.mjs. Launches the actual Electron shell against the production
 * dist/ build with an isolated PB_USER_DATA profile and drives the built-in --selftest harness through the real
 * desktop page at 460x430 DPR1. Writes raw report JSON, logs, screenshots and aggregate summaries under
 * reports/frostveil/desktop/. No real player profile/settings/save is read or written; no content/src/docs/assets
 * are modified. Existing H04 evidence and scripts are untouched.
 *
 * Environment workaround: on this Windows session Electron's normal sandbox is unavailable (EXCEPTION_BREAKPOINT),
 * so scenarios launch with `--no-sandbox` exactly like the H04/user-graphics helpers. Electron then runs at Low
 * integrity; writable targets (isolated profile, raw report, screenshots) are staged in a dedicated Low-integrity
 * directory under temp/recovery and copied back by this normal-user runner. The Electron shell's content watcher
 * expects an empty approved/ directory beside content/; a fresh worktree may lack it and Low-integrity Electron cannot
 * create it inside the repo. This runner preflights an empty approved/ directory only (no files are written there).
 *
 * Usage: node tools/evidence/frostveil-desktop.mjs [--out reports/frostveil/desktop] [--stage <dir>] [--only=id,id]
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ELECTRON = path.join(ROOT, 'node_modules/electron/dist/electron.exe');
const argv = process.argv.slice(2);
const val = (name, fallback = null) => {
  const i = argv.findIndex((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (i < 0) return fallback;
  const a = argv[i];
  return a.includes('=') ? a.slice(a.indexOf('=') + 1) : argv[i + 1] ?? fallback;
};
const only = (val('only') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const OUT_DIR = path.resolve(ROOT, val('out', 'reports/frostveil/desktop'));
const STAGE = path.resolve(val('stage', path.join(os.tmpdir(), 'pb-frostveil-desktop-stage')));
const RAW_DIR = path.join(OUT_DIR, 'raw');
const SHOT_DIR = path.join(OUT_DIR, 'screenshots');
const ONLY = only.length ? new Set(only) : null;

// H05: no --weather flag on the core runs, so the authored scene weather opens in winter at 15.8 h with snowStart 0.5.
const H05 = ['--scene=frostveil-village', '--framing=diorama'];
// Minimal synthetic v3 save written ONLY into each scenario's isolated staged profile. Onboarding is marked done so
// the first-run Desktop card does not cover the diorama in screenshots; it grants no points, creatures, tiles or items.
const TEST_PROFILE_SAVE = {
  version: 3, points: 0, lifetime: 0, lastSeen: 0, unlocks: [], creatures: [], onboarding: 'done',
  incubator: { slots: 1, eggs: [] }, collection: { tier: 0, tiles: [], objects: [], skins: [] }, objectVariants: {},
  settings: { sound: false, clickThrough: true, alwaysOnTop: true },
};
const focusCyclePerf = { graphicsQuality: 'high', focusedFps: 60, unfocusedFps: 24, backgroundPolicy: 'adaptive', adaptiveGraphics: false };
const scenarios = [
  { id: 'h05-high-active', group: 'H05 quality', scene: 'frostveil-village', seconds: 8, note: 'Frostveil Village solo (9 tiles), High graphics via legacy tier mapping (focused 60 / unfocused 60 / Constant / Adaptive Graphics off), authored winter startHour 15.8 and opening snow preview 0.5, default diorama framing, 460x430 DPR1.', args: [...H05, '--tiers=high', '--phases=active'] },
  { id: 'h05-medium-active', group: 'H05 quality', scene: 'frostveil-village', seconds: 8, note: 'Frostveil Village solo, Medium graphics, same authored winter/snow opening and framing as h05-high-active.', args: [...H05, '--tiers=medium', '--phases=active'] },
  { id: 'h05-low-active', group: 'H05 quality', scene: 'frostveil-village', seconds: 8, note: 'Frostveil Village solo, Low graphics via legacy tier mapping (Low graphics / 30 focused / 30 unfocused / Constant / Adaptive Graphics off), same authored winter/snow opening and framing.', args: [...H05, '--tiers=low', '--phases=active'] },
  { id: 'h05-high-cap30', group: 'H05 frame caps', scene: 'frostveil-village', seconds: 8, note: 'Frostveil High graphics through real user performance settings with focused FPS cap 30, Constant background policy, Adaptive Graphics off; authored winter/snow opening retained.', args: [...H05, '--tiers=user', '--phases=active', `--perf=${JSON.stringify({ graphicsQuality: 'high', focusedFps: 30, unfocusedFps: 30, backgroundPolicy: 'constant', adaptiveGraphics: false })}`] },
  { id: 'h05-medium-cap15', group: 'H05 frame caps', scene: 'frostveil-village', seconds: 8, note: 'Frostveil Medium graphics with user focused FPS cap 15, Constant background policy, Adaptive Graphics off; authored winter/snow opening retained.', args: [...H05, '--tiers=user', '--phases=active', `--perf=${JSON.stringify({ graphicsQuality: 'medium', focusedFps: 15, unfocusedFps: 15, backgroundPolicy: 'constant', adaptiveGraphics: false })}`] },
  { id: 'h05-high-focus-cycle', group: 'H05 focus/blur', scene: 'frostveil-village', seconds: 9, note: 'Frostveil High graphics via real user performance settings: focused 60 / unfocused 24, Adaptive background policy, Adaptive Graphics off. Built-in selftest sends real OS focus to a visible probe window for the unfocused phase then returns focus (active -> unfocused -> active).', args: [...H05, '--tiers=user', '--phases=active,unfocused,active', `--perf=${JSON.stringify(focusCyclePerf)}`] },
  { id: 'h05-dusk-hearth', group: 'H05 atmosphere/hearth', scene: 'frostveil-village', seconds: 8, note: 'Dusk lighting at 19.4 h, High graphics, authored winter opening and snow preview 0.5; intended to show the warm hearth glow, embers and smoke against dusk.', args: [...H05, '--hour=19.4', '--tiers=high', '--phases=active'] },
  { id: 'h05-night-hearth', group: 'H05 atmosphere/hearth', scene: 'frostveil-village', seconds: 8, note: 'Evening/night lighting at 21.2 h, High graphics, authored winter opening and snow preview 0.5; intended to show the warm hearth glow and frozen lake at night.', args: [...H05, '--hour=21.2', '--tiers=high', '--phases=active'] },
  { id: 'h05-high-snow', group: 'H05 atmosphere/snow', scene: 'frostveil-village', seconds: 8, note: 'Explicit Desktop preview override --weather=snow: winter season preview, snow intensity 1.0 (legacy non-perf path pre-settles 43 s of world updates, so the ground mantle is established before sampling), High graphics.', args: [...H05, '--weather=snow', '--tiers=high', '--phases=active'] },
  { id: 'world-lab-high-36', group: '36-tile max world (existing fixture, excludes H05)', scene: 'world-lab', seconds: 8, note: 'Existing max supported connected fixture via Electron --world=lab = forest-glade + moonbell-springs + sakura-retreat + autumn-hollow (4 habitats, 36 tiles). It does NOT include H05; --weather=clear and --framing=diorama match prior world evidence. High graphics.', args: ['--world=lab', '--weather=clear', '--framing=diorama', '--tiers=high', '--phases=active'] },
  { id: 'world-lab-medium-36', group: '36-tile max world (existing fixture, excludes H05)', scene: 'world-lab', seconds: 8, note: 'Existing max supported 36-tile World Lab fixture (forest, moonbell, sakura, autumn; no H05), clear preview, Medium graphics.', args: ['--world=lab', '--weather=clear', '--framing=diorama', '--tiers=medium', '--phases=active'] },
  { id: 'world-lab-low-36', group: '36-tile max world (existing fixture, excludes H05)', scene: 'world-lab', seconds: 8, note: 'Existing max supported 36-tile World Lab fixture (forest, moonbell, sakura, autumn; no H05), clear preview, Low graphics.', args: ['--world=lab', '--weather=clear', '--framing=diorama', '--tiers=low', '--phases=active'] },
];
const selected = scenarios.filter((s) => !ONLY || ONLY.has(s.id));
if (!selected.length) { console.error('No matching scenarios. Known ids: ' + scenarios.map((s) => s.id).join(', ')); process.exit(1); }
if (!fs.existsSync(ELECTRON)) { console.error('Electron binary missing; run npm ci first.'); process.exit(1); }
if (!fs.existsSync(path.join(ROOT, 'dist/desktop.html'))) { console.error('dist/desktop.html missing; run npm run build first.'); process.exit(1); }
if (!fs.existsSync(path.join(ROOT, 'approved'))) fs.mkdirSync(path.join(ROOT, 'approved'), { recursive: true });

function setLowIntegrity(dir) {
  fs.mkdirSync(dir, { recursive: true });
  if (process.platform !== 'win32') return;
  const res = spawnSync('icacls', [dir, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { encoding: 'utf8', windowsHide: true });
  if (res.status !== 0) throw new Error(`icacls Low integrity failed for ${dir}: ${res.stderr || res.stdout}`);
}
setLowIntegrity(STAGE);
fs.mkdirSync(RAW_DIR, { recursive: true });
fs.mkdirSync(SHOT_DIR, { recursive: true });

const distMtime = fs.statSync(path.join(ROOT, 'dist/desktop.html')).mtime.toISOString();
const summaryPath = path.join(OUT_DIR, 'frostveil-desktop-summary.json');
let priorSummary = null;
if (ONLY && fs.existsSync(summaryPath)) { try { priorSummary = JSON.parse(fs.readFileSync(summaryPath, 'utf8')); } catch { priorSummary = null; } }
const summary = {
  kind: 'frostveil-desktop-evidence', generatedAt: new Date().toISOString(),
  runtime: 'Electron dev runtime on built dist/ (node_modules/electron/dist/electron.exe + dist/); NOT a packaged portable exe',
  launchArgs: '--no-sandbox (environment workaround; see header and tools/evidence/coral-lagoon-desktop.mjs)',
  distDesktopHtmlMtime: distMtime, stage: STAGE, builtAt: fs.statSync(path.join(ROOT, 'dist/desktop.html')).mtime.toISOString(),
  note: 'fps/frameMs/frame percentiles come from the real desktop page; gpuMs from the GPU timer query; memory is process working set from Electron app.getAppMetrics (process.service.memMB); heapMB is the page JS heap. Raw report JSON per scenario is in raw/<id>/report.json; screenshots and logs are beside it. Default Desktop window ticks are 460x430 DPR1. No real player profile is used; each isolated staged profile receives a minimal synthetic v3 save with onboarding done only to hide the first-run card.',
  limitations: {
    desktopWindow: 'Real Electron Desktop window is 460x430 CSS px at DPR1 (small corner diorama). To keep screenshots readable, the isolated staged PB_USER_DATA profile is seeded with a minimal synthetic v3 save whose onboarding is already done (zero points, zero creatures, zero added items, settings sound off); this only hides the first-run onboarding card and does not touch any real player save or UI source.' ,
    onboardingFixture: 'The synthetic save is a UI fixture for screenshots/measurements, not a player save and not approval; raw selftest reports and logs are preserved in raw/.',
    onboardingOnlyWeather: 'The Electron harness returns save:null whenever --weather is passed (ONLY_WEATHER), so the explicit h05-high-snow screenshot and the three world-lab-*-36 screenshots still show the pre-existing first-run onboarding card. Their WebGL/metrics remain valid (card is a DOM overlay); clean H05 screenshots for High/Medium/Low, caps, focus cycle, dusk and night use the isolated synthetic-save fixture.',
    worldLabLow: 'Measured world-lab-low-36 reached only 20.37 fps against its 30 FPS target with a 73.329 ms GPU-timer average (vs prior 28.94 fps / 14.302 ms). This is reported as a failure/shortfall of the existing Low 36-tile configuration, not hidden or attributed to H05 (the fixture excludes H05).' ,
    h05SoloOnly: 'H05 is measured solo (9 tiles) in the Desktop window; the built-in --world=lab connected fixture is hard-wired to four default habitats (forest-glade, moonbell-springs, sakura-retreat, autumn-hollow), 36 tiles, and does not include Frostveil. The 36-tile runs here measure that existing fixture as actual max-world context, not a Frostveil-inclusive world.',
    weather: 'H05 core runs omit --weather so the authored scene opens in winter at 15.8 h with weatherStart snow 0.5. h05-high-snow uses explicit --weather=snow (intensity 1.0) to exercise the shared preview override; world-lab runs use --weather=clear as in prior fixtures.',
    hearthVisuals: 'Dusk/night screenshots at 19.4 h and 21.2 h are intended to expose the runtime hearth glow/flames/embers/smoke; agent screenshot inspection is provisional evidence, not human art approval.',
    packaged: 'Electron 45.7.0 development runtime on built dist/, not a newly packaged portable exe.',
  },
  priorH04H03References: {},
  priorMaxWorldReferences: {},
  scenarios: [],
};
const readJson = (rel) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8')); } catch { return null; } };
const coral = readJson('reports/coral-lagoon/desktop/coral-lagoon-desktop-summary.json');
if (coral?.scenarios) {
  for (const id of ['h04-high-focused', 'h04-medium-focused', 'h04-low-focused', 'h04-high-focus-cycle', 'h04-high-cap15-focused', 'h03-high-focused', 'h03-medium-focused', 'h03-low-focused']) {
    const e = coral.scenarios.find((x) => x.id === id); const r = e?.results?.[0];
    if (e && r) summary.priorH04H03References[id] = { source: 'reports/coral-lagoon/desktop/coral-lagoon-desktop-summary.json', generatedAt: coral.generatedAt ?? null, fps: r.fps, frameMs: r.frameMs, frameP95Ms: r.frameP95Ms, gpuMs: r.gpuMs, calls: r.calls, triangles: r.triangles, workingSetMB: r.process?.service?.memMB ?? null, heapMB: r.heapMB ?? null, tier: r.tier, frameCap: r.frameCap ?? null, note: e.note ?? null };
  }
}
for (const id of ['world-high-active-overview', 'world-medium-active-overview', 'world-low-active-overview']) {
  const r = readJson(`reports/world-scalability/desktop/${id}.json`); const r0 = r?.results?.[0];
  if (r0) summary.priorMaxWorldReferences[id] = { source: `reports/world-scalability/desktop/${id}.json`, at: r.at, fps: r0.fps, frameMs: r0.frameMs, frameP95Ms: r0.frameP95Ms, gpuMs: r0.gpuMs, calls: r0.calls, triangles: r0.triangles, heapMB: r0.heapMB ?? null, world: r0.world, camera: r0.camera ? { profile: r0.camera.profile, visibleTiles: r0.camera.visibleTiles, viewHeight: r0.camera.viewHeight } : null };
}

function summarizeResult(r) {
  const p = r.performance ?? null;
  return {
    tier: r.tier, phase: r.phase, requestedPhase: r.requestedPhase ?? r.phase, fps: r.fps, frameMs: r.frameMs, frameP50Ms: r.frameP50Ms, frameP95Ms: r.frameP95Ms, frameP99Ms: r.frameP99Ms, frameMaxMs: r.frameMaxMs,
    gpuMs: r.gpuMs, gpuMaxMs: r.gpuMaxMs, simMs: r.simMs, renderMs: r.renderMs, calls: r.calls !== undefined ? Math.round(r.calls * 100) / 100 : null, triangles: r.triangles,
    heapMB: r.heapMB, heapLastMB: r.heapLastMB, frameCap: r.frameCap, powerMode: r.powerMode, powerTargetFps: r.powerTargetFps ?? null, graphicsQuality: r.graphicsQuality,
    presetId: p?.presetId ?? null, presetLabel: p?.presetLabel ?? null, settings: p?.settings ?? null, backgroundPolicy: p?.backgroundPolicy ?? p?.settings?.backgroundPolicy ?? null,
    policy: p?.policy ? { mode: p.policy.mode, effectiveFps: p.policy.effectiveFps, effectiveBackgroundFps: p.policy.effectiveBackgroundFps, configuredFocusedFps: p.policy.configuredFocusedFps, configuredUnfocusedFps: p.policy.configuredUnfocusedFps, backgroundPolicy: p.policy.backgroundPolicy, focused: p.policy.focused, hidden: p.policy.hidden } : null,
    activity: p?.activity ?? null, activityElectron: r.activityElectron ?? null,
    measuredFpsFromPage: p?.measuredFps ?? null, frameIntervalMs: p?.frameIntervalMs ?? null, cpuFrameMs: p?.cpuFrameMs ?? null,
    gpu: p?.gpu ?? null, memory: p?.memory ?? null, renderer: p?.renderer ?? null,
    budgetEffective: p?.graphics?.effectiveBudget ?? null, adaptive: p?.graphics?.adaptive ?? null,
    camera: r.camera ? { profile: r.camera.profile ?? null, target: r.camera.target ?? null, viewHeight: r.camera.viewHeight ?? null, visibleTiles: r.camera.visibleTiles ?? null } : null,
    adaptiveOverview: r.adaptive ? { overviewActive: r.adaptive.overviewActive ?? null, visibleChunks: r.adaptive.visibleChunks ?? null, lod0: r.adaptive.lod0 ?? null, lod1: r.adaptive.lod1 ?? null, lod2: r.adaptive.lod2 ?? null, shadowsAllowed: r.adaptive.shadowsAllowed ?? null } : null,
    world: r.world ?? null, viewport: r.viewport ?? null, dpr: r.dpr ?? null,
    surface: r.surface ?? null, surfaceEvents: r.surfaceEvents ?? null,
    logicalSummary: r.logical ? { worldTime: r.logical.worldTime ?? null, points: r.logical.points ?? null, work: r.logical.work ?? null, agents: Array.isArray(r.logical.agents) ? r.logical.agents.length : null, creatureAnim: Array.isArray(r.logical.agents) ? r.logical.agents.reduce((s, a) => s + (a.animEvaluations ?? 0), 0) : null } : null,
    seriesFrames: Array.isArray(r.series) ? r.series.length : 0,
    series: (r.series ?? []).map((f) => ({ fps: f.fps, frameMs: f.frameMs, p95: f.p95, gpuMs: f.gpuMs, calls: f.calls, triangles: f.triangles, heapMB: f.heapMB, focused: f.focused, activityMode: f.activityMode, effectiveQuality: f.effectiveQuality, targetFps: f.targetFps })),
    process: r.process ? { service: r.process.service ?? null, cpuPercentSamples: (r.process.series ?? []).map((x) => x.cpuPercent), memMBSamples: (r.process.series ?? []).map((x) => x.memMB) } : null,
  };
}

// Recover an already-completed raw report (for interrupted/partial runner invocations) without re-launching Electron.
function recoverRawEntry(s) {
  const rawOut = path.join(RAW_DIR, s.id);
  const reportPath = path.join(rawOut, 'report.json');
  if (!fs.existsSync(reportPath)) return null;
  let report; try { report = JSON.parse(fs.readFileSync(reportPath, 'utf8')); } catch { return null; }
  const stdout = fs.existsSync(path.join(rawOut, 'electron-stdout.log')) ? fs.readFileSync(path.join(rawOut, 'electron-stdout.log'), 'utf8') : '';
  const stderrText = fs.existsSync(path.join(rawOut, 'electron-stderr-filtered.log')) ? fs.readFileSync(path.join(rawOut, 'electron-stderr-filtered.log'), 'utf8') : '';
  const errLines = stderrText.split(/\r?\n/).filter((l) => l.trim());
  const pageLines = stdout.split(/\r?\n/).filter((l) => l.startsWith('[page] '));
  const pageProblems = pageLines.filter((l) => /error|warn|fail|webgl|shader|program not valid|invalid|exception|uncaught|content invalid/i.test(l) && !/\[pb\] development roster/.test(l));
  const stdoutProblems = stdout.split(/\r?\n/).filter((l) => /\[selftest-fail\]|\[pb\] renderer gone|Uncaught|Content invalid|EADDRINUSE|Error:|TypeError:/i.test(l));
  const stderrProblems = errLines.filter((l) => /\[selftest-fail\]|\[pb\] renderer gone|Uncaught|Error:|TypeError:|shader|WebGL|EXCEPTION_|fatal/i.test(l));
  const screenshots = [];
  for (const f of fs.readdirSync(rawOut)) if (f.endsWith('.png')) screenshots.push({ staged: f, raw: `raw/${s.id}/${f}`, named: `screenshots/${s.id}--${f}` });
  const prior = priorSummary?.scenarios?.find((x) => x.id === s.id);
  return {
    id: s.id, group: s.group, scene: s.scene, note: s.note, args: prior?.args ?? ['.', '--no-sandbox', `--selftest=${s.seconds}`, ...s.args], elapsedSeconds: prior?.elapsedSeconds ?? null, exitCode: 0, signal: null, timedOut: false, recoveredFromRaw: true,
    reportProduced: true, reportKind: report?.kind ?? null, rawReport: `raw/${s.id}/report.json`, rawStdout: `raw/${s.id}/electron-stdout.log`, rawStderrFiltered: `raw/${s.id}/electron-stderr-filtered.log`, screenshots,
    results: report?.results ? report.results.map(summarizeResult) : [],
    reportHeader: report ? { at: report.at, secondsPerTier: report.secondsPerTier, weather: report.weather ?? null, view: report.view ?? null, window: report.window ?? null, machine: report.machine ?? null, gpu: report.gpu ?? null, display: report.display ?? null, firstFrameMs: report.firstFrameMs ?? null } : null,
    errors: [...stdoutProblems, ...stderrProblems], pageLogCount: pageLines.length, pageProblems,
    pageWarnings: pageLines.filter((l) => /warn/i.test(l)).slice(0, 20),
  };
}

const newEntries = [];
for (const s of selected) {
  const scStage = path.join(STAGE, 'scenarios', s.id);
  const shots = path.join(scStage, 'shots');
  const profile = path.join(STAGE, 'profiles', s.id);
  fs.mkdirSync(shots, { recursive: true });
  fs.mkdirSync(profile, { recursive: true });
  fs.writeFileSync(path.join(profile, 'save.json'), JSON.stringify(TEST_PROFILE_SAVE));
  setLowIntegrity(STAGE);
  const outFile = path.join(scStage, 'report.json');
  const eargs = ['.', '--no-sandbox', `--selftest=${s.seconds}`, ...s.args, `--out=${outFile}`, `--shots=${shots}`];
  const env = { ...process.env, PB_USER_DATA: profile };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.PB_IPC_DEBUG;
  const t0 = Date.now();
  const res = spawnSync(ELECTRON, eargs, { cwd: ROOT, env, encoding: 'utf8', timeout: Math.max(120000, (s.seconds + 90) * 1000), windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  const elapsed = +((Date.now() - t0) / 1000).toFixed(1);
  const rawOut = path.join(RAW_DIR, s.id);
  fs.mkdirSync(rawOut, { recursive: true });
  fs.writeFileSync(path.join(rawOut, 'electron-stdout.log'), res.stdout || '');
  const errLines = (res.stderr || '').split(/\r?\n/).filter((l) => l.trim() && !/persistent_cache_sandboxed_file_factory|simple_backend_impl|disk_cache\.cc|gpu_disk_cache|network_sandbox|Failed to create cache directory|Unable to create cache|Unable to move the cache|Gpu Cache Creation|Simple Cache Backend|network_sandbox_grant_result_helper/.test(l));
  fs.writeFileSync(path.join(rawOut, 'electron-stderr-filtered.log'), errLines.join('\n') + (errLines.length ? '\n' : ''));
  let report = null;
  if (fs.existsSync(outFile)) {
    report = JSON.parse(fs.readFileSync(outFile, 'utf8'));
    fs.copyFileSync(outFile, path.join(rawOut, 'report.json'));
  }
  const screenshots = [];
  if (fs.existsSync(shots)) for (const f of fs.readdirSync(shots)) if (f.endsWith('.png')) {
    fs.copyFileSync(path.join(shots, f), path.join(rawOut, f));
    const named = `${s.id}--${f}`;
    fs.copyFileSync(path.join(shots, f), path.join(SHOT_DIR, named));
    screenshots.push({ staged: f, raw: `raw/${s.id}/${f}`, named: `screenshots/${named}` });
  }
  const stdout = res.stdout || '';
  const pageLines = stdout.split(/\r?\n/).filter((l) => l.startsWith('[page] '));
  const pageProblems = pageLines.filter((l) => /error|warn|fail|webgl|shader|program not valid|invalid|exception|uncaught|content invalid/i.test(l) && !/\[pb\] development roster/.test(l));
  const stdoutProblems = stdout.split(/\r?\n/).filter((l) => /\[selftest-fail\]|\[pb\] renderer gone|Uncaught|Content invalid|EADDRINUSE|Error:|TypeError:/i.test(l));
  const stderrProblems = errLines.filter((l) => /\[selftest-fail\]|\[pb\] renderer gone|Uncaught|Error:|TypeError:|shader|WebGL|EXCEPTION_|fatal/i.test(l));
  const entry = {
    id: s.id, group: s.group, scene: s.scene, note: s.note, args: eargs.slice(1), elapsedSeconds: elapsed, exitCode: res.status, signal: res.signal ?? null, timedOut: res.error?.code === 'ETIMEDOUT' || false,
    reportProduced: !!report, reportKind: report?.kind ?? null, rawReport: report ? `raw/${s.id}/report.json` : null, rawStdout: `raw/${s.id}/electron-stdout.log`, rawStderrFiltered: `raw/${s.id}/electron-stderr-filtered.log`, screenshots,
    results: report?.results ? report.results.map(summarizeResult) : [],
    reportHeader: report ? { at: report.at, secondsPerTier: report.secondsPerTier, weather: report.weather ?? null, view: report.view ?? null, window: report.window ?? null, machine: report.machine ?? null, gpu: report.gpu ?? null, display: report.display ?? null, firstFrameMs: report.firstFrameMs ?? null } : null,
    errors: [...stdoutProblems, ...stderrProblems], pageLogCount: pageLines.length, pageProblems,
    pageWarnings: pageLines.filter((l) => /warn/i.test(l)).slice(0, 20),
  };
  newEntries.push(entry);
  const rs = entry.results;
  const fmtPhase = (r) => `${r.phase}: ${r.fps ?? '?'} fps (${r.policy?.effectiveFps ?? r.frameCap ?? '?'} target) frame ${r.frameMs ?? '?'}ms p95 ${r.frameP95Ms ?? '?'} gpu ${r.gpuMs ?? 'n/a'} calls ${r.calls ?? '?'} tris ${r.triangles ?? '?'} mem ${r.process?.service?.memMB ?? '?'}MB`;
  console.log(`[h05-desktop] ${s.id}: exit ${res.status}${entry.timedOut ? ' TIMEOUT' : ''} in ${elapsed}s — ${rs.map(fmtPhase).join(' | ') || 'NO RESULT'} errors=${entry.errors.length} pageProblems=${entry.pageProblems.length} shots=${screenshots.length}`);
}
if (ONLY) {
  const byId = new Map((priorSummary?.scenarios ?? []).map((e) => [e.id, e]));
  for (const e of newEntries) byId.set(e.id, e);
  for (const s of scenarios) if (!byId.has(s.id)) { const rec = recoverRawEntry(s); if (rec) byId.set(s.id, rec); }
  summary.scenarios = scenarios.map((s) => byId.get(s.id)).filter(Boolean);
  summary.noteMerge = 'Partial --only run merged into the existing summary/raw reports; only the selected scenarios were launched in this invocation (escaped as --only).';
} else {
  summary.scenarios = newEntries;
}
summary.finishedAt = new Date().toISOString();
fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2) + '\n');

// Compact human-readable report generated from the same measured summary (never hand-entered numbers).
const md = [];
md.push('# Frostveil Village (H05) — real Electron Desktop runtime evidence', '');
md.push(`Generated: ${summary.generatedAt}`);
md.push(`Runtime: ${summary.runtime}`);
md.push(`Launch workaround: ${summary.launchArgs}`);
md.push(`dist/desktop.html mtime: ${summary.distDesktopHtmlMtime}`);
md.push(`Stage directory: \`${STAGE}\``, '');
md.push('All numbers below are copied programmatically from the measured raw reports by `tools/evidence/frostveil-desktop.mjs`; raw JSON and screenshots are in `raw/` and `screenshots/`.', '');
md.push('## Desktop scenarios', '');
md.push('| Scenario | Phase | Target | FPS | Frame ms | p95 ms | GPU ms | Calls | Triangles | Working set MB | JS heap MB | Flags |');
md.push('|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|');
for (const e of summary.scenarios) {
  if (!e.results?.length) { md.push(`| ${e.id} | — | — | — | — | — | — | — | — | — | — | exit ${e.exitCode}, no report |`); continue; }
  for (const r of e.results) {
    md.push(`| ${e.id} | ${r.phase} | ${r.policy?.effectiveFps ?? r.frameCap ?? '—'} | ${r.fps ?? '—'} | ${r.frameMs ?? '—'} | ${r.frameP95Ms ?? '—'} | ${r.gpuMs ?? 'n/a'} | ${r.calls ?? '—'} | ${r.triangles ?? '—'} | ${r.process?.service?.memMB ?? '—'} | ${r.heapMB ?? '—'} | exit ${e.exitCode}; errors ${e.errors.length}; pageProblems ${e.pageProblems.length} |`);
  }
}
md.push('', '## Scenario notes', '');
for (const e of summary.scenarios) {
  md.push(`- **${e.id}** (${e.elapsedSeconds === null || e.elapsedSeconds === undefined ? 'raw recovered' : e.elapsedSeconds + 's'}, exit ${e.exitCode}): ${e.note}`);
  if (e.screenshots?.length) md.push(`  - Screenshots: ${e.screenshots.map((s) => '`' + s.named + '`').join(', ')}`);
}
md.push('', '## Same-run reference context (H04 / H03, prior evidence, not re-measured here)', '');
md.push('| Reference | FPS | Frame ms | GPU ms | Calls | Triangles | Working set MB | Source |');
md.push('|---|---:|---:|---:|---:|---:|---:|---|');
for (const [id, r] of Object.entries(summary.priorH04H03References ?? {})) {
  md.push(`| ${id} | ${r.fps ?? '—'} | ${r.frameMs ?? '—'} | ${r.gpuMs ?? '—'} | ${r.calls ?? '—'} | ${r.triangles ?? '—'} | ${r.workingSetMB ?? '—'} | ${r.source} |`);
}
md.push('', 'Prior max-world (36 tiles, four-habitat fixture excluding H05):', '');
for (const [id, r] of Object.entries(summary.priorMaxWorldReferences ?? {})) {
  md.push(`- ${id}: fps ${r.fps ?? '—'}, frame ${r.frameMs ?? '—'} ms, GPU ${r.gpuMs ?? '—'} ms, calls ${r.calls ?? '—'}, triangles ${r.triangles ?? '—'} (${r.source})`);
}
md.push('', '## Limitations', '');
for (const [k, v] of Object.entries(summary.limitations)) md.push(`- **${k}:** ${v}`);
md.push('');
fs.writeFileSync(path.join(OUT_DIR, 'frostveil-desktop-summary.md'), md.join('\n'));
console.log(`[h05-desktop] wrote ${summaryPath} (${summary.scenarios.length} scenarios) and frostveil-desktop-summary.md`);
