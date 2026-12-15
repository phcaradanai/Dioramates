// Derive a runtime tree GLB from an untouched original (never writes the original).
// usage: node tools/trees/prep.mjs v1 [--tris 120000] [--tex 2048]
//  - bakes the node transform + metric scale (1 unit = 1 m), keeps ground pivot at y=0, centred in xz
//  - meshopt-simplifies (positions+UV weld first), downsizes textures to webp
//  - bakes `_WIND` (vec4): x trunk bend, y branch weight, z foliage flutter, w phase  (see src/render/treeMotion.ts)
//  - writes <out>/tree_vN.runtime.glb and tree_vN.prep.json (stats, bark colour estimate)
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, textureCompress, prune, dedup } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { TREES } from './trees.mjs';
import { sourceFor, sourcePath } from './source.mjs';

await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const id = process.argv[2] ?? 'v1';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? +process.argv[i + 1] : d; };
const T = TREES[id];
if (!T) throw new Error(`unknown tree id ${id}; expected ${Object.keys(TREES).join(', ')}`);
const source = sourceFor(id);
const targetTris = arg('--tris', 120000);
const texSize = arg('--tex', 2048);
const outDir = 'public/assets/environment/tree-lab';
mkdirSync(outDir, { recursive: true });

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(sourcePath(id));
const root = doc.getRoot();
const node = root.listScenes()[0].listChildren().find((n) => n.getMesh()) ?? root.listNodes().find((n) => n.getMesh());
const mesh = node.getMesh();
const prim = mesh.listPrimitives()[0];

// ── 1. bake transform, scale, ground pivot ──────────────────────────────
{
  const wm = node.getWorldMatrix();
  const pos = prim.getAttribute('POSITION'); const nor = prim.getAttribute('NORMAL');
  const sc = Math.hypot(wm[0], wm[1], wm[2]);
  const p = [0, 0, 0];
  let minY = Infinity, minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, maxY = -Infinity;
  const n = pos.getCount();
  const raw = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos.getElement(i, p);
    const x = wm[0] * p[0] + wm[4] * p[1] + wm[8] * p[2] + wm[12];
    const y = wm[1] * p[0] + wm[5] * p[1] + wm[9] * p[2] + wm[13];
    const z = wm[2] * p[0] + wm[6] * p[1] + wm[10] * p[2] + wm[14];
    raw[i * 3] = x; raw[i * 3 + 1] = y; raw[i * 3 + 2] = z;
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
  }
  const s = T.height / (maxY - minY);
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  // trunk axis = centroid of the lowest 4% of the height band (the roots/trunk base)
  for (let i = 0; i < n; i++) pos.setElement(i, [(raw[i * 3] - cx) * s, (raw[i * 3 + 1] - minY) * s, (raw[i * 3 + 2] - cz) * s]);
  const q = [wm[0], wm[1], wm[2], wm[4], wm[5], wm[6], wm[8], wm[9], wm[10]].map((v) => v / sc);
  const nn = [0, 0, 0];
  for (let i = 0; i < nor.getCount(); i++) {
    nor.getElement(i, nn);
    const x = q[0] * nn[0] + q[3] * nn[1] + q[6] * nn[2], y = q[1] * nn[0] + q[4] * nn[1] + q[7] * nn[2], z = q[2] * nn[0] + q[5] * nn[1] + q[8] * nn[2];
    const l = Math.hypot(x, y, z) || 1; nor.setElement(i, [x / l, y / l, z / l]);
  }
  node.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  node.setName(`tree_${id}`);
  T.scaleApplied = s;
}

// ── 2. simplify ─────────────────────────────────────────────────────────
const trisBefore = prim.getIndices().getCount() / 3;
await doc.transform(weld({ tolerance: 1e-5 }), simplify({ simplifier: MeshoptSimplifier, ratio: targetTris / trisBefore, error: 0.01, lockBorder: false }), prune(), dedup());
const prim2 = root.listMeshes()[0].listPrimitives()[0];
const trisAfter = prim2.getIndices().getCount() / 3;

// ── 3. textures ─────────────────────────────────────────────────────────
// sample base colour BEFORE resizing for the wind classification (use a 1024 copy)
const mat = prim2.getMaterial();
const baseTex = mat.getBaseColorTexture();
const small = await sharp(Buffer.from(baseTex.getImage())).resize(1024, 1024, { fit: 'fill' }).removeAlpha().raw().toBuffer();
await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [texSize, texSize], quality: 90 }));

// ── 4. wind attribute ───────────────────────────────────────────────────
const pos = prim2.getAttribute('POSITION'), uv = prim2.getAttribute('TEXCOORD_0');
const n = pos.getCount();
const P = new Float32Array(n * 3), C = new Float32Array(n * 3);
const v = [0, 0, 0], t = [0, 0];
for (let i = 0; i < n; i++) {
  pos.getElement(i, v); P.set(v, i * 3);
  uv.getElement(i, t);
  const u = ((t[0] % 1) + 1) % 1, w = ((t[1] % 1) + 1) % 1;
  const px = Math.min(1023, Math.floor(u * 1024)), py = Math.min(1023, Math.floor(w * 1024));
  const o = (py * 1024 + px) * 3;
  C[i * 3] = small[o] / 255; C[i * 3 + 1] = small[o + 1] / 255; C[i * 3 + 2] = small[o + 2] / 255;
}
const H = T.height;
// Estimate the trunk axis from a low relative-height band, independent of the source's centring and scale.
let ax = 0, az = 0, an = 0;
for (let i = 0; i < n; i++) if (P[i * 3 + 1] > 0.05 * H && P[i * 3 + 1] < 0.18 * H) { ax += P[i * 3]; az += P[i * 3 + 2]; an++; }
if (!an) for (let i = 0; i < n; i++) if (P[i * 3 + 1] < 0.12 * H) { ax += P[i * 3]; az += P[i * 3 + 2]; an++; }
ax /= an || 1; az /= an || 1;
// Bark reference: low vertices close to the estimated axis; wider radius supports broad trunks and roots.
let br = 0, bg = 0, bb = 0, bn = 0;
for (let i = 0; i < n; i++) if (P[i * 3 + 1] > 0.08 * H && P[i * 3 + 1] < 0.28 * H && Math.hypot(P[i * 3] - ax, P[i * 3 + 2] - az) < 0.38) { br += C[i * 3]; bg += C[i * 3 + 1]; bb += C[i * 3 + 2]; bn++; }
br /= bn || 1; bg /= bn || 1; bb /= bn || 1;
const sstep = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const wind = new Float32Array(n * 4);
let leafN = 0;
for (let i = 0; i < n; i++) {
  const x = P[i * 3] - ax, y = P[i * 3 + 1], z = P[i * 3 + 2] - az;
  const r = Math.hypot(x, z);
  const hn = y / H;
  // colour distance from bark (luma-normalised so shadowed bark is still bark)
  const dr = C[i * 3] - br, dg = C[i * 3 + 1] - bg, db = C[i * 3 + 2] - bb;
  const dist = Math.hypot(dr, dg, db);
  const colourLeaf = sstep(T.leafColour[0], T.leafColour[1], dist);
  // geometric prior: leaves only above the crown start and away from the trunk core
  const above = sstep(T.crownStart - 0.05, T.crownStart + 0.1, hn);
  const leaf = colourLeaf * above;
  if (leaf > 0.5) leafN++;
  // trunk bend: zero in the roots/lower trunk, grows ~quadratically towards the top
  const bend = (T.trunkScale ?? 1) * Math.pow(sstep(T.rootHold, 1.0, hn), 1.6);
  // branch weight: distance from the trunk axis in the crown, so outer limbs move more than the core
  const branch = (T.branchScale ?? 1) * sstep(0.04, T.crownRadius, r) * sstep(T.rootHold, T.crownStart + 0.15, hn) * (0.35 + 0.65 * hn);
  // foliage flutter: leafy surface far from the axis, strongest at the outer rim
  const flutter = (T.flutterScale ?? 1) * leaf * (0.3 + 0.7 * sstep(0.1, T.crownRadius, r)) * (0.5 + 0.5 * hn);
  // coherent phase: swirl around the axis + height, so neighbouring clumps move together but not the whole tree
  const phase = ((Math.atan2(z, x) / (2 * Math.PI) + 0.5) * 0.75 + hn * 0.9 + r * 0.35) % 1;
  wind.set([bend, Math.min(1, branch), Math.min(1, flutter), phase], i * 4);
}
const acc = doc.createAccessor('wind').setType('VEC4').setArray(wind);
prim2.setAttribute('_WIND', acc);

// ── 4b. skeleton: root + trunk chain + K branch bones, each with a tip bone ─────────────────
// Rest pose is world-axis aligned (identity rotations) so the runtime can bend a bone about any horizontal axis.
const bones = []; // {name,parent,head:[x,y,z],tier}
const addBone = (name, parent, head, tier, tail) => { bones.push({ name, parent, head: head.map((x) => +x.toFixed(5)), tier, tail: tail.map((x) => +x.toFixed(5)) }); return bones.length - 1; };
const rootI = addBone('root', -1, [ax, 0, az], 'root', [ax, 0.2 * H, az]);
const trunkI = [];
for (let k = 0; k < 5; k++) trunkI.push(addBone(`trunk_${k}`, k === 0 ? rootI : trunkI[k - 1], [ax, 0.2 * k * H, az], 'trunk', [ax, 0.2 * (k + 1) * H, az]));
// k-means over crown vertices (farthest-point init: deterministic)
const crown = [];
for (let i = 0; i < n; i++) { const hn = P[i * 3 + 1] / H; if (hn > T.crownStart && Math.hypot(P[i * 3] - ax, P[i * 3 + 2] - az) > 0.2) crown.push(i); }
const K = T.branches ?? 10;
const cent = [];
{
  const d3 = (i, c) => Math.hypot(P[i * 3] - c[0], (P[i * 3 + 1] - c[1]) * 0.8, P[i * 3 + 2] - c[2]);
  let first = crown[0]; for (const i of crown) if (P[i * 3 + 1] > P[first * 3 + 1]) first = i;
  cent.push([P[first * 3], P[first * 3 + 1], P[first * 3 + 2]]);
  const mind = new Float32Array(crown.length).fill(Infinity);
  while (cent.length < K) {
    let best = -1, bd = -1;
    crown.forEach((i, j) => { mind[j] = Math.min(mind[j], d3(i, cent[cent.length - 1])); if (mind[j] > bd) { bd = mind[j]; best = i; } });
    cent.push([P[best * 3], P[best * 3 + 1], P[best * 3 + 2]]);
  }
  for (let it = 0; it < 12; it++) {
    const sum = cent.map(() => [0, 0, 0, 0]);
    for (const i of crown) { let bj = 0, bd = Infinity; cent.forEach((c, j) => { const d = d3(i, c); if (d < bd) { bd = d; bj = j; } }); const s = sum[bj]; s[0] += P[i * 3]; s[1] += P[i * 3 + 1]; s[2] += P[i * 3 + 2]; s[3]++; }
    sum.forEach((s, j) => { if (s[3]) cent[j] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
  }
}
const branchInfo = [];
cent.forEach((c, j) => {
  const ay = Math.min(0.8 * H, Math.max(0.4 * H, c[1] * 0.75));
  const a = [ax, ay, az];
  const parentK = Math.min(4, Math.floor(ay / (0.2 * H)));
  const mid = [a[0] + (c[0] - a[0]) * 0.55, a[1] + (c[1] - a[1]) * 0.55, a[2] + (c[2] - a[2]) * 0.55];
  const end = [a[0] + (c[0] - a[0]) * 1.3, a[1] + (c[1] - a[1]) * 1.3, a[2] + (c[2] - a[2]) * 1.3];
  const bi = addBone(`branch_${j}`, trunkI[parentK], a, 'branch', mid);
  const ti = addBone(`tip_${j}`, bi, mid, 'tip', end);
  branchInfo.push({ bi, ti, c });
});
// weights: inverse-distance to bone segments, top 4. Roots/lower trunk are held by root + trunk_0 only.
const segDist = (i, b) => {
  const [hx, hy, hz] = b.head, [tx, ty, tz] = b.tail;
  const dx = tx - hx, dy = ty - hy, dz = tz - hz, L2 = dx * dx + dy * dy + dz * dz || 1;
  const t = Math.min(1, Math.max(0, ((P[i * 3] - hx) * dx + (P[i * 3 + 1] - hy) * dy + (P[i * 3 + 2] - hz) * dz) / L2));
  return Math.hypot(P[i * 3] - (hx + dx * t), P[i * 3 + 1] - (hy + dy * t), P[i * 3 + 2] - (hz + dz * t));
};
const J = new Uint16Array(n * 4), W = new Float32Array(n * 4);
for (let i = 0; i < n; i++) {
  const hn = P[i * 3 + 1] / H;
  const free = sstep(T.rootHold, T.rootHold + 0.12, hn);
  const cand = bones.map((b, k) => {
    let w = 1 / Math.pow(segDist(i, b) + 0.1, 3);
    if (b.tier === 'root') w *= 1 - free; else if (k !== trunkI[0]) w *= free;
    if (b.tier === 'tip') w *= 0.7 + 0.6 * wind[i * 4 + 2];
    return [k, w];
  }).sort((p, q) => q[1] - p[1]).slice(0, 4);
  const sum = cand.reduce((s, c) => s + c[1], 0) || 1;
  cand.forEach(([k, w], s) => { J[i * 4 + s] = k; W[i * 4 + s] = w / sum; });
}
{
  const jn = bones.map((b) => doc.createNode(b.name));
  bones.forEach((b, k) => {
    const ph = b.parent < 0 ? [0, 0, 0] : bones[b.parent].head;
    jn[k].setTranslation(b.head.map((v, a) => v - ph[a]));
    if (b.parent >= 0) jn[b.parent].addChild(jn[k]);
  });
  const ibm = new Float32Array(bones.length * 16);
  bones.forEach((b, k) => { ibm.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -b.head[0], -b.head[1], -b.head[2], 1], k * 16); });
  const skin = doc.createSkin('tree_rig').setSkeleton(jn[0]).setInverseBindMatrices(doc.createAccessor('ibm').setType('MAT4').setArray(ibm));
  jn.forEach((j) => skin.addJoint(j));
  root.listScenes()[0].addChild(jn[0]);
  node.setSkin(skin);
  prim2.setAttribute('JOINTS_0', doc.createAccessor('joints').setType('VEC4').setArray(J));
  prim2.setAttribute('WEIGHTS_0', doc.createAccessor('weights').setType('VEC4').setArray(W));
}

// ── 4c. anchors: asset-local, bound to a bone + the nearest wind sample so they follow either technique ──
const nearest = (p) => { let bi = 0, bd = Infinity; for (let i = 0; i < n; i += 3) { const d = (P[i * 3] - p[0]) ** 2 + (P[i * 3 + 1] - p[1]) ** 2 + (P[i * 3 + 2] - p[2]) ** 2; if (d < bd) { bd = d; bi = i; } } return bi; };
const anchors = [];
const mkAnchor = (id, kind, p, bone, radius, extra = {}) => {
  const vi = nearest(p);
  anchors.push({ id, kind, position: p.map((x) => +x.toFixed(4)), bone, radius, wind: [...wind.slice(vi * 4, vi * 4 + 4)].map((x) => +x.toFixed(4)), ...extra });
};
const ranked = branchInfo.map((b) => b).sort((p, q) => q.c[1] - p.c[1]);
const fallKind = id === 'v3' ? 'petal-fall' : 'leaf-fall';
ranked.slice(0, 4).forEach((b, k) => mkAnchor(`${fallKind}_${k}`, fallKind, [b.c[0], b.c[1] - 0.25, b.c[2]], bones[b.bi].name, 0.45));
const outer = [...branchInfo].sort((p, q) => Math.hypot(q.c[0] - ax, q.c[2] - az) - Math.hypot(p.c[0] - ax, p.c[2] - az));
outer.slice(0, 3).forEach((b, k) => mkAnchor(`rain-drip_${k}`, 'rain-drip', [b.c[0], b.c[1] - 0.45, b.c[2]], bones[b.ti].name, 0.12));
ranked.slice(0, 3).forEach((b, k) => mkAnchor(`snow-cap_${k}`, 'snow-accumulation', [b.c[0], b.c[1] + 0.35, b.c[2]], bones[b.bi].name, 0.6));
mkAnchor('insect-perch_0', 'insect-perch', [outer[0].c[0] * 0.8 + ax * 0.2, outer[0].c[1], outer[0].c[2] * 0.8 + az * 0.2], bones[outer[0].ti].name, 0.1);
mkAnchor('creature-shelter_0', 'creature-shelter', [ax + 0.9, 0.0, az + 0.2], 'root', 0.9);

// ── 5. write ────────────────────────────────────────────────────────────
// ── 5. write ────────────────────────────────────────────────────────────
const b = getBounds(root.listScenes()[0]);
const out = `${outDir}/tree_${id}.runtime.glb`;
await io.write(out, doc);
const rootLimit = Math.min(0.35, 0.12 * H);
const rootBounds = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
let rootFootprintRadius = 0, rootVertices = 0;
for (let i = 0; i < n; i++) if (P[i * 3 + 1] <= rootLimit) {
  const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
  rootBounds.min[0] = Math.min(rootBounds.min[0], x); rootBounds.max[0] = Math.max(rootBounds.max[0], x);
  rootBounds.min[1] = Math.min(rootBounds.min[1], y); rootBounds.max[1] = Math.max(rootBounds.max[1], y);
  rootBounds.min[2] = Math.min(rootBounds.min[2], z); rootBounds.max[2] = Math.max(rootBounds.max[2], z);
  rootFootprintRadius = Math.max(rootFootprintRadius, Math.hypot(x - ax, z - az));
  rootVertices++;
}
const channelStats = Array.from({ length: 4 }, (_, channel) => {
  let min = Infinity, max = -Infinity, sum = 0;
  for (let i = channel; i < wind.length; i += 4) { const value = wind[i]; min = Math.min(min, value); max = Math.max(max, value); sum += value; }
  return { min: +min.toFixed(5), max: +max.toFixed(5), mean: +(sum / n).toFixed(5) };
});
const info = {
  id, name: source.name, source: source.file, sourceSha256: source.sha256, originalBytes: source.bytes,
  runtime: out, runtimeBytes: statSync(out).size,
  trisBefore, trisAfter, originalTriangles: trisBefore, runtimeTriangles: trisAfter,
  vertsAfter: n, texSize, bounds: b, height: H, rootFootprintRadius: +rootFootprintRadius.toFixed(5), rootBounds, rootVertexCount: rootVertices,
  materialNames: root.listMaterials().map((material) => material.getName()),
  scaleApplied: T.scaleApplied, metersPerSourceUnit: T.scaleApplied,
  trunkAxis: [ax, az], barkRef: [br, bg, bb], leafVertsFrac: leafN / n,
  windChannelStats: channelStats,
  pivot: 'ground-centre', bones, windChannels: ['trunkBend', 'branchWeight', 'foliageFlutter', 'phase'],
  prep: { rootHold: T.rootHold, crownStart: T.crownStart, crownRadius: T.crownRadius, leafColour: T.leafColour, trunkScale: T.trunkScale, branchScale: T.branchScale, flutterScale: T.flutterScale },
};
writeFileSync(`${outDir}/tree_${id}.prep.json`, JSON.stringify(info, null, 1));
const motionPath = `${outDir}/tree_${id}.motion.json`;
if (!existsSync(motionPath) || process.argv.includes('--reset')) {
  writeFileSync(motionPath, JSON.stringify({ version: 1, tree: id, status: 'provisional', mode: T.mode ?? 'B', preset: 'gentleBreeze', params: null, regions: null, bones: {}, anchors }, null, 1));
}
console.log(JSON.stringify(info));
