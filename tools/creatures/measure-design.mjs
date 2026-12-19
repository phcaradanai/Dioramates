import fs from 'node:fs';
import * as THREE from 'three';

// Read the authored glTF position bounds in world space without decoding textures.
export function measureDesign(bytes) {
  const json = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
  const nodes = json.nodes ?? [];
  const bounds = [];
  const visit = (index, parent) => {
    const n = nodes[index];
    const local = n.matrix ? new THREE.Matrix4().fromArray(n.matrix) : new THREE.Matrix4().compose(
      new THREE.Vector3().fromArray(n.translation ?? [0, 0, 0]),
      new THREE.Quaternion().fromArray(n.rotation ?? [0, 0, 0, 1]),
      new THREE.Vector3().fromArray(n.scale ?? [1, 1, 1]),
    );
    const world = parent.clone().multiply(local);
    if (n.mesh !== undefined) {
      const mesh = json.meshes[n.mesh];
      const box = new THREE.Box3();
      for (const primitive of mesh.primitives) {
        const a = json.accessors[primitive.attributes.POSITION];
        if (a?.min && a?.max) box.union(new THREE.Box3(new THREE.Vector3().fromArray(a.min), new THREE.Vector3().fromArray(a.max)).applyMatrix4(world));
      }
      if (!box.isEmpty()) bounds.push({ name: n.name ?? mesh.name ?? '', box });
    }
    for (const child of n.children ?? []) visit(child, world);
  };
  for (const root of json.scenes[json.scene ?? 0].nodes ?? []) visit(root, new THREE.Matrix4());
  const union = (items) => items.reduce((b, x) => b.union(x.box), new THREE.Box3());
  const body = union(bounds.filter((x) => /_body$/i.test(x.name)));
  const eyes = bounds.filter((x) => /_eye_[lr]$/i.test(x.name)).map((x) => ({ name: x.name, ...describe(x.box) }));
  const cheeks = bounds.filter((x) => /_cheek_[lr]$/i.test(x.name)).map((x) => ({ name: x.name, ...describe(x.box) }));
  const mouth = union(bounds.filter((x) => /_mouth$/i.test(x.name)));
  return { body: describe(body), eyes, cheeks, mouth: mouth.isEmpty() ? null : describe(mouth), total: describe(union(bounds)) };
}

function describe(box) {
  return { size: box.getSize(new THREE.Vector3()).toArray(), center: box.getCenter(new THREE.Vector3()).toArray() };
}

if (process.argv[1] && new URL(import.meta.url).pathname.replace(/^\/(.:)/, '$1') === process.argv[1].replaceAll('\\', '/')) {
  const families = JSON.parse(fs.readFileSync('content/creatures/families.json', 'utf8')).families;
  const result = {};
  for (const [family, def] of Object.entries(families)) {
    for (const variant of Object.values(def.variants ?? {})) {
      result[variant.id] = { family, ...measureDesign(fs.readFileSync(`public/${variant.glb}`)) };
    }
  }
  const out = process.argv[2];
  if (out) fs.writeFileSync(out, JSON.stringify(result, null, 2) + '\n');
  else for (const [id, m] of Object.entries(result)) console.log(id, m.body.size.map((v) => v.toFixed(3)).join(' × '), 'eyes', m.eyes.length, 'cheeks', m.cheeks.length, 'mouth', !!m.mouth);
}
