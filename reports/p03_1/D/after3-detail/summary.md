# Native capture D

App: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\final`
Mode: detail-920x860 (920x860 continuous detail clip + milestones)
Started: 2026-12-12T15:38:02.012Z
Ended: 2026-12-12T15:39:25.960Z (scenario complete)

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
| 1 | 1.02 | autumn-clear | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | undefined |
| 2 | 4.18 | autumn-gust | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | undefined |
| 3 | 8.05 | litter | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 8 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | undefined |
| 4 | 12.14 | physical-land | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 9 | rain 0/water 0, step 6, land 1, splash 0, displaced 0 | wet 0 snow 0 shake false | undefined |
| 5 | 26.86 | floating-leaves | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 11 | rain 0/water 0, step 16, land 6, splash 0, displaced 0 | wet 0 snow 0 shake false | undefined |
| 6 | 35.01 | accumulation | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 12 | rain 0/water 0, step 28, land 8, splash 0, displaced 0 | wet 0 snow 0 shake false | undefined |
| 7 | 36.95 | scatter | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 8 | rain 0/water 0, step 36, land 11, splash 0, displaced 1 | wet 0 snow 0 shake false | undefined |

## Clip

```json
{
 "path": "C:\\Users\\phcar\\Projects\\performance-idle\\Dioramates\\reports\\p03_1\\D\\after3-detail\\d-native.mp4",
 "bytes": 45763722,
 "duration": "00:01:15.03",
 "video": {
  "codec": "h264 (Constrained Baseline) (avc1 / 0x31637661)",
  "pixfmt": "yuv420p(tv",
  "size": null
 },
 "framesIn": 2933,
 "framesOut": 2251,
 "ffmpegProbe": [
  "  Duration: 00:01:15.03, start: 0.000000, bitrate: 4879 kb/s\r",
  "  Stream #0:0[0x1](und): Video: h264 (Constrained Baseline) (avc1 / 0x31637661), yuv420p(tv, bt470bg/unknown/unknown, progressive), 920x860 [SAR 1:1 DAR 46:43], 4878 kb/s, 30 fps, 30 tbr, 15360 tbn (default)\r"
 ]
}
```

## Errors

none recorded by the harness
