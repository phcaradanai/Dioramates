# Native capture C

App: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\final`
Mode: detail-460x430 (460x430 continuous detail clip + milestones)
Started: 2026-12-12T11:29:53.176Z
Ended: 2026-12-12T11:32:58.186Z (scenario complete)

## State gates (from counters/samples; visual is separate)

Scenario C: **FAIL** (detail-state)

| Gate | State |
|---|---|
| snowfall | PASS |
| accumulation | PASS |
| footprints | PASS |
| refillWhileSnowing | PASS |
| persistenceAfterStop | PASS |
| shake | FAIL |
| powder | PASS |
| vegetationRelease | PASS |

State gates are computed from counters/samples, separately from visual judgement. Visual remains provisional.

## Controls

Weather, season, fixed hour and camera overrides are controls; they are not autonomous events.

| t | kind | note | value |
|---|---|---|---|
| 0 | setup | fixed tier/hour/initial camera; isolation for consistent lighting; not autonomous | {"value":{"tier":"medium","hour":10.5,"season":"summer","weather":"clear","camera":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}}} |
| 1.01 | weather | weather/season/fixed-hour control; not autonomous | {"weather":"clear","intensity":1,"season":"winter","hour":10.5} |
| 3.1 | weather | weather control; not autonomous | {"weather":"snow","intensity":0.95} |
| 62.05 | weather | weather control; not autonomous | {"weather":"clear","intensity":1} |
| 138.01 | weather | warm/season control; not autonomous; after snow persistence | {"weather":"clear","intensity":1,"season":"spring","hour":12} |

## Isolation and crops

- Hour is fixed and the clock paused for lighting consistency; this is an isolation control, not gameplay.
- capture() -> renderer-only PNG (world crop); isolation for surface inspection. The _window.png is the full captured desktop window.

## Milestones

| # | t (s) | label | weather | surface counts | events | creature | file |
|---|---|---|---|---|---|---|---|
| 1 | 1.02 | winter-clear | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | \final\causal\C\milestones\m01_1.0s_winter-clear_world.png |
| 2 | 4.72 | snow-cover | snow rain 0.00 snow 0.81 dry 1 | wet 0 puddle 0 snow 44 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0.0347 shake false | \final\causal\C\milestones\m02_4.7s_snow-cover_world.png |
| 3 | 4.93 | creature-snow | snow rain 0.00 snow 0.84 dry 1 | wet 0 puddle 0 snow 54 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0.0414 shake false | \final\causal\C\milestones\m03_4.9s_creature-snow_world.png |
| 4 | 11.12 | creature-in-snow | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 94 leaf 3 | rain 0/water 0, step 1, land 0, splash 0, displaced 0 | wet 0 snow 0.2479 shake false | \final\causal\C\milestones\m04_11.1s_creature-in-snow_world.png |
| 5 | 11.66 | creature-powder | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 94 leaf 3 | rain 0/water 0, step 3, land 1, splash 0, displaced 0 | wet 0 snow 0.1274 shake false | \final\causal\C\milestones\m05_11.7s_creature-powder_world.png |
| 6 | 11.81 | snow-footprints | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 94 leaf 3 | rain 0/water 0, step 4, land 1, splash 0, displaced 0 | wet 0 snow 0.0835 shake false | \final\causal\C\milestones\m06_11.8s_snow-footprints_world.png |
| 7 | 12.11 | snowfall | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 95 leaf 3 | rain 0/water 0, step 5, land 1, splash 0, displaced 0 | wet 0 snow 0 shake false | \final\causal\C\milestones\m07_12.1s_snowfall_world.png |
| 8 | 19.95 | vegetation-snow-release | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 97 leaf 3 | rain 0/water 0, step 13, land 6, splash 0, displaced 0 | wet 0 snow 0.0311 shake false | \final\causal\C\milestones\m08_19.9s_vegetation-snow-release_world.png |
| 9 | 45.1 | refill-while-snowing | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 100 leaf 7 | rain 0/water 0, step 31, land 14, splash 0, displaced 4 | wet 0 snow 0 shake false | \final\causal\C\milestones\m09_45.1s_refill-while-snowing_world.png |
| 10 | 62.05 | snow-stop | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 100 leaf 13 | rain 0/water 0, step 55, land 21, splash 0, displaced 4 | wet 0 snow 0 shake false | \final\causal\C\milestones\m10_62.1s_snow-stop_world.png |
| 11 | 82.02 | persistence-20s | drying rain 0.00 snow 0.00 dry 0.814 | wet 0 puddle 0 snow 100 leaf 9 | rain 0/water 0, step 77, land 30, splash 0, displaced 5 | wet 0 snow 0 shake false | \final\causal\C\milestones\m11_82.0s_persistence-20s_world.png |
| 12 | 122.02 | recovery-60s | drying rain 0.00 snow 0.00 dry 0.37 | wet 0 puddle 0 snow 101 leaf 15 | rain 0/water 0, step 104, land 42, splash 0, displaced 13 | wet 0.0082 snow 0 shake false | \final\causal\C\milestones\m12_122.0s_recovery-60s_world.png |
| 13 | 138.01 | warm-melt-start | drying rain 0.00 snow 0.00 dry 0.192 | wet 0 puddle 0 snow 101 leaf 11 | rain 0/water 0, step 119, land 49, splash 0, displaced 16 | wet 0.0028 snow 0 shake false | \final\causal\C\milestones\m13_138.0s_warm-melt-start_world.png |
| 14 | 153.05 | warm-melt-15 | drying rain 0.00 snow 0.00 dry 0.024 | wet 1 puddle 0 snow 95 leaf 14 | rain 0/water 0, step 142, land 59, splash 0, displaced 24 | wet 0 snow 0 shake false | \final\causal\C\milestones\m14_153.1s_warm-melt-15_world.png |
| 15 | 168.05 | warm-melt-30 | clear rain 0.00 snow 0.00 dry 0 | wet 63 puddle 0 snow 85 leaf 11 | rain 0/water 0, step 151, land 67, splash 0, displaced 28 | wet 0 snow 0 shake false | \final\causal\C\milestones\m15_168.0s_warm-melt-30_world.png |

## Clip

```json
{
 "path": "C:\\Users\\phcar\\Projects\\performance-idle\\Dioramates\\reports\\p03\\final\\native\\final\\causal\\C\\c-native.mp4",
 "bytes": 24304838,
 "duration": "00:02:40.33",
 "video": {
  "codec": "h264 (Constrained Baseline) (avc1 / 0x31637661)",
  "pixfmt": "yuvj420p(pc",
  "size": null
 },
 "framesIn": 4984,
 "framesOut": 4810,
 "ffmpegProbe": [
  "  Duration: 00:02:40.33, start: 0.000000, bitrate: 1212 kb/s\r",
  "  Stream #0:0[0x1](und): Video: h264 (Constrained Baseline) (avc1 / 0x31637661), yuvj420p(pc, bt470bg/unknown/unknown, progressive), 460x430 [SAR 1:1 DAR 46:43], 1211 kb/s, 30 fps, 30 tbr, 15360 tbn (default)\r"
 ]
}
```

## Errors

none recorded by the harness
