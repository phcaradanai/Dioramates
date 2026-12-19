/**
 * Art & Feeling First — Forest Glade golden scene captures. Real Electron (dev runtime on built dist/, isolated Low-integrity
 * profile, --trial=gacha like the player), same save, same camera, the clock pinned to fixed hours. Usage:
 *   node --experimental-strip-types tools/evidence/art-glade-capture.mjs <tag> [--video] [--perf]
 * Writes reports/production/art-glade/<tag>/{<hour>.png, perf.json, *.webm}.
 */
import { _electron } from 'playwright-core';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawnSync } from 'node:child_process';
import { newSave } from '../../src/core/economy.ts'; import { loadContent } from '../../tests/helpers.ts';
const ROOT = process.cwd();
const tag = process.argv[2] ?? 'scratch'; const VIDEO = process.argv.includes('--video'); const PERF = process.argv.includes('--perf');
// --original: same build, the Glade light profile removed at runtime (the shared environment light, exactly as before)
const ORIGINAL = process.argv.includes('--original');
const OUT = path.join(ROOT, 'reports', 'production', 'art-glade', tag); fs.mkdirSync(OUT, { recursive: true });
const stage = path.join(os.tmpdir(), `pb-art-${Date.now()}`); fs.mkdirSync(stage, { recursive: true });
spawnSync('icacls', [stage, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { windowsHide: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const c = loadContent();
const HOURS = [['06-dawn', 6.2], ['08-morning', 8.2], ['13-noon', 13], ['17-golden', 17.3], ['19-sunset', 18.9], ['22-night', 22]];
const save = newSave(Date.now()); save.onboarding = 'done'; save.points = 5000; save.collection.slots = 3;
const spawnTile = c.scene.creatures[0]?.spawnTile ?? c.scene.tiles[0]?.id ?? '';
save.creatures = [['curlet', 'CUR-001'], ['pipkin', 'PIP-001'], ['puddlim', 'PUD-001']].map(([species, variant], i) => ({ id: `art-${i}`, species, variant, rarity: c.families.families[species].variants[variant].rarity, name: ['Sprig', 'Bounce', 'Dewy'][i], spawnTile, isNew: false, active: true, skinId: null }));
fs.writeFileSync(path.join(stage, 'save.json'), JSON.stringify(save));
fs.writeFileSync(path.join(stage, 'settings.json'), JSON.stringify({ windowPreset: 'standard', performance: { graphicsQuality: 'high', adaptiveGraphics: false, focusedFps: 60, unfocusedFps: 60 } }));
const app = await _electron.launch({ args: ['.', '--no-sandbox', '--trial=gacha'], cwd: ROOT, env: { ...process.env, PB_USER_DATA: stage }, timeout: 90000, ...(VIDEO ? { recordVideo: { dir: OUT, size: { width: 640, height: 600 } } } : {}) });
const errors = []; const result = { tag, at: new Date().toISOString(), shots: [], errors };
try {
  const page = await app.firstWindow();
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 400))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)); });
  await page.waitForFunction(() => window.pb?.world?.agents?.length === 3, null, { timeout: 90000 });
  await sleep(2500);
  if (ORIGINAL) await page.evaluate(() => { const a = window.pb.world.content.scene.atmosphere; if (a) delete a.light; });
  result.original = ORIGINAL;
  // a fixed, repeatable situation: friends placed, autonomy held, camera reset, UI toasts cleared
  await page.evaluate(() => {
    const w = window.pb.world; w.clock.paused = true;
    const spots = [[-0.6, 0.9], [0.9, 0.2], [0.1, -0.7]];
    w.agents.forEach((a, i) => { a.teleport(w.nav.nearestWalkable(spots[i][0], spots[i][1], Infinity)); a.yaw = Math.PI * (0.15 + i * 0.3); });
    document.querySelectorAll('#pb-ui .pb-toast, .toast').forEach((t) => t.classList.remove('show'));
  });
  for (const [name, hour] of HOURS) {
    await page.evaluate((h) => { window.pb.world.clock.hour = h; }, hour);
    await sleep(1600);
    const f = path.join(OUT, `${name}.png`); await page.screenshot({ path: f }); result.shots.push(path.relative(ROOT, f).split(path.sep).join('/'));
  }
  if (VIDEO) {
    // let life play: afternoon → golden hour → sunset → dusk → night (≈0.33 h per second), friends free
    await page.evaluate(() => { const w = window.pb.world; w.clock.hour = 15.8; w.clock.paused = false; w.clock.speed = 15; });
    await sleep(18000);
  }
  if (PERF) {
    await page.evaluate(() => { const w = window.pb.world; w.clock.paused = true; w.clock.hour = 13; });
    await sleep(1500);
    result.perf = {};
    for (const h of [13, 17.6, 22]) {
      await page.evaluate((hh) => { window.pb.world.clock.hour = hh; }, h); await sleep(1200);
      result.perf[h] = await page.evaluate(async () => {
        const w = window.pb.world; const times = []; const gpus = []; let last = performance.now();
        await new Promise((done) => { const step = (t) => { times.push(t - last); last = t; const g = w.gpu?.lastMs; if (Number.isFinite(g)) gpus.push(g); if (times.length < 600) requestAnimationFrame(step); else done(); }; requestAnimationFrame(step); });
        times.sort((a, b) => a - b); gpus.sort((a, b) => a - b); const info = w.renderer?.info?.render ?? {};
        return { frames: times.length, fps: +(1000 / (times.reduce((s, x) => s + x, 0) / times.length)).toFixed(2), p50: +times[300].toFixed(2), p95: +times[570].toFixed(2), calls: info.calls, triangles: info.triangles, gpuP50: gpus.length ? +gpus[gpus.length >> 1].toFixed(3) : null, gpuP95: gpus.length ? +gpus[Math.floor(gpus.length * 0.95)].toFixed(3) : null };
      });
    }
  }
} catch (err) { result.error = String(err?.stack ?? err).slice(0, 1200); }
finally { try { await app.evaluate(({ app: ea }) => ea.quit()); } catch {} await sleep(800); try { await app.close(); } catch {} try { fs.rmSync(stage, { recursive: true, force: true }); } catch {} }
fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify({ shots: result.shots.length, perf: result.perf ?? null, errors: errors.length, error: result.error ?? null }));
