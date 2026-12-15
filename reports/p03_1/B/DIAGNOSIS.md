# P03.1 Scene B — Step 1 diagnosis (BEFORE, native 460x430)

Run analysed: `reports/p03/final/native/final/causal/B-adaptive` (detail-460x430, tier medium,
h264 clip `b-native.mp4` 30 fps 116.6 s + 13 milestone renderer PNGs + `events.json` samples).
State gates BEFORE: rainLight PASS, rainHeavy PASS, puddle PASS, pondRipples PASS,
**creatureContact FAIL, drying FAIL**.

Measurement method: camera projection rebuilt offline from the recorded `view` sample
(pos [15.769, 12.945, 15.769], target (2, 0.28, 2), fov 24, yaw 45, pitch 33, dist 23.218).
Validated: projected tile corners match the world-PNG alpha bbox (x[50,408] y[60,361]) to within
the 0.2 m corner-radius (±7 px). Scripts: `measure.py`, `measure_layers.py`, `measure2.py`,
`measure3.py`, `roi_sheet.py`; ROI sheets `diag-milestones.png`, `diag-contact-seq.png`,
`diag-pond.png`, `diag-pinespatch.png`; frames in `before-frames/` (ffmpeg extraction, exit 0).

## The scale fact that explains everything

**The ground is ≈ 36 px/m at the acceptance framing** (whole 6×6 m diorama ≈ 360 px wide).
1 cm = 0.36 px. Every "small" effect is authored in metres sized for a close-up camera:

| Effect | Authored size | Pixels at 460x430 |
|---|---|---|
| Rain streak (Capsule r=0.0045, l≈0.127 m, opacity 0.55) | 9 mm × 127 mm | **0.3 × 4.6 px** |
| Splash droplet (Octahedron 0.02 × size 0.85–1.35) | 17–27 mm | **0.6–1.0 px** |
| Ground rain-ring (`rainImpact` radius 0.095 m) | 95 mm | **3.4 px radius** |
| Wet footprint mark (step contact radius × 1.28) | ~50–80 mm | **2–3 px** |
| Pond ring (RING_FULL 1.2 m, width 0.022–0.06 m) | 1.2 m | 43 px radius, 0.8–2.2 px thick — size OK, contrast is not (below) |

## Measured, layer by layer

**Rain streaks (heavy 0.95).** In milestone-PNG pairs 2.2 s apart (same weather) streaks appear as
2–3 px wide × 7–10 px long motion pairs with |Δluma| 140–180 against the dark backdrop. In
single-frame pairs (0.033 s) only 26 px exceed |Δ|>12 in the whole backdrop band (mean |Δ| 0.22)
and 77 px over the diorama face — individually near-subliminal. Streak slant is
atan(wind 0.55 / fall 7.5) ≈ **4.2° from vertical** (nearly vertical; the reference wants a visible slant).

**Foot splash (contact t=46.83, puddled grass cell, world (3.328, 2.917) → px (243, 265)).**
Bright components around the contact: eq. diameters **2.0–8.4 px**, peak excess 30–87 luma,
first at t≈46.87, peak cluster t≈46.97, gone by t≈47.3. `surfaceEvents.splashes` = 3 at contact.
Burst is 2+8·intensity ≈ 4–5 droplets of **0.6–1.0 px** — a few flickering pixels, no arc, no ring,
no readable stage timing. The droplets ARE at the real contact point (real Rapier contact drives them).

**Pond rain rings (heavy rain).** Ripple buffer holds 17–19 live rings (cap 24) — yet the
frame-to-frame diff inside the pond rect (px x[253,336] y[236,287]) is **max |Δ| 13 luma, mean 1.13 —
identical to a control window (1.14)**. Ring crest mixes at `rippleStrength 0.2` → <13 luma on a
pond whose mean luma is 155. **Invisible.** Cause is contrast, not size (a ring reaches 43 px radius).
Position: rings are seeded at RANDOM pond positions by `RainRipples.step`; the real drop impacts are
counted (`rainHits.water` = 441 by contact) then discarded by `world.ts weatherImpact`
(`if (hit.kind === 'water') return;`). Main has approved Option A: wire the real impact to the pond.

**Ground puddle rings.** `rainImpact` → `surfaceView.ripple` fires at true positions but only on
puddle cells, throttled by `splashGap` to 0.055 s at heavy rain (≤18 rings/s), 8-slot buffer,
0.72 s life, radius 3.4 px, foam-coloured at `power*(1-life)^1.35`. Contact-window diff
t4683→t4687: 115 px >15, max 84 — that energy is the creature + splash; no readable ring structure.

**Puddle formation (the biggest contrast failure) — corrected by live per-cell probe
(`probe/cells-rain.json`, `probe/frame-rain.png`, `probe/cells-dry45.json`, `probe/frame-dry45.png`;
driver `puddle-probe.mjs`, cell identity from `world.surface` data, projection via the live camera's
view/projection matrices).** At heavy rain 0.95, t=10.1 s: 23 puddle cells (pool ≥ 0.23, all wet
0.77), 59 wet-only, 58 still-dry (canopy-shaded). Measured over each REAL puddle cell (±6 px window):

- puddle vs wet-only in the same frame: **Δ −0.4 luma (mean 147.1 vs 147.5) — invisible**. The
  `groundWeatherChunk` decal (sheet ramp, tint mix 0.74 of `uPuddleTint*0.54`) exactly cancels
  against the wet base. The earlier milestone-diff claim "≤3 luma" was the right conclusion by luck,
  not measurement; the m04→m05 "−26 sliver" was rain-streak/canopy noise, not a puddle.
- wetting itself is strong: wet-only cells 147.5 in rain vs 175.7 dry (Δ −28).
- horizontal luma profile through the darkest and brightest puddle cells: **no decal edge**
  (flat ~130 or a smooth lighting gradient) — the 0.1-wide sheet ramp makes no readable boundary.
- the earlier "+24 luma brighter" patch at world (1.68, 0.26) is NOT a puddle: cell probe says
  grass, wet 0.072, pool 0 (canopy-shaded; +3.4 in rain ≈ noise). Nothing about it contradicts a
  darker puddle decal.
- pooling is effectively instant: pool crosses 0.23 within ~3 s of full rain (23 cells at t=10.1,
  pool already 0.27); drying clears all 23 cells + all wet-only within 45 s of clear weather.

**Wet vs puddle vs dry.** Crossing window means over time: rain/wet 131 → rain-stop 144 →
+15 s 152 → +45 s 188 → +75 s 203. Wet-vs-dry across time is a strong **−50 luma** separation ✓.
But wet vs puddle in the SAME frame is −0.4 luma at real cell positions (invisible), and drying is flat for 15 s
(wet 85→83 cells, puddle 36→24; window 144→152 = 8 luma) then completes between +15 and +45 s —
the reviewer sees nothing dry for 15 s, then everything at once. Drying gate FAIL confirmed.

**Fill timing.** Light rain 0.35 from t=3.09 → first puddle at t=26.26; heavy 0.95 at t=28.08 →
**29 cells in 6 s, 36 in 18 s** — 0→80% in 6 s of heavy rain, versus the brief's 0→full in 20–40 s.
Cause: `pooling 0.075` fills the pool past `puddleThreshold 0.23` in ~3.2 s per cell (basin·retention
dependent); the light-rain phase pre-wets so heavy rain converts cells almost instantly.

**Footprints.** `marks.mud` 1→4 during the crossing; mark quad = contact radius × ×1.28 =
2–3 px at alpha 0.35–0.7. Diffs m08−m07 / m09−m08 along the real exit path (agent path from samples:
(2.12,3.11)→(2.92,3.12)→(3.58,2.88)) show **no dark footprint-scale components at the path** — only
rain-streak noise and two creature-adjacent blobs. Wet-track marks only accrue after rain stops
(t=84.8+: wet 2→7) and fade in ~20–30 s. Unreadable at 2–3 px regardless of timing.

**Event feed.** Real events do drive the layers where wired: feet in water/bank →
`water.ripple/contact` at the true position; puddle-cell rain → `surfaceView.ripple` at the true
position; foot splash → `particles.burst` at the true point (`surfaceEvents.splashes` counts them).
The one gap is rain-on-pond (statistical spawner; see above).

## Root causes, ranked

1. **Scale** — 36 px/m: droplets, prints, ground rings are all 0.6–3.6 px. Fix by re-authoring
   effect sizes for this framing (values in `content/environment.json`), not by changing the camera.
2. **Contrast** — pond ring crest <13 luma (needs ≥25–30 on a 155-luma pond); puddle decal −0.4
   luma vs wet ground at real cell positions (needs a darker, bluer, edge-defined decal and a fill
   ramp slow enough to read: 0.23 pool in ~3 s now, brief wants 0→full over 20–40 s).
3. **Timing** — fill 0→80% in 6 s; drying flat 15 s then instant; splash visible <0.3 s with no
   burst/arc/ring staging (brief wants ≥8–12 px droplets with 2–3 stage timing over 0.4–0.9 s).
4. **Position fidelity** — pond rain rings statistical, not at real drop impacts (world.ts wiring
   approved by Main: hand real impacts to `WaterSurface.rainHit`, no statistical fallback).
5. **Slant** — streaks 4.2° from vertical; the reference reads slanted.

## Notes

- Skill IDs named in the task (`threejs-precipitation-surfaces`, `threejs-weather`, `create-game-vfx`,
  `threejs-shaders`, `shader-programming`, `threejs-visual-validation`) do not exist in this
  environment (verified: `Unknown skill`). Read instead: `pocket-biomes-techniques` (mandatory),
  `threejs-materials`, `threejs-animation`.
- Technique library: this work updates `rain-ripple-field` (trial v1) and extends `ripple-on-contact`
  (trial v2) in `content/techniques.json`.
- Vision QA of the ROI sheets was attempted and is rate-limited; the numbers above are direct pixel
  measurements. Sheets saved for review: `diag-milestones.png`, `diag-contact-seq.png`,
  `diag-pond.png`, `diag-pinespatch.png`.
