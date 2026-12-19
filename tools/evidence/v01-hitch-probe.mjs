// V01 visual recovery evidence: the same real-Electron capture set, run from any checkout (before = main, after = branch).
// Usage: node tools/evidence/v01-visual-capture.mjs <tag>   (writes reports/production/v01-visual/<tag>/*.png + report.json)
import { _electron } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { newSave } from '../../src/core/economy.ts';
import { loadContent } from '../../tests/helpers.ts';
const tag = 'hitch-probe';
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
  save.collection.slots = 3; // three friends, three awake spots: panels show their normal state, not the over-capacity notice
  const picks = [['curlet', 'CUR-001', 'Sprig'], ['pipkin', 'PIP-001', 'Clover'], ['puddlim', 'PUD-001', 'Pebble']];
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
  await resize(app, page, 460, 430);
  await page.evaluate(() => { window.__g = []; window.__t0 = performance.now(); let last = performance.now(); const tick = (t) => { if (t - last > 45) window.__g.push([Math.round(t - window.__t0), Math.round(t - last)]); last = t; requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  await sleep(9000);
  const mark = await page.evaluate(() => Math.round(performance.now() - window.__t0));
  for (const label of ['Collection', 'Shop', 'Habitat']) { const b = page.locator('#pb-ui .pb-dock').getByRole('button', { name: label, exact: true }); await b.click(); await sleep(2500); await b.click(); await sleep(600); }
  const g = await page.evaluate(() => window.__g);
  console.log(JSON.stringify({ idleEndsAtMs: mark, hitches: g }));
  await app.close();
} catch (e) { console.error(e); }
