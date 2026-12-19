/** Matched surface comparisons in the real desktop renderer. Run after npm run build. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _electron } from 'playwright-core';
import sharp from 'sharp';
import { HABITAT_SCENES } from '../../src/core/content.ts';
import { newSave } from '../../src/core/economy.ts';

const phase = process.argv[2];
const out = path.resolve(process.env.DIORAMATES_SURFACE_REPORT_ROOT ?? 'reports/screenshots/natural-surfaces');
const scenarios = [...Object.keys(HABITAT_SCENES), 'connected'];
if (phase === 'compare') {
  const reports = ['before', 'after'].map((kind) => JSON.parse(fs.readFileSync(path.join(out, kind, 'result.json'), 'utf8')));
  const comparison = [];
  const panels = [];
  for (const [i, scenario] of scenarios.entries()) {
    const a = reports[0].find((entry) => entry.habitat === scenario);
    const b = reports[1].find((entry) => entry.habitat === scenario);
    for (const key of ['viewport', 'camera', 'tiles', 'terrain']) assert.deepEqual(b[key], a[key], `${scenario} ${key} changed`);
    const inputs = ['before', 'after'].map((kind) => path.join(out, kind, `${scenario}.png`));
    const [before, after] = await Promise.all(inputs.map((file) => sharp(file).ensureAlpha().raw().toBuffer()));
    let visible = 0, changed = 0;
    for (let p = 0; p < before.length; p += 4) {
      if (before[p + 3] < 240 || after[p + 3] < 240) continue;
      visible++;
      if (Math.max(...[0, 1, 2].map((channel) => Math.abs(before[p + channel] - after[p + channel]))) >= 8) changed++;
    }
    assert.ok(changed > 500, `${scenario} expected visible surface changes`);
    comparison.push({
      habitat: scenario, width: a.viewport[0], height: a.viewport[1], tiles: a.tiles.length,
      terrainMeshes: a.terrain.meshes, terrainTriangles: a.terrain.triangles, changedPixels: changed, sharedOpaquePixels: visible,
      before: { renderer: a.renderer, sample: a.sample, bakeMs: a.bakeMs },
      after: { renderer: b.renderer, sample: b.sample, bakeMs: b.bakeMs, capMaterials: b.capMaterials },
    });
    const y = i * 386;
    const title = scenario.replace(/-/g, ' ').replace(/(^| )\w/g, (x) => x.toUpperCase());
    const label = Buffer.from(`<svg width="1000" height="42"><g fill="#eae7d7" font-family="sans-serif"><text x="24" y="27" font-size="19" font-weight="bold">${title}</text><text x="432" y="27" font-size="14">Before</text><text x="932" y="27" font-size="14">After</text></g></svg>`);
    panels.push({ input: label, top: y + 5, left: 0 });
    for (const [j, file] of inputs.entries()) {
      const input = await sharp(file).resize(480, 336, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
      panels.push({ input, top: y + 46, left: 10 + j * 500 });
    }
  }
  await sharp({ create: { width: 1000, height: scenarios.length * 386, channels: 3, background: '#2d3531' } })
    .composite(panels).jpeg({ quality: 89 }).toFile(path.join(out, 'comparison.jpg'));
  fs.writeFileSync(path.join(out, 'comparison.json'), JSON.stringify(comparison, null, 2) + '\n');
  console.table(comparison.map(({ habitat, tiles, terrainTriangles, changedPixels }) => ({ habitat, tiles, terrainTriangles, changedPixels })));
  process.exit(0);
}
assert.ok(phase === 'before' || phase === 'after', 'Pass before or after');
const output = path.join(out, phase);
const build = path.resolve(process.env.DIORAMATES_SURFACE_BUILD_ROOT ?? '.');
fs.mkdirSync(output, { recursive: true });
const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-surface-capture-'));
const runtime = path.join(fixture, 'app');
fs.mkdirSync(runtime);
for (const file of ['electron', 'content', 'package.json']) {
  fs.cpSync(path.join(build, file), path.join(runtime, file), { recursive: true });
}
fs.symlinkSync(path.join(build, 'dist'), path.join(runtime, 'dist'), 'junction');
const acl = spawnSync('icacls', [fixture, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q', '/L'], { windowsHide: true });
assert.equal(acl.status, 0, 'Set integrity on the disposable fixture');
const only = process.argv[3];
if (only) assert.ok(scenarios.includes(only), `Unknown capture habitat: ${only}`);
const results = [];
for (const habitat of only ? [only] : scenarios) {
  const profile = path.join(fixture, habitat);
  fs.mkdirSync(profile);
  const save = newSave(Date.now());
  save.onboarding = 'done';
  save.settings.sound = false;
  fs.writeFileSync(path.join(profile, 'save.json'), JSON.stringify(save));
  fs.writeFileSync(path.join(profile, 'settings.json'), JSON.stringify({
    windowPreset: 'max',
    performance: { graphicsQuality: 'high', adaptiveGraphics: false, focusedFps: 60, unfocusedFps: 60 },
  }));
  const flags = habitat === 'connected' ? ['--world=lab', '--scene=forest-glade'] : [`--scene=${habitat}`];
  const app = await _electron.launch({
    args: ['.', '--no-sandbox', ...flags], cwd: runtime, env: { ...process.env, PB_USER_DATA: profile }, timeout: 30000,
  });
  const errors = [];
  try {
    const page = await app.firstWindow({ timeout: 30000 });
    page.on('pageerror', (error) => errors.push(String(error)));
    page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
    await page.waitForFunction(() => window.pb?.world?.resolvedTiles.length, null, { timeout: 30000 });
    await page.evaluate((fitAll) => {
      const world = window.pb.world;
      world.clock.paused = true;
      world.clock.hour = 13;
      world.setWeatherPreview('clear', 0);
      if (fitAll) world.worldCamera.focusWorld(true);
      document.querySelector('#pb-ui')?.setAttribute('hidden', '');
    }, habitat === 'connected');
    await page.waitForTimeout(3200);
    const probe = await page.evaluate(async () => {
      const world = window.pb.world;
      const frameTimes = [], gpuTimes = [];
      let previous = performance.now();
      await new Promise((done) => {
        const measure = (now) => {
          frameTimes.push(now - previous);
          previous = now;
          if (Number.isFinite(world.gpu?.lastMs)) gpuTimes.push(world.gpu.lastMs);
          if (frameTimes.length < 90) requestAnimationFrame(measure);
          else done();
        };
        requestAnimationFrame(measure);
      });
      const summary = (values) => {
        const sorted = values.slice(1).sort((a, b) => a - b);
        const at = (p) => sorted.length ? +sorted[Math.floor((sorted.length - 1) * p)].toFixed(2) : null;
        return { p50: at(0.5), p95: at(0.95) };
      };
      return {
        sample: { frameMs: summary(frameTimes), gpuMs: summary(gpuTimes) },
        bakeMs: +world.ground.bakeMs.toFixed(2),
        capMaterials: [...new Set(world.tiles.flatMap((tile) => tile.group.children.filter((mesh) => mesh.name === 'cap').map((mesh) => mesh.material.name)))],
        activeScene: world.content.scene.meta.id,
        viewport: [innerWidth, innerHeight],
        camera: { position: world.camera.position.toArray(), zoom: world.camera.zoom, left: world.camera.left, right: world.camera.right },
        tiles: world.resolvedTiles.map(({ id, typeId, origin, cells }) => ({ id, typeId, origin, cells })),
        terrain: world.tiles.reduce((result, tile) => {
          for (const mesh of tile.group.children) {
            if (!['cap', 'body', 'shelf', 'bed'].includes(mesh.name)) continue;
            result.meshes++;
            result.vertices += mesh.geometry.getAttribute('position').count;
            result.triangles += (mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count) / 3;
          }
          return result;
        }, { meshes: 0, vertices: 0, triangles: 0 }),
        renderer: { calls: world.renderer.info.render.calls, triangles: world.renderer.info.render.triangles },
      };
    });
    assert.equal(probe.activeScene, habitat === 'connected' ? 'world-lab' : habitat);
    assert.ok(probe.tiles.length >= (habitat === 'connected' ? 36 : 9));
    await page.screenshot({ path: path.join(output, `${habitat}.png`) });
    assert.deepEqual(errors, []);
    results.push({ habitat, ...probe });
    console.log(habitat, probe.viewport.join('×'), probe.tiles.length, 'tiles');
  } finally {
    await app.close();
  }
}
fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify(results, null, 2) + '\n');
