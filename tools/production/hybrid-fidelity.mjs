// Hybrid fidelity evidence: untouched originals in assets/models_mesh/trees/ against the shipped runtime GLBs
// (public/assets/environment/tree-lab/*.runtime.glb) and the legacy baked impostors (public/assets/environment/visuals/*).
// Originals and runtime.glb are only ever read.
//
//   node tools/production/hybrid-fidelity.mjs audit [v1 v2 ...]      asset-level numbers: geometry, textures, transform, recipe
//                                                                    -> reports/hybrid/fidelity/runtime-asset-audit.json
//   node tools/production/hybrid-fidelity.mjs fallback [v1 ...]      write the lossless source delivery
//                                                                    -> public/assets/environment/tree-lab/tree_vN.fidelity.glb (+ .json)
//        flags: --out=<dir> (default the tree-lab folder)
//
// Real-renderer captures live in tools/production/hybrid-fidelity-capture.mjs.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { TREES } from '../trees/trees.mjs';
import { sourcePath } from '../trees/source.mjs';
import { componentCount, percentiles, PointGrid, sampleSurface, TriangleGrid } from './hybrid-fidelity-geometry.mjs';

const root = resolve(import.meta.dirname, '../..');
const OUT = resolve(root, 'reports/hybrid/fidelity');
const SCRATCH = resolve(root, 'reports/tmp/hybrid-fidelity');
const [command = 'audit', ...rest] = process.argv.slice(2);
const flags = Object.fromEntries(rest.filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? true]; }));
const ids = rest.filter((a) => /^v\d$/.test(a));
const trees = ids.length ? ids : Object.keys(TREES);
mkdirSync(OUT, { recursive: true });
mkdirSync(SCRATCH, { recursive: true });

const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const round = (v, d = 4) => (typeof v === 'number' && Number.isFinite(v) ? +v.toFixed(d) : v);
const originalPath = (id) => sourcePath(id);
const runtimePath = (id) => resolve(root, `public/assets/environment/tree-lab/tree_${id}.runtime.glb`);
const recipePath = (id) => resolve(root, `public/assets/environment/visuals/tree_${id}/impostor.json`);

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = () => new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

/** Every primitive of a document, positions in the node's world frame, as one triangle soup. */
function soup(doc, transform) {
  const positions = [];
  const indices = [];
  let base = 0;
  const attrs = new Set();
  let tris = 0;
  for (const scene of doc.getRoot().listScenes()) scene.traverse((node) => {
    const mesh = node.getMesh();
    if (!mesh) return;
    const wm = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      const idx = prim.getIndices();
      prim.listSemantics().forEach((s) => attrs.add(s));
      const n = pos.getCount();
      const p = [0, 0, 0];
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        pos.getElement(i, p);
        const x = wm[0] * p[0] + wm[4] * p[1] + wm[8] * p[2] + wm[12];
        const y = wm[1] * p[0] + wm[5] * p[1] + wm[9] * p[2] + wm[13];
        const z = wm[2] * p[0] + wm[6] * p[1] + wm[10] * p[2] + wm[14];
        const t = transform ? transform([x, y, z]) : [x, y, z];
        arr[i * 3] = t[0]; arr[i * 3 + 1] = t[1]; arr[i * 3 + 2] = t[2];
      }
      positions.push(arr);
      const ia = idx ? idx.getArray() : Uint32Array.from({ length: n }, (_, i) => i);
      indices.push(Uint32Array.from(ia, (v) => v + base));
      tris += ia.length / 3;
      base += n;
    }
  });
  const pos = new Float32Array(base * 3);
  let o = 0;
  for (const a of positions) { pos.set(a, o); o += a.length; }
  const idx = new Uint32Array(tris * 3);
  o = 0;
  for (const a of indices) { idx.set(a, o); o += a.length; }
  return { pos, idx, tris, verts: base, attrs: [...attrs] };
}

/** Same metric transform tools/trees/prep.mjs applied (world matrix, uniform scale to height, centre xz, ground y=0). */
function prepTransform(doc, height) {
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  soup(doc).pos.forEach((v, i) => {
    const k = i % 3;
    if (k === 0) { minX = Math.min(minX, v); maxX = Math.max(maxX, v); }
    else if (k === 1) { minY = Math.min(minY, v); maxY = Math.max(maxY, v); }
    else { minZ = Math.min(minZ, v); maxZ = Math.max(maxZ, v); }
  });
  const s = height / (maxY - minY);
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  return { scale: s, apply: ([x, y, z]) => [(x - cx) * s, (y - minY) * s, (z - cz) * s], bounds: { min: [minX, minY, minZ], max: [maxX, maxY, maxZ] } };
}

async function imageInfo(tex) {
  const bytes = tex.getImage();
  const meta = await sharp(Buffer.from(bytes)).metadata();
  return { name: tex.getName(), mime: tex.getMimeType(), bytes: bytes.byteLength, width: meta.width, height: meta.height, channels: meta.channels, depth: meta.depth, hasAlpha: meta.hasAlpha, space: meta.space };
}

async function materialInfo(doc) {
  const out = [];
  for (const m of doc.getRoot().listMaterials()) {
    const slots = {};
    for (const [slot, tex] of [['baseColor', m.getBaseColorTexture()], ['normal', m.getNormalTexture()], ['metallicRoughness', m.getMetallicRoughnessTexture()], ['occlusion', m.getOcclusionTexture()], ['emissive', m.getEmissiveTexture()]]) {
      if (tex) slots[slot] = await imageInfo(tex);
    }
    const ext = {};
    for (const e of m.listExtensions()) ext[e.extensionName] = e.extensionName === 'KHR_materials_specular' ? { specularFactor: e.getSpecularFactor(), specularColorFactor: e.getSpecularColorFactor() } : true;
    out.push({
      name: m.getName(), doubleSided: m.getDoubleSided(), alphaMode: m.getAlphaMode(), alphaCutoff: m.getAlphaCutoff(),
      baseColorFactor: m.getBaseColorFactor().map((v) => round(v, 3)), metallicFactor: m.getMetallicFactor(), roughnessFactor: m.getRoughnessFactor(),
      normalScale: m.getNormalScale(), extensions: ext, textures: slots,
      samplers: [...new Set([m.getBaseColorTextureInfo(), m.getNormalTextureInfo(), m.getMetallicRoughnessTextureInfo()].filter(Boolean).map((i) => `${i.getMagFilter()}/${i.getMinFilter()}/${i.getWrapS()}/${i.getWrapT()}`))],
    });
  }
  return out;
}

function docInfo(doc, file) {
  const r = doc.getRoot();
  const scene = r.listScenes()[0];
  const { min, max } = getBounds(scene);
  const nodes = [];
  scene.traverse((n) => nodes.push({ name: n.getName(), mesh: !!n.getMesh(), skin: !!n.getSkin(), translation: n.getTranslation().map((v) => round(v, 5)), rotation: n.getRotation().map((v) => round(v, 5)), scale: n.getScale().map((v) => round(v, 5)) }));
  return {
    file: file.replace(root, '').replace(/\\/g, '/').replace(/^\//, ''), bytes: statSync(file).size,
    extensionsUsed: r.listExtensionsUsed().map((e) => e.extensionName), extensionsRequired: r.listExtensionsRequired().map((e) => e.extensionName),
    nodes: r.listNodes().length, meshes: r.listMeshes().length, skins: r.listSkins().length, animations: r.listAnimations().length,
    primitives: r.listMeshes().flatMap((m) => m.listPrimitives()).map((p) => ({ attributes: p.listSemantics(), mode: p.getMode(), indexed: !!p.getIndices(), indexComponent: p.getIndices()?.getComponentType(), indexCount: p.getIndices()?.getCount(), vertexCount: p.getAttribute('POSITION').getCount() })),
    sceneNodes: nodes, bounds: { min: min.map((v) => round(v, 5)), max: max.map((v) => round(v, 5)), size: max.map((v, i) => round(v - min[i], 5)) },
  };
}

const pct = (v) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, round(x, 6)]));

async function auditTree(id) {
  const t0 = Date.now();
  const io1 = io();
  const orig = await io1.read(originalPath(id));
  const rt = await io1.read(runtimePath(id));
  const T = TREES[id];
  const tx = prepTransform(orig, T.height);
  const o = soup(orig, tx.apply);
  const r = soup(rt);
  const origMat = await materialInfo(orig);
  const rtMat = await materialInfo(rt);
  const meshOrig = docInfo(orig, originalPath(id));
  const meshRt = docInfo(rt, runtimePath(id));

  // 1. Does the prep transform put the original exactly on the runtime vertices (simplify keeps existing positions)?
  const origPoints = new PointGrid(o.pos, 0.02);
  const vertexOffset = [];
  for (let i = 0; i < r.pos.length; i += 3) vertexOffset.push(origPoints.nearest(r.pos[i], r.pos[i + 1], r.pos[i + 2], 0.2));
  // 2. Surface distance, original surface to runtime surface and back (sampled)
  const SAMPLES = 150000;
  const so = sampleSurface(o.pos, o.idx, SAMPLES, 11);
  const sr = sampleSurface(r.pos, r.idx, SAMPLES, 12);
  const rtGrid = new TriangleGrid(r.pos, r.idx, 0.05);
  const origGrid = new TriangleGrid(o.pos, o.idx, 0.05);
  const fwd = [], back = [];
  for (let i = 0; i < SAMPLES; i++) {
    fwd.push(rtGrid.distance(so.points[i * 3], so.points[i * 3 + 1], so.points[i * 3 + 2], 0.5));
    back.push(origGrid.distance(sr.points[i * 3], sr.points[i * 3 + 1], sr.points[i * 3 + 2], 0.5));
  }
  const fwdStats = percentiles(fwd), backStats = percentiles(back);
  const mm = (s) => pct(Object.fromEntries(Object.entries(s).map(([k, v]) => [k, k === 'n' ? v : v * 1000])));
  // 3. Detail inventory
  const triArea = (S) => { const a = []; for (let t = 0; t < S.idx.length; t += 3) { const p = S.idx[t] * 3, q = S.idx[t + 1] * 3, w = S.idx[t + 2] * 3; const ux = S.pos[q] - S.pos[p], uy = S.pos[q + 1] - S.pos[p + 1], uz = S.pos[q + 2] - S.pos[p + 2], vx = S.pos[w] - S.pos[p], vy = S.pos[w + 1] - S.pos[p + 1], vz = S.pos[w + 2] - S.pos[p + 2]; a.push(0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx)); } return a; };
  const oa = triArea(o), ra = triArea(r);
  const edgeLen = (S) => { let sum = 0; for (let t = 0; t < S.idx.length; t += 3) { const p = S.idx[t] * 3, q = S.idx[t + 1] * 3; sum += Math.hypot(S.pos[p] - S.pos[q], S.pos[p + 1] - S.pos[q + 1], S.pos[p + 2] - S.pos[q + 2]); } return sum / (S.idx.length / 3); };
  const components = { original: componentCount(o.pos, o.idx, 1e-5), runtime: componentCount(r.pos, r.idx, 1e-5) };
  // 4. Texture fidelity: original base colour reduced to the runtime size vs the runtime base colour
  const textureCompare = {};
  for (const slot of ['baseColor', 'normal', 'metallicRoughness']) {
    const ot = orig.getRoot().listMaterials()[0][{ baseColor: 'getBaseColorTexture', normal: 'getNormalTexture', metallicRoughness: 'getMetallicRoughnessTexture' }[slot]]();
    const rtTex = rt.getRoot().listMaterials()[0][{ baseColor: 'getBaseColorTexture', normal: 'getNormalTexture', metallicRoughness: 'getMetallicRoughnessTexture' }[slot]]();
    if (!ot || !rtTex) { textureCompare[slot] = { original: !!ot, runtime: !!rtTex }; continue; }
    const rtImg = await sharp(Buffer.from(rtTex.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const ref = await sharp(Buffer.from(ot.getImage())).removeAlpha().resize(rtImg.info.width, rtImg.info.height, { kernel: 'lanczos3', fit: 'fill' }).raw().toBuffer();
    let se = 0, maxd = 0;
    const per = [0, 0, 0];
    for (let i = 0; i < ref.length; i++) { const d = ref[i] - rtImg.data[i]; se += d * d; per[i % 3] += d * d; maxd = Math.max(maxd, Math.abs(d)); }
    const rmse = Math.sqrt(se / ref.length);
    textureCompare[slot] = { comparedAt: [rtImg.info.width, rtImg.info.height], rmse8bit: round(rmse, 3), psnrDb: round(20 * Math.log10(255 / Math.max(rmse, 1e-9)), 2), maxAbs: maxd, rmsePerChannel: per.map((p) => round(Math.sqrt(p / (ref.length / 3)), 3)) };
  }
  // 5. Legacy impostor recipe against the current original
  const recipe = JSON.parse(readFileSync(recipePath(id), 'utf8'));
  const atlas = {};
  for (const f of ['color', 'nd']) {
    const file = resolve(root, `public/assets/environment/visuals/tree_${id}/${recipe.bake.files[f]}`);
    const m = await sharp(file).metadata();
    atlas[f] = { bytes: statSync(file).size, width: m.width, height: m.height, format: m.format };
  }
  const origSha = sha256(originalPath(id));
  const bake = recipe.bake;
  const impostor = {
    recipeSourceShaMatchesOriginal: recipe.source.sha256 === origSha, recipeSourceBytesMatch: recipe.source.bytes === statSync(originalPath(id)).size,
    frames: bake.frames, frameSize: bake.frameSize, elevationDeg: bake.elevationDeg, orthoMeters: bake.orthoMeters, depthRange: bake.depthRange,
    pixelsPerMetre: round(bake.frameSize / bake.orthoMeters, 2), metresPerPixel: round(bake.orthoMeters / bake.frameSize, 5),
    atlas, atlasPixels: atlas.color.width * atlas.color.height, coverage: bake.coverage, metersPerSourceUnit: bake.metersPerSourceUnit,
    metersPerSourceUnitMatchesPrep: Math.abs(bake.metersPerSourceUnit - tx.scale) < 1e-6,
  };

  const out = {
    tree: id, seconds: round((Date.now() - t0) / 1000, 1), targetHeightM: T.height,
    original: { ...meshOrig, sha256: origSha, triangles: o.tris, vertices: o.verts, attributes: o.attrs, materials: origMat },
    runtime: { ...meshRt, sha256: sha256(runtimePath(id)), triangles: r.tris, vertices: r.verts, attributes: r.attrs, materials: rtMat },
    prepTransform: { scale: round(tx.scale, 9), originalBoundsWorld: tx.bounds },
    triangleRetention: round(r.tris / o.tris, 5),
    vertexOnOriginal_mm: mm(percentiles(vertexOffset)),
    surfaceDeviation_mm: { originalToRuntime: mm(fwdStats), runtimeToOriginal: mm(backStats), hausdorffSampled: round(Math.max(fwdStats.max, backStats.max) * 1000, 3), samples: SAMPLES },
    surfaceArea_m2: { original: round(so.area, 4), runtime: round(sr.area, 4), runtimeOverOriginal: round(sr.area / so.area, 4) },
    triangleArea_mm2: { originalMedian: round(percentiles(oa).p50 * 1e6, 3), runtimeMedian: round(percentiles(ra).p50 * 1e6, 3) },
    meanEdgeLength_mm: { original: round(edgeLen(o) * 1000, 3), runtime: round(edgeLen(r) * 1000, 3) },
    connectedComponents: components,
    textureCompare, impostor,
  };
  console.log(`audit ${id} ${out.seconds}s tris ${o.tris} -> ${r.tris}`);
  return out;
}

if (command === 'audit') {
  const results = {};
  for (const id of trees) results[id] = await auditTree(id);
  const file = resolve(OUT, flags.tag ? `runtime-asset-audit-${flags.tag}.json` : 'runtime-asset-audit.json');
  writeFileSync(file, JSON.stringify({ at: new Date().toISOString(), tool: 'tools/production/hybrid-fidelity.mjs audit', trees: results }, null, 1));
  console.log(file);
}

// ───────────────────────────────────────────── lossless source delivery
// The original GLB, untouched: float32 POSITION/NORMAL/UV and indices lossless-encoded with EXT_meshopt_compression (filter NONE),
// the original PNG bytes unchanged, material (incl. KHR_materials_specular, doubleSided) unchanged, the node's own +90° X rotation
// unchanged. The only addition is one scene-root node carrying uniform scale and translation (the old prep normalisation:
// height to TREES[id].height, xz centred, ground at y=0). No weld, simplify, prune, dedup, quantize, skin or extra attribute.
const FIDELITY = (id) => resolve(flags.out ? resolve(flags.out) : resolve(root, 'public/assets/environment/tree-lab'), `tree_${id}.fidelity.glb`);

const sameArray = (a, b) => a.length === b.length && Buffer.compare(Buffer.from(a.buffer, a.byteOffset, a.byteLength), Buffer.from(b.buffer, b.byteOffset, b.byteLength)) === 0;

/** Order-independent checksum of the triangle multiset (vertex bit patterns). */
function triangleChecksum(S) {
  const bits = new Uint32Array(S.pos.buffer, S.pos.byteOffset, S.pos.length);
  const vh = (i) => { let h = 2166136261; for (let k = 0; k < 3; k++) { h ^= bits[i * 3 + k]; h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; };
  let s1 = 0, s2 = 0;
  for (let t = 0; t < S.idx.length; t += 3) {
    const h = [vh(S.idx[t]), vh(S.idx[t + 1]), vh(S.idx[t + 2])].sort((x, y) => x - y);
    s1 = (s1 + (Math.imul(h[0], 73856093) ^ Math.imul(h[1], 19349663) ^ Math.imul(h[2], 83492791))) >>> 0;
    s2 = (s2 + (Math.imul(h[2], 2654435761) ^ Math.imul(h[1], 40503) ^ Math.imul(h[0], 97))) >>> 0;
  }
  return `${S.tris}:${s1}:${s2}`;
}

async function fallbackTree(id) {
  const t0 = Date.now();
  const T = TREES[id];
  const src = originalPath(id);
  const dst = FIDELITY(id);
  const doc = await io().read(src);
  const norm = prepTransform(doc, T.height);
  const [cx, minY, cz] = [(norm.bounds.min[0] + norm.bounds.max[0]) / 2, norm.bounds.min[1], (norm.bounds.min[2] + norm.bounds.max[2]) / 2];
  const translation = [-cx * norm.scale, -minY * norm.scale, -cz * norm.scale];

  const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
  const rootNode = doc.createNode(`tree_${id}`).setScale([norm.scale, norm.scale, norm.scale]).setTranslation(translation);
  for (const child of scene.listChildren()) { scene.removeChild(child); rootNode.addChild(child); }
  scene.addChild(rootNode);

  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  mkdirSync(resolve(dst, '..'), { recursive: true });
  await io().write(dst, doc);

  // ── verification against a fresh read of the untouched original
  const A = await io().read(src);
  const B = await io().read(dst);
  const imgSha = (d) => d.getRoot().listTextures().map((t) => createHash('sha256').update(t.getImage()).digest('hex'));
  const imagesIdentical = JSON.stringify(imgSha(A)) === JSON.stringify(imgSha(B));
  const primsA = A.getRoot().listMeshes().flatMap((m) => m.listPrimitives());
  const primsB = B.getRoot().listMeshes().flatMap((m) => m.listPrimitives());
  const attributesBitIdentical = primsA.length === primsB.length && primsA.every((p, i) => {
    const q = primsB[i];
    const sems = p.listSemantics();
    return sems.length === q.listSemantics().length
      && sems.every((s) => q.getAttribute(s) && sameArray(p.getAttribute(s).getArray(), q.getAttribute(s).getArray()));
  });
  // the meshopt index codec may rotate the three indices of a triangle (winding is preserved); triangle order is kept
  const indicesSameWinding = primsA.length === primsB.length && primsA.every((p, i) => {
    const a = p.getIndices().getArray(), b = primsB[i].getIndices().getArray();
    if (a.length !== b.length) return false;
    for (let t = 0; t < a.length; t += 3) {
      const ok = (a[t] === b[t] && a[t + 1] === b[t + 1] && a[t + 2] === b[t + 2]) || (a[t] === b[t + 1] && a[t + 1] === b[t + 2] && a[t + 2] === b[t]) || (a[t] === b[t + 2] && a[t + 1] === b[t] && a[t + 2] === b[t + 1]);
      if (!ok) return false;
    }
    return true;
  });
  const SA = soup(A), SB = soup(B);
  // output world positions (node world matrices incl. the root scale/translation) against the old prep normalisation of the original
  let maxErr = 0;
  const raw = soup(A, norm.apply);
  for (let i = 0; i < raw.pos.length; i++) maxErr = Math.max(maxErr, Math.abs(raw.pos[i] - SB.pos[i]));
  const rawChecksum = triangleChecksum(soup(A));
  // triangle multiset of the file's local (pre-root) geometry: undo the root so it is comparable with the original's own node frame
  const localB = soup(await ungroup(B));
  const checks = {
    imagesByteIdentical: imagesIdentical,
    attributesBitIdentical,
    indicesSameTrianglesAndWinding: indicesSameWinding,
    triangleSetIdentical: triangleChecksum(localB) === rawChecksum,
    triangleCountOriginal: SA.tris, triangleCountFallback: SB.tris,
    vertexCountOriginal: SA.verts, vertexCountFallback: SB.verts,
    maxAbsWorldPositionErrorVsPrepNormalisation_m: maxErr,
    attributes: SB.attrs,
    extensionsUsed: B.getRoot().listExtensionsUsed().map((e) => e.extensionName),
    materialIdentical: JSON.stringify(await materialInfo(A)) === JSON.stringify(await materialInfo(B)),
    skins: B.getRoot().listSkins().length,
  };
  const bounds = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  for (let i = 0; i < SB.pos.length; i++) { const k = i % 3; bounds.min[k] = Math.min(bounds.min[k], SB.pos[i]); bounds.max[k] = Math.max(bounds.max[k], SB.pos[i]); }
  const meta = {
    tree: id, file: dst.replace(`${root}\\`, '').replaceAll('\\', '/'),
    bytes: statSync(dst).size, sha256: sha256(dst), originalBytes: statSync(src).size, originalSha256: sha256(src),
    root: { scale: norm.scale, translation, heightTarget_m: T.height },
    boundsMetres: { min: bounds.min.map((v) => round(v, 5)), max: bounds.max.map((v) => round(v, 5)) },
    checks,
    command: `node tools/production/hybrid-fidelity.mjs fallback ${id}`,
    seconds: round((Date.now() - t0) / 1000, 1),
  };
  writeFileSync(dst.replace(/\.glb$/, '.json'), JSON.stringify(meta, null, 1));
  console.log(`fallback ${id} ${(meta.bytes / 1e6).toFixed(1)} MB (original ${(meta.originalBytes / 1e6).toFixed(1)} MB) ${meta.seconds}s`, JSON.stringify({ ...checks, extensionsUsed: undefined, attributes: undefined }));
  return meta;
}

/** The same document with the root's scale/translation removed (children keep their own transform), for the local-frame comparison. */
async function ungroup(doc) {
  for (const scene of doc.getRoot().listScenes()) for (const n of scene.listChildren()) if (n.getName().startsWith('tree_') && !n.getMesh()) n.setScale([1, 1, 1]).setTranslation([0, 0, 0]);
  return doc;
}

if (command === 'fallback') {
  for (const id of trees) await fallbackTree(id);
}
