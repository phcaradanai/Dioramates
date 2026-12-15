# Native capture C

App: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\integrated-rec`
Mode: detail-920 (920x860 continuous detail clip + milestones)
Started: 2026-12-12T10:34:55.859Z
Ended: 2026-12-12T10:37:17.779Z (scenario complete)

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
| 3.02 | weather | weather control; not autonomous | {"weather":"snow","intensity":0.95} |
| 62.02 | weather | weather control; not autonomous | {"weather":"clear","intensity":1} |

## Isolation and crops

- Hour is fixed and the clock paused for lighting consistency; this is an isolation control, not gameplay.
- capture() -> renderer-only PNG (world crop); isolation for surface inspection. The _window.png is the full captured desktop window.

## Milestones

| # | t (s) | label | weather | surface counts | events | creature | file |
|---|---|---|---|---|---|---|---|
| 1 | 1.01 | winter-clear | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | \integrated\C\milestones\m01_1.0s_winter-clear_world.png |
| 2 | 4.51 | snow-cover | snow rain 0.00 snow 0.79 dry 1 | wet 0 puddle 0 snow 37 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0.0304 shake false | \integrated\C\milestones\m02_4.5s_snow-cover_world.png |
| 3 | 4.75 | creature-snow | snow rain 0.00 snow 0.83 dry 1 | wet 0 puddle 0 snow 53 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0.0386 shake false | \integrated\C\milestones\m03_4.8s_creature-snow_world.png |
| 4 | 11.07 | creature-in-snow | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 94 leaf 3 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0.2636 shake false | \integrated\C\milestones\m04_11.1s_creature-in-snow_world.png |
| 5 | 11.68 | creature-powder | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 94 leaf 3 | rain 0/water 0, step 4, land 1, splash 0, displaced 0 | wet 0 snow 0.1412 shake false | \integrated\C\milestones\m05_11.7s_creature-powder_world.png |
| 6 | 11.94 | snow-footprints | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 95 leaf 3 | rain 0/water 0, step 4, land 1, splash 0, displaced 0 | wet 0 snow 0.0677 shake false | \integrated\C\milestones\m06_11.9s_snow-footprints_world.png |
| 7 | 12.33 | snowfall | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 95 leaf 3 | rain 0/water 0, step 5, land 1, splash 0, displaced 0 | wet 0 snow 0.001 shake false | \integrated\C\milestones\m07_12.3s_snowfall_world.png |
| 8 | 19.85 | vegetation-snow-release | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 97 leaf 2 | rain 0/water 0, step 10, land 8, splash 0, displaced 0 | wet 0 snow 0.0339 shake false | \integrated\C\milestones\m08_19.9s_vegetation-snow-release_world.png |
| 9 | 45.13 | refill-while-snowing | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 100 leaf 9 | rain 0/water 0, step 25, land 13, splash 0, displaced 2 | wet 0 snow 0.4535 shake false | \integrated\C\milestones\m09_45.1s_refill-while-snowing_world.png |
| 10 | 62.03 | snow-stop | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 100 leaf 10 | rain 0/water 0, step 42, land 20, splash 0, displaced 4 | wet 0.0031 snow 0.1759 shake false | \integrated\C\milestones\m10_62.0s_snow-stop_world.png |
| 11 | 82.01 | persistence-20s | drying rain 0.00 snow 0.00 dry 0.818 | wet 0 puddle 0 snow 100 leaf 15 | rain 0/water 0, step 42, land 21, splash 0, displaced 4 | wet 0.0088 snow 0.1915 shake false | \integrated\C\milestones\m11_82.0s_persistence-20s_world.png |
| 12 | 122.06 | recovery-60s | drying rain 0.00 snow 0.00 dry 0.373 | wet 0 puddle 0 snow 101 leaf 12 | rain 0/water 0, step 83, land 52, splash 0, displaced 6 | wet 0 snow 0 shake false | \integrated\C\milestones\m12_122.1s_recovery-60s_world.png |

## Clip

```json
{
 "path": "C:\\Users\\phcar\\Projects\\performance-idle\\Dioramates\\reports\\p03\\final\\native\\integrated\\C\\c-native.mp4",
 "bytes": 51887225,
 "duration": "00:02:03.63",
 "video": {
  "codec": "h264 (Constrained Baseline) (avc1 / 0x31637661)",
  "pixfmt": "yuvj420p(pc",
  "size": null
 },
 "framesIn": 5591,
 "framesOut": 3709,
 "ffmpegProbe": [
  "  Duration: 00:02:03.63, start: 0.000000, bitrate: 3357 kb/s\r",
  "  Stream #0:0[0x1](und): Video: h264 (Constrained Baseline) (avc1 / 0x31637661), yuvj420p(pc, bt470bg/unknown/unknown, progressive), 920x860 [SAR 1:1 DAR 46:43], 3356 kb/s, 30 fps, 30 tbr, 15360 tbn (default)\r"
 ]
}
```

## Errors

none recorded by the harness
