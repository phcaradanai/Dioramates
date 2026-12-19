/** Verify tile ownership and gameplay-camera comparisons in Lab Studio using isolated Electron. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { _electron } from 'playwright-core';
import { createServer } from 'vite';
import { fileHash, studioFingerprint } from '../synchronization/fingerprint.mjs';

const out = path.resolve(process.env.PB_CAMERA_OUTPUT ?? 'reports/production/tile-ownership', 'studio');
fs.mkdirSync(out, { recursive: true });
const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'dioramates-camera-studio-'));
fs.mkdirSync(path.join(fixture, 'profile'));
fs.writeFileSync(path.join(fixture, 'package.json'), '{"main":"main.cjs"}');
fs.writeFileSync(path.join(fixture, 'main.cjs'), [
  "const {app, BrowserWindow} = require('electron');",
  "const path = require('node:path');",
  "app.setPath('userData', path.join(__dirname, 'profile'));",
  "app.whenReady().then(() => {",
  "  const win = new BrowserWindow({width: 1440, height: 1000, webPreferences: {backgroundThrottling: false}});",
  "  win.loadURL('http://127.0.0.1:5188/#collection-library');",
  "});",
  "app.on('window-all-closed', () => app.quit());",
].join('\n'));
if (process.platform === 'win32') {
  const acl = spawnSync('icacls', [fixture, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q', '/L'], { windowsHide: true });
  assert.equal(acl.status, 0, 'Set integrity on disposable Studio fixture');
}
const fingerprint = studioFingerprint();
const server = await createServer({ server: { host: '127.0.0.1', port: 5188, strictPort: true } });
await server.listen();
let app;
const errors = [], results = [];
try {
  app = await _electron.launch({ args: [fixture, '--no-sandbox'], timeout: 60000 });
  const page = await app.firstWindow({ timeout: 60000 });
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.locator('.cl-category').filter({ hasText: 'Playable scenes' }).click({ timeout: 120000 });
  const screenshots = new Set(['forgotten-hollow', 'ember-valley', 'moonbell-springs', 'sakura-retreat', 'autumn-hollow', 'coral-lagoon', 'frostveil-village', 'clockwork-botanical-garden']);
  for (const id of Object.keys(JSON.parse(fs.readFileSync('content/registry.json', 'utf8')).habitats)) {
    await page.locator(`.cl-card[data-key="habitat:${id}"]`).getByRole('button', { name: 'Inspect' }).click();
    const dialog = page.locator('.cl-dialog[open]');
    await dialog.getByText('Desktop runtime · clear weather · authored roster', { exact: true }).waitFor({ timeout: 120000 });
    await dialog.getByRole('button', { name: 'Compare gameplay camera' }).click();
    await dialog.getByText('Locked gameplay camera · clear weather · 15:00', { exact: true }).waitFor({ timeout: 120000 });
    await page.waitForFunction(() => {
      const img = document.querySelector('.cl-dialog[open] .cl-camera-baseline img');
      return img?.complete && img.naturalWidth > 0;
    }, null, { timeout: 30000 });
    assert.ok(await dialog.locator('.cl-camera-baseline').isVisible(), id + ' baseline');
    assert.ok(await dialog.locator('canvas.cl-habitat-canvas').isVisible(), id + ' live view');
    await page.waitForTimeout(500);
    if (screenshots.has(id)) await dialog.screenshot({ path: path.join(out, id + '.png') });
    if (id === 'forest-glade') {
      await dialog.getByLabel('Scene composition').selectOption('1');
      await dialog.getByText('Locked gameplay camera · clear weather · 15:00', { exact: true }).waitFor({ timeout: 120000 });
    }
    await dialog.getByRole('button', { name: 'Return to interactive preview' }).click();
    await dialog.getByText('Desktop runtime · clear weather · authored roster', { exact: true }).waitFor({ timeout: 120000 });
    assert.equal(await dialog.locator('.cl-camera-baseline').isVisible(), false, id + ' interactive view');
    results.push({ id, comparison: true, interactivePreview: true, sha256: screenshots.has(id) ? fileHash(path.join(out, id + '.png')) : null });
    await dialog.getByRole('button', { name: 'Close' }).click();
  }
  assert.deepEqual(errors, []);
  assert.equal(studioFingerprint(), fingerprint, 'Studio inputs changed during proof');
  fs.writeFileSync(path.join(out, 'proof.json'), JSON.stringify({ source: 'Lab Studio in isolated Electron', fingerprint, results, errors }, null, 2) + '\n');
  console.log('Verified gameplay camera comparisons and interactive previews for ' + results.length + ' habitats.');
} finally {
  if (app) await app.close();
  await server.close();
}
