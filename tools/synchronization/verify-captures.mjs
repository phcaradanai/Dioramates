import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileHash, runtimeFingerprint, studioFingerprint } from './fingerprint.mjs';

const dir = 'reports/production/project-sync/runtime';
const registry = JSON.parse(fs.readFileSync('content/registry.json', 'utf8'));
const capture = JSON.parse(fs.readFileSync(path.join(dir, 'capture.json'), 'utf8'));
const inventory = JSON.parse(fs.readFileSync('reports/production/project-sync/inventory.json', 'utf8'));
const runtime = runtimeFingerprint();
assert.equal(capture.fingerprint, runtime, 'Desktop captures are stale. Run npm run sync:capture.');
assert.deepEqual(capture.errors, [], 'Desktop capture errors');
assert.deepEqual(capture.rows.map((row) => row.scene).sort(), Object.keys(registry.habitats).sort(), 'Capture scene coverage');
for (const row of capture.rows) {
  assert.equal(fileHash(path.join(dir, row.scene + '.png')), row.sha256, row.scene + ' screenshot');
  assert.equal(fileHash(path.join(dir, row.scene + '.thumb.png')), row.thumbnailSha256, row.scene + ' thumbnail');
  const scene = JSON.parse(fs.readFileSync(path.join('content', registry.habitats[row.scene].file), 'utf8'));
  assert.equal(row.tiles, scene.tiles.length, row.scene + ' tiles');
  assert.equal(row.creatures, scene.creatures.length, row.scene + ' QA roster');
  const entry = inventory.habitats.find((item) => item.id === row.scene);
  const layout = entry.layouts.find((item) => item.id === entry.activeComposition);
  assert.equal(row.objects, layout.objects, row.scene + ' runtime objects');
}
console.log('Verified desktop captures for ' + capture.rows.length + ' registered scenes.');
const studioDir = 'reports/production/project-sync/studio';
const studio = JSON.parse(fs.readFileSync(path.join(studioDir, 'proof.json'), 'utf8'));
assert.equal(studio.fingerprint, studioFingerprint(runtime), 'Studio proof is stale. Run npm run sync:studio.');
assert.deepEqual(studio.errors, [], 'Studio renderer errors');
const scenes = studio.results.filter((row) => row.livePreview);
assert.deepEqual(scenes.map((row) => row.id).sort(), Object.keys(registry.habitats).sort(), 'Studio scene coverage');
for (const row of scenes) {
  const scene = JSON.parse(fs.readFileSync(path.join('content', registry.habitats[row.id].file), 'utf8'));
  const layouts = Object.keys(scene.compositions?.layouts ?? {}).length;
  assert.equal(row.thumbnail, true, row.id + ' Lab thumbnail');
  assert.equal(row.compositionOptions, layouts > 1 ? layouts : 0, row.id + ' Lab compositions');
}
assert.deepEqual(studio.screenshots.map((shot) => shot.file).sort(), ['crystal-cavern.png', 'forest-glade.png']);
for (const shot of studio.screenshots) assert.equal(fileHash(path.join(studioDir, shot.file)), shot.sha256, shot.file);
for (const id of ['object:hybrid_tree_birch', 'tree-group:all', 'tile:meadow', 'creature:CUR-001'])
  assert.ok(studio.results.some((row) => row.id === id && row.inspectorOpened), id + ' inspector');
console.log('Verified Lab Studio proof for ' + scenes.length + ' scenes.');
