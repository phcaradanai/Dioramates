# Native capture A

App: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\integrated-rec`
Mode: detail-920 (920x860 continuous detail clip + milestones)
Started: 2026-12-12T10:27:23.278Z
Ended: 2026-12-12T10:27:40.158Z (scenario complete)

## State gates (from counters/samples; visual is separate)

Scenario A: **PASS** (detail-state)

| Gate | State |
|---|---|
| gust | PASS |
| autonomousWalk | PASS |
| trail | PASS |
| grassBend | PASS |

State gates are computed from counters/samples, separately from visual judgement. Visual remains provisional.

## Controls

Weather, season, fixed hour and camera overrides are controls; they are not autonomous events.

| t | kind | note | value |
|---|---|---|---|
| 0 | setup | fixed tier/hour/initial camera; isolation for consistent lighting; not autonomous | {"value":{"tier":"medium","hour":10.5,"season":"summer","weather":"clear","camera":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}}} |

## Isolation and crops

- Hour is fixed and the clock paused for lighting consistency; this is an isolation control, not gameplay.
- capture() -> renderer-only PNG (world crop); isolation for surface inspection. The _window.png is the full captured desktop window.

## Milestones

| # | t (s) | label | weather | surface counts | events | creature | file |
|---|---|---|---|---|---|---|---|
| 1 | 2.61 | calm | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | \integrated\A\milestones\m01_2.6s_calm_world.png |
| 2 | 4.66 | gust | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | \integrated\A\milestones\m02_4.7s_gust_world.png |
| 3 | 11.01 | walk-start | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 1 | rain 0/water 0, step 0, land 1, splash 0, displaced 0 | wet 0 snow 0 shake false | \integrated\A\milestones\m03_11.0s_walk-start_world.png |
| 4 | 12.18 | walk-trail | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 1 | rain 0/water 0, step 5, land 3, splash 0, displaced 0 | wet 0 snow 0 shake false | \integrated\A\milestones\m04_12.2s_walk-trail_world.png |
| 5 | 12.42 | grass-bend | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 1 | rain 0/water 0, step 6, land 3, splash 0, displaced 0 | wet 0 snow 0 shake false | \integrated\A\milestones\m05_12.4s_grass-bend_world.png |

## Clip

```json
{
 "path": "C:\\Users\\phcar\\Projects\\performance-idle\\Dioramates\\reports\\p03\\final\\native\\integrated\\A\\a-native.mp4",
 "bytes": 3245342,
 "duration": "00:00:12.07",
 "video": {
  "codec": "h264 (Constrained Baseline) (avc1 / 0x31637661)",
  "pixfmt": "yuvj420p(pc",
  "size": null
 },
 "framesIn": 735,
 "framesOut": 362,
 "ffmpegProbe": [
  "  Duration: 00:00:12.07, start: 0.000000, bitrate: 2151 kb/s\r",
  "  Stream #0:0[0x1](und): Video: h264 (Constrained Baseline) (avc1 / 0x31637661), yuvj420p(pc, bt470bg/unknown/unknown, progressive), 920x860 [SAR 1:1 DAR 46:43], 2150 kb/s, 30 fps, 30 tbr, 15360 tbn (default)\r"
 ]
}
```

## Errors

none recorded by the harness
