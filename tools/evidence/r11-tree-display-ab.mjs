/**
 * Candidate A/B (ADR 0048): the four 1.48M-triangle forest trees drawn from their source-faithful mesh (A, the shipping default) versus their
 * existing 120k derivative (B, `PocketWorld.setLighterTreeDisplay(true)`). Same session, same fixed hour, creatures asleep, same camera.
 * Reports renderer triangles/calls and frame/GPU time per arm and writes both screenshots plus a pixel-diff.
 */
import { _electron } from 'playwright-core';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawnSync } from 'node:child_process';
import { newSave } from '../../src/core/economy.ts';
const ROOT = process.cwd(); const OUT = path.join(ROOT, 'reports', 'production', 'r11-tree-display'); fs.mkdirSync(OUT, { recursive: true });
const stage = path.join(os.tmpdir(), `pb-tree-ab-${Date.now()}`); const profile = path.join(stage, 'profile'); fs.mkdirSync(profile, { recursive: true });
spawnSync('icacls', [stage, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { windowsHide: true });
const sv = newSave(Date.now()); sv.onboarding = 'done'; sv.lastSeen = Date.now(); fs.writeFileSync(path.join(profile, 'save.json'), JSON.stringify(sv));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const app = await _electron.launch({ args: ['.', '--no-sandbox'], cwd: ROOT, env: { ...process.env, PB_USER_DATA: profile }, timeout: 90000 });
const page = await app.firstWindow(); await page.locator('#pb-ui .pb-pill').waitFor({ state: 'visible', timeout: 90000 }); await sleep(2500);
await page.evaluate(() => { const w = window.pb.world; w.agents.forEach((a) => { a.brain.sleeping = true; }); w.clock.mode = 'fixed'; w.clock.fixedHour = 14; w.setWeatherPreview('clear'); });
const arms = {};
async function measure(name, on) {
  await page.evaluate(async (v) => { await window.pb.world.setLighterTreeDisplay(v); }, on); await sleep(4500);
  const file = path.join(OUT, `forest-${name}.png`); await page.screenshot({ path: file });
  const samples = [];
  for (let i = 0; i < 12; i++) { samples.push(await page.evaluate(() => { const w = window.pb.world; const i = w.renderer.info.render; return { calls: i.calls, triangles: i.triangles, frameMs: w.stats.frameMs, renderMs: w.stats.renderMs, gpuMs: w.stats.gpuMs, fps: w.stats.fps }; })); await sleep(500); }
  const mean = (k) => +(samples.reduce((s, x) => s + (Number.isFinite(x[k]) ? x[k] : 0), 0) / samples.length).toFixed(3);
  arms[name] = { lighterDisplay: on, calls: mean('calls'), triangles: mean('triangles'), frameMs: mean('frameMs'), renderMs: mean('renderMs'), gpuMs: mean('gpuMs'), fps: mean('fps'), screenshot: path.relative(ROOT, file) };
}
await measure('A-source-faithful', false);
await measure('A1-repeat-no-toggle', false); // noise floor: same state, no toggle
await measure('B-lighter-display', true);
await measure('A2-back-to-source', false); // reversibility: returning to A must reproduce A
try { await app.evaluate(({ app: ea }) => ea.quit()); } catch {} await sleep(800); try { await app.close(); } catch {}
const diff = (a, b, name) => { const r = spawnSync('node', ['tools/visual/pixel-diff.mjs', path.join(OUT, `forest-${a}.png`), path.join(OUT, `forest-${b}.png`), '--out', path.join(OUT, name)], { encoding: 'utf8', cwd: ROOT }); try { return JSON.parse(r.stdout); } catch { return { error: r.stdout + r.stderr }; } };
const report = { at: new Date().toISOString(), runtime: 'Electron dev runtime on built dist/, 460x430 DPR1 default desktop framing, fixed hour 14, creatures asleep', arms, diffAB: diff('A-source-faithful', 'B-lighter-display', 'diff-A-vs-B.png'), diffAvsA2: diff('A-source-faithful', 'A2-back-to-source', 'diff-A-vs-A2.png'), diffNoiseFloor: diff('A-source-faithful', 'A1-repeat-no-toggle', 'diff-A-vs-A1.png') };
report.triangleReduction = +(1 - arms['B-lighter-display'].triangles / arms['A-source-faithful'].triangles).toFixed(4);
fs.writeFileSync(path.join(OUT, 'tree-display-ab.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify({ arms: Object.fromEntries(Object.entries(arms).map(([k, v]) => [k, { tri: v.triangles, calls: v.calls, frameMs: v.frameMs, gpuMs: v.gpuMs }])), reduction: report.triangleReduction, diffAB: report.diffAB, diffAvsA2: report.diffAvsA2, noise: report.diffNoiseFloor }, null, 1));
process.exit(0);
