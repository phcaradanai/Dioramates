# P03 native evidence and verification (provisional)

Task `p03-native-evidence` · status **provisional** · no approval and no commit · evidence root `reports/p03/final/`.

This report records native Electron evidence only. It does not edit runtime code, does not approve anything, and does not set an approved state.

## Candidate provenance and scope

- Final candidate app: `reports/tmp/p03/native/apps/final` (isolated final build at 2026-12-12T11:06:01.922Z from working tree head `cbc93284ec96a1c773cdb986eb9d463c72a62373`; build record `reports/tmp/p03/native/build-final-record.json`).
- Archived comparison: `reports/tmp/p03/native/apps/archived-comparison` — genuine archived P02 app/dist and its own P02 content, patched only for the 460x430 medium viewport. It is **not** a same-commit pair: the app/content digests and content trees differ (baseline content sha256 `e406819dac85cbde0c528f6e4de69176e860b5fa84f926a305d6c556340c7eac` vs final `019faa402384d2e1f4b33903d6c88231b306ddfa95da3df611bf6804a2eaa853`).
- All recordings used the real product renderer in Electron on the actual GPU: `ANGLE (AMD, AMD Radeon(TM) 860M Graphics (0x00001114) Direct3D11 vs_5_0 ps_5_0, D3D11)`; viewport 460x430; tier medium; active phase for perf; fixed camera anchors for primary comparisons.
- Main review request with the A/B retry paths was sent; Main was waiting on the user and could not answer. The perf evidence then ran to complete this assignment. All output remains provisional.

## Commands, exit codes and results

| Command | Exit | Observed result / evidence |
|---|---|---|
| `npm run typecheck` | 0 | `tsc -b` completed with no diagnostics (recorded in the WP6 sequence). |
| scoped `npx vitest run` for the P03 tests | 0 | Test Files 15 passed (15); Tests 137 passed (137); no failure. |
| `node reports/tmp/p03/native/build-final.mjs` | 0 | Final isolated build created; record `build-final-record.json`; output `apps/final`. |
| `node reports/tmp/p03/native/native-capture.mjs --app=reports/tmp/p03/native/apps/final ...` for A-fixed, B-adaptive, C, D, E | 0 each | Clips, 460x430 window/world PNGs, events and contact sheets produced; logs under each `causal/<scenario>/console.log`. |
| `node reports/tmp/p03/native/native-perf.mjs --baseline=reports/tmp/p03/native/apps/archived-comparison --integrated=reports/tmp/p03/native/apps/final --out=reports/p03/final/perf --seconds=30 --weathers=clear,rain,snow,autumn --pairs=3 --port=9430` | **0** | 24 runs, all child exits 0; viewport probes both true; no harness errors; `reports/p03/final/perf/perf.json` and `perf.md`. |
| FFmpeg decode check of every causal MP4 | **0** for all 7 | `7/7` clips decode PASS; dimensions 460x430; `final/verification.json`. |
| Evidence image opens/reads | n/a | Opened and described the contact sheets, crops and comparisons listed below; visual judgement is provisional. |

## Final causal A-E evidence

All clips are 460x430 H.264, 30 fps, generated from the final app. Clip duration is approximate; raw milestone `t` is authoritative.

### A — clear living habitat, gust and autonomous walk trail

- Directory: `final/causal/A-fixed/`; clip `a-native.mp4`; sheet `contact-sheet.png`; close lane crop `crops/A-fixed-close/A-fixed-close-sheet.png`.
- Controls: only tier/hour/season/weather and initial camera setup; no camera snap during the walk and no fabricated movement. Gust is natural wind (`wind.envelope > 0.5`), not a scripted control.
- Actual: walk-start `11.29s` (speed 0.4538, grounded, activity `wander`), walkEnd `14.136s`, exit-hold `16.23s` = +`2.094s` after the nominated 0.5 m clearance. Clip `00:00:15.37` approximate; raw screenshots at 11.3/12.5/12.7/16.2 s.
- State gates: `{'gust': True, 'autonomousWalk': True, 'trail': True, 'grassBend': True}`.
- Visual (provisional): fixed default diorama; Curlet crosses grass; the close crop shows the near flank tufts and the temporary bend/recovery trail; no camera change. **PASS** (state gates + provisional visual).

### B — clear → light rain → heavy rain → stop → drying

- Authoritative adaptive directory: `final/causal/B-adaptive/`; clip `b-native.mp4`; sheet `contact-sheet.png`; contact/drain crop `crops/B-contact/B-contact-sheet.png`; derived acceptance `acceptance-derived.json`.
- Actual contact: `t=46.83s`, (x,z)=(3.3282,2.917), grounded, speed 0.5072, grass, local water 0.3278 ≥ threshold 0.23, `splashDelta=1`, `stepDelta=2`, puddles 36; rain intensity 0.95 at contact. Rain was held until the contact, not stopped by a timer.
- Stop: `t=50.86s` = contact +4.03 s, after four seconds of autonomous muddy exits (`muddy-exit-2`, `muddy-exit-4`). Drain: stop water 0.1546 → 15 s 0.1033 → 45 s 0.0224 → 75 s 0.007; monotonic. Dry milestones at 65.94/95.97/125.98 s = +15.08/+45.11/+75.12 s after stop.
- Raw generic `gateSummary` for this adaptive run is **FAIL** only because the legacy gate looks for the label `creature-water-contact` and fields `rainStopWater`/`dryWater`; it is not used to override the raw fields. Derived gates: `{'orderContactBeforeStop': True, 'stopAfterAtLeast4sAutonomousExits': True, 'drainMonotonic': True}`. The older fixed-timeline `final/causal/B/` is retained: its rain-stop left only ~35 s, so its drying gate FAILed; it is not used for the B verdict.
- Exact isolated in-flow splash frame: **UNVERIFIED** — the contact milestone and continuous clip were captured, but the eventProbe sample log contains no separate freeze event for that splash. The raw counters show the splash/step deltas at contact.
- Acceptance: **PASS** for the actual contact-before-stop + monotonic drying order, with the raw generic gate FAIL documented.

### C — snow, refill, footprints and warm melt

- Directory: `final/causal/C/`; clip `c-native.mp4`; sheet `contact-sheet.png`; same-camera emitter/footprint crop `crops/C-emitter-footprint/C-emitter-footprint-sheet.png` and marker metadata `crops/C-emitter-footprint/marker.json`.
- Actual milestones: snowfall 12.11 s; snow cover 4.72 s; creature snow 4.93 s; creature powder 11.66 s; footprints 11.81 s; vegetation snow release 19.95 s; refill while snowing 45.10 s; snow stop 62.05 s; persistence 20 s 82.02 s and 60 s 122.02 s; warm melt start/15/30 at 138.01/153.05/168.05 s.
- State gates: `{'snowfall': True, 'accumulation': True, 'footprints': True, 'refillWhileSnowing': True, 'persistenceAfterStop': True, 'shake': False, 'powder': True, 'vegetationRelease': True}`. Snowfall, accumulation, footprints, refill, persistence, powder and vegetation release are true. **C `creature-shake` is UNVERIFIED**: no `creature-shake` milestone or true shake gate exists in C; `creature-snow` and `creature-powder` were recorded instead. Warm melt is visible in the fixed crop/tail (provisional).
- Crop evidence uses a fixed crop around the event marker/emitter footprint, chosen from event metadata, not by picking a marker visually: marker cell/grid metadata in `marker.json`; before = footprints 11.81 s, release = vegetation-snow-release 19.95 s, tail = warm-melt-30 168.05 s. Same camera for all three.
- Acceptance for the §13 snow/refill/powder/footprint/warm-melt behavior: **PASS provisional**, except the separate shake reaction: **UNVERIFIED**.

### D — autumn litter, scatter, water

- Directory: `final/causal/D/`; clip `d-native.mp4`; sheet `contact-sheet.png`.
- Milestones: autumn clear 1.03 s; gust 4.11 s; litter 8.03 s; physical land 11.66 s; floating leaves 20.89 s; scatter 32.05 s; accumulation 35.02 s. State gates: `{'physicalLand': True, 'localScatter': True, 'floaters': True, 'litterAccumulation': True}`; all four true.
- Run sample window ends about 81.357s; the MP4 duration is 00:01:12.73 and the last captured milestone is 35.02s. Clip time is approximate; raw milestone `t` is authoritative. Visual (provisional): leaves settle and accumulate; the untouched regions keep litter; local scatter/floating leaves are visible; water surfaces retain leaves.
- Acceptance: **PASS** (state gates + provisional visual), with clip-time caveat.

### E — camera rotate/zoom across effects

- Directory: `final/causal/E/`; clip `e-native.mp4`; sheet `contact-sheet.png`; contact trace `contact-trace.json`.
- State gates: `{'rainOnSurfaces': True, 'snowOnSurfaces': True, 'cameraRotate': True, 'cameraZoom': True}`; all true. Camera sweep is a documented scripted camera control (not autonomous), rain 0.70 then snow 0.95; same surfaces. First genuine land splash: `t=22.654s`, kind `grass`, water 0.3466 ≥ threshold, speed 0.5454, grounded, `step=4`; 17 land contacts recorded. The trace excludes pond; no basin/pond step appears in this run.
- Visual (provisional): the full-window sweep shows rain and snow on terrain, vegetation, water and the creature; no obvious floating mask, swimming, detached snow, broken alpha or wrong-depth overlay; this is a visual judgement and remains provisional. **PASS provisional**.

## Primary matched screenshots and non-paired comparison

- Final primary runs: `final/primary/<A-E>/contact-sheet.png`; archived P02 primary runs: `final/baseline-primary/<A-E>/contact-sheet.png`; side-by-side `final/comparison/primary-<A-E>.png`; measured alias note `final/comparison/README.md`.
- These are matched 460x430 milestone anchors, **not a same-session paired A/B**. Primary B labels `dry-15s`/`dry-75s` are nominal anchor names; actual offsets from `rain-stop` are +33.98/+74.05 s (baseline) and +34.02/+74.00 s (final). Final adaptive causal B is the authoritative contact/drain run.
- Opened visually: A-fixed sheet, A fixed close crop, B-adaptive sheet, B contact crop, C sheet, C emitter/footprint crop, D sheet, E comparison and B/C/E primary comparisons. All are provisional; no artistic approval.

## Native performance

- Harness: `reports/tmp/p03/native/native-perf.mjs`; output `reports/p03/final/perf/perf.json` and `perf.md`. Same machine, same GPU, 460x430, medium, active, 30 s per run, three alternating pairs per weather (24 runs, starting build flips). **Baseline is genuine archived P02 app+content; final is current P03 app+content — non-paired, predecessor vs candidate, distinct content digests.**
- Viewport: baseline and final probes both `canvas/css 460x430`, tier `medium`, content window 460x430; `viewportOk` both true. Harness `errors`: none. All 24 child runs exit 0.

| Weather | Build | fps | frame ms | p95 ms | GPU ms | CPU % | draw calls | triangles | heap MB | process MB |
|---|---|---|---|---|---|---|---|---|---|---|
| clear | baseline (P02 archive) | 58.4 | 4.30 | 6.27 | 9.95 | 4.45 | 200.9 | 3,289,656 | 79.2 | 1,738 |
| clear | final (P03) | 57.9 | 5.06 | 7.99 | 10.06 | 4.93 | 202.8 | 3,282,027 | 80.4 | 1,762 |
| rain | baseline (P02 archive) | 57.7 | 4.84 | 7.18 | 10.02 | 4.59 | 193.9 | 3,295,455 | 79.7 | 1,743 |
| rain | final (P03) | 58.0 | 5.25 | 7.90 | 10.04 | 5.04 | 196.8 | 3,287,912 | 80.8 | 1,765 |
| snow | baseline (P02 archive) | 57.7 | 4.87 | 7.29 | 10.04 | 4.61 | 192.2 | 3,320,626 | 79.9 | 1,740 |
| snow | final (P03) | 57.7 | 5.30 | 7.87 | 10.03 | 4.96 | 194.7 | 3,305,199 | 81.0 | 1,765 |
| autumn | baseline (P02 archive) | 57.0 | 5.28 | 7.32 | 10.05 | 4.82 | 202.4 | 3,290,647 | 79.2 | 1,743 |
| autumn | final (P03) | 57.9 | 5.15 | 7.70 | 10.06 | 4.99 | 203.2 | 3,282,094 | 79.7 | 1,760 |
| Weather | Δ frame ms | Δ GPU ms | Δ CPU pp | Δ draw calls | Δ triangles | Δ heap MB | Δ process MB | Δ fps |
|---|---|---|---|---|---|---|---|---|
| clear | 0.76 | 0.10 | 0.48 | 1.9 | -7,630 | 1.2 | 24 | -0.46 |
| rain | 0.41 | 0.03 | 0.45 | 3.0 | -7,542 | 1.1 | 22 | 0.21 |
| snow | 0.43 | -0.01 | 0.35 | 2.5 | -15,428 | 1.1 | 25 | 0.03 |
| autumn | -0.13 | 0.01 | 0.17 | 0.7 | -8,553 | 0.6 | 17 | 0.91 |

- Performance gate: **PASS for measurement completeness and matching viewport/runtime**; **UNVERIFIED against a numeric frame-time/RAM budget** because the brief gives no fixed budget. The recorded medians are the evidence; the largest median frame-time increase is clear +0.76 ms (17.67%), GPU medians are essentially flat (≤+0.10 ms), draw calls +0.7 to +3.0, heap +0.6 to +1.2 MB, process +17 to +25 MB. Per-pair values and logs are retained in `perf.md` and `perf.json`.

## Gates

| Gate | Status | Evidence / caveat |
|---|---|---|
| A clear/gust + autonomous walk trail | **PASS** | `causal/A-fixed`, `crops/A-fixed-close`; gates all true; actual +2.09 s after clearance. |
| B rain→contact→stop→dry | **PASS with raw diagnostic FAIL** | `causal/B-adaptive`, `crops/B-contact`, `acceptance-derived.json`; contact 46.83 s before stop 50.86 s; drying monotonic; generic legacy gate FAIL documented. Exact splash freeze UNVERIFIED. |
| C snow/refill/footprints/warm melt | **PASS provisional; shake UNVERIFIED** | `causal/C`, `crops/C-emitter-footprint`; all C gates except shake true; no creature-shake milestone. |
| D litter/scatter/water | **PASS** | `causal/D`; gates all true; clip-time caveat. |
| E rotate/zoom surfaces | **PASS provisional** | `causal/E`, `contact-trace.json`; gates all true; 17 grass/soil land contacts; no basin/pond. |
| Primary baseline vs final matched images | **PASS as non-paired visual evidence** | `final/comparison`; labels/aliases documented; not a code-only A/B. |
| Native perf 24 runs | **PASS measurement; budget UNVERIFIED** | `reports/p03/final/perf/perf.json`; viewport true; all exits 0; no numeric budget. |
| Clip decode | **PASS** | 7/7 causal MP4 decode exit 0; `final/verification.json`. |
| 137 scoped tests / typecheck | **PASS** | 15 files/137 tests; `tsc -b` no diagnostics. |
| No approval/commit | **PASS** | Nothing approved; no commit made; production runtime not edited by QA. |

## Unverified / retained failures

1. C `creature-shake` — no shake milestone/gate in C; only creature-snow/creature-powder. This is retained as UNVERIFIED, not converted to PASS.
2. B raw generic `gateSummary` — FAIL due the legacy label/field expectation; actual order and drain are in raw `bContact`/`bStopAt`/`dryWater*` fields and `acceptance-derived.json`.
3. B exact isolated in-flow splash freeze — not independently captured; contact state/counters and continuous clip exist.
4. C/D/B/E clip duration approximations — raw milestone `t` and PNGs are authoritative; details in `comparison/README.md` and timing sidecars.
5. Perf is predecessor-vs-candidate (P02 archive vs P03), not a code-only paired A/B; content differs by design.
6. No artistic approval; all visual statements are provisional.

## Evidence index

- `reports/p03/final/perf/perf.json`, `perf.md`, `logs/`, `runs/`, `profiles/`
- `reports/p03/final/native/final/causal/{A-fixed,B-adaptive,B,C,D,E}/` (MP4, PNGs, events, sheets)
- `reports/p03/final/native/final/crops/{A-fixed-close,B-contact,C-emitter-footprint}/`
- `reports/p03/final/native/final/comparison/` (side-by-side PNGs + README)
- `reports/p03/final/native/final/{verification.json,causal/acceptance.json,causal/timing-aliases.json}`
- `reports/tmp/p03/native/build-final-record.json`, `apps/final`, `apps/archived-comparison` (throwaway build tree; durable copies of evidence above)
