/** Verify and present matched gameplay captures after functional orientation corrections. */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const root = path.resolve('reports/production/habitat-function');
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const hash = (value) => crypto.createHash('sha256').update(value).digest('hex');
const registry = read('content/registry.json').habitats;
const before = read(path.join(root, 'before/manifest.json'));
const after = read(path.join(root, 'after/manifest.json'));
const selection = read(path.join(root, 'selection.json')).habitats;
assert.deepEqual(before.viewport, after.viewport);
assert.deepEqual(before.errors, []);
assert.deepEqual(after.errors, []);
for (const manifest of [before, after])
  assert.deepEqual(manifest.rows.map((r) => r.scene).sort(), Object.keys(registry).sort());
const order = ['forgotten-hollow', 'ember-valley', ...Object.keys(registry).filter((id) => !['forgotten-hollow', 'ember-valley'].includes(id))];
const escape = (value) => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const sections = [];
for (const id of order) {
  const a = before.rows.find((r) => r.scene === id), b = after.rows.find((r) => r.scene === id);
  assert.equal(hash(JSON.stringify(read(path.join('content', registry[id].file)))), b.sceneContentSha256, id + ' scene');
  for (const key of ['tiles', 'objects', 'creatures']) assert.equal(a[key], b[key], id + ' ' + key);
  for (const key of ['yaw', 'pitch', 'zoom', 'viewHeight']) assert.ok(Math.abs(a.camera[key] - b.camera[key]) < 1e-6, id + ' camera ' + key);
  for (const key of ['target', 'position'])
    assert.ok(a.camera[key].every((v, i) => Math.abs(v - b.camera[key][i]) < 1e-6), id + ' camera ' + key);
  assert.deepEqual(a.viewport, b.viewport, id + ' viewport');
  for (const [stage, row] of [['before', a], ['after', b]]) {
    const file = path.join(root, stage, id + '.png');
    assert.equal(hash(fs.readFileSync(file)), row.sha256, id + ' ' + stage + ' image');
    const meta = await sharp(file).metadata();
    assert.deepEqual([meta.width, meta.height], row.viewport, id + ' image dimensions');
  }
  const changes = selection[id].map((r) => r.reason === 'Restore source-to-pool flow'
    ? 'Restored the waterfall direction toward the receiving channel or pool.'
    : 'Opened the approach to ' + r.object.replaceAll('_', ' ') + '.');
  const special = {
    'forgotten-hollow': 'The hollow tree and gate retain their composed views. The cottage faces its walking approach.',
    'ember-valley': 'The molten trees retain their composed views. The fall feeds the bridge channel and fire pool.',
  }[id];
  const description = [special, ...changes].filter(Boolean).join(' ') || 'Reviewed the existing layout and retained its orientation.';
  const title = escape(registry[id].label);
  sections.push('<section id="' + id + '"><h2>' + title + '</h2><p>' + escape(description) + '</p><div class="pair">' +
    ['before', 'after'].map((stage) => '<figure><figcaption>' + (stage === 'before' ? 'Before' : 'After') +
      '</figcaption><a href="' + stage + '/' + id + '.png"><img loading="lazy" src="' + stage + '/' + id + '.png" alt="' + title + ' ' + stage + '"></a></figure>').join('') +
    '</div><a href="#top">Back to index</a></section>');
}
const links = order.map((id) => '<a href="#' + id + '">' + escape(registry[id].label) + '</a>').join('');
const html = [
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
  '<title>Habitat functional orientation review</title><style>body{margin:0;background:#171a20;color:#eee;font:16px/1.5 system-ui,sans-serif}main{max-width:1400px;margin:auto;padding:24px}a{color:#b7dbff}nav{display:flex;flex-wrap:wrap;gap:8px 18px}section{border-top:1px solid #50545e;margin-top:28px;padding:14px 0}.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}figure{margin:0;background:#252830;border-radius:10px;overflow:hidden}figcaption{padding:8px 14px;font-weight:700}img{display:block;width:100%;height:auto}@media(max-width:650px){main{padding:12px}.pair{grid-template-columns:1fr}}</style></head>',
  '<body><main id="top"><h1>Habitat functional orientation review</h1>',
  '<p>Matched captures from the shared desktop PocketWorld in Electron. Both views use the same locked camera, clear weather, 15:00 and medium quality. The previous integrated composition is shown beside the correction. Select an image for full size.</p>',
  '<p><a href="before/manifest.json">Before record</a> · <a href="after/manifest.json">After record</a> · <a href="selection.json">Transform audit</a> · <a href="placement-audit.json">Physical audit</a> · <a href="studio/proof.json">Lab Studio proof</a></p>',
  '<p>Art direction remains provisional pending human review.</p><nav>' + links + '</nav>',
  ...sections, '</main></body></html>\n'
].join('\n');
fs.writeFileSync(path.join(root, 'index.html'), html);
console.log('Verified ' + order.length + ' matched gameplay-camera pairs.');
