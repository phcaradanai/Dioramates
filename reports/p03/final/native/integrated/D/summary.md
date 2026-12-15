# Native capture D

App: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\integrated-rec`
Mode: detail-920 (920x860 continuous detail clip + milestones)
Started: 2026-12-12T10:42:25.301Z
Ended: 2026-12-12T10:43:49.150Z (scenario complete)

## State gates (from counters/samples; visual is separate)

Scenario D: **PASS** (detail-state)

| Gate | State |
|---|---|
| physicalLand | PASS |
| localScatter | PASS |
| floaters | PASS |
| litterAccumulation | PASS |

State gates are computed from counters/samples, separately from visual judgement. Visual remains provisional.

## Controls

Weather, season, fixed hour and camera overrides are controls; they are not autonomous events.

| t | kind | note | value |
|---|---|---|---|
| 0 | setup | fixed tier/hour/initial camera; isolation for consistent lighting; not autonomous | {"value":{"tier":"medium","hour":10.5,"season":"summer","weather":"clear","camera":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}}} |
| 1.05 | weather | weather/season/fixed-hour control; not autonomous | {"weather":"clear","intensity":1,"season":"autumn","hour":10.5} |

## Isolation and crops

- Hour is fixed and the clock paused for lighting consistency; this is an isolation control, not gameplay.
- capture() -> renderer-only PNG (world crop); isolation for surface inspection. The _window.png is the full captured desktop window.

## Milestones

| # | t (s) | label | weather | surface counts | events | creature | file |
|---|---|---|---|---|---|---|---|
| 1 | 1.05 | autumn-clear | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | \integrated\D\milestones\m01_1.0s_autumn-clear_world.png |
| 2 | 4.62 | autumn-gust | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | \integrated\D\milestones\m02_4.6s_autumn-gust_world.png |
| 3 | 8.01 | litter | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 3 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | \integrated\D\milestones\m03_8.0s_litter_world.png |
| 4 | 21.02 | floating-leaves | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 3 | rain 0/water 0, step 6, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | \integrated\D\milestones\m04_21.0s_floating-leaves_world.png |
| 5 | 28.7 | scatter | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 4 | rain 0/water 0, step 7, land 0, splash 0, displaced 1 | wet 0 snow 0 shake false | \integrated\D\milestones\m05_28.7s_scatter_world.png |
| 6 | 29.27 | physical-land | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 4 | rain 0/water 0, step 9, land 1, splash 0, displaced 2 | wet 0 snow 0 shake false | \integrated\D\milestones\m06_29.3s_physical-land_world.png |
| 7 | 35.09 | accumulation | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 9 | rain 0/water 0, step 13, land 3, splash 0, displaced 4 | wet 0 snow 0 shake false | \integrated\D\milestones\m07_35.1s_accumulation_world.png |

## Clip

```json
{
 "path": "C:\\Users\\phcar\\Projects\\performance-idle\\Dioramates\\reports\\p03\\final\\native\\integrated\\D\\d-native.mp4",
 "bytes": 19222703,
 "duration": "00:01:08.07",
 "video": {
  "codec": "h264 (Constrained Baseline) (avc1 / 0x31637661)",
  "pixfmt": "yuvj420p(pc",
  "size": null
 },
 "framesIn": 2857,
 "framesOut": 2042,
 "ffmpegProbe": [
  "  Duration: 00:01:08.07, start: 0.000000, bitrate: 2259 kb/s\r",
  "  Stream #0:0[0x1](und): Video: h264 (Constrained Baseline) (avc1 / 0x31637661), yuvj420p(pc, bt470bg/unknown/unknown, progressive), 920x860 [SAR 1:1 DAR 46:43], 2258 kb/s, 30 fps, 30 tbr, 15360 tbn (default)\r"
 ]
}
```

## Errors

none recorded by the harness
