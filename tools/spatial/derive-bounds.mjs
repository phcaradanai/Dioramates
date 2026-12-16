// Derive placement geometry from the runtime GLB of every modeled object: rigid bounds, ground anchor, and for
// trees the trunk footprint and crown envelope. Read-only on assets. Thresholds come from content/standards.json
// `spatial.derive`. Existing authored values are preserved; only missing geometry fields are filled in.
//   node tools/spatial/derive-bounds.mjs            report only -> reports/spatial-integrity/derived-bounds.json
//   node tools/spatial/derive-bounds.mjs --write    also write `placement` into content/objects.json (then npm run format)
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

await MeshoptDecoder.ready;
const root = process.cwd();
const objectsFile = path.join(root, 'content/objects.json');
const objects = JSON.parse(fs.readFileSync(objectsFile, 'utf8'));
const { derive } = JSON.parse(fs.readFileSync(path.join(root, 'content/standards.json'), 'utf8')).spatial;
const write = process.argv.includes('--write');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const r3 = (v) => Math.round(v * 1000) / 1000;
const resolveMesh = (p) => p && [path.join(root, 'public', p), path.join(root, p)].find((f) => f.endsWith('.glb') && fs.existsSync(f));

const out = {};
for (const [id, o] of Object.entries(objects.objects)) {
  // The runtime GLB is deployed under public/ (the renderer's URL space); prefer the model path, then visual.mesh.
  const mesh = o.model?.path ?? o.visual?.mesh;
  const file = resolveMesh(mesh);
  if (!file) continue;
  const doc = await io.read(file);
  const pts = [];
  for (const node of doc.getRoot().listNodes()) {
    const m = node.getMesh();
    if (!m) continue;
    const w = node.getWorldMatrix();
    for (const prim of m.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      const wind = prim.getAttribute('_WIND');
      for (let i = 0; i < pos.getCount(); i++) {
        const [x, y, z] = pos.getElement(i, [0, 0, 0]);
        const wx = w[0] * x + w[4] * y + w[8] * z + w[12];
        const wy = w[1] * x + w[5] * y + w[9] * z + w[13];
        const wz = w[2] * x + w[6] * y + w[10] * z + w[14];
        const k = wind ? wind.getElement(i, [0, 0, 0, 0]) : [0, 0, 0, 0];
        pts.push({ x: wx, y: wy, z: wz, sway: Math.max(k[0], k[1], k[2]), flutter: k[2] });
      }
    }
  }
  if (!pts.length) continue;
  const isTree = o.category === 'tree' || o.placement?.category === 'tree';
  const rigid = pts.filter((p) => p.sway <= derive.rigidWindMax);
  const body = rigid.length ? rigid : pts;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of body) {
    min[0] = Math.min(min[0], p.x); max[0] = Math.max(max[0], p.x);
    min[1] = Math.min(min[1], p.y); max[1] = Math.max(max[1], p.y);
    min[2] = Math.min(min[2], p.z); max[2] = Math.max(max[2], p.z);
  }
  const allMin = [Infinity, Infinity, Infinity], allMax = [-Infinity, -Infinity, -Infinity];
  for (const p of pts) for (const [k, v] of [[0, p.x], [1, p.y], [2, p.z]]) { allMin[k] = Math.min(allMin[k], v); allMax[k] = Math.max(allMax[k], v); }
  const h = max[1] - min[1];
  const band = body.filter((p) => p.y <= min[1] + h * derive.baseBand);
  const bx = band.reduce((s, p) => s + p.x, 0) / band.length, bz = band.reduce((s, p) => s + p.z, 0) / band.length;
  const bounds = { min: min.map(r3), max: max.map(r3) };

  // A tree's anchor is the trunk base centroid, so a model whose trunk is off its origin still stands on the slot.
  // A rigid prop keeps its authored XZ origin unless the origin lies outside the base footprint horizontally; its
  // Y anchor is always the lowest rigid point so an imported origin above or below the base cannot float or sink.
  const originOutside = min[0] > 0.02 || max[0] < -0.02 || min[2] > 0.02 || max[2] < -0.02;
  let groundAnchor;
  let footprint2d;
  if (isTree) {
    const trunkR = band.reduce((a, p) => Math.max(a, Math.hypot(p.x - bx, p.z - bz)), 0.01);
    groundAnchor = [r3(bx), r3(min[1]), r3(bz)];
    footprint2d = { shape: 'circle', radius: r3(trunkR), offset: [r3(bx), r3(bz)] };
  } else {
    groundAnchor = [r3(originOutside ? bx : 0), r3(min[1]), r3(originOutside ? bz : 0)];
  }

  const placement = { bounds: { min: bounds.min.map((v) => v), max: bounds.max.map((v) => v) }, groundAnchor };
  if (footprint2d) placement.footprint2d = footprint2d;

  // Crown envelope: brake the wind-weighted crown, or for a static (no _WIND) tree the vertices above the trunk.
  if (isTree) {
    let crown = rigid.length < pts.length ? pts.filter((p) => p.sway > derive.rigidWindMax) : [];
    if (crown.length <= 8) crown = pts.filter((p) => p.y > min[1] + h * Math.max(derive.baseBand + 0.13, 0.25));
    if (crown.length > 8) {
      const cx = crown.reduce((s, p) => s + p.x, 0) / crown.length, cz = crown.reduce((s, p) => s + p.z, 0) / crown.length;
      let radius = 0, yMin = Infinity, yMax = -Infinity;
      for (const p of crown) {
        radius = Math.max(radius, Math.hypot(p.x - cx, p.z - cz));
        yMin = Math.min(yMin, p.y);
        yMax = Math.max(yMax, p.y);
      }
      placement.canopy = { radius: r3(radius), yMin: r3(yMin), yMax: r3(yMax), offset: [r3(cx), r3(cz)] };
    }
  }

  const kind = isTree ? 'tree' : rigid.length < pts.length ? 'soft-prop' : 'rigid-prop';
  out[id] = {
    mesh,
    kind,
    vertices: pts.length,
    rigidVertices: rigid.length,
    measured: true,
    fullBounds: { min: allMin.map(r3), max: allMax.map(r3) },
    bounds,
    placement,
  };

  if (write) {
    const existing = o.placement;
    if (!existing) {
      o.placement = { ...placement };
    } else {
      // Preserve authored category, entrance, interior, canopy, anchor and footprints; fill only missing geometry.
      if (!existing.bounds) existing.bounds = placement.bounds;
      if (!existing.groundAnchor) existing.groundAnchor = placement.groundAnchor;
      if (isTree && !existing.footprint2d && placement.footprint2d) existing.footprint2d = placement.footprint2d;
      if (isTree && !existing.canopy && placement.canopy) existing.canopy = placement.canopy;
    }
  }
}
const dir = path.join(root, 'reports/spatial-integrity');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'derived-bounds.json'), JSON.stringify(out, null, 2) + '\n');
if (write) fs.writeFileSync(objectsFile, JSON.stringify(objects, null, 2) + '\n');
console.log(`${Object.keys(out).length} objects derived${write ? ', placement written to content/objects.json' : ''}`);
for (const [id, d] of Object.entries(out)) {
  const r = d.placement.footprint2d?.radius;
  console.log(id, d.kind, 'anchor', d.placement.groundAnchor.join(','), r ? `trunkR ${r}` : '', 'rigid', `${d.rigidVertices}/${d.vertices}`, d.placement.canopy ? 'canopy' : '');
}
