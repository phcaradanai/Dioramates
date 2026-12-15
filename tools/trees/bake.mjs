// Automated 3D -> 2.5D bake: original GLB -> (Blender, headless) supersampled albedo/normal/depth/mr passes per azimuth
// -> coverage-weighted resolve -> packed colour + normal/depth atlases + recipe. Regenerable from the original model.
// The editable `look`, `motion` and `anchors` blocks of an existing recipe survive a re-bake.
//   node tools/trees/bake.mjs <v1..v4> [--preset tree] [--frames N] [--size PX] [--quality lossless|webp-lossless|1..100]
//        [--padding PX] [--supersample N] [--samples N] [--elevation DEG] [--premultiplied|--straight]
//        [--out DIR] [--work DIR] [--keep-work]
// --size is the pixel size of ONE frame (atlas = cols x size by rows x size). --quality lossless writes bit-exact RGBA8 PNGs,
// a number writes lossy WebP (alpha always lossless). The last stdout line is one JSON result.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, openSync, readSync, closeSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { TREES } from './trees.mjs';
import { sourceFor, sourcePath } from './source.mjs';
import { encoder, packAtlas, parseQuality, quantiseFrame, readPass, resolveFrame } from './bake_pack.mjs';

const root = resolve(import.meta.dirname, '../..');
const args = process.argv.slice(2);
const id = args[0];
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i < 0 ? fallback : args[i + 1];
};
const flag = (name) => args.includes(`--${name}`);
const usage = `usage: bake.mjs <${Object.keys(TREES).join('|')}> [--preset tree] [--frames N] [--size PX] [--quality lossless|webp-lossless|1..100] [--padding PX] [--supersample N] [--samples N] [--elevation DEG] [--premultiplied|--straight] [--out DIR] [--work DIR] [--keep-work]`;
if (!id || !TREES[id]) throw new Error(usage);
const presetName = opt('preset', 'tree');
const preset = { ...JSON.parse(readFileSync(resolve(root, 'tools/trees/impostor-presets.json'), 'utf8'))[presetName] };
if (!preset.frames) throw new Error(`unknown preset ${presetName}`);
if (opt('frames')) preset.frames = Number(opt('frames'));
if (opt('size')) preset.frameSize = Number(opt('size'));
if (opt('elevation')) preset.elevationDeg = Number(opt('elevation'));
if (opt('supersample')) preset.supersample = Number(opt('supersample'));
if (opt('samples')) preset.samples = Number(opt('samples'));
const quality = parseQuality(opt('quality', preset.quality));
const S = preset.frameSize;
const padding = opt('padding') !== undefined ? Number(opt('padding')) : Math.round(S * preset.paddingFraction);
if (!Number.isInteger(S) || S < 16 || !Number.isInteger(preset.supersample) || preset.supersample < 1) throw new Error(`bad --size/--supersample\n${usage}`);
if (!(padding >= 1 && padding < S / 4)) throw new Error(`--padding must be 1..${S / 4} px`);
// colour is stored linearly premultiplied by default when the file is bit exact (lossless); lossy WebP stays straight alpha (legacy contract)
const premultiplied = flag('premultiplied') ? true : flag('straight') ? false : quality === 'lossless';

const src = sourcePath(id);
const out = resolve(opt('out', resolve(root, `public/assets/environment/visuals/tree_${id}`)));
const work = resolve(opt('work', resolve(root, `tmp/bake-${id}-${S}`)));
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
mkdirSync(out, { recursive: true });

/** The glTF material header of the original (read only). The bake honours what the source says and refuses what it cannot represent. */
function sourceMaterial(file) {
  const fd = openSync(file, 'r');
  const h = Buffer.alloc(20);
  readSync(fd, h, 0, 20, 0);
  const json = Buffer.alloc(h.readUInt32LE(12));
  readSync(fd, json, 0, json.length, 20);
  closeSync(fd);
  const g = JSON.parse(json.toString('utf8'));
  if (g.materials?.length !== 1) throw new Error(`${file}: expected exactly one material, found ${g.materials?.length}`);
  const m = g.materials[0];
  const pbr = m.pbrMetallicRoughness ?? {};
  const alphaMode = m.alphaMode ?? 'OPAQUE';
  if (alphaMode !== 'OPAQUE') throw new Error(`${file}: alphaMode ${alphaMode} is not supported by this bake (the sources are opaque)`);
  const transform = [pbr.baseColorTexture, m.normalTexture, pbr.metallicRoughnessTexture].some((t) => t?.extensions?.KHR_texture_transform);
  if (transform) throw new Error(`${file}: KHR_texture_transform is not supported by this bake`);
  return {
    alphaMode,
    doubleSided: m.doubleSided ?? false,
    baseColorFactor: pbr.baseColorFactor ?? [1, 1, 1, 1],
    metallicFactor: pbr.metallicFactor ?? 1,
    roughnessFactor: pbr.roughnessFactor ?? 1,
    normalScale: m.normalTexture?.scale ?? 1,
    specularColorFactor: m.extensions?.KHR_materials_specular?.specularColorFactor ?? [1, 1, 1],
    specularFactor: m.extensions?.KHR_materials_specular?.specularFactor ?? 1,
    extensionsUsed: g.extensionsUsed ?? [],
    textures: { baseColor: !!pbr.baseColorTexture, normal: !!m.normalTexture, metallicRoughness: !!pbr.metallicRoughnessTexture },
  };
}
const mat = sourceMaterial(src);
if (mat.normalScale !== 1) throw new Error(`normalTexture.scale ${mat.normalScale} is not supported by this bake`);

const t0 = Date.now();
const blender = process.env.BLENDER ?? 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe';
const params = { frames: preset.frames, elevationDeg: preset.elevationDeg, height: TREES[id].height, paddingFraction: padding / S, baseColorFactor: mat.baseColorFactor, normalMap: mat.textures.normal,
  sets: [{ name: '.', frameSize: S, supersample: preset.supersample, samples: preset.samples, filter: preset.filter, passes: ['albedo', 'normal', 'depth', 'mr'] }] };
const run = spawnSync(blender, ['-b', '--python', resolve(root, 'tools/trees/bake_impostor.py'), '--', src, work, JSON.stringify(params)], { encoding: 'utf8', maxBuffer: 1 << 28 });
if (run.status !== 0 || !run.stdout.includes('BAKE_OK')) throw new Error(`blender bake failed:\n${run.stdout.slice(-1500)}\n${run.stderr.slice(-800)}`);
const renderSeconds = (Date.now() - t0) / 1000;
const bake = JSON.parse(readFileSync(resolve(work, 'bake.json'), 'utf8'));

const N = bake.frames;
const cols = Math.ceil(Math.sqrt(N));
const rows = Math.ceil(N / cols);
const colorTiles = [], ndTiles = [];
let covered = 0, nzNeg = 0, hits = 0;
const mrSum = [0, 0, 0], mrSq = [0, 0, 0];
for (let i = 0; i < N; i++) {
  const f = resolveFrame({ albedo: await readPass(work, 'albedo', i), normal: await readPass(work, 'normal', i), depth: await readPass(work, 'depth', i), mr: bake.hasMetallicRoughness ? await readPass(work, 'mr', i) : null }, S);
  for (let p = 0; p < S * S; p++) {
    if (f.alpha[p] > 0.5) covered++;
    if (f.hit[p] > 0) {
      hits += f.hit[p];
      nzNeg += f.nrm[p * 3 + 2] < 0 ? f.hit[p] : 0;
      if (f.mr) for (let c = 0; c < 3; c++) { mrSum[c] += f.mr[p * 3 + c] * f.hit[p]; mrSq[c] += f.mr[p * 3 + c] ** 2 * f.hit[p]; }
    }
  }
  const t = quantiseFrame(f, { padding, premultiplied });
  colorTiles.push(t.color);
  ndTiles.push(t.nd);
}
const enc = encoder(quality);
const colorFile = `color.${enc.ext}`, ndFile = `nd.${enc.ext}`;
for (const old of ['color.webp', 'color.png', 'nd.webp', 'nd.png']) if (old !== colorFile && old !== ndFile) rmSync(resolve(out, old), { force: true });
const colorBytes = await enc.encode(packAtlas(colorTiles, S, cols, rows));
const ndBytes = await enc.encode(packAtlas(ndTiles, S, cols, rows));
writeFileSync(resolve(out, colorFile), colorBytes);
writeFileSync(resolve(out, ndFile), ndBytes);

// visibility-weighted PBR of the source texels: the factors the runtime material should use (the textures vary by about 0.03)
const mrMean = mrSum.map((s) => s / hits);
const mrSd = mrSq.map((s, c) => Math.sqrt(Math.max(0, s / hits - mrMean[c] ** 2)));
const material = bake.hasMetallicRoughness
  ? { alphaMode: mat.alphaMode, doubleSided: mat.doubleSided, occlusion: mrMean[0], roughness: mrMean[1] * mat.roughnessFactor, metallic: mrMean[2] * mat.metallicFactor, roughnessSd: mrSd[1], metallicSd: mrSd[2], specularColorFactor: mat.specularColorFactor, specularFactor: mat.specularFactor, baseColorFactor: mat.baseColorFactor, note: 'visibility-weighted means of the source metallic-roughness texels; the near-constant PBR is carried here, not in an atlas' }
  : { alphaMode: mat.alphaMode, doubleSided: mat.doubleSided, specularColorFactor: mat.specularColorFactor, specularFactor: mat.specularFactor, baseColorFactor: mat.baseColorFactor };

const recipePath = resolve(out, 'impostor.json');
const previous = existsSync(recipePath) ? JSON.parse(readFileSync(recipePath, 'utf8')) : {};
const prep = resolve(root, `public/assets/environment/tree-lab/tree_${id}.prep.json`);
const motion = resolve(root, `public/assets/environment/tree-lab/tree_${id}.motion.json`);
const labMotion = existsSync(motion) ? JSON.parse(readFileSync(motion, 'utf8')) : null;
const labPrep = existsSync(prep) ? JSON.parse(readFileSync(prep, 'utf8')) : null;
const sha = createHash('sha256').update(readFileSync(src)).digest('hex');
const recipe = {
  id: `tree_${id}`,
  kind: 'tree',
  preset: presetName,
  source: { file: sourceFor(id).file, sha256: sha, bytes: statSync(src).size, triangles: labPrep?.trisBefore ?? previous.source?.triangles ?? null, note: 'original, never modified' },
  bake: {
    source: bake.source, blender: bake.blender, engine: bake.engine,
    frames: N, elevationDeg: bake.elevationDeg, frameSize: S, height: bake.height, orthoMeters: bake.orthoMeters, depthRange: bake.depthRange,
    metersPerSourceUnit: bake.metersPerSourceUnit, sourceBounds: bake.sourceBounds, pivotV: bake.pivotV, azimuthConvention: bake.azimuthConvention,
    cols, rows,
    files: { color: colorFile, nd: ndFile },
    padding,
    premultipliedColor: premultiplied,
    quality,
    supersample: preset.supersample,
    normalMap: bake.normalMapBaked,
    material,
    renderSeconds, tool: 'tools/trees/bake.mjs', coverage: covered / (N * S * S),
  },
  metric: { height: bake.height, orthoMeters: bake.orthoMeters, pivotV: bake.pivotV, pivot: 'ground-centre', metersPerPixel: bake.orthoMeters / S },
  look: previous.look ?? { alphaCut: 0.5, normalStrength: 1, depthStrength: 1, barkRef: labPrep?.barkRef ?? [0.62, 0.42, 0.25], foliageThreshold: [0.12, 0.3] },
  motion: previous.motion ?? { trunkBend: 0.35, branchSway: 0.6, flutter: 0.5, rootHold: TREES[id].rootHold, crownStart: TREES[id].crownStart },
  anchors: previous.anchors ?? labMotion?.anchors ?? labPrep?.anchors ?? [],
  bytes: { color: colorBytes.length, nd: ndBytes.length },
};
writeFileSync(recipePath, JSON.stringify(recipe, null, 1) + '\n');
if (!flag('keep-work')) rmSync(work, { recursive: true, force: true });
const summary = { id: recipe.id, size: S, atlas: `${cols * S}x${rows * S}`, quality, padding, premultipliedColor: premultiplied, renderSeconds, totalSeconds: (Date.now() - t0) / 1000, bytes: recipe.bytes, coverage: recipe.bake.coverage, orthoMeters: bake.orthoMeters, depthRange: bake.depthRange, metersPerPixel: recipe.metric.metersPerPixel, nzNegative: nzNeg / hits, out };
console.log(JSON.stringify(summary));
