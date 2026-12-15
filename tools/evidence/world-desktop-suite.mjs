#!/usr/bin/env node
/**
 * Repeatable real-Electron Desktop benchmark / acceptance suite for the World Camera & Scalability directive.
 * Each scenario launches the actual Electron shell against the production `dist/` build with an ISOLATED PB_USER_DATA
 * profile (never the player's real save), runs the built-in `--selftest` harness and writes its raw report JSON.
 *
 * Usage:
 *   node tools/evidence/world-desktop-suite.mjs [--out reports/world-scalability/desktop] [--only=id,id] [--label=electron-dev] [--exe <portable.exe>]
 * With --exe the same scenarios run against a packaged portable build (the exe takes the flags directly).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const arg = (name, fallback) => { const hit = process.argv.find((a) => a.startsWith(`--${name}=`)); if (hit) return hit.slice(name.length + 3); const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
const outDir = resolve(arg('out', 'reports/world-scalability/desktop')).replaceAll('\\', '/');
const only = (arg('only', '') || '').split(',').filter(Boolean);
const label = arg('label', 'electron-dev');
const exe = arg('exe', '');
const ROOT = process.cwd();
const ELECTRON = resolve('node_modules/electron/dist/electron.exe');
const REC = resolve(arg('recovery', 'C:/Users/phcar/Dioramates-recovery/20261215-1500-sakura-research/world-desktop-perf'));
mkdirSync(outDir, { recursive: true });
mkdirSync(REC, { recursive: true });

const base = ['--world=lab', '--tiers=medium', '--phases=active', '--weather=autumn', '--hour=16.2', '--view=world'];
/** @type {{id:string, note:string, args:string[], profile?:string, shareProfile?:string}[]} */
const scenarios = [
  { id: 'solo-h03-medium-active', note: 'Solo Habitat 03 Autumn Hollow in the new orthographic runtime; medium tier, active, clear 16.2 h, default framing (before/after comparison with H03 perspective baseline from main).', args: ['--selftest=8', '--tiers=medium', '--phases=active', '--weather=clear', '--hour=16.2', '--scene=autumn-hollow', '--framing=diorama'] },
  { id: 'world-medium-active-overview', note: 'Four connected production habitats, 36 tiles, medium, active, autumn clear, explicit world overview (all 36 visible).', args: ['--selftest=10', ...base] },
  { id: 'world-high-active-overview', note: 'Same as world-medium-active-overview at high tier.', args: ['--selftest=8', '--world=lab', '--tiers=high', '--phases=active', '--weather=autumn', '--hour=16.2', '--view=world'] },
  { id: 'world-low-active-overview', note: 'Same at low tier.', args: ['--selftest=7', '--world=lab', '--tiers=low', '--phases=active', '--weather=autumn', '--hour=16.2', '--view=world'] },
  { id: 'world-eco-active-overview', note: 'Same at eco tier.', args: ['--selftest=7', '--world=lab', '--tiers=eco', '--phases=active', '--weather=autumn', '--hour=16.2', '--view=world'] },
  { id: 'world-medium-focus-autumn-habitat', note: 'World Camera focusHabitat(autumn-hollow) at habitat-fit height, medium, active, autumn clear. Measures the effective-overview coverage guard (35 visible chunks).', args: ['--selftest=9', '--world=lab', '--tiers=medium', '--phases=active', '--weather=autumn', '--hour=16.2', '--view=habitat', '--focus=autumn-hollow'] },
  { id: 'world-medium-close-autumn', note: 'World Camera close profile around the autumn-hollow focal area, medium, active, autumn clear.', args: ['--selftest=9', '--world=lab', '--tiers=medium', '--phases=active', '--weather=autumn', '--hour=16.2', '--view=close', '--focus=autumn-hollow'] },
  { id: 'world-medium-follow-creature', note: 'World Camera focusCreature(autumn-hollow:curlet-1) with follow enabled, medium, active, autumn clear.', args: ['--selftest=9', '--world=lab', '--tiers=medium', '--phases=active', '--weather=autumn', '--hour=16.2', '--view=creature', '--focus=creature:autumn-hollow:curlet-1'] },
  { id: 'world-medium-rain-overview', note: 'Weather stress: rain 80 % (summer) at world overview, medium, active.', args: ['--selftest=9', '--world=lab', '--tiers=medium', '--phases=active', '--weather=rain', '--view=world', '--focus=none'] },
  { id: 'world-medium-snow-overview', note: 'Weather stress: snow 80 % (winter) at world overview, medium, active, after deposit warm-up updates.', args: ['--selftest=9', '--world=lab', '--tiers=medium', '--phases=active', '--weather=snow', '--view=world'] },
  { id: 'world-medium-ambient-overview', note: 'Power policy: ambient/idle phase target (30 fps) at world overview, medium. Forced phase via runtimePolicy powerModeForPhase, not wall-clock waiting.', args: ['--selftest=8', '--world=lab', '--tiers=medium', '--phases=ambient', '--weather=autumn', '--hour=16.2', '--view=world'] },
  { id: 'world-medium-eco-overview', note: 'Power policy: eco/background phase target (15 fps) at world overview, medium.', args: ['--selftest=8', '--world=lab', '--tiers=medium', '--phases=eco', '--weather=autumn', '--hour=16.2', '--view=world'] },
  { id: 'world-medium-hidden-restore', note: 'Real Electron win.hide()/showInactive(): no rendering while hidden, hiddenSimHz=2 simulation tick, bounded planHiddenReconcile on restore; reads live points/world time.', args: ['--selftest=5', '--world=lab', '--tiers=medium', '--phases=hidden', '--weather=autumn', '--hour=16.2', '--view=world'] },
  { id: 'world-medium-fpscap-30', note: 'User frame limit 30 (settings frameCap) at world overview, medium, active: effective target = min(active 60, tier cap, user 30) = 30 fps.', args: ['--selftest=8', '--world=lab', '--tiers=medium', '--phases=active', '--weather=autumn', '--hour=16.2', '--view=world', '--fps-cap=30'] },
  { id: 'world-medium-fpscap-15', note: 'User frame limit 15 at world overview, medium, active.', args: ['--selftest=8', '--world=lab', '--tiers=medium', '--phases=active', '--weather=autumn', '--hour=16.2', '--view=world', '--fps-cap=15'] },
  // Camera persistence: same isolated profile for both launches. First launch focuses world and lets persistCameraIfChanged save;
  // second launch does NOT pass --view/--framing, so desktop bootCamera must restore the saved orthographic state.
  { id: 'camera-save-world', profile: 'world-camera-persist', note: 'Camera save: focus world overview; with --persist-settings on the isolated profile the shell settings file must persist cameraRev=4 + cameraState.', args: ['--selftest=5', '--world=lab', '--tiers=medium', '--phases=active', '--weather=autumn', '--hour=16.2', '--view=world', '--persist-settings'] },
  { id: 'camera-restore-next-boot', profile: 'world-camera-persist', note: 'Camera restore: second launch on the same PB_USER_DATA without --view/--framing; bootCamera restores the saved cameraState.', args: ['--selftest=4', '--world=lab', '--tiers=medium', '--phases=active', '--weather=autumn', '--hour=16.2', '--persist-settings'], after: (run) => { const saved = run.settings?.cameraState ?? null; run.savedSettings = saved; run.restoreMatchesPersisted = !!saved && !!run.report?.results?.[0]?.camera && Math.abs(saved.x - run.report.results[0].camera.target[0]) < 0.01 && Math.abs(saved.z - run.report.results[0].camera.target[2]) < 0.01 && Math.abs(saved.viewHeight - run.report.results[0].camera.viewHeight) < 0.01; } },
];
function readSettings(profile) {
  const f = resolve(profile, 'settings.json');
  if (!existsSync(f)) return null;
  try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; }
}

const summary = { kind: 'world-scalability-desktop-suite', at: new Date().toISOString(), label, runtime: exe ? `portable-exe:${exe}` : 'electron-dev:node_modules/electron/dist/electron.exe + dist/', note: 'Each scenario runs the real Electron desktop page with built-in --selftest. PB_USER_DATA is isolated per scenario in the recovery tree; no real player save/settings are read or written. fps/frame times come from the page; gpuMs from the GPU timer query; memory is process working set from Electron app.getAppMetrics (not JS heap).', scenarios: [] };
for (const sc of scenarios) {
  if (only.length && !only.includes(sc.id)) continue;
  const profileDir = resolve(REC, sc.profile ?? sc.id);
  if (!sc.profile) { try { rmSync(profileDir, { recursive: true, force: true }); } catch {} }
  mkdirSync(profileDir, { recursive: true });
  const reportPath = resolve(outDir, `${sc.id}.json`);
  const shotsDir = resolve(outDir, 'screenshots', sc.id);
  try { rmSync(shotsDir, { recursive: true, force: true }); } catch {}
  mkdirSync(shotsDir, { recursive: true });
  const args = [...(exe ? [] : ['.']), ...sc.args, `--out=${reportPath}`, `--shots=${shotsDir}`];
  const t0 = Date.now();
  const env = { ...process.env, PB_USER_DATA: profileDir };
  delete env.ELECTRON_RUN_AS_NODE; // an empty-but-present ELECTRON_RUN_AS_NODE makes electron.exe behave as plain Node
  const res = spawnSync(exe || ELECTRON, args, { cwd: ROOT, env, encoding: 'utf8', timeout: 150000, windowsHide: true, maxBuffer: 16 * 1024 * 1024 });
  const elapsed = +((Date.now() - t0) / 1000).toFixed(1);
  const log = `${res.stdout || ''}\n${res.stderr || ''}`;
  writeFileSync(resolve(outDir, `${sc.id}.log`), log, 'utf8');
  let report = null;
  try { report = JSON.parse(readFileSync(reportPath, 'utf8')); } catch {}
  const run = { id: sc.id, note: sc.note, args: sc.args, elapsedSeconds: elapsed, exitCode: res.status, profileDir, reportPath: reportPath.replaceAll('\\', '/'), settings: readSettings(profileDir), report, error: report ? undefined : log.slice(-1200) };
  if (sc.after && report) { try { sc.after(run); } catch (e) { run.afterError = String(e); } }
  summary.scenarios.push(run);
  const r0 = report?.results?.[0];
  console.log(`[suite] ${sc.id} exit=${res.status} ${elapsed}s ` + JSON.stringify(r0 ? { tier: r0.tier, phase: r0.phase, fps: r0.fps, frameMs: r0.frameMs, p50: r0.frameP50Ms, p95: r0.frameP95Ms, p99: r0.frameP99Ms, gpuMs: r0.gpuMs, calls: r0.calls, tris: r0.triangles, memMB: r0.memMB, cpuPct: r0.cpuPercent, view: r0.camera?.profile, visible: r0.camera?.visibleTiles, camTarget: r0.camera?.target, restored: run.restoreMatchesPersisted, hiddenSimHz: r0.hiddenSimHz } : { error: run.error, exit: res.status, signal: res.signal }));
  writeFileSync(resolve(outDir, 'desktop-suite-summary.json'), JSON.stringify(summary, null, 2) + '\n');
}
console.log(`[suite] wrote ${resolve(outDir, 'desktop-suite-summary.json')}`);
