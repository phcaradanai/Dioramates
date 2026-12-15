# Native capture C

App: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\integrated-rec`
Mode: primary-460 (matched 460x430 primary milestones; no continuous clip)
Started: 2026-12-12T10:50:25.986Z
Ended: 2026-12-12T10:52:45.754Z (scenario complete)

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

These are matched visual milestones. State gates from this run are diagnostic; acceptance state gates come from the 920 detail runs.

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
| 1.01 | weather | primary weather/season control; not autonomous | {"weather":"clear","intensity":1,"season":"winter","hour":10.5} |
| 3.04 | weather | primary weather/season control; not autonomous | {"weather":"snow","intensity":0.95} |
| 12.1 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 30.03 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 45.08 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 56.03 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 62.09 | weather | primary weather/season control; not autonomous | {"weather":"clear","intensity":1} |
| 70.09 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 82.11 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 122.1 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |

## Isolation and crops

- Hour is fixed and the clock paused for lighting consistency; this is an isolation control, not gameplay.
- capture() -> renderer-only PNG (world crop); isolation for surface inspection. The _window.png is the full captured desktop window.

## Milestones

| # | t (s) | label | weather | surface counts | events | creature | file |
|---|---|---|---|---|---|---|---|
| 1 | 12.1 | snowfall | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 95 leaf 4 | rain 0/water 0, step 4, land 1, splash 0, displaced 0 | wet 0 snow 0 shake false | \integrated-460\C\milestones\m01_12.1s_snowfall_world.png |
| 2 | 30.03 | snow-cover | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 99 leaf 7 | rain 0/water 0, step 21, land 12, splash 0, displaced 0 | wet 0.0013 snow 0.1524 shake false | \integrated-460\C\milestones\m02_30.0s_snow-cover_world.png |
| 3 | 45.08 | snow-footprints | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 100 leaf 11 | rain 0/water 0, step 60, land 21, splash 0, displaced 4 | wet 0.001 snow 0 shake false | \integrated-460\C\milestones\m03_45.1s_snow-footprints_world.png |
| 4 | 56.03 | snow-while-falling | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 100 leaf 7 | rain 0/water 0, step 61, land 23, splash 0, displaced 4 | wet 0.0046 snow 0.4038 shake false | \integrated-460\C\milestones\m04_56.0s_snow-while-falling_world.png |
| 5 | 70.09 | snow-stop | drying rain 0.00 snow 0.00 dry 0.944 | wet 0 puddle 0 snow 100 leaf 12 | rain 0/water 0, step 63, land 26, splash 0, displaced 4 | wet 0.0031 snow 0.2552 shake false | \integrated-460\C\milestones\m05_70.1s_snow-stop_world.png |
| 6 | 82.11 | persistence-20s | drying rain 0.00 snow 0.00 dry 0.81 | wet 0 puddle 0 snow 100 leaf 14 | rain 0/water 0, step 89, land 40, splash 0, displaced 15 | wet 0.0052 snow 0 shake false | \integrated-460\C\milestones\m06_82.1s_persistence-20s_world.png |
| 7 | 122.1 | recovery-60s | drying rain 0.00 snow 0.00 dry 0.366 | wet 0 puddle 0 snow 102 leaf 12 | rain 0/water 0, step 131, land 54, splash 0, displaced 21 | wet 0 snow 0 shake false | \integrated-460\C\milestones\m07_122.1s_recovery-60s_world.png |

## Clip

no continuous clip (primary/milestone-only or no recording requested)

## Errors

none recorded by the harness
