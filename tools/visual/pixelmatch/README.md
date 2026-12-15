# Vendored: mapbox/pixelmatch 8.0.0 (ISC)

`index.js` and `LICENSE` in this folder are **unmodified copies** of the upstream files at a pinned
commit. They are vendored so the project can compute pixel-level image diffs without adding a
dependency or installing anything. `tools/visual/pixel-diff.mjs` is our wrapper; it uses the project's
already-installed `sharp` for PNG/JPEG decode and heatmap encode.

## Provenance

| Field | Value |
|---|---|
| Upstream | https://github.com/mapbox/pixelmatch (`mapbox/pixelmatch`) |
| Commit (pin) | `40558aa7a835ce822771b564c88b644b455627df` (2026-11-24, "Read anti-aliasing pixels from the 32-bit view (#172)") |
| Version | `8.0.0` (from upstream `package.json` at the pin; `"type": "module"`) |
| Licence | ISC, Copyright (c) 2025, Mapbox (`LICENSE`, kept verbatim beside `index.js`) |
| Source of copy | raw `git show <pin>:<path>` output from the local clone at `repos/pixelmatch`; nothing was installed or executed upstream |

### Vendored files and SHA-256

| File | Upstream path | Bytes | Lines | Git blob at pin | SHA-256 |
|---|---|---|---|---|---|
| `index.js` | `index.js` | 25,025 (LF) | 609 | `295058ad3e01bba4ba4b9d67726190c6cd11806d` | `e96ec19978e7310b2b4b159dfec96629662681cc03eac87dfaa2db9f16bf57bc` |
| `LICENSE` | `LICENSE` | 738 | 15 | `3194b3cb888599efb819d814c89e4642f70b70c1` | `cfec0482fb785fe27e3b368a2d9e84bf7a61b275e83ec582bf288e98cd530bb0` |

Integrity check (run in this folder; both blob ids and hashes must match the table):

```powershell
git hash-object index.js LICENSE
Get-FileHash index.js, LICENSE -Algorithm SHA256
```

**Integrity note.** Admission research quoted SHA-256 `6250cddf…f8a46` for its *saved working copy* of
`index.js`; that copy had CRLF line endings. The vendored file is the raw LF blob as stored upstream
(25,025 bytes), so its hash is `e96ec199…57bc`. `git hash-object` on the vendored file reproduces the
upstream blob id `295058ad…806d`, which is the exactness check that matters. The upstream repository
sets `*.js text eol=lf`.

### What is deliberately not vendored

- `bin/pixelmatch` (the upstream CLI, the only consumer of the `pngjs` dependency), `test/`, `bench.js`,
  `package.json`, lockfiles and lint/TS configs. None of them are needed, and the upstream CLI was not
  run. Upstream `index.js` has zero imports, no filesystem/network access and no default export
  side-effects beyond building its colour lookup tables.
- No package was installed and `package.json`/`package-lock.json` were not changed. The wrapper uses
  the existing devDependency `sharp@0.35.6` only. `pixelmatch` is not in `node_modules`.

### Licence compliance

The ISC notice requires the copyright notice and permission notice to appear in all copies.
`tools/visual/pixelmatch/LICENSE` is that notice, shipped alongside `index.js`. Upstream `index.js`
itself carries no per-file licence header (its first line is a comment about channel bit offsets); it
is reproduced verbatim, including that first line, with no edits, reformatting or line-ending changes.

## Using the wrapper: `tools/visual/pixel-diff.mjs`

Metrics-only comparison of two PNG/JPEG images with the same dimensions. It prints one JSON object on
stdout and exits **0 whether or not pixels differ** — the count is a measurement, never a pass/fail
gate, an approval or a proof of visual quality.

```powershell
# from the repository root
node tools/visual/pixel-diff.mjs <a> <b>
node tools/visual/pixel-diff.mjs <a> <b> --out reports/tmp/diff.png
node tools/visual/pixel-diff.mjs <a> <b> --threshold 0.1 --window-size 16 --include-aa
node tools/visual/pixel-diff.mjs <a> <b> --resize 640x360 --out reports/tmp/diff-640x360.png
node tools/visual/pixel-diff.mjs --help
```

Defaults: `--threshold 0.1`, `includeAA: false`, AA-excluded pixels drawn yellow, differing pixels red
(`b` lighter than `a`, or same lightness) / blue (`b` darker than `a`), similar pixels grey. `--out`
writes the heatmap as PNG (parent directories created); `--resize WxH` resamples **both** inputs to
exactly that size first (Lanczos3, fit fill), so dimensions in the report are the compared dimensions.
`--window-size N` keeps `mismatchedPixels` as the exact total and adds `maxWindow`: the largest count
in any N×N window, from a second output-free pixelmatch pass. Without `--window-size` there is no
`maxWindow` key; without `--out` there is no `diffPath` key. `a`, `b` and `diffPath` are absolute paths.

```json
{
  "a": "C:\\...\\a.png",
  "b": "C:\\...\\b.png",
  "width": 64,
  "height": 64,
  "mismatchedPixels": 100,
  "totalPixels": 4096,
  "mismatchRatio": 0.0244140625,
  "maxWindow": 100,
  "diffPath": "C:\\...\\diff.png"
}
```

Exit codes: `0` comparison ran (identical or not); `1` missing/unreadable input, undecodable image,
dimension mismatch, `--out` pointing at an input, or write failure; `2` bad arguments.

How it decodes: `sharp(input).toColourspace('srgb').ensureAlpha().raw()` → 8-bit sRGB RGBA, copied
into a fresh aligned `Uint8Array`, then `pixelmatch(a, b, diff, width, height, { threshold, includeAA,
diffColorAlt: [0, 80, 255] })`. Alpha is preserved; pixelmatch v8 blends semi-transparent pixels over
its default checkerboard when comparing. `mismatchRatio = mismatchedPixels / totalPixels`.

### Caveats when reading the numbers

- **Anti-aliasing is ignored by default.** `includeAA: false` is pixelmatch's heuristic AA exclusion:
  likely anti-aliased pixels are drawn yellow but not counted. Edge-only or sub-pixel changes can
  therefore score zero. Probe on the self-test fixtures: a 96×96 antialiased circle shifted 1 px gave
  `mismatchedPixels: 0` by default and `182` with `--include-aa`. Use `--include-aa` when every
  changed pixel must be counted; interpret both numbers together.
- **Threshold is perceptual, not per-channel.** v8 uses the OKLab HyAB distance (toe-corrected OKLab
  lightness; 1 ≈ black vs white), not the old YIQ/YCbCr delta. Raise it to tolerate larger colour
  shifts, lower it for sensitivity. `--threshold 0` makes the colour test maximally strict (any OKLab
  difference counts), but AA exclusion still applies unless `--include-aa` is given too: on the AA
  probe pair, threshold 0 scored 0 by default and 275 with `--include-aa`.
- **JPEG recompression changes counts.** The solid 64×64 PNG pair differs in exactly 100 pixels; the
  same pair re-encoded as JPEG (quality 100, chroma subsampling) scored 96 because edge pixels were
  classified as anti-aliased. Prefer lossless PNG captures for evidence.
- **Resampling changes counts.** `--resize` interpolates both images, so counts reflect resampled
  pixels rather than original ones (64×64 → 128×128 on the fixtures: 429 mismatches).
- **Use like-for-like captures.** Fixed camera, exposure, resolution, device pixel ratio and animation
  phase; otherwise the count mixes real changes with rendering/AA noise. It says *how much* differs,
  not *whether the difference is good* and not *which change is better*.

## Self-test evidence

Synthetic 64×64 fixtures were generated with sharp under
`C:\Users\phcar\Dioramates-recovery\20261215-1600-tool-selftest\` (outside the repository; no binary
evidence is committed):

- `a.png` / `identical.png`: solid rgb(46,134,193), encoded separately. `b.png`: same plus a 10×10
  rectangle at (20,14) changed to rgb(230,126,64) — 100 pixels.
- Differing run with `--out …\diff.png` → `reports/tools/pixel-diff-selftest.json`:
  `mismatchedPixels: 100`, `totalPixels: 4096`, `mismatchRatio: 0.0244140625`, exit 0. The heatmap
  decoded as 100 red differing pixels + 3,996 grey similar pixels (no AA pixels).
- Identical run (`a.png` vs separately encoded `identical.png`) →
  `reports/tools/pixel-diff-selftest-identical.json`: `mismatchedPixels: 0`, `totalPixels: 4096`,
  `mismatchRatio: 0`, exit 0.
- Also exercised during the self-test: `--window-size 8` → `maxWindow: 64`, `--window-size 10` →
  `maxWindow: 100` (total stays 100); `--threshold 0` → 100 on the solid pair, `--threshold 0.99` → 0;
  `--include-aa` on the AA pair → 182 vs 0 default; `--resize 128x128` → `429 / 16384`; JPEG pair → 96;
  identical RGBA 50 %-alpha pair → 0; a true 1-channel greyscale PNG pair (colour type 0) → 1024/1024
  and identical → 0; palette PNG (colour type 3) → 0 against itself. Error paths returned 1 (missing
  file, dimension mismatch, undecodable text file, `--out` overwriting an input, `--out` a directory)
  or 2 (missing/extra positionals, unknown option, bad threshold/window/resize).
- `tests/pixelDiff.test.ts` covers the wrapper in-process (no CLI spawn, no child process): default
  threshold/AA path → 100/4096 and a 100-red/3,996-grey heatmap, identical pixels → 0 with optional
  keys omitted, windowed maxima 64 (8×8) and 100 (10×10) while the total stays 100, threshold
  pass-through, and the missing-file / dimension-mismatch / no-overwrite guards. It imports the
  untyped `.mjs` with a single `@ts-expect-error`; `tsc --noEmit` passes. Run it alone with
  `npx vitest run tests/pixelDiff.test.ts` (5 tests, ~0.3 s).

Not yet run on any Sakura Retreat frames; that comparison belongs to the integration owner.
