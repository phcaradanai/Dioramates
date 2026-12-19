# Habitat art correction — automated results (2026-12-18, final run 2026-12-19)

Passing checks are technical evidence only. They are not art approval and not Thai linguistic approval.

## Gates

| Gate | Result |
|---|---|
| `npm run check` (typecheck, validate, format, schemas, Bible, skills, i18n, tests) | exit 0 · **121 files / 1,489 tests passed** |
| `npm run validate` | **0 errors** / 71 warnings (was 47). The +24 are the per-garden spatial and decorative-anchor warnings in BL-0066 |
| `npm run i18n:check` | PASS · **1,767 keys** × 27 catalogs, en-US and th-TH both 100 %, 0 unused, 0 hardcoded |
| `npm run bible:check` | up to date, 57 generated blocks |
| `npm run build` | exit 0 |
| `tests/livingGardens.test.ts` | pass. The pinned warning snapshot was re-measured for the new layouts (`KNOWN_SPATIAL_WARNINGS`, `KNOWN_GROUP_SPATIAL_WARNINGS`, `KNOWN_POI_ISSUES`). Zero-crossing seams went from 5 per group to none. The 117-placement and 60-seam assertions are unchanged |
| `tests/hybrid.test.ts`, `tests/collection-library.test.ts` | pass with 16 measured owner trees / 20 source mappings (4 new) |
| Owner tree records | `source-inspection.json`, `integration-table.{json,md}` and `owner-tree-contact-sheet.{jpg,json}` in `reports/trees/` regenerated for all 20 owner models (read-only over the raw GLBs) |

## Static validation (`node tools/living-gardens/validate-static.ts --out=…`)

[static-validation.json](../../../reports/production/habitat-art-correction/static-validation.json)

- 13/13 gardens: 9 tiles, 0 errors, **one walkable nav component**, pond POIs present, 0 behaviour warnings.
- 4/4 staged 36-tile groups (G1 Forgotten + Oasis + Countryside + Tea, G2 Frostland + French + Golden + Twilight,
  G3 Mossy + Ember + Alien + Clockwork, G4 Crystal + Forgotten + Oasis + Countryside):
  - one nav component per group
  - **60/60 seams with direct walkable crossings** (was 54–55)
  - 12 cross-habitat seams per group
  - 1,140–1,180 non-water physical samples with **0 height mismatches**
  - **6/6 A\* routes** between habitats

## Built Electron runtime (`node tools/living-gardens/validate-runtime.mjs --phase=all --out=… --solo-out=…`)

Real built app, isolated profile, AMD Radeon 860M (ANGLE D3D11), Max 960×720, High, focused, 179 frames after
warm-up. This is a short bounded sample, not a soak or a quality-tier matrix.

| Run | Result |
|---|---|
| Solo, 13 gardens | **0 renderer/console errors**, median **59.88 FPS** for all, frame p95 17.2–17.6 ms, GPU p50 2.88–6.26 ms / p95 3.47–9.11 ms, 201–389 draw calls, 0.54–2.28 M triangles |
| Camera (8 real wheel and drag checks) | 8/8 pass |
| Animated landmarks (barley mill, celestial dial) | both pass rotation, speed, rain, hour, finite-state and wind-tracking checks |
| Connected G1–G4 | 0 errors, 59.88 FPS, frame p99 17.0–18.0 ms, GPU p50 7.02–9.39 ms / p95 8.36–13.74 ms, 518–655 calls, 1.35–2.97 M triangles |
| Cross-habitat creature routes | **4/4 arrived** at 0.050–0.053 m, `blocked:false`, 0 static contacts |
| Local discoveries | **16/16** rows stayed in the occupied habitat and queued its recipe |
| Cross-seam companion play | 4/4 |

Compared with the recovered layouts measured the same way: solo GPU p50 was 1.95–8.02 ms and is now 2.88–6.26 ms.
Connected GPU p50 was 8.53–14.17 ms with 2.47–5.64 M triangles, and is now 7.02–9.39 ms with 1.35–2.97 M. Placed
objects per garden fell (for example Oasis Ruins 36 → 22), which partly explains the lighter scenes and the thinner
foreground noted in BL-0068.

Captures: solo [`after/`](../../../reports/production/habitat-art-correction/after/), connected and weather
[`runtime/`](../../../reports/production/habitat-art-correction/runtime/), log
[`runtime-run.log`](../../../reports/production/habitat-art-correction/runtime-run.log).

## Not covered

- The opposite camera angle (yaw + 180).
- The Low and Medium tiers, 30/60 caps and a long soak (BL-0064).
- Low-end GPUs.
- Human art review and native Thai review (BL-0068).
