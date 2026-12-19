/** Capture the Studio's actual runtime comparison canvas with an isolated Electron profile. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { _electron } from 'playwright-core';
import { createServer } from 'vite';

const families = JSON.parse(fs.readFileSync('content/creatures/families.json', 'utf8'));
const entries = Object.entries(families.families).flatMap(([species, f]) =>
  Object.values(f.variants ?? {}).map((v) => ({ species, id: v.id })));
const out = path.resolve('reports/production/creature-standards');
fs.mkdirSync(out, { recursive: true });
const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'dioramates-creature-standards-'));
fs.mkdirSync(path.join(fixture, 'profile'));
fs.writeFileSync(path.join(fixture, 'package.json'), '{"main":"main.cjs"}');
fs.writeFileSync(path.join(fixture, 'main.cjs'), [
  "const { app, BrowserWindow } = require('electron');",
  "const path = require('node:path');",
  "app.setPath('userData', path.join(__dirname, 'profile'));",
  "app.whenReady().then(() => { const win = new BrowserWindow({width:1440,height:1000,webPreferences:{backgroundThrottling:false}}); win.loadURL('http://127.0.0.1:5197/#creature-standards'); });",
  "app.on('window-all-closed', () => app.quit());",
].join('\n'));
if (process.platform === 'win32') {
  const acl = spawnSync('icacls', [fixture, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q', '/L'], { windowsHide: true });
  if (acl.status !== 0) throw new Error('Could not prepare isolated Electron fixture');
}
const server = await createServer({ server: { host: '127.0.0.1', port: 5197, strictPort: true } });
await server.listen();
let app;
const errors = [], captures = [];
try {
  app = await _electron.launch({ args: [fixture, '--no-sandbox'], timeout: 60000 });
  const page = await app.firstWindow({ timeout: 60000 });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.locator('[data-creature-standards]').waitFor({ timeout: 120000 });
  const status = page.locator('[data-design-status]');
  const canvas = page.locator('[data-creature-standards] canvas');
  for (const mode of ['authored', 'standard']) {
    await page.getByLabel('Creature comparison standard').selectOption(mode);
    for (let i = 0; i < Math.ceil(entries.length / 8); i++) {
      await page.getByLabel('Creature comparison page').selectOption(String(i));
      await page.waitForFunction(() => document.querySelector('[data-design-status]')?.textContent?.startsWith('Fixed orthographic camera'), null, { timeout: 180000 });
      for (const view of ['front', 'three-quarter']) {
        await page.getByLabel('Creature comparison view').selectOption(view);
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const data = await canvas.evaluate((el) => el.toDataURL('image/png').split(',')[1]);
        const file = `${mode}-${view}-${String(i + 1).padStart(2, '0')}.png`;
        const bytes = Buffer.from(data, 'base64');
        fs.writeFileSync(path.join(out, file), bytes);
        captures.push({ file, mode, view, entries: entries.slice(i * 8, i * 8 + 8), sha256: crypto.createHash('sha256').update(bytes).digest('hex') });
      }
    }
  }
  fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify({
    runtime: 'Lab Studio shared creature rigs in isolated Electron', camera: families.design.review,
    canvas: [1024, 480], cell: [256, 240], pose: 'idle at 0', quality: 'fixed neutral lighting',
    count: entries.length, captures, errors,
  }, null, 2) + '\n');
  console.log(`Captured ${entries.length} variants, ${captures.length} views. Renderer errors: ${errors.length}`);
  if (errors.length) process.exitCode = 1;
} finally {
  if (app) await app.close();
  await server.close();
}
