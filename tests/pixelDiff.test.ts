import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
// The visual diff helper is an untyped plain-JS CLI module under tools/visual; exercise it in-process
// (same sharp dependency tests/hybrid.test.ts already uses), never by spawning a child process.
// @ts-expect-error -- tools/visual/pixel-diff.mjs is plain ESM without a declaration file
import { compareImages } from '../tools/visual/pixel-diff.mjs';

const SIZE = 64;
const BASE = { r: 46, g: 134, b: 193 };
const CHANGED = { r: 230, g: 126, b: 64 };
const RECT = { x: 20, y: 14, w: 10, h: 10 };

type Rgb = { r: number; g: number; b: number };

/** 64x64 RGB raw pixels: solid BASE, optionally with the 10x10 CHANGED rectangle. */
function pixels(rect?: typeof RECT): Buffer {
  const buf = Buffer.alloc(SIZE * SIZE * 3);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const inside = rect !== undefined && x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
      const c: Rgb = inside ? CHANGED : BASE;
      const i = (y * SIZE + x) * 3;
      buf[i] = c.r;
      buf[i + 1] = c.g;
      buf[i + 2] = c.b;
    }
  }
  return buf;
}

describe('visual pixel-diff tool (tools/visual/pixel-diff.mjs)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pixel-diff-test-'));
  let a = '';
  let b = '';
  let same = '';
  let small = '';

  beforeAll(async () => {
    a = path.join(dir, 'a.png');
    b = path.join(dir, 'b.png');
    same = path.join(dir, 'same.png');
    small = path.join(dir, 'small.png');
    const png = (file: string, raw: Buffer) => sharp(raw, { raw: { width: SIZE, height: SIZE, channels: 3 } }).png().toFile(file);
    await png(a, pixels());
    await png(b, pixels(RECT));
    await png(same, pixels()); // separately encoded file with identical pixels
    await sharp({ create: { width: 32, height: 32, channels: 3, background: BASE } }).png().toFile(small);
  });

  afterAll(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('counts the changed rectangle, keeps defaults, and writes a red/grey heatmap', async () => {
    const diff = path.join(dir, 'diff.png');
    const m = await compareImages(a, b, { out: diff });
    expect(Object.keys(m)).toEqual(['a', 'b', 'width', 'height', 'mismatchedPixels', 'totalPixels', 'mismatchRatio', 'diffPath']);
    expect(m).toMatchObject({
      a: path.resolve(a),
      b: path.resolve(b),
      width: SIZE,
      height: SIZE,
      mismatchedPixels: 100,
      totalPixels: SIZE * SIZE,
      diffPath: path.resolve(diff),
    });
    expect(m.mismatchRatio).toBe(100 / 4096);

    const { data, info } = await sharp(diff).raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height, info.channels]).toEqual([SIZE, SIZE, 4]);
    let red = 0;
    let grey = 0;
    let other = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] === 255 && data[i + 1] === 0 && data[i + 2] === 0 && data[i + 3] === 255) red++;
      else if (data[i] === 240 && data[i + 1] === 240 && data[i + 2] === 240 && data[i + 3] === 255) grey++;
      else other++;
    }
    expect({ red, grey, other }).toEqual({ red: 100, grey: 3996, other: 0 });
  });

  it('reports zero mismatches for identical pixels and omits optional keys', async () => {
    const m = await compareImages(a, same);
    expect(Object.keys(m)).toEqual(['a', 'b', 'width', 'height', 'mismatchedPixels', 'totalPixels', 'mismatchRatio']);
    expect(m).toMatchObject({ width: SIZE, height: SIZE, mismatchedPixels: 0, totalPixels: SIZE * SIZE, mismatchRatio: 0 });
  });

  it('keeps the exact total while adding the windowed maximum', async () => {
    const w8 = await compareImages(a, b, { windowSize: 8 });
    expect(Object.keys(w8)).toEqual(['a', 'b', 'width', 'height', 'mismatchedPixels', 'totalPixels', 'mismatchRatio', 'maxWindow']);
    expect(w8.mismatchedPixels).toBe(100); // total, not the windowed count
    expect(w8.maxWindow).toBe(64); // an 8x8 window covers 64 of the 100 changed pixels at most

    const w10 = await compareImages(a, b, { windowSize: 10 });
    expect(w10.mismatchedPixels).toBe(100);
    expect(w10.maxWindow).toBe(100); // a 10x10 window covers the whole rectangle
  });

  it('honours the matching threshold', async () => {
    expect((await compareImages(a, b, { threshold: 0 })).mismatchedPixels).toBe(100);
    expect((await compareImages(a, b, { threshold: 0.99 })).mismatchedPixels).toBe(0);
  });

  it('rejects missing files, dimension mismatches and overwriting an input', async () => {
    await expect(compareImages(a, path.join(dir, 'missing.png'))).rejects.toThrow(/input file not found/);
    await expect(compareImages(a, small)).rejects.toThrow(/dimension mismatch: a is 64x64, b is 32x32/);
    const before = fs.readFileSync(a);
    await expect(compareImages(a, b, { out: a })).rejects.toThrow(/--out must not overwrite an input image/);
    expect(fs.readFileSync(a).equals(before)).toBe(true); // the guard fires before anything is written
  });
});
