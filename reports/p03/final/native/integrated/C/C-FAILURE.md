# C failure evidence - shake did not happen

The corrected run still **FAILs C on `shake`**; every other C gate passes (snowfall, accumulation, footprints, refill while snowing, persistence after stop, powder, vegetation release). The picture and the telemetry agree: a visible snow coat forms, the creature walks through it and leaves prints, but it never shakes.

- Maximum coat: snow **0.4734** (head 0.2604, back 0.2130), wet 0.0094; max mass 0.4734 at t=44.89s.
- Shake threshold `content/environment.json.creatureWeather.shakeThreshold` = **0.55**; the coat stays **0.0766** below it, and `CreatureWeatherSystem.shakes` = 0, `maxShakeRequest` = 0.
- The creature was actually moving through the snowfall: speed range **0.004..1.440** m/s (mean 0.428), **1.93 m** from start, range 3.53 m; 4 samples had snow>0.12 while speed>powderSpeed(0.45) and 76 had snow>0.12 while still.
- Powder counter reached 4 puffs. Source `src/world/creatureWeatherSystem.ts:208-216`: `powderCarry` accumulates only while snow>0.12 and speed>0.45 and resets to 0 in the else branch; the observed coat crosses that band, so the carry is repeatedly lost before a 0.4 s puff. This matches the lead's suspected bug and is reported, not hidden or compensated.
- Vegetation telemetry: {"released": 38, "detached": 79, "bumped": 2, "groundSnow": 0.7147236588100587}; snow releases heard 38 (milestone `vegetation-snow-release` captured at 19.9 s).
- Refill is real: cell 840, mark 0.3168, later [{'t': 45.1, 'snow': 1, 'snowing': True}, {'t': 55.1, 'snow': 1, 'snowing': True}] while still snowing; persistence {'snowNow': 1, 'snowAtMark': 0.3168, 'afterSnowfallStopped': True}.

No pose, path, plant contact or weather was forced. The initial run summary is preserved in sibling `C-initial/INITIAL-RUN.md`; its raw PNG/clip were overwritten by the retry's output cleanup before they could be preserved (noted there).

## Retry change

Only the capture harness: `initBases()` now retries until `creatureWeather.counters` exists and takes the baseline from the first real sample. Previously it froze `available:false` when the first timeline tick preceded the first sample, so `checkCreatureWeather()` never fired. No runtime/gameplay/schema file was changed.
