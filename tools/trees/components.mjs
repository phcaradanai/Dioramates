// Read-only: welded-vertex connected components, height profile, colour class per component (bark vs foliage).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const out = {};
for (const f of process.argv.slice(2)) {
  const doc = await io.read(`assets/models_mesh/${f}`);
  const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
  const pos = prim.getAttribute('POSITION').getArray(), uv = prim.getAttribute('TEXCOORD_0').getArray(), idx = prim.getIndices().getArray();
  const n = pos.length / 3;
  // weld by quantised position
  const key = new Map(); const rep = new Int32Array(n);
  for (let i = 0; i < n; i++) { const k = `${Math.round(pos[3*i]*1e5)},${Math.round(pos[3*i+1]*1e5)},${Math.round(pos[3*i+2]*1e5)}`; const r = key.get(k); if (r === undefined) { key.set(k, i); rep[i] = i; } else rep[i] = r; }
  const par = new Int32Array(n); for (let i = 0; i < n; i++) par[i] = i;
  const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  for (let t = 0; t < idx.length; t += 3) { const a = find(rep[idx[t]]), b = find(rep[idx[t+1]]), c = find(rep[idx[t+2]]); par[b] = a; par[find(c)] = a; }
  const tex = doc.getRoot().listTextures().find((t) => !t.getName().includes('normal') && !t.getName().includes('metallic'));
  const img = await sharp(Buffer.from(tex.getImage())).raw().toBuffer({ resolveWithObject: true });
  const W = img.info.width, H = img.info.height, C = img.info.channels;
  const comps = new Map();
  for (let t = 0; t < idx.length; t += 3) {
    const v = idx[t], r = find(rep[v]);
    let c = comps.get(r); if (!c) { c = { tris: 0, min: [1e9,1e9,1e9], max: [-1e9,-1e9,-1e9], rgb: [0,0,0], s: 0 }; comps.set(r, c); }
    c.tris++;
    for (let k = 0; k < 3; k++) { const vi = idx[t+k]; for (let a = 0; a < 3; a++) { const p = pos[3*vi+a]; if (p < c.min[a]) c.min[a] = p; if (p > c.max[a]) c.max[a] = p; } }
    const u = uv[2*v], w = uv[2*v+1]; const x = Math.min(W-1, Math.max(0, Math.floor(u*W))), y = Math.min(H-1, Math.max(0, Math.floor((w)*H)));
    const o = (y*W+x)*C; c.rgb[0]+=img.data[o]; c.rgb[1]+=img.data[o+1]; c.rgb[2]+=img.data[o+2]; c.s++;
  }
  const list = [...comps.values()].map((c) => ({ tris: c.tris, min: c.min.map((v) => +v.toFixed(3)), max: c.max.map((v) => +v.toFixed(3)), rgb: c.rgb.map((v) => Math.round(v / c.s)) })).sort((a, b) => b.tris - a.tris);
  out[f] = { components: list.length, top: list.slice(0, 8), small: list.filter((c) => c.tris < 1000).length, tinyTris: list.filter((c) => c.tris < 1000).reduce((s, c) => s + c.tris, 0), totalTris: list.reduce((s, c) => s + c.tris, 0) };
  console.log(f, 'components', list.length, 'top', JSON.stringify(list.slice(0, 5)), 'under1000:', out[f].small);
}
writeFileSync('reports/tree-motion/components.json', JSON.stringify(out, null, 1));
