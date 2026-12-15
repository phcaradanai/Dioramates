# Native capture A

App: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\final`
Mode: detail-460x430 (460x430 continuous detail clip + milestones)
Started: 2026-12-12T11:37:18.537Z
Ended: 2026-12-12T11:37:39.993Z (scenario complete)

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
| 1 | 2.6 | calm | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | \final\causal\A-fixed\milestones\m01_2.6s_calm_world.png |
| 2 | 4.58 | gust | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | \final\causal\A-fixed\milestones\m02_4.6s_gust_world.png |
| 3 | 11.29 | walk-start | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 4 | rain 0/water 0, step 1, land 1, splash 0, displaced 0 | wet 0 snow 0 shake false | \final\causal\A-fixed\milestones\m03_11.3s_walk-start_world.png |
| 4 | 12.52 | walk-trail | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 4 | rain 0/water 0, step 4, land 1, splash 0, displaced 0 | wet 0 snow 0 shake false | \final\causal\A-fixed\milestones\m04_12.5s_walk-trail_world.png |
| 5 | 12.67 | grass-bend | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 4 | rain 0/water 0, step 4, land 1, splash 0, displaced 0 | wet 0 snow 0 shake false | \final\causal\A-fixed\milestones\m05_12.7s_grass-bend_world.png |
| 6 | 16.23 | walk-exit-hold | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 4 | rain 0/water 0, step 13, land 6, splash 0, displaced 0 | wet 0 snow 0 shake false | \final\causal\A-fixed\milestones\m06_16.2s_walk-exit-hold_world.png |

## Clip

```json
{
 "path": "C:\\Users\\phcar\\Projects\\performance-idle\\Dioramates\\reports\\p03\\final\\native\\final\\causal\\A-fixed\\a-native.mp4",
 "bytes": 1503530,
 "duration": "00:00:15.37",
 "video": {
  "codec": "h264 (Constrained Baseline) (avc1 / 0x31637661)",
  "pixfmt": "yuvj420p(pc",
  "size": null
 },
 "framesIn": 992,
 "framesOut": 461,
 "ffmpegProbe": [
  "  Duration: 00:00:15.37, start: 0.000000, bitrate: 782 kb/s\r",
  "  Stream #0:0[0x1](und): Video: h264 (Constrained Baseline) (avc1 / 0x31637661), yuvj420p(pc, bt470bg/unknown/unknown, progressive), 460x430 [SAR 1:1 DAR 46:43], 781 kb/s, 30 fps, 30 tbr, 15360 tbn (default)\r"
 ]
}
```

## Errors

none recorded by the harness
