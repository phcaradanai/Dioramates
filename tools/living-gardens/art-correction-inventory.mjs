/**
 * Tree asset inventory for the 2026-12-18 habitat art correction (read-only over content; writes JSON).
 *   node tools/living-gardens/art-correction-inventory.mjs
 * For every owner tree in tools/trees/sources.json: source file/hash/size, measured runtime derivative (prep.json),
 * every object in content/objects.json that renders that runtime, and every scene tile slot that places one of
 * those objects. Identity/silhouette notes come from the Blender renders and live in the markdown inventory.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const sources = read('tools/trees/sources.json');
const objects = read('content/objects.json').objects;
const objectText = Object.fromEntries(Object.entries(objects).map(([id, o]) => [id, JSON.stringify(o)]));

const scenes = fs.readdirSync(path.join(ROOT, 'content/scenes')).filter((f) => f.endsWith('.json')).map((f) => {
  const scene = read('content/scenes/' + f);
  return { id: f.replace(/\.json$/, ''), scene };
});
const placements = (objectId) => {
  const out = [];
  for (const { id, scene } of scenes)
    for (const tile of scene.tiles ?? [])
      for (const [slot, v] of Object.entries(tile.slots ?? {}))
        if (v && v.object === objectId) out.push({ scene: id, tile: tile.id, slot, scale: v.scale ?? 1 });
  return out;
};

const rows = sources.map((src) => {
  const prep = read(`public/assets/environment/tree-lab/tree_${src.runtimeId}.prep.json`);
  const runtime = `tree_${src.runtimeId}.runtime.glb`;
  const objs = Object.keys(objects).filter((id) => objectText[id].includes(runtime));
  const uses = objs.flatMap((o) => placements(o).map((p) => ({ object: o, ...p })));
  const w = (i) => +(prep.bounds.max[i] - prep.bounds.min[i]).toFixed(2);
  return {
    id: src.id, runtimeId: src.runtimeId, name: src.name, file: src.file, reference: src.reference,
    sha256: src.sha256, sourceBytes: src.bytes,
    sourceTriangles: prep.originalTriangles ?? prep.trisBefore, runtimeTriangles: prep.runtimeTriangles ?? prep.trisAfter, runtimeBytes: prep.runtimeBytes,
    heightM: +prep.height.toFixed(2), widthXM: w(0), widthZM: w(2), crownToHeight: +(Math.max(w(0), w(2)) / prep.height).toFixed(2),
    materials: prep.materialNames, texSize: prep.texSize,
    objects: objs,
    scenes: [...new Set(uses.map((u) => u.scene))].sort(),
    placements: uses.length,
    uses,
  };
});

const out = path.join(ROOT, 'reports/production/habitat-art-correction/tree-inventory.json');
fs.writeFileSync(out, JSON.stringify({ generated: 'tools/living-gardens/art-correction-inventory.mjs', trees: rows }, null, 2) + '\n');
for (const r of rows)
  console.log(r.id.padEnd(11), r.name.padEnd(22), `${r.heightM}m h ${r.widthXM}x${r.widthZM} ratio ${r.crownToHeight}`.padEnd(34),
    `src ${r.sourceTriangles} -> ${r.runtimeTriangles}`.padEnd(26), 'objs', r.objects.join(',').padEnd(60), 'scenes', r.scenes.join(','));
