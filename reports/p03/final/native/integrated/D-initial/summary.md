# Native capture D

App: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\integrated-rec`
Mode: detail-920 (920x860 continuous detail clip + milestones)
Started: 2026-12-12T10:38:10.359Z
Ended: 2026-12-12T10:39:34.926Z (scenario complete)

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
| 1.02 | weather | weather/season/fixed-hour control; not autonomous | {"weather":"clear","intensity":1,"season":"autumn","hour":10.5} |

## Isolation and crops

- Hour is fixed and the clock paused for lighting consistency; this is an isolation control, not gameplay.
- capture() -> renderer-only PNG (world crop); isolation for surface inspection. The _window.png is the full captured desktop window.

## Milestones

| # | t (s) | label | weather | surface counts | events | creature | file |
|---|---|---|---|---|---|---|---|
| 1 | 0.52 | floating-leaves | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | \integrated\D\milestones\m01_0.5s_floating-leaves_world.png |
| 2 | 1.02 | autumn-clear | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | \integrated\D\milestones\m02_1.0s_autumn-clear_world.png |
| 3 | 4.42 | autumn-gust | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | \integrated\D\milestones\m03_4.4s_autumn-gust_world.png |
| 4 | 8.04 | litter | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 2 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | \integrated\D\milestones\m04_8.0s_litter_world.png |
| 5 | 31.72 | physical-land | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 6 | rain 0/water 0, step 6, land 1, splash 0, displaced 0 | wet 0 snow 0 shake false | \integrated\D\milestones\m05_31.7s_physical-land_world.png |
| 6 | 35.05 | accumulation | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 6 | rain 0/water 0, step 15, land 2, splash 0, displaced 0 | wet 0 snow 0 shake false | \integrated\D\milestones\m06_35.1s_accumulation_world.png |
| 7 | 55.17 | scatter | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 10 | rain 0/water 0, step 25, land 7, splash 0, displaced 2 | wet 0 snow 0 shake false | \integrated\D\milestones\m07_55.2s_scatter_world.png |

## Clip

```json
{
 "path": "C:\\Users\\phcar\\Projects\\performance-idle\\Dioramates\\reports\\p03\\final\\native\\integrated\\D\\d-native.mp4",
 "bytes": 20331911,
 "duration": "00:01:12.23",
 "video": {
  "codec": "h264 (Constrained Baseline) (avc1 / 0x31637661)",
  "pixfmt": "yuvj420p(pc",
  "size": null
 },
 "framesIn": 3519,
 "framesOut": 2167,
 "ffmpegProbe": [
  "  Duration: 00:01:12.23, start: 0.000000, bitrate: 2251 kb/s\r",
  "  Stream #0:0[0x1](und): Video: h264 (Constrained Baseline) (avc1 / 0x31637661), yuvj420p(pc, bt470bg/unknown/unknown, progressive), 920x860 [SAR 1:1 DAR 46:43], 2250 kb/s, 30 fps, 30 tbr, 15360 tbn (default)\r"
 ]
}
```

## Errors

none recorded by the harness
