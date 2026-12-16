#!/usr/bin/env node
/**
 * Coral Lagoon (H04) real-Electron Desktop evidence helper.
 *
 * Launches the actual Electron shell against the production dist/ build (run `npm run build` first) with an isolated
 * PB_USER_DATA profile and drives the built-in --selftest harness through the real desktop page. Writes raw report JSON,
 * screenshots and logs under reports/coral-lagoon/desktop/, plus a compact aggregate summary.
 *
 * Usage:
 *   node tools/evidence/coral-lagoon-desktop.mjs [--out reports/coral-lagoon/desktop]
 *        [--stage C:/Users/phcar/Dioramates-recovery/<run>-stage] [--only=id,id]
 *
 * Environment note: on this Windows session Electron's normal sandbox is unavailable (Chromium EXCEPTION_BREAKPOINT),
 * so scenarios launch with `--no-sandbox` exactly like tools/evidence/user-graphics-suite.mjs. Electron then runs at
 * Low integrity; its writable targets (isolated profile, raw report, screenshots) are staged in a dedicated
 * Low-integrity directory under the recovery/temp stage and copied back into the repo by this normal-user runner.
* No real player profile/settings/save is read or written. No content/src/docs/assets are modified.
 * Worktree note: the shell's watchContent() calls mkdirSync(worktree/approved) at boot; a fresh worktree may lack that
 * untracked empty directory, and a Low-integrity Electron cannot create it inside the repo. This runner therefore
 * preflights an empty approved/ directory (no files are written there) before launching.
 *
 * H04-inclusive connected maximum world: the existing World Lab fixture is hard-wired to four default habitats
 * (forest, moonbell, sakura, autumn) and does not include the fifth registered H04 scene; this helper does not alter
 * that fixture. It records the existing four-habitat / 36-tile reference measurements for context and gathers H04 solo
 * Desktop evidence only.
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
const OUT_DIR = path.resolve(ROOT, val('out', 'reports/coral-lagoon/desktop'));
const STAGE = path.resolve(val('stage', path.join(os.tmpdir(), 'pb-coral-lagoon-desktop-stage')));
const RAW_DIR = path.join(OUT_DIR, 'raw');
const SHOT_DIR = path.join(OUT_DIR, 'screenshots');
const ONLY = only.length ? new Set(only) : null;

const H04 = ['--scene=coral-lagoon', '--weather=clear', '--framing=diorama'];
const H03 = ['--scene=autumn-hollow', '--weather=clear', '--hour=16.2', '--framing=diorama'];
const focusCyclePerf = { graphicsQuality: 'high', focusedFps: 60, unfocusedFps: 22, backgroundPolicy: 'adaptive', adaptiveGraphics: false };
const scenarios = [
  { id: 'h04-high-focused', group: 'H04 quality', scene: 'coral-lagoon', seconds: 8, note: 'Coral Lagoon solo, High graphics (legacy tier high maps to High / 60 focused / constant / Adaptive Graphics off), clear summer daylight at the scene\'s authored start hour, default diorama framing.', args: [...H04, '--tiers=high', '--phases=active'] },
  { id: 'h04-medium-focused', group: 'H04 quality', scene: 'coral-lagoon', seconds: 8, note: 'Coral Lagoon solo, Medium graphics, same conditions as h04-high-focused.', args: [...H04, '--tiers=medium', '--phases=active'] },
  { id: 'h04-low-focused', group: 'H04 quality', scene: 'coral-lagoon', seconds: 8, note: 'Coral Lagoon solo, Low graphics (legacy tier low maps to Low graphics with soft authoring shadows), same conditions.', args: [...H04, '--tiers=low', '--phases=active'] },
 { id: 'h04-high-focus-cycle', group: 'H04 power/adaptive', scene: 'coral-lagoon', seconds: 9, note: 'Coral Lagoon High graphics via real user performance settings: focused 60 / unfocused 22, Adaptive background policy, Adaptive Graphics off. Built-in selftest steals real OS focus for the unfocused phase then returns focus (active -> unfocused -> active).', args: [...H04, '--tiers=user', '--phases=active,unfocused,active', `--perf=${JSON.stringify(focusCyclePerf)}`] },
  { id: 'h04-high-cap15-focused', group: 'H04 power/adaptive', scene: 'coral-lagoon', seconds: 8, note: 'Coral Lagoon High graphics with the user frame cap at 15 FPS, Constant background policy, Adaptive Graphics off (real user performance settings via --perf). Completes the focused 15/22/30/60 cap coverage: High 60, Medium 60, Low 30, real unfocused 22, Constant focused 15.', args: [...H04, '--tiers=user', '--phases=active', `--perf=${JSON.stringify({ graphicsQuality: 'high', focusedFps: 15, unfocusedFps: 15, backgroundPolicy: 'constant', adaptiveGraphics: false })}`] },
 { id: 'h03-high-focused', group: 'H03 baseline', scene: 'autumn-hollow', seconds: 8, note: 'Autumn Hollow solo, High graphics, clear daylight 16.2 h, default diorama framing (equivalent conditions for the H04 comparison).', args: [...H03, '--tiers=high', '--phases=active'] },
  { id: 'h03-medium-focused', group: 'H03 baseline', scene: 'autumn-hollow', seconds: 8, note: 'Autumn Hollow solo, Medium graphics, clear daylight 16.2 h, default diorama framing.', args: [...H03, '--tiers=medium', '--phases=active'] },
  { id: 'h03-low-focused', group: 'H03 baseline', scene: 'autumn-hollow', seconds: 8, note: 'Autumn Hollow solo, Low graphics, clear daylight 16.2 h, default diorama framing.', args: [...H03, '--tiers=low', '--phases=active'] },
];
const selected = scenarios.filter((s) => !ONLY || ONLY.has(s.id));
if (!selected.length) { console.error('No matching scenarios. Known ids: ' + scenarios.map((s) => s.id).join(', ')); process.exit(1); }
if (!fs.existsSync(ELECTRON)) { console.error('Electron binary missing; run npm ci first.'); process.exit(1); }
if (!fs.existsSync(path.join(ROOT, 'dist/desktop.html'))) { console.error('dist/desktop.html missing; run npm run build first.'); process.exit(1); }
// The Electron shell's content watch expects an approved/ directory next to content/; create it empty if a fresh worktree lacks it.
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
const summary = {
  kind: 'coral-lagoon-desktop-evidence', generatedAt: new Date().toISOString(),
  runtime: 'Electron dev runtime on built dist/ (node_modules/electron/dist/electron.exe + dist/); NOT a packaged portable exe',
  launchArgs: '--no-sandbox (environment workaround; see header and tools/evidence/user-graphics-suite.mjs)',
  distDesktopHtmlMtime: distMtime, stage: STAGE, note: 'fps/frameMs/frame percentiles come from the real desktop page; gpuMs from the GPU timer query; memory is process working set from Electron app.getAppMetrics (process.service.memMB); heapMB is the page JS heap. Raw report JSON per scenario is in raw/<id>/report.json; screenshots and full logs are beside it. No real player profile is used.',
  limitations: {
    connectedWorld: 'The built-in --world=lab fixture is hard-wired to four default habitats (forest, moonbell, sakura, autumn), 36 tiles; it does not include registered H04, and this helper does not modify source/content to add it. H04 evidence here is solo (9 tiles). Prior four-habitat 36-tile Desktop references are cited under priorMaxWorldReferences.',
    onboarding: 'Desktop screenshots may show the pre-existing first-run onboarding card over the diorama; selftest uses an isolated profile and does not dismiss UI cards.',
    packaged: 'Electron 45.7.0 development runtime on built dist/, not a newly packaged portable exe.',
  },
  scenarios: [],
};
const priorRefs = {};
const readJson = (rel) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8')); } catch { return null; } };
for (const id of ['world-high-active-overview', 'world-medium-active-overview', 'world-low-active-overview']) {
  const r = readJson(`reports/world-scalability/desktop/${id}.json`);
  const r0 = r?.results?.[0];
  if (r0) priorRefs[id] = { source: `reports/world-scalability/desktop/${id}.json`, at: r.at, fps: r0.fps, frameMs: r0.frameMs, frameP50Ms: r0.frameP50Ms, frameP95Ms: r0.frameP95Ms, gpuMs: r0.gpuMs, calls: r0.calls, triangles: r0.triangles, heapMB: r0.heapMB, world: r0.world, camera: r0.camera ? { profile: r0.camera.profile, visibleTiles: r0.camera.visibleTiles, viewHeight: r0.camera.viewHeight } : null };
}
summary.priorMaxWorldReferences = {
  note: 'Pre-existing four-habitat / 36-tile world-lab fixture (forest, moonbell, sakura, autumn; NOT including H04) from earlier Desktop evidence in this repo; copied only as reference, not measured by this run.',
  reports: priorRefs,
  userGraphicsSummary: 'reports/user-graphics/user-graphics-summary.json (High/Medium/Low × FPS matrix and focus/hidden/adaptive runs on the same four-habitat world; see reports/user-graphics/PERFORMANCE.md for context).',
};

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

for (const s of selected) {
  const scStage = path.join(STAGE, 'scenarios', s.id);
  const shots = path.join(scStage, 'shots');
  const profile = path.join(STAGE, 'profiles', s.id);
  fs.mkdirSync(shots, { recursive: true });
  fs.mkdirSync(profile, { recursive: true });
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
  summary.scenarios.push(entry);
  const r0 = report?.results?.[0];
  const rs = entry.results;
  console.log(`[h04-desktop] ${s.id}: exit ${res.status}${entry.timedOut ? ' TIMEOUT' : ''} in ${elapsed}s — ${rs.map((r) => `${r.phase}: ${r.fps ?? '?'} fps (${r.policy?.effectiveFps ?? r.frameCap ?? '?'} target) frame ${r.frameMs ?? '?'}ms p95 ${r.frameP95Ms ?? '?'} gpu ${r.gpuMs ?? 'n/a'} calls ${r.calls ?? '?'} tris ${r.triangles ?? '?'} mem ${r.process?.service?.memMB ?? '?'}MB`).join(' | ') || 'NO RESULT'} errors=${entry.errors.length} pageProblems=${entry.pageProblems.length} shots=${screenshots.length}`);
}
summary.finishedAt = new Date().toISOString();
fs.writeFileSync(path.join(OUT_DIR, 'coral-lagoon-desktop-summary.json'), JSON.stringify(summary, null, 2) + '\n');
console.log(`[h04-desktop] wrote ${path.join(OUT_DIR, 'coral-lagoon-desktop-summary.json')} (${summary.scenarios.length} scenarios)`);
