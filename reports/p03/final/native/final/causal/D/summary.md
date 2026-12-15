# Native capture D

App: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\final`
Mode: detail-460x430 (460x430 continuous detail clip + milestones)
Started: 2026-12-12T11:33:06.492Z
Ended: 2026-12-12T11:34:31.514Z (scenario complete)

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
| 1.03 | weather | weather/season/fixed-hour control; not autonomous | {"weather":"clear","intensity":1,"season":"autumn","hour":10.5} |

## Isolation and crops

- Hour is fixed and the clock paused for lighting consistency; this is an isolation control, not gameplay.
- capture() -> renderer-only PNG (world crop); isolation for surface inspection. The _window.png is the full captured desktop window.

## Milestones

| # | t (s) | label | weather | surface counts | events | creature | file |
|---|---|---|---|---|---|---|---|
| 1 | 1.03 | autumn-clear | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | \final\causal\D\milestones\m01_1.0s_autumn-clear_world.png |
| 2 | 4.11 | autumn-gust | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | \final\causal\D\milestones\m02_4.1s_autumn-gust_world.png |
| 3 | 8.03 | litter | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 4 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | \final\causal\D\milestones\m03_8.0s_litter_world.png |
| 4 | 11.66 | physical-land | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 5 | rain 0/water 0, step 5, land 2, splash 0, displaced 0 | wet 0 snow 0 shake false | \final\causal\D\milestones\m04_11.7s_physical-land_world.png |
| 5 | 20.89 | floating-leaves | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 5 | rain 0/water 0, step 16, land 5, splash 0, displaced 0 | wet 0 snow 0 shake false | \final\causal\D\milestones\m05_20.9s_floating-leaves_world.png |
| 6 | 32.05 | scatter | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 7 | rain 0/water 0, step 34, land 9, splash 0, displaced 2 | wet 0 snow 0 shake false | \final\causal\D\milestones\m06_32.0s_scatter_world.png |
| 7 | 35.02 | accumulation | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 8 | rain 0/water 0, step 35, land 10, splash 0, displaced 3 | wet 0 snow 0 shake false | \final\causal\D\milestones\m07_35.0s_accumulation_world.png |

## Clip

```json
{
 "path": "C:\\Users\\phcar\\Projects\\performance-idle\\Dioramates\\reports\\p03\\final\\native\\final\\causal\\D\\d-native.mp4",
 "bytes": 7270281,
 "duration": "00:01:12.73",
 "video": {
  "codec": "h264 (Constrained Baseline) (avc1 / 0x31637661)",
  "pixfmt": "yuvj420p(pc",
  "size": null
 },
 "framesIn": 2922,
 "framesOut": 2182,
 "ffmpegProbe": [
  "  Duration: 00:01:12.73, start: 0.000000, bitrate: 799 kb/s\r",
  "  Stream #0:0[0x1](und): Video: h264 (Constrained Baseline) (avc1 / 0x31637661), yuvj420p(pc, bt470bg/unknown/unknown, progressive), 460x430 [SAR 1:1 DAR 46:43], 798 kb/s, 30 fps, 30 tbr, 15360 tbn (default)\r"
 ]
}
```

## Errors

none recorded by the harness
