# Native capture E

App: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\integrated-rec`
Mode: detail-920 (920x860 continuous detail clip + milestones)
Started: 2026-12-12T10:44:12.796Z
Ended: 2026-12-12T10:46:30.274Z (scenario complete)

## State gates (from counters/samples; visual is separate)

Scenario E: **PASS** (detail-state)

| Gate | State |
|---|---|
| rainOnSurfaces | PASS |
| snowOnSurfaces | PASS |
| cameraRotate | PASS |
| cameraZoom | PASS |

State gates are computed from counters/samples, separately from visual judgement. Visual remains provisional.

## Controls

Weather, season, fixed hour and camera overrides are controls; they are not autonomous events.

| t | kind | note | value |
|---|---|---|---|
| 0 | setup | fixed tier/hour/initial camera; isolation for consistent lighting; not autonomous | {"value":{"tier":"medium","hour":10.5,"season":"summer","weather":"clear","camera":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}}} |
| 1.08 | weather | weather/season/fixed-hour control; not autonomous | {"weather":"rain","intensity":0.7,"season":"summer","hour":10.5} |
| 1.07 | camera-sweep | scripted camera sweep control; not autonomous | {"value":"rain: yaw 45->405, zoom 1->2.2->0.7"} |
| 65.12 | weather | weather/season control; not autonomous | {"weather":"snow","intensity":0.95,"season":"winter"} |
| 65.11 | camera-sweep | scripted camera sweep control; not autonomous | {"value":"snow: yaw 45->405, zoom 1->2.4->0.7"} |

## Isolation and crops

- Hour is fixed and the clock paused for lighting consistency; this is an isolation control, not gameplay.
- capture() -> renderer-only PNG (world crop); isolation for surface inspection. The _window.png is the full captured desktop window.

## Milestones

| # | t (s) | label | weather | surface counts | events | creature | file |
|---|---|---|---|---|---|---|---|
| 1 | 1.09 | rain-yaw-045 | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | \integrated\E\milestones\m01_1.1s_rain-yaw-045_world.png |
| 2 | 7.59 | rain-yaw-135 | rain rain 0.70 snow 0.00 dry 1 | wet 72 puddle 0 snow 0 leaf 1 | rain 0/water 75, step 2, land 2, splash 0, displaced 0 | wet 0.2275 snow 0 shake false | \integrated\E\milestones\m02_7.6s_rain-yaw-135_world.png |
| 3 | 12.85 | creature-shake | rain rain 0.70 snow 0.00 dry 1 | wet 82 puddle 23 snow 0 leaf 2 | rain 0/water 132, step 2, land 2, splash 0, displaced 0 | wet 0.5516 snow 0 shake true | \integrated\E\milestones\m03_12.8s_creature-shake_world.png |
| 4 | 15.02 | rain-yaw-225 | rain rain 0.70 snow 0.00 dry 1 | wet 82 puddle 25 snow 0 leaf 2 | rain 0/water 161, step 2, land 2, splash 0, displaced 0 | wet 0.6415 snow 0 shake false | \integrated\E\milestones\m04_15.0s_rain-yaw-225_world.png |
| 5 | 15.47 | rain-yaw-180 | rain rain 0.70 snow 0.00 dry 1 | wet 82 puddle 29 snow 0 leaf 2 | rain 0/water 164, step 2, land 2, splash 0, displaced 0 | wet 0.6737 snow 0 shake false | \integrated\E\milestones\m05_15.5s_rain-yaw-180_world.png |
| 6 | 22.55 | rain-yaw-315 | rain rain 0.70 snow 0.00 dry 1 | wet 83 puddle 31 snow 0 leaf 3 | rain 0/water 250, step 2, land 4, splash 0, displaced 0 | wet 1 snow 0 shake false | \integrated\E\milestones\m06_22.6s_rain-yaw-315_world.png |
| 7 | 44.1 | rain-zoom-in | rain rain 0.70 snow 0.00 dry 1 | wet 84 puddle 36 snow 0 leaf 5 | rain 0/water 506, step 30, land 18, splash 22, displaced 4 | wet 1 snow 0 shake false | \integrated\E\milestones\m07_44.1s_rain-zoom-in_world.png |
| 8 | 59.02 | rain-zoom-out | rain rain 0.70 snow 0.00 dry 1 | wet 84 puddle 36 snow 0 leaf 7 | rain 0/water 680, step 50, land 28, splash 48, displaced 4 | wet 1 snow 0 shake false | \integrated\E\milestones\m08_59.0s_rain-zoom-out_world.png |
| 9 | 65.12 | snow-yaw-045 | rain rain 0.70 snow 0.00 dry 1 | wet 85 puddle 36 snow 0 leaf 9 | rain 0/water 760, step 64, land 31, splash 62, displaced 4 | wet 0.9814 snow 0 shake true | \integrated\E\milestones\m09_65.1s_snow-yaw-045_world.png |
| 10 | 72.52 | snow-yaw-135 | snow rain 0.00 snow 0.95 dry 1 | wet 85 puddle 36 snow 94 leaf 3 | rain 0/water 766, step 78, land 35, splash 70, displaced 7 | wet 0.9718 snow 0.0486 shake false | \integrated\E\milestones\m10_72.5s_snow-yaw-135_world.png |
| 11 | 80.11 | snow-yaw-225 | snow rain 0.00 snow 0.95 dry 1 | wet 85 puddle 33 snow 97 leaf 13 | rain 0/water 766, step 79, land 35, splash 71, displaced 8 | wet 1 snow 0.1143 shake false | \integrated\E\milestones\m11_80.1s_snow-yaw-225_world.png |
| 12 | 80.33 | snow-yaw-180 | snow rain 0.00 snow 0.95 dry 1 | wet 85 puddle 33 snow 97 leaf 13 | rain 0/water 766, step 79, land 35, splash 71, displaced 8 | wet 1 snow 0.121 shake true | \integrated\E\milestones\m12_80.3s_snow-yaw-180_world.png |
| 13 | 83 | vegetation-snow-release | snow rain 0.00 snow 0.95 dry 1 | wet 85 puddle 32 snow 97 leaf 11 | rain 0/water 766, step 79, land 35, splash 71, displaced 8 | wet 0.9646 snow 0.0543 shake false | \integrated\E\milestones\m13_83.0s_vegetation-snow-release_world.png |
| 14 | 87.63 | snow-yaw-315 | snow rain 0.00 snow 0.95 dry 1 | wet 85 puddle 32 snow 97 leaf 13 | rain 0/water 766, step 88, land 37, splash 71, displaced 8 | wet 0.8715 snow 0 shake false | \integrated\E\milestones\m14_87.6s_snow-yaw-315_world.png |
| 15 | 94.04 | snow-zoom-in | snow rain 0.00 snow 0.95 dry 1 | wet 85 puddle 32 snow 99 leaf 12 | rain 0/water 766, step 90, land 41, splash 71, displaced 8 | wet 0.7302 snow 0 shake false | \integrated\E\milestones\m15_94.0s_snow-zoom-in_world.png |
| 16 | 109.05 | snow-zoom-out | snow rain 0.00 snow 0.95 dry 1 | wet 85 puddle 26 snow 99 leaf 12 | rain 0/water 766, step 90, land 41, splash 71, displaced 8 | wet 0.479 snow 0 shake false | \integrated\E\milestones\m16_109.0s_snow-zoom-out_world.png |

## Clip

```json
{
 "path": "C:\\Users\\phcar\\Projects\\performance-idle\\Dioramates\\reports\\p03\\final\\native\\integrated\\E\\e-native.mp4",
 "bytes": 138920222,
 "duration": "00:01:52.17",
 "video": {
  "codec": "h264 (Constrained Baseline) (avc1 / 0x31637661)",
  "pixfmt": "yuvj420p(pc",
  "size": null
 },
 "framesIn": 4101,
 "framesOut": 3365,
 "ffmpegProbe": [
  "  Duration: 00:01:52.17, start: 0.000000, bitrate: 9908 kb/s\r",
  "  Stream #0:0[0x1](und): Video: h264 (Constrained Baseline) (avc1 / 0x31637661), yuvj420p(pc, bt470bg/unknown/unknown, progressive), 920x860 [SAR 1:1 DAR 46:43], 9906 kb/s, 30 fps, 30 tbr, 15360 tbn (default)\r"
 ]
}
```

## Errors

none recorded by the harness
