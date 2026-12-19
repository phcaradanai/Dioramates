/** Build the side-by-side art review from verified, matched gameplay captures. */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const notes = {
  'forest-glade': 'Turn the sakura canopy toward the view and ease its base away from the approach.',
  'moonbell-springs': 'Open the birch and pine silhouettes and turn the spring and nest toward the visitor.',
  'sakura-retreat': 'Expose the sakura branching and turn the pavilion and tea hut toward the path.',
  'autumn-hollow': 'Separate the maple and golden canopy profiles, turn the waterfall forward and retain the accessible log entrance.',
  'coral-lagoon': 'Show the coconut and grape trunks and turn the sea arch and shell retreat forward.',
  'frostveil-village': 'Reveal the pine and cottage fronts and angle the benches around the hearth.',
  'sunbloom-desert': 'Vary the cactus silhouettes and turn the temple and nomad retreat toward the approach.',
  'forgotten-hollow': 'Move the gate into a clear right-hand view, open the hollow tree and separate the cottage and lantern approach.',
  'oasis-ruins-sanctuary': 'Expose the tree bases and turn the spring, temple and arch toward the camera.',
  'countryside-waterfall-village': 'Turn the mill and waterfall forward, expose the birch and leave room beside the pine.',
  'fantasy-tea-garden': 'Separate the ginkgo silhouettes and show the pavilion and tea hut entrances.',
  'frostland-kingdom': 'Expose the frozen tree structure and turn the keep, gateway and igloo entrances.',
  'pastel-french-garden': 'Stagger the topiary views and orient the pavilion, bench and arch toward the player.',
  'golden-oasis': 'Reveal the acacia and Joshua trunks, vary the cactus face and turn the retreat forward.',
  'enchanted-twilight-forest': 'Expose the crystal tree branches and the log opening and turn the falls and arch.',
  'mossy-sanctuary': 'Show the banyan roots and turn the temple, arch and waterfall toward the path.',
  'ember-valley': 'Expose both molten trunks and roots, separate the crowns and turn the falls and hearth toward the player.',
  'alien-lunar-garden': 'Vary the mushroom canopy views and turn the nest entrance toward the open ground.',
  'clockwork-botanical-garden': 'Reveal the topiary profile and turn the glasshouse, arch and pavilion toward the approach.',
  'crystal-cavern': 'Separate cliff and arch silhouettes, expose the crystal tree and turn the falls and bench.',
};
const root = path.resolve('reports/production/habitat-camera');
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const hash = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const registry = read('content/registry.json').habitats;
const before = read(path.join(root, 'before/manifest.json'));
const after = read(path.join(root, 'after/manifest.json'));
assert.deepEqual(before.viewport, after.viewport);
assert.deepEqual(before.errors, []);
assert.deepEqual(after.errors, []);
assert.deepEqual(before.rows.map((r) => r.scene).sort(), Object.keys(registry).sort());
assert.deepEqual(after.rows.map((r) => r.scene).sort(), Object.keys(registry).sort());
assert.deepEqual(Object.keys(notes).sort(), Object.keys(registry).sort());
const ordered = ['forgotten-hollow', 'ember-valley', ...Object.keys(registry).filter((id) => !['forgotten-hollow', 'ember-valley'].includes(id))];
const escape = (value) => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const sections = [];
for (const id of ordered) {
  const a = before.rows.find((r) => r.scene === id), b = after.rows.find((r) => r.scene === id);
  const currentScene = read(path.join('content', registry[id].file));
  const sceneHash = (scene) => crypto.createHash('sha256').update(JSON.stringify(scene)).digest('hex');
  if (sceneHash(currentScene) !== b.sceneContentSha256) {
    // The archived camera pass was integrated at this commit. Later passes may change the live scenes.
    const historical = JSON.parse(execFileSync('git', ['show', 'a60d6c40a6947f2e296901d9536a82b5932e7339:content/' + registry[id].file], { encoding: 'utf8' }));
    assert.equal(sceneHash(historical), b.sceneContentSha256, id + ' historical scene content');
  }
  assert.equal(a.tiles, b.tiles, id + ' tile count');
  assert.equal(a.objects, b.objects, id + ' object count');
  assert.equal(a.creatures, b.creatures, id + ' creature count');
  for (const key of ['yaw', 'pitch', 'zoom', 'viewHeight']) assert.ok(Math.abs(a.camera[key] - b.camera[key]) < 1e-6, id + ' camera ' + key);
  assert.deepEqual(a.camera.target, b.camera.target, id + ' camera target');
  assert.deepEqual(a.viewport, b.viewport, id + ' viewport');
  for (const [stage, row] of [['before', a], ['after', b]]) {
    const file = path.join(root, stage, id + '.png');
    assert.equal(hash(file), row.sha256, id + ' ' + stage + ' hash');
    const meta = await sharp(file).metadata();
    assert.deepEqual([meta.width, meta.height], row.viewport, id + ' image size');
  }
  const title = registry[id].label;
  const mini = ['forgotten-hollow', 'ember-valley'].includes(id) ? '<p><a href="before-mini/' + id + '.png">Before at mini size</a> · <a href="after-mini/' + id + '.png">After at mini size</a></p>' : '';
  sections.push(`<section id="${id}"><h2>${escape(title)}</h2><p>${escape(notes[id])}</p><div class="pair"><figure><figcaption>Before</figcaption><a href="before/${id}.png"><img src="before/${id}.png" alt="${escape(title)} before"></a></figure><figure><figcaption>After</figcaption><a href="after/${id}.png"><img src="after/${id}.png" alt="${escape(title)} after"></a></figure></div>${mini}<a href="#top">Back to index</a></section>`);
}
const links = ordered.map((id) => `<a href="#${id}">${escape(registry[id].label)}</a>`).join('');
fs.writeFileSync(path.join(root, 'index.html'), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Habitat camera composition review</title>
<style>body{margin:0;background:#171a20;color:#eee;font:16px/1.5 system-ui,sans-serif}main{max-width:1400px;margin:auto;padding:24px}a{color:#b7dbff}nav{display:flex;flex-wrap:wrap;gap:8px 18px}section{border-top:1px solid #50545e;margin-top:28px;padding:14px 0}.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}figure{margin:0;background:#252830;border-radius:10px;overflow:hidden}figcaption{padding:8px 14px;font-weight:700}img{display:block;width:100%;height:auto}small{color:#c0c4cf}@media(max-width:650px){main{padding:12px}.pair{grid-template-columns:1fr}}</style></head>
<body><main id="top"><h1>Gameplay camera composition review</h1><p>Matched views from the shared desktop PocketWorld in isolated Electron. Clear weather, 15:00, medium quality, the same locked angle and baseline framing. Select any image for full size. Artistic changes remain provisional pending human review.</p><p><small>Capture records <a href="before/manifest.json">before</a> · <a href="after/manifest.json">after</a> · <a href="studio/proof.json">Lab Studio proof</a> · <a href="modular/sheet.png">Rotated and mixed tiles</a></small></p><nav>${links}</nav>${sections.join('\n')}</main></body></html>\n`);
console.log('Verified and documented ' + ordered.length + ' matched habitat pairs.');
