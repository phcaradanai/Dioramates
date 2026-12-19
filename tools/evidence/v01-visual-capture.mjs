// V01 visual recovery evidence: the same real-Electron capture set, run from any checkout (before = main, after = branch).
// Usage: node tools/evidence/v01-visual-capture.mjs <tag>   (writes reports/production/v01-visual/<tag>/*.png + report.json)
import { _electron } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { newSave } from '../../src/core/economy.ts';
import { loadContent } from '../../tests/helpers.ts';
const tag = process.argv[2] ?? 'after';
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
  // first-run (onboarding card over the world)
  { const { app, page } = await launch('fresh', fixture(false));
    await resize(app, page, 460, 430); await shot(page, '00-first-run-460'); await app.close(); }
  const { app, page } = await launch('seeded', fixture(true));
  for (const [w, h] of [[260, 240], [340, 320], [460, 430], [640, 600], [900, 760]]) {
    const vp = await resize(app, page, w, h); report.notes.push(`size ${w}x${h} -> ${vp}`);
    await shot(page, `01-idle-${w}x${h}`);
  }
  await resize(app, page, 460, 430);
  await page.evaluate(() => { const wc = window.pb.world.worldCamera; wc.focusCreature(window.pb.world.agents[0].id, true, true); }); await sleep(1500); await shot(page, '02-close-creature-460');
  await page.evaluate(() => { window.pb.world.worldCamera.reset(true); }); await sleep(900);
  // first-open cost of the portraits (ADR 0018: no first-use hitches): frame gaps while Collection opens the first time
  await resize(app, page, 460, 430);
  await page.evaluate(() => { window.__gaps = []; let last = performance.now(); const tick = (t) => { window.__gaps.push(t - last); last = t; if (window.__gaps.length < 400) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  { const b = page.locator('#pb-ui .pb-dock').getByRole('button', { name: process.env.PB_FIRST_PANEL ?? 'Collection', exact: true }); await b.click(); await sleep(3500); await b.click(); await sleep(300); }
  const gaps = await page.evaluate(() => window.__gaps.slice(5)); const sorted = [...gaps].sort((x, y) => x - y);
  report.collectionOpenFrames = { frames: gaps.length, medianMs: +sorted[Math.floor(sorted.length / 2)].toFixed(1), p95Ms: +sorted[Math.floor(sorted.length * 0.95)].toFixed(1), maxMs: +sorted[sorted.length - 1].toFixed(1) };
  report.notes.push('collection first open ' + JSON.stringify(report.collectionOpenFrames));
  report.skinPortraitTimings = await page.evaluate(async () => { const w = window.pb.world; const out = []; for (const [sp, v, sk, px] of [['curlet', 'CUR-001', 'morning-peach', 176], ['curlet', 'CUR-001', 'raincoat-stroll', 176], ['curlet', 'CUR-001', null, 177]]) { const t0 = performance.now(); const u = await w.creaturePortraitAsync(sp, v, sk, px); out.push({ sp, v, sk, ms: +(performance.now() - t0).toFixed(1), ok: !!u }); } return out; });
  report.notes.push('skin portrait timings ' + JSON.stringify(report.skinPortraitTimings));
  await resize(app, page, 640, 600);
  for (const label of ['Collection', 'Wishes', 'Shop', 'Habitat', 'Settings']) {
    if (await panel(page, label)) { await shot(page, `03-panel-${label.toLowerCase()}-640`); await unpanel(page, label); }
  }
  await resize(app, page, 460, 430);
  for (const label of ['Collection', 'Wishes', 'Shop', 'Habitat']) {
    if (await panel(page, label)) { await shot(page, `04-panel-${label.toLowerCase()}-460`); await unpanel(page, label); }
  }
  await resize(app, page, 340, 320); if (await panel(page, 'Collection')) { await shot(page, '05-panel-collection-340'); await unpanel(page, 'Collection'); }
  // Journal, Habitat (scrolled to the tile lists), Wishes draw → reveal, Shop scrolled
  try {
    await resize(app, page, 460, 430);
    if (await panel(page, 'Collection')) { const t = page.locator('#pb-ui .pb-sheet [role="tab"]').filter({ hasText: /Journal/ }).first(); if (await t.count()) { await t.click(); await sleep(500); await shot(page, '07-journal-460'); } await unpanel(page, 'Collection'); }
    if (await panel(page, 'Collection')) { const ct = page.locator('#pb-ui .pb-sheet [role="tab"]').filter({ hasText: /Critters/ }).first(); if (await ct.count()) { await ct.click(); await sleep(400); } await page.evaluate(() => { const s = document.querySelector('#pb-ui .pb-sheet'); const h = [...s.querySelectorAll('.pb-section')].find((x) => /Owned styles/i.test(x.textContent)); if (h) h.scrollIntoView({ block: 'start' }); }); await sleep(700); await shot(page, '07b-collection-styles-460'); await unpanel(page, 'Collection'); }
    if (await panel(page, 'Habitat')) { await page.evaluate(() => { const s = document.querySelector('#pb-ui .pb-sheet'); s.scrollTop = 260; }); await sleep(400); await shot(page, '08-habitat-scrolled-460'); await unpanel(page, 'Habitat'); }
    if (await panel(page, 'Shop')) { await page.evaluate(() => { const s = document.querySelector('#pb-ui .pb-sheet'); s.scrollTop = 200; }); await sleep(400); await shot(page, '09-shop-scrolled-460'); await unpanel(page, 'Shop'); }
    if (await panel(page, 'Shop')) { await page.evaluate(() => { const s = document.querySelector('#pb-ui .pb-sheet'); const sec = s.querySelector('[data-shop-section="Celebrations"]'); if (sec) sec.scrollIntoView({ block: 'start' }); else s.scrollTop = s.scrollHeight; }); await sleep(600); await shot(page, '09b-shop-celebrations-460'); report.notes.push('celebrations: ' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('#pb-ui [data-shop-section="Celebrations"] .pb-row')].map((r) => r.innerText.replace(/\n/g, ' | ').slice(0, 120))))); await unpanel(page, 'Shop'); }
    if (await panel(page, 'Wishes')) {
      const draw = page.locator('#pb-ui .pb-sheet button').filter({ hasText: /^Draw/ }).first();
      if (await draw.count()) { await draw.click(); await sleep(2200); await shot(page, '10-wishes-reveal-460'); report.notes.push('wishes reveal captured'); } else report.notes.push('no Draw button');
      await page.keyboard.press('Escape'); await sleep(500);
    }
    // hatch reveal: the trial's optional incubation makes the drawn egg ready at once
    if (await panel(page, 'Eggs')) {
      await shot(page, '11-eggs-460'); report.notes.push('eggs buttons: ' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('#pb-ui .pb-sheet button')].map((b) => b.innerText.trim()).slice(0, 12))));
      const hatch = page.locator('#pb-ui .pb-sheet button').filter({ hasText: /Tap to hatch|Hatch|Say hello/ }).first();
      if (await hatch.count()) { await shot(page, '11-eggs-ready-460'); await hatch.click(); await sleep(2600); await shot(page, '12-hatch-reveal-460'); report.notes.push('hatch reveal captured'); } else report.notes.push('no hatch button');
    }
  } catch (e) { report.notes.push('flows: ' + String(e).slice(0, 200)); }
  // light and dark desktop backdrops (cream studio / navy) via the real setting
  for (const bd of ['cream', 'navy']) { await resize(app, page, 460, 430); await page.evaluate((b) => window.pb.world.setBackdrop(b), bd); await sleep(700); await shot(page, `06-backdrop-${bd}-460`); }
  // portraits are neutral: one drawn at midnight must equal one drawn at noon (the live grade/clock never gets cached into it)
  const neutral = await page.evaluate(async () => {
    const w = window.pb.world; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const mean = (url) => new Promise((res) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let R = 0, G = 0, B = 0, n = 0; for (let k = 0; k < d.length; k += 4) if (d[k + 3] > 200) { R += d[k]; G += d[k + 1]; B += d[k + 2]; n++; } res([R / n, G / n, B / n]); }; i.src = url; });
    const put = (h) => { w.clock.mode = 'fixed'; w.clock.fixedHour = h; w.applyLighting(); };
    put(12); await wait(200); const noonGrade = w.uniforms.uGradeHero.value.w; const day = await mean(w.creaturePortrait('curlet', 'CUR-001', null, 176));
    put(23.5); await wait(200); const nightGrade = w.uniforms.uGradeHero.value.w; const night = await mean(w.creaturePortrait('curlet', 'CUR-001', null, 177));
    const restored = w.uniforms.uGradeHero.value.w; put(12);
    return { day, night, noonGrade, nightGrade, restored, maxDelta: Math.max(...day.map((v, i) => Math.abs(v - night[i]))) };
  });
  report.portraitTimings = await page.evaluate(() => { const w = window.pb.world; const out = []; for (const [sp, v, px] of [['curlet', 'CUR-001', 190], ['pipkin', 'PIP-001', 190], ['puddlim', 'PUD-001', 190], ['curlet', 'CUR-001', 191], ['pipkin', 'PIP-001', 191], ['puddlim', 'PUD-001', 191]]) { const t0 = performance.now(); const u = w.creaturePortrait(sp, v, null, px); out.push({ sp, v, px, ms: +(performance.now() - t0).toFixed(1), ok: !!u }); } return out; });
  report.notes.push('portrait timings ' + JSON.stringify(report.portraitTimings));
  report.portraitNeutral = neutral; report.notes.push('portrait neutrality ' + JSON.stringify(neutral));
  await app.close();
} catch (e) { report.errors.push(String(e).slice(0, 800)); console.error(e); }
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ shots: report.shots.length, errors: report.errors.length, console: report.console.length }));
