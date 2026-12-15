# Native capture B

App: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\final`
Mode: detail-920x860 (920x860 continuous detail clip + milestones)
Started: 2026-12-12T13:29:02.679Z
Ended: 2026-12-12T13:31:17.453Z (scenario complete)

## State gates (from counters/samples; visual is separate)

Scenario B: **FAIL** (detail-state)

| Gate | State |
|---|---|
| rainLight | PASS |
| rainHeavy | PASS |
| puddle | PASS |
| pondRipples | PASS |
| creatureContact | FAIL |
| drying | FAIL |

State gates are computed from counters/samples, separately from visual judgement. Visual remains provisional.

## Controls

Weather, season, fixed hour and camera overrides are controls; they are not autonomous events.

| t | kind | note | value |
|---|---|---|---|
| 0 | setup | fixed tier/hour/initial camera; isolation for consistent lighting; not autonomous | {"value":{"tier":"medium","hour":10.5,"season":"summer","weather":"clear","camera":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}}} |
| 1 | weather | weather/season/fixed-hour control; not autonomous | {"weather":"clear","intensity":1,"season":"summer","hour":10.5} |
| 3.12 | weather | weather control; not autonomous; light rain | {"weather":"rain","intensity":0.35} |
| 28.13 | weather | weather control; not autonomous; heavy rain held until contact | {"weather":"rain","intensity":0.95} |
| 51.91 | weather | adaptive weather control after the contact and four seconds of autonomous muddy exits; not autonomous | {"weather":"clear","intensity":1} |

## Isolation and crops

- Hour is fixed and the clock paused for lighting consistency; this is an isolation control, not gameplay.
- capture() -> renderer-only PNG (world crop); isolation for surface inspection. The _window.png is the full captured desktop window.

## Milestones

| # | t (s) | label | weather | surface counts | events | creature | file |
|---|---|---|---|---|---|---|---|
| 1 | 1.01 | clear-start | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | undefined |
| 2 | 4.16 | pond-ripples | rain rain 0.25 snow 0.00 dry 1 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 3, step 0, land 0, splash 0, displaced 0 | wet 0.0087 snow 0 shake false | undefined |
| 3 | 9.05 | rain-light | rain rain 0.35 snow 0.00 dry 1 | wet 0 puddle 0 snow 0 leaf 3 | rain 0/water 42, step 0, land 0, splash 0, displaced 0 | wet 0.0999 snow 0 shake false | undefined |
| 4 | 29.65 | creature-shake | rain rain 0.85 snow 0.00 dry 1 | wet 63 puddle 0 snow 0 leaf 7 | rain 0/water 164, step 24, land 6, splash 0, displaced 0 | wet 0.5653 snow 0 shake true | undefined |
| 5 | 34.07 | rain-heavy | rain rain 0.95 snow 0.00 dry 1 | wet 82 puddle 0 snow 0 leaf 9 | rain 0/water 227, step 30, land 6, splash 0, displaced 0 | wet 0.8204 snow 0 shake false | undefined |
| 6 | 37.96 | puddle | rain rain 0.95 snow 0.00 dry 1 | wet 83 puddle 7 snow 0 leaf 7 | rain 0/water 298, step 30, land 6, splash 0, displaced 0 | wet 1 snow 0 shake false | undefined |
| 7 | 47.52 | puddled-contact | rain rain 0.95 snow 0.00 dry 1 | wet 85 puddle 29 snow 0 leaf 6 | rain 0/water 446, step 35, land 9, splash 3, displaced 4 | wet 1 snow 0 shake false | undefined |
| 8 | 49.59 | muddy-exit-2 | rain rain 0.95 snow 0.00 dry 1 | wet 85 puddle 29 snow 0 leaf 4 | rain 0/water 488, step 41, land 14, splash 14, displaced 4 | wet 1 snow 0 shake true | undefined |
| 9 | 51.63 | muddy-exit-4 | rain rain 0.95 snow 0.00 dry 1 | wet 84 puddle 29 snow 0 leaf 5 | rain 0/water 523, step 41, land 14, splash 14, displaced 4 | wet 1 snow 0 shake false | undefined |
| 10 | 51.92 | rain-stop-after-contact | rain rain 0.95 snow 0.00 dry 1 | wet 84 puddle 29 snow 0 leaf 4 | rain 0/water 527, step 41, land 14, splash 14, displaced 4 | wet 1 snow 0 shake false | undefined |
| 11 | 66.75 | dry-15s | drying rain 0.00 snow 0.00 dry 0.871 | wet 82 puddle 20 snow 0 leaf 7 | rain 0/water 537, step 55, land 20, splash 25, displaced 4 | wet 0.9312 snow 0 shake false | undefined |
| 12 | 96.71 | dry-45s | drying rain 0.00 snow 0.00 dry 0.538 | wet 3 puddle 0 snow 0 leaf 8 | rain 0/water 537, step 94, land 40, splash 33, displaced 13 | wet 0.6174 snow 0 shake false | undefined |
| 13 | 126.65 | dry-75s | drying rain 0.00 snow 0.00 dry 0.206 | wet 0 puddle 0 snow 0 leaf 16 | rain 0/water 537, step 123, land 55, splash 33, displaced 31 | wet 0.1462 snow 0 shake false | undefined |

## Clip

```json
{
 "path": "C:\\Users\\phcar\\Projects\\performance-idle\\Dioramates\\reports\\p03_1\\B\\after-adaptive\\b-native.mp4",
 "bytes": 72805041,
 "duration": "00:01:56.60",
 "video": {
  "codec": "h264 (Constrained Baseline) (avc1 / 0x31637661)",
  "pixfmt": "yuvj420p(pc",
  "size": null
 },
 "framesIn": 4220,
 "framesOut": 3498,
 "ffmpegProbe": [
  "  Duration: 00:01:56.60, start: 0.000000, bitrate: 4995 kb/s\r",
  "  Stream #0:0[0x1](und): Video: h264 (Constrained Baseline) (avc1 / 0x31637661), yuvj420p(pc, bt470bg/unknown/unknown, progressive), 920x860 [SAR 1:1 DAR 46:43], 4994 kb/s, 30 fps, 30 tbr, 15360 tbn (default)\r"
 ]
}
```

## Errors

none recorded by the harness
