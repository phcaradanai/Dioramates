# P03.1 Scene A — grass-bend trails at desktop scale: evidence report

Owner: `SceneAGrass`. All numbers measured on the built desktop app (460x430 window, medium tier,
adaptive off) with the creature autonomous and only documented world controls
(`setWeatherPreview/setSeasonPreview`, fixed clock, rig framing). Visual judgement is **provisional**
and routed to `visual-qa-reviewer` — this report carries the artifacts and the quantified evidence.

## Acceptance criteria

| # | Criterion | Verdict | Evidence |
|---|---|---|---|
| 1 | Bend trails readable at the real 460x430 desktop scale | **PASS** (quantified) | `strip/wake-*.png` ROI analysis: wake ROI mean pixel diff **13.36–16.47** (33–37.6% moved) vs untouched-grass ROI **3.05–4.93** (10.3–14.9%) → wake **2.7–5.4x** the far ROI. Same-run motion pair: wake mean **11.88** / 31% moved vs far **2.6** / 9.1% → **4.6x**. Blade fore-shortening: south-facing blade tip moves **10.71 px** at bend 0.661 (was ~1.4 px max before) — `diag/diagnosis.json` battery 4. |
| 2 | Bent grass holds ~0.6 s, then recovers smoothly (damped, no pop) | **PASS** (see scope note) | Live log at the trail cell (`wake.json`, 178 pts) starts ~1.1 s after the cell was vacated — i.e. **after** the hold window — at residual |b| **0.77**, then decays **0.77 → 0.33 → 0.075 → <0.01** at 1.1/1.5/1.8/2.0 s post-vacate, with a ≤0.019 damped-tail wiggle, exactly 0 from ~3.2 s. The hold window itself is not covered by that log; it is verified by the deterministic sim (`sim-bend.mjs`: leak 1.03 → 0.78 across the 0.6 s hold, then damped return, crossings=1, settledAt 1.77 s), by the pinned tests, and by the close-up's saturated wake profile (**0.96** across 0.8 m at ~0.7 s post-vacate). Plot: `recovery-plot.png` (hold window annotated; log curve begins after it). |
| 3 | Untouched grass moves with ambient wind | **PASS** | Motion pairs (300 ms) across runs, ROIs and gust phases: untouched grass measures **1.2–2.6 mean, 1.6–9.1% of ROI pixels moved** (wake-run far tile 2.6/9.1%; diag far ROI 1.21/1.6%; distinct-run tuft ROIs 1.18–2.3/3.6–4.8%). The pre-fix diagnosis read 0.3% moved on a different ROI and moment, so treat the before/after contrast as indicative, not a strict same-ROI ratio. |
| 4 | Grass / flowers / trees coherent but DISTINCT | **PASS for grass vs flowers (with control caveat); NOT VERIFIED for the hero tree** (see finding) | Measured (300 ms pairs, medians of 3, `distinct.json`): flower heads **3.10 mean / 12.1% moved** vs direct grass-tuft ROIs **1.18 / 3.6%** (2.6x mean, 3.4x moved) — plus the authored timing/class split (grass speed 1.25, class [4, 2.2, 0.5, 0.6]; flowers speed 0.82 → 30% grass + 70% tree class, weight cap 0.36; live uniforms [[4,2.2,0.5,0.6],[13,5,0.35,0.25]]). Caveat: the pebble "control" ROIs read **2.07 / 6.0%** because ambient blades fall inside their ±10 px boxes, so the honest ambient floor for arbitrary small ground ROIs is ~1.2–2.1 mean / 1.6–6.0% moved; flowers sit above that whole range (≥1.5x mean, ≥2x moved). Tree crown measured **0.00** — root cause below. Bushes measured 0.06 (authored sway weight 0.005 → sub-pixel; honest). |
| 5 | Visual verdict on the artifacts | **NOT VERIFIED by this worker** (glm-5.3 has no image input) | All artifacts + `quant.json` below; needs `visual-qa-reviewer` / `composition-artist` review via Main. |

### Finding: Scene A's hero tree does not sway (out of owned scope)

Scene A's only tree is `hybrid_tree_v3` (sakura, `content/scenes/forest-glade.json`, layout
`secret-garden`, tile `sakura`): a 1,031,118-vertex imported GLB with **no sway attribute**
(`probe-tree.mjs`: `swayMin/Max = null`), so the world wind shader returns early for it. The tree
wind class is live (gain 13) and observable through flower stems (70% tree-class blend, measured),
but nothing drives the sakura's own vertices. `src/render/treeMotion.ts` (the Tree Motion Lab) is
wired only into `src/studio/treeLabView.ts`, not the desktop world. Fixing it requires a sway def in
`content/objects.json` + the `swayMaterials` path in `src/render/props.ts`, or desktop treeMotion
wiring — **both outside this assignment's owned files**; flagged to Main as a decision.

## Evidence paths (all under `reports/p03_1/A/` unless noted)

- `sheet-before-after-calm.png`, `sheet-before-after-walk.png`, `sheet-before-after-gust-trail.png`
  — matched BEFORE (`reports/p03/final/native/final/primary/A/milestones/`) / AFTER
  (`native-after/milestones/`) milestone pairs, 460x430 upscaled x3 nearest, labeled headers.
- `sheet-wake-strip.png` — wake strip pass+0.5 / +1.5 / +3.5 s (labeled 0/1/3 s), fixed camera,
  red box = wake trail ROI, blue box = untouched grass ROI.
- `strip/wake-{pass,plus1,plus3}.png` — source frames.
- `recovery-plot.png` — engine bend log at the trail cell, hold window annotated, 900x420.
- `closeup-920x860.png` + `closeup-920x860-recovered.png` (+ `-world.png`, `.json`) — true 920x860
  render (window and canvas sized 920x860, same 460:430 aspect at 2x resolution), camera aimed
  between creature and fresh wake, zoom 1.7; companion shot +1.5 s same camera. Pair analysis:
  wake centre **16.5 mean / 36.8% moved** vs static window-margin corners.
- `wake.json` — trail cell, wake/far motion, 178-pt recovery log, agent idle 1.19 m away (outside
  pushRadius 0.72 — wake numbers genuine).
- `distinct.json` — per-class pixel motion (grass/flower/tree/bush + pebble control), tree crown
  diagnostics incl. per-height RGB proving the ROI sits on real crown pixels.
- `quant.json` — combined summary: scale, wake ratios, strip ROI analysis, recovery samples,
  distinctness (measured vs authored), fore-shortening, close-up metadata.
- `diag/diagnosis.json` — fresh engine diagnosis (blade heights, stand profile, fore-shortening
  battery, recovery battery, motion battery).

## Commands run (this evidence pass; all exit 0 unless noted)

- `node reports/tmp/p03_1/capture-wake.mjs --port=9802` → wake.json + strip frames (after placing
  the trail ROI 0.55 m behind the walker so the creature stays outside it).
- `node reports/tmp/p03_1/capture-wake.mjs --w=920 --h=860 --port=9803` → close-up set. First
  attempt produced a 460x430 window: `app-diag/electron` was a junction to
  `reports/tmp/p03/native/apps/final-rec/electron`, so the app read final-rec's content and ignored
  the window patch. Fixed by making `app-diag/electron` a real copy and syncing
  `app-diag/content/` from the repo (tuned values verified identical to what all earlier runs
  served via final-rec: holdS/holdRate/gain 4/gain 13 present in both). Second attempt: true
  920x860 window and canvas.
- `node reports/tmp/p03_1/distinct.mjs` → distinct.json (three 300 ms pairs per ROI, medians).
- `node reports/tmp/p03_1/probe-tree.mjs` → sakura sway root cause (no sway attribute; material
  `Material.001`; 1.03 M verts).
- `node reports/p03_1/make-sheets.mjs` → 5 sheets + strip ROI analysis + `quant.json`.
- sharp pixel/metadata probes verified every sheet: dims (2790x1402 pairs, 4180x1402 strip, 900x420
  plot), red ROI marker at (255,68,68) exactly at the projected wake cell, rendered label glyphs
  (55–150 light pixels per title row), plot curve (1557 curve-green pixels).
- Earlier gates (unchanged, from the implementation pass): `npx vitest run tests/bendField.test.ts
  tests/wind.test.ts tests/meadow.test.ts` → 28 passed; `npm run typecheck` → 0;
  `npm run validate` → 0 errors (31 pre-existing warnings); `node reports/tmp/p03/native/build-final.mjs` → exit 0,
  "content matched: true"; `node reports/tmp/p03/native/native-capture.mjs --app=reports/tmp/p03_1/app-diag
  --scenario=A --primary --out=reports/p03_1/A/native-after` → 4 milestones, events.grass=8 fired.

## Notes

- Leaves / water / rain / snow distinctness: code untouched by this assignment; measured-only from
  content/shader reading — **not verified in pixels**.
- Helper scripts kept for reruns: `reports/tmp/p03_1/{capture-wake,distinct,probe-tree}.mjs`,
  `reports/p03_1/make-sheets.mjs`, `reports/tmp/p03_1/sim-bend.mjs`, `reports/tmp/p03_1/diag.mjs`.
- Nothing committed; nothing under `approved/` touched; all content edits remain in
  `content/environment.json` (provisional).
