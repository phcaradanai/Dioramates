#!/usr/bin/env node
/**
 * Dioramates — regenerate the committed application icon files from build/icon.svg.
 *
 *   node tools/release/make-icon.mjs [--check]
 *
 * Inputs : build/icon.svg (original project-owned artwork; edit this file to change the icon)
 * Outputs: build/icon.png  (1024x1024 master PNG, transparent outside the squircle)
 *          build/icon-256.png (256x256 preview used for manual inspection)
 *          build/icon.ico  (multi-resolution Windows icon: 256, 128, 64, 48, 32, 16 PNG frames)
 *
 * Uses only the already-installed `sharp` devDependency (SVG rasteriser bundled with sharp); no network access.
 * `--check` renders in memory and fails if the committed outputs are missing or stale.
 *
 * ICO container layout (Windows Vista+ PNG-compressed frames):
 *   ICONDIR  { reserved u16 = 0, type u16 = 1, count u16 = N }
 *   ICONDIRENTRY[N] { width u8 (0 = 256), height u8 (0 = 256), colors u8 = 0, reserved u8 = 0,
 *                     planes u16 = 1, bitCount u16 = 32, bytesInRes u32, imageOffset u32 }
 *   then each frame's PNG bytes back to back.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BUILD = path.join(ROOT, 'build');
export const ICON_SIZES = [256, 128, 64, 48, 32, 16];
export const ICON_PATHS = {
  svg: path.join(BUILD, 'icon.svg'),
  png: path.join(BUILD, 'icon.png'),
  preview256: path.join(BUILD, 'icon-256.png'),
  ico: path.join(BUILD, 'icon.ico'),
};

/** Render the SVG to a square PNG buffer at `size` px. */
export async function renderPng(svgBuffer, size) {
  return sharp(svgBuffer, { density: Math.max(72, Math.ceil((72 * size * 4) / 1024)) })
    .resize(size, size, { fit: 'fill' })
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .toBuffer();
}

/** Wrap PNG frames (largest first) in an ICO container. */
export function buildIco(frames) {
  const count = frames.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(count, 4);
  const dir = Buffer.alloc(16 * count);
  let offset = header.length + dir.length;
  frames.forEach(({ size, data }, i) => {
    const at = i * 16;
    dir.writeUInt8(size >= 256 ? 0 : size, at + 0);
    dir.writeUInt8(size >= 256 ? 0 : size, at + 1);
    dir.writeUInt8(0, at + 2); // palette colours
    dir.writeUInt8(0, at + 3); // reserved
    dir.writeUInt16LE(1, at + 4); // colour planes
    dir.writeUInt16LE(32, at + 6); // bits per pixel
    dir.writeUInt32LE(data.length, at + 8);
    dir.writeUInt32LE(offset, at + 12);
    offset += data.length;
  });
  return Buffer.concat([header, dir, ...frames.map((f) => f.data)]);
}

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

async function main() {
  const check = process.argv.includes('--check');
  if (!fs.existsSync(ICON_PATHS.svg)) {
    console.error('[icon] missing source', path.relative(ROOT, ICON_PATHS.svg));
    process.exit(1);
  }
  const svg = fs.readFileSync(ICON_PATHS.svg);
  const png = await renderPng(svg, 1024);
  const preview = await renderPng(svg, 256);
  const frames = [];
  for (const size of ICON_SIZES) frames.push({ size, data: size === 256 ? preview : await renderPng(svg, size) });
  const ico = buildIco(frames);
  const outputs = [
    [ICON_PATHS.png, png, 'master PNG 1024x1024'],
    [ICON_PATHS.preview256, preview, 'preview PNG 256x256'],
    [ICON_PATHS.ico, ico, `ICO ${ICON_SIZES.length} frames (${ICON_SIZES.join('/')})`],
  ];
  let stale = 0;
  for (const [file, data, label] of outputs) {
    const rel = path.relative(ROOT, file);
    const existing = fs.existsSync(file) ? fs.readFileSync(file) : null;
    if (check) {
      const ok = existing && existing.equals(data);
      if (!ok) stale++;
      console.log(`[icon] ${ok ? 'ok   ' : 'STALE'} ${rel} ${label} ${data.length} bytes sha256=${sha256(data).slice(0, 16)}…`);
    } else {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, data);
      console.log(`[icon] wrote ${rel} ${label} ${data.length} bytes sha256=${sha256(data)}`);
    }
  }
  // ICO structural self-check.
  const rd = fs.readFileSync(check ? ICON_PATHS.ico : ICON_PATHS.ico);
  const n = rd.readUInt16LE(4);
  if (rd.readUInt16LE(2) !== 1 || n !== ICON_SIZES.length) throw new Error('ICO self-check failed: bad header/count');
  for (let i = 0; i < n; i++) {
    const at = 6 + i * 16;
    const bytes = rd.readUInt32LE(at + 8);
    const off = rd.readUInt32LE(at + 12);
    if (rd.subarray(off, off + 8).toString('hex') !== '89504e470d0a1a0a') throw new Error(`ICO self-check failed: frame ${i} is not a PNG`);
    if (off + bytes > rd.length) throw new Error(`ICO self-check failed: frame ${i} overruns file`);
  }
  if (check && stale) {
    console.error(`[icon] ${stale} generated icon file(s) are stale; run node tools/release/make-icon.mjs`);
    process.exit(1);
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error('[icon] ' + (e && e.message ? e.message : String(e))); process.exit(1); });
}
