# C initial capture (preserved summary; raw PNG/clip overwritten by the retry)

The first C detail run ended with `FAIL`:
```
snowfall true, accumulation true, footprints true, refillWhileSnowing true,
persistenceAfterStop true, shake false, powder false, vegetationRelease false
```
The failure was real at the product level (no shake/powder/vegetation milestone) **and** the harness had a bug:
`initBases()` froze `available:false` when the first timeline tick arrived before the first sample, so
`checkCreatureWeather()` never ran and could not take the shake/powder/vegetation milestones. The retry fixes
only that gate baseline; it does not force pose, movement, plant contact or weather.

Maximum coat load in the first run: `agent.weather.snow = 0.4553` (head 0.2398, back 0.2155), no
`shakeRequest`, `CreatureWeatherSystem.shakes = 0`, `powders = 1` (footstep powder, not shake), `snowHeard = 19`.
Refill probe at cell 812: 0.2321 at the mark, 1.0 at 45 s and 55 s while still snowing; persistence at 82 s = 1.0.
The raw `m*.png`, `c-native.mp4` and contact sheets from this first run were removed by the retry's output
cleanup before they could be copied; this summary and `console.log` are the preserved provenance. The corrected
run is the sibling `C` directory (see `events.json`, `C-TELEMETRY.json`).
