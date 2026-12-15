// Turns the raw frames of hybrid-fidelity-capture.mjs into numbers and contact sheets.
//   node tools/production/hybrid-fidelity-compare.mjs --tag=legacy [--trees=v1,..] [--surfaces=studio,native]
// Studio frames are compared against the untouched original drawn through the same world; native frames (no original can be
// injected into the packaged app) against the runtime mesh. Per view and variant:
//   iou       silhouette overlap with the reference (tree-vs-background-plate mask, same camera)
//   rmse      RGB error inside the union of both silhouettes, 0..255
//   detail    mean |Laplacian| of luma inside the reference silhouette, variant / reference (1 = same fine detail, <1 = softer)
//   edge      share of the reference silhouette's boundary pixels the variant misses (boundary = mask pixels with a non-mask 4-neighbour)
// Raw frames stay in reports/tmp; sheets and metrics go to reports/hybrid/fidelity/runtime-capture-<tag>-*.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const REPO = resolve(import.meta.dirname, '..', '..');
const arg = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.length ? v.join('=') : true]; }));
const TAG = arg.tag || 'run';
const TREES = (arg.trees || 'v1,v2,v3,v4').split(',');
const SURFACES = (arg.surfaces || 'studio,native').split(',');
const FRAMES = join(REPO, 'reports', 'tmp', 'hybrid-fidelity', 'frames', TAG);
const OUT = join(REPO, 'reports', 'hybrid', 'fidelity');
mkdirSync(OUT, { recursive: true });
const MASK_THRESHOLD = 10;

async function load(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

function mask(img, bg) {
  const m = new Uint8Array(img.w * img.h);
  for (let i = 0; i < m.length; i++) {
    const p = i * 4;
    const d = Math.max(Math.abs(img.data[p] - bg.data[p]), Math.abs(img.data[p + 1] - bg.data[p + 1]), Math.abs(img.data[p + 2] - bg.data[p + 2]), Math.abs(img.data[p + 3] - bg.data[p + 3]));
    m[i] = d > MASK_THRESHOLD ? 1 : 0;
  }
  return m;
}

function luma(img) {
  const l = new Float32Array(img.w * img.h);
  for (let i = 0; i < l.length; i++) { const p = i * 4; l[i] = 0.2126 * img.data[p] + 0.7152 * img.data[p + 1] + 0.0722 * img.data[p + 2]; }
  return l;
}

function laplacianEnergy(l, w, h, m) {
  let sum = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    if (!m[i]) continue;
    sum += Math.abs(4 * l[i] - l[i - 1] - l[i + 1] - l[i - w] - l[i + w]);
    n++;
  }
  return n ? sum / n : 0;
}

function boundary(m, w, h) {
  const b = new Uint8Array(m.length);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    if (m[i] && (!m[i - 1] || !m[i + 1] || !m[i - w] || !m[i + w])) b[i] = 1;
  }
  return b;
}

function compare(ref, img, bg) {
  const mr = mask(ref, bg), mv = mask(img, bg);
  let inter = 0, uni = 0, se = 0, refArea = 0, varArea = 0;
  for (let i = 0; i < mr.length; i++) {
    refArea += mr[i]; varArea += mv[i];
    if (mr[i] || mv[i]) {
      uni++;
      if (mr[i] && mv[i]) inter++;
      const p = i * 4;
      for (let c = 0; c < 3; c++) { const d = ref.data[p + c] - img.data[p + c]; se += d * d; }
    }
  }
  const lr = luma(ref), lv = luma(img);
  const dr = laplacianEnergy(lr, ref.w, ref.h, mr), dv = laplacianEnergy(lv, img.w, img.h, mr);
  const br = boundary(mr, ref.w, ref.h);
  let bn = 0, bmiss = 0;
  for (let i = 0; i < br.length; i++) if (br[i]) { bn++; if (!mv[i]) bmiss++; }
  return {
    iou: uni ? +(inter / uni).toFixed(5) : 1,
    rmse: uni ? +Math.sqrt(se / (uni * 3)).toFixed(3) : 0,
    detail: dr > 0 ? +(dv / dr).toFixed(3) : null,
    edgeMiss: bn ? +(bmiss / bn).toFixed(4) : 0,
    areaRatio: refArea ? +(varArea / refArea).toFixed(4) : null,
    refCoverage: +(refArea / mr.length).toFixed(4),
  };
}

/** |a - b| scaled by `gain`, on mid grey, for the sheets. */
function diffImage(a, b, gain) {
  const out = Buffer.alloc(a.w * a.h * 3);
  for (let i = 0; i < a.w * a.h; i++) for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.min(255, Math.abs(a.data[i * 4 + c] - b.data[i * 4 + c]) * gain);
  return sharp(out, { raw: { width: a.w, height: a.h, channels: 3 } });
}

const GROUPS = {
  rotation: (n) => /^yaw/.test(n),
  closeup: (n) => ['foliage30', 'foliage10', 'trunk', 'edge', 'edge-wide'].includes(n),
  zoom: (n) => ['yaw045', 'zoom2', 'zoom4', 'zoom8', 'pitch15', 'pitch55', 'pitch75', 'top'].includes(n),
  cutaway: (n) => /^cut-/.test(n),
};

const LABEL = (t, w, h, size = 22) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#14181c"/><text x="6" y="${h / 2 + size / 3}" font-family="Arial,Helvetica,sans-serif" font-size="${size}" fill="#e8eef2">${t}</text></svg>`);

async function sheet(file, rows, cols, cell, ref) {
  const lw = 150, th = 34;
  const w = lw + cols.length * cell, h = th + rows.length * cell;
  const comps = [];
  cols.forEach((c, i) => comps.push({ input: LABEL(c, cell, th, 20), left: lw + i * cell, top: 0 }));
  for (let r = 0; r < rows.length; r++) {
    comps.push({ input: LABEL(rows[r].label, lw, cell, 20), left: 0, top: th + r * cell });
    for (let c = 0; c < cols.length; c++) {
      const buf = await rows[r].image(cols[c], cell);
      if (buf) comps.push({ input: buf, left: lw + c * cell, top: th + r * cell });
    }
  }
  await sharp({ create: { width: w, height: h, channels: 3, background: '#14181c' } }).composite(comps).jpeg({ quality: 84 }).toFile(file);
}

/** Preserve actual 1:1 screen pixels; the larger JPEG matrices are for navigation only. */
async function pixelSheet(dir, surface, tree, m) {
  const panel = surface === 'native';
  const diagnostic = TAG === 'diagnostics';
  const cols = diagnostic
    ? [['original', 'Untouched source 3D'], ['multiview', 'Nearest'], ['blend', 'Blend'], ['depth', 'Blend + depth'], ['reproject', 'Blend + reprojection']]
    : panel
      ? [['runtime', 'Source 3D (default)'], ['multiview', 'Nearest'], ['blend', 'Blend'], ['auto', 'Auto (opt-in)']]
      : [['original', 'Untouched source 3D'], ['multiview', 'Nearest'], ['blend', 'Blend'], ['runtime', 'Hybrid default']];
  const views = diagnostic ? ['half-view-zoom', 'edge'] : panel ? ['yaw045', 'zoom2'] : ['foliage30', 'trunk', 'edge'];
  if (!cols.every(([id]) => views.every((v) => m.variants[id]?.[v]))) return;
  const w = panel ? 460 : 256, h = panel ? 430 : 256, header = 29;
  const parts = [];
  for (const [y, view] of views.entries()) {
    for (const [x, [id, label]] of cols.entries()) {
      const top = y * (h + header), left = x * w;
      const src = sharp(join(dir, id, `${view}.png`));
      const { width, height } = await src.metadata();
      if (!panel) src.extract({ left: Math.floor((width - w) / 2), top: Math.floor((height - h) / 2), width: w, height: h });
      else if (width !== w || height !== h) throw new Error(`Expected ${w}×${h}, got ${width}×${height} for ${id}/${view}`);
      parts.push({ input: LABEL(`${label} · ${view}`, w, header, 15), top, left });
      parts.push({ input: await src.toBuffer(), top: top + header, left });
    }
  }
  await sharp({ create: { width: cols.length * w, height: views.length * (h + header), channels: 3, background: '#14181c' } })
    .composite(parts).png().toFile(join(OUT, `pixels-${TAG}-${surface}-${tree}.png`));
}

const metrics = { tag: TAG, at: new Date().toISOString(), maskThreshold: MASK_THRESHOLD, surfaces: {} };
for (const surface of SURFACES) {
  metrics.surfaces[surface] = {};
  for (const tree of TREES) {
    const meta = join(FRAMES, surface, `${tree}.json`);
    if (!existsSync(meta)) continue;
    const m = JSON.parse(readFileSync(meta, 'utf8'));
    const dir = join(FRAMES, surface, tree);
    const refName = surface === 'studio' ? 'original' : 'runtime';
    const variants = Object.keys(m.variants).filter((v) => v !== 'bg' && v !== refName);
    const res = { reference: refName, gpu: m.info.gpu, tier: m.info.tier, canvas: m.info.canvas, perView: {}, perVariant: {}, stats: {} };
    for (const [v, entry] of Object.entries(m.variants)) {
      if (entry.stats) res.stats[v] = { ...entry.stats, tier: entry.tier, ...(entry.textures && { textures: entry.textures }) };
    }
    if (TAG === 'diagnostics') {
      res.lodSweep = m.views.filter((v) => v.group === 'threshold').map(({ name, hv }) => ({ name, hv, parts: m.variants.auto?.[name]?.parts }));
    }
    const cache = new Map();
    const img = async (variant, view) => {
      const k = `${variant}/${view}`;
      if (!cache.has(k)) cache.set(k, await load(join(dir, variant, `${view}.png`)));
      return cache.get(k);
    };
    for (const v of m.views) {
      const bg = await img('bg', v.name), ref = await img(refName, v.name);
      res.perView[v.name] = { group: v.group };
      for (const variant of variants) res.perView[v.name][variant] = compare(ref, await img(variant, v.name), bg);
      if (cache.size > 60) cache.clear();
    }
    for (const variant of variants) {
      const per = {};
      for (const v of m.views) {
        const c = res.perView[v.name][variant];
        (per[v.group] ||= []).push(c);
        (per.all ||= []).push(c);
      }
      res.perVariant[variant] = Object.fromEntries(Object.entries(per).map(([g, cs]) => {
        const avg = (k) => { const x = cs.map((c) => c[k]).filter((n) => n !== null); return x.length ? +(x.reduce((a, b) => a + b, 0) / x.length).toFixed(4) : null; };
        const worst = (k, dir) => { const x = cs.map((c) => c[k]).filter((n) => n !== null); return x.length ? +(dir > 0 ? Math.max(...x) : Math.min(...x)).toFixed(4) : null; };
        return [g, { n: cs.length, iou: avg('iou'), iouMin: worst('iou', -1), rmse: avg('rmse'), rmseMax: worst('rmse', 1), detail: avg('detail'), detailMin: worst('detail', -1), edgeMiss: avg('edgeMiss') }];
      }));
    }
    metrics.surfaces[surface][tree] = res;
    if (TAG === 'after' || TAG === 'diagnostics') await pixelSheet(dir, surface, tree, m);
    // sheets
    const order = surface === 'studio' ? ['original', 'runtime', 'fidelity', 'billboard', 'multiview', 'blend', 'layered', 'auto'] : ['runtime', 'billboard', 'multiview', 'blend', 'layered', 'auto'];
    const rowsFor = (names, cell, diffs) => {
      const rows = [];
      for (const variant of order.filter((o) => m.variants[o])) {
        rows.push({ label: variant, image: async (view, c) => (names.includes(view) ? sharp(join(dir, variant, `${view}.png`)).resize(c, c, { fit: 'cover' }).toBuffer() : null) });
        if (diffs.includes(variant) && variant !== refName) {
          rows.push({ label: `|${variant}-${refName}| x4`, image: async (view, c) => (names.includes(view) ? (await diffImage(await img(refName, view), await img(variant, view), 4)).resize(c, c).jpeg({ quality: 85 }).toBuffer() : null) });
        }
      }
      return rows;
    };
    for (const [group, test] of Object.entries(GROUPS)) {
      let cols = m.views.filter((v) => test(v.name)).map((v) => v.name);
      if (group === 'rotation') cols = cols.filter((n) => /^yaw\d{3}$/.test(n));
      if (!cols.length) continue;
      const cell = group === 'closeup' ? 450 : group === 'rotation' ? 240 : 320;
      const diffs = group === 'closeup' || group === 'zoom' ? ['runtime', 'fidelity'] : ['runtime'];
      await sheet(join(OUT, `runtime-capture-${TAG}-${surface}-${tree}-${group}.jpg`), rowsFor(cols, cell, diffs), cols, cell);
    }
    console.log(`${surface} ${tree}: ${JSON.stringify(Object.fromEntries(variants.map((v) => [v, { iou: res.perVariant[v].all.iou, rmse: res.perVariant[v].all.rmse, detail: res.perVariant[v].all.detail }])))}`);
  }
}
writeFileSync(join(OUT, `runtime-capture-${TAG}-metrics.json`), JSON.stringify(metrics, null, 1));
console.log('wrote', join(OUT, `runtime-capture-${TAG}-metrics.json`));
