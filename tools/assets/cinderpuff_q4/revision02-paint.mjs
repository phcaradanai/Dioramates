import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';

const root = 'assets/creature/variants/cinderpuff/CIN-008-solstice-q4';
const { data, info: { width, height } } = await sharp(root + '/Solstice-Albedo.png')
  .removeAlpha().raw().toBuffer({ resolveWithObject: true });
const clip = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => {
  t = clip(t);
  return t * t * (3 - 2 * t);
};
const blend = (a, b, f) => a.map((v, channel) => v + f * (b[channel] - v));
const ivory = [253, 237, 211];
const peach = [234, 183, 155];
const lavender = [214, 173, 207];
const wave = [255, 249, 224];
const diamonds = [
  [.174, .518, .043, [255, 249, 231]],
  [.266, .508, .041, [253, 241, 223]],
  [.213, .225, .044, [255, 228, 153]],
];
for (let y = 0; y < height; y++) {
  const v = 1 - (y + .5) / height;
  for (let x = 0; x < width; x++) {
    const index = (y * width + x) * 3;
    const side = Math.abs((x + .5) / width - .5);
    const mask = smooth((side - .102) / .055);
    if (mask === 0) continue;
    const belly = .65 * clip(1 - v / .63) ** 1.15;
    const aurora = .79 * smooth((side - .104) / .28) * Math.exp(-((v - .545) ** 2) / .095);
    let rgb = blend(blend(ivory, peach, belly), lavender, aurora);
    const stripe = .31 + .085 * Math.sin(clip((side - .1) / .34) * 2.4 * Math.PI);
    const thickness = .057 * Math.sin(clip((side - .09) / .22) * Math.PI / 2);
    const ribbon = smooth((thickness - Math.abs(v - stripe)) * 190) * smooth((.50 - side) * 40);
    rgb = blend(rgb, wave, .965 * ribbon);
    for (const [column, row, size, color] of diamonds) {
      const distance = Math.abs(side - column) / (size * .38) + Math.abs(v - row) / size;
      rgb = blend(rgb, color, smooth((1 - distance) * 8));
    }
    const next = blend([...data.subarray(index, index + 3)], rgb, mask);
    for (let channel = 0; channel < 3; channel++) data[index + channel] = Math.round(next[channel]);
  }
}
await mkdir(root + '-r02', { recursive: true });
await sharp(data, { raw: { width, height, channels: 3 } })
  .png().toFile(root + '-r02/Solstice-Albedo.png');
