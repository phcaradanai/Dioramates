# P03 native evidence - commands, provenance, gates

Status **provisional**. Nothing here is approved; approval stays a human action. No source, content or save file was changed by this evidence run. All paths are relative to the repo root.

## Source freeze and isolated apps

Built by `node reports/tmp/p03/native/build-integrated.mjs` in `reports/tmp/p03/native/build-integrated`; the checkout was not built in place.

- HEAD `cbc93284ec96a1c773cdb986eb9d463c72a62373`, frozen 2026-12-12T10:26:14.979Z, 273 dirty entries recorded in `reports/tmp/p03/native/build-record.json`.
- Integrated app: `reports/tmp/p03/native/apps/integrated` (460x430, perf), `reports/tmp/p03/native/apps/integrated-rec` (capture copy; the driver patches its desktop.json to 920x860 or 460x430).
- Integrated content digest `0598c75fc13093606b378cc7f8459624ce34bd02da3230378790d19e70cab948` (identical across build, integrated and integrated-recording).
- Archived P02 source (read-only): `reports/tmp/p03/native/apps/archived-p02-code`.
- Baseline app: `reports/tmp/p03/native/apps/archived-comparison` (perf) and `archived-rec` (capture). Code is the archived P02 dist/electron; content is the **untouched archived P02 content**, patched only for window 460x430 / medium / adaptive false. Baseline content digest `e406819dac85cbde0c528f6e4de69176e860b5fa84f926a305d6c556340c7eac`.
- Baseline/current content diff: `creatures/curlet.behavior.json, desktop.json, environment.json, skills.json, techniques.json`. The P02 validator rejects the current behavior reactions (`gust`/`snow_release` stimuli), so a baseline with copied current content cannot boot. This is a matching-viewport historical comparison, **not a paired commit A/B**. No baseline gameplay config was edited.
- Archived dist before/after: True (unchanged).

## Tree 3 recipe (D petals)

- Integrated/published recipe: `public/assets/environment/visuals/tree_v3/impostor.json`, source `assets/models_mesh/tree_v3.glb` sha256 `1c17faee0a4c0ca339cd83d3b8b398db1289fc98c345bd0bffb2f4b6e670cfa9`, **10 weather anchors**. The integrated sandbox reads this through Vite public; its `dist/assets/environment/visuals/tree_v3/impostor.json` has 10 anchors.
- Baseline archived copy: 0 anchors, source `assets/models_mesh/tree_v3.glb`. It is untouched and **not eligible for the pink-petal comparison**.
- D integrated evidence should show pink sakura petals/litter from Tree 3; D baseline stills are only eligible for layout/water/surface comparison, not petal colour or emission.

## Commands

All captures use one Electron process at a time; no other local capture/build was running. The driver only talks to the product's `window.pb.world`; weather/season/fixed hour/camera changes are logged in `controls[]` and are never called autonomous.

```powershell
# integrated detail A-E (920x860, continuous MP4 + milestones + gates)
node reports/tmp/p03/native/native-capture.mjs --app=reports/tmp/p03/native/apps/integrated-rec --scenario=A --port=9500 --out=reports/p03/final/native/integrated/A --profile=reports/tmp/p03/native/profiles/int-A
python reports/tmp/p03/native/sheet.py reports/p03/final/native/integrated/A 3 460
# repeat B..E with ports 9501..9504 and scenario letters

# matched 460x430 primary milestones (same fixed hour 10.5 and camera base 45/33/1; no clip)
node reports/tmp/p03/native/native-capture.mjs --app=reports/tmp/p03/native/apps/integrated-rec --scenario=A --primary --port=9600 --out=reports/p03/final/native/integrated-460/A --profile=reports/tmp/p03/native/profiles/int-primary-A
python reports/tmp/p03/native/sheet.py reports/p03/final/native/integrated-460/A 3 460
# baseline primary (archived P02 code + untouched P02 content, 460x430)
node reports/tmp/p03/native/native-capture.mjs --app=reports/tmp/p03/native/apps/archived-comparison --scenario=A --primary --port=9700 --out=reports/p03/final/native/baseline-460/A --profile=reports/tmp/p03/native/profiles/base-A
python reports/tmp/p03/native/sheet.py reports/p03/final/native/baseline-460/A 3 460

# measured perf (HELD until the lead confirms the schema compatibility check is finished and no captures run)
node reports/tmp/p03/native/native-perf.mjs --baseline=reports/tmp/p03/native/apps/archived-comparison --integrated=reports/tmp/p03/native/apps/integrated --out=reports/p03/final/perf --seconds=30 --weathers=clear,rain,snow,autumn --pairs=3
```

The perf driver enforces canvas/content 460x430, tier medium and phase active for every run; it alternates the starting build on successive pairs and writes medians plus every pair and every run under `reports/p03/final/perf/{runs,logs}`. Baseline content is the untouched P02 copy, so the perf comparison is labelled non-paired on content.

## Gates

`events.json.gateSummary.gates` is computed from real counters/samples; a missing event stays `false` and is reported, not converted to a pass. Visual judgement is separate and provisional.

- A: wind envelope > 0.5, real autonomous walk start/end, grass bend.
- B: light and heavy rain, puddle, pond ripples, an actual `surfaceEvents.splashes` increment at a water cell under the walking creature, and drying after rain stop.
- C: snowfall, accumulation, snow marks (footprints), refill of an earlier mark **while snow is still falling**, persistence after snowfall stops (not labelled refill), shake, powder, vegetation release.
- D: physical `surfaceEvents.land` with the creature grounded, local `surfaceEvents.displaced`, floating leaves, litter accumulation. Petal colour/eligible tree is visual and depends on the tree recipe above.
- E: rain/snow hits on surfaces, camera rotate and zoom; no floating masks/depth errors are a visual check.

## First real paths

- Integrated A: `reports/p03/final/native/integrated/A/events.json`, `contact-sheet.png`, `world-sheet.png`, `clip-strip.png`, `a-native.mp4`.
- Per-scenario directories follow the same layout for B..E and the 460 primary sets. `image-checks.json` records the image checks and the state gate verdict.
