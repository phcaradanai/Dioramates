/** Exercise Lab Studio in an isolated Electron window against the current Vite server. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { _electron } from 'playwright-core';
import { createServer } from 'vite';
import { fileHash, studioFingerprint } from './fingerprint.mjs';

const registry = JSON.parse(fs.readFileSync('content/registry.json', 'utf8'));
const fingerprint = studioFingerprint();
const out = path.resolve('reports/production/project-sync/studio');
fs.mkdirSync(out, { recursive: true });
const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'dioramates-lab-proof-'));
fs.mkdirSync(path.join(fixture, 'profile'));
fs.writeFileSync(path.join(fixture, 'package.json'), '{"main":"main.cjs"}');
fs.writeFileSync(path.join(fixture, 'main.cjs'), [
  "const { app, BrowserWindow } = require('electron');",
  "const path = require('node:path');",
  "app.setPath('userData', path.join(__dirname, 'profile'));",
  "app.whenReady().then(() => {",
  "  const win = new BrowserWindow({ width: 1440, height: 1000, webPreferences: { backgroundThrottling: false } });",
  "  win.loadURL('http://127.0.0.1:5189/#collection-library');",
  "});",
  "app.on('window-all-closed', () => app.quit());",
].join('\n'));
if (process.platform === 'win32') {
  const acl = spawnSync('icacls', [fixture, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q', '/L'], { windowsHide: true });
  assert.equal(acl.status, 0, 'Set integrity on disposable Studio fixture');
}
const server = await createServer({ server: { host: '127.0.0.1', port: 5189, strictPort: true } });
await server.listen();
let app;
const errors = [], results = [];
try {
  app = await _electron.launch({ args: [fixture, '--no-sandbox'], timeout: 60000 });
  const page = await app.firstWindow({ timeout: 60000 });
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.locator('.cl-category').filter({ hasText: 'Playable scenes' }).click({ timeout: 120000 });
  await page.waitForFunction((count) => document.querySelectorAll('.cl-card[data-key^="habitat:"] .cl-card-visual[data-spec-json]').length === count,
    Object.keys(registry.habitats).length, { timeout: 120000 });
  await page.waitForFunction(() => document.querySelector('.cl-status')?.textContent === '', null, { timeout: 120000 });
  for (const id of Object.keys(registry.habitats)) {
    const visual = page.locator(`.cl-card[data-key="habitat:${id}"] .cl-card-visual`);
    await visual.scrollIntoViewIfNeeded();
    await page.waitForFunction((scene) => {
      const state = document.querySelector(`.cl-card[data-key="habitat:${scene}"] .cl-card-visual`)?.getAttribute('data-preview-state');
      return state === 'loaded' || state === 'unavailable';
    }, id, { timeout: 180000 });
    assert.equal(await visual.getAttribute('data-preview-state'), 'loaded', id + ' thumbnail');
  }
  for (const id of Object.keys(registry.habitats)) {
    await page.locator(`.cl-card[data-key="habitat:${id}"]`).getByRole('button', { name: 'Inspect' }).click();
    const dialog = page.locator('.cl-dialog[open]');
    await dialog.getByText('Desktop runtime · clear weather · authored roster', { exact: true }).waitFor({ timeout: 120000 });
    await page.waitForTimeout(400);
    const canvas = dialog.locator('canvas.cl-habitat-canvas');
    assert.ok(await canvas.isVisible(), id + ' live preview');
    const composition = dialog.getByLabel('Scene composition');
    const count = await composition.count() ? await composition.locator('option').count() : 0;
    if (id === 'forest-glade' || id === 'crystal-cavern') {
      await dialog.screenshot({ path: path.join(out, id + '.png') });
    }
    const scene = JSON.parse(fs.readFileSync(path.join('content', registry.habitats[id].file), 'utf8'));
    const layouts = Object.keys(scene.compositions?.layouts ?? {}).filter((key) => key !== scene.compositions.active);
    assert.equal(count, layouts.length ? layouts.length + 1 : 0, id + ' composition options');
    for (const [index, layout] of layouts.entries()) {
      await composition.selectOption(String(index + 1));
      await dialog.getByText('Desktop runtime · clear weather · authored roster', { exact: true }).waitFor({ timeout: 120000 });
      const active = dialog.locator('.cl-facts dt').filter({ hasText: 'Active composition' }).locator('xpath=following-sibling::dd[1]');
      assert.equal(await active.textContent(), layout, id + ' selected composition facts');
      await page.waitForTimeout(200);
    }
    results.push({ id, thumbnail: true, livePreview: true, compositionOptions: count });
    await dialog.getByRole('button', { name: 'Close' }).click();
  }
  await page.getByLabel('Scene placement').selectOption('Active');
  await page.getByLabel('Art status').selectOption('provisional');
  assert.equal(await page.locator('.cl-card[data-key^="habitat:"]').count(), Object.keys(registry.habitats).length,
    'Active provisional scene filters');
  await page.getByLabel('Scene placement').selectOption('');
  await page.getByLabel('Art status').selectOption('');
  for (const [category, key, search] of [
    ['Vegetation', 'object:hybrid_tree_birch', 'hybrid_tree_birch'],
    ['Vegetation', 'tree-group:all', 'tree-group-all'],
    ['Tiles', 'tile:meadow', 'meadow'],
    ['Creatures', 'creature:CUR-001', 'CUR-001'],
  ]) {
    const tab = page.locator('.cl-category').filter({ hasText: category });
    assert.equal(await tab.count(), 1, category + ' tab');
    await tab.click();
    await page.getByLabel('Search inventory').fill(search);
    const card = page.locator(`.cl-card[data-key="${key}"]`);
    await card.waitFor({ timeout: 120000 });
    await card.getByRole('button', { name: 'Inspect' }).click();
    const inspector = page.locator('.cl-dialog[open]');
    await inspector.getByRole('button', { name: 'Fit', exact: true }).waitFor({ timeout: 180000 });
    await inspector.locator('canvas').first().waitFor({ state: 'visible', timeout: 120000 });
    results.push({ id: key, inspectorOpened: true });
    await page.locator('.cl-dialog[open]').getByRole('button', { name: 'Close' }).click();
  }
  assert.deepEqual(errors, [], 'Studio renderer errors');
  assert.equal(studioFingerprint(), fingerprint, 'Studio inputs changed during proof');
  const screenshots = ['forest-glade.png', 'crystal-cavern.png'].map((file) => ({ file, sha256: fileHash(path.join(out, file)) }));
  fs.writeFileSync(path.join(out, 'proof.json'), JSON.stringify({ source: 'Lab Studio in isolated Electron', fingerprint, results, screenshots, errors }, null, 2) + '\n');
  console.log('Verified ' + results.length + ' Studio previews.');
} finally {
  if (app) await app.close();
  await server.close();
}
