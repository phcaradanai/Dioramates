import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
const root = path.resolve('reports/production/habitat-camera');
const registry = JSON.parse(fs.readFileSync('content/registry.json', 'utf8'));
const ids = Object.keys(registry.habitats);
const stage = process.argv[2] ?? 'before';
const cellW = 260, cellH = 253, cols = 5;
const layers = [];
for (const [i, id] of ids.entries()) {
  const x = i % cols * cellW, y = Math.floor(i / cols) * cellH;
  const img = await sharp(path.join(root, stage, id + '.png')).resize(250, 225).flatten({ background: '#252830' }).png().toBuffer();
  const label = Buffer.from('<svg width="260" height="26"><text x="8" y="18" font-family="Arial" font-size="13" fill="white">' + id + '</text></svg>');
  layers.push({ input: img, left: x + 5, top: y }, { input: label, left: x, top: y + 225 });
}
await sharp({ create: { width: cols * cellW, height: Math.ceil(ids.length / cols) * cellH, channels: 3, background: '#252830' } }).composite(layers).png().toFile(path.join(root, stage + '-sheet.png'));
