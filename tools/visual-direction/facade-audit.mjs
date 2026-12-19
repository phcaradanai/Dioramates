/** Compare the corrected placements with the verified gameplay baseline. */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { HABITAT_SCENES, parseContent } from '../../src/core/content.ts';
import { readAllRaw } from '../content-io.ts';
import { assessHabitatPlacement } from '../../src/production/habitatPlacementAudit.ts';
import { resolveTiles, resolveSlots } from '../../src/core/tiles.ts';
import { buildPhysicalLayout } from '../../src/core/physical.ts';
import { NavGrid } from '../../src/core/nav.ts';

const root = 'reports/production/habitat-facades';
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const hash = (value) => crypto.createHash('sha256').update(value).digest('hex');
const selection = read(root + '/selection.json');
const captures = read(root + '/before/manifest.json');
const content = parseContent(readAllRaw('working')).content;
assert.ok(content, 'Working content must parse');

function added(current, prior) {
  const counts = new Map();
  for (const item of prior) counts.set(item, (counts.get(item) ?? 0) + 1);
  return current.filter((item) => {
    const count = counts.get(item) ?? 0;
    if (count) counts.set(item, count - 1);
    return !count;
  });
}

// Record the path approach for each changed shelter, including its walkable route.
function approach(scene, change) {
  const c = { ...content, scene };
  const { tiles } = resolveTiles(c);
  const { slots } = resolveSlots(c, tiles);
  const nav = new NavGrid(c, tiles, slots, buildPhysicalLayout(c, tiles, slots));
  const slot = slots.find((s) => s.tileId === change.tile && s.slotId === change.slot);
  const [ex, ez] = c.objects.objects[slot.fill.object].placement.entrance.offset;
  const sin = Math.sin(slot.yaw), cos = Math.cos(slot.yaw);
  const x = slot.pos[0] + (ex * cos + ez * sin) * slot.scale;
  const z = slot.pos[2] + (-ex * sin + ez * cos) * slot.scale;
  const start = nav.cellAt(x + sin * 0.1, z + cos * 0.1);
  assert.ok(start?.walkable, change.object + ' entrance');
  const reachable = nav.reachable(start);
  const paths = [...reachable].filter((cell) => cell.code === 'p').sort((a, b) =>
    Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
  if (!paths.length) return null;
  const target = paths[0], distance = Math.hypot(target.x - x, target.z - z);
  const path = nav.findPath(start, target);
  assert.ok(path, change.object + ' connected path');
  const length = path.slice(1).reduce((sum, cell, i) => sum + Math.hypot(cell.x - path[i].x, cell.z - path[i].z), 0);
  const direction = distance ? ((target.x - x) * sin + (target.z - z) * cos) / distance : 1;
  return { distance: +distance.toFixed(2), direction: +direction.toFixed(2), routeLength: +length.toFixed(2) };
}

const habitats = {};
const totals = { before: { islands: 0, unreachable: 0, spatial: 0 }, after: { islands: 0, unreachable: 0, spatial: 0 } };
for (const [id, { file }] of Object.entries(HABITAT_SCENES)) {
  const current = read(path.join('content', file));
  const baseline = structuredClone(current);
  const review = selection.habitats[id];
  assert.ok(review, id + ' missing review');
  for (const change of review.changes) {
    const slot = (scene) => scene.tiles.find((tile) => tile.id === change.tile)?.slots[change.slot];
    const now = slot(current), prior = slot(baseline);
    assert.equal(now?.object, change.object, id + ' object');
    assert.deepEqual({ rot: now.rot, offset: now.offset }, change.after, id + ' corrected transform');
    Object.assign(prior, change.before);
  }
  if (review.changes.length) baseline.meta.version--;
  const captured = captures.rows.find((row) => row.scene === id);
  assert.equal(hash(JSON.stringify(baseline)), captured.sceneContentSha256, id + ' baseline reconstruction');
  const before = assessHabitatPlacement(content, baseline);
  const after = assessHabitatPlacement(content, current);
  assert.ok(after.islands <= before.islands, id + ' navigation islands');
  for (const key of ['unreachable', 'spatial']) assert.deepEqual(added(after[key], before[key]), [], id + ' new ' + key);
  const approaches = review.changes.map((change) => {
    const previous = approach(baseline, change), next = approach(current, change);
    assert.ok(!previous || next, id + ' lost path connection');
    if (next) assert.ok(next.direction >= 0, id + ' path behind entrance');
    return { object: change.object, tile: change.tile, slot: change.slot, before: previous, after: next };
  });
  const rejectedTrials = (review.rejectedTrials ?? []).map((trial) => {
    const candidate = structuredClone(current);
    Object.assign(candidate.tiles.find((tile) => tile.id === trial.tile).slots[trial.slot], { rot: trial.rot, offset: trial.offset });
    return { object: trial.object, reason: trial.reason, approach: approach(candidate, trial) };
  });
  habitats[id] = { before, after, approaches, rejectedTrials };
  for (const [stage, assessment] of [['before', before], ['after', after]]) {
    totals[stage].islands += assessment.islands;
    totals[stage].unreachable += assessment.unreachable.length;
    totals[stage].spatial += assessment.spatial.length;
  }
}
fs.writeFileSync(root + '/placement-audit.json', JSON.stringify({ baselineRevision: selection.baselineRevision, totals, habitats }, null, 2) + '\n');
console.log('No new physical findings across ' + Object.keys(habitats).length + ' habitats.', totals);