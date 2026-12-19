/** Inspect authored model faces at the locked gameplay angle using the shared desktop world. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { _electron } from 'playwright-core';
import { createServer } from 'vite';
import sharp from 'sharp';

const treesOnly = process.argv.includes('--trees');
const samples = treesOnly ? (() => {
  const registry = JSON.parse(fs.readFileSync('content/registry.json'));
  const objects = JSON.parse(fs.readFileSync('content/objects.json')).objects;
  const result = {};
  for (const [id, entry] of Object.entries(registry.habitats)) {
    const scene = JSON.parse(fs.readFileSync('content/' + entry.file));
    for (const tile of scene.tiles) for (const fill of Object.values(tile.slots))
      if (objects[fill.object]?.category === 'tree' && !result[fill.object]) result[fill.object] = id;
  }
  return result;
})() : {
  hybrid_tree_hollow: 'forgotten-hollow', hybrid_tree_molten: 'ember-valley',
  cozy_tea_hut: 'forgotten-hollow', garland_arch: 'forgotten-hollow',
  woodland_waterfall: 'ember-valley', frost_crystal_cliff: 'ember-valley',
  hollow_log_retreat: 'autumn-hollow', sun_sun_temple: 'sunbloom-desert',
  frost_alpine_cottage: 'frostveil-village', sakura_pavilion: 'sakura-retreat',
  palm_house: 'clockwork-botanical-garden',
};
const angles = treesOnly ? [0, 45, 90, 180] : [-135, -90, -45, 0, 45, 90, 135, 180, 225];
const out = path.resolve('reports/production/habitat-camera', treesOnly ? 'tree-orientations' : 'orientations');
fs.mkdirSync(out, { recursive: true });
const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'dioramates-orientation-'));
fs.mkdirSync(path.join(fixture, 'profile'));
fs.writeFileSync(path.join(fixture, 'package.json'), '{"main":"main.cjs"}');
fs.writeFileSync(path.join(fixture, 'main.cjs'), [
  "const {app,BrowserWindow}=require('electron'); const path=require('node:path');",
  "app.setPath('userData',path.join(__dirname,'profile'));",
  "app.whenReady().then(()=>{const w=new BrowserWindow({width:460,height:430,show:false,webPreferences:{backgroundThrottling:false}});w.loadURL('http://127.0.0.1:5198/desktop.html');});",
  "app.on('window-all-closed',()=>app.quit());",
].join('\n'));
if (process.platform === 'win32') assert.equal(spawnSync('icacls', [fixture, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q', '/L'], { windowsHide: true }).status, 0);
const server = await createServer({ server: { host: '127.0.0.1', port: 5198, strictPort: true } });
let app;
try {
  await server.listen();
  app = await _electron.launch({ args: [fixture, '--no-sandbox'], timeout: 60000 });
  const page = await app.firstWindow();
  for (const [object, scene] of Object.entries(samples)) {
    await page.goto('http://127.0.0.1:5198/desktop.html?scene=' + scene, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction((id) => window.pb?.world?.content?.scene?.meta?.id === id, scene, { timeout: 120000 });
    const frames = await page.evaluate(({ object, angles }) => {
      const w = window.pb.world, base = w.content;
      const tile = base.scene.tiles.find((t) => Object.values(t.slots).some((f) => f.object === object));
      if (!tile) throw Error('Missing ' + object);
      const fill = Object.values(tile.slots).find((f) => f.object === object);
      w.clock.paused = true; w.clock.hour = 15; w.setWeatherPreview('clear', 0);
      w.agents.forEach((a) => { a.rig.root.visible = false; });
      return angles.map((rot) => {
        const scene = { ...base.scene, tiles: [{ id: 'study', nameKey: tile.nameKey, type: 'meadow', x: 0, z: 0, rot: 0, level: 0, slots: { c: { ...fill, rot, offset: [0, 0] } } }], creatures: [] };
        w.setContent({ ...base, scene }, ['scene']);
        w.resize(460, 430); w.worldCamera.focusWorld(true);
        for (let i = 0; i < 3; i++) w.update(1 / 60);
        return w.capture();
      });
    }, { object, angles });
    const layers = [];
    for (const [i, frame] of frames.entries()) {
      const cols = treesOnly ? 2 : 3;
      const x = i % cols * 310, y = Math.floor(i / cols) * 309;
      const img = await sharp(Buffer.from(frame.split(',')[1], 'base64')).resize(300, 280).flatten({ background: '#252830' }).png().toBuffer();
      const label = Buffer.from('<svg width="310" height="29"><text x="8" y="19" font-family="Arial" font-size="15" fill="white">' + angles[i] + '°</text></svg>');
      layers.push({ input: img, left: x + 5, top: y }, { input: label, left: x, top: y + 280 });
    }
    await sharp({ create: { width: treesOnly ? 620 : 930, height: treesOnly ? 618 : 927, channels: 3, background: '#252830' } }).composite(layers).png().toFile(path.join(out, object + '.png'));
    console.log(object);
  }
} finally {
  if (app) await app.close();
  await server.close();
}
