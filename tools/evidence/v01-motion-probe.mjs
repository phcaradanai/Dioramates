// V01 visual recovery evidence: the same real-Electron capture set, run from any checkout (before = main, after = branch).
// Usage: node tools/evidence/v01-visual-capture.mjs <tag>   (writes reports/production/v01-visual/<tag>/*.png + report.json)
import { _electron } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { newSave } from '../../src/core/economy.ts';
import { loadContent } from '../../tests/helpers.ts';
const tag = 'motion-probe';
const ROOT = process.cwd(); const OUT = path.join(ROOT, 'reports', 'production', 'v01-visual', tag); fs.mkdirSync(OUT, { recursive: true });
const stage = path.join(os.tmpdir(), `pb-v01-stage-${tag}-${Date.now()}`); fs.mkdirSync(stage, { recursive: true });
const low = spawnSync('icacls', [stage, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { encoding: 'utf8', windowsHide: true }); if (low.status !== 0) throw new Error('icacls failed: ' + low.stderr);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { at: new Date().toISOString(), tag, shots: [], errors: [], console: [], notes: [] };
const c = loadContent();
function fixture(onboarded) {
  const now = Date.now(); const save = newSave(now); save.points = onboarded ? 3000 : 400; save.lifetime = 400; save.lastSeen = now; save.onboarding = onboarded ? 'done' : save.onboarding;
  if (!onboarded) return save;
  const spawnTile = c.scene.creatures[0]?.spawnTile ?? c.scene.tiles[0]?.id ?? '';
  save.collection.skins = [{ id: 'sk-1', defId: 'morning-peach', rarity: 'common', equippedTo: null }, { id: 'sk-2', defId: 'raincoat-stroll', rarity: 'common', equippedTo: null }];
  save.collection.slots = 6; // three friends, three awake spots: panels show their normal state, not the over-capacity notice
  const picks = [['curlet', 'CUR-001', 'Sprig'], ['pipkin', 'PIP-001', 'Clover'], ['puddlim', 'PUD-001', 'Pebble'], ['curlet', 'CUR-002', 'Moss'], ['pipkin', 'PIP-002', 'Fig'], ['puddlim', 'PUD-002', 'Dew']];
  save.creatures = picks.map(([species, variant, name], i) => ({ id: `fixture-${i}`, species, variant, rarity: c.families.families[species].variants[variant].rarity, name, spawnTile, isNew: false, active: true, skinId: null }));
  return save;
}
async function launch(name, save, settings = {}) {
  const profile = path.join(stage, name); fs.mkdirSync(profile, { recursive: true });
  fs.writeFileSync(path.join(profile, 'save.json'), JSON.stringify(save, null, 2));
  if (Object.keys(settings).length) fs.writeFileSync(path.join(profile, 'settings.json'), JSON.stringify(settings, null, 2));
  const app = await _electron.launch({ args: ['.', '--no-sandbox', '--trial=gacha'], cwd: ROOT, env: { ...process.env, PB_USER_DATA: profile }, timeout: 90000 });
  const page = await app.firstWindow();
  page.on('console', (m) => { if (m.type() === 'error') report.console.push(m.text().slice(0, 400)); });
  page.on('pageerror', (e) => report.errors.push(String(e).slice(0, 400)));
  await page.locator('#pb-ui .pb-pill').waitFor({ state: 'visible', timeout: 90000 }); await sleep(5000);
  return { app, page };
}
const resize = async (app, page, w, h) => { await app.evaluate(({ BrowserWindow }, sz) => { BrowserWindow.getAllWindows()[0].setContentSize(sz.w, sz.h); }, { w, h }); await sleep(900); return page.evaluate(() => [innerWidth, innerHeight]); };
const shot = async (page, name) => { await sleep(350); const p = path.join(OUT, name + '.png'); await page.screenshot({ path: p }); report.shots.push(name); };
const panel = async (page, label) => { const b = page.locator('#pb-ui .pb-dock').getByRole('button', { name: label, exact: true }); if (!(await b.count())) { report.notes.push(`no dock button ${label}`); return false; } if (await b.isHidden().catch(() => false)) return false; if ((await b.getAttribute('aria-pressed')) !== 'true') await b.click(); await sleep(600); return true; };
const unpanel = async (page, label) => { const b = page.locator('#pb-ui .pb-dock').getByRole('button', { name: label, exact: true }); if ((await b.count()) && (await b.getAttribute('aria-pressed')) === 'true') await b.click(); await sleep(300); };
try {
  const { app, page } = await launch('seeded', fixture(true), {});
  await resize(app, page, 640, 600);
  const secs = Number(process.env.PB_PROBE_SECS ?? 60);
  await page.evaluate(() => {
    const w = window.pb.world; window.__m = { t: [], a: w.agents.map((a) => ({ id: a.id, sp: a.species, x: [], z: [], yaw: [], clip: [], y: [], sp2: [], gr: [], cs: [], idle: [] })) };
    const a0 = w.agents[0]; window.__sub = []; const orig = a0.update.bind(a0);
    a0.update = (dt, pres) => { const px = a0.pos.x, pz = a0.pos.z; orig(dt, pres); if (window.__sub.length < 4000) window.__sub.push([+(performance.now()).toFixed(1), +dt.toFixed(4), pres ? 1 : 0, +a0.speed.toFixed(3), +Math.hypot(a0.pos.x - px, a0.pos.z - pz).toFixed(5), +a0.commandedSpeed.toFixed(3)]); };
    const tick = (t) => { window.__m.t.push(t); w.agents.forEach((a, i) => { const r = a.rig.root; const m = window.__m.a[i]; if (!m) return; m.x.push(r.position.x); m.z.push(r.position.z); m.y.push(r.position.y); m.yaw.push(r.rotation.y); m.clip.push(a.anim.baseClip); m.sp2.push(a.speed); m.gr.push(a.physical.grounded ? 1 : 0); m.cs.push(a.commandedSpeed); m.idle.push(a.idleKind); }); requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  });
  await sleep(secs * 1000);
  const m = await page.evaluate(() => window.__m);
  const out = [];
  for (const a of m.a) {
    const n = a.x.length; let flips = 0, yawSnaps = 0, reversals = 0, minPair = 9, spikes = 0; const lastFlip = []; let steps = [];
    for (let i = 1; i < n; i++) {
      const dt = (m.t[i] - m.t[i - 1]) / 1000; const dx = a.x[i] - a.x[i - 1], dz = a.z[i] - a.z[i - 1]; steps.push(Math.hypot(dx, dz) / Math.max(dt, 1e-3));
      let dy = a.yaw[i] - a.yaw[i - 1]; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); if (Math.abs(dy) > 0.5 && dt < 0.05) yawSnaps++;
      if (a.clip[i] !== a.clip[i - 1]) { flips++; lastFlip.push(m.t[i]); }
    }
    // quick clip toggles: two changes within 0.5 s
    let quick = 0; for (let i = 1; i < lastFlip.length; i++) if (lastFlip[i] - lastFlip[i - 1] < 500) quick++;
    // direction reversals: velocity dot product negative while moving fast enough
    for (let i = 2; i < n; i++) { const ax = a.x[i - 1] - a.x[i - 2], az = a.z[i - 1] - a.z[i - 2], bx = a.x[i] - a.x[i - 1], bz = a.z[i] - a.z[i - 1]; const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz); if (la > 0.004 && lb > 0.004 && (ax * bx + az * bz) / (la * lb) < -0.2) reversals++; }
    steps.sort((p, q) => p - q);
    out.push({ id: a.id, sp: a.sp, frames: n, clipChanges: flips, quickClipToggles: quick, yawSnaps, reversals, p50: +steps[Math.floor(steps.length / 2)].toFixed(3), p99: +steps[Math.floor(steps.length * 0.99)].toFixed(3), max: +steps[steps.length - 1].toFixed(2) });
  }
  // closest approach between any two friends
  let minD = 9, overlapFrames = 0, frames = m.t.length;
  for (let i = 0; i < frames; i++) for (let p = 0; p < m.a.length; p++) for (let q = p + 1; q < m.a.length; q++) { const d = Math.hypot((m.a[p].x[i] ?? 0) - (m.a[q].x[i] ?? 0), (m.a[p].z[i] ?? 0) - (m.a[q].z[i] ?? 0)); if (d < minD) minD = d; if (d < 0.3) overlapFrames++; }
  const a0 = m.a[0]; const log = []; for (let i = 1; i < a0.clip.length && log.length < 40; i++) if (a0.clip[i] !== a0.clip[i - 1]) log.push([i, a0.clip[i - 1] + '>' + a0.clip[i], +a0.sp2[i].toFixed(3), a0.gr[i], +a0.cs[i].toFixed(3), a0.idle[i]]);
  console.log(JSON.stringify(log));
  const sub = await page.evaluate(() => window.__sub); console.log('SUB ' + JSON.stringify(sub.slice(140, 190)));
  console.log(JSON.stringify({ secs, perAgent: out, closestPairM: +minD.toFixed(3), pairFramesUnder30cm: overlapFrames }, null, 1));
  await app.close();
} catch (e) { console.error(e); }
