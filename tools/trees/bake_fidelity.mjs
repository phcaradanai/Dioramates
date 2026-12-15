// Measures impostor bake fidelity against a high-resolution reference render of the ORIGINAL glb (never modified).
//   node tools/trees/bake_fidelity.mjs <v1..v4|all> [--sizes 256,512,1024,2048] [--views 1,6,11,15] [--ref 4096] [--reuse]
//        [--out reports/hybrid/fidelity] [--work tmp/fid-<id>]
// Reference : one render of the glb at --ref px per frame (albedo 32 samples, normal map included), box-resolved to each size.
// Candidates: `legacy` = the retired pipeline emulated on the same camera (1 sample per texel for normal/depth, film filter 1.5,
//             dither on, geometry normals without the normal map, depth range of the old recipe, straight colour, WebP q95)
//             `new`    = the current pipeline (supersampled, coverage weighted, normal map baked, no dither), coded as raw RGBA8,
//             lossless PNG (premultiplied), lossless WebP, WebP q95 and q88 (straight).
// Every codec is encoded per frame, decoded again and compared with the resolved reference per view. Bytes are per frame and
// extrapolated to a 16-frame atlas. Writes <out>/bake-<tree>.json and a small crop montage bake-<tree>-crops.webp.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { TREES } from './trees.mjs';
import { sourcePath } from './source.mjs';
import { encoder, lin8, packAtlas, quantiseFrame, readPass, resolveFrame, srgb8 } from './bake_pack.mjs';

const root = resolve(import.meta.dirname, '../..');
const args = process.argv.slice(2);
const opt = (n, f) => { const i = args.indexOf(`--${n}`); return i < 0 ? f : args[i + 1]; };
const fidelityIds = Object.keys(TREES).filter((id) => /^v[1-4]$/.test(id));
const ids = args[0] === 'all' ? fidelityIds : [args[0]];
if (!ids[0] || ids.some((i) => !fidelityIds.includes(i))) throw new Error(`usage: bake_fidelity.mjs <${fidelityIds.join('|')}|all> [--sizes ..] [--views ..] [--ref N] [--reuse] [--out DIR] [--work DIR]`);
const SIZES = opt('sizes', '256,512,1024,2048').split(',').map(Number);
const VIEWS = opt('views', '1,6,11,15').split(',').map(Number);
const REF = Number(opt('ref', 4096));
const reuse = args.includes('--reuse');
const outDir = resolve(root, opt('out', 'reports/hybrid/fidelity'));
mkdirSync(outDir, { recursive: true });
const blender = process.env.BLENDER ?? 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe';
const LEGACY_DEPTH_RANGE = { v1: 3.0, v2: 2.9, v3: 2.8, v4: 2.5 }; // depthRange of the retired recipes (8 bit over +-range)
const ELEV = 33, PAD = 1 / 32, FRAMES = 16;
const ssFor = (S) => (S <= 1024 ? 2 : 1); // the 2048 candidate renders 2048^2; a 4096 reference only gives it 2x2 per texel

function session(id, work, params, tag) {
  if (reuse && existsSync(resolve(work, 'bake.json'))) return JSON.parse(readFileSync(resolve(work, 'bake.json'), 'utf8'));
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });
  const t0 = Date.now();
  const r = spawnSync(blender, ['-b', '--python', resolve(root, 'tools/trees/bake_impostor.py'), '--', sourcePath(id), work, JSON.stringify(params)], { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 3 * 3600e3 });
  if (r.status !== 0 || !r.stdout.includes('BAKE_OK')) throw new Error(`blender ${tag} failed:\n${r.stdout.slice(-1200)}\n${r.stderr.slice(-600)}`);
  const bake = JSON.parse(readFileSync(resolve(work, 'bake.json'), 'utf8'));
  bake.wallSeconds = (Date.now() - t0) / 1000;
  return bake;
}

const BG = { gray: 0.2158, black: 0, white: 1 }; // linear value of the background (gray = sRGB 128)
const percentile = (arr, n, q) => { if (!n) return null; const v = arr.subarray(0, n).sort(); return v[Math.min(n - 1, Math.floor(q * n))]; };
const stats = (arr, n, scale = 1) => (n ? { mean: arr.subarray(0, n).reduce((a, b) => a + b, 0) / n * scale, p95: percentile(arr, n, 0.95) * scale, max: percentile(arr, n, 1) * scale } : null);
const r3 = (v) => (v === null || v === undefined ? v : Math.round(v * 1000) / 1000);
const rnd = (o) => (o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, rnd(v)])) : typeof o === 'number' ? r3(o) : o);

/** Composite a straight-linear (lin, alpha) or premultiplied pixel over a background and encode to sRGB 8 bit. */
function metrics(ref, tile, premult, depthR, refR, S) {
  const n = S * S;
  const sse = { gray: 0, black: 0, white: 0, edge: 0 };
  let cnt = 0, edgeCnt = 0, aErr = 0;
  const ang = new Float32Array(n), dep = new Float32Array(n);
  let nAng = 0, nDep = 0, holes = 0, extra = 0, nzNeg = 0, valid = 0;
  for (let p = 0; p < n; p++) {
    const o = p * 4, ra = ref.alpha[p], da = tile.color[o + 3] / 255;
    aErr += Math.abs(ra - da);
    if (ra > 0 || da > 0) {
      cnt++;
      const edge = ra > 0.02 && ra < 0.98;
      if (edge) edgeCnt++;
      for (const bg of ['gray', 'black', 'white']) {
        let e = 0;
        for (let c = 0; c < 3; c++) {
          const rl = ref.lin[p * 3 + c] * ra + (1 - ra) * BG[bg];
          const dl = (premult ? lin8(tile.color[o + c]) : lin8(tile.color[o + c]) * da) + (1 - da) * BG[bg];
          const d = srgb8(rl) - srgb8(dl);
          e += d * d;
        }
        sse[bg] += e / 3;
        if (edge && bg === 'gray') sse.edge += e / 3;
      }
    }
    const refHit = ref.hit[p] > 0.5, decHit = tile.nd[o + 3] > 0;
    if (refHit && !decHit) holes++;
    else if (!refHit && decHit) extra++;
    if (decHit) {
      valid++;
      const dn = [tile.nd[o] / 255 * 2 - 1, tile.nd[o + 1] / 255 * 2 - 1, tile.nd[o + 2] / 255 * 2 - 1];
      const l = Math.hypot(...dn) || 1;
      if (dn[2] < 0) nzNeg++;
      if (refHit) {
        const dot = (dn[0] * ref.nrm[p * 3] + dn[1] * ref.nrm[p * 3 + 1] + dn[2] * ref.nrm[p * 3 + 2]) / l;
        ang[nAng++] = Math.acos(Math.max(-1, Math.min(1, dot))) * 180 / Math.PI;
        dep[nDep++] = Math.abs((tile.nd[o + 3] / 255 - 0.5) * 2 * depthR - (ref.dep[p] - 0.5) * 2 * refR) * 100; // metres toward the camera, each in its own range
      }
    }
  }
  const psnr = (s, c) => (c ? 10 * Math.log10(255 * 255 / Math.max(s / c, 1e-9)) : null);
  return {
    colorPSNR: { gray: psnr(sse.gray, cnt), black: psnr(sse.black, cnt), white: psnr(sse.white, cnt) },
    edgePSNRgray: psnr(sse.edge, edgeCnt),
    alphaMAE255: aErr / Math.max(cnt, 1) * 255,
    normalDeg: stats(ang, nAng), depthCm: stats(dep, nDep),
    ndHolesFrac: holes / Math.max(1, holes + valid - extra), ndExtraFrac: extra / Math.max(valid, 1), decodedNzNegFrac: nzNeg / Math.max(valid, 1),
    covered: cnt,
  };
}

const meanOver = (rows, pick) => {
  const v = rows.map(pick).filter((x) => typeof x === 'number');
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};
const summarise = (rows) => ({
  colorPSNRgray: meanOver(rows, (r) => r.colorPSNR.gray), colorPSNRblack: meanOver(rows, (r) => r.colorPSNR.black), colorPSNRwhite: meanOver(rows, (r) => r.colorPSNR.white),
  colorPSNRworstView: Math.min(...rows.map((r) => Math.min(r.colorPSNR.gray, r.colorPSNR.black, r.colorPSNR.white))),
  edgePSNRgray: meanOver(rows, (r) => r.edgePSNRgray), alphaMAE255: meanOver(rows, (r) => r.alphaMAE255),
  normalDegMean: meanOver(rows, (r) => r.normalDeg?.mean), normalDegP95: meanOver(rows, (r) => r.normalDeg?.p95), normalDegMax: Math.max(...rows.map((r) => r.normalDeg?.max ?? 0)),
  depthCmMean: meanOver(rows, (r) => r.depthCm?.mean), depthCmP95: meanOver(rows, (r) => r.depthCm?.p95), depthCmMax: Math.max(...rows.map((r) => r.depthCm?.max ?? 0)),
  ndHolesFrac: meanOver(rows, (r) => r.ndHolesFrac), ndExtraFrac: meanOver(rows, (r) => r.ndExtraFrac), decodedNzNegFrac: meanOver(rows, (r) => r.decodedNzNegFrac),
});

async function decode(buf, ext, raw) {
  if (raw) return raw;
  const { data } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
}
const sameBytes = (a, b) => a.length === b.length && Buffer.compare(Buffer.from(a.buffer, a.byteOffset, a.byteLength), Buffer.from(b.buffer, b.byteOffset, b.byteLength)) === 0;

async function crops(id, S, view, ref, tiles, bake) {
  // 3 columns (reference, legacy q95 decoded, new lossless) x 2 rows (colour on gray, normal), 96 texels cut around the canopy centre, x3
  const C = 96, Z = 3;
  let x0 = S, x1 = 0, y0 = S, y1 = 0;
  for (let p = 0; p < S * S; p++) if (ref.alpha[p] > 0.5) { const x = p % S, y = (p / S) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const cx = Math.max(0, Math.min(S - C, ((x0 + x1) >> 1) - (C >> 1))), cy = Math.max(0, Math.min(S - C, ((y0 + y1) >> 1) - (C >> 1)));
  const W = 3 * C * Z, H = 2 * C * Z;
  const img = Buffer.alloc(W * H * 3);
  const put = (col, row, f) => {
    for (let y = 0; y < C * Z; y++) for (let x = 0; x < C * Z; x++) {
      const p = (cy + ((y / Z) | 0)) * S + cx + ((x / Z) | 0);
      const rgb = f(p), o = ((row * C * Z + y) * W + col * C * Z + x) * 3;
      img[o] = rgb[0]; img[o + 1] = rgb[1]; img[o + 2] = rgb[2];
    }
  };
  const gray = (lin, a) => [0, 1, 2].map((c) => srgb8(lin(c) * a + (1 - a) * BG.gray));
  put(0, 0, (p) => gray((c) => ref.lin[p * 3 + c], ref.alpha[p]));
  put(1, 0, (p) => { const t = tiles.legacy, a = t.color[p * 4 + 3] / 255; return gray((c) => lin8(t.color[p * 4 + c]), a); });
  put(2, 0, (p) => { const t = tiles.newPm, a = t.color[p * 4 + 3] / 255; return [0, 1, 2].map((c) => srgb8(lin8(t.color[p * 4 + c]) + (1 - a) * BG.gray)); });
  const nrm = (v) => v.map((x) => Math.round((x * 0.5 + 0.5) * 255));
  put(0, 1, (p) => (ref.hit[p] > 0.5 ? nrm([ref.nrm[p * 3], ref.nrm[p * 3 + 1], ref.nrm[p * 3 + 2]]) : [0, 0, 0]));
  put(1, 1, (p) => { const t = tiles.legacyDec; return t[p * 4 + 3] ? [t[p * 4], t[p * 4 + 1], t[p * 4 + 2]] : [0, 0, 0]; });
  put(2, 1, (p) => { const t = tiles.newPm; return t.nd[p * 4 + 3] ? [t.nd[p * 4], t.nd[p * 4 + 1], t.nd[p * 4 + 2]] : [0, 0, 0]; });
  await sharp(img, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 85 }).toFile(resolve(outDir, `bake-${id}-crops.webp`));
}

for (const id of ids) {
  const work = resolve(root, opt('work', `tmp/fid-${id}`));
  const tid = `tree_${id}`;
  const base = { frames: FRAMES, elevationDeg: ELEV, height: TREES[id].height, paddingFraction: PAD, views: VIEWS, baseColorFactor: [1, 1, 1, 1] };
  console.error(`[${id}] rendering reference + new candidates`);
  const A = session(id, resolve(work, 'A'), { ...base, normalMap: true,
    sets: [{ name: 'ref', frameSize: REF, supersample: 1, samples: 32, filter: 1.0, passes: ['albedo', 'normal', 'depth'] },
      ...SIZES.map((S) => ({ name: `new${S}`, frameSize: S, supersample: ssFor(S), samples: 8, filter: 1.0, passes: ['albedo', 'normal', 'depth'] }))] }, 'A');
  console.error(`[${id}] rendering legacy emulation`);
  const B = session(id, resolve(work, 'B'), { ...base, normalMap: false, orthoMeters: A.orthoMeters, depthRange: LEGACY_DEPTH_RANGE[id],
    sets: SIZES.map((S) => ({ name: `leg${S}`, frameSize: S, supersample: 1, samples: 16, filter: 1.5, dither: 1.0, passes: ['albedo', 'normal', 'depth'] })) }, 'B');

  const results = [];
  const sizeNote = {};
  for (const S of SIZES) {
    const pad = Math.round(S * PAD);
    const codecs = [
      { cand: 'legacy', codec: 'raw', pm: false, q: null }, { cand: 'legacy', codec: 'webp-q95', pm: false, q: 95 },
      { cand: 'new', codec: 'raw', pm: true, q: null }, { cand: 'new', codec: 'png-lossless', pm: true, q: 'lossless' },
      { cand: 'new', codec: 'webp-lossless', pm: false, q: 'webp-lossless' }, { cand: 'new', codec: 'webp-q95', pm: false, q: 95 }, { cand: 'new', codec: 'webp-q88', pm: false, q: 88 },
    ];
    const acc = codecs.map(() => ({ rows: [], colorBytes: [], ndBytes: [], exact: true }));
    for (const v of VIEWS) {
      const refF = resolveFrame({ albedo: await readPass(resolve(work, 'A/ref'), 'albedo', v), normal: await readPass(resolve(work, 'A/ref'), 'normal', v), depth: await readPass(resolve(work, 'A/ref'), 'depth', v) }, S);
      const frames = {};
      for (const [cand, dir] of [['new', `A/new${S}`], ['legacy', `B/leg${S}`]]) {
        const d = resolve(work, dir);
        frames[cand] = resolveFrame({ albedo: await readPass(d, 'albedo', v), normal: await readPass(d, 'normal', v), depth: await readPass(d, 'depth', v) }, S);
      }
      const quant = { legacy: quantiseFrame(frames.legacy, { padding: pad, premultiplied: false }), newPm: quantiseFrame(frames.new, { padding: pad, premultiplied: true }), newSt: quantiseFrame(frames.new, { padding: pad, premultiplied: false }) };
      const depthR = { new: A.depthRange, legacy: B.depthRange };
      let legacyDec = null;
      for (let k = 0; k < codecs.length; k++) {
        const c = codecs[k];
        const tile = c.cand === 'legacy' ? quant.legacy : c.pm ? quant.newPm : quant.newSt;
        let dec = tile;
        if (c.q !== null) {
          const e = encoder(c.q);
          const cb = await e.encode(packAtlas([tile.color], S, 1, 1)), nb = await e.encode(packAtlas([tile.nd], S, 1, 1));
          acc[k].colorBytes.push(cb.length); acc[k].ndBytes.push(nb.length);
          dec = { color: await decode(cb, e.ext), nd: await decode(nb, e.ext) };
          if (c.q === 'lossless' || c.q === 'webp-lossless') acc[k].exact &&= sameBytes(dec.color, tile.color) && sameBytes(dec.nd, tile.nd);
          if (c.cand === 'legacy') legacyDec = dec.nd;
        } else { acc[k].colorBytes.push(S * S * 4); acc[k].ndBytes.push(S * S * 4); }
        acc[k].rows.push({ view: v, ...rnd(metrics(refF, dec, c.pm, depthR[c.cand], A.depthRange, S)) });
      }
      if (S === 512 && v === VIEWS[1]) await crops(id, S, v, refF, { legacy: { color: Uint8Array.from(quant.legacy.color) }, legacyDec, newPm: quant.newPm }, A);
      console.error(`[${id}] size ${S} view ${v} done`);
    }
    codecs.forEach((c, k) => {
      const a = acc[k], m = (x) => x.reduce((s, y) => s + y, 0) / x.length;
      results.push({
        size: S, candidate: c.cand, codec: c.codec, premultiplied: c.pm, renderSize: S * (c.cand === 'legacy' ? 1 : ssFor(S)),
        perView: a.rows, mean: rnd(summarise(a.rows)),
        bytesPerFrame: { color: Math.round(m(a.colorBytes)), nd: Math.round(m(a.ndBytes)) },
        bytesAtlas16: { color: Math.round(m(a.colorBytes) * FRAMES), nd: Math.round(m(a.ndBytes) * FRAMES) },
        ...(c.q === 'lossless' || c.q === 'webp-lossless' ? { bitExactRoundTrip: a.exact } : {}),
      });
    });
    sizeNote[S] = { metersPerTexel: A.orthoMeters / S, atlas: `${Math.sqrt(FRAMES) * S}x${Math.sqrt(FRAMES) * S}`, rgba8MBPerAtlas: (FRAMES * S * S * 4) / 1048576, depthLevelCm: 2 * A.depthRange * 100 / 255, legacyDepthLevelCm: 2 * B.depthRange * 100 / 255 };
  }
  const doc = {
    tree: tid, generated: new Date().toISOString(), blender: A.blender, views: VIEWS, frames: FRAMES, elevationDeg: ELEV,
    camera: { orthoMeters: A.orthoMeters, depthRange: A.depthRange, legacyEmulationDepthRange: B.depthRange, fit: A.fit, note: 'candidates and reference share one camera; the retired recipe used a larger ortho span (5.8/5.5/5.4/5.0 m), so its real texel density was lower than the legacy rows here' },
    reference: { frameSize: REF, samples: 32, normalMap: A.normalMapBaked, renderSeconds: A.renderSeconds, wallSeconds: A.wallSeconds },
    sizes: sizeNote, renderSecondsNew: A.renderSeconds, renderSecondsLegacy: B.renderSeconds,
    results,
  };
  writeFileSync(resolve(outDir, `bake-${id}.json`), JSON.stringify(doc, null, 1));
  console.log(JSON.stringify({ tree: tid, file: `bake-${id}.json` }));
}
