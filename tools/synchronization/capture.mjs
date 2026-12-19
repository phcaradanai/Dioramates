/** Capture the built desktop runtime in an isolated, disposable QA profile. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { _electron } from 'playwright-core';
import sharp from 'sharp';
import { newSave } from '../../src/core/economy.ts';
import { variantRarity } from '../../src/core/families.ts';
import { runtimeFingerprint } from './fingerprint.mjs';

const registry = JSON.parse(fs.readFileSync('content/registry.json', 'utf8'));
const fingerprint = runtimeFingerprint();
const creatureContent = {
  families: JSON.parse(fs.readFileSync('content/creatures/families.json', 'utf8')),
  creature: JSON.parse(fs.readFileSync('content/creatures/curlet.json', 'utf8')),
};
const requested = process.argv[2];
const ids = requested ? [requested] : Object.keys(registry.habitats);
for (const id of ids) assert.ok(Object.hasOwn(registry.habitats, id), 'Unknown scene ' + id);
const out = path.resolve('reports/production/project-sync/runtime');
fs.mkdirSync(out, { recursive: true });
const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'dioramates-sync-qa-'));
const runtime = path.join(fixture, 'app');
fs.mkdirSync(runtime);
for (const name of ['electron', 'content', 'locales', 'package.json']) fs.cpSync(name, path.join(runtime, name), { recursive: true });
fs.symlinkSync(path.resolve('dist'), path.join(runtime, 'dist'), 'junction');
const profileRoot = path.join(fixture, 'profiles');
fs.mkdirSync(profileRoot);
if (process.platform === 'win32') {
  const acl = spawnSync('icacls', [fixture, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q', '/L'], { windowsHide: true });
  assert.equal(acl.status, 0, 'Set integrity level on disposable QA fixture');
}
const rows = [];
const errors = [];
for (const id of ids) {
  const profile = path.join(profileRoot, id);
  fs.mkdirSync(profile);
  const scene = JSON.parse(fs.readFileSync(path.join('content', registry.habitats[id].file), 'utf8'));
  const save = newSave(Date.now());
  save.onboarding = 'done';
  save.settings.sound = false;
  save.creatures = scene.creatures.map((creature) => ({
    ...creature, active: true, rarity: variantRarity(creatureContent, creature.species, creature.variant),
  }));
  fs.writeFileSync(path.join(profile, 'save.json'), JSON.stringify(save));
  fs.writeFileSync(path.join(profile, 'settings.json'), JSON.stringify({
    windowPreset: 'max', language: 'en-US',
    performance: { graphicsQuality: 'medium', adaptiveGraphics: false, focusedFps: 30, unfocusedFps: 30 },
  }));
  const app = await _electron.launch({
    args: ['.', '--no-sandbox', '--scene=' + id, '--user-data-dir=' + profile], cwd: runtime,
    env: { ...process.env, PB_USER_DATA: profile }, timeout: 60000,
  });
  try {
  const page = await app.firstWindow({ timeout: 60000 });
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    await page.waitForFunction(({ id, count }) => window.pb?.world?.content?.scene?.meta?.id === id && window.pb.world.resolvedTiles.length > 0 && window.pb.world.agents.length === count, { id, count: scene.creatures.length }, { timeout: 90000 });
    const result = await page.evaluate(async () => {
      const world = window.pb.world;
      world.clock.paused = true;
      world.setWeatherPreview('clear', 0);
      world.worldCamera.focusWorld(true);
      document.querySelector('#pb-ui')?.setAttribute('hidden', '');
      for (let i = 0; i < 6; i++) { world.update(1 / 60); world.render(); }
      const canvas = world.capture();
      return { canvas, scene: world.content.scene.meta.id, tiles: world.resolvedTiles.length,
        objects: world.slots.length, creatures: world.agents.length, composition: world.content.scene.compositions?.active ?? null,
        camera: { position: world.camera.position.toArray(), zoom: world.camera.zoom }, viewport: [world.canvas.width, world.canvas.height],
        renderer: { calls: world.renderer.info.render.calls, triangles: world.renderer.info.render.triangles } };
    });
    assert.equal(result.scene, id);
    const { canvas, ...facts } = result;
    const png = Buffer.from(canvas.split(',')[1], 'base64');
    assert.ok(png.length > 1024, id + ': empty capture');
    const image = await sharp(png).flatten({ background: '#272a31' }).png().toBuffer();
    const thumbnail = await sharp(image).resize(320, 220, { fit: 'contain', background: '#272a31' }).png().toBuffer();
    fs.writeFileSync(path.join(out, id + '.png'), image);
    fs.writeFileSync(path.join(out, id + '.thumb.png'), thumbnail);
    rows.push({ ...facts, sha256: crypto.createHash('sha256').update(image).digest('hex'),
      thumbnailSha256: crypto.createHash('sha256').update(thumbnail).digest('hex') });
    console.log(id, facts.tiles, 'tiles', facts.objects, 'objects');
  } finally { await app.close(); }
}
assert.deepEqual(errors, [], 'Runtime console errors');
assert.equal(runtimeFingerprint(), fingerprint, 'Runtime inputs changed during capture');
fs.writeFileSync(path.join(out, requested ? 'capture-' + requested + '.json' : 'capture.json'),
  JSON.stringify({ source: 'Built Electron desktop, clear weather, isolated QA profile with authored roster, fitted camera', fingerprint, rows, errors }, null, 2) + '\n');
