# P03 native evidence QA report (old integrated build)

Generated 2026-12-12 17:57:06. Status: **provisional evidence; not approved, not committed.**

## Provenance and scope

- Old integrated build app: `reports/tmp/p03/native/apps/integrated-rec/`; archived build record: `reports/tmp/p03/native/build-integrated/build-record.json` (and `.md`).
- Baseline app: `reports/tmp/p03/native/apps/archived-comparison/` (genuine archived P02 content+dist; committed P02 content cannot boot with current code because `content/standards.json` lacks a scale export, so it is not a paired commit baseline).
- Production files: no edits; only throwaway harness/driver and evidence under `reports/tmp/p03/native/` and `reports/p03/final/native/`. No approval or commit.
- The runtime was frozen for this capture. Readability source fixes are now in flight in a separate build; this report and all paths below are the **old app** and are retained untouched.

## Commands actually run (exit codes)

| Step | Command (abridged) | Exit |
|---|---|---|
| integrated build | `node reports/tmp/p03/native/build-integrated.mjs --out=reports/tmp/p03/native/build-integrated` | 0 (record written) |
| detail A | `node reports/tmp/p03/native/native-capture.mjs --app=reports/tmp/p03/native/apps/integrated-rec --scenario=A --port=9400 --out=reports/p03/final/native/integrated/A --profile=reports/tmp/p03/native/profiles/int-A` | 0 |
| detail B | same driver, `--scenario=B --port=9401 --out=.../integrated/B` | 0 |
| detail C retry | same driver, `--scenario=C --port=9402 --out=.../integrated/C-retry --profile=.../int-C-retry` | 0 |
| detail D final | same driver, `--scenario=D --port=9503 --out=.../integrated/D` | 0 |
| detail E | same driver, `--scenario=E --port=9504 --out=.../integrated/E` | 0 |
| primary 460 A-E | `for s in A B C D E; do node ... --scenario=$s --primary --out=reports/p03/final/native/integrated-460/$s; done` | 0 (A-E complete; E 12 milestones; finished 17:56) |
| perf 30 s x 24 paired | **not started** (held by lead: final readability/patched build pending) | N/A |

Contact sheets: `python reports/tmp/p03/native/sheet.py <dir> 3 460` (A-E detail) and `... 2 460` (primary) exited 0; `imageChecksPass: true` in each detail `events.json`. The sheet PNGs were opened for review. `sheet.py` uses opaque compositing; true raw alpha PNGs are preserved in `milestones/`.

## Acceptance / gates (old integrated build, detail mode)

| Scenario | Gate summary | Verdict |
|---|---|---|
| A | `{"autonomousWalk": true, "grassBend": true, "gust": true, "trail": true}` | PASS |
| B | `{"creatureContact": true, "drying": true, "pondRipples": true, "puddle": true, "rainHeavy": true, "rainLight": true}` | PASS |
| C | `{"accumulation": true, "footprints": true, "persistenceAfterStop": true, "powder": true, "refillWhileSnowing": true, "shake": false, "snowfall": true, "vegetationRelease": true}` | FAIL |
| D | `{"floaters": true, "litterAccumulation": true, "localScatter": true, "physicalLand": true}` | PASS |
| E | `{"cameraRotate": true, "cameraZoom": true, "rainOnSurfaces": true, "snowOnSurfaces": true}` | PASS |

### A - clear/gust, autonomous walk, trail
- PASS all state gates: gust, autonomous walk, trail, grass bend. The walk/trail were driven by the agent, not a forced path; the world moved while the camera stayed put.
- Evidence: `integrated/A/contact-sheet.png`, `a-native.mp4`, `events.json`, milestone PNGs. Visual remains provisional.

### B - rain ladder, puddles, contact, drying
- PASS all state gates: rainLight, rainHeavy, puddle, pondRipples, creatureContact, drying.
- The contact milestone is a **puddled grass** cell: local water **0.3278 > 0.23**, six mud marks, shake active; 24 shake-active 0.5 s samples, max sampled roll **16.01°** at 63.155 s. This was not merely a pond contact.
- **Correction:** the old `contactState.splashDelta=4, windowSeconds=0.5` is withdrawn as an emission count. It is a world `surfaceEvents.splashes` counter difference from the ~2.194 s base to the milestone snapshot at 48.583 s; the counter went 0→1 between 46.210 and 46.845 s, then 1→2→3→4 by 48.583 s. It is not four splash particles in 0.5 s, and the counter can rise before non-rest particles. The contact screenshot is sampler-aligned, not splash-event-frame-aligned. See `integrated/B/B-CONTACT-INTERPRETATION.md` and corrected `b-telemetry.json`.
- Evidence: `integrated/B/contact-sheet.png`, `b-native.mp4`, `events.json`, milestone PNGs.

### C - snowfall, accumulation, refill, shake, powder, release
- **FAIL (state gate)**: `shake` is false. Snow-specific shake never crossed the observed gate at 12 fps (max coat below the shake threshold); do not claim a snow shake.
- PASS: snowfall, accumulation, footprints, refillWhileSnowing, persistenceAfterStop, powder, vegetationRelease. Per lead, the required §13 movement release happened even though snow-specific shake did not; the release is evidenced in the retry.
- C lacks an observed melt because the fixed winter hour was used. A controlled warm/season step after persistence is a useful optional final-build capture; the existing C clip is preserved.
- Evidence: `integrated/C/contact-sheet.png`, `c-native.mp4`, `events.json`, `retry/` if present; initial C attempt retained under `reports/tmp/p03/` per lead. Raw alpha PNGs are true alpha originals; some raw previews show screen-aligned blocks, but opaque compositing shows clean 1-3 px flakes/terrain edges. No shader workaround.

### D - gust, autumn litter, landing, floating leaves
- PASS all state gates: physicalLand, localScatter, floaters, litterAccumulation.
- Two harness corrections were needed and are in the old evidence: (1) the early 0.5 s `floating-leaves` shot was pre-autumn and false; it was preserved as `D-initial`/`D-preliminary` and a corrected final shot was gated on the water debris counter rising above the autumn base (debris 3→4 at 21.02 s). (2) No movement was fabricated; the landing/scatter is the autonomous jump/landing at ~29 s and gust scatter at ~28-35 s.
- Evidence: `integrated/D/contact-sheet.png` (final), `d-native.mp4`, `events.json`; `D-initial/`, `D-preliminary/` retained.

### E - camera rotate/zoom across rain and snow
- State gates PASS: rainOnSurfaces, snowOnSurfaces, cameraRotate, cameraZoom.
- **Visual is not accepted as-is.** The parent-opened decoded strip and our contact sheet show wet/snow maps spatially held across sampled yaw (good) but snow caps are obviously repeated discs on vegetation and some tile edges (#10-#15). This is a readability/visual defect to iterate on the patched build; the old E clip/contact sheet is retained as pre-readability evidence.
- Use the opaque contact sheet for alpha review; raw alpha originals are preserved. The E smooth capture is ready in detail mode but was not run during paired perf (perf was not started).
- Evidence: `integrated/E/contact-sheet.png`, `e-native.mp4`, `events.json`.

## Matched 460 stills / provenance availability

| Scenario | Integrated 460 primary | Baseline P02 460 primary |
|---|---|---|
| A | `{"gates": {"gates": {"autonomousWalk": false, "grassBend": true, "gust": true, "trail": false}, "mode": "matched-visual (diagnostic)", "note": "State gates are computed from counters/samples, separately from visual judgement. Visual remains provisional.", "scenario": "A", "verdict": "DIAGNOSTIC"}, "milestones": 4}` | not captured |
| B | `{"gates": {"gates": {"creatureContact": false, "drying": false, "pondRipples": true, "puddle": true, "rainHeavy": true, "rainLight": true}, "mode": "matched-visual (diagnostic)", "note": "State gates are computed from counters/samples, separately from visual judgement. Visual remains provisional.", "scenario": "B", "verdict": "DIAGNOSTIC"}, "milestones": 6}` | not captured |
| C | `{"gates": {"gates": {"accumulation": true, "footprints": true, "persistenceAfterStop": false, "powder": false, "refillWhileSnowing": false, "shake": false, "snowfall": true, "vegetationRelease": false}, "mode": "matched-visual (diagnostic)", "note": "State gates are computed from counters/samples, separately from visual judgement. Visual remains provisional.", "scenario": "C", "verdict": "DIAGNOSTIC"}, "milestones": 7}` | not captured |
| D | `{"gates": {"gates": {"floaters": true, "litterAccumulation": true, "localScatter": true, "physicalLand": false}, "mode": "matched-visual (diagnostic)", "note": "State gates are computed from counters/samples, separately from visual judgement. Visual remains provisional.", "scenario": "D", "verdict": "DIAGNOSTIC"}, "milestones": 4}` | not captured |
| E | `{"gates": {"gates": {"cameraRotate": true, "cameraZoom": true, "rainOnSurfaces": true, "snowOnSurfaces": true}, "mode": "matched-visual (diagnostic)", "note": "State gates are computed from counters/samples, separately from visual judgement. Visual remains provisional.", "scenario": "E", "verdict": "DIAGNOSTIC"}, "milestones": 12}` | not captured |

The 460 primary stills are fixed matched anchors, not causal clips; the continuous causal evidence is the 920 detail A-E above. The integrated primary A-E completed at ~17:56 local (E 12 milestones, exit 0). Primary gates are **diagnostic fixed-still gates**, not causal-clip acceptance: primary A reports autonomousWalk/trail false and primary B reports creatureContact/drying false because that mode captures fixed anchors; the 920 detail A/B are authoritative for those gates. No baseline primary was run before the hold. The archived P02 app exists and boots with its own content; its committed content cannot boot with current code (missing scale export).

## Native performance

**NOT RUN / HELD.** The 30 s × 24 paired run did not start. Per lead: finish matched stills/provenance on the old build and hold long perf until the final patched build, to avoid measuring twice. The perf driver (`reports/tmp/p03/native/native-perf.mjs`) is patched to check the CSS 460×430 viewport (not device-pixel canvas), force medium in the probe, and label the baseline **NON-PAIRED content** (archived P02 content+dist vs P03 content+dist; same layout/viewport/tier/active/alternating procedure, not a paired commit). No old perf numbers are claimed. When the final build is ready, run three alternating pairs per weather at 460×430 medium active, 30 s per run, retaining this old app/metrics as pre-readability evidence.

## Visual artifacts opened / limitations

- Opened and described: detail A-E contact sheets (opaque composite); D final and E final; primary A-D stills available; B/C raw alpha issue is a preview artifact, not evaluated as shader failure.
- E visual defect: repeated snow discs; E state-gate PASS does not mean visual acceptance. Visual remains provisional.
- C: snow shake NOT observed; C verdict FAIL even though powder/vegetation/release pass.
- No full test suite, no runtime edit, no approval, no commit.


## Completion update (primary stills)

- The integrated 460 primary loop finished after this report was first written: **A-E exit 0**, E **12 milestones**; directories `reports/p03/final/native/integrated-460/A..E/`.
- Primary stills are fixed matched anchors, not continuous causal clips. Their gate summaries must be read as **DIAGNOSTIC** only; e.g. primary A `autonomousWalk/trail` false and primary B `creatureContact/drying` false simply because those anchors are not the causal detail run. The detail 920 A/B remain authoritative and pass.
- No baseline 460 primary set was captured before the hold; the archived P02 app exists and boots with its own content. No perf run was started.
- E remains **state PASS / visual provisional with repeated snow caps**; use the opaque contact sheet. C remains **FAIL only on snow-specific shake**, with powder/vegetation/release PASS. B's splash counter interpretation is corrected in `integrated/B/B-CONTACT-INTERPRETATION.md`.
