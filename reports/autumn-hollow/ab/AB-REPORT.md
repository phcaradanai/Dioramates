# reflection sheen A/B — Autumn Hollow amber pond (evidence only, not a quality gate)

Question: does the new per-habitat warm Fresnel reflection term change the rendered pond, and does turning it off keep the water shader/render healthy? Capture on 2026-12-15 with `tools/evidence/autumn-ab.mjs` (real Studio, isolated Vite, 1440×1080, both frames paused through the real toolbar Pause button ~5 s after boot).

## Controlled toggle

Only `content/scenes/autumn-hollow.json → atmosphere.water.reflectionStrength` was changed, in-place and restored byte-for-byte:

| Frame | reflectionStrength | Scene file SHA-256 while capturing | After capture |
|---|---|---|---|
| A `reflection-off.png` | `0` | modified copy of final scene (all else identical) | original restored |
| B `reflection-on.png` | `0.30` (authored value) | original `EDDA261A…79BBC` | hash verified equal before/after (`EDDA261AABFA0195AD8D18EBACB603D9EB8F9566505B6B304D1A260B50079BBC`) |

Original scene bytes were backed up outside the repo before the edit; restoration verified by SHA-256. No other content/source was edited for the A/B.

## Live state read back (read-only `window.pb`)

| Property | A off | B on |
|---|---|---|
| Paused (`vp.paused`) | true | true |
| World hour | 16.316 | 16.316 |
| Water material roughness / envMapIntensity / opacity | 0.11 / 1.35 / 0.92 | same |
| Uniform `uReflectStrength` | **0** | **0.30** |
| Uniform `uReflect` | #fff4dd | #fff4dd |
| Ponds / debris count | 3 / 10 | 3 / 10 |
| Draw calls / triangles / programs | 1615 / 1,983,859 / 38 | 1615 / 1,983,859 / 38 |
| Browser errors / shader/useProgram console events | 0 / 0 | 0 / 0 |
| HUD sample (not a benchmark) | 60 fps · 8.8 ms · 1615 calls · 1.98M tris | 60 fps · 9.9 ms · 1615 calls · 1.98M tris |

Both states compiled and rendered the teal stream + pond with floating leaves and ripples; the per-scene uniform is wired live.

## Pixel evidence

- ROI: `(360,540)–(640,730)` of the 1440×1080 frame = 280×190 px covering Amber Pond, the stream under the bridge and its immediate bank/props. Saved as `reflection-off-pond-roi.png` / `reflection-on-pond-roi.png`.
- Side-by-side 3× nearest-neighbour crop with headers: `reflection-off-vs-on-pond.png`.
- `pixelmatch` (vendored 8.0.0 OKLab HyAB, threshold 0.1):
  - Pond ROI: **51 / 53,200 pixels mismatched (0.0959%)**; `maxWindow` (32 px) = 15. With AA included: same 51 / 53,200.
  - Full frame: **154 / 1,555,200 (0.0099%)** mismatched with AA included.
  - Raw files: `pixelmatch-pond-default.json`, `pixelmatch-pond-include-aa.json`, `pixelmatch-full-include-aa.json`; diff heatmap `reflection-pond-diff.png`.
- Plain RGB statistics (not perceptual): pond ROI mean RGB off `[140.89,155.16,108.58]` → on `[144.53,157.20,110.20]` (Δ `+3.64,+2.04,+1.62`; R shifts most, consistent with a warm additive sheen), mean absolute per-channel difference 3.13/255. The ROI also contains bank props/foliage and both frames have slightly different leaf/ripple phase, so this mean is **not** a pure reflection-only measurement.

## Honest interpretation & limitations

- At the blue-sky default hour the authored sheen is **subtle**: perceptually it changes only a small fraction of pond pixels under pixelmatch's threshold, while the warm bias is measurable in raw RGB. It is an accent on the IBL-lit teal water, not a dramatic mirror effect; do not claim it transforms the scene.
- These are two real browser sessions, not a deterministic tick-locked replay: leaf particles and ripple phases can differ slightly between frames (debris counts matched at 10, but individual leaves drift). Some changed pixels in the ROI are therefore motion, not reflection. Pausing the toolbar happened at the same displayed hour (16.316) but not at a guaranteed identical simulation tick.
- The A/B compares reflection strength only; roughness/envMapIntensity are shared by both frames. It is not a with/without performance benchmark (same geometry and program count; HUD sample noise is not evidence of either cost or saving).
- No human visual approval is implied. Full planar reflection (`stylized-planar-reflection`) remains deferred; this trial is an efficient Fresnel/IBL warm sheen only.
