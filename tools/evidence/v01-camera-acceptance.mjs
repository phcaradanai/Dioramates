// V01 / BL-0038 camera acceptance in the REAL desktop runtime (Electron, real mouse wheel / drag / clicks).
// Usage: node tools/evidence/v01-camera-acceptance.mjs   → reports/production/v01-camera/{report.json,*.png,video/*.webm}
import { _electron } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { newSave } from '../../src/core/economy.ts';
import { loadContent } from '../../tests/helpers.ts';
const ROOT = process.cwd(); const OUT = path.join(ROOT, 'reports', 'production', 'v01-camera'); fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(path.join(OUT, 'video'), { recursive: true });
const stage = path.join(os.tmpdir(), `pb-v01cam-${Date.now()}`); fs.mkdirSync(stage, { recursive: true });
const low = spawnSync('icacls', [stage, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { encoding: 'utf8', windowsHide: true }); if (low.status !== 0) throw new Error('icacls failed');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { at: new Date().toISOString(), checks: [], errors: [], console: [], notes: [] };
const check = (name, ok, detail) => { report.checks.push({ name, ok: !!ok, detail }); console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : JSON.stringify(detail).slice(0, 300)); };
const c = loadContent();
function fixture() {
  const now = Date.now(); const save = newSave(now); save.points = 400; save.lifetime = 400; save.lastSeen = now; save.onboarding = 'done';
  const spawnTile = c.scene.creatures[0]?.spawnTile ?? c.scene.tiles[0]?.id ?? '';
  const picks = [['curlet', 'CUR-001', 'Sprig'], ['pipkin', 'PIP-001', 'Clover']];
  save.creatures = picks.map(([species, variant, name], i) => ({ id: `fixture-${i}`, species, variant, rarity: c.families.families[species].variants[variant].rarity, name, spawnTile, isNew: false, active: true, skinId: null }));
  return save;
}
async function launch(name, extra = [], opts = {}) {
  const profile = path.join(stage, name); fs.mkdirSync(profile, { recursive: true });
  if (!fs.existsSync(path.join(profile, 'save.json'))) fs.writeFileSync(path.join(profile, 'save.json'), JSON.stringify(fixture(), null, 2));
  const app = await _electron.launch({ args: ['.', '--no-sandbox', '--trial=gacha', ...extra], cwd: ROOT, env: { ...process.env, PB_USER_DATA: profile }, timeout: 90000, ...(opts.video ? { recordVideo: { dir: path.join(OUT, 'video'), size: { width: 640, height: 600 } } } : {}) });
  const page = await app.firstWindow();
  page.on('console', (m) => { if (m.type() === 'error') report.console.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => report.errors.push(String(e).slice(0, 300)));
  await page.locator('#pb-ui .pb-pill').waitFor({ state: 'visible', timeout: 90000 }); await sleep(4500);
  return { app, page };
}
const size = async (app, page, w, h) => { await app.evaluate(({ BrowserWindow }, s) => { BrowserWindow.getAllWindows()[0].setContentSize(s.w, s.h); }, { w, h }); await sleep(900); };
const cam = (page) => page.evaluate(() => { const p = window.pb.world.worldCamera.probe(); return { vh: p.viewHeight, dvh: p.desiredViewHeight, t: p.target, state: p.state, follow: p.followId, min: p.minHeight, max: p.maxHeight, world: p.worldHeight, close: p.closeHeight, habitat: p.habitatHeight, visible: p.visibleTiles, total: p.totalChunks }; });
const shot = async (page, n) => { await sleep(250); await page.screenshot({ path: path.join(OUT, n + '.png') }); };
const near = (a, b, e = 0.02) => Math.abs(a - b) <= e * Math.max(1, Math.abs(b));
/** wheel `n` ticks at (x,y), sampling the live (damped) view height every ~40 ms; returns samples */
async function wheel(page, x, y, dy, n, gap = 40) {
  const samples = []; await page.mouse.move(x, y);
  for (let i = 0; i < n; i++) { await page.mouse.wheel(0, dy); await sleep(gap); samples.push((await cam(page)).vh); }
  for (let i = 0; i < 25; i++) { await sleep(40); samples.push((await cam(page)).vh); }
  return samples;
}
const maxStep = (s) => Math.max(...s.slice(1).map((v, i) => Math.abs(v - s[i]) / Math.max(1e-6, s[i])));
try {
  // ── A. single habitat (9 tiles), 640×600, video
  { const { app, page } = await launch('solo', [], { video: true });
    await size(app, page, 640, 600); const cx = 320, cy = 300;
    const c0 = await cam(page); report.notes.push('start ' + JSON.stringify({ vh: c0.vh, min: c0.min, max: c0.max, habitat: c0.habitat, close: c0.close, world: c0.world, total: c0.total }));
    check('zoom range is a continuous interval wider than 3x between creature and full view', c0.max / c0.min > 3, c0);
    await shot(page, '01-start');
    const out = await wheel(page, cx, cy, 120, 40); const cOut = await cam(page);
    check('wheel out reaches the maximum height and stops there (clamped, no overshoot)', near(cOut.dvh, cOut.max, 0.01) && Math.max(...out) <= cOut.max * 1.01, { dvh: cOut.dvh, max: cOut.max });
    check('zoom-out is smooth: no 40 ms sample moves the view by more than one wheel notch (about 15.5 %, tolerance 20 %)', maxStep(out) < 0.2, { maxStep: maxStep(out) });
    await shot(page, '02-zoomed-out');
    const inn = await wheel(page, cx, cy, -120, 60); const cIn = await cam(page);
    check('wheel in reaches the closest height and stops there', near(cIn.dvh, cIn.min, 0.01) && Math.min(...inn) >= cIn.min * 0.99, { dvh: cIn.dvh, min: cIn.min });
    check('zoom-in is smooth: no sample moves the view by more than one wheel notch (about 15.5 %, tolerance 20 %)', maxStep(inn) < 0.2, { maxStep: maxStep(inn) });
    await shot(page, '03-zoomed-in');
    // cursor-centred: zoom toward a corner; the ground point under the cursor stays under it
    await page.evaluate(() => window.pb.world.worldCamera.reset(true)); await sleep(800);
    const probeGround = (px, py) => page.evaluate(([x, y]) => { const wc = window.pb.world.worldCamera; const g = wc.screenToGround((x / innerWidth) * 2 - 1, -((y / innerHeight) * 2 - 1)); return [g.x, g.z]; }, [px, py]);
    const before = await probeGround(480, 200); await wheel(page, 480, 200, -120, 8); const after = await probeGround(480, 200);
    check('zoom is cursor-centred: the ground under the pointer moves < 0.35 m while zooming in', Math.hypot(before[0] - after[0], before[1] - after[1]) < 0.35, { before, after });
    // pan at three zoom levels
    for (const [label, vh] of [['far', 0.9], ['mid', 0.6], ['near', 0.0]]) {
      await page.evaluate(([v]) => { const wc = window.pb.world.worldCamera; wc.reset(true); if (v > 0) wc.zoomTo(wc.minHeight + (wc.maxHeight - wc.minHeight) * v, true); else wc.zoomTo(wc.minHeight, true); }, [vh]); await sleep(800);
      const a = await cam(page); await page.mouse.move(320, 300); await page.mouse.down(); await page.mouse.move(250, 260, { steps: 12 }); await page.mouse.up(); await sleep(700); const b = await cam(page);
      const moved = Math.hypot(b.state.x - a.state.x, b.state.z - a.state.z);
      check(`drag pans the camera at the ${label} zoom (${a.dvh.toFixed(1)} m view) without changing zoom`, moved > 0.05 && near(b.dvh, a.dvh, 0.001), { moved, from: a.dvh, to: b.dvh });
    }
    await shot(page, '04-panned-near');
    // follow + adjustable zoom + return to my view
    await page.evaluate(() => { const wc = window.pb.world.worldCamera; wc.reset(true); wc.zoomTo(wc.maxHeight * 0.8, true); }); await sleep(800);
    const manual = await cam(page);
    await page.locator('#pb-ui .pb-cambar .pb-cam-follow').click(); await sleep(2200); const f1 = await cam(page);
    check('Follow a friend zooms to the creature and follows', !!f1.follow && f1.dvh < manual.dvh, { f1: f1.dvh, manual: manual.dvh, follow: f1.follow });
    await shot(page, '05-following');
    await wheel(page, 320, 300, 120, 4); const f2 = await cam(page);
    check('zoom stays adjustable while following (still following, view height changed)', !!f2.follow && f2.dvh > f1.dvh * 1.1, { f1: f1.dvh, f2: f2.dvh, follow: f2.follow });
    await page.locator('#pb-ui .pb-cambar .pb-cam-resume').click(); await sleep(2500); const back = await cam(page);
    check('Return to my view restores the exact manual target and zoom, no follow', !back.follow && near(back.dvh, manual.dvh, 0.005) && Math.hypot(back.state.x - manual.state.x, back.state.z - manual.state.z) < 0.05, { back, manual });
    await shot(page, '06-returned');
    // UI vs camera input: wheel over an open panel scrolls the panel, never zooms; clicking a camera button doesn't pan
    await page.locator('#pb-ui .pb-dock').getByRole('button', { name: 'Collection', exact: true }).click(); await sleep(600);
    const pBefore = await cam(page); await page.mouse.move(320, 200); await page.mouse.wheel(0, 240); await sleep(600); const pAfter = await cam(page);
    check('wheel over an open panel does not zoom the world (no UI/camera input conflict)', near(pAfter.dvh, pBefore.dvh, 0.001), { pBefore: pBefore.dvh, pAfter: pAfter.dvh });
    await page.locator('#pb-ui .pb-dock').getByRole('button', { name: 'Collection', exact: true }).click(); await sleep(400);
    const z0 = await cam(page); await page.locator('#pb-ui .pb-cambar button[aria-label="Zoom in"]').click(); await sleep(900); const z1 = await cam(page);
    check('on-screen Zoom in button zooms in one comfortable step and does not pan', z1.dvh < z0.dvh && Math.hypot(z1.state.x - z0.state.x, z1.state.z - z0.state.z) < 0.05, { z0: z0.dvh, z1: z1.dvh });
    // persistence: set a distinctive view, quit, relaunch the same profile
    await page.evaluate(() => { const wc = window.pb.world.worldCamera; wc.reset(true); wc.zoomTo(wc.maxHeight * 0.55, true); wc.setDesiredTarget(wc.defaultTarget.x + 0.6, wc.defaultTarget.z - 0.4); }); await sleep(1500);
    const savedView = await cam(page); report.notes.push('saved view ' + JSON.stringify(savedView.state));
    await sleep(2500); globalThis.savedState = savedView.state; await app.close(); }
  { const { app, page } = await launch('solo'); await size(app, page, 640, 600); await sleep(1500);
    const r = await cam(page);
    check('camera view is restored after restarting the game (target and zoom)', Math.hypot(r.state.x - globalThis.savedState.x, r.state.z - globalThis.savedState.z) < 0.3 && near(r.dvh, globalThis.savedState.viewHeight, 0.03), { restored: r.state, saved: globalThis.savedState });
    await shot(page, '07-after-restart'); await app.close(); }
  // ── B. 36-tile connected world: levels L3→L5, framing at 9/18/27/36 tiles
  { const { app, page } = await launch('lab', ['--world=lab']); await size(app, page, 900, 760);
    const w0 = await cam(page); report.notes.push('lab ' + JSON.stringify({ vh: w0.vh, min: w0.min, max: w0.max, habitat: w0.habitat, world: w0.world, total: w0.total, visible: w0.visible }));
    check('the lab world holds 36 tiles', w0.total === 36, { total: w0.total });
    const framing = await page.evaluate(() => {
      const wc = window.pb.world.worldCamera; const hs = wc.habitats; const res = [];
      for (const n of [1, 2, 3, 4]) {
        const pts = hs.slice(0, n).flatMap((h) => h.fitPoints); if (!pts.length) { res.push({ tiles: n * 9, error: 'no habitats' }); continue; }
        const cxm = pts.reduce((s, p) => s + p.x, 0) / pts.length, czm = pts.reduce((s, p) => s + p.z, 0) / pts.length;
        const inside = (vh) => { wc.zoomTo(vh, true); wc.setDesiredTarget(cxm, czm); wc.snap(); wc.camera.updateMatrixWorld(); let ex = 0; for (const p of pts) { const v = p.clone().project(wc.camera); ex = Math.max(ex, Math.abs(v.x), Math.abs(v.y)); } return ex; };
        let lo = wc.minHeight, hi = wc.maxHeight * 3; for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (inside(mid) <= 0.94) hi = mid; else lo = mid; }
        const need = hi; const ext = inside(Math.min(need, wc.maxHeight));
        res.push({ tiles: n * 9, needHeight: +need.toFixed(2), reachable: need <= wc.maxHeight + 1e-6, maxHeight: +wc.maxHeight.toFixed(2), extentAtMax: +ext.toFixed(3), fillAtNeed: +(1).toFixed(2) });
      }
      wc.focusWorld(true); return res;
    });
    report.framing = framing;
    for (const f of framing) check(`${f.tiles} placed tiles can be framed completely inside the zoom range (needs ${f.needHeight} m of ${f.maxHeight} m max)`, f.reachable, f);
    await page.evaluate(() => window.pb.world.worldCamera.focusWorld(true)); await sleep(1500); const fw = await cam(page); await shot(page, '08-lab-fit-entire-world');
    const ext = await page.evaluate(() => { const wc = window.pb.world.worldCamera; wc.camera.updateMatrixWorld(); let ex = 0; for (const p of wc.fitPoints) { const v = p.clone().project(wc.camera); ex = Math.max(ex, Math.abs(v.x), Math.abs(v.y)); } return { points: wc.fitPoints.length, maxNdc: +ex.toFixed(3) }; });
    check('at Fit Entire World every tile corner of all 36 tiles is inside the viewport (max NDC <= 1)', ext.points > 0 && ext.maxNdc <= 1.0, ext);
    check('Fit Entire World shows all 36 tiles', fw.visible >= 36 || fw.visible === fw.total, { visible: fw.visible, total: fw.total, vh: fw.dvh });
    await page.locator('#pb-ui .pb-cambar .pb-cam-reset').click(); await sleep(1800); const rs = await cam(page); await shot(page, '09-lab-reset');
    check('Reset camera returns from the world view to the habitat view', rs.dvh < fw.dvh * 0.8, { reset: rs.dvh, world: fw.dvh });
    await page.locator('#pb-ui .pb-cambar .pb-cam-fit').click(); await sleep(1800); const ft = await cam(page);
    check('the Fit button returns to the entire world', near(ft.dvh, fw.dvh, 0.03), { ft: ft.dvh, fw: fw.dvh });
    const out = await wheel(page, 450, 380, -120, 50); const inn = await cam(page);
    check('wheel zoom from the entire world to the closest view is smooth and reaches it', near(inn.dvh, inn.min, 0.01) && maxStep(out) < 0.2, { dvh: inn.dvh, min: inn.min, maxStep: maxStep(out) });
    await shot(page, '10-lab-zoomed-in');
    const back = await wheel(page, 450, 380, 120, 60); const bk = await cam(page);
    check('wheel zoom back out reaches the entire-world extent again', bk.dvh >= fw.dvh * 0.97 && maxStep(back) < 0.2, { dvh: bk.dvh, world: fw.dvh, maxStep: maxStep(back) });
    await shot(page, '11-lab-zoomed-out');
    await app.close(); }
} catch (e) { report.errors.push(String(e).slice(0, 800)); console.error(e); }
check('no renderer errors or console errors', report.errors.length === 0 && report.console.length === 0, { errors: report.errors, console: report.console });
const failed = report.checks.filter((x) => !x.ok).map((x) => x.name);
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ ...report, passed: failed.length === 0, failed }, null, 2));
console.log(JSON.stringify({ passed: failed.length === 0, checks: report.checks.length, failed }));
