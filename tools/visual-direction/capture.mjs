/** Capture matched gameplay-camera views in the desktop renderer, hosted in isolated Electron. */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _electron } from 'playwright-core';
import { createServer } from 'vite';
import { newSave } from '../../src/core/economy.ts';
import { variantRarity } from '../../src/core/families.ts';
import { CAMERA_PROOF_HOUR } from '../../src/studio/collection/cameraProof.ts';

const stage = process.argv[2];
assert.ok(['before', 'after'].includes(stage), 'Use before or after');
const desktop = JSON.parse(fs.readFileSync('content/desktop.json', 'utf8'));
const preset = process.env.PB_CAMERA_PRESET ?? 'standard';
const size = desktop.window.presets.find((p) => p.id === preset)?.size ?? [desktop.window.width, desktop.window.height];
const [width, height] = size;
const registry = JSON.parse(fs.readFileSync('content/registry.json', 'utf8'));
const sourceCommit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const sceneWorkingTreeModified = !!execFileSync('git', ['status', '--porcelain', '--', 'content/scenes'], { encoding: 'utf8' }).trim();
const sceneHash = (id) => crypto.createHash('sha256').update(JSON.stringify(JSON.parse(
  fs.readFileSync(path.join('content', registry.habitats[id].file), 'utf8')))).digest('hex');
const ids = process.argv[3] ? process.argv[3].split(',') : Object.keys(registry.habitats);
for (const id of ids) assert.ok(registry.habitats[id], 'Unknown habitat ' + id);
const families = JSON.parse(fs.readFileSync('content/creatures/families.json', 'utf8'));
const creature = JSON.parse(fs.readFileSync('content/creatures/curlet.json', 'utf8'));
const saves = {};
for (const id of ids) {
  const scene = JSON.parse(fs.readFileSync(path.join('content', registry.habitats[id].file), 'utf8'));
  const save = newSave(0);
  save.onboarding = 'done';
  save.settings.sound = false;
  save.creatures = scene.creatures.map((c) => ({ ...c, active: true, rarity: variantRarity({ families, creature }, c.species, c.variant) }));
  saves[id] = save;
}

const out = path.resolve(process.env.PB_CAMERA_OUTPUT ?? 'reports/production/habitat-function', preset === 'standard' ? stage : stage + '-' + preset);
fs.mkdirSync(out, { recursive: true });
const baseline = stage === 'after' ? JSON.parse(fs.readFileSync(path.join(path.dirname(out), preset === 'standard' ? 'before' : 'before-' + preset, 'manifest.json'), 'utf8')) : null;
const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'dioramates-camera-proof-'));
fs.writeFileSync(path.join(fixture, 'package.json'), '{"main":"main.cjs"}');
fs.writeFileSync(path.join(fixture, 'main.cjs'), [
  "const {app, BrowserWindow} = require('electron');",
  "const path = require('node:path');",
  "app.setPath('userData', path.join(__dirname, 'profile'));",
  "app.whenReady().then(() => {",
  `  const win = new BrowserWindow({width: ${width}, height: ${height}, useContentSize: true, show: false, webPreferences: {backgroundThrottling: false}});`,
  "  win.loadURL('http://127.0.0.1:5197/desktop.html');",
  "});",
  "app.on('window-all-closed', () => app.quit());",
].join('\n'));
fs.mkdirSync(path.join(fixture, 'profile'));
if (process.platform === 'win32') {
  const { spawnSync } = await import('node:child_process');
  const acl = spawnSync('icacls', [fixture, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q', '/L'], { windowsHide: true });
  assert.equal(acl.status, 0, 'Set integrity on disposable fixture');
}
const server = await createServer({ server: { host: '127.0.0.1', port: 5197, strictPort: true } });
let app;
const errors = [];
const rows = [];
try {
  await server.listen();
  app = await _electron.launch({ args: [fixture, '--no-sandbox'], timeout: 60000 });
  const page = await app.firstWindow({ timeout: 60000 });
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.addInitScript(({ saves }) => {
    const id = new URLSearchParams(location.search).get('scene');
    if (saves[id]) localStorage.setItem('pb.desktop.save', JSON.stringify(saves[id]));
    localStorage.setItem('pb.desktop.settings', JSON.stringify({ language: 'en-US', performance: { graphicsQuality: 'medium', adaptiveGraphics: false, focusedFps: 30, unfocusedFps: 30 } }));
  }, { saves });
  for (const id of ids) {
    const frame = baseline?.rows.find((row) => row.scene === id)?.camera;
    if (stage === 'after') assert.ok(frame?.target && frame.viewHeight, id + ' missing baseline framing');
    await page.goto('http://127.0.0.1:5197/desktop.html?scene=' + id, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction((id) => window.pb?.world?.content?.scene?.meta?.id === id && window.pb.world.resolvedTiles.length > 0, id, { timeout: 120000 });
    const result = await page.evaluate(({ width, height, hour, frame }) => {
      const world = window.pb.world;
      world.clock.paused = true;
      world.clock.hour = hour;
      world.setWeatherPreview('clear', 0);
      world.resize(width, height);
      world.worldCamera.focusWorld(true);
      if (frame) {
        const camera = world.worldCamera;
        camera.target.set(...frame.target);
        camera.desiredTarget.set(...frame.target);
        camera.viewHeight = camera.desiredViewHeight = frame.viewHeight;
        camera.step(0);
      }
      for (let i = 0; i < 6; i++) world.update(1 / 60);
      const canvas = world.capture();
      return { canvas, scene: world.content.scene.meta.id, tiles: world.resolvedTiles.length, objects: world.slots.length,
        creatures: world.agents.length, camera: { yaw: world.worldCamera.yawDeg, pitch: world.worldCamera.pitchDeg, zoom: world.camera.zoom,
          position: world.camera.position.toArray(), target: world.worldCamera.target.toArray(), viewHeight: world.worldCamera.viewHeight }, viewport: [world.canvas.width, world.canvas.height] };
    }, { width, height, hour: CAMERA_PROOF_HOUR, frame });
    const { canvas, ...facts } = result;
    const png = Buffer.from(canvas.split(',')[1], 'base64');
    assert.ok(png.length > 1024, id + ' empty capture');
    fs.writeFileSync(path.join(out, id + '.png'), png);
    rows.push({ ...facts, sceneContentSha256: sceneHash(id), sha256: crypto.createHash('sha256').update(png).digest('hex') });
    console.log(stage, id, png.length, 'bytes');
  }
  assert.deepEqual(errors, [], 'Renderer errors');
  fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify({ source: 'Desktop PocketWorld in Electron, locked camera, clear, 15:00', sourceCommit, sceneWorkingTreeModified, viewport: size, rows, errors }, null, 2) + '\n');
} finally {
  if (app) await app.close();
  await server.close();
}
