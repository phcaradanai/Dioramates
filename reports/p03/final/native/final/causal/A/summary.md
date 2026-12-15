# Native capture A

App: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\final`
Mode: detail-460x430 (460x430 continuous detail clip + milestones)
Started: 2026-12-12T11:26:45.068Z
Ended: 2026-12-12T11:27:06.159Z (scenario complete)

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
| 16.18 | control | camera framing toward the exit flank; not autonomous | {"camera":{"yaw":45,"pitch":33,"zoom":1.7,"snap":true}} |

## Isolation and crops

- Hour is fixed and the clock paused for lighting consistency; this is an isolation control, not gameplay.
- capture() -> renderer-only PNG (world crop); isolation for surface inspection. The _window.png is the full captured desktop window.

## Milestones

| # | t (s) | label | weather | surface counts | events | creature | file |
|---|---|---|---|---|---|---|---|
| 1 | 2.51 | calm | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | \final\causal\A\milestones\m01_2.5s_calm_world.png |
| 2 | 4.22 | gust | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | \final\causal\A\milestones\m02_4.2s_gust_world.png |
| 3 | 11.32 | walk-start | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 4 | rain 0/water 0, step 2, land 3, splash 0, displaced 0 | wet 0 snow 0 shake false | \final\causal\A\milestones\m03_11.3s_walk-start_world.png |
| 4 | 12.47 | walk-trail | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 4 | rain 0/water 0, step 8, land 5, splash 0, displaced 0 | wet 0 snow 0 shake false | \final\causal\A\milestones\m04_12.5s_walk-trail_world.png |
| 5 | 12.63 | grass-bend | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 4 | rain 0/water 0, step 9, land 5, splash 0, displaced 0 | wet 0 snow 0 shake false | \final\causal\A\milestones\m05_12.6s_grass-bend_world.png |
| 6 | 16.18 | walk-exit-hold | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 4 | rain 0/water 0, step 19, land 10, splash 0, displaced 0 | wet 0 snow 0 shake false | \final\causal\A\milestones\m06_16.2s_walk-exit-hold_world.png |

## Clip

```json
{
 "path": "C:\\Users\\phcar\\Projects\\performance-idle\\Dioramates\\reports\\p03\\final\\native\\final\\causal\\A\\a-native.mp4",
 "bytes": 1576942,
 "duration": "00:00:14.93",
 "video": {
  "codec": "h264 (Constrained Baseline) (avc1 / 0x31637661)",
  "pixfmt": "yuvj420p(pc",
  "size": null
 },
 "framesIn": 992,
 "framesOut": 448,
 "ffmpegProbe": [
  "  Duration: 00:00:14.93, start: 0.000000, bitrate: 844 kb/s\r",
  "  Stream #0:0[0x1](und): Video: h264 (Constrained Baseline) (avc1 / 0x31637661), yuvj420p(pc, bt470bg/unknown/unknown, progressive), 460x430 [SAR 1:1 DAR 46:43], 843 kb/s, 30 fps, 30 tbr, 15360 tbn (default)\r"
 ]
}
```

## Errors

none recorded by the harness
