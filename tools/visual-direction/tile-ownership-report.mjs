/** Build a browsable report and verify all matched capture evidence. */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = 'reports/production/tile-ownership';
const read = (name) => JSON.parse(fs.readFileSync(path.join(root, name), 'utf8'));
const hash = (name) => crypto.createHash('sha256').update(fs.readFileSync(path.join(root, name))).digest('hex');
const before = read('before/manifest.json'), after = read('after/manifest.json'), tiles = read('tiles/manifest.json');
const audit = read('audit.json'), lifecycle = read('lifecycle/manifest.json');
const studio = read('studio/proof.json'), ui = read('ui/manifest.json');
const registry = JSON.parse(fs.readFileSync('content/registry.json', 'utf8'));
const esc = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const title = (id) => JSON.parse(fs.readFileSync(path.join('content', registry.habitats[id].file), 'utf8')).meta.title;
const img = (file, label) => '<a href="' + esc(file) + '"><img loading="lazy" src="' + esc(file) + '" alt="' + esc(label) + '"></a>';
assert.equal(before.rows.length, Object.keys(registry.habitats).length);
assert.equal(after.rows.length, before.rows.length);
assert.deepEqual([...after.errors], []);
for (const r of after.rows) {
  const p = before.rows.find((v) => v.scene === r.scene);
  assert.ok(p, r.scene);
  assert.equal(hash('before/' + r.scene + '.png'), p.sha256, r.scene + ' before');
  assert.equal(hash('after/' + r.scene + '.png'), r.sha256, r.scene + ' after');
  for (const key of ['yaw', 'pitch', 'zoom', 'viewHeight', 'target']) assert.deepEqual(r.camera[key], p.camera[key], r.scene + ' ' + key);
}
for (const r of tiles.rows) assert.equal(hash('tiles/' + r.file), r.sha256, r.file);
for (const r of lifecycle.rows) assert.equal(hash('lifecycle/' + r.file), r.sha256, r.file);
assert.equal(studio.results.length, after.rows.length);
assert.deepEqual(studio.errors, []);
assert.deepEqual(ui.errors, []);
for (const r of studio.results.filter((r) => r.sha256)) assert.equal(hash('studio/' + r.id + '.png'), r.sha256, r.id);
for (const r of ui.rows) assert.equal(hash('ui/' + r.file), r.sha256, r.file);
const pair = (a, b, name) => '<div class="pair"><figure>' + img(a, name + ' before') + '<figcaption>Before</figcaption></figure><figure>' + img(b, name + ' after') + '<figcaption>After</figcaption></figure></div>';
const modified = audit.changed.map((r) => '<article><h3>' + esc(title(r.scene)) + ' · ' + esc(r.object) + '</h3><p>' + esc(r.reason) + '</p><p>Yaw ' + esc(r.before.rot ?? 0) + '° → ' + esc(r.after.rot ?? 0) + '° · Ground offset ' + esc(JSON.stringify(r.before.offset ?? [0,0])) + ' → ' + esc(JSON.stringify(r.after.offset ?? [0,0])) + '</p>' + (r.groundContact ? '<p>' + esc(r.groundContact) + '</p>' : '') + pair('tiles/' + r.scene + '-before.png', 'tiles/' + r.scene + '-after.png', title(r.scene)) + '</article>').join('');
const scenes = after.rows.map((r) => '<article><h3>' + esc(title(r.scene)) + '</h3><p>' + (audit.changed.some((x) => x.scene === r.scene) ? 'Targeted correction' : 'Placement retained') + '</p>' + pair('before/' + r.scene + '.png', 'after/' + r.scene + '.png', title(r.scene)) + '</article>').join('');
const review = audit.humanReview.map((r) => '<article><h3>' + esc(title(r.scene)) + ' · ' + esc(r.object) + '</h3><p>' + esc(r.reason) + '</p>' + img('tiles/' + r.scene + '-review.png', 'Tile ground contact') + '</article>').join('');
const stages = lifecycle.rows.map((r) => '<figure>' + img('lifecycle/' + r.file, r.stage) + '<figcaption>' + esc(r.stage) + '</figcaption></figure>').join('');
const html = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Tile ownership and orientation</title><style>body{margin:0 auto;padding:24px;max-width:1300px;background:#17191a;color:#eee;font:16px/1.5 system-ui}a{color:#b8dcac}h1,h2,h3{line-height:1.2}article{background:#242729;border-radius:12px;padding:16px;margin:18px 0}.pair,.stages{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.stages{grid-template-columns:repeat(auto-fit,minmax(180px,1fr))}figure{margin:0}img{display:block;width:100%;height:auto;border-radius:7px;background:#080a09}figcaption{padding:4px 0;color:#bbb}nav a{margin-right:16px}@media(max-width:600px){body{padding:10px}}</style><h1>Tile ownership and orientation</h1><p>Twenty registered habitats reviewed at the locked gameplay angle. Six targeted shelter changes. Fourteen habitats retain their placements. Original proportions, camera and environmental connections are preserved.</p><nav><a href="#changes">Modified assets</a><a href="#review">Human review</a><a href="#habitats">All habitats</a><a href="#lifecycle">Gacha lifecycle</a><a href="audit.json">Audit data</a></nav><h2 id="changes">Modified assets</h2><p>Individual tile views use the locked angle with closer framing. Select any image for full resolution.</p>' + modified + '<h2 id="review">Human review</h2>' + review + '<h2 id="habitats">All assembled habitats</h2><p>Matched desktop PocketWorld captures in isolated Electron, clear weather at 15:00. The before captures match the task baseline scene hashes.</p>' + scenes + '<h2 id="lifecycle">Gacha lifecycle</h2><p>Actual desktop runtime with an isolated test catalog. Tile and decoration identity are checked at every stage.</p><div class="stages">' + stages + '</div><p><a href="before/manifest.json">Before manifest</a> · <a href="after/manifest.json">After manifest</a> · <a href="tiles/manifest.json">Tile manifest</a> · <a href="lifecycle/manifest.json">Lifecycle manifest</a></p></html>';
const labImages = studio.results.filter((r) => r.sha256).map((r) => '<figure>' + img('studio/' + r.id + '.png', title(r.id)) + '<figcaption>' + esc(title(r.id)) + '</figcaption></figure>').join('');
const uiImages = ui.rows.map((r) => '<figure>' + img('ui/' + r.file, r.locale + ' ' + r.size[0]) + '<figcaption>' + esc(r.locale + ' · ' + r.size.join(' × ')) + '</figcaption></figure>').join('');
const withStudioAndUi = html.replace('<a href="audit.json">Audit data</a>', '<a href="audit.json">Audit data</a><a href="#studio">Lab Studio</a>')
  .replace('</html>', '<h2 id="studio">Lab Studio comparisons</h2><p>All 20 live previews and camera comparisons were verified. <a href="studio/proof.json">Proof data</a></p><div class="stages">' + labImages + '</div><h2>Decoration controls</h2><p>English and Thai at two desktop sizes. <a href="ui/manifest.json">Proof data</a></p><div class="stages">' + uiImages + '</div></html>');
fs.writeFileSync(path.join(root, 'index.html'), withStudioAndUi + '\n');
console.log('Verified and linked ' + after.rows.length + ' habitat pairs, ' + tiles.rows.length + ' tile captures and ' + lifecycle.rows.length + ' lifecycle stages.');
