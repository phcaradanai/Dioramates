# Native capture B

App: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\final`
Mode: detail-460x430 (460x430 continuous detail clip + milestones)
Started: 2026-12-12T11:38:49.353Z
Ended: 2026-12-12T11:41:03.182Z (scenario complete)

## State gates (from counters/samples; visual is separate)

Scenario B: **FAIL** (detail-state)

| Gate | State |
|---|---|
| rainLight | PASS |
| rainHeavy | PASS |
| puddle | PASS |
| pondRipples | PASS |
| creatureContact | FAIL |
| drying | FAIL |

State gates are computed from counters/samples, separately from visual judgement. Visual remains provisional.

## Controls

Weather, season, fixed hour and camera overrides are controls; they are not autonomous events.

| t | kind | note | value |
|---|---|---|---|
| 0 | setup | fixed tier/hour/initial camera; isolation for consistent lighting; not autonomous | {"value":{"tier":"medium","hour":10.5,"season":"summer","weather":"clear","camera":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}}} |
| 1 | weather | weather/season/fixed-hour control; not autonomous | {"weather":"clear","intensity":1,"season":"summer","hour":10.5} |
| 3.09 | weather | weather control; not autonomous; light rain | {"weather":"rain","intensity":0.35} |
| 28.08 | weather | weather control; not autonomous; heavy rain held until contact | {"weather":"rain","intensity":0.95} |
| 51.01 | weather | adaptive weather control after the contact and four seconds of autonomous muddy exits; not autonomous | {"weather":"clear","intensity":1} |

## Isolation and crops

- Hour is fixed and the clock paused for lighting consistency; this is an isolation control, not gameplay.
- capture() -> renderer-only PNG (world crop); isolation for surface inspection. The _window.png is the full captured desktop window.

## Milestones

| # | t (s) | label | weather | surface counts | events | creature | file |
|---|---|---|---|---|---|---|---|
| 1 | 1 | clear-start | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | \final\causal\B-adaptive\milestones\m01_1.0s_clear-start_world.png |
| 2 | 4.09 | pond-ripples | rain rain 0.24 snow 0.00 dry 1 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 3, step 0, land 0, splash 0, displaced 0 | wet 0.0082 snow 0 shake false | \final\causal\B-adaptive\milestones\m02_4.1s_pond-ripples_world.png |
| 3 | 9.01 | rain-light | rain rain 0.35 snow 0.00 dry 1 | wet 0 puddle 0 snow 0 leaf 6 | rain 0/water 43, step 0, land 0, splash 0, displaced 0 | wet 0.1 snow 0 shake false | \final\causal\B-adaptive\milestones\m03_9.0s_rain-light_world.png |
| 4 | 25.69 | creature-shake | rain rain 0.35 snow 0.00 dry 1 | wet 63 puddle 0 snow 0 leaf 5 | rain 0/water 133, step 17, land 10, splash 0, displaced 0 | wet 0.5549 snow 0 shake true | \final\causal\B-adaptive\milestones\m04_25.7s_creature-shake_world.png |
| 5 | 26.26 | puddle | rain rain 0.35 snow 0.00 dry 1 | wet 64 puddle 7 snow 0 leaf 4 | rain 0/water 135, step 17, land 10, splash 0, displaced 0 | wet 0.5332 snow 0 shake true | \final\causal\B-adaptive\milestones\m05_26.3s_puddle_world.png |
| 6 | 34.12 | rain-heavy | rain rain 0.95 snow 0.00 dry 1 | wet 82 puddle 29 snow 0 leaf 6 | rain 0/water 231, step 35, land 15, splash 0, displaced 3 | wet 0.9673 snow 0 shake false | \final\causal\B-adaptive\milestones\m06_34.1s_rain-heavy_world.png |
| 7 | 46.84 | puddled-contact | rain rain 0.95 snow 0.00 dry 1 | wet 85 puddle 36 snow 0 leaf 7 | rain 0/water 441, step 42, land 15, splash 3, displaced 3 | wet 0.9582 snow 0 shake true | \final\causal\B-adaptive\milestones\m07_46.8s_puddled-contact_world.png |
| 8 | 48.89 | muddy-exit-2 | rain rain 0.95 snow 0.00 dry 1 | wet 85 puddle 36 snow 0 leaf 8 | rain 0/water 470, step 44, land 19, splash 9, displaced 3 | wet 1 snow 0 shake false | \final\causal\B-adaptive\milestones\m08_48.9s_muddy-exit-2_world.png |
| 9 | 50.86 | muddy-exit-4 | rain rain 0.95 snow 0.00 dry 1 | wet 85 puddle 36 snow 0 leaf 9 | rain 0/water 511, step 44, land 21, splash 11, displaced 3 | wet 1 snow 0 shake false | \final\causal\B-adaptive\milestones\m09_50.9s_muddy-exit-4_world.png |
| 10 | 51.01 | rain-stop-after-contact | rain rain 0.95 snow 0.00 dry 1 | wet 85 puddle 36 snow 0 leaf 9 | rain 0/water 511, step 44, land 21, splash 11, displaced 3 | wet 1 snow 0 shake false | \final\causal\B-adaptive\milestones\m10_51.0s_rain-stop-after-contact_world.png |
| 11 | 65.94 | dry-15s | drying rain 0.00 snow 0.00 dry 0.87 | wet 83 puddle 24 snow 0 leaf 12 | rain 0/water 524, step 44, land 25, splash 15, displaced 3 | wet 1 snow 0 shake false | \final\causal\B-adaptive\milestones\m11_65.9s_dry-15s_world.png |
| 12 | 95.97 | dry-45s | drying rain 0.00 snow 0.00 dry 0.536 | wet 8 puddle 3 snow 0 leaf 12 | rain 0/water 524, step 75, land 35, splash 16, displaced 11 | wet 0.6872 snow 0 shake false | \final\causal\B-adaptive\milestones\m12_96.0s_dry-45s_world.png |
| 13 | 125.98 | dry-75s | drying rain 0.00 snow 0.00 dry 0.203 | wet 3 puddle 3 snow 0 leaf 15 | rain 0/water 524, step 92, land 40, splash 16, displaced 13 | wet 0.1895 snow 0 shake false | \final\causal\B-adaptive\milestones\m13_126.0s_dry-75s_world.png |

## Clip

```json
{
 "path": "C:\\Users\\phcar\\Projects\\performance-idle\\Dioramates\\reports\\p03\\final\\native\\final\\causal\\B-adaptive\\b-native.mp4",
 "bytes": 13569691,
 "duration": "00:01:56.60",
 "video": {
  "codec": "h264 (Constrained Baseline) (avc1 / 0x31637661)",
  "pixfmt": "yuvj420p(pc",
  "size": null
 },
 "framesIn": 4227,
 "framesOut": 3498,
 "ffmpegProbe": [
  "  Duration: 00:01:56.60, start: 0.000000, bitrate: 931 kb/s\r",
  "  Stream #0:0[0x1](und): Video: h264 (Constrained Baseline) (avc1 / 0x31637661), yuvj420p(pc, bt470bg/unknown/unknown, progressive), 460x430 [SAR 1:1 DAR 46:43], 929 kb/s, 30 fps, 30 tbr, 15360 tbn (default)\r"
 ]
}
```

## Errors

none recorded by the harness
