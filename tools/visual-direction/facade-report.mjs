/** Verify matched gameplay images and build the per-habitat orientation review. */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { fileHash, studioFingerprint } from '../synchronization/fingerprint.mjs';

const root = 'reports/production/habitat-facades';
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const hash = (value) => crypto.createHash('sha256').update(value).digest('hex');
const registry = read('content/registry.json').habitats;
const before = read(root + '/before/manifest.json');
const after = read(root + '/after/manifest.json');
const selection = read(root + '/selection.json');
const audit = read(root + '/placement-audit.json');
if (fs.existsSync(root + '/studio/proof.json')) {
  const proof = read(root + '/studio/proof.json');
  assert.equal(proof.fingerprint, studioFingerprint(), 'Lab comparison proof is stale');
  assert.deepEqual(proof.errors, []);
  assert.deepEqual(proof.results.map((row) => row.id).sort(), Object.keys(registry).sort());
  for (const row of proof.results) {
    assert.ok(row.comparison && row.interactivePreview, row.id + ' Lab preview');
    if (row.sha256) assert.equal(fileHash(root + '/studio/' + row.id + '.png'), row.sha256, row.id + ' Lab screenshot');
  }
}
assert.deepEqual(before.viewport, after.viewport);
assert.deepEqual(before.errors, []);
assert.deepEqual(after.errors, []);
for (const manifest of [before, after])
  assert.deepEqual(manifest.rows.map((row) => row.scene).sort(), Object.keys(registry).sort());
const order = ['forgotten-hollow', 'ember-valley', ...Object.keys(registry).filter((id) => !['forgotten-hollow', 'ember-valley'].includes(id))];
const escape = (value) => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const sections = [];
const corrected = Object.values(selection.habitats).filter((row) => row.changes.length).length;
for (const id of order) {
  const a = before.rows.find((row) => row.scene === id), b = after.rows.find((row) => row.scene === id);
  assert.equal(hash(JSON.stringify(read(path.join('content', registry[id].file)))), b.sceneContentSha256, id + ' scene');
  for (const key of ['tiles', 'objects', 'creatures']) assert.equal(a[key], b[key], id + ' ' + key);
  for (const key of ['yaw', 'pitch', 'zoom', 'viewHeight']) assert.ok(Math.abs(a.camera[key] - b.camera[key]) < 1e-6, id + ' camera ' + key);
  for (const key of ['target', 'position'])
    assert.ok(a.camera[key].every((v, i) => Math.abs(v - b.camera[key][i]) < 1e-6), id + ' camera ' + key);
  assert.deepEqual(a.viewport, b.viewport);
  for (const [stage, row] of [['before', a], ['after', b]]) {
    const file = root + '/' + stage + '/' + id + '.png';
    assert.equal(hash(fs.readFileSync(file)), row.sha256, id + ' ' + stage + ' image');
    const meta = await sharp(file).metadata();
    assert.deepEqual([meta.width, meta.height], row.viewport, id + ' image dimensions');
  }
  const review = selection.habitats[id];
  const changes = review.changes.map((change) => {
    const transform = (t) => t.rot + '° [' + t.offset.join(', ') + ']';
    const approach = audit.habitats[id].approaches.find((item) => item.tile === change.tile && item.slot === change.slot);
    const route = approach?.before && approach?.after ? '<br>Walkable route from nearest path cell ' +
      approach.before.routeLength + ' m → ' + approach.after.routeLength + ' m' : '';
    return '<li><strong>' + escape(change.object.replaceAll('_', ' ')) + '</strong> · ' + escape(change.tile + '.' + change.slot) +
      '<br>Rotation and offset ' + escape(transform(change.before)) + ' → ' + escape(transform(change.after)) + '<br>Earlier camera pass ' + escape(change.cameraPass ? transform(change.cameraPass) : 'unavailable') +
      ' · Authored ' + escape(change.authored ? transform(change.authored) : 'unavailable') + route + '</li>';
  }).join('');
  const trials = (review.rejectedTrials ?? []).map((trial) => '<li>' + escape(trial.object.replaceAll('_', ' ')) + ' · ' + escape(trial.rot + '° [' + trial.offset.join(', ') + ']') + ' · ' + escape(trial.reason) + '</li>').join('');
  const title = escape(registry[id].label);
  sections.push('<section id="' + id + '"><h2>' + title + '</h2><p>' + escape(review.reason) + '</p>' +
    (changes ? '<ul>' + changes + '</ul>' : '<p class="muted">Placement retained.</p>') +
    (trials ? '<details><summary>Rejected trial</summary><ul>' + trials + '</ul></details>' : '') +
    '<div class="pair">' + ['before', 'after'].map((stage) => '<figure><figcaption>' + (stage === 'before' ? 'Before' : 'After') +
      '</figcaption><a href="' + stage + '/' + id + '.png"><img loading="lazy" src="' + stage + '/' + id + '.png" alt="' + title + ' ' + stage + '"></a></figure>').join('') +
    '</div><p><a href="../habitat-function/before/' + id + '.png">Earlier camera pass</a>' + (fs.existsSync(root + '/studio/' + id + '.png') ? ' · <a href="studio/' + id + '.png">Lab Studio comparison</a>' : '') +
      ' · <a href="#top">Back to index</a></p></section>');
}
const links = order.map((id) => '<a href="#' + id + '">' + escape(registry[id].label) + '</a>').join('');
const html = [
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
  '<title>Habitat orientation review</title><style>body{margin:0;background:#171a20;color:#eee;font:16px/1.5 system-ui,sans-serif}main{max-width:1400px;margin:auto;padding:24px}a{color:#b7dbff}nav{display:flex;flex-wrap:wrap;gap:8px 18px}section{border-top:1px solid #50545e;margin-top:28px;padding:14px 0}.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}figure{margin:0;background:#252830;border-radius:10px;overflow:hidden}figcaption{padding:8px 14px;font-weight:700}img{display:block;width:100%;height:auto}.muted{color:#b8bdc7}@media(max-width:650px){main{padding:12px}.pair{grid-template-columns:1fr}}</style></head>',
  '<body><main id="top"><h1>Habitat orientation review</h1>',
  '<p>' + corrected + ' habitats corrected and ' + (order.length - corrected) + ' retained.</p>',
  '<p>Matched captures from the shared desktop PocketWorld in Electron. Both views use the same locked camera, clear weather, 15:00 and medium quality. Select an image for full size.</p>',
  '<p><a href="before/manifest.json">Before record</a> · <a href="after/manifest.json">After record</a> · <a href="selection.json">Asset changes and historical transforms</a> · <a href="placement-audit.json">Physical audit</a> · <a href="studio/proof.json">Lab Studio comparison proof</a></p>',
  '<p>The physical audit recorded ' + audit.totals.before.unreachable + ' existing unreachable anchors and ' + audit.totals.before.spatial + ' existing spatial findings. The correction adds none. Art direction remains provisional pending human review.</p><nav>' + links + '</nav>', ...sections, '</main></body></html>\n',
].join('\n');
fs.writeFileSync(root + '/index.html', html);
console.log('Verified ' + order.length + ' matched gameplay-camera pairs.');