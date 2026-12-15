# Scene D diagnosis — leaves & petals at the 460x430 desktop presentation

Step 1 of the P03.1 brief. All numbers measured on the real app at the 460x430 primary framing
(`diorama yaw45 pitch33 zoom1`, hour 10.5 fixed, autumn, clear, medium tier), unless marked code-derived.

## Method

- Fresh scenario D primary capture (current tree, pre-fix): `reports/p03_1/D/diag/before-fresh/`
  (`native-capture.mjs --scenario=D --primary --port=9830`, app `reports/tmp/p03/native/apps/final`,
  frozen 2026-12-12T14:50Z — every Scene-D-owned file verified byte-identical (sha256) to the working tree).
- Archived BEFORE set (P03 final state): `reports/p03/final/native/final/primary/D/` (same driver, controls, camera).
- Deterministic per-class measurement: `reports/p03_1/D/tools/measure.mjs` (port 9831) deposits litter onto real
  soil cells, drops leaves through the real `dropLeaf` path, kicks through the real `kickLitter` emission, polls the
  real `DebrisPool`, and captures paired PRE/POST renderer PNGs; `measure.py` diffs the ROIs.
- Raw frames + numbers: `reports/p03_1/D/diag/measure/` (`measure.json`, `roi.json`).

**Scale: px/m = 35.2 horizontal / 36.2 vertical** at the diorama framing (projected ±0.25 m probes at 5 ground
points; matches the `fx.ts` comment "36 px/m desktop scale"). Legibility floor per brief: 6–9 px.

## Findings per class

| Class | Physical size | Rendered size @35 px/m | Floor | Verdict |
|---|---|---|---|---|
| Airborne leaf | 0.03 × 0.058 m (`leafGeo(0.03,0.005,0.058)`, fx.ts) | **2.0–2.4 px** | 6–9 px | FAIL |
| Settled leaf | 0.059 m × 1.5 (`SETTLED_LITTER_SCALE`) × s 0.76–1.32 | **2.4–4.1 px** | 6–9 px | FAIL |
| Disturbed (kicked) leaf | airborne × size 1.5 | **3.1 px** | 6–9 px | FAIL |
| Floating leaf | 0.058 m × `floating.size` 1.4 | **2.9 px** | 6–9 px | FAIL |
| Floater bob | `floating.bob` 0.006 m | **0.21 px** | 1–2 px | FAIL |
| Floater drift | real wind + current | 7–11 px / 3 s | visible | PASS |

Pixel confirmation (paired PRE/POST ROIs, thr 24 / strong thr 48, `roi.json`):

- **Settled** (0.85 leaf + 0.55 petal deposited on one soil cell → 5 instanced leaves + petals):
  77 changed px, 29 strong px over a 44×32 px cell cluster → **each leaf ~3–6 px**. Rendered colour
  (195.8, 183.0, 120.4) vs ground (178.9, 206.6, 138.1): luma −14.5, **saturation +0.07 (brighter, MORE saturated)** —
  the opposite of the intended settled look. **No contact shadow** (code-verified: `surfaceView.refresh()` draws only
  the leaf/petal instances; `marks`/`rings` glyphs are footprints and splashes only). Settled and airborne share the
  exact same `leaf_autumn_*` palette, so nothing distinguishes a resting leaf from a tumbling one except motion.
- **Airborne** (6 × `dropLeaf` from 1.3 m, captured 0.9 s into the fall): 5–16 strong px per drop — a moving 2–3 px
  speck plus anti-alias shimmer, no readable silhouette. Fall speed 0.3 m/s.
- **Disturbed** (`kickLitter` amount 0.5, power 0.8 at a littered cell): the scatter footprint reads at the ROI scale
  (34→968 changed px across 0→3.3 s, bbox 84×79 px), so *movement* is visible, but each kicked leaf is a 3 px speck.
  Code arc: up-vel 0.9 + 0.75·power, decays to fall speed at 3/s → peak ≈0.16 m ≈ **5.6 px**, air time ≈1.0 s
  (inside the 0.6–1.0 s flutter window). Landing re-deposits (`deposit`), pool-full fallback deposits at
  `at + vel·0.19`.
- **Floating** (real `DebrisPool`, 4 pieces): drift 7–11 px over 3 s ✓; **bob 0.006 m = 0.21 px** — invisible
  (the measured py peak-to-peak of 2.0–4.6 px is drift-dominated, not bob). Tilt from ring slope exists
  (`rock = 0.08 + ring·1.4`, `waterLayers.ts`). **No wet-dark treatment**: debris colours are the raw
  `leaf_autumn_*`/`leaf_sakura_*` palette (`floating.leafColors`).

## State gates (fresh primary run, `before-fresh/summary.md`)

| Gate | State | Note |
|---|---|---|
| physicalLand | FAIL | primary mode shoots no `physical-land` milestone; land events DO fire (land 8 @20 s, 19 @40 s, 24 @60 s; `causal.landed` grows) — a mode artifact, re-checked in detail runs |
| localScatter | PASS | displaced 2 @40 s, 7 @60 s |
| floaters | PASS | debris pool live (4 pieces measured) |
| litterAccumulation | PASS | leaf cells 4 → 3 → 8 → 10 over 8/20/40/60 s |

Accumulation bounds (code): particle caps `vfx.leaves.cap` 90 / `vfx.petals.cap` 110 (pool max 256), settled
instances `MAX_LITTER` 320, cell channels clamped 0..1, debris `cap` 48 / `ambientMax` 8 per pond.

## Root causes

1. **Sizes are authored at physical scale with no diorama compensation** — every other legibility-sensitive system
   already scales for the 460x430 presentation (`trackScale` 2, `snowTrackScale` 3.2, splash size 0.35–1.35 ×,
   `SETTLED_LITTER_SCALE` 1.5); leaves never got the same treatment.
2. **Settled litter has no ground-contact treatment** — no shadow/AO decal, no darkening/desaturation, same palette
   as airborne.
3. **Floater bob is authored below the pixel floor** (0.006 m vs the ~0.03–0.06 m a 1–2 px bob needs) and floating
   pieces keep their dry palette.
4. Disturbance motion (arc height ≈5.6 px, radius ~35 px) is already restrained and inside the brief's window; it
   only fails because the leaves themselves are illegible — fixed by cause 1, not by new kick physics.

## Fix plan (Step 2, all values in content behind zod schemas)

- Author visual size in content: `vfx.leaves.size` (airborne+ground-particle visual scale), settled keeps its 1.5×
  relation, `vfx.petals.size`, `vfx.floating.size` raised so every class renders ≥6–9 px at 35 px/m.
- Settled: contact-shadow glyph batch in `surfaceView.ts` (same `batch()`/`glyph()` machinery as marks/rings,
  +1 draw call) + settled tone (darken/desaturate) from new `vfx.leaves.settled*` keys.
- Floating: raise `vfx.floating.bob` to a 1–2 px amplitude (schema max widened), wet-dark palette treatment.
- Keep: kick velocities, flutter window, landing impulse (land intensity already ≤2× step by
  `landingSpeed/√(2·g·h)` cap), all real contact events, all caps.
