// Contact sheet of matched captures: one row per scenario, one column per representation.
// usage: node tools/hybrid/sheet.mjs <dir> <out.png> <scenario,scenario,...> [reps=mesh,billboard,multiview,blend,layered] [--crop x,y,w,h] [--scale 0.5]
import sharp from 'sharp';
import fs from 'node:fs';
const [dir, out, scenarios, repsArg] = process.argv.slice(2);
const reps = (repsArg && !repsArg.startsWith('--') ? repsArg : 'mesh,billboard,multiview,blend,layered').split(',');
const flag = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const crop = flag('--crop')?.split(',').map(Number);
const scale = Number(flag('--scale') ?? 1);
const rows = scenarios.split(',');
const first = await sharp(`${dir}/${rows[0]}__${reps[0]}.png`).metadata();
const [cw, ch] = crop ? [crop[2], crop[3]] : [first.width, first.height];
const w = Math.round(cw * scale), h = Math.round(ch * scale), pad = 22;
const comps = [];
for (let r = 0; r < rows.length; r++) for (let c = 0; c < reps.length; c++) {
  let img = sharp(`${dir}/${rows[r]}__${reps[c]}.png`);
  if (crop) img = img.extract({ left: crop[0], top: crop[1], width: crop[2], height: crop[3] });
  comps.push({ input: await img.resize(w, h).png().toBuffer(), left: c * w, top: r * (h + pad) + pad });
  if (r === 0) comps.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${pad}"><text x="6" y="16" font-size="14" font-family="sans-serif" fill="#fff">${reps[c]}</text></svg>`), left: c * w, top: 0 });
}
for (let r = 1; r < rows.length; r++) comps.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${pad}"><text x="6" y="16" font-size="14" font-family="sans-serif" fill="#ddd">${rows[r]}</text></svg>`), left: 0, top: r * (h + pad) });
await sharp({ create: { width: w * reps.length, height: rows.length * (h + pad) + pad - pad, channels: 3, background: '#222' } }).composite(comps).png().toFile(out);
console.log(out);
