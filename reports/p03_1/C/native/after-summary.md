# Native capture C

App: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03_1\C\app-after`
Mode: primary-460 (matched 460x430 primary milestones; no continuous clip)
Started: 2026-12-12T14:26:58.940Z
Ended: 2026-12-12T14:29:19.651Z (scenario complete)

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
| 1.01 | weather | primary weather/season control; not autonomous | {"weather":"clear","intensity":1,"season":"winter","hour":10.5} |
| 3.08 | weather | primary weather/season control; not autonomous | {"weather":"snow","intensity":0.95} |
| 12.03 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 30.06 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 45.04 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 56.04 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 62.1 | weather | primary weather/season control; not autonomous | {"weather":"clear","intensity":1} |
| 70.02 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 82.08 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 122.11 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |

## Isolation and crops

- Hour is fixed and the clock paused for lighting consistency; this is an isolation control, not gameplay.
- capture() -> renderer-only PNG (world crop); isolation for surface inspection. The _window.png is the full captured desktop window.

## Milestones

| # | t (s) | label | weather | surface counts | events | creature | file |
|---|---|---|---|---|---|---|---|
| 1 | 12.03 | snowfall | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 95 leaf 2 | rain 0/water 0, step 5, land 2, splash 0, displaced 0 | wet 0 snow 0.0029 shake false | undefined |
| 2 | 30.06 | snow-cover | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 100 leaf 8 | rain 0/water 0, step 14, land 9, splash 0, displaced 0 | wet 0 snow 0.1872 shake false | undefined |
| 3 | 45.04 | snow-footprints | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 100 leaf 11 | rain 0/water 0, step 18, land 13, splash 0, displaced 0 | wet 0 snow 0.3793 shake false | undefined |
| 4 | 56.04 | snow-while-falling | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 100 leaf 6 | rain 0/water 0, step 24, land 15, splash 0, displaced 3 | wet 0.0019 snow 0.341 shake false | undefined |
| 5 | 70.02 | snow-stop | drying rain 0.00 snow 0.00 dry 0.944 | wet 0 puddle 0 snow 100 leaf 10 | rain 0/water 0, step 51, land 20, splash 0, displaced 4 | wet 0.0019 snow 0 shake false | undefined |
| 6 | 82.08 | persistence-20s | drying rain 0.00 snow 0.00 dry 0.81 | wet 0 puddle 0 snow 100 leaf 14 | rain 0/water 0, step 52, land 20, splash 0, displaced 4 | wet 0.0042 snow 0 shake false | undefined |
| 7 | 122.11 | recovery-60s | drying rain 0.00 snow 0.00 dry 0.365 | wet 0 puddle 0 snow 102 leaf 11 | rain 0/water 0, step 102, land 44, splash 0, displaced 14 | wet 0.0122 snow 0 shake false | undefined |

## Clip

no continuous clip (primary/milestone-only or no recording requested)

## Errors

none recorded by the harness
