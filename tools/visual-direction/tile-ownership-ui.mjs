/** Verify the decoration chooser and parked-tile labels in English and Thai in the desktop renderer. */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { _electron } from 'playwright-core';
import { createServer } from 'vite';
import { newSave } from '../../src/core/economy.ts';

const out = path.resolve('reports/production/tile-ownership/ui');
fs.mkdirSync(out, { recursive: true });
const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'dioramates-decor-ui-'));
fs.mkdirSync(path.join(fixture, 'profile'));
fs.writeFileSync(path.join(fixture, 'package.json'), '{"main":"main.cjs"}');
fs.writeFileSync(path.join(fixture, 'main.cjs'), [
  "const {app,BrowserWindow}=require('electron');const path=require('node:path');",
  "app.setPath('userData',path.join(__dirname,'profile'));",
  "app.whenReady().then(()=>{const w=new BrowserWindow({width:640,height:600,useContentSize:true,show:false,webPreferences:{backgroundThrottling:false}});w.loadURL('http://127.0.0.1:5198/desktop.html?scene=forest-glade')});",
  "app.on('window-all-closed',()=>app.quit());",
].join('\n'));
if (process.platform === 'win32') assert.equal(spawnSync('icacls', [fixture, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q', '/L'], { windowsHide: true }).status, 0);
const server = await createServer({ server: { host: '127.0.0.1', port: 5198, strictPort: true } });
await server.listen();
let app;
const rows = [], errors = [];
try {
  app = await _electron.launch({ args: [fixture, '--no-sandbox'], timeout: 60000 });
  const page = await app.firstWindow({ timeout: 60000 });
  page.on('pageerror', (e) => errors.push(String(e)));
  const save = newSave(0);
  save.onboarding = 'done'; save.settings.sound = false;
  save.collection.tiles.push({ id: 'qa-tile', defId: 'forest_clearing', type: 'meadow', rarity: 'common', starter: false, placed: null });
  save.collection.objects.push({ id: 'qa-flower', defId: 'flower_white', object: 'flower_patch', variant: 'white', rarity: 'common', placedAt: 'qa-tile:c' });
  await page.addInitScript(({ save }) => {
    localStorage.setItem('pb.desktop.save', JSON.stringify(save));
    localStorage.setItem('pb.desktop.settings', JSON.stringify({ language: 'en-US' }));
  }, { save });
  await page.goto('http://127.0.0.1:5198/desktop.html?scene=forest-glade');
  await page.waitForFunction(() => window.pb?.world?.resolvedTiles.length > 0, null, { timeout: 120000 });
  await page.locator('[data-dock="habitat"]').click();
  await page.locator('#pb-habitat-tab-decorations').click();
  for (const size of [[640, 600], [460, 430]]) for (const locale of ['en-US', 'th-TH']) {
    await app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0].setContentSize(...size), size);
    await page.evaluate(async (locale) => { const i18n = await import('/src/i18n/index.ts'); i18n.setLocale(locale); }, locale);
    const panel = page.locator('[data-tab-panel="habitat"]');
    await panel.locator('.pb-choice').waitFor({ timeout: 30000 });
    const text = await panel.innerText();
    assert.ok(text.length > 0);
    assert.ok(!text.includes('qa-tile') && !text.includes('qa-flower'));
    assert.equal(await page.evaluate(() => document.documentElement.lang), locale);
    await page.waitForTimeout(250);
    await page.evaluate(() => document.querySelector('[data-owned-id="qa-flower"]')?.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const file = locale + '-' + size[0] + '.png';
    await page.screenshot({ path: path.join(out, file) });
    rows.push({ locale, size, file, sha256: crypto.createHash('sha256').update(fs.readFileSync(path.join(out, file))).digest('hex') });
  }
  assert.deepEqual(errors, []);
  fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify({ source: 'Desktop Electron decoration chooser, parked tile fixture', rows, errors }, null, 2) + '\n');
  console.log('Verified decoration chooser in two languages and two sizes.');
} finally {
  if (app) await app.close();
  await server.close();
}
