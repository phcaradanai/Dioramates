// V02.1 layout correction evidence: every major screen at the three fixed window presets (Mini, Standard, Max) in the
// real Electron window, switched through the real preset path, plus geometry checks, camera independence and restart
// persistence. Usage: npm run build && node tools/evidence/v02-layout-capture.mjs [tag]
// Writes reports/production/v02-layout/<tag>/*.png + report.json. Exit 1 when a check fails.
import { _electron } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { newSave } from '../../src/core/economy.ts';
import { loadContent } from '../../tests/helpers.ts';

const tag = process.argv[2] ?? 'after';
const ROOT = process.cwd();
const OUT = path.join(ROOT, 'reports', 'production', 'v02-layout', tag);
fs.mkdirSync(OUT, { recursive: true });
const stage = path.join(os.tmpdir(), `pb-v02-layout-${Date.now()}`);
fs.mkdirSync(stage, { recursive: true });
const low = spawnSync('icacls', [stage, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { encoding: 'utf8', windowsHide: true });
if (low.status !== 0) throw new Error('icacls failed: ' + low.stderr);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { at: new Date().toISOString(), tag, shots: [], checks: [], geometry: {}, errors: [], console: [], notes: [] };
const check = (name, ok, detail) => { report.checks.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'CHECK ok' : 'CHECK FAILED'} ${name} ${ok ? '' : JSON.stringify(detail).slice(0, 600)}`); };
const c = loadContent();

function fixture() {
  const now = Date.now();
  const save = newSave(now);
  save.points = 4000; save.lifetime = 400; save.lastSeen = now; save.onboarding = 'done';
  const spawnTile = c.scene.creatures[0]?.spawnTile ?? c.scene.tiles[0]?.id ?? '';
  save.collection.skins = [{ id: 'sk-1', defId: 'morning-peach', rarity: 'common', equippedTo: null }];
  save.collection.slots = 3;
  const picks = [['curlet', 'CUR-001', 'Sprig'], ['pipkin', 'PIP-001', 'Clover'], ['puddlim', 'PUD-001', 'Pebble']];
  save.creatures = picks.map(([species, variant, name], i) => ({ id: `fixture-${i}`, species, variant, rarity: c.families.families[species].variants[variant].rarity, name, spawnTile, isNew: false, active: true, skinId: null }));
  return save;
}
const profile = path.join(stage, 'seeded');
fs.mkdirSync(profile, { recursive: true });
fs.writeFileSync(path.join(profile, 'save.json'), JSON.stringify(fixture(), null, 2));

async function launch() {
  const app = await _electron.launch({ args: ['.', '--no-sandbox', '--trial=gacha'], cwd: ROOT, env: { ...process.env, PB_USER_DATA: profile }, timeout: 90000 });
  const page = await app.firstWindow();
  page.on('console', (m) => { if (m.type() === 'error') report.console.push(m.text().slice(0, 400)); });
  page.on('pageerror', (e) => report.errors.push(String(e).slice(0, 400)));
  await page.locator('#pb-ui .pb-pill').waitFor({ state: 'visible', timeout: 90000 });
  await sleep(4500);
  return { app, page };
}
const bounds = (app) => app.evaluate(({ BrowserWindow, screen }) => { const w = BrowserWindow.getAllWindows().find((x) => x.isVisible()) ?? BrowserWindow.getAllWindows()[0]; const b = w.getBounds(); return { ...b, resizable: w.isResizable(), workArea: screen.getDisplayMatching(b).workArea, scale: screen.getDisplayMatching(b).scaleFactor }; });
const shot = async (page, name) => { await sleep(400); await page.screenshot({ path: path.join(OUT, name + '.png') }); report.shots.push(name); };
const dock = (page, label) => page.locator('#pb-ui .pb-dock').getByRole('button', { name: label, exact: true });
async function open(page, label) {
  const b = dock(page, label);
  if (!(await b.count())) { report.notes.push(`no dock button ${label}`); return false; }
  if ((await b.getAttribute('aria-pressed')) !== 'true') await b.click();
  await sleep(700);
  return true;
}
async function close(page) {
  const x = page.locator('#pb-ui .pb-sheet-close');
  if (await x.count() && await x.isVisible()) { await x.click(); await sleep(350); }
}
/** Geometry of the open sheet: nothing outside the window, nothing over the camera rail or the dock, no sideways scroll. */
async function geometry(page, key) {
  const g = await page.evaluate(() => {
    const r = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) }; };
    const sheet = document.querySelector('#pb-ui .pb-sheet');
    const visible = (e) => e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0;
    const s = r(sheet), cam = visible(document.querySelector('#pb-ui .pb-cambar')) ? r(document.querySelector('#pb-ui .pb-cambar')) : null, dk = r(document.querySelector('#pb-ui .pb-dock')), hud = r(document.querySelector('#pb-ui .pb-hud'));
    const overlap = (a, b) => !!a && !!b && a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
    const offside = sheet ? [...sheet.querySelectorAll('button, summary, img, .pb-tcard')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.right > sheet.getBoundingClientRect().right + 1 || b.left < sheet.getBoundingClientRect().left - 1); }).map((e) => (e.getAttribute('aria-label') || e.textContent || e.className).trim().slice(0, 40)) : [];
    const nested = sheet ? [...sheet.querySelectorAll('*')].filter((e) => { const cs = getComputedStyle(e); return cs.boxShadow !== 'none' && e.parentElement && e.parentElement.closest('.pb-tcard, .pb-shop-grid > .pb-row, .pb-tile-grid > .pb-fold') && e.matches('.pb-tcard, .pb-row, .pb-fold'); }).length : 0;
    return { vw: innerWidth, vh: innerHeight, sheet: s, cam, dock: dk, hud, sheetOverCam: overlap(s, cam), sheetOverDock: overlap(s, dk), sheetOverHud: overlap(s, hud), hScroll: sheet ? sheet.scrollWidth > sheet.clientWidth + 1 : false, offside, nestedCards: nested, inside: s ? s.l >= 0 && s.t >= 0 && s.r <= innerWidth && s.b <= innerHeight : true, layout: document.body.dataset.pbLayout };
  });
  report.geometry[key] = g;
  const ok = g.inside && !g.sheetOverCam && !g.sheetOverDock && !g.sheetOverHud && !g.hScroll && g.offside.length === 0 && g.nestedCards === 0;
  check(`${key}: sheet inside the window, clear of the camera rail/dock/HUD, no sideways scroll, no card-in-card`, ok, g);
  return g;
}
async function setPreset(app, page, id) {
  await page.evaluate((p) => window.pbDesktop.setWindowPreset(p), id);
  await sleep(1300);
  return bounds(app);
}

const PRESETS = { mini: [480, 460], standard: [640, 600], max: [960, 720] };
let { app, page } = await launch();
try {
  const b0 = await bounds(app);
  report.notes.push('first launch bounds ' + JSON.stringify(b0));
  check('The window is not freely resizable', b0.resizable === false, b0);
  check('A new player starts at Standard 640×600', b0.width === 640 && b0.height === 600, b0);

  // camera independence: pan + zoom, then switch presets; the saved camera must not be reset by a preset change
  await page.evaluate(() => { const wc = window.pb.world.worldCamera; wc.zoomBy(1.35); });
  await sleep(600);
  const camBefore = await page.evaluate(() => JSON.stringify(window.pb.world.worldCamera.saveState()));

  for (const id of ['mini', 'standard', 'max']) {
    const b = await setPreset(app, page, id);
    const [w, h] = PRESETS[id];
    const layout = await page.evaluate(() => document.body.dataset.pbLayout);
    check(`${id}: window is ${w}×${h} logical px inside the work area and uses the ${id} layout`, b.width === w && b.height === h && b.x >= b.workArea.x && b.y >= b.workArea.y && b.x + b.width <= b.workArea.x + b.workArea.width && b.y + b.height <= b.workArea.y + b.workArea.height && layout === id, { b, layout });
    const camAfter = await page.evaluate(() => JSON.stringify(window.pb.world.worldCamera.saveState()));
    const zoomA = JSON.parse(camBefore), zoomB = JSON.parse(camAfter);
    report.notes.push(`${id} camera ${camAfter}`);
    check(`${id}: changing the window preset keeps the player's camera (zoom/target not reset)`, JSON.stringify(zoomA) === JSON.stringify(zoomB) || (Math.abs((zoomA.zoom ?? zoomA.height ?? 0) - (zoomB.zoom ?? zoomB.height ?? 0)) < 0.05), { camBefore, camAfter });
    await shot(page, `${id}-00-home`);
    // camera still works at this preset
    const z0 = await page.evaluate(() => JSON.stringify(window.pb.world.worldCamera.saveState()));
    await page.locator('#pb-ui [aria-label="Zoom in"]').click(); await sleep(500);
    const z1 = await page.evaluate(() => JSON.stringify(window.pb.world.worldCamera.saveState()));
    check(`${id}: the camera bar zooms`, z0 !== z1, { z0, z1 });
    await page.locator('#pb-ui [aria-label="Zoom out"]').click().catch(() => {}); await sleep(400);

    const screens = [
      ['Eggs', 'eggs'], ['Wishes', 'wishes'], ['Collection', 'collection'], ['Habitat', 'habitat'], ['Journal', 'journal'], ['Shop', 'shop'], ['Settings', 'settings'],
    ];
    for (const [label, key] of screens) {
      if (!(await open(page, label))) continue;
      await shot(page, `${id}-${key}`);
      await geometry(page, `${id}-${key}`);
      if (key === 'collection') {
        const card = page.locator('#pb-ui .pb-sheet [data-creature-id]').first();
        if (await card.count()) { await card.click(); await sleep(700); await shot(page, `${id}-profile`); await geometry(page, `${id}-profile`); }
      }
      if (key === 'shop') {
        await page.evaluate(() => { const s = document.querySelector('#pb-ui .pb-sheet'); const sec = s.querySelector('[data-shop-section="Celebrations"]'); if (sec) sec.scrollIntoView({ block: 'start' }); });
        await sleep(500); await shot(page, `${id}-celebrations`);
      }
      if (key === 'settings') {
        const win = page.locator('#pb-ui .pb-sheet [role=tab]').filter({ hasText: /Window/ }).first();
        if (await win.count()) { await win.click(); await sleep(500); await shot(page, `${id}-settings-window`); await geometry(page, `${id}-settings-window`); }
        const chips = await page.evaluate(() => [...document.querySelectorAll('#pb-ui [data-control="windowPreset"] button')].map((b) => ({ v: b.dataset.value, p: b.getAttribute('aria-pressed') })));
        check(`${id}: Settings → Window shows the three sizes with ${id} selected`, chips.length === 3 && chips.find((x) => x.v === id)?.p === 'true', chips);
      }
      if (key === 'eggs') {
        const hatch = page.locator('#pb-ui .pb-sheet button').filter({ hasText: /Tap to hatch/ }).first();
        if (await hatch.count()) {
          await hatch.click(); await sleep(2800); await shot(page, `${id}-hatch-reveal`);
          const hello = page.getByRole('button', { name: /Say hello|That is their name/ }).first();
          if (await hello.count()) { await hello.click().catch(() => {}); await sleep(900); }
          const named = page.getByRole('button', { name: /That is their name/ }).first();
          if (await named.count()) { await named.click().catch(() => {}); await sleep(900); }
          await page.keyboard.press('Escape'); await sleep(500);
          if (!(await page.locator('#pb-ui .pb-sheet').isVisible().catch(() => false))) { await close(page); continue; }
        }
      }
      if (key === 'wishes') {
        const draw = page.locator('#pb-ui .pb-sheet .pb-draw').first();
        if (await draw.count() && await draw.isEnabled()) {
          await draw.click(); await sleep(2400); await shot(page, `${id}-wish-reveal`);
          await page.keyboard.press('Escape'); await sleep(600);
        } else report.notes.push(`${id}: no enabled draw`);
      }
      await close(page);
    }
    // the window control in the HUD names the current size
    const wb = await page.locator('#pb-ui .pb-winbtn').getAttribute('aria-label');
    check(`${id}: the HUD window control names the current size`, new RegExp(id === 'max' ? 'Max' : id === 'mini' ? 'Mini' : 'Standard').test(wb ?? ''), wb);
  }
  // the HUD window control cycles max → mini through the real click
  await page.locator('#pb-ui .pb-winbtn').click(); await sleep(1300);
  const cyc = await bounds(app);
  check('The HUD window control steps Max → Mini', cyc.width === 480 && cyc.height === 460, cyc);
  // Max is the size we restart with
  await setPreset(app, page, 'max');
  await sleep(800);
  await app.close();
  const saved = JSON.parse(fs.readFileSync(path.join(profile, 'settings.json'), 'utf8'));
  check('The chosen preset is saved', saved.windowPreset === 'max', { windowPreset: saved.windowPreset });
  ({ app, page } = await launch());
  const b2 = await bounds(app);
  check('After a restart the window opens at the saved Max preset', b2.width === 960 && b2.height === 720, b2);
  report.notes.push(`display scale factor ${b2.scale}`);
  await shot(page, 'restart-max-home');
  await app.close();
} catch (e) { report.errors.push(String(e).slice(0, 800)); console.error(e); try { await app.close(); } catch {} }
check('No renderer errors', report.errors.length === 0 && report.console.length === 0, { errors: report.errors, console: report.console });
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
const failed = report.checks.filter((x) => !x.ok).length;
console.log(JSON.stringify({ shots: report.shots.length, checks: report.checks.length, failed, errors: report.errors.length }));
process.exit(failed ? 1 : 0);
