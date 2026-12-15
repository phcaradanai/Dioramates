# Native capture B

App: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\final`
Mode: primary-460 (matched 460x430 primary milestones; no continuous clip)
Started: 2026-12-12T13:26:32.416Z
Ended: 2026-12-12T13:28:52.498Z (scenario complete)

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

These are matched visual milestones. State gates from this run are diagnostic; acceptance state gates come from the continuous detail runs (460 or 920).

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
| 3.07 | weather | primary weather/season control; not autonomous | {"weather":"rain","intensity":0.35} |
| 9.12 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 28.01 | weather | primary weather/season control; not autonomous | {"weather":"rain","intensity":0.95} |
| 34.1 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 45.07 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 55.08 | weather | primary weather/season control; not autonomous | {"weather":"clear","intensity":1} |
| 56.1 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 90.06 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 130.1 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |

## Isolation and crops

- Hour is fixed and the clock paused for lighting consistency; this is an isolation control, not gameplay.
- capture() -> renderer-only PNG (world crop); isolation for surface inspection. The _window.png is the full captured desktop window.

## Milestones

| # | t (s) | label | weather | surface counts | events | creature | file |
|---|---|---|---|---|---|---|---|
| 1 | 9.12 | rain-light | rain rain 0.35 snow 0.00 dry 1 | wet 0 puddle 0 snow 0 leaf 3 | rain 0/water 43, step 0, land 0, splash 0, displaced 0 | wet 0.1082 snow 0 shake false | undefined |
| 2 | 34.1 | rain-heavy | rain rain 0.95 snow 0.00 dry 1 | wet 82 puddle 0 snow 0 leaf 4 | rain 0/water 237, step 34, land 17, splash 0, displaced 7 | wet 0.6423 snow 0 shake false | undefined |
| 3 | 45.07 | puddle | rain rain 0.95 snow 0.00 dry 1 | wet 83 puddle 24 snow 0 leaf 7 | rain 0/water 418, step 34, land 17, splash 0, displaced 7 | wet 0.8503 snow 0 shake false | undefined |
| 4 | 56.1 | rain-stop | rain rain 0.19 snow 0.00 dry 1 | wet 84 puddle 29 snow 0 leaf 7 | rain 0/water 588, step 44, land 20, splash 0, displaced 12 | wet 0.6458 snow 0 shake false | undefined |
| 5 | 90.06 | dry-15s | drying rain 0.00 snow 0.00 dry 0.644 | wet 8 puddle 3 snow 0 leaf 14 | rain 0/water 591, step 58, land 31, splash 0, displaced 30 | wet 0.0965 snow 0 shake false | undefined |
| 6 | 130.1 | dry-75s | drying rain 0.00 snow 0.00 dry 0.199 | wet 0 puddle 0 snow 0 leaf 16 | rain 0/water 591, step 127, land 63, splash 4, displaced 54 | wet 0.0982 snow 0 shake false | undefined |

## Clip

no continuous clip (primary/milestone-only or no recording requested)

## Errors

none recorded by the harness
