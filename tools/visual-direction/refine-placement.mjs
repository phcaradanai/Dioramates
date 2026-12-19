/** Refine art-directed slot transforms while preserving the baseline's navigation and spatial checks. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { HABITAT_SCENES, toFileJSON } from '../../src/core/content.ts';
import { assess, baselineScene, revisedScene } from './placement-audit.mjs';

const apply = process.argv.includes('--apply');
const results = {};
const angleDistance = (a, b) => Math.abs(((a - b + 540) % 360 + 360) % 360 - 180);
const difference = (a, b) => {
  const counts = new Map();
  for (const entry of b) counts.set(entry, (counts.get(entry) ?? 0) + 1);
  return a.filter((entry) => { const n = counts.get(entry) ?? 0; if (n) { counts.set(entry, n - 1); return false; } return true; });
};
const added = (value, baseline) => ({
  islands: Math.max(0, value.islands - baseline.islands),
  unreachable: difference(value.unreachable, baseline.unreachable),
  spatial: difference(value.spatial, baseline.spatial),
});
const safe = (d) => !d.islands && !d.unreachable.length && !d.spatial.length;
const offset = (fill) => fill.offset ?? [0, 0];
const distance = (fill, target) => angleDistance(fill.rot ?? 0, target.rot ?? 0) / 45 +
  Math.hypot(offset(fill)[0] - offset(target)[0], offset(fill)[1] - offset(target)[1]) / 0.15;
const priority = (object) => /tree|pine|saguaro/.test(object) ? 0 : /hut|cottage|retreat|temple|pavilion|arch|gateway|falls|waterfall|house|mill|keep|bridge/.test(object) ? 1 : 2;

for (const [id, entry] of Object.entries(HABITAT_SCENES)) {
  const original = baselineScene(id), intent = revisedScene(id);
  const baseline = assess(original);
  const scene = structuredClone(intent);
  const wanted = new Map(intent.tiles.map((t) => [t.id, t]));
  scene.tiles = structuredClone(original.tiles);
  const changes = [];
  for (const tile of scene.tiles) {
    const target = wanted.get(tile.id);
    assert.ok(target && target.type === tile.type && target.rot === tile.rot && target.level === tile.level, id + ' tile identity');
    tile.x = target.x; tile.z = target.z;
    for (const [slot, fill] of Object.entries(tile.slots)) {
      const next = target.slots[slot];
      assert.ok(next && next.object === fill.object && next.variant === fill.variant && next.scale === fill.scale, id + ' object identity');
      if (distance(fill, next) > 1e-7) changes.push({ tile, slot, original: structuredClone(fill), target: next });
    }
  }
  changes.sort((a, b) => priority(a.target.object) - priority(b.target.object));
  const selections = [];
  for (const change of changes) {
    const { tile, slot, target, original: old } = change;
    const candidates = [target, old];
    const angles = [0, -15, 15, -30, 30, -45, 45, -90, 90, 180];
    const [x, z] = offset(target);
    const offsets = [offset(target), offset(old), ...[0.12, -0.12, 0.24, -0.24].flatMap((d) => [[x + d, z], [x, z + d]])];
    for (const turn of angles) for (const shift of offsets) candidates.push({ ...target, rot: (target.rot ?? 0) + turn, offset: shift.map((v) => Math.round(v * 1000) / 1000) });
    let best, bestScore = Infinity;
    const seen = new Set();
    for (const candidate of candidates) {
      const key = JSON.stringify([candidate.rot ?? 0, offset(candidate)]);
      if (seen.has(key)) continue;
      seen.add(key);
      const score = distance(candidate, target);
      if (score >= bestScore) continue;
      tile.slots[slot] = structuredClone(candidate);
      const delta = added(assess(scene), baseline);
      if (safe(delta)) { best = structuredClone(candidate); bestScore = score; }
      if (bestScore < 1e-7) break;
    }
    tile.slots[slot] = best ?? old;
    selections.push({ tile: tile.id, slot, object: target.object, target: { rot: target.rot ?? 0, offset: offset(target) },
      selected: { rot: tile.slots[slot].rot ?? 0, offset: offset(tile.slots[slot]) }, distance: Number.isFinite(bestScore) ? bestScore : null });
  }
  // Preserve the tested physical route into the log and the open ground in the combined crystal world.
  const overrides = {
    'autumn-hollow': [{ tile: 'hollow_log_retreat', slot: 'c', rot: 0 }],
    'crystal-cavern': [{ tile: 'geode_prism_arch', slot: 'w', offset: [-0.15, 0.05] }],
  };
  for (const override of overrides[id] ?? []) {
    const tile = scene.tiles.find((t) => t.id === override.tile);
    assert.ok(tile?.slots[override.slot], id + ' missing constrained slot');
    const fill = tile.slots[override.slot];
    if (override.rot !== undefined) fill.rot = override.rot;
    if (override.offset) fill.offset = override.offset;
    const selection = selections.find((s) => s.tile === override.tile && s.slot === override.slot);
    if (selection) {
      selection.selected = { rot: fill.rot ?? 0, offset: offset(fill) };
      selection.distance = distance(fill, selection.target);
      selection.constraint = id === 'autumn-hollow' ? 'physical rest route' : 'combined-world open space';
    }
  }
  const final = assess(scene), delta = added(final, baseline);
  results[id] = { baseline, final, added: delta, selections };
  console.log(id, 'new islands', delta.islands, 'unreachable', delta.unreachable.length, 'spatial', delta.spatial.length,
    'target transforms', selections.filter((s) => s.distance === 0).length + '/' + selections.length);
  assert.ok(safe(delta), id + ' has new placement warnings; no files written');
  results[id].scene = scene;
}
if (apply) {
  for (const [id, result] of Object.entries(results)) {
    fs.writeFileSync('content/' + HABITAT_SCENES[id].file, toFileJSON(result.scene));
    delete result.scene;
  }
  fs.writeFileSync('reports/production/habitat-camera/placement-refinement.json', JSON.stringify(results, null, 2) + '\n');
} else console.log('Dry run. Use --apply to write the validated transforms.');
