# Native capture B

App: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\integrated-rec`
Mode: detail-920 (920x860 continuous detail clip + milestones)
Started: 2026-12-12T10:28:13.795Z
Ended: 2026-12-12T10:30:37.942Z (scenario complete)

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
| 1.01 | weather | weather/season/fixed-hour control; not autonomous | {"weather":"clear","intensity":1,"season":"summer","hour":10.5} |
| 3.01 | weather | weather control; not autonomous | {"weather":"rain","intensity":0.35} |
| 28.01 | weather | weather control; not autonomous | {"weather":"rain","intensity":0.95} |
| 55.05 | weather | weather control; not autonomous | {"weather":"clear","intensity":1} |

## Isolation and crops

- Hour is fixed and the clock paused for lighting consistency; this is an isolation control, not gameplay.
- capture() -> renderer-only PNG (world crop); isolation for surface inspection. The _window.png is the full captured desktop window.

## Milestones

| # | t (s) | label | weather | surface counts | events | creature | file |
|---|---|---|---|---|---|---|---|
| 1 | 1.01 | clear-start | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | \integrated\B\milestones\m01_1.0s_clear-start_world.png |
| 2 | 3.75 | pond-ripples | rain rain 0.21 snow 0.00 dry 1 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 2, step 0, land 0, splash 0, displaced 0 | wet 0.005 snow 0 shake false | \integrated\B\milestones\m02_3.8s_pond-ripples_world.png |
| 3 | 9.1 | rain-light | rain rain 0.35 snow 0.00 dry 1 | wet 0 puddle 0 snow 0 leaf 4 | rain 0/water 43, step 0, land 0, splash 0, displaced 0 | wet 0.1037 snow 0 shake false | \integrated\B\milestones\m03_9.1s_rain-light_world.png |
| 4 | 26.23 | puddle | rain rain 0.35 snow 0.00 dry 1 | wet 64 puddle 7 snow 0 leaf 3 | rain 0/water 135, step 14, land 7, splash 0, displaced 0 | wet 0.5303 snow 0 shake true | \integrated\B\milestones\m04_26.2s_puddle_world.png |
| 5 | 34.02 | rain-heavy | rain rain 0.95 snow 0.00 dry 1 | wet 82 puddle 29 snow 0 leaf 5 | rain 0/water 231, step 32, land 9, splash 0, displaced 0 | wet 0.9647 snow 0 shake false | \integrated\B\milestones\m05_34.0s_rain-heavy_world.png |
| 6 | 46.92 | creature-water-contact | rain rain 0.95 snow 0.00 dry 1 | wet 85 puddle 36 snow 0 leaf 7 | rain 0/water 440, step 40, land 11, splash 4, displaced 0 | wet 0.9608 snow 0 shake true | \integrated\B\milestones\m06_46.9s_creature-water-contact_world.png |
| 7 | 55.05 | rain-stop | rain rain 0.95 snow 0.00 dry 1 | wet 85 puddle 36 snow 0 leaf 9 | rain 0/water 581, step 41, land 17, splash 11, displaced 0 | wet 1 snow 0 shake false | \integrated\B\milestones\m07_55.1s_rain-stop_world.png |
| 8 | 70.1 | dry-15s | drying rain 0.00 snow 0.00 dry 0.868 | wet 83 puddle 24 snow 0 leaf 8 | rain 0/water 591, step 41, land 20, splash 14, displaced 0 | wet 1 snow 0 shake false | \integrated\B\milestones\m08_70.1s_dry-15s_world.png |
| 9 | 100.01 | dry-45s | drying rain 0.00 snow 0.00 dry 0.536 | wet 8 puddle 3 snow 0 leaf 12 | rain 0/water 591, step 70, land 36, splash 14, displaced 0 | wet 0.4593 snow 0 shake false | \integrated\B\milestones\m09_100.0s_dry-45s_world.png |
| 10 | 130.09 | dry-75s | drying rain 0.00 snow 0.00 dry 0.202 | wet 3 puddle 3 snow 0 leaf 13 | rain 0/water 591, step 86, land 48, splash 14, displaced 3 | wet 0.0419 snow 0 shake false | \integrated\B\milestones\m10_130.1s_dry-75s_world.png |

## Clip

```json
{
 "path": "C:\\Users\\phcar\\Projects\\performance-idle\\Dioramates\\reports\\p03\\final\\native\\integrated\\B\\b-native.mp4",
 "bytes": 43204285,
 "duration": "00:02:07.57",
 "video": {
  "codec": "h264 (Constrained Baseline) (avc1 / 0x31637661)",
  "pixfmt": "yuvj420p(pc",
  "size": null
 },
 "framesIn": 5822,
 "framesOut": 3827,
 "ffmpegProbe": [
  "  Duration: 00:02:07.57, start: 0.000000, bitrate: 2709 kb/s\r",
  "  Stream #0:0[0x1](und): Video: h264 (Constrained Baseline) (avc1 / 0x31637661), yuvj420p(pc, bt470bg/unknown/unknown, progressive), 920x860 [SAR 1:1 DAR 46:43], 2708 kb/s, 30 fps, 30 tbr, 15360 tbn (default)\r"
 ]
}
```

## Errors

none recorded by the harness
