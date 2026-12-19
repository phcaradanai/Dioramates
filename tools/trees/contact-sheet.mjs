// Compose the owner tree library contact sheet from raw-model renders.
// Read-only with respect to assets: it only reads tools/trees/sources.json, the prep/integration reports,
// content/objects.json and the three-quarter PNGs rendered by tools/trees/render_orig.py.
// usage: node tools/trees/contact-sheet.mjs --raw <render-dir> [--out reports/trees/owner-tree-contact-sheet.jpg]
import sharp from 'sharp';
import { readFileSync, writeFileSync, statSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const rawDir = arg('--raw');
if (!rawDir) throw new Error('usage: node tools/trees/contact-sheet.mjs --raw <dir with <raw-tag>-three_quarter.png renders> [--out <jpg>]');
const outFile = resolve(root, arg('--out', 'reports/trees/owner-tree-contact-sheet.jpg'));
const sidecar = arg('--sidecar', outFile.replace(/\.jpe?g$/i, '.json'));

const sources = JSON.parse(readFileSync(resolve(root, 'tools/trees/sources.json'), 'utf8'));
const table = JSON.parse(readFileSync(resolve(root, 'reports/trees/integration-table.json'), 'utf8')).trees;
const objects = JSON.parse(readFileSync(resolve(root, 'content/objects.json'), 'utf8')).objects;

// Human-readable identity per registry id (reference titles; stylisation prefixes trimmed like the object labels).
const NAMES = {
  v1: 'Whimsical Broadleaf Tree', v2: 'Stylized Autumn Maple', v3: 'Stylized Sakura Blossom Tree', v4: 'Stylized Layered Evergreen Pine',
  cactus: 'Flowering Saguaro Cactus', coconut: 'Tropical Palm Tree', dungeon: 'Enchanted Dungeon Crystal Tree',
  grape: 'Sea Grape Tree', hollow: 'Enchanted Twisted Hollow Tree', mushroom: 'Alien Mushroom Tree Sculptures',
  crystal: 'Glowing Crystal Tree in Indigo Bloom', frozen: 'Frozen Crystal Weeping Willow', molten: 'Molten Crystal Tree',
  streampunk: 'Steampunk Gear Tree with Amber Cores', tropiary: 'Low-Poly Cubic Green Topiary Tree',
  birch: 'Silver Birch Tree', acacia: 'Stylized Low-Poly Acacia Tree', banyan: 'Majestic Stylized Banyan Tree',
  ginkgo: 'Golden Ginkgo Tree', joshua: 'Stylized Joshua Tree in Bloom',
};
// Owner models delivered after the 2026-12-15 library: birch, then the four of the 2026-12-18 habitat art correction.
const NEW_IDS = new Set(['birch', 'acacia', 'banyan', 'ginkgo', 'joshua']);
const ORDER = ['v1', 'v2', 'v3', 'v4', 'cactus', 'coconut', 'dungeon', 'grape', 'hollow', 'mushroom', 'crystal', 'frozen', 'molten', 'streampunk', 'tropiary',
  'birch', 'acacia', 'banyan', 'ginkgo', 'joshua'];

const esc = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const fmtBytes = (n) => (n / 1e6).toFixed(2) + ' MB';
const fmtInt = (n) => Math.round(n).toLocaleString('en-US');

const COLS = 5, CELL_W = 512, IMG = 512, GAP_X = 28, GAP_Y = 26, MARGIN = 44;
const HEADER_H = 138, LABEL_H = 116;
const ROWS = Math.ceil(ORDER.length / COLS);
const SHEET_W = MARGIN * 2 + COLS * CELL_W + (COLS - 1) * GAP_X;
const GRID_TOP = HEADER_H + 6;

const cells = [];
for (let index = 0; index < ORDER.length; index++) {
  const id = ORDER[index];
  const source = sources.find((s) => s.id === id);
  const row = table.find((t) => t.id === id);
  if (!source || !row) throw new Error(`missing registry/integration row for ${id}`);
  const col = index % COLS, line = Math.floor(index / COLS);
  const x = MARGIN + col * (CELL_W + GAP_X);
  const y = GRID_TOP + line * (IMG + LABEL_H + GAP_Y);
  // render_orig.py was invoked with the raw file's basename minus extension and spaces.
  const tag = basename(source.file, '.glb').replaceAll(' ', '');
  const renderFile = join(resolve(rawDir), `${tag}-three_quarter.png`);
  if (!existsSync(renderFile)) throw new Error(`missing raw render ${renderFile}; run tools/trees/render_orig.py on ${source.file} first`);
  const renderBytes = readFileSync(renderFile);
  const embedded = await sharp(renderBytes).resize(IMG, IMG, { fit: 'cover' }).jpeg({ quality: 93, chromaSubsampling: '4:4:4' }).toBuffer();
  const objectId = `hybrid_tree_${source.runtimeId}`;
  const object = objects[objectId];
  if (!object) throw new Error(`missing object ${objectId}`);
  const recipe = Boolean(object.visual?.recipe);
  const runtimeFile = basename(row.runtime.file);
  cells.push({ index, id, source, row, object, objectId, x, y, renderFile, renderSha256: createHash('sha256').update(renderBytes).digest('hex'), embedded, recipe });
}

const bg = '#f5f2ea';
const ink = '#1c2228';
const sub = '#4c555d';
const faint = '#6a737b';
const rule = '#d9d3c6';
const svg = [];
svg.push(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${SHEET_W}" height="${GRID_TOP + ROWS * (IMG + LABEL_H) + (ROWS - 1) * GAP_Y + 78}" viewBox="0 0 ${SHEET_W} ${GRID_TOP + ROWS * (IMG + LABEL_H) + (ROWS - 1) * GAP_Y + 78}">`);
svg.push(`<rect width="100%" height="100%" fill="${bg}"/>`);
const sans = `font-family="Segoe UI, Selawik, Arial, Helvetica, sans-serif"`;
const mono = `font-family="Consolas, 'Cascadia Mono', 'Courier New', monospace"`;
// header
svg.push(`<text x="${MARGIN}" y="58" ${sans} font-size="38" font-weight="700" fill="${ink}">Owner Tree Asset Library <tspan fill="#9a6a1f">·</tspan> ${ORDER.length} raw models</text>`);
svg.push(`<text x="${MARGIN}" y="90" ${sans} font-size="18" fill="${sub}">Pocket Biomes · visual asset-selection contact sheet · untouched owner GLBs from assets/models_mesh/trees · renders are read-only Workbench views of the raw models</text>`);
svg.push(`<text x="${SHEET_W - MARGIN}" y="58" text-anchor="end" ${sans} font-size="16" font-weight="600" fill="#2c5f45">RUNTIME DERIVATIVES READY · ${ORDER.length} / ${ORDER.length}</text>`);
svg.push(`<text x="${SHEET_W - MARGIN}" y="83" text-anchor="end" ${sans} font-size="14" fill="${faint}">registry tools/trees/sources.json · new five marked NEW</text>`);
svg.push(`<line x1="${MARGIN}" y1="${HEADER_H - 8}" x2="${SHEET_W - MARGIN}" y2="${HEADER_H - 8}" stroke="${rule}" stroke-width="2"/>`);

for (const c of cells) {
  const { x, y, id, source, row, object, objectId, recipe } = c;
  const isNew = NEW_IDS.has(id);
  const imgY = y;
  svg.push(`<clipPath id="clip${c.index}"><rect x="${x}" y="${imgY}" width="${IMG}" height="${IMG}" rx="16"/></clipPath>`);
  svg.push(`<rect x="${x - 1}" y="${imgY - 1}" width="${IMG + 2}" height="${IMG + 2}" rx="17" fill="#ffffff"/>`);
  svg.push(`<image x="${x}" y="${imgY}" width="${IMG}" height="${IMG}" clip-path="url(#clip${c.index})" xlink:href="data:image/jpeg;base64,${c.embedded.toString('base64')}"/>`);
  svg.push(`<rect x="${x}" y="${imgY}" width="${IMG}" height="${IMG}" rx="16" fill="none" stroke="${isNew ? '#c58a25' : '#cfc9bc'}" stroke-width="${isNew ? 2.5 : 1.5}"/>`);
  const base = imgY + IMG;
  // line 1: identity + NEW/EXISTING badge
  svg.push(`<text x="${x + 2}" y="${base + 32}" ${sans} font-size="23" font-weight="700" fill="${ink}">${esc(NAMES[id])}</text>`);
  if (isNew) {
    svg.push(`<rect x="${x + IMG - 68}" y="${base + 12}" width="68" height="25" rx="12.5" fill="#f0b243"/>`);
    svg.push(`<text x="${x + IMG - 34}" y="${base + 29.5}" text-anchor="middle" ${sans} font-size="12.5" font-weight="700" fill="#3d2b05" letter-spacing="0.8">NEW</text>`);
  } else {
    svg.push(`<rect x="${x + IMG - 92}" y="${base + 12}" width="92" height="25" rx="12.5" fill="#e8e3d7"/>`);
    svg.push(`<text x="${x + IMG - 46}" y="${base + 29.5}" text-anchor="middle" ${sans} font-size="11.5" font-weight="700" fill="#5b594f" letter-spacing="0.7">REGISTERED</text>`);
  }
  // line 2: object id + registry id
  svg.push(`<text x="${x + 2}" y="${base + 58}" ${sans} font-size="14.5" fill="${sub}"><tspan ${mono} font-size="14" font-weight="700" fill="#263038">${esc(objectId)}</tspan><tspan fill="#9aa1a7">&#160;&#160;·&#160;&#160;</tspan>registry&#160;id&#160;<tspan ${mono} font-size="14" fill="#263038">${id}</tspan></text>`);
  // line 3: raw source file, bytes, triangles
  svg.push(`<text x="${x + 2}" y="${base + 79}" ${sans} font-size="13.5" fill="${faint}">raw&#160;<tspan ${mono} font-size="13" fill="#454d54">${esc(basename(source.file))}</tspan>&#160;· ${fmtBytes(source.bytes)}&#160;· ${fmtInt(row.source.triangles)}&#160;tris</text>`);
  // line 4: runtime status pill + runtime derivative file / bytes / height
  const pill = recipe ? 'RUNTIME READY · MESH DEFAULT' : 'RUNTIME READY · MESH ONLY';
  const pillW = recipe ? 222 : 192;
  svg.push(`<rect x="${x + 2}" y="${base + 91}" width="${pillW}" height="25" rx="6" fill="#266445"/>`);
  svg.push(`<text x="${x + 2 + pillW / 2}" y="${base + 108.5}" text-anchor="middle" ${sans} font-size="11.5" font-weight="700" fill="#ffffff" letter-spacing="0.7">${pill}</text>`);
  svg.push(`<text x="${x + 2 + pillW + 10}" y="${base + 108}" ${sans} font-size="13.5" fill="#333c44"><tspan ${mono} font-size="13" fill="#263038">${esc(basename(row.runtime.file))}</tspan>&#160;· ${fmtBytes(row.runtime.bytes)}&#160;· ${row.heightM.toFixed(1)}&#160;m</text>`);
}

const footerY = GRID_TOP + ROWS * (IMG + LABEL_H) + (ROWS - 1) * GAP_Y + 20;
const footerH = 78;
svg.push(`<line x1="${MARGIN}" y1="${footerY}" x2="${SHEET_W - MARGIN}" y2="${footerY}" stroke="${rule}" stroke-width="1.5"/>`);
svg.push(`<text x="${MARGIN}" y="${footerY + 26}" ${sans} font-size="14" fill="${sub}">Render provenance: Blender 5.3 headless · tools/trees/render_orig.py · BLENDER_WORKBENCH, STUDIO light, TEXTURE colour, orthographic three-quarter view, 900×900 PNG · raw GLBs imported read-only and left untouched.</text>`);
svg.push(`<text x="${MARGIN}" y="${footerY + 48}" ${sans} font-size="14" fill="${faint}">Composed by tools/trees/contact-sheet.mjs · ${COLS}×${ROWS} grid, registry order · provisional asset-selection evidence only; not a placement assignment, rarity or approval. Names for v1–v4/cactus/coconut/dungeon/grape/hollow/mushroom follow their owner reference titles.</text>`);
svg.push(`<text x="${SHEET_W - MARGIN}" y="${footerY + 26}" text-anchor="end" ${mono} font-size="13" fill="${faint}">full report: reports/trees/OWNER-TREE-LIBRARY-2026-12-15.md</text>`);
svg.push('</svg>');

const svgText = svg.join('\n');
mkdirSync(dirname(outFile), { recursive: true });
const rendered = await sharp(Buffer.from(svgText)).jpeg({ quality: 90, chromaSubsampling: '4:4:4', mozjpeg: true }).toFile(outFile);
const meta = { generatedAt: new Date().toISOString(), generator: 'tools/trees/contact-sheet.mjs', output: { file: outFile.replace(root + '\\', '').replaceAll('\\', '/'), width: rendered.width, height: rendered.height, bytes: rendered.size, sha256: createHash('sha256').update(readFileSync(outFile)).digest('hex') },
  render: { tool: 'tools/trees/render_orig.py', blender: 'Blender 5.3 headless', engine: 'BLENDER_WORKBENCH', shading: 'STUDIO + TEXTURE colour', resolution: '900x900 PNG', view: 'three_quarter', tagRule: 'raw basename minus extension and spaces', rawDir: resolve(rawDir) },
  columns: COLS, rows: ROWS, cells: cells.map((c) => ({ position: [c.index % COLS, Math.floor(c.index / COLS)], humanName: NAMES[c.id], registryId: c.id, objectId: c.objectId, rawFile: c.source.file, rawSha256: c.source.sha256, runtimeFile: c.row.runtime.file, runtimeStatus: c.recipe ? 'runtime ready; mesh default + impostor LOD recipe' : 'runtime ready; mesh-only derivative', runtimeBytes: c.row.runtime.bytes, runtimeTriangles: c.row.runtime.triangles, heightM: c.row.heightM, renderFile: c.renderFile, renderSha256: c.renderSha256 })) };
if (sidecar) writeFileSync(resolve(root, sidecar), JSON.stringify(meta, null, 1) + '\n');
console.log(JSON.stringify({ out: outFile, bytes: rendered.size, width: rendered.width, height: rendered.height, cells: cells.length, sidecar }));
