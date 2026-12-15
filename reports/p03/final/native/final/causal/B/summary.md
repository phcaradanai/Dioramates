# Native capture B

App: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\final`
Mode: detail-460x430 (460x430 continuous detail clip + milestones)
Started: 2026-12-12T11:27:20.426Z
Ended: 2026-12-12T11:29:44.947Z (scenario complete)

## State gates (from counters/samples; visual is separate)

Scenario B: **PASS** (detail-state)

| Gate | State |
|---|---|
| rainLight | PASS |
| rainHeavy | PASS |
| puddle | PASS |
| pondRipples | PASS |
| creatureContact | PASS |
| drying | PASS |

State gates are computed from counters/samples, separately from visual judgement. Visual remains provisional.

## Controls

Weather, season, fixed hour and camera overrides are controls; they are not autonomous events.

| t | kind | note | value |
|---|---|---|---|
| 0 | setup | fixed tier/hour/initial camera; isolation for consistent lighting; not autonomous | {"value":{"tier":"medium","hour":10.5,"season":"summer","weather":"clear","camera":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}}} |
| 1.02 | weather | weather/season/fixed-hour control; not autonomous | {"weather":"clear","intensity":1,"season":"summer","hour":10.5} |
| 3.08 | weather | weather control; not autonomous | {"weather":"rain","intensity":0.35} |
| 28.12 | weather | weather control; not autonomous | {"weather":"rain","intensity":0.95} |
| 55.03 | weather | weather control; not autonomous | {"weather":"clear","intensity":1} |

## Isolation and crops

- Hour is fixed and the clock paused for lighting consistency; this is an isolation control, not gameplay.
- capture() -> renderer-only PNG (world crop); isolation for surface inspection. The _window.png is the full captured desktop window.

## Milestones

| # | t (s) | label | weather | surface counts | events | creature | file |
|---|---|---|---|---|---|---|---|
| 1 | 1.03 | clear-start | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | \final\causal\B\milestones\m01_1.0s_clear-start_world.png |
| 2 | 3.84 | pond-ripples | rain rain 0.21 snow 0.00 dry 1 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 2, step 0, land 0, splash 0, displaced 0 | wet 0.0052 snow 0 shake false | \final\causal\B\milestones\m02_3.8s_pond-ripples_world.png |
| 3 | 9.01 | rain-light | rain rain 0.35 snow 0.00 dry 1 | wet 0 puddle 0 snow 0 leaf 2 | rain 0/water 43, step 0, land 0, splash 0, displaced 0 | wet 0.1004 snow 0 shake false | \final\causal\B\milestones\m03_9.0s_rain-light_world.png |
| 4 | 26.25 | puddle | rain rain 0.35 snow 0.00 dry 1 | wet 64 puddle 7 snow 0 leaf 5 | rain 0/water 135, step 6, land 0, splash 0, displaced 0 | wet 0.3869 snow 0 shake false | \final\causal\B\milestones\m04_26.3s_puddle_world.png |
| 5 | 34.1 | rain-heavy | rain rain 0.95 snow 0.00 dry 1 | wet 82 puddle 29 snow 0 leaf 7 | rain 0/water 231, step 13, land 4, splash 0, displaced 0 | wet 0.2882 snow 0 shake false | \final\causal\B\milestones\m05_34.1s_rain-heavy_world.png |
| 6 | 55.03 | rain-stop | rain rain 0.95 snow 0.00 dry 1 | wet 85 puddle 36 snow 0 leaf 12 | rain 0/water 583, step 18, land 10, splash 0, displaced 10 | wet 0 snow 0 shake false | \final\causal\B\milestones\m06_55.0s_rain-stop_world.png |
| 7 | 70.11 | dry-15s | drying rain 0.00 snow 0.00 dry 0.868 | wet 83 puddle 24 snow 0 leaf 15 | rain 0/water 595, step 27, land 12, splash 0, displaced 14 | wet 0 snow 0 shake false | \final\causal\B\milestones\m07_70.1s_dry-15s_world.png |
| 8 | 100.09 | dry-45s | drying rain 0.00 snow 0.00 dry 0.537 | wet 8 puddle 3 snow 0 leaf 15 | rain 0/water 595, step 75, land 31, splash 1, displaced 30 | wet 0.3005 snow 0 shake false | \final\causal\B\milestones\m08_100.1s_dry-45s_world.png |
| 9 | 130.09 | dry-75s | drying rain 0.00 snow 0.00 dry 0.203 | wet 3 puddle 3 snow 0 leaf 12 | rain 0/water 595, step 106, land 50, splash 1, displaced 52 | wet 0.0649 snow 0 shake false | \final\causal\B\milestones\m09_130.1s_dry-75s_world.png |
| 10 | 138.11 | creature-water-contact | drying rain 0.00 snow 0.00 dry 0.114 | wet 3 puddle 3 snow 0 leaf 15 | rain 0/water 595, step 116, land 55, splash 5, displaced 53 | wet 0.0238 snow 0 shake false | \final\causal\B\milestones\m10_138.1s_creature-water-contact_world.png |

## Clip

```json
{
 "path": "C:\\Users\\phcar\\Projects\\performance-idle\\Dioramates\\reports\\p03\\final\\native\\final\\causal\\B\\b-native.mp4",
 "bytes": 15315907,
 "duration": "00:02:09.63",
 "video": {
  "codec": "h264 (Constrained Baseline) (avc1 / 0x31637661)",
  "pixfmt": "yuvj420p(pc",
  "size": null
 },
 "framesIn": 5485,
 "framesOut": 3889,
 "ffmpegProbe": [
  "  Duration: 00:02:09.63, start: 0.000000, bitrate: 945 kb/s\r",
  "  Stream #0:0[0x1](und): Video: h264 (Constrained Baseline) (avc1 / 0x31637661), yuvj420p(pc, bt470bg/unknown/unknown, progressive), 460x430 [SAR 1:1 DAR 46:43], 944 kb/s, 30 fps, 30 tbr, 15360 tbn (default)\r"
 ]
}
```

## Errors

none recorded by the harness
