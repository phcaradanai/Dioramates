# Native capture E

App: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\final-rec`
Mode: primary-460 (matched 460x430 primary milestones; no continuous clip)
Started: 2026-12-12T15:43:43.419Z
Ended: 2026-12-12T15:45:59.796Z (scenario complete)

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
| 1.05 | weather | primary weather/season control; not autonomous | {"weather":"rain","intensity":0.7,"season":"summer","hour":10.5} |
| 1.06 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 10.11 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":135,"pitch":33,"zoom":1}} |
| 20.12 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":225,"pitch":33,"zoom":1}} |
| 30.01 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":315,"pitch":33,"zoom":1}} |
| 44.03 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":405,"pitch":33,"zoom":2.2}} |
| 59.07 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":405,"pitch":33,"zoom":0.7}} |
| 65.02 | weather | primary weather/season control; not autonomous | {"weather":"snow","intensity":0.95,"season":"winter"} |
| 65.03 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 76.02 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":135,"pitch":33,"zoom":1}} |
| 86.06 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":225,"pitch":33,"zoom":1}} |
| 96.09 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":315,"pitch":33,"zoom":1}} |
| 105.06 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":405,"pitch":33,"zoom":2.2}} |
| 120.05 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":405,"pitch":33,"zoom":0.7}} |

## Isolation and crops

- Hour is fixed and the clock paused for lighting consistency; this is an isolation control, not gameplay.
- capture() -> renderer-only PNG (world crop); isolation for surface inspection. The _window.png is the full captured desktop window.

## Milestones

| # | t (s) | label | weather | surface counts | events | creature | file |
|---|---|---|---|---|---|---|---|
| 1 | 1.06 | rain-yaw-045 | rain rain 0.20 snow 0.00 dry 1 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0.0018 snow 0 shake false | undefined |
| 2 | 10.11 | rain-yaw-135 | rain rain 0.70 snow 0.00 dry 1 | wet 82 puddle 0 snow 0 leaf 9 | rain 0/water 108, step 2, land 1, splash 0, displaced 0 | wet 0.3536 snow 0 shake false | undefined |
| 3 | 20.12 | rain-yaw-225 | rain rain 0.70 snow 0.00 dry 1 | wet 82 puddle 0 snow 0 leaf 8 | rain 0/water 221, step 2, land 1, splash 0, displaced 0 | wet 0.7432 snow 0 shake false | undefined |
| 4 | 30.01 | rain-yaw-315 | rain rain 0.70 snow 0.00 dry 1 | wet 82 puddle 23 snow 0 leaf 17 | rain 0/water 351, step 12, land 6, splash 0, displaced 0 | wet 0.9421 snow 0 shake false | undefined |
| 5 | 44.03 | rain-zoom-in | rain rain 0.70 snow 0.00 dry 1 | wet 84 puddle 29 snow 0 leaf 17 | rain 0/water 509, step 17, land 10, splash 0, displaced 0 | wet 1 snow 0 shake false | undefined |
| 6 | 59.07 | rain-zoom-out | rain rain 0.70 snow 0.00 dry 1 | wet 84 puddle 36 snow 0 leaf 22 | rain 0/water 685, step 41, land 20, splash 3, displaced 14 | wet 0.7214 snow 0 shake false | undefined |
| 7 | 65.03 | snow-yaw-045 | rain rain 0.51 snow 0.26 dry 1 | wet 83 puddle 36 snow 0 leaf 28 | rain 0/water 763, step 44, land 26, splash 8, displaced 14 | wet 1 snow 0 shake false | undefined |
| 8 | 76.02 | snow-yaw-135 | snow rain 0.00 snow 0.95 dry 1 | wet 83 puddle 36 snow 95 leaf 26 | rain 0/water 771, step 44, land 26, splash 9, displaced 14 | wet 1 snow 0.0922 shake false | undefined |
| 9 | 86.06 | snow-yaw-225 | snow rain 0.00 snow 0.95 dry 1 | wet 83 puddle 32 snow 97 leaf 20 | rain 0/water 771, step 44, land 26, splash 9, displaced 14 | wet 1 snow 0.093 shake false | undefined |
| 10 | 96.09 | snow-yaw-315 | snow rain 0.00 snow 0.95 dry 1 | wet 83 puddle 32 snow 99 leaf 17 | rain 0/water 771, step 44, land 26, splash 9, displaced 14 | wet 1 snow 0.093 shake false | undefined |
| 11 | 105.06 | snow-zoom-in | snow rain 0.00 snow 0.95 dry 1 | wet 83 puddle 29 snow 99 leaf 20 | rain 0/water 771, step 44, land 26, splash 9, displaced 14 | wet 0.9948 snow 0.0686 shake false | undefined |
| 12 | 120.05 | snow-zoom-out | snow rain 0.00 snow 0.95 dry 1 | wet 85 puddle 24 snow 99 leaf 25 | rain 0/water 771, step 71, land 40, splash 9, displaced 24 | wet 0.7348 snow 0 shake true | undefined |

## Clip

no continuous clip (primary/milestone-only or no recording requested)

## Errors

none recorded by the harness
