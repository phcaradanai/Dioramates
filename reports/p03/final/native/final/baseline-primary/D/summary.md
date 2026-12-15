# Native capture D

App: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\archived-comparison`
Mode: primary-460 (matched 460x430 primary milestones; no continuous clip)
Started: 2026-12-12T11:12:23.163Z
Ended: 2026-12-12T11:13:47.272Z (scenario complete)

## Primary matching

Base camera: `{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}`

Fixed anchors (same on baseline and integrated):

| Label | Camera anchor |
|---|---|
| litter | yaw 45 pitch 33 zoom 1 |
| autumn-gust | yaw 45 pitch 33 zoom 1 |
| scatter | yaw 45 pitch 33 zoom 1 |
| floating-leaves | yaw 45 pitch 33 zoom 1 |

These are matched visual milestones. State gates from this run are diagnostic; acceptance state gates come from the continuous detail runs (460 or 920).

## State gates (from counters/samples; visual is separate)

Scenario D: **DIAGNOSTIC** (matched-visual (diagnostic))

| Gate | State |
|---|---|
| physicalLand | FAIL |
| localScatter | PASS |
| floaters | PASS |
| litterAccumulation | PASS |

State gates are computed from counters/samples, separately from visual judgement. Visual remains provisional.

## Controls

Weather, season, fixed hour and camera overrides are controls; they are not autonomous events.

| t | kind | note | value |
|---|---|---|---|
| 0 | setup | fixed tier/hour/initial camera; isolation for consistent lighting; not autonomous | {"value":{"tier":"medium","hour":10.5,"season":"summer","weather":"clear","camera":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}}} |
| 1.03 | weather | primary weather/season control; not autonomous | {"weather":"clear","intensity":1,"season":"autumn","hour":10.5} |
| 8.12 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 20.05 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 40.09 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |
| 60.09 | camera | fixed camera anchor for a matched primary milestone; control, not autonomous | {"value":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}} |

## Isolation and crops

- Hour is fixed and the clock paused for lighting consistency; this is an isolation control, not gameplay.
- capture() -> renderer-only PNG (world crop); isolation for surface inspection. The _window.png is the full captured desktop window.

## Milestones

| # | t (s) | label | weather | surface counts | events | creature | file |
|---|---|---|---|---|---|---|---|
| 1 | 8.12 | litter | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | n/a (state absent on this build) | \final\baseline-primary\D\milestones\m01_8.1s_litter_world.png |
| 2 | 20.05 | autumn-gust | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 1 | rain 0/water 0, step 21, land 9, splash 0, displaced 0 | n/a (state absent on this build) | \final\baseline-primary\D\milestones\m02_20.0s_autumn-gust_world.png |
| 3 | 40.09 | scatter | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 3 | rain 0/water 0, step 36, land 18, splash 0, displaced 0 | n/a (state absent on this build) | \final\baseline-primary\D\milestones\m03_40.1s_scatter_world.png |
| 4 | 60.09 | floating-leaves | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 4 | rain 0/water 0, step 52, land 21, splash 0, displaced 0 | n/a (state absent on this build) | \final\baseline-primary\D\milestones\m04_60.1s_floating-leaves_world.png |

## Clip

no continuous clip (primary/milestone-only or no recording requested)

## Errors

none recorded by the harness
