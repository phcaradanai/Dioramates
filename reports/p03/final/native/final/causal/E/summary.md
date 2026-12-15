# Native capture E

App: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\final`
Mode: detail-460x430 (460x430 continuous detail clip + milestones)
Started: 2026-12-12T11:34:39.948Z
Ended: 2026-12-12T11:36:57.014Z (scenario complete)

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
| 1.07 | weather | weather/season/fixed-hour control; not autonomous | {"weather":"rain","intensity":0.7,"season":"summer","hour":10.5} |
| 1.06 | camera-sweep | scripted camera sweep control; not autonomous | {"value":"rain: yaw 45->405, zoom 1->2.2->0.7"} |
| 65.04 | weather | weather/season control; not autonomous | {"weather":"snow","intensity":0.95,"season":"winter"} |
| 65.04 | camera-sweep | scripted camera sweep control; not autonomous | {"value":"snow: yaw 45->405, zoom 1->2.4->0.7"} |

## Isolation and crops

- Hour is fixed and the clock paused for lighting consistency; this is an isolation control, not gameplay.
- capture() -> renderer-only PNG (world crop); isolation for surface inspection. The _window.png is the full captured desktop window.

## Milestones

| # | t (s) | label | weather | surface counts | events | creature | file |
|---|---|---|---|---|---|---|---|
| 1 | 1.07 | rain-yaw-045 | clear rain 0.01 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | \final\causal\E\milestones\m01_1.1s_rain-yaw-045_world.png |
| 2 | 7.54 | rain-yaw-135 | rain rain 0.70 snow 0.00 dry 1 | wet 72 puddle 0 snow 0 leaf 1 | rain 0/water 75, step 2, land 3, splash 0, displaced 0 | wet 0.2266 snow 0 shake false | \final\causal\E\milestones\m02_7.5s_rain-yaw-135_world.png |
| 3 | 12.87 | creature-shake | rain rain 0.70 snow 0.00 dry 1 | wet 82 puddle 23 snow 0 leaf 4 | rain 0/water 134, step 2, land 3, splash 0, displaced 0 | wet 0.5562 snow 0 shake true | \final\causal\E\milestones\m03_12.9s_creature-shake_world.png |
| 4 | 15.05 | rain-yaw-225 | rain rain 0.70 snow 0.00 dry 1 | wet 82 puddle 25 snow 0 leaf 4 | rain 0/water 161, step 2, land 3, splash 0, displaced 0 | wet 0.6473 snow 0 shake false | \final\causal\E\milestones\m04_15.0s_rain-yaw-225_world.png |
| 5 | 15.29 | rain-yaw-180 | rain rain 0.70 snow 0.00 dry 1 | wet 82 puddle 29 snow 0 leaf 4 | rain 0/water 163, step 2, land 3, splash 0, displaced 0 | wet 0.664 snow 0 shake false | \final\causal\E\milestones\m05_15.3s_rain-yaw-180_world.png |
| 6 | 22.59 | rain-yaw-315 | rain rain 0.70 snow 0.00 dry 1 | wet 83 puddle 31 snow 0 leaf 4 | rain 0/water 252, step 8, land 3, splash 6, displaced 0 | wet 1 snow 0 shake false | \final\causal\E\milestones\m06_22.6s_rain-yaw-315_world.png |
| 7 | 44.07 | rain-zoom-in | rain rain 0.70 snow 0.00 dry 1 | wet 84 puddle 36 snow 0 leaf 6 | rain 0/water 511, step 27, land 15, splash 25, displaced 4 | wet 1 snow 0 shake false | \final\causal\E\milestones\m07_44.1s_rain-zoom-in_world.png |
| 8 | 59.09 | rain-zoom-out | rain rain 0.70 snow 0.00 dry 1 | wet 84 puddle 36 snow 0 leaf 10 | rain 0/water 684, step 39, land 21, splash 41, displaced 9 | wet 1 snow 0 shake false | \final\causal\E\milestones\m08_59.1s_rain-zoom-out_world.png |
| 9 | 65.05 | snow-yaw-045 | rain rain 0.70 snow 0.00 dry 1 | wet 85 puddle 36 snow 0 leaf 12 | rain 0/water 764, step 40, land 25, splash 45, displaced 9 | wet 0.9829 snow 0 shake true | \final\causal\E\milestones\m09_65.0s_snow-yaw-045_world.png |
| 10 | 72.59 | snow-yaw-135 | snow rain 0.00 snow 0.95 dry 1 | wet 84 puddle 36 snow 94 leaf 10 | rain 0/water 771, step 53, land 32, splash 52, displaced 11 | wet 0.9521 snow 0.0347 shake false | \final\causal\E\milestones\m10_72.6s_snow-yaw-135_world.png |
| 11 | 80.04 | snow-yaw-225 | snow rain 0.00 snow 0.95 dry 1 | wet 84 puddle 33 snow 97 leaf 9 | rain 0/water 771, step 53, land 32, splash 52, displaced 11 | wet 1 snow 0.106 shake false | \final\causal\E\milestones\m11_80.0s_snow-yaw-225_world.png |
| 12 | 80.2 | snow-yaw-180 | snow rain 0.00 snow 0.95 dry 1 | wet 84 puddle 33 snow 97 leaf 9 | rain 0/water 771, step 53, land 32, splash 52, displaced 11 | wet 1 snow 0.1109 shake false | \final\causal\E\milestones\m12_80.2s_snow-yaw-180_world.png |
| 13 | 83.13 | vegetation-snow-release | snow rain 0.00 snow 0.95 dry 1 | wet 84 puddle 32 snow 97 leaf 8 | rain 0/water 771, step 53, land 32, splash 52, displaced 11 | wet 0.9555 snow 0.0495 shake false | \final\causal\E\milestones\m13_83.1s_vegetation-snow-release_world.png |
| 14 | 87.56 | snow-yaw-315 | snow rain 0.00 snow 0.95 dry 1 | wet 84 puddle 32 snow 97 leaf 10 | rain 0/water 771, step 57, land 32, splash 52, displaced 11 | wet 0.929 snow 0.0013 shake false | \final\causal\E\milestones\m14_87.6s_snow-yaw-315_world.png |
| 15 | 94.03 | snow-zoom-in | snow rain 0.00 snow 0.95 dry 1 | wet 84 puddle 32 snow 99 leaf 9 | rain 0/water 771, step 78, land 41, splash 52, displaced 11 | wet 0.9896 snow 0.0407 shake false | \final\causal\E\milestones\m15_94.0s_snow-zoom-in_world.png |
| 16 | 100.61 | creature-powder | snow rain 0.00 snow 0.95 dry 1 | wet 84 puddle 32 snow 99 leaf 10 | rain 0/water 771, step 79, land 41, splash 52, displaced 11 | wet 1 snow 0.0674 shake false | \final\causal\E\milestones\m16_100.6s_creature-powder_world.png |
| 17 | 109.13 | snow-zoom-out | snow rain 0.00 snow 0.95 dry 1 | wet 84 puddle 26 snow 99 leaf 9 | rain 0/water 771, step 79, land 42, splash 52, displaced 11 | wet 0.985 snow 0.0743 shake false | \final\causal\E\milestones\m17_109.1s_snow-zoom-out_world.png |

## Clip

```json
{
 "path": "C:\\Users\\phcar\\Projects\\performance-idle\\Dioramates\\reports\\p03\\final\\native\\final\\causal\\E\\e-native.mp4",
 "bytes": 54852740,
 "duration": "00:01:59.30",
 "video": {
  "codec": "h264 (Constrained Baseline) (avc1 / 0x31637661)",
  "pixfmt": "yuvj420p(pc",
  "size": null
 },
 "framesIn": 4269,
 "framesOut": 3579,
 "ffmpegProbe": [
  "  Duration: 00:01:59.30, start: 0.000000, bitrate: 3678 kb/s\r",
  "  Stream #0:0[0x1](und): Video: h264 (Constrained Baseline) (avc1 / 0x31637661), yuvj420p(pc, bt470bg/unknown/unknown, progressive), 460x430 [SAR 1:1 DAR 46:43], 3677 kb/s, 30 fps, 30 tbr, 15360 tbn (default)\r"
 ]
}
```

## Errors

none recorded by the harness
