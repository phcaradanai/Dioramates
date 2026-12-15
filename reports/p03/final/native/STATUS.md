# P03 native evidence — capture preparation archive

This page records the pre-integration capture calibration, not the latest P03 status. See the [native QA report](QA-REPORT.md) for the first integrated recordings and the [Living Environment report](../../LIVING-ENVIRONMENT-GOLDEN-BASE-v1.md) for the current acceptance status. Nothing here is approved.

## What was done

- Read the brief, LEAD-PLAN WP6, Bible 07, the `alternating-ab-desktop-perf` record, and the gamedev-verification / threejs-performance / optimize-threejs-games skills.
- Recovered a genuine pre-P03 desktop dist: `dist/` (14:29, before the P03 edits) hashes identical to `reports/tmp/p03/p02-baseline/dist`; copied to `reports/tmp/p03/native/apps/archived-p02-code` with the current shared content.
- Built and validated the native capture recipe: CDP `Page.startScreencast` -> JPEG -> libx264 MP4, milestone window/world PNGs, JSON inspection log, contact sheet, MP4-decoded clip strip. SMOKE on the archived build: 175 frames / 5.83 s. Camera scenario E: 4266 frames in, 3820 out, 127.33 s, 14 milestones, all objective image checks pass.
- Opened and inspected the E contact sheet and clip strip: full yaw sweep (45/135/180/225/315 deg) and zoom in/out at 920x860; rain, puddle ripple rings, snowfall and snow cover stay on the correct surfaces from all angles; no floating masks seen **in this archived build**. The creature is visible and walking.
- Baseline perf calibration, medium/active, 460x430, clear, 3 s: frame 2.87 ms, GPU 8.495 ms, 199.67 calls, 3,289,327 triangles, heap 78.1 MB, process 1908 MB, CPU 3.29 %, viewport probe 460x430.
- Paired perf harness mechanics, alternating same-session runs, viewport probe and Markdown/JSON tables produced with the same app on both sides — mechanics only, not a comparison.

## Gates

| Gate | Verdict |
|---|---|
| Genuine archived P02 dist available and hash-checked | PASS |
| Isolated 920x860 native recording recipe | PASS |
| Camera rotate/zoom on archived build | PASS (archived code only; provisional) |
| Green light for integrated build | **UNVERIFIED** — lead was rate-limited (429); no answer received |
| Integrated build | **UNVERIFIED** — WP5 was still editing `src/world/agent.ts` (16:32), `src/world/world.ts` (16:34) and `src/render/creature.ts` (16:31) |
| A clear/gust/autonomous walk trail, integrated | **UNVERIFIED** |
| B clear->light->heavy->stop->dry, puddles/ripples/contacts, integrated | **UNVERIFIED** |
| C snowfall/refill/shake, integrated | **UNVERIFIED** |
| D gust/autumn litter/scatter/floating leaves, integrated | **UNVERIFIED** |
| E rotate/zoom across integrated effects | **UNVERIFIED** (archived-only smoke exists) |
| Native perf A/B integrated vs archived P02, 4 weathers | **UNVERIFIED** — integrated app not built |
| Continuous MP4s decode for all A-E | only the recipe clips decode; A-E not recorded |
| No runtime/content edits, no approval, no commit | PASS (all writes under `reports/tmp/p03/native/` and `reports/p03/final/native/prep/`) |

## Evidence paths

- Recipe clip: `reports/tmp/p03/native/camera-test/e-native.mp4` (127.33 s, 155,572,331 B, 3820 frames).
- Milestone PNGs: `reports/tmp/p03/native/camera-test/milestones/`.
- Inspection log: `reports/tmp/p03/native/camera-test/events.json`.
- Contact sheet / strip / checks (durable copies): `reports/p03/final/native/prep/`.
- Baseline perf report: `reports/tmp/p03/native/perf-smoke.json` (copy in `prep/`).
- Perf harness mechanics: `reports/tmp/p03/native/perf-test/perf.md` (copy in `prep/`).
- Archived app provenance: `reports/tmp/p03/native/build-record.json` is not written (build not run); bundle hashes match `reports/tmp/p03/p02-baseline/dist`.

## Command exit codes observed

- Baseline perf calibration (`node -e` spawning Electron selftest): exit 0.
- `node reports/tmp/p03/native/native-perf.mjs ...`: exit 0.
- `python reports/tmp/p03/native/sheet.py ...`: exit 0.
- `node --check` on the driver, sheet, build and perf scripts: exit 0.
- Camera capture ran through `| tail`, so the driver's exit code is masked; it logged 14 milestones, no error line, and wrote the clip (final line `[took 143.55s]`).
- `node reports/tmp/p03/native/build-integrated.mjs`: **not run**.

## Exact continuation (after WP5 finishes)

```bash
node reports/tmp/p03/native/build-integrated.mjs
node reports/tmp/p03/native/native-capture.mjs --scenario=A --app=reports/tmp/p03/native/apps/integrated-rec --out=reports/p03/final/native/A-clear-gust-trail --width=920 --height=860 --port=9441 --profile=reports/tmp/p03/native/profiles/A
python reports/tmp/p03/native/sheet.py reports/p03/final/native/A-clear-gust-trail 3 460
# B/C/D/E: --scenario=B/C/D/E, --port=9442..9445, --out=reports/p03/final/native/<name>, then the same sheet call
node reports/tmp/p03/native/native-perf.mjs --baseline=reports/tmp/p03/native/apps/archived-p02-code --integrated=reports/tmp/p03/native/apps/integrated --out=reports/p03/final/perf --seconds=30 --weathers=clear,rain,snow,autumn --port=9430
```
