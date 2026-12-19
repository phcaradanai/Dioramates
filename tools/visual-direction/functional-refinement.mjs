/** Review authored entrance directions against walkable ground and nearby paths. */
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { HABITAT_SCENES, parseContent, toFileJSON } from '../../src/core/content.ts';
import { readAllRaw } from '../content-io.ts';
import { resolveSlots, resolveTiles } from '../../src/core/tiles.ts';
import { buildPhysicalLayout } from '../../src/core/physical.ts';
import { NavGrid } from '../../src/core/nav.ts';
import { assessHabitatPlacement } from '../../src/production/habitatPlacementAudit.ts';

const previousCommit = 'a60d6c40a6947f2e296901d9536a82b5932e7339';
const authoredCommit = '4da34910f9ceb84e1e2584635fd9438450292f66';
const readScene = (commit, file) => JSON.parse(execFileSync('git', ['show', commit + ':content/' + file], { encoding: 'utf8' }));
const parsed = parseContent(readAllRaw('working'));
if (!parsed.content) throw Error('Content does not parse');
const base = parsed.content;
const baseline = JSON.parse(fs.readFileSync('tests/fixtures/habitat-placement-baseline.json', 'utf8')).habitats;
const angleDistance = (a, b) => Math.abs(((a - b + 540) % 360 + 360) % 360 - 180);
const offset = (f) => f.offset ?? [0, 0];
function added(a, b) {
  const counts = new Map();
  for (const x of b) counts.set(x, (counts.get(x) ?? 0) + 1);
  return a.filter((x) => { const n = counts.get(x) ?? 0; if (!n) return true; counts.set(x, n - 1); return false; });
}
function safe(scene, prior) {
  const result = assessHabitatPlacement(base, scene);
  return result.islands <= prior.islands && !added(result.unreachable, prior.unreachable).length && !added(result.spatial, prior.spatial).length;
}
function entranceView(scene, tileId, slotId) {
  const c = { ...base, scene };
  const { tiles } = resolveTiles(c);
  const { slots } = resolveSlots(c, tiles);
  const nav = new NavGrid(c, tiles, slots, buildPhysicalLayout(c, tiles, slots));
  const slot = slots.find((s) => s.tileId === tileId && s.slotId === slotId);
  const [ex, ez] = c.objects.objects[slot.fill.object].placement.entrance.offset;
  const si = Math.sin(slot.yaw), co = Math.cos(slot.yaw);
  const x = slot.pos[0] + (ex * co + ez * si) * slot.scale;
  const z = slot.pos[2] + (-ex * si + ez * co) * slot.scale;
  const open = [0, .075, .15, .225, .3].map((d) => !!nav.cellAt(x + si * d * nav.size, z + co * d * nav.size)?.walkable);
  let nearest, distance = Infinity;
  for (const p of nav.cells.values()) if (p.walkable && p.code === 'p') {
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < distance) { distance = d; nearest = p; }
  }
  const pathDot = nearest && distance > 0 ? ((nearest.x - x) * si + (nearest.z - z) * co) / distance : 0;
  return { open: open.filter(Boolean).length, pathDot, pathDistance: distance, cameraDot: (si + co) / Math.SQRT2 };
}
const results = {};
for (const [id, { file }] of Object.entries(HABITAT_SCENES)) {
  const previous = readScene(previousCommit, file), authored = readScene(authoredCommit, file);
  const scene = structuredClone(previous), changes = [];
  for (const tile of scene.tiles) {
    const originalTile = authored.tiles.find((t) => t.id === tile.id);
    for (const [slotId, fill] of Object.entries(tile.slots)) {
      const original = originalTile.slots[slotId];
      if (['woodland_waterfall', 'spring_waterfall'].includes(fill.object)) {
        if (fill.rot !== original.rot || JSON.stringify(offset(fill)) !== JSON.stringify(offset(original))) {
          fill.rot = original.rot; fill.offset = structuredClone(original.offset);
          changes.push({ tile: tile.id, slot: slotId, object: fill.object, reason: 'Restore source-to-pool flow', selected: { rot: fill.rot, offset: offset(fill) } });
        }
        continue;
      }
      if (!base.objects.objects[fill.object].placement?.entrance ||
          (fill.rot === original.rot && JSON.stringify(offset(fill)) === JSON.stringify(offset(original)))) continue;
      const previousFill = structuredClone(fill), candidates = [];
      const turns = [...new Set([fill.rot ?? 0, original.rot ?? 0, ...Array.from({ length: 24 }, (_, i) => i * 15 - 180)])];
      const start = offset(fill);
      const shifts = [start, offset(original), ...[[.12, 0], [-.12, 0], [0, .12], [0, -.12], [.24, 0], [-.24, 0], [0, .24], [0, -.24]]
        .map(([x, z]) => [+(start[0] + x).toFixed(3), +(start[1] + z).toFixed(3)])];
      const seen = new Set();
      for (const shift of shifts) for (const rot of turns) {
        const key = JSON.stringify([rot, shift]);
        if (seen.has(key)) continue;
        seen.add(key);
        tile.slots[slotId] = { ...previousFill, rot, offset: shift };
        const view = entranceView(scene, tile.id, slotId);
        const path = view.pathDistance < base.standards.tile.size * 1.25 ? view.pathDot : 0;
        const score = view.open * 4 + path * 8 + view.cameraDot * 2 - angleDistance(rot, previousFill.rot ?? 0) / 180 -
          Math.hypot(shift[0] - offset(previousFill)[0], shift[1] - offset(previousFill)[1]) * 3;
        candidates.push({ rot, offset: shift, view, score });
      }
      candidates.sort((a, b) => b.score - a.score);
      let selected;
      for (const candidate of candidates) {
        tile.slots[slotId] = { ...previousFill, rot: candidate.rot, offset: candidate.offset };
        if (safe(scene, baseline[id])) { selected = candidate; break; }
      }
      if (!selected) throw Error(id + ' ' + tile.id + ' has no safe entrance');
      if (selected.rot !== previousFill.rot || JSON.stringify(selected.offset) !== JSON.stringify(offset(previousFill))) {
        changes.push({ tile: tile.id, slot: slotId, object: fill.object, reason: 'Open entrance and approach',
          selected: { rot: selected.rot, offset: selected.offset }, view: { openSamples: selected.view.open,
            pathAlignment: +selected.view.pathDot.toFixed(3), cameraAlignment: +selected.view.cameraDot.toFixed(3) } });
      }
    }
  }
  if (!safe(scene, baseline[id])) throw Error(id + ' fails the original placement constraints');
  if (changes.length) scene.meta.version++;
  results[id] = { changes, scene };
  console.log(id, changes.length, 'corrections');
}
// Keep the cottage and igloo clear of neighboring habitats in the connected-world fixtures.
for (const [id, tileId, slotId, transform] of [
  ['countryside-waterfall-village', 'mill_bakers_cottage', 'c', { rot: 75, offset: [-.1, -.12] }],
  ['frostland-kingdom', 'rime_aurora_igloo', 'c', { rot: -45, offset: [0, -.24] }],
]) {
  const { scene, changes } = results[id];
  const tile = scene.tiles.find((t) => t.id === tileId);
  Object.assign(tile.slots[slotId], transform);
  if (!safe(scene, baseline[id])) throw Error(id + ' fails placement constraints');
  const view = entranceView(scene, tileId, slotId);
  const change = changes.find((c) => c.tile === tileId && c.slot === slotId);
  change.selected = transform;
  change.reason = 'Open entrance and connected-world clearance';
  change.view = { openSamples: view.open, pathAlignment: +view.pathDot.toFixed(3), cameraAlignment: +view.cameraDot.toFixed(3) };
}
// Repair pre-existing approaches where the camera pass left the original orientation untouched.
for (const [id, tileId, transform] of [
  ['autumn-hollow', 'hollow_log_retreat', { rot: -135, offset: [0.04, 0.06] }],
  ['frostveil-village', 'alpine_cottage', { rot: 30, offset: [0, -0.22] }],
  ['frostveil-village', 'igloo_retreat', { rot: 45, offset: [-0.24, -0.746] }],
]) {
  const { scene, changes } = results[id];
  const tile = scene.tiles.find((t) => t.id === tileId);
  if (!changes.length) scene.meta.version++;
  Object.assign(tile.slots.c, transform);
  if (!safe(scene, baseline[id])) throw Error(id + ' fails placement constraints');
  const view = entranceView(scene, tileId, 'c');
  changes.push({ tile: tileId, slot: 'c', object: tile.slots.c.object, reason: 'Open entrance and approach',
    selected: transform, view: { openSamples: view.open, pathAlignment: +view.pathDot.toFixed(3),
      cameraAlignment: +view.cameraDot.toFixed(3) } });
}

// Where the approach remains open and points toward its path, favor the visible entrance.
for (const [id, tileId, transform] of [
  ['sakura-retreat', 'sakura_pavilion', { rot: 15, offset: [-0.46, 0.03] }],
  ['forgotten-hollow', 'hush_witchs_cottage', { rot: 60, offset: [-0.18, -0.36] }],
  ['frostland-kingdom', 'rime_aurora_igloo', { rot: 45, offset: [-0.24, -0.24] }],
]) {
  const { scene, changes } = results[id];
  const tile = scene.tiles.find((t) => t.id === tileId);
  Object.assign(tile.slots.c, transform);
  if (!safe(scene, baseline[id])) throw Error(id + ' fails placement constraints');
  const change = changes.find((c) => c.tile === tileId && c.slot === 'c');
  const view = entranceView(scene, tileId, 'c');
  change.selected = transform;
  change.view = { openSamples: view.open, pathAlignment: +view.pathDot.toFixed(3),
    cameraAlignment: +view.cameraDot.toFixed(3) };
}

if (process.argv.includes('--apply')) {
  const out = 'reports/production/habitat-function';
  fs.mkdirSync(out, { recursive: true });
  const evidence = {};
  for (const [id, result] of Object.entries(results)) {
    if (result.changes.length) fs.writeFileSync('content/' + HABITAT_SCENES[id].file, toFileJSON(result.scene));
    evidence[id] = result.changes;
  }
  fs.writeFileSync(out + '/selection.json', JSON.stringify({ previousCommit, authoredCommit, habitats: evidence }, null, 2) + '\n');
}
