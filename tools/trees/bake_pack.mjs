// Shared by bake.mjs and bake_fidelity.mjs: read the Blender passes, resolve the supersampled frames down to the frame size
// (coverage weighted, linear light, premultiplication aware), inpaint the guard, quantise to the atlas bytes and encode.
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import sharp from 'sharp';

const SRGB_TO_LIN = Float32Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
export const lin8 = (v) => SRGB_TO_LIN[v];
export const srgb8 = (l) => {
  const c = l <= 0 ? 0 : l >= 1 ? 1 : l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055;
  return Math.round(c * 255);
};
const q8 = (v) => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255));

const name = (pass, i) => `${pass}_${String(i).padStart(2, '0')}.png`;


/**
 * Decode a 16-bit RGBA PNG exactly (big-endian samples, no colour management). sharp/libvips applies the embedded sRGB/ICC
 * tags of Blender's PNGs when it widens or narrows 16-bit data, which bends linear data passes (measured: a 0.039 metallic
 * texel came back as 0.32), so the data passes are inflated and unfiltered here.
 */
function decodePng16(file) {
  const b = readFileSync(file);
  let w = 0, h = 0, depth = 0, type = 0;
  const idat = [];
  for (let o = 8; o < b.length;) {
    const n = b.readUInt32BE(o), t = b.toString('latin1', o + 4, o + 8);
    if (t === 'IHDR') { w = b.readUInt32BE(o + 8); h = b.readUInt32BE(o + 12); depth = b[o + 16]; type = b[o + 17]; }
    else if (t === 'IDAT') idat.push(b.subarray(o + 8, o + 8 + n));
    o += 12 + n;
  }
  if (depth !== 16 || type !== 6) throw new Error(`${file}: expected 16-bit RGBA PNG, got depth ${depth} type ${type}`);
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * 8;
  const px = Buffer.allocUnsafe(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride, up = dst - stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= 8 ? px[dst + x - 8] : 0, u = y ? px[up + x] : 0, c = x >= 8 && y ? px[up + x - 8] : 0;
      let v = raw[src + x];
      if (f === 1) v += a;
      else if (f === 2) v += u;
      else if (f === 3) v += (a + u) >> 1;
      else if (f === 4) {
        const p = a + u - c, pa = Math.abs(p - a), pb = Math.abs(p - u), pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? u : c;
      }
      px[dst + x] = v;
    }
  }
  const out = new Uint16Array(w * h * 4);
  for (let k = 0; k < out.length; k++) out[k] = (px[k * 2] << 8) | px[k * 2 + 1];
  return { data: out, size: w };
}

/** One Blender pass as raw interleaved RGBA: albedo is Uint8Array (sRGB), the 16-bit data passes are Uint16Array (linear). */
export async function readPass(dir, pass, i) {
  const file = resolve(dir, name(pass, i));
  if (pass !== 'albedo') return decodePng16(file);
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data.buffer, data.byteOffset, data.byteLength), size: info.width };
}

/**
 * Box-filter the passes of one frame (rendered at S * ss) down to S x S.
 *  alpha : mean albedo coverage
 *  lin   : straight linear-light colour (coverage weighted, so no dark or bright edge mixing)
 *  hit   : fraction of sub-samples that hit geometry in the raw passes (weights of normal / depth / mr)
 *  nrm   : mean camera-space normal, renormalised (hit weighted) ; dep: mean depth in 0..1 (0 = no hit) ; mr: mean raw mr texels
 */
export function resolveFrame(p, S) {
  const R = p.albedo.size;
  const ss = R / S;
  if (!Number.isInteger(ss)) throw new Error(`render size ${R} is not a multiple of frame size ${S}`);
  const n = S * S;
  const out = { S, alpha: new Float32Array(n), lin: new Float32Array(3 * n), hit: new Float32Array(n), nrm: new Float32Array(3 * n), dep: new Float32Array(n), mr: p.mr ? new Float32Array(3 * n) : null, nzNeg: 0 };
  const A = p.albedo.data, N = p.normal?.data, D = p.depth?.data, M = p.mr?.data;
  const inv = 1 / (ss * ss);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      let asum = 0, lr = 0, lg = 0, lb = 0, hits = 0, nx = 0, ny = 0, nz = 0, d = 0, m0 = 0, m1 = 0, m2 = 0;
      for (let sy = 0; sy < ss; sy++)
        for (let sx = 0; sx < ss; sx++) {
          const o = ((y * ss + sy) * R + x * ss + sx) * 4;
          const a = A[o + 3] / 255;
          if (a > 0) { asum += a; lr += SRGB_TO_LIN[A[o]] * a; lg += SRGB_TO_LIN[A[o + 1]] * a; lb += SRGB_TO_LIN[A[o + 2]] * a; }
          if (N && N[o + 3] > 32768) {
            hits++;
            nx += N[o] / 32767.5 - 1; ny += N[o + 1] / 32767.5 - 1; nz += N[o + 2] / 32767.5 - 1;
            if (D) d += D[o] / 65535;
            if (M) { m0 += M[o] / 65535; m1 += M[o + 1] / 65535; m2 += M[o + 2] / 65535; }
          }
        }
      const q = y * S + x;
      out.alpha[q] = asum * inv;
      if (asum > 0) { out.lin[q * 3] = lr / asum; out.lin[q * 3 + 1] = lg / asum; out.lin[q * 3 + 2] = lb / asum; }
      out.hit[q] = hits * inv;
      if (hits) {
        const l = Math.hypot(nx, ny, nz) || 1;
        out.nrm[q * 3] = nx / l; out.nrm[q * 3 + 1] = ny / l; out.nrm[q * 3 + 2] = nz / l;
        out.dep[q] = d / hits;
        if (nz < 0) out.nzNeg++;
        if (M) { out.mr[q * 3] = m0 / hits; out.mr[q * 3 + 1] = m1 / hits; out.mr[q * 3 + 2] = m2 / hits; }
      }
    }
  return out;
}

/**
 * Spread the data of `valid` texels into the invalid ones, up to `dist` texels away (4-neighbour, one ring per pass,
 * each new texel the mean of its already filled neighbours). `fields` are [Float32Array, stride]. Returns the filled mask.
 */
export function inpaint(S, valid, fields, dist) {
  const filled = Uint8Array.from(valid);
  const queued = new Uint8Array(S * S);
  const nb = [1, -1, S, -S];
  const edge = (p, k) => (k === 0 ? p % S === S - 1 : k === 1 ? p % S === 0 : k === 2 ? p >= S * (S - 1) : p < S);
  let ring = [];
  const touch = (p, into) => {
    for (let k = 0; k < 4; k++) {
      if (edge(p, k)) continue;
      const q = p + nb[k];
      if (!filled[q] && !queued[q]) { queued[q] = 1; into.push(q); }
    }
  };
  for (let p = 0; p < S * S; p++) if (filled[p]) touch(p, ring);
  const total = fields.reduce((t, [, stride]) => t + stride, 0);
  for (let pass = 0; pass < dist && ring.length; pass++) {
    const staged = new Float32Array(ring.length * total);
    ring.forEach((p, r) => {
      let c = 0;
      const acc = staged.subarray(r * total, (r + 1) * total);
      for (let k = 0; k < 4; k++) {
        if (edge(p, k) || !filled[p + nb[k]]) continue;
        c++;
        let j = 0;
        for (const [f, stride] of fields) { for (let s = 0; s < stride; s++) acc[j + s] += f[(p + nb[k]) * stride + s]; j += stride; }
      }
      for (let j = 0; j < total; j++) acc[j] /= c;
    });
    ring.forEach((p, r) => {
      let j = 0;
      for (const [f, stride] of fields) { for (let s = 0; s < stride; s++) f[p * stride + s] = staged[r * total + j + s]; j += stride; }
    });
    for (const p of ring) filled[p] = 1;
    const next = [];
    for (const p of ring) touch(p, next);
    ring = next;
  }
  return filled;
}

/**
 * Quantise a resolved frame to the two atlas tiles (RGBA8).
 *  colour tile : straight (default) or linearly premultiplied sRGB-encoded rgb, a = coverage
 *  nd tile     : rgb = camera-space normal * 0.5 + 0.5 (inpainted into the guard), a = depth 1..255 at hits, 0 elsewhere
 */
export function quantiseFrame(f, { padding, premultiplied }) {
  const { S } = f;
  const n = S * S;
  const color = new Uint8Array(n * 4);
  const nd = new Uint8Array(n * 4);
  const a8 = new Uint8Array(n);
  const covered = new Uint8Array(n);
  for (let p = 0; p < n; p++) { a8[p] = q8(f.alpha[p]); covered[p] = a8[p] > 0 ? 1 : 0; }

  // fringe texels with coverage but no raw hit (the AA tail of the albedo) take the nearest hit's normal and depth
  const hit = new Uint8Array(n);
  for (let p = 0; p < n; p++) hit[p] = f.hit[p] > 0 ? 1 : 0;
  const nrm = Float32Array.from(f.nrm), dep = Float32Array.from(f.dep);
  const nd0 = inpaint(S, hit, [[nrm, 3], [dep, 1]], 2);
  const ndValid = new Uint8Array(n);
  for (let p = 0; p < n; p++) ndValid[p] = covered[p] && nd0[p] ? 1 : 0;
  // guard ring: normals only (depth stays 0 = no hit)
  const guard = Float32Array.from(nrm);
  const gOk = inpaint(S, covered, [[guard, 3]], padding);

  const lin = Float32Array.from(f.lin);
  if (!premultiplied) inpaint(S, covered, [[lin, 3]], padding);

  for (let p = 0; p < n; p++) {
    const o = p * 4;
    if (covered[p]) {
      const a = f.alpha[p];
      for (let c = 0; c < 3; c++) color[o + c] = srgb8(premultiplied ? lin[p * 3 + c] * a : lin[p * 3 + c]);
    } else if (!premultiplied && lin[p * 3] + lin[p * 3 + 1] + lin[p * 3 + 2] > 0) {
      for (let c = 0; c < 3; c++) color[o + c] = srgb8(lin[p * 3 + c]);
    }
    color[o + 3] = a8[p];
    const src = covered[p] ? nrm : guard;
    if (covered[p] || gOk[p]) for (let c = 0; c < 3; c++) nd[o + c] = q8(src[p * 3 + c] * 0.5 + 0.5);
    nd[o + 3] = ndValid[p] ? Math.max(1, q8(dep[p])) : 0;
  }
  return { color, nd };
}

export function packAtlas(tiles, S, cols, rows) {
  const W = cols * S;
  const atlas = Buffer.alloc(W * rows * S * 4);
  tiles.forEach((t, i) => {
    const cx = (i % cols) * S, cy = Math.floor(i / cols) * S;
    for (let y = 0; y < S; y++) Buffer.from(t.buffer, t.byteOffset + y * S * 4, S * 4).copy(atlas, ((cy + y) * W + cx) * 4);
  });
  return { data: atlas, width: W, height: rows * S };
}

/** quality: 'lossless' (PNG, bit exact incl. rgb under alpha) | 'webp-lossless' | 1..100 lossy WebP (alpha always lossless) */
export function encoder(quality) {
  const lossless = quality === 'lossless';
  const webpLossless = quality === 'webp-lossless';
  const ext = lossless ? 'png' : 'webp';
  const encode = (atlas) => {
    const s = sharp(atlas.data, { raw: { width: atlas.width, height: atlas.height, channels: 4 } });
    if (lossless) return s.png({ compressionLevel: 9, adaptiveFiltering: true }).toBuffer();
    if (webpLossless) return s.webp({ lossless: true, exact: true, effort: 6 }).toBuffer(); // exact: keep rgb under alpha 0 (guard normals / dilated colour)
    return s.webp({ quality: Number(quality), alphaQuality: 100, effort: 5, smartSubsample: false }).toBuffer();
  };
  return { ext, encode };
}

export function parseQuality(v) {
  if (v === undefined || v === 'lossless') return 'lossless';
  if (v === 'webp-lossless') return v;
  const q = Number(v);
  if (!(q >= 1 && q <= 100)) throw new Error(`--quality must be lossless, webp-lossless or 1..100, got ${v}`);
  return q;
}
