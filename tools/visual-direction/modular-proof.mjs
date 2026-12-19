/** Inspect reusable landmark tiles through the gameplay camera in isolation and together. */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { _electron } from 'playwright-core';
import { createServer } from 'vite';
import sharp from 'sharp';

const out = path.resolve('reports/production/habitat-camera/modular');
fs.mkdirSync(out, { recursive: true });
const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'dioramates-modular-proof-'));
fs.mkdirSync(path.join(fixture, 'profile'));
fs.writeFileSync(path.join(fixture, 'package.json'), '{"main":"main.cjs"}');
fs.writeFileSync(path.join(fixture, 'main.cjs'), [
  "const {app,BrowserWindow}=require('electron'); const path=require('node:path');",
  "app.setPath('userData',path.join(__dirname,'profile'));",
  "app.whenReady().then(()=>{const w=new BrowserWindow({width:460,height:430,show:false,webPreferences:{backgroundThrottling:false}});w.loadURL('http://127.0.0.1:5196/desktop.html?scene=forgotten-hollow');});",
  "app.on('window-all-closed',()=>app.quit());",
].join('\n'));
if (process.platform === 'win32') assert.equal(spawnSync('icacls', [fixture, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q', '/L'], { windowsHide: true }).status, 0);
const server = await createServer({ server: { host: '127.0.0.1', port: 5196, strictPort: true } });
await server.listen();
let app;
try {
  app = await _electron.launch({ args: [fixture, '--no-sandbox'], timeout: 60000 });
  const page = await app.firstWindow();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.waitForFunction(() => window.pb?.world?.content?.scene?.meta?.id === 'forgotten-hollow', null, { timeout: 120000 });
  const frames = await page.evaluate(async () => {
    const world = window.pb.world, base = world.content;
    const ember = await (await fetch('/content/scenes/ember-valley.json')).json();
    const choices = [
      ['hush_ruined_gate', base.scene], ['hush_old_watch_tree', base.scene],
      ['hush_witchs_cottage', base.scene], ['forge_cinder_tree', ember],
    ].map(([id, scene]) => { const tile = scene.tiles.find((t) => t.id === id); if (!tile) throw Error(id); return tile; });
    const { preloadPropModels } = await import('/src/render/propModels.ts');
    await preloadPropModels({ ...base, scene: { ...base.scene, tiles: choices } });
    world.clock.paused = true; world.clock.hour = 15; world.setWeatherPreview('clear', 0);
    world.agents.forEach((agent) => { agent.rig.root.visible = false; });
    const render = (tiles) => {
      world.setContent({ ...base, scene: { ...base.scene, tiles, creatures: [] } }, ['scene']);
      world.resize(460, 430); world.worldCamera.focusWorld(true);
      for (let i = 0; i < 4; i++) world.update(1 / 60);
      return { image: world.capture(), tiles: world.resolvedTiles.length, slots: world.slots.length, components: world.nav.components().length };
    };
    const out = [];
    for (const tile of choices) for (let turn = 0; turn < 4; turn++)
      out.push({ name: tile.id + '-' + turn * 90, ...render([{ ...tile, x: 0, z: 0, rot: (tile.rot + turn) % 4 }]) });
    const layouts = [
      [[2, 0, 0, 0], [1, 1, 0, 0], [3, 0, 1, 0], [0, 1, 1, 0]],
      [[2, 0, 0, 0], [3, 1, 0, 2], [1, 0, 1, 2], [0, 1, 1, 0]],
    ];
    for (let turn = 0; turn < layouts.length; turn++) {
      const tiles = layouts[turn].map(([index, x, z, rotation]) => ({ ...choices[index], x, z, rot: (choices[index].rot + rotation) % 4 }));
      out.push({ name: 'mixed-' + turn, ...render(tiles) });
    }
    return out;
  });
  const rows = [];
  for (const frame of frames) {
    const { image, ...facts } = frame;
    const png = Buffer.from(image.split(',')[1], 'base64');
    assert.ok(png.length > 1024 && facts.slots > 0 && facts.tiles > 0 && facts.components > 0, facts.name);
    fs.writeFileSync(path.join(out, facts.name + '.png'), png);
    rows.push({ ...facts, sha256: crypto.createHash('sha256').update(png).digest('hex') });
  }
  assert.deepEqual(errors, []);
  fs.writeFileSync(path.join(out, 'proof.json'), JSON.stringify({ source: 'Shared desktop PocketWorld, isolated tile rotations and two mixed layouts', rows, errors }, null, 2) + '\n');
  const layers = [];
  for (const [i, row] of rows.entries()) {
    const x = i % 4 * 245, y = Math.floor(i / 4) * 250;
    const pic = await sharp(path.join(out, row.name + '.png')).resize(240, 224).flatten({ background: '#252830' }).png().toBuffer();
    const label = Buffer.from(`<svg width="245" height="26"><text x="5" y="17" fill="white" font-family="Arial" font-size="12">${row.name}</text></svg>`);
    layers.push({ input: pic, left: x + 2, top: y }, { input: label, left: x, top: y + 224 });
  }
  await sharp({ create: { width: 980, height: Math.ceil(rows.length / 4) * 250, channels: 3, background: '#252830' } }).composite(layers).png().toFile(path.join(out, 'sheet.png'));
  console.log('Captured ' + rows.length + ' modular views.');
} finally {
  if (app) await app.close();
  await server.close();
}
