// Inspect one native 512 px view from each tree before/after atlas packing and PNG compression.
// Requires the retained trial passes from `node tools/trees/bake_fidelity.mjs all --views 1,9`.
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { encoder, lin8, packAtlas, quantiseFrame, readPass, resolveFrame, srgb8 } from './bake_pack.mjs';

const root = resolve(import.meta.dirname, '../..');
const out = resolve(root, 'reports/hybrid/fidelity');
mkdirSync(out, { recursive: true });
const S = 512, pad = 16, cols = 4, rows = 4, views = [1, 9];
const bg = lin8(60);

function extract(atlas, i) {
  const x = (i % cols) * S, y = Math.floor(i / cols) * S;
  const tile = Buffer.allocUnsafe(S * S * 4);
  for (let dy = 0; dy < S; dy++) {
    const o = ((y + dy) * atlas.width + x) * 4;
    atlas.data.copy(tile, dy * S * 4, o, o + S * 4);
  }
  return tile;
}

function composite(frame, tile) {
  const rgb = Buffer.allocUnsafe(S * S * 3);
  for (let p = 0; p < S * S; p++) {
    const coverage = tile ? tile[p * 4 + 3] / 255 : frame.alpha[p];
    for (let c = 0; c < 3; c++) {
      const premultiplied = tile ? lin8(tile[p * 4 + c]) : frame.lin[p * 3 + c] * coverage;
      rgb[p * 3 + c] = srgb8(premultiplied + bg * (1 - coverage));
    }
  }
  return sharp(rgb, { raw: { width: S, height: S, channels: 3 } }).png().toBuffer();
}

for (const id of ['v1', 'v2', 'v3', 'v4']) {
  const dir = resolve(root, `tmp/fid-${id}/A/new512`);
  const frames = new Map(), colors = [], normalDepth = [];
  for (const view of views) {
    const [albedo, normal, depth] = await Promise.all(['albedo', 'normal', 'depth'].map((pass) => readPass(dir, pass, view)));
    const frame = resolveFrame({ albedo, normal, depth }, S);
    const data = quantiseFrame(frame, { padding: pad, premultiplied: true });
    frames.set(view, frame);
    colors[view] = data.color;
    normalDepth[view] = data.nd;
  }
  const packed = await Promise.all([colors, normalDepth].map(async (tiles) => {
    const atlas = packAtlas(tiles, S, cols, rows);
    const file = await encoder('lossless').encode(atlas);
    const data = await sharp(file).raw().toBuffer();
    if (!data.equals(atlas.data)) throw new Error(`${id}: PNG changed RGBA atlas bytes`);
    for (const view of views) {
      if (!extract(atlas, view).equals(Buffer.from(tiles[view]))) throw new Error(`${id}: packing changed view ${view}`);
    }
    return [atlas, { ...atlas, data }];
  }));
  const view = views[1];
  const images = await Promise.all([null, ...packed[0].map((atlas) => extract(atlas, view))].map((tile) => composite(frames.get(view), tile)));
  const labels = ['Raw Blender albedo (resolved)', 'Packed RGBA before compression', 'Decoded lossless PNG'];
  const header = 30;
  const parts = images.flatMap((input, i) => [
    { input, left: i * S, top: header },
    { input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${header}"><text x="8" y="21" fill="white" font-family="sans-serif" font-size="16">${labels[i]}</text></svg>`), left: i * S, top: 0 },
  ]);
  await sharp({ create: { width: 3 * S, height: S + header, channels: 3, background: '#171c20' } })
    .composite(parts).png().toFile(resolve(out, `pixels-bake-${id}.png`));
  console.log(`${id}: RGBA exact in both channels for views ${views.join(', ')} on ${cols * S}×${rows * S} atlases`);
}
