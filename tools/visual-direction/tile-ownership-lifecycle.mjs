/** Exercise gacha, placement, movement, replacement and removal in the actual desktop PocketWorld. */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { _electron } from 'playwright-core';
import { createServer } from 'vite';
import { GACHA_SCHEMA_VERSION } from '../../src/core/gacha.ts';
import { newSave } from '../../src/core/economy.ts';

const out = path.resolve('reports/production/tile-ownership/lifecycle');
fs.mkdirSync(out, { recursive: true });
const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'dioramates-lifecycle-'));
fs.mkdirSync(path.join(fixture, 'profile'));
fs.writeFileSync(path.join(fixture, 'package.json'), '{"main":"main.cjs"}');
fs.writeFileSync(path.join(fixture, 'main.cjs'), [
  "const {app,BrowserWindow}=require('electron');",
  "const path=require('node:path');app.setPath('userData',path.join(__dirname,'profile'));",
  "app.whenReady().then(()=>{const w=new BrowserWindow({width:640,height:600,useContentSize:true,show:false,webPreferences:{backgroundThrottling:false}});w.loadURL('http://127.0.0.1:5199/desktop.html?scene=forest-glade')});",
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
  const save = newSave(0); save.onboarding = 'done'; save.settings.sound = false;
  await page.addInitScript(({ save }) => {
    localStorage.setItem('pb.desktop.save', JSON.stringify(save));
    localStorage.setItem('pb.desktop.settings', JSON.stringify({ language: 'en-US', performance: { graphicsQuality: 'medium', adaptiveGraphics: false } }));
  }, { save });
  await page.goto('http://127.0.0.1:5199/desktop.html?scene=forest-glade');
  await page.waitForFunction(() => window.pb?.world?.content?.scene?.meta?.id === 'forest-glade' && window.pb.world.resolvedTiles.length > 0, null, { timeout: 120000 });
  const entry = (id, kind) => ({ id, rarity: 'common', approval: { status: 'approved', registry: 'approved/test-fixture.jsonl' }, grant: { kind, defId: id } });
  const policy = { schemaVersion: GACHA_SCHEMA_VERSION, rarities: ['common', 'uncommon', 'rare', 'epic', 'legendary'],
    stardust: { duplicateReturns: { common: 1, uncommon: 2, rare: 4, epic: 10, legendary: 25 }, exchangeCosts: { common: 10, uncommon: 20, rare: 40, epic: 100, legendary: 250 } },
    historyLimit: 100, machines: { style: { kind: 'style', dewCost: 25, weights: { common: 1 }, newFirst: true, counterScope: 'machine' } } };
  const catalog = { schemaVersion: 1, machines: { style: { pools: { default: { onSale: true, entries: [
    entry('forest_clearing', 'tile'), entry('park_lawn', 'tile'), entry('flower_white', 'object'),
  ] } } } } };
  await page.evaluate(async ({ policy, catalog }) => {
    const { GamePlayer } = await import('/src/world/player.ts');
    const { Rng } = await import('/src/core/rng.ts');
    const w = window.pb.world;
    w.ledger.state.points = 1000;
    const player = new GamePlayer({ world: w, rng: new Rng(11), now: () => 5000, gacha: { policy, catalog } });
    for (let i = 0; i < 3; i++) if (!player.gacha.draw('style', 'default', 'qa-' + i).ok) throw Error('draw failed');
    const tiles = w.ledger.state.collection.tiles.filter((t) => !t.starter);
    const object = w.ledger.state.collection.objects.find((o) => o.defId === 'flower_white');
    if (tiles.length !== 2 || !object || !player.buy('capacity:1').ok) throw Error('acquisition failed');
    window.__lifecycle = { player, a: tiles[0].id, b: tiles[1].id, object: object.id };
  }, { policy, catalog });

  for (const stage of ['acquired', 'placed', 'moved', 'replaced', 'restored', 'removed', 'detached']) {
    const result = await page.evaluate((stage) => {
      const w = window.pb.world, q = window.__lifecycle, p = q.player;
      const must = (r, label) => { if (!r.ok) throw Error(label + ' rejected ' + JSON.stringify(r)); };
      const place = (id, exclude) => {
        for (const cell of p.placementCells(id)) {
          if (exclude && cell.col === exclude.col && cell.row === exclude.row) continue;
          if (p.placeTile(id, cell.col, cell.row).ok) return cell;
        }
        throw Error('No valid tile placement');
      };
      if (stage === 'placed') {
        q.first = place(q.a);
        must(p.placeObject(q.object, q.a + ':c'), 'decoration');
      } else if (stage === 'moved') {
        must(p.pickUpTile(q.a), 'pick up'); q.second = place(q.a, q.first);
      } else if (stage === 'replaced') must(p.replaceTile(q.a, q.b), 'replace');
      else if (stage === 'restored') must(p.replaceTile(q.b, q.a), 'restore');
      else if (stage === 'removed') must(p.removeTile(q.a), 'remove');
      else if (stage === 'detached') must(p.placeObject(q.object, null), 'detach');
      const object = w.ledger.state.collection.objects.find((o) => o.id === q.object);
      const tile = w.resolvedTiles.find((t) => t.id === q.a);
      const slots = w.slots.filter((s) => s.tileId === q.a && s.slotId === 'c' && s.fill.object === 'flower_patch');
      if (stage === 'placed' || stage === 'moved' || stage === 'restored') {
        if (!tile || slots.length !== 1 || object.placedAt !== q.a + ':c') throw Error('tile attachment missing');
      } else if (slots.length || tile) throw Error('parked tile still rendered');
      if (stage === 'detached' ? object.placedAt !== null : stage !== 'acquired' && object.placedAt !== q.a + ':c') throw Error('ownership lost');
      w.clock.paused = true; w.clock.hour = 15; w.setWeatherPreview('clear', 0);
      w.resize(640, 600); w.worldCamera.focusWorld(true);
      for (let i = 0; i < 6; i++) { w.update(1 / 60); w.render(); }
      return { canvas: w.capture(), tile: tile?.id ?? null, object: object.id, placedAt: object.placedAt, renderedSlots: slots.length,
        position: tile ? tile.origin : null, objectPosition: slots[0]?.pos ?? null };
    }, stage);
    const png = Buffer.from(result.canvas.split(',')[1], 'base64');
    const file = stage + '.png'; fs.writeFileSync(path.join(out, file), png);
    const { canvas: _canvas, ...facts } = result;
    rows.push({ stage, ...facts, file, sha256: crypto.createHash('sha256').update(png).digest('hex') });
    console.log('Lifecycle', stage);
  }
  assert.deepEqual(errors, []);
  fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify({ source: 'Actual desktop PocketWorld, isolated Electron, synthetic gacha catalog', rows, errors }, null, 2) + '\n');
} finally {
  if (app) await app.close();
  await server.close();
}
