/** Audit the authored scene changes, ground footprints and functional flow using shared runtime geometry. */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { parseContent, HABITAT_SCENES } from '../../src/core/content.ts';
import type { Content, SlotFillT } from '../../src/core/schema.ts';
import { readAllRaw, readRaw } from '../content-io.ts';
import { deriveSpatialProfile } from '../../src/core/placement.ts';
import { buildPhysicalLayout } from '../../src/core/physical.ts';
import { resolveSlots, resolveTiles } from '../../src/core/tiles.ts';
import { assessHabitatPlacement } from '../../src/production/habitatPlacementAudit.ts';

const root = 'reports/production/tile-ownership';
type Scene = Content['scene'];
type Transform = { rot: number | null; offset: [number, number] | null };
type Change = { scene: string; tile: string; slot: string; object: string; before: Transform; after: Transform; reason: string; groundContact?: string };
type Point = [number, number];
const changes: Change[] = JSON.parse(fs.readFileSync(root + '/changes.json', 'utf8'));
const baseline: { baselineVerifiedAgainst: string; rows: { scene: string; sceneContentSha256: string }[] } = JSON.parse(fs.readFileSync(root + '/before/manifest.json', 'utf8'));
const parsed = parseContent(readAllRaw());
assert.ok(parsed.content, 'Valid content is required');
const c = parsed.content;
const hash = (s: unknown) => crypto.createHash('sha256').update(JSON.stringify(s)).digest('hex');
const half = c.standards.tile.size / 2;
const area = (p: Point[]) => Math.abs(p.reduce((v, a, i) => v + a[0] * p[(i + 1) % p.length][1] - a[1] * p[(i + 1) % p.length][0], 0)) / 2;
function clip(poly: Point[], axis: 0 | 1, sign: number): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], da = half - sign * a[axis], db = half - sign * b[axis];
    if (da >= 0) out.push(a);
    if ((da >= 0) !== (db >= 0)) {
      const t = da / (da - db);
      out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    }
  }
  return out;
}
function contact(slot: string, fill: SlotFillT) {
  const obj = c.objects.objects[fill.object], p = deriveSpatialProfile(c, fill.object);
  if (obj.onWater || obj.submerged || fill.submerged || p.floating.intentional || p.attached) return null;
  const a = c.standards.tile.slots[slot], x = a[0] + (fill.offset?.[0] ?? 0), z = a[1] + (fill.offset?.[1] ?? 0);
  const s = (fill.scale ?? 1) * obj.scale, yaw = (fill.rot ?? 0) * Math.PI / 180, co = Math.cos(yaw), sn = Math.sin(yaw);
  const tr = (u: number, v: number): Point => [x + (u - p.anchor[0]) * s * co + (v - p.anchor[2]) * s * sn, z - (u - p.anchor[0]) * s * sn + (v - p.anchor[2]) * s * co];
  const fp = p.footprint, [u, v] = fp.offset;
  let poly: Point[];
  if (fp.shape === 'obb') {
    const w = fp.size[0] / 2, h = fp.size[1] / 2;
    poly = [[-w,-h],[w,-h],[w,h],[-w,h]].map(([dx,dz]) => tr(u + dx, v + dz));
  } else poly = Array.from({ length: 48 }, (_, i) => tr(u + fp.radius * Math.cos(i * Math.PI / 24), v + fp.radius * Math.sin(i * Math.PI / 24)));
  const total = area(poly);
  let clipped = poly;
  for (const axis of [0, 1] as const) for (const sign of [-1, 1]) clipped = clip(clipped, axis, sign);
  return { share: +(total ? area(clipped) / total : 1).toFixed(3), category: p.category, solid: p.solid };
}

const rows = [], changed = [], review = [], groundObservations = [];
for (const id of Object.keys(HABITAT_SCENES)) {
  const scene = readRaw('scene', 'working', id) as Scene;
  const prior = JSON.parse(execFileSync('git', ['show', baseline.baselineVerifiedAgainst + ':content/scenes/' + id + '.json'], { encoding: 'utf8' })) as Scene;
  assert.equal(hash(prior), baseline.rows.find((r) => r.scene === id)?.sceneContentSha256, id + ' baseline');
  const expected = structuredClone(prior);
  for (const change of changes.filter((v) => v.scene === id)) {
    const old = prior.tiles.find((t) => t.id === change.tile)?.slots[change.slot];
    const next = scene.tiles.find((t) => t.id === change.tile)?.slots[change.slot];
    assert.ok(old && next, id + '/' + change.tile + ' missing slot');
    assert.equal(old.object, change.object);
    assert.deepEqual({ rot: old.rot ?? null, offset: old.offset ?? null }, change.before);
    assert.deepEqual({ rot: next.rot ?? null, offset: next.offset ?? null }, change.after);
    Object.assign(expected.tiles.find((t) => t.id === change.tile)!.slots[change.slot], change.after);
    const history: (Transform & { revision: string })[] = [];
    for (const revision of ['4c93b0c8', '0a78a4c2']) {
      try {
        const historical = JSON.parse(execFileSync('git', ['show', revision + ':content/scenes/' + id + '.json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })) as Scene;
        const fill = historical.tiles.find((t) => t.id === change.tile)?.slots[change.slot];
        if (fill?.object === change.object) history.push({ revision, rot: fill.rot ?? null, offset: fill.offset ?? null });
      } catch { /* Some habitats did not yet exist in older revisions. */ }
    }
    changed.push({ ...change, history, beforeContact: contact(change.slot, old), afterContact: contact(change.slot, next) });
  }
  if (hash(expected) !== hash(scene)) {
    expected.meta.version = prior.meta.version + 1;
    assert.equal(hash(expected), hash(scene), id + ' contains an unlisted change');
  }
  const before = assessHabitatPlacement(c, prior), after = assessHabitatPlacement(c, scene);
  assert.ok(after.islands <= before.islands, id + ' new navigation islands');
  assert.deepEqual(after.spatial.filter((x) => !before.spatial.includes(x)), [], id + ' new spatial issues');
  assert.deepEqual(after.unreachable.filter((x) => !before.unreachable.includes(x)), [], id + ' new unreachable points');
  const resolved = resolveTiles({ ...c, scene });
  const slots = resolveSlots(c, resolved.tiles);
  assert.deepEqual([...resolved.issues, ...slots.issues], []);
  assert.equal(new Set(slots.slots.map((s) => s.tileId + ':' + s.slotId)).size, slots.slots.length);
  const layout = buildPhysicalLayout(c, resolved.tiles, slots.slots);
  const flows = [];
  for (const s of slots.slots) {
    const measuredForward = ['spring_waterfall', 'woodland_waterfall'].includes(s.fill.object);
    if (measuredForward) {
      const forward = layout.sample(s.pos[0] + Math.sin(s.yaw) * .5, s.pos[2] + Math.cos(s.yaw) * .5);
      assert.ok(forward?.water, id + '/' + s.tileId + ' waterfall does not meet water');
      flows.push({ tile: s.tileId, slot: s.slotId, object: s.fill.object, receivingSurface: forward.id });
    }
    const f = contact(s.slotId, s.fill);
    if (f?.solid && f.share < .8) {
      const corrected = changes.find((change) => change.scene === id && change.tile === s.tileId && change.slot === s.slotId);
      const item = { scene: id, tile: s.tileId, slot: s.slotId, object: s.fill.object, contact: f };
      if (corrected?.groundContact) groundObservations.push({ ...item, observation: corrected.groundContact });
      else review.push({ ...item, reason: 'The estimated footprint crosses the seam and visible ground contact is ambiguous. Retain the placement for human review.' });
    }
  }
  rows.push({ scene: id, tiles: resolved.tiles.length, ownedSlots: slots.slots.length, changed: changes.filter((v) => v.scene === id).length,
    navigationIslands: after.islands, newSpatialIssues: 0, newUnreachablePoints: 0, flows });
}
assert.equal(changed.length, changes.length);
fs.writeFileSync(root + '/audit.json', JSON.stringify({ source: 'Shared placement, navigation and fluid resolvers. Contact is a diagnostic footprint estimate, not a requirement to fit geometry inside a tile.', rows, changed, groundObservations, humanReview: review }, null, 2) + '\n');
console.log('Audited ' + rows.length + ' habitats, ' + changed.length + ' changes, ' + review.length + ' contact review items.');
