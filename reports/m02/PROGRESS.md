# Milestone 02 · Golden World & Production Quality: progress record

Branch `milestone-02-golden-world`, cut from the Milestone 01 head `14431e2`. Written 2026-12-11.

**Nothing here is approved.** Every artistic change is a candidate in the Studio's Review workspace for a human to judge;
`approved/` and `assets/golden/` are still empty (AGENTS.md rules 2 and 3). "Met" below means "measured or demonstrated
in the real runtime", never "the art is signed off".

## In one paragraph

The creature's rectangular artifact had one root cause (three's AO pass drew the night halo and the sky backdrop into its
G-buffer as solid walls) and is fixed at the cause. The creature, the Golden Scene, the motion and the behaviour were
reworked against the three reference images, linked by causes (a leaf lands, the creature turns, walks over, sniffs; it
drinks and rings the pond), and the whole thing was **measured against Milestone 01 on the real desktop window**, in two
alternating sets: GPU time 29 to 59 % lower in the active phase (the default medium tier: 37 % and 29 %), CPU 8 to 19 %
lower (level in one cell), triangles 62 to 64 % fewer, memory level. The
production methods (a Technique Library, a GPU timer, alternating A/B runs, scene diagnostics, a polygon-density
standard) are recorded so the next milestone reuses them. Remaining defects are listed at the end, not hidden.

## Completion gates (brief, part 10)

| Gate | Status | Evidence | What is not done or not certain |
|---|---|---|---|
| No rectangular artifacts | **Met** | root cause and fix: ADR 0014, `src/render/ao.ts`, `tests/ao.test.ts`; images `m02-before-ao-phantom-wall*.png` vs `m02-after-ao-phantom-wall.png`, `m02-before/after-creature-turntable-night.png`; the AO probe in Review shows the pass's own buffers | The defect only ever existed in the Studio's high tier (AO runs only there); the transparent desktop window never had it |
| Coherent rounded-polygon art | Met, **awaiting human review** | candidates below; Bible 03; `tessellation-by-size` keeps bevels and smooth normals while cutting triangles 63 % | art direction is a human decision |
| A memorable creature | **Not self-certifiable**; redesign delivered | `m02-before/after-creature-turntable-*.png`, `variants-lineup`, `portrait-*`, silhouette lineup | judged by the Review candidate, not by me |
| Professional composition, materials, lighting | Met, **awaiting human review** | `m02-before/after-scene-day/golden-hour/night.png`, `seam-low`, ADR 0015, techniques `instanced-vegetation-clusters`, `ground-shade-bake` (trials) | the two vegetation techniques stay `trial` until a human has seen them |
| Natural animation and environmental motion | **Met** (measured) | planted foot drift 110 % -> 11 % of the body step, start 0.18 s, irregular breathing; `m02-after-motion-strip.png`; ADR 0016; 23 motion tests | gait limits below |
| Autonomous, context-aware behaviour | **Met** (soak) | 90 simulated minutes (`soak-m02.json`): 15 of 15 behaviours fired, 0 non-finite positions, 0 off-navigation samples, mean update 0.06 ms; face readable while idle 52 % -> 68 % | only leaves and petals are stimuli |
| Coordinated animation and VFX | **Met** | `m02-after-leaf-sequence.png` (leaf lands, turn, walk, sniff), soak: 63 sips -> 63 sip ripples, 10 leaves noticed and 7 walked to; ADR 0017 | a leaf cannot land on the creature |
| Seamless tile compatibility | **Met** | validator: 12 connections, 0 bad, one navigation component, every point of interest that has a walkable cell reachable (31 of 31; the 13 perch and lily anchors have none, by design), and against Milestone 01 per id none removed, moved or cut off (`nav-compare-m01-vs-m02.json`); seam joints; `m02-before/after-seam-low.png`; Layout B candidate from Milestone 01 still valid | |
| Measured efficiency gains | **Met** | `perf-comparison.md` (two alternating sets of three rounds, 4 tiers; one of them with 3 phases and one separating the diet), `ab/`, `gpu-diet-ab.json`, ADR 0019, ADR 0020 | an earlier first A/B (+47 % GPU) did not reproduce and is reported as such; memory is level with M01 and above its budget; three budgets still exceeded (below) |
| Functional, persistent Studio controls | **Met** (exercised live) | see "Studio" below | motion is evidenced by frame strips, except one real-time recording of the leaf sequence (`leaf-notice-realtime.webm`) |
| Documented techniques | **Met** | `content/techniques.json` (15 records, 5 validated, 9 research sources with honest review status), Bible 11, project skill | folio-2025 not reviewed |
| Working desktop-corner experience | **Met** | `reports/perf-desktop.json`, `reports/screenshots/desktop-*.png`, `e2e-hotreload.json`, `e2e-clickthrough.json` (both pass) | OS-level click-through is Electron's, verified at the shell level only |

## What changed, by part of the brief

1. **Research-driven development.** Nine outside sources are in the research log with how far each was read: three.js
   source read directly (it is where the artifact came from); seven second-hand (findings relayed, not verified);
   **folio-2025 / bruno-simon.com not reviewed**: the one request to read it was declined by the permission system and was
   not retried or worked around. No third-party skill, script or installer was installed or run (ADR 0013, the validator
   rejects `installed: true`); the project skill `.claude/skills/pocket-biomes-techniques/` is our own.
2. **Technique Library.** `content/techniques.json`, searchable in Studio → Techniques, mirrored in Bible 11, versioned.
   Validated with evidence: `ao-gbuffer-filter`, `tessellation-by-size`, `gpu-timer-query`, `alternating-ab-desktop-perf`,
   `gait-foot-lock`. Trials: vegetation clusters, ground bake, ripples, springs, stimuli, prewarm.
3. **The rectangle.** `GTAOPass` re-renders every visible mesh into its G-buffer and hides only Points and Lines, so the
   night halo (a billboarded 2 m quad) and the clip-space sky backdrop became solid walls and AO shaded the frame around
   geometry that is not there. `PbGTAOPass` keeps 42 shader-driven, transparent and depth-less meshes out; the scatter is
   out too (ADR 0020).
4. **Visual identity.** Creature: plump dumpling body, large low-set eyes with two catch-lights, stubby feet, cotton-puff
   tail, one broad stem leaf with its own spring, scale 1.2 for the desktop corner. Light: a soft miniature-studio
   environment replaces three's room light. Idle facing: a pause sometimes ends with the eyes finding the camera.
5. **Golden Scene.** Clumped, drifting vegetation placed from world position (nothing changes at tile seams), one baked
   ground-light texture instead of a blob per prop, seam joints that close the slit between tile bodies, a stone on the
   pond's shore (one small rock cluster in a free slot: the only object added). Navigation: still one component; one walkable cell fewer (100 to 99, the stone's footprint) and two anchors more (42 to 44 points of interest, one walk-to point and one perch); no existing point of interest moved or was cut off (compared per id against Milestone 01: `reports/m02/nav-compare-m01-vs-m02.json`).
6. **Motion.** Planted feet, body inertia, a crouch before setting off, irregular breathing, posture. All numbers are in
   `animation.procedural` (Studio → Animation → Procedural layers).
7. **Environment and VFX with causes.** Stimuli, `notice_leaf`, `drink_at_pond`, sip and landing ripples (ADR 0017).
8. **Rendering and performance.** Profiled first (a census, a GPU timer, alternating runs), then trimmed by size, not by
   deleting features (ADR 0019, 0020); a first-use hitch of 527 ms at dusk removed (ADR 0018; re-checked on the final build over two simulated days: 2 160 frames, none over 21 ms, shader programs constant at 22).
9. **Studio and Bible.** See "Studio". Bible 03, 05, 06, 10, 11 updated; 20 ADRs; every generated block regenerated.
10. **Validation.** Before and after images from the same cameras, turntable, motion strip, leaf sequence, AO probe,
    performance tables, soak, both end-to-end checks.

## Measured efficiency (summary)

Active phase, median of three alternating runs per side, change from Milestone 01 to this branch (full tables, every
phase and metric, the three-build set and the budgets: `perf-comparison.md`):

| tier | GPU ms (set 1 / set 2) | CPU % (set 1 / set 2) | triangles | draw calls |
|---|---|---|---|---|
| eco | -47 % / -43 % | -13 % / -11 % | -62 % | 174 -> 154 |
| low | -43 % / -33 % | -19 % / +2 % | -63 % | 319 -> 304 |
| medium (default) | -37 % / -29 % | -13 % / -8 % | -63 % | 300 -> 284 |
| high | -59 % / -33 % | -18 % / -10 % | -63 % | 301 -> 287 |

- The geometry diet alone is worth 39 / 28 / 21 / 29 % of the GPU time (set 2, three builds); without it this branch is
  already 6 to 10 % cheaper than Milestone 01.
- Memory is level (476 to 528 MB against 477 to 524 MB) and **above its 450 MB budget**; the triangle and draw-call
  budgets are met only at the eco tier (below).
- **A first finding did not reproduce:** an early alternating set put this branch at +14 / +47 / +60 % GPU time, on a
  machine that was visibly loaded (both builds at twice the later frame time). The later sets contradict it, the project
  does not rest on it, and the cause is a likely one (load), not a proven one (ADR 0019).
- The worst-frame stall of Milestone 01 at the high tier (82 to 84 ms of GPU time) appears only in the full protocol, where
  a tier is entered from a throttled phase; this branch shows 2.6 to 3.3 ms there. Consistent with a first-use compile
  that this branch does ahead of time; not isolated.

## Studio: what was exercised live

Done against the running Studio (`npm run dev`, page visible at 60 fps, high tier with AO); the corner crops come from the
desktop page.

- **Review**: every capture button produced its images from the real runtime: Scene set (4 shots), Creature set (4),
  Turntable (6 cameras), AO probe (6), Motion strip (17 frames), Leaf sequence (15 frames); "Pin before" with "Add
  before/after" built a 1304 x 436 pair. The four Milestone 02 candidates were created with `pb.api.createCandidate`, the
  call behind the "Create candidate" button (the button itself was not clicked). No approve or reject control was used.
- **Behavior**: the perception table ("Cause and effect: what it noticed") is live; "drop a leaf beside it" raised the
  leaves-landed counter and logged "not noticed because asleep" while Curlet napped.
- **Animation**: Procedural layers lists every new group (breath, sigh, blink, saccade, three springs, look-at, gait,
  inertia with anticipation, posture) with units and hints. Editing `anticipation.time` from 0.16 to 0.30 marked
  "1 unsaved: animation", changed the running world at once, and Undo put both back to 0.16 ("all saved"); nothing was
  written to disk.
- **Performance**: live GPU time (it reads a dash while the page is hidden), budgets, scene diagnostics (main pass 278 k and
  shadow pass 122 k triangles: terrain 24 k, props 100 k, ground scatter 140 k, creatures 7 k), Run soak (90 simulated
  minutes, saved as `reports/m02/soak-m02.json`), and the desktop report table reading `reports/perf-desktop.json`.
- **Techniques**: 15 records, search by word and the no-match message, the filters, an opened record with its evidence
  images and parameters.
- **Persistence into the real runtime**: `npm run e2e:hotreload` writes a file the way a Studio save does and times the
  running window picking it up (passes, `reports/e2e-hotreload.json`); `npm run e2e:clickthrough` passes. Every content file
  round-trips through the canonical formatter in `npm run check`.
- **Motion recording**: one real-time video of the real runtime, `reports/m02/leaf-notice-realtime.webm` (9.4 s, 936 x 752,
  VP9, recorded from the Studio viewport with `captureStream` and `MediaRecorder`): a leaf lands, Curlet notices, turns,
  walks 0.75 u over and sniffs. Its timeline is `leaf-notice-realtime-trace.json`, six frames of it
  `reports/screenshots/m02-after-leaf-video-frames.png`. It was recorded with curiosity forced to 1 and the idle hold on
  (the reaction goes over to the leaf with p 0.65 and otherwise only looks; a first attempt that only looked was
  discarded), so it shows what the reaction does, not how often it happens (that is the soak). Walk-and-stop, drinking and
  day/night are frame strips, not video, and the desktop window itself was not recorded.
- **Not done**: The Scene & Tiles, Objects, Creature, Palette &
  Materials, Light & Environment and Desktop & Economy workspaces were not clicked through again in this final pass (they
  run on the same schema-driven inspector; their data is covered by the schema and content tests, their UI was not
  re-exercised).

## Evidence index

- Before (Milestone 01 look, same cameras): `reports/screenshots/m02-before-*.png` (copy in `reports/m02/before/`).
- After: `reports/screenshots/m02-after-*.png`.
- Performance: `reports/m02/perf-comparison.md`, `reports/m02/ab/`, `reports/m02/gpu-diet-ab.json`, `reports/perf-desktop.json`,
  `reports/m02/dusk-hitch-m02.json`, `reports/m02/baseline/` (the Milestone 01 baseline files).
- Behaviour: `reports/m02/soak-m02.json` (90 sim-min), `reports/m02/baseline/soak-m01.json`.
- Navigation: `reports/m02/nav-compare-m01-vs-m02.json` (Milestone 01 against now, per point of interest; method in `nav-compare.mjs`).
- Motion: frame strips `m02-after-motion-strip.png` and `m02-after-leaf-sequence.png`; the one real-time recording `reports/m02/leaf-notice-realtime.webm` with `leaf-notice-realtime-trace.json` and `m02-after-leaf-video-frames.png`.
- Decisions: `bible/decisions/0013` to `0020`.
- Candidates for a human: Four from Milestone 02, created by `Claude (Milestone 02)`, each with before and after images and the sections it
  would change, all awaiting a human; the four Milestone 01 candidates (Golden Scene, Golden Creature, Layout B, Tree
  variants) are still in the queue and describe the Milestone 01 state.
  - `20261211-081021-golden-scene-v2-milestone-02-clumped-veg`: scene, tiles, materials, environment; 7 images
  - `20261211-081021-curlet-redesign-milestone-02-dumpling-bo`: creature, materials; 9 images
  - `20261211-081021-motion-with-weight-and-causal-reactions-`: animation, behavior, environment; 2 images
  - `20261211-081021-polygon-density-follows-size-milestone-0`: standards, tiles; 3 images; a trade-off to accept or refuse
  - **Corrections to the notes as created.** No API edits a candidate's notes and the review queue is not edited by hand,
    so they are recorded here and in the hand-off message.
    - Golden Scene v2 says "Object density was not raised": one small rock cluster was added in a free slot of the pond
      tile (`se`), the only object added.
    - Golden Scene v2 says "one navigation component with every point of interest reachable": every point of interest that
      has a walkable cell (31 of 31) is reachable from the spawn; the 13 perch and lily anchors have no walkable cell, by
      design. Against Milestone 01, per id: none removed, moved or cut off; one walkable cell fewer (100 to 99) and two
      anchors more (42 to 44), both from the stone (`reports/m02/nav-compare-m01-vs-m02.json`).
    - Motion says "a 0.18 s crouch before setting off": the wind-up is configured at 0.16 s
      (`procedural.inertia.anticipation.time`); the walk begins 0.18 s after it is asked for (Bible 06).
    - Motion says "drink_at_pond takes three sips": three per `drink` clip, and the behaviour replays the clip 35 % of the
      time, so three, sometimes six (the soak's 63 sips all rang the pond).
    - Polygon density holds a copy of the GPU chart whose caveat gives the run-to-run spread as "10 to 27 %": that is the
      median (10 %) to the worst case (27 %) over 20 cells, not a min-to-max range. The chart in `reports/screenshots/`
      and ADR 0019 are corrected; the candidate keeps the first version.

## Reproduce

```
npm run check          # typecheck, validate, format, schemas, Bible sync, 278 tests
npm run dev            # Studio: Review (candidates, turntable, AO probe, motion strip, leaf sequence), Performance, Techniques
npm run perf:desktop   # the real desktop window per tier and phase, with GPU time
node tools/perf-compare.ts --a a1.json,a2.json,a3.json --b b1.json,b2.json,b3.json
npm run e2e:hotreload && npm run e2e:clickthrough
```

## Defects, limitations and decisions for a human

- **Budgets** (`standards.performance.budgets`, written in Milestone 01 before anything was measured, not moved): met:
  idle CPU, JS heap, creature triangles. Not met at the default tier: scene triangles (377 k all passes vs 220 k), draw calls
  (284 vs 260), memory (about 528 MB vs 450 MB, level with Milestone 01). Eco meets triangles and draw calls. A human should
  decide whether to re-baseline them per pass or budget GPU milliseconds instead (ADR 0020).
- **GPU time that remains** is fragment, shadow-map and overdraw work, not triangles; the options are in ADR 0019 and none
  was built.
- **Gait**: below 0.4 x walking speed a planted foot can creep up to 0.01 u per frame; turning on the spot does not step
  the feet; no "feet together" settle after a stop. **Reactions**: only leaves and petals are stimuli; a leaf cannot land on
  the creature.
- **Creature width**: `units.creatureBodyWidth` says 0.8 u, the redesigned body measures about 1.0 u (inside
  `creature.widthRange`); the note was not changed because it is a standard.
- **Research**: seven of nine outside sources were reviewed second-hand and folio-2025 not at all; nothing in the project
  claims otherwise.
- **Tooling oddity**: `Dioramates/` contains a stray nested repository (`.git`, branch `master`, no commits). Run git from
  the repository root; it was not touched. Sibling projects `arc-cor/` and `core-defender/` were never staged.
- **Recordings**: only the leaf sequence exists as video, and with curiosity forced to 1; the other motion evidence is frame strips (the brief asked for recordings), and the desktop window was not recorded.
- **Legendary rarity** still has no creature variant (the validator warns, intentionally). Eggs, colour gacha and unlocks
  remain data and pure functions without UI, as in Milestone 01.
- **Absolute performance numbers change from session to session** (the same Milestone 01 build measured 3.6 ms GPU and then
  1.8 to 2.0 ms); only an alternating comparison inside one run set on a quiet machine means anything, and one set can be
  wrong (the first one was). Both later sets agree with each other and with the in-page A/B (ADR 0019).

One exceptional world. One memorable creature. One reusable production standard. Quality before quantity.
