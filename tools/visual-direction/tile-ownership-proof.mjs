/** Capture matched tile close-ups in the shared desktop PocketWorld. */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { _electron } from 'playwright-core';
import { createServer } from 'vite';
import { newSave } from '../../src/core/economy.ts';

const root = path.resolve('reports/production/tile-ownership');
const changes = JSON.parse(fs.readFileSync(path.join(root, 'changes.json'), 'utf8'));
const review = JSON.parse(fs.readFileSync(path.join(root, 'audit.json'), 'utf8')).humanReview;
const out = path.join(root, 'tiles');
fs.mkdirSync(out, { recursive: true });
const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'dioramates-tile-proof-'));
fs.mkdirSync(path.join(fixture, 'profile'));
fs.writeFileSync(path.join(fixture, 'package.json'), '{"main":"main.cjs"}');
fs.writeFileSync(path.join(fixture, 'main.cjs'), [
  "const {app,BrowserWindow}=require('electron');",
  "const path=require('node:path');",
  "app.setPath('userData',path.join(__dirname,'profile'));",
  "app.whenReady().then(()=>{const w=new BrowserWindow({width:640,height:600,useContentSize:true,show:false,webPreferences:{backgroundThrottling:false}});w.loadURL('http://127.0.0.1:5199/desktop.html')});",
  "app.on('window-all-closed',()=>app.quit());",
].join('\n'));
if (process.platform === 'win32') assert.equal(spawnSync('icacls', [fixture, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q', '/L'], { windowsHide: true }).status, 0);
const server = await createServer({ server: { host: '127.0.0.1', port: 5199, strictPort: true } });
await server.listen();
let app;
const rows = [], errors = [];
try {
  app = await _electron.launch({ args: [fixture, '--no-sandbox'], timeout: 60000 });
  const page = await app.firstWindow({ timeout: 60000 });
  page.on('pageerror', (error) => errors.push(String(error)));
  const save = newSave(0);
  save.onboarding = 'done';
  save.settings.sound = false;
  await page.addInitScript(({ save }) => {
    localStorage.setItem('pb.desktop.save', JSON.stringify(save));
    localStorage.setItem('pb.desktop.settings', JSON.stringify({ language: 'en-US', performance: { graphicsQuality: 'medium', adaptiveGraphics: false } }));
  }, { save });
  for (const change of [...changes, ...review]) {
    await page.goto('http://127.0.0.1:5199/desktop.html?scene=' + change.scene, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction((id) => window.pb?.world?.content?.scene?.meta?.id === id && window.pb.world.resolvedTiles.length > 0, change.scene, { timeout: 120000 });
    for (const stage of change.before ? ['before', 'after'] : ['review']) {
      const result = await page.evaluate(({ change, stage }) => {
        const w = window.pb.world;
        w.clock.paused = true;
        w.clock.hour = 15;
        w.setWeatherPreview('clear', 0);
        const content = w.content;
        window.__tileProofScene ??= structuredClone(content.scene);
        const scene = structuredClone(window.__tileProofScene);
        const tile = scene.tiles.find((t) => t.id === change.tile);
        const fill = tile.slots[change.slot];
        const transform = change[stage];
        if (transform) {
          if (transform.rot === null) delete fill.rot;
          else fill.rot = transform.rot;
          if (transform.offset === null) delete fill.offset;
          else fill.offset = transform.offset;
        }
        scene.tiles = [tile];
        scene.creatures = [];
        w.setContent({ ...content, scene }, ['scene']);
        w.agentGroup.visible = false;
        w.scatter.group.visible = false;
        w.resize(640, 600);
        const camera = w.worldCamera;
        const size = content.standards.tile.size;
        camera.target.set(tile.x * size, tile.level * content.standards.tile.levelHeight, tile.z * size);
        camera.desiredTarget.copy(camera.target);
        camera.viewHeight = camera.desiredViewHeight = 5.3;
        camera.step(0);
        for (let i = 0; i < 6; i++) { w.update(1 / 60); w.render(); }
        return { canvas: w.capture(), yaw: camera.yawDeg, pitch: camera.pitchDeg, target: camera.target.toArray(), viewHeight: camera.viewHeight, tile: tile.id };
      }, { change, stage });
      const png = Buffer.from(result.canvas.split(',')[1], 'base64');
      assert.ok(png.length > 1024);
      const name = change.scene + '-' + stage + '.png';
      fs.writeFileSync(path.join(out, name), png);
      const { canvas: _canvas, ...camera } = result;
      rows.push({ scene: change.scene, slot: change.slot, stage, file: name, camera, sha256: crypto.createHash('sha256').update(png).digest('hex') });
    }
    console.log('Captured tile', change.scene);
  }
  assert.deepEqual(errors, []);
  fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify({ source: 'Desktop PocketWorld in isolated Electron, individual tile close-ups, locked angle, clear 15:00', rows, errors }, null, 2) + '\n');
} finally {
  if (app) await app.close();
  await server.close();
}
