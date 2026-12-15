# Native capture C

App: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\final-rec`
Mode: primary-460 (matched 460x430 primary milestones; no continuous clip)
Started: 2026-12-12T14:47:29.163Z
Ended: 2026-12-12T14:49:48.837Z (scenario complete)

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
| 3.06 | weather | primary weather/season control; not autonomous | {"weather":"snow","intensity":0.95} |
| 12.02 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 30.08 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 45.03 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 56.04 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 62.13 | weather | primary weather/season control; not autonomous | {"weather":"clear","intensity":1} |
| 70.12 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 82.05 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 122.07 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |

## Isolation and crops

- Hour is fixed and the clock paused for lighting consistency; this is an isolation control, not gameplay.
- capture() -> renderer-only PNG (world crop); isolation for surface inspection. The _window.png is the full captured desktop window.

## Milestones

| # | t (s) | label | weather | surface counts | events | creature | file |
|---|---|---|---|---|---|---|---|
| 1 | 12.02 | snowfall | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 95 leaf 3 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0.1923 shake false | \primary-C\milestones\m01_12.0s_snowfall_world.png |
| 2 | 30.08 | snow-cover | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 99 leaf 8 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0.1084 shake false | \primary-C\milestones\m02_30.1s_snow-cover_world.png |
| 3 | 45.03 | snow-footprints | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 99 leaf 11 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0.4497 shake false | \primary-C\milestones\m03_45.0s_snow-footprints_world.png |
| 4 | 56.04 | snow-while-falling | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 99 leaf 8 | rain 0/water 0, step 7, land 5, splash 0, displaced 0 | wet 0.0005 snow 0 shake false | \primary-C\milestones\m04_56.0s_snow-while-falling_world.png |
| 5 | 70.12 | snow-stop | drying rain 0.00 snow 0.00 dry 0.944 | wet 0 puddle 0 snow 99 leaf 12 | rain 0/water 0, step 12, land 9, splash 0, displaced 1 | wet 0 snow 0 shake false | \primary-C\milestones\m05_70.1s_snow-stop_world.png |
| 6 | 82.05 | persistence-20s | drying rain 0.00 snow 0.00 dry 0.811 | wet 0 puddle 0 snow 100 leaf 11 | rain 0/water 0, step 28, land 13, splash 0, displaced 6 | wet 0.0005 snow 0 shake false | \primary-C\milestones\m06_82.1s_persistence-20s_world.png |
| 7 | 122.07 | recovery-60s | drying rain 0.00 snow 0.00 dry 0.366 | wet 0 puddle 0 snow 102 leaf 13 | rain 0/water 0, step 57, land 31, splash 0, displaced 14 | wet 0.0099 snow 0 shake false | \primary-C\milestones\m07_122.1s_recovery-60s_world.png |

## Clip

no continuous clip (primary/milestone-only or no recording requested)

## Errors

none recorded by the harness
