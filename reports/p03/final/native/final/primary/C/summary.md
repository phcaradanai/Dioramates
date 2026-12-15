# Native capture C

App: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\final`
Mode: primary-460 (matched 460x430 primary milestones; no continuous clip)
Started: 2026-12-12T11:20:11.395Z
Ended: 2026-12-12T11:22:31.063Z (scenario complete)

## Primary matching

Base camera: `{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}`

Fixed anchors (same on baseline and integrated):

| Label | Camera anchor |
|---|---|
| snowfall | yaw 45 pitch 33 zoom 1 |
| snow-cover | yaw 45 pitch 33 zoom 1 |
| snow-footprints | yaw 45 pitch 33 zoom 1 |
| snow-while-falling | yaw 45 pitch 33 zoom 1 |
| snow-stop | yaw 45 pitch 33 zoom 1 |
| persistence-20s | yaw 45 pitch 33 zoom 1 |
| recovery-60s | yaw 45 pitch 33 zoom 1 |

These are matched visual milestones. State gates from this run are diagnostic; acceptance state gates come from the continuous detail runs (460 or 920).

## State gates (from counters/samples; visual is separate)

Scenario C: **DIAGNOSTIC** (matched-visual (diagnostic))

| Gate | State |
|---|---|
| snowfall | PASS |
| accumulation | PASS |
| footprints | PASS |
| refillWhileSnowing | FAIL |
| persistenceAfterStop | FAIL |
| shake | FAIL |
| powder | FAIL |
| vegetationRelease | FAIL |

State gates are computed from counters/samples, separately from visual judgement. Visual remains provisional.

## Controls

Weather, season, fixed hour and camera overrides are controls; they are not autonomous events.

| t | kind | note | value |
|---|---|---|---|
| 0 | setup | fixed tier/hour/initial camera; isolation for consistent lighting; not autonomous | {"value":{"tier":"medium","hour":10.5,"season":"summer","weather":"clear","camera":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}}} |
| 1.02 | weather | primary weather/season control; not autonomous | {"weather":"clear","intensity":1,"season":"winter","hour":10.5} |
| 3.04 | weather | primary weather/season control; not autonomous | {"weather":"snow","intensity":0.95} |
| 12.06 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 30.1 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 45.04 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 56.06 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 62 | weather | primary weather/season control; not autonomous | {"weather":"clear","intensity":1} |
| 70.02 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 82.06 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 122.01 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |

## Isolation and crops

- Hour is fixed and the clock paused for lighting consistency; this is an isolation control, not gameplay.
- capture() -> renderer-only PNG (world crop); isolation for surface inspection. The _window.png is the full captured desktop window.

## Milestones

| # | t (s) | label | weather | surface counts | events | creature | file |
|---|---|---|---|---|---|---|---|
| 1 | 12.06 | snowfall | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 95 leaf 2 | rain 0/water 0, step 3, land 0, splash 0, displaced 0 | wet 0 snow 0.1151 shake false | \final\primary\C\milestones\m01_12.1s_snowfall_world.png |
| 2 | 30.1 | snow-cover | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 99 leaf 6 | rain 0/water 0, step 15, land 6, splash 0, displaced 0 | wet 0 snow 0 shake false | \final\primary\C\milestones\m02_30.1s_snow-cover_world.png |
| 3 | 45.04 | snow-footprints | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 99 leaf 7 | rain 0/water 0, step 38, land 19, splash 0, displaced 5 | wet 0.0002 snow 0 shake false | \final\primary\C\milestones\m03_45.0s_snow-footprints_world.png |
| 4 | 56.06 | snow-while-falling | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 99 leaf 8 | rain 0/water 0, step 46, land 22, splash 0, displaced 5 | wet 0.0029 snow 0.3277 shake false | \final\primary\C\milestones\m04_56.1s_snow-while-falling_world.png |
| 5 | 70.02 | snow-stop | drying rain 0.00 snow 0.00 dry 0.943 | wet 0 puddle 0 snow 99 leaf 9 | rain 0/water 0, step 58, land 30, splash 0, displaced 5 | wet 0.0026 snow 0.0169 shake false | \final\primary\C\milestones\m05_70.0s_snow-stop_world.png |
| 6 | 82.06 | persistence-20s | drying rain 0.00 snow 0.00 dry 0.809 | wet 0 puddle 0 snow 100 leaf 11 | rain 0/water 0, step 58, land 30, splash 0, displaced 5 | wet 0.0049 snow 0.0169 shake false | \final\primary\C\milestones\m06_82.1s_persistence-20s_world.png |
| 7 | 122.01 | recovery-60s | drying rain 0.00 snow 0.00 dry 0.366 | wet 0 puddle 0 snow 101 leaf 15 | rain 0/water 0, step 100, land 55, splash 0, displaced 10 | wet 0 snow 0 shake false | \final\primary\C\milestones\m07_122.0s_recovery-60s_world.png |

## Clip

no continuous clip (primary/milestone-only or no recording requested)

## Errors

none recorded by the harness
