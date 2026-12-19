/**
 * Habitat art-direction correction (2026-12-18) — deterministic layout writer for the 13 Living gardens.
 *
 * Usage: node tools/living-gardens/art-correction.mjs [habitat-id ...]   (no ids = every habitat in LAYOUTS)
 *
 * Rewrites only `tiles` and `treeSelection` of content/scenes/<id>.json and the tree glaze `dye` of
 * content/materials.json gardens[<id>]. Atmosphere, creatures, ambient, seed and every other field are kept.
 * Layout data lives in ./art-correction-layouts.mjs so the art direction is reviewable as data. Run
 * `npm run format` afterwards (canonical JSON). Everything stays meta.status "provisional" — this tool never
 * touches approved/ and never sets any status.
 */
import fs from 'node:fs';
import path from 'node:path';
import { LAYOUTS } from './art-correction-layouts.mjs';

const ROOT = process.cwd();
const objects = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/objects.json'), 'utf8')).objects;
const sources = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/trees/sources.json'), 'utf8'));
const materialsFile = path.join(ROOT, 'content/materials.json');
const materials = JSON.parse(fs.readFileSync(materialsFile, 'utf8'));

const sourceOf = (objectId) => {
  const mesh = objects[objectId]?.visual?.mesh ?? '';
  const m = /tree_([a-z0-9]+)\.(?:runtime|fidelity)\.glb$/.exec(mesh);
  const s = m && sources.find((x) => x.runtimeId === m[1]);
  if (!s) throw new Error(`${objectId}: no owner source for visual mesh "${mesh}"`);
  return { source: s.file, runtime: mesh };
};

const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(LAYOUTS);
for (const id of ids) {
  const L = LAYOUTS[id];
  if (!L) throw new Error(`no layout for ${id}`);
  const file = path.join(ROOT, 'content/scenes', id + '.json');
  const scene = JSON.parse(fs.readFileSync(file, 'utf8'));
  const seen = new Set();
  scene.tiles = L.tiles.map(([tid, type, x, z, rot, slots]) => {
    if (seen.has(x + ',' + z)) throw new Error(`${id}: two tiles at ${x},${z}`);
    seen.add(x + ',' + z);
    const out = {};
    for (const [slot, spec] of Object.entries(slots)) {
      const [object, variant, r = 0, scale = 1, offset = [0, 0]] = spec;
      if (!objects[object]) throw new Error(`${id}.${tid}.${slot}: unknown object ${object}`);
      const v = variant ?? objects[object].defaultVariant;
      if (!objects[object].variants[v]) throw new Error(`${id}.${tid}.${slot}: ${object} has no variant ${v}`);
      out[slot] = { object, variant: v, rot: r, scale, offset };
    }
    return { id: tid, nameKey: `place.${tid}.name`, type, x, z, rot, level: 0, slots: out };
  });
  if (scene.tiles.length !== 9) throw new Error(`${id}: ${scene.tiles.length} tiles`);
  scene.treeSelection = L.trees.map(([object, role, note]) => ({
    object, role, ...sourceOf(object), representation: 'mesh', status: 'provisional', note,
  }));
  fs.writeFileSync(file, JSON.stringify(scene, null, 2) + '\n');
  if (L.dye !== undefined) materials.gardens[id].dye = L.dye;
  console.log('wrote', id, scene.tiles.map((t) => `${t.x}${t.z}:${t.type}`).join(' '));
}
fs.writeFileSync(materialsFile, JSON.stringify(materials, null, 2) + '\n');
