#!/usr/bin/env node
/**
 * pixel-diff — metrics-only pixel comparison for two rasters of the same size.
 *
 * Decodes both inputs to 8-bit sRGB RGBA with the project's already-installed `sharp`, compares them
 * with the vendored pixelmatch 8.0.0 (OKLab HyAB threshold, anti-aliasing detection), and prints one
 * JSON object on stdout. Optionally writes a diff heatmap PNG.
 *
 * This is a measurement tool, not a visual gate: exit status 0 means "the comparison ran", even when
 * every pixel differs. A low mismatch count is evidence, never an approval or a proof of quality.
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import pixelmatch from './pixelmatch/index.js';

const DEFAULT_THRESHOLD = 0.1;
// pixelmatch draws differing pixels that are darker in b with diffColorAlt; red remains for the rest.
const DIFF_COLOR_ALT = [0, 80, 255];
const RESIZE_PATTERN = /^(\d+)x(\d+)$/i;

const USAGE = `pixel-diff — metrics-only perceptual pixel comparison (sharp + vendored pixelmatch 8.0.0)

Usage:
  node tools/visual/pixel-diff.mjs <a> <b> [options]

Inputs:
  <a> <b>             PNG or JPEG images to compare. Without --resize both must have
                      identical dimensions.

Options:
  --threshold <n>     pixelmatch matching threshold, 0..1 (default 0.1); it is the
                      maximum OKLab HyAB distance for pixels to count as equal.
                      Lower is more sensitive.
  --include-aa        Count anti-aliased pixels as differences (default: detect and
                      ignore likely AA pixels).
  --window-size <n>   Also report maxWindow: the largest number of differing pixels
                      found in any n x n sliding window (n is clamped to the image).
  --resize <WxH>      Resample BOTH inputs to exactly W x H (Lanczos3, fit fill)
                      before comparing, e.g. --resize 640x360. width/height in the
                      report are the compared (resized) dimensions.
  --out <png>         Write a diff heatmap PNG. Differing pixels are red (b lighter
                      than a, or same lightness) or blue (b darker than a);
                      AA-excluded candidates are yellow and similar pixels grey.
                      Parent directories are created.
  -h, --help          Show this help and exit.

Output:
  One JSON object on stdout; the exit status does not depend on the result:
    a, b             absolute input paths
    width, height    compared dimensions
    mismatchedPixels number of pixels pixelmatch counted as different
    totalPixels      width * height
    mismatchRatio    mismatchedPixels / totalPixels
    maxWindow        only with --window-size: max counted diffs in any n x n window
    diffPath         only with --out: absolute path of the written PNG

Exit codes:
  0  comparison ran (differences are reported as metrics, not as failure)
  1  missing/unreadable input, undecodable image, dimension mismatch, or write failure
  2  bad arguments

This tool measures differences; it is not a pass/fail visual gate or an approval.`;

class UsageError extends Error {}

/** Windows paths compare case-insensitively; elsewhere byte-for-byte. */
function samePath(p, q) {
  return process.platform === 'win32' ? p.toLowerCase() === q.toLowerCase() : p === q;
}

/** @param {string[]} argv */
function parseArgs(argv) {
  const inputs = [];
  let help = false;
  let threshold = DEFAULT_THRESHOLD;
  let includeAA = false;
  let out = null;
  let windowSize = null;
  let resize = null;

  const valueOf = (name, index) => {
    const arg = argv[index];
    const eq = arg.indexOf('=');
    if (eq !== -1) return { value: arg.slice(eq + 1), next: index };
    if (index + 1 >= argv.length) throw new UsageError(`${name} needs a value`);
    return { value: argv[index + 1], next: index + 1 };
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--') {
      inputs.push(...argv.slice(i + 1));
      break;
    }
    if (arg === '-h' || arg === '--help') {
      help = true;
      continue;
    }
    if (arg === '--include-aa') {
      includeAA = true;
      continue;
    }
    const name = arg.includes('=') ? arg.slice(0, arg.indexOf('=')) : arg;
    if (name === '--threshold' || name === '--out' || name === '--window-size' || name === '--resize') {
      const { value, next } = valueOf(name, i);
      i = next;
      if (name === '--threshold') {
        const parsed = Number(value);
        if (value.trim() === '' || !Number.isFinite(parsed) || parsed < 0 || parsed > 1) {
          throw new UsageError(`--threshold must be a number from 0 to 1 (got ${JSON.stringify(value)})`);
        }
        threshold = parsed;
      } else if (name === '--out') {
        if (value === '') throw new UsageError('--out needs a non-empty path');
        out = value;
      } else if (name === '--window-size') {
        const parsed = Number(value);
        if (!/^\d+$/.test(value) || !Number.isSafeInteger(parsed) || parsed < 1) {
          throw new UsageError(`--window-size must be a positive integer (got ${JSON.stringify(value)})`);
        }
        windowSize = parsed;
      } else {
        const match = RESIZE_PATTERN.exec(value);
        const width = match ? Number(match[1]) : NaN;
        const height = match ? Number(match[2]) : NaN;
        if (!match || !Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1) {
          throw new UsageError(`--resize must be WxH with positive integers, e.g. 640x360 (got ${JSON.stringify(value)})`);
        }
        resize = { width, height };
      }
      continue;
    }
    if (arg.startsWith('-') && arg !== '-') throw new UsageError(`unknown option: ${arg}`);
    inputs.push(arg);
  }

  if (help) return { help: true };
  if (inputs.length !== 2) {
    throw new UsageError(inputs.length < 2
      ? `expected two input images, got ${inputs.length}`
      : `expected exactly two input images, got ${inputs.length} (quote paths that contain spaces)`);
  }
  return { help: false, a: inputs[0], b: inputs[1], threshold, includeAA, out, windowSize, resize };
}

/**
 * Decode one image to 8-bit sRGB RGBA via sharp. The result is copied into a fresh, 4-byte-aligned
 * Uint8Array so pixelmatch can safely view it as Uint32Array words regardless of Buffer pooling.
 * @param {string} file
 * @param {{ width: number, height: number } | null} resize
 */
async function decodeRgba(file, resize) {
  const resolved = path.resolve(file);
  let stat;
  try {
    stat = await fs.promises.stat(resolved);
  } catch (error) {
    if (error?.code === 'ENOENT') throw new Error(`input file not found: ${file}`);
    throw new Error(`cannot read input ${file}: ${error?.message ?? error}`);
  }
  if (!stat.isFile()) throw new Error(`input is not a regular file: ${file}`);

  let pipeline = sharp(resolved);
  if (resize) pipeline = pipeline.resize(resize.width, resize.height, { fit: 'fill', kernel: 'lanczos3' });
  let decoded;
  try {
    decoded = await pipeline.toColourspace('srgb').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  } catch (error) {
    throw new Error(`cannot decode ${file} as an image: ${error?.message ?? error}`);
  }
  const { data, info } = decoded;
  if (info.channels !== 4) throw new Error(`sharp returned ${info.channels} channels for ${file}; expected RGBA`);
  const byteLength = info.width * info.height * 4;
  if (data.length !== byteLength) {
    throw new Error(`unexpected decoded byte length ${data.length} for ${file} (${info.width}x${info.height})`);
  }
  const rgba = new Uint8Array(byteLength);
  rgba.set(data);
  return { rgba, width: info.width, height: info.height };
}

/**
 * Compare two images and return the metrics object. Pure computation plus optional file reads/writes;
 * never throws on pixel differences. Throws on bad inputs or I/O failures.
 * @param {string} a
 * @param {string} b
 * @param {{ threshold?: number, includeAA?: boolean, windowSize?: number | null, resize?: { width: number, height: number } | null, out?: string | null }} [options]
 */
export async function compareImages(a, b, options = {}) {
  const threshold = options.threshold ?? DEFAULT_THRESHOLD;
  const includeAA = options.includeAA ?? false;
  const windowSize = options.windowSize ?? null;
  const resize = options.resize ?? null;
  const out = options.out ?? null;

  const resolvedA = path.resolve(a);
  const resolvedB = path.resolve(b);
  let resolvedOut = null;
  if (out !== null) {
    resolvedOut = path.resolve(out);
    if (samePath(resolvedOut, resolvedA) || samePath(resolvedOut, resolvedB)) throw new Error('--out must not overwrite an input image');
  }

  const [imgA, imgB] = await Promise.all([decodeRgba(a, resize), decodeRgba(b, resize)]);
  if (imgA.width !== imgB.width || imgA.height !== imgB.height) {
    throw new Error(
      `dimension mismatch: a is ${imgA.width}x${imgA.height}, b is ${imgB.width}x${imgB.height}; ` +
      'pass --resize WxH to compare resampled copies',
    );
  }

  const { width, height } = imgA;
  const totalPixels = width * height;
  const compareOptions = { threshold, includeAA, diffColorAlt: DIFF_COLOR_ALT };

  // One pass for the exact total (and, with --out, the heatmap). A second, output-free pass gives the
  // windowed maximum, because pixelmatch returns either the total or the window max, never both.
  const diff = resolvedOut ? new Uint8Array(totalPixels * 4) : null;
  const mismatchedPixels = pixelmatch(imgA.rgba, imgB.rgba, diff, width, height, compareOptions);
  let maxWindow;
  if (windowSize !== null) {
    maxWindow = pixelmatch(imgA.rgba, imgB.rgba, null, width, height, { ...compareOptions, windowSize });
  }

  const metrics = {
    a: resolvedA,
    b: resolvedB,
    width,
    height,
    mismatchedPixels,
    totalPixels,
    mismatchRatio: mismatchedPixels / totalPixels,
  };
  if (maxWindow !== undefined) metrics.maxWindow = maxWindow;

  if (resolvedOut) {
    try {
      await fs.promises.mkdir(path.dirname(resolvedOut), { recursive: true });
      await sharp(diff, { raw: { width, height, channels: 4 } }).png().toFile(resolvedOut);
    } catch (error) {
      throw new Error(`cannot write diff image ${out}: ${error?.message ?? error}`);
    }
    metrics.diffPath = resolvedOut;
  }

  return metrics;
}

async function main(argv) {
  let options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    process.stderr.write(`pixel-diff: ${error.message}\n\n${USAGE}\n`);
    process.exitCode = 2;
    return;
  }
  if (options.help) {
    process.stdout.write(`${USAGE}\n`);
    return;
  }
  try {
    const metrics = await compareImages(options.a, options.b, {
      threshold: options.threshold,
      includeAA: options.includeAA,
      out: options.out,
      windowSize: options.windowSize,
      resize: options.resize,
    });
    process.stdout.write(`${JSON.stringify(metrics, null, 2)}\n`);
  } catch (error) {
    process.stderr.write(`pixel-diff: ${error?.message ?? error}\n`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  await main(process.argv.slice(2));
}
