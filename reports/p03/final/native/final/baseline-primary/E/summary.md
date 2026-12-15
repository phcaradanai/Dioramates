# Native capture E

App: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\archived-comparison`
Mode: primary-460 (matched 460x430 primary milestones; no continuous clip)
Started: 2026-12-12T11:13:54.546Z
Ended: 2026-12-12T11:16:10.774Z (scenario complete)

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

These are matched visual milestones. State gates from this run are diagnostic; acceptance state gates come from the continuous detail runs (460 or 920).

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
| 1.02 | weather | primary weather/season control; not autonomous | {"weather":"rain","intensity":0.7,"season":"summer","hour":10.5} |
| 1.02 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 10.12 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":135,"pitch":33,"zoom":1}} |
| 20.12 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":225,"pitch":33,"zoom":1}} |
| 30.03 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":315,"pitch":33,"zoom":1}} |
| 44.1 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":405,"pitch":33,"zoom":2.2}} |
| 59.08 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":405,"pitch":33,"zoom":0.7}} |
| 65.09 | weather | primary weather/season control; not autonomous | {"weather":"snow","intensity":0.95,"season":"winter"} |
| 65.09 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 76.08 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":135,"pitch":33,"zoom":1}} |
| 86.09 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":225,"pitch":33,"zoom":1}} |
| 96.02 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":315,"pitch":33,"zoom":1}} |
| 105.05 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":405,"pitch":33,"zoom":2.2}} |
| 120.08 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":405,"pitch":33,"zoom":0.7}} |

## Isolation and crops

- Hour is fixed and the clock paused for lighting consistency; this is an isolation control, not gameplay.
- capture() -> renderer-only PNG (world crop); isolation for surface inspection. The _window.png is the full captured desktop window.

## Milestones

| # | t (s) | label | weather | surface counts | events | creature | file |
|---|---|---|---|---|---|---|---|
| 1 | 1.02 | rain-yaw-045 | rain rain 0.21 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | n/a (state absent on this build) | \final\baseline-primary\E\milestones\m01_1.0s_rain-yaw-045_world.png |
| 2 | 10.12 | rain-yaw-135 | rain rain 0.70 snow 0.00 dry 0 | wet 82 puddle 0 snow 0 leaf 0 | rain 0/water 107, step 2, land 3, splash 0, displaced 0 | n/a (state absent on this build) | \final\baseline-primary\E\milestones\m02_10.1s_rain-yaw-135_world.png |
| 3 | 20.12 | rain-yaw-225 | rain rain 0.70 snow 0.00 dry 0 | wet 85 puddle 31 snow 0 leaf 0 | rain 0/water 218, step 3, land 3, splash 1, displaced 0 | n/a (state absent on this build) | \final\baseline-primary\E\milestones\m03_20.1s_rain-yaw-225_world.png |
| 4 | 30.03 | rain-yaw-315 | rain rain 0.70 snow 0.00 dry 0 | wet 85 puddle 36 snow 0 leaf 1 | rain 0/water 344, step 13, land 7, splash 15, displaced 0 | n/a (state absent on this build) | \final\baseline-primary\E\milestones\m04_30.0s_rain-yaw-315_world.png |
| 5 | 44.1 | rain-zoom-in | rain rain 0.70 snow 0.00 dry 0 | wet 85 puddle 36 snow 0 leaf 1 | rain 0/water 509, step 28, land 13, splash 21, displaced 0 | n/a (state absent on this build) | \final\baseline-primary\E\milestones\m05_44.1s_rain-zoom-in_world.png |
| 6 | 59.08 | rain-zoom-out | rain rain 0.70 snow 0.00 dry 0 | wet 85 puddle 37 snow 0 leaf 1 | rain 0/water 692, step 34, land 19, splash 31, displaced 0 | n/a (state absent on this build) | \final\baseline-primary\E\milestones\m06_59.1s_rain-zoom-out_world.png |
| 7 | 65.09 | snow-yaw-045 | rain rain 0.49 snow 0.29 dry 0 | wet 85 puddle 38 snow 0 leaf 1 | rain 0/water 764, step 34, land 19, splash 31, displaced 0 | n/a (state absent on this build) | \final\baseline-primary\E\milestones\m07_65.1s_snow-yaw-045_world.png |
| 8 | 76.08 | snow-yaw-135 | snow rain 0.00 snow 0.95 dry 0 | wet 85 puddle 8 snow 95 leaf 1 | rain 0/water 772, step 42, land 23, splash 34, displaced 0 | n/a (state absent on this build) | \final\baseline-primary\E\milestones\m08_76.1s_snow-yaw-135_world.png |
| 9 | 86.09 | snow-yaw-225 | snow rain 0.00 snow 0.95 dry 0 | wet 85 puddle 3 snow 97 leaf 1 | rain 0/water 772, step 42, land 23, splash 34, displaced 0 | n/a (state absent on this build) | \final\baseline-primary\E\milestones\m09_86.1s_snow-yaw-225_world.png |
| 10 | 96.02 | snow-yaw-315 | snow rain 0.00 snow 0.95 dry 0 | wet 85 puddle 3 snow 97 leaf 1 | rain 0/water 772, step 58, land 29, splash 34, displaced 0 | n/a (state absent on this build) | \final\baseline-primary\E\milestones\m10_96.0s_snow-yaw-315_world.png |
| 11 | 105.05 | snow-zoom-in | snow rain 0.00 snow 0.95 dry 0 | wet 86 puddle 0 snow 97 leaf 1 | rain 0/water 772, step 66, land 30, splash 34, displaced 0 | n/a (state absent on this build) | \final\baseline-primary\E\milestones\m11_105.0s_snow-zoom-in_world.png |
| 12 | 120.08 | snow-zoom-out | snow rain 0.00 snow 0.95 dry 0 | wet 84 puddle 0 snow 99 leaf 1 | rain 0/water 772, step 78, land 37, splash 34, displaced 0 | n/a (state absent on this build) | \final\baseline-primary\E\milestones\m12_120.1s_snow-zoom-out_world.png |

## Clip

no continuous clip (primary/milestone-only or no recording requested)

## Errors

none recorded by the harness
