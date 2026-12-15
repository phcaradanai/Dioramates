# Native capture A

App: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\final`
Mode: primary-460 (matched 460x430 primary milestones; no continuous clip)
Started: 2026-12-12T11:16:56.667Z
Ended: 2026-12-12T11:17:37.366Z (scenario complete)

## Primary matching

Base camera: `{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}`

Fixed anchors (same on baseline and integrated):

| Label | Camera anchor |
|---|---|
| calm | yaw 45 pitch 33 zoom 1 |
| walk | yaw 45 pitch 33 zoom 1 |
| gust-trail | yaw 45 pitch 33 zoom 1 |
| accumulation | yaw 45 pitch 33 zoom 1 |

These are matched visual milestones. State gates from this run are diagnostic; acceptance state gates come from the continuous detail runs (460 or 920).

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
| 3.04 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 10.1 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 20.04 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 32 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |

## Isolation and crops

- Hour is fixed and the clock paused for lighting consistency; this is an isolation control, not gameplay.
- capture() -> renderer-only PNG (world crop); isolation for surface inspection. The _window.png is the full captured desktop window.

## Milestones

| # | t (s) | label | weather | surface counts | events | creature | file |
|---|---|---|---|---|---|---|---|
| 1 | 3.04 | calm | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | \final\primary\A\milestones\m01_3.0s_calm_world.png |
| 2 | 10.1 | walk | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 4 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | \final\primary\A\milestones\m02_10.1s_walk_world.png |
| 3 | 20.04 | gust-trail | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 3 | rain 0/water 0, step 14, land 5, splash 0, displaced 0 | wet 0 snow 0 shake false | \final\primary\A\milestones\m03_20.0s_gust-trail_world.png |
| 4 | 32 | accumulation | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 8 | rain 0/water 0, step 27, land 10, splash 0, displaced 0 | wet 0 snow 0 shake false | \final\primary\A\milestones\m04_32.0s_accumulation_world.png |

## Clip

no continuous clip (primary/milestone-only or no recording requested)

## Errors

none recorded by the harness
