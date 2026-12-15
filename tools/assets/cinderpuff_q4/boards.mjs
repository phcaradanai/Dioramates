import sharp from 'sharp';

const pilot = 'reports/art-production/cinderpuff-q4/CIN-008/';
const revision02 = process.argv.includes('--revision-02');
const path = pilot + (revision02 ? 'revision-02/' : '');
const reference = 'assets/references/mons/Cinderpuff/Cinderpuff Collection Character Catalog.png';
await sharp(reference).extract({ left: 1176, top: 694, width: 326, height: 226 }).png().toFile(path + 'reference.png');

async function board(name, rows, width, height, keepSize = false) {
  const parts = [];
  for (const [j, cells] of rows.entries()) {
    for (const [i, [label, filename]] of cells.entries()) {
      const picture = sharp(path + filename + '.png');
      const { data, info } = await (keepSize ? picture : picture.resize(width - 14, height - 34, { fit: 'inside' }))
        .png().toBuffer({ resolveWithObject: true });
      parts.push({ input: data, left: i * width + Math.floor((width - info.width) / 2),
        top: j * height + 33 + Math.floor((height - 33 - info.height) / 2) });
      parts.push({ input: Buffer.from(`<svg width="${width}" height="30"><text x="${width / 2}" y="22"
        text-anchor="middle" font-family="sans-serif" font-size="16" fill="#332b27">${label}</text></svg>`),
        left: i * width, top: j * height });
    }
  }
  await sharp({ create: { width: width * rows[0].length, height: height * rows.length, channels: 3, background: '#f7f3ee' } })
    .composite(parts).png().toFile(path + name + '.png');
}

const sizes = [128, 96, 64];
if (revision02) {
  await board('comparison', [
    [['Catalog reference', 'reference'], ['Previous · Cycles', '../hero'], ['Previous · Three.js', 'previous-three-neutral']],
    [['Revision 02 · Gameplay', 'game-idle'], ['Revision 02 · Cycles', 'hero'], ['Revision 02 · Three.js', 'three-neutral']],
  ], 390, 393);
  await board('desktop-scale', [
    sizes.map((size) => ['Previous · ' + size + ' px', 'previous-desktop-' + size]),
    sizes.map((size) => ['Revision 02 · ' + size + ' px', 'desktop-' + size]),
  ], 215, 180, true);
  await board('gameplay-comparison', [
    [['Previous · Gameplay', 'previous-game-idle'], ['Revision 02 · Gameplay', 'game-idle']],
  ], 483, 392);
  await board('detail-comparison', [
    [['Previous · Crest', '../crest'], ['Previous · Horn', '../horn'], ['Previous · Tail', '../tail']],
    [['Revision 02 · Crest', 'crest'], ['Revision 02 · Horn', 'horn'], ['Revision 02 · Tail', 'tail']],
  ], 345, 367);
} else {
  await board('comparison', [[['Catalog reference', 'reference'], ['R2 · Cycles', 'previous-hero'],
    ['Q4 · Cycles', 'hero'], ['Q4 · Three.js', 'three-neutral']]], 325, 348);
  await board('desktop-scale', [sizes.map((size) => [size + ' px', 'desktop-' + size])], 220, 206, true);
}
