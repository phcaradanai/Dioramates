# Native capture E

App: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\integrated-rec`
Mode: primary-460 (matched 460x430 primary milestones; no continuous clip)
Started: 2026-12-12T10:54:24.983Z
Ended: 2026-12-12T10:56:41.347Z (scenario complete)

## Primary matching

Base camera: `{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}`

Fixed anchors (same on baseline and integrated):

| Label | Camera anchor |
|---|---|
| rain-yaw-045 | yaw 45 pitch 33 zoom 1 |
| rain-yaw-135 | yaw 135 pitch 33 zoom 1 |
| rain-yaw-225 | yaw 225 pitch 33 zoom 1 |
| rain-yaw-315 | yaw 315 pitch 33 zoom 1 |
| rain-zoom-in | yaw 405 pitch 33 zoom 2.2 |
| rain-zoom-out | yaw 405 pitch 33 zoom 0.7 |
| snow-yaw-045 | yaw 45 pitch 33 zoom 1 |
| snow-yaw-135 | yaw 135 pitch 33 zoom 1 |
| snow-yaw-225 | yaw 225 pitch 33 zoom 1 |
| snow-yaw-315 | yaw 315 pitch 33 zoom 1 |
| snow-zoom-in | yaw 405 pitch 33 zoom 2.2 |
| snow-zoom-out | yaw 405 pitch 33 zoom 0.7 |

These are matched visual milestones. State gates from this run are diagnostic; acceptance state gates come from the 920 detail runs.

## State gates (from counters/samples; visual is separate)

Scenario E: **DIAGNOSTIC** (matched-visual (diagnostic))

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
| 1 | weather | primary weather/season control; not autonomous | {"weather":"rain","intensity":0.7,"season":"summer","hour":10.5} |
| 1 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 10.03 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":135,"pitch":33,"zoom":1}} |
| 20.12 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":225,"pitch":33,"zoom":1}} |
| 30.12 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":315,"pitch":33,"zoom":1}} |
| 44.13 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":405,"pitch":33,"zoom":2.2}} |
| 59.1 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":405,"pitch":33,"zoom":0.7}} |
| 65.1 | weather | primary weather/season control; not autonomous | {"weather":"snow","intensity":0.95,"season":"winter"} |
| 65.1 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 76.05 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":135,"pitch":33,"zoom":1}} |
| 86.01 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":225,"pitch":33,"zoom":1}} |
| 96.03 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":315,"pitch":33,"zoom":1}} |
| 105.1 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":405,"pitch":33,"zoom":2.2}} |
| 120.03 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":405,"pitch":33,"zoom":0.7}} |

## Isolation and crops

- Hour is fixed and the clock paused for lighting consistency; this is an isolation control, not gameplay.
- capture() -> renderer-only PNG (world crop); isolation for surface inspection. The _window.png is the full captured desktop window.

## Milestones

| # | t (s) | label | weather | surface counts | events | creature | file |
|---|---|---|---|---|---|---|---|
| 1 | 1 | rain-yaw-045 | rain rain 0.21 snow 0.00 dry 1 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0.002 snow 0 shake false | \integrated-460\E\milestones\m01_1.0s_rain-yaw-045_world.png |
| 2 | 10.03 | rain-yaw-135 | rain rain 0.70 snow 0.00 dry 1 | wet 82 puddle 0 snow 0 leaf 3 | rain 0/water 108, step 2, land 1, splash 0, displaced 0 | wet 0.3842 snow 0 shake false | \integrated-460\E\milestones\m02_10.0s_rain-yaw-135_world.png |
| 3 | 20.12 | rain-yaw-225 | rain rain 0.70 snow 0.00 dry 1 | wet 83 puddle 29 snow 0 leaf 3 | rain 0/water 220, step 2, land 1, splash 0, displaced 0 | wet 0.9363 snow 0 shake false | \integrated-460\E\milestones\m03_20.1s_rain-yaw-225_world.png |
| 4 | 30.12 | rain-yaw-315 | rain rain 0.70 snow 0.00 dry 1 | wet 83 puddle 36 snow 0 leaf 5 | rain 0/water 353, step 12, land 6, splash 7, displaced 0 | wet 1 snow 0 shake false | \integrated-460\E\milestones\m04_30.1s_rain-yaw-315_world.png |
| 5 | 44.13 | rain-zoom-in | rain rain 0.70 snow 0.00 dry 1 | wet 84 puddle 36 snow 0 leaf 8 | rain 0/water 511, step 14, land 9, splash 7, displaced 0 | wet 0.9826 snow 0 shake false | \integrated-460\E\milestones\m05_44.1s_rain-zoom-in_world.png |
| 6 | 59.1 | rain-zoom-out | rain rain 0.70 snow 0.00 dry 1 | wet 84 puddle 36 snow 0 leaf 8 | rain 0/water 690, step 39, land 18, splash 30, displaced 3 | wet 0.9477 snow 0 shake false | \integrated-460\E\milestones\m06_59.1s_rain-zoom-out_world.png |
| 7 | 65.1 | snow-yaw-045 | rain rain 0.49 snow 0.29 dry 1 | wet 87 puddle 36 snow 0 leaf 8 | rain 0/water 766, step 53, land 21, splash 42, displaced 6 | wet 0.9547 snow 0 shake true | \integrated-460\E\milestones\m07_65.1s_snow-yaw-045_world.png |
| 8 | 76.05 | snow-yaw-135 | snow rain 0.00 snow 0.95 dry 1 | wet 86 puddle 36 snow 95 leaf 13 | rain 0/water 777, step 54, land 24, splash 45, displaced 6 | wet 0.9161 snow 0.0267 shake false | \integrated-460\E\milestones\m08_76.0s_snow-yaw-135_world.png |
| 9 | 86.01 | snow-yaw-225 | snow rain 0.00 snow 0.95 dry 1 | wet 84 puddle 32 snow 97 leaf 10 | rain 0/water 777, step 54, land 24, splash 45, displaced 6 | wet 0.9145 snow 0.0254 shake false | \integrated-460\E\milestones\m09_86.0s_snow-yaw-225_world.png |
| 10 | 96.03 | snow-yaw-315 | snow rain 0.00 snow 0.95 dry 1 | wet 84 puddle 32 snow 99 leaf 9 | rain 0/water 777, step 76, land 35, splash 45, displaced 6 | wet 0.9151 snow 0 shake false | \integrated-460\E\milestones\m10_96.0s_snow-yaw-315_world.png |
| 11 | 105.1 | snow-zoom-in | snow rain 0.00 snow 0.95 dry 1 | wet 85 puddle 29 snow 99 leaf 11 | rain 0/water 777, step 84, land 42, splash 45, displaced 6 | wet 1 snow 0.0855 shake true | \integrated-460\E\milestones\m11_105.1s_snow-zoom-in_world.png |
| 12 | 120.03 | snow-zoom-out | snow rain 0.00 snow 0.95 dry 1 | wet 86 puddle 24 snow 99 leaf 15 | rain 0/water 777, step 94, land 46, splash 45, displaced 6 | wet 1 snow 0.1562 shake false | \integrated-460\E\milestones\m12_120.0s_snow-zoom-out_world.png |

## Clip

no continuous clip (primary/milestone-only or no recording requested)

## Errors

none recorded by the harness
