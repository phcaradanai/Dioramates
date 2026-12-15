# Native capture A

App: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\integrated-rec`
Mode: primary-460 (matched 460x430 primary milestones; no continuous clip)
Started: 2026-12-12T10:47:10.518Z
Ended: 2026-12-12T10:47:51.479Z (scenario complete)

## Primary matching

Base camera: `{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}`

Fixed anchors (same on baseline and integrated):

| Label | Camera anchor |
|---|---|
| calm | yaw 45 pitch 33 zoom 1 |
| walk | yaw 45 pitch 33 zoom 1 |
| gust-trail | yaw 45 pitch 33 zoom 1 |
| accumulation | yaw 45 pitch 33 zoom 1 |

These are matched visual milestones. State gates from this run are diagnostic; acceptance state gates come from the 920 detail runs.

## State gates (from counters/samples; visual is separate)

Scenario A: **DIAGNOSTIC** (matched-visual (diagnostic))

| Gate | State |
|---|---|
| gust | PASS |
| autonomousWalk | FAIL |
| trail | FAIL |
| grassBend | PASS |

State gates are computed from counters/samples, separately from visual judgement. Visual remains provisional.

## Controls

Weather, season, fixed hour and camera overrides are controls; they are not autonomous events.

| t | kind | note | value |
|---|---|---|---|
| 0 | setup | fixed tier/hour/initial camera; isolation for consistent lighting; not autonomous | {"value":{"tier":"medium","hour":10.5,"season":"summer","weather":"clear","camera":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}}} |
| 3.03 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 10.09 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 20.03 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 32.12 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |

## Isolation and crops

- Hour is fixed and the clock paused for lighting consistency; this is an isolation control, not gameplay.
- capture() -> renderer-only PNG (world crop); isolation for surface inspection. The _window.png is the full captured desktop window.

## Milestones

| # | t (s) | label | weather | surface counts | events | creature | file |
|---|---|---|---|---|---|---|---|
| 1 | 3.03 | calm | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | \integrated-460\A\milestones\m01_3.0s_calm_world.png |
| 2 | 10.09 | walk | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 4 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | \integrated-460\A\milestones\m02_10.1s_walk_world.png |
| 3 | 20.03 | gust-trail | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 4 | rain 0/water 0, step 16, land 8, splash 0, displaced 0 | wet 0 snow 0 shake false | \integrated-460\A\milestones\m03_20.0s_gust-trail_world.png |
| 4 | 32.12 | accumulation | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 7 | rain 0/water 0, step 30, land 13, splash 0, displaced 0 | wet 0 snow 0 shake false | \integrated-460\A\milestones\m04_32.1s_accumulation_world.png |

## Clip

no continuous clip (primary/milestone-only or no recording requested)

## Errors

none recorded by the harness
