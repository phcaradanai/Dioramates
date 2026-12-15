# Native capture C

App: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\final-rec`
Mode: detail-920x860 (920x860 continuous detail clip + milestones)
Started: 2026-12-12T14:50:32.358Z
Ended: 2026-12-12T14:52:55.329Z (scenario complete)

## State gates (from counters/samples; visual is separate)

Scenario C: **PASS** (detail-state)

| Gate | State |
|---|---|
| snowfall | PASS |
| accumulation | PASS |
| footprints | PASS |
| refillWhileSnowing | PASS |
| persistenceAfterStop | PASS |
| shake | PASS |
| powder | PASS |
| vegetationRelease | PASS |

State gates are computed from counters/samples, separately from visual judgement. Visual remains provisional.

## Controls

Weather, season, fixed hour and camera overrides are controls; they are not autonomous events.

| t | kind | note | value |
|---|---|---|---|
| 0 | setup | fixed tier/hour/initial camera; isolation for consistent lighting; not autonomous | {"value":{"tier":"medium","hour":10.5,"season":"summer","weather":"clear","camera":{"framing":"diorama","yaw":45,"pitch":33,"zoom":1}}} |
| 1 | weather | weather/season/fixed-hour control; not autonomous | {"weather":"clear","intensity":1,"season":"winter","hour":10.5} |
| 3.1 | weather | weather control; not autonomous | {"weather":"snow","intensity":0.95} |
| 62.08 | weather | weather control; not autonomous | {"weather":"clear","intensity":1} |

## Isolation and crops

- Hour is fixed and the clock paused for lighting consistency; this is an isolation control, not gameplay.
- capture() -> renderer-only PNG (world crop); isolation for surface inspection. The _window.png is the full captured desktop window.

## Milestones

| # | t (s) | label | weather | surface counts | events | creature | file |
|---|---|---|---|---|---|---|---|
| 1 | 1 | winter-clear | clear rain 0.00 snow 0.00 dry 0 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0 shake false | \detail-C\milestones\m01_1.0s_winter-clear_world.png |
| 2 | 4.28 | snow-cover | snow rain 0.00 snow 0.72 dry 1 | wet 0 puddle 0 snow 0 leaf 0 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0.0128 shake false | \detail-C\milestones\m02_4.3s_snow-cover_world.png |
| 3 | 5.42 | creature-snow | snow rain 0.00 snow 0.89 dry 1 | wet 0 puddle 0 snow 82 leaf 1 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0.035 shake false | \detail-C\milestones\m03_5.4s_creature-snow_world.png |
| 4 | 12.13 | snowfall | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 95 leaf 5 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0.1874 shake false | \detail-C\milestones\m04_12.1s_snowfall_world.png |
| 5 | 19.96 | vegetation-snow-release | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 97 leaf 4 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0.3661 shake false | \detail-C\milestones\m05_20.0s_vegetation-snow-release_world.png |
| 6 | 28.27 | creature-shake | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 99 leaf 3 | rain 0/water 0, step 0, land 0, splash 0, displaced 0 | wet 0 snow 0.4767 shake true | \detail-C\milestones\m06_28.3s_creature-shake_world.png |
| 7 | 54.7 | creature-in-snow | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 99 leaf 8 | rain 0/water 0, step 0, land 2, splash 0, displaced 0 | wet 0.0001 snow 0.1591 shake false | \detail-C\milestones\m07_54.7s_creature-in-snow_world.png |
| 8 | 55.3 | creature-powder | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 99 leaf 8 | rain 0/water 0, step 2, land 3, splash 0, displaced 0 | wet 0.0002 snow 0.098 shake false | \detail-C\milestones\m08_55.3s_creature-powder_world.png |
| 9 | 55.57 | snow-footprints | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 99 leaf 8 | rain 0/water 0, step 3, land 3, splash 0, displaced 0 | wet 0.0003 snow 0.0597 shake false | \detail-C\milestones\m09_55.6s_snow-footprints_world.png |
| 10 | 55.89 | refill-while-snowing | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 99 leaf 7 | rain 0/water 0, step 5, land 3, splash 0, displaced 0 | wet 0.0004 snow 0.0182 shake false | \detail-C\milestones\m10_55.9s_refill-while-snowing_world.png |
| 11 | 62.08 | snow-stop | snow rain 0.00 snow 0.95 dry 1 | wet 0 puddle 0 snow 99 leaf 11 | rain 0/water 0, step 7, land 4, splash 0, displaced 2 | wet 0 snow 0.088 shake false | \detail-C\milestones\m11_62.1s_snow-stop_world.png |
| 12 | 82.02 | persistence-20s | drying rain 0.00 snow 0.00 dry 0.814 | wet 0 puddle 0 snow 100 leaf 15 | rain 0/water 0, step 42, land 15, splash 0, displaced 9 | wet 0.0043 snow 0 shake false | \detail-C\milestones\m12_82.0s_persistence-20s_world.png |
| 13 | 122.04 | recovery-60s | drying rain 0.00 snow 0.00 dry 0.369 | wet 0 puddle 0 snow 101 leaf 16 | rain 0/water 0, step 64, land 26, splash 0, displaced 9 | wet 0.0121 snow 0 shake false | \detail-C\milestones\m13_122.0s_recovery-60s_world.png |

## Clip

no continuous clip (primary/milestone-only or no recording requested)

## Errors

none recorded by the harness
