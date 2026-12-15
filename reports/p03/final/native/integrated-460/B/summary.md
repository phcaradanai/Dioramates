# Native capture B

App: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\integrated-rec`
Mode: primary-460 (matched 460x430 primary milestones; no continuous clip)
Started: 2026-12-12T10:47:58.803Z
Ended: 2026-12-12T10:50:18.767Z (scenario complete)

## Primary matching

Base camera: `{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}`

Fixed anchors (same on baseline and integrated):

| Label | Camera anchor |
|---|---|
| rain-light | yaw 45 pitch 33 zoom 1 |
| rain-heavy | yaw 45 pitch 33 zoom 1 |
| puddle | yaw 45 pitch 33 zoom 1 |
| rain-stop | yaw 45 pitch 33 zoom 1 |
| dry-15s | yaw 45 pitch 33 zoom 1 |
| dry-75s | yaw 45 pitch 33 zoom 1 |

These are matched visual milestones. State gates from this run are diagnostic; acceptance state gates come from the 920 detail runs.

## State gates (from counters/samples; visual is separate)

Scenario B: **DIAGNOSTIC** (matched-visual (diagnostic))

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
| 1.03 | weather | primary weather/season control; not autonomous | {"weather":"clear","intensity":1,"season":"summer","hour":10.5} |
| 3.06 | weather | primary weather/season control; not autonomous | {"weather":"rain","intensity":0.35} |
| 9.12 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 28.11 | weather | primary weather/season control; not autonomous | {"weather":"rain","intensity":0.95} |
| 34.09 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 45.05 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 55.12 | weather | primary weather/season control; not autonomous | {"weather":"clear","intensity":1} |
| 56.02 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 90.08 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 130.08 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |

## Isolation and crops

- Hour is fixed and the clock paused for lighting consistency; this is an isolation control, not gameplay.
- capture() -> renderer-only PNG (world crop); isolation for surface inspection. The _window.png is the full captured desktop window.

## Milestones

| # | t (s) | label | weather | surface counts | events | creature | file |
|---|---|---|---|---|---|---|---|
| 1 | 9.12 | rain-light | rain rain 0.35 snow 0.00 dry 1 | wet 0 puddle 0 snow 0 leaf 4 | rain 0/water 43, step 0, land 0, splash 0, displaced 0 | wet 0.1088 snow 0 shake false | \integrated-460\B\milestones\m01_9.1s_rain-light_world.png |
| 2 | 34.09 | rain-heavy | rain rain 0.95 snow 0.00 dry 1 | wet 82 puddle 29 snow 0 leaf 9 | rain 0/water 237, step 34, land 13, splash 0, displaced 0 | wet 0.9905 snow 0 shake false | \integrated-460\B\milestones\m02_34.1s_rain-heavy_world.png |
| 3 | 45.05 | puddle | rain rain 0.95 snow 0.00 dry 1 | wet 85 puddle 36 snow 0 leaf 6 | rain 0/water 418, step 35, land 13, splash 0, displaced 0 | wet 1 snow 0 shake false | \integrated-460\B\milestones\m03_45.0s_puddle_world.png |
| 4 | 56.02 | rain-stop | rain rain 0.23 snow 0.00 dry 1 | wet 85 puddle 36 snow 0 leaf 4 | rain 0/water 590, step 46, land 24, splash 16, displaced 1 | wet 1 snow 0 shake false | \integrated-460\B\milestones\m04_56.0s_rain-stop_world.png |
| 5 | 90.08 | dry-15s | drying rain 0.00 snow 0.00 dry 0.644 | wet 70 puddle 3 snow 0 leaf 12 | rain 0/water 591, step 71, land 35, splash 24, displaced 11 | wet 0.4764 snow 0 shake false | \integrated-460\B\milestones\m05_90.1s_dry-15s_world.png |
| 6 | 130.08 | dry-75s | drying rain 0.00 snow 0.00 dry 0.2 | wet 3 puddle 3 snow 0 leaf 15 | rain 0/water 591, step 87, land 44, splash 24, displaced 24 | wet 0 snow 0 shake false | \integrated-460\B\milestones\m06_130.1s_dry-75s_world.png |

## Clip

no continuous clip (primary/milestone-only or no recording requested)

## Errors

none recorded by the harness
