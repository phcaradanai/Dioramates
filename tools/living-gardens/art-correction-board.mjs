/**
 * Boards for the habitat art correction (2026-12-18). Read-only over captures; writes JPGs.
 *   node tools/living-gardens/art-correction-board.mjs
 * - comparison.jpg: per habitat — concept reference | before (living-gardens recovery capture) | after
 * - gardens-after.jpg: the 13 corrected gardens in one preview board (same layout as the earlier gardens.jpg)
 * Captures come from tools/living-gardens/validate-runtime.mjs (built Electron, Max 960×720, high, same camera).
 */
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const E = path.join(ROOT, 'reports/production/habitat-art-correction');
const CONCEPTS = 'assets/references/tiles/concepts-ingame';
const HABITATS = [
  ['forgotten-hollow', 'Forgotten Hollow', 'Forgotten Hollow Enchanted Forest Diorama.png'],
  ['oasis-ruins-sanctuary', 'Oasis Ruins Sanctuary', 'Isometric Oasis Ruins Sanctuary.png'],
  ['countryside-waterfall-village', 'Countryside Waterfall Village', 'Whimsical Countryside Waterfall Village.png'],
  ['fantasy-tea-garden', 'Fantasy Tea Garden', 'Cozy Fantasy Tea Garden Diorama.png'],
  ['frostland-kingdom', 'Frostland Kingdom', 'Pastel Frostland Kingdom Diorama.png'],
  ['pastel-french-garden', 'Pastel French Garden', 'Pastel French Garden Tile Diorama.png'],
  ['golden-oasis', 'Golden Oasis', 'Nine-Tile Golden Oasis Diorama.png'],
  ['enchanted-twilight-forest', 'Enchanted Twilight Forest', 'Enchanted Twilight Forest Diorama.png'],
  ['mossy-sanctuary', 'Mossy Sanctuary', 'Mossy Sanctuary Shrine Garden.png'],
  ['ember-valley', 'Ember Valley', 'Ember Valley Crystal Garden.png'],
  ['alien-lunar-garden', 'Alien Lunar Garden', 'Whimsical Alien Lunar Garden Tiles.png'],
  ['clockwork-botanical-garden', 'Clockwork Botanical Garden', 'Steampunk Clockwork Botanical Garden.png'],
  ['crystal-cavern', 'Crystal Cavern', 'Pastel Crystal Cavern Habitat.png'],
];
const BG = '#f5efe4';
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const text = (w, h, s, size = 20, weight = 400, fill = '#3b2f2f') => Buffer.from(
  `<svg width="${w}" height="${h}"><text x="${w / 2}" y="${h * 0.68}" text-anchor="middle" font-family="Segoe UI, Arial" font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(s)}</text></svg>`);
// Captures are 960×720 with the diorama centred; crop the empty margin.
const crop = (file, w, h) => sharp(file).extract({ left: 60, top: 40, width: 840, height: 630 }).resize(w, h).toBuffer();
const concept = (file, w, h) => sharp(file).resize(w, h, { fit: 'contain', background: BG }).toBuffer();

async function comparison() {
  const cw = 420, ch = 315, head = 34, rowH = ch + head;
  const comps = [];
  const top = 60;
  for (const [i, label] of ['Concept reference', 'Before (living-gardens capture)', 'After (art correction)'].entries())
    comps.push({ input: text(cw, top, label, 22, 600), left: 200 + i * cw, top: 0 });
  for (const [r, [id, label, ref]] of HABITATS.entries()) {
    const y = top + r * rowH;
    comps.push({ input: text(200, rowH, label, 14, 600), left: 0, top: y });
    comps.push({ input: await concept(path.join(ROOT, CONCEPTS, ref), cw, ch), left: 200, top: y + head / 2 });
    comps.push({ input: await crop(path.join(E, 'before', id + '.png'), cw, ch), left: 200 + cw, top: y + head / 2 });
    comps.push({ input: await crop(path.join(E, 'after', id + '.png'), cw, ch), left: 200 + 2 * cw, top: y + head / 2 });
  }
  await sharp({ create: { width: 200 + 3 * cw, height: top + HABITATS.length * rowH, channels: 3, background: BG } })
    .composite(comps).jpeg({ quality: 84 }).toFile(path.join(E, 'comparison.jpg'));
}

async function board() {
  const cw = 400, ch = 300, lab = 50, cols = 4;
  const comps = [];
  for (const [i, [id, label]] of HABITATS.entries()) {
    const x = (i % cols) * cw, y = Math.floor(i / cols) * (ch + lab);
    comps.push({ input: await crop(path.join(E, 'after', id + '.png'), cw, ch), left: x, top: y });
    comps.push({ input: text(cw, lab, label, 19, 500), left: x, top: y + ch });
  }
  const x = cw, y = 3 * (ch + lab);
  comps.push({ input: text(cw * 2, 80, 'DIORAMATES — habitat art correction', 34, 700), left: x, top: y + 60 });
  comps.push({ input: text(cw * 2, 40, '13 gardens · 117 modular tiles · built Electron, Max 960×720, High', 19), left: x, top: y + 150 });
  comps.push({ input: text(cw * 2, 40, 'Candidate — pending human art approval · owner trees only', 19), left: x, top: y + 195 });
  await sharp({ create: { width: cols * cw, height: 4 * (ch + lab), channels: 3, background: BG } })
    .composite(comps).jpeg({ quality: 86 }).toFile(path.join(E, 'gardens-after.jpg'));
}

fs.mkdirSync(E, { recursive: true });
await comparison();
await board();
console.log('wrote', path.relative(ROOT, path.join(E, 'comparison.jpg')), path.relative(ROOT, path.join(E, 'gardens-after.jpg')));
