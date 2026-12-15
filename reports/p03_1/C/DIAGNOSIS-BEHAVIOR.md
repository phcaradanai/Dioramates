# P03.1 Scene C — snow-load behavior: diagnosis

Worker `SceneCSnowBehavior` · 2026-12-12 · branch master (uncommitted, per assignment).
Scope: `src/core/creatureWeather.ts`, `src/world/creatureWeatherSystem.ts`, `src/world/agent.ts`
(shake/contact emit only), `content/creatures/curlet.behavior.json`, `creatureWeather` keys in
`content/environment.json` + `src/core/envSchema.ts`, `src/core/schema.ts` STIMULI enum,
`src/core/envEvents.ts` (snow events). Not reverted: SceneCSnowMat's snow-visual pass
(`surfaceView.ts`, `materials.ts`, `creature.ts`, `fx.ts`, `world.ts shedSnow()`), SceneAGrass's
grass/bend edits.

## Symptom (BEFORE evidence, measured)

`reports/p03/final/native/final/causal/C/events.json` (332 samples, 0.5 s): Curlet's coat peak
snow load **0.4579 at t=44.99 s** against a shake threshold of **0.55** — the threshold is never
crossed, `CreatureWeatherSystem.shakes` stays **0 for the whole 138 s episode**, and no
`creature-shake` milestone exists in the BEFORE run. Everything else in scenario C already
worked (BEFORE gates: footprints true, powder true, vegetation release true, accumulation true).

## Diagnosis replay (validates the cause before fixing)

`reports/tmp/p03_1-c/replay.ts` imports the real `CreatureWeather` and replays the BEFORE sample
schedule (exposure × speed per 0.5 s sample, stepped at dt=1/60):

| replay | peak load | shake requests |
|---|---|---|
| BEFORE knobs, BEFORE schedule | **0.4606 @ t=44.98 s** | 0 |
| BEFORE measured (harness) | 0.4579 @ t=44.99 s | 0 |

0.6 % agreement → the coat model is correct and the replay is a valid counterfactual rig.
Full trace: `reports/tmp/p03_1-c/before-trace.tsv` (t, replay, measured, snowfall×sky, speed).

## Root causes, quantified

1. **Behavior never holds stillness long enough.** Over the BEFORE schedule the agent is slower
   than the 0.34 m/s shed gate only in short bursts; the longest continuous sub-shed-speed window
   is **≈5 s** (typical 1–4 s, brain reactions interrupt every few seconds). Replaying the SAME
   schedule with the new knobs (below) still peaks at only **0.2763** and never shakes:
   content rates alone cannot fix this — the behavior must settle. That is the primary cause.
2. **Accumulation rate vs threshold budget.** `snowRate 0.04` needs 0.55/0.04 ≈ **13.75 s** of
   perfectly still, fully-exposed snowfall (sky 1.0); at sky 0.75 that is 18.3 s. No single
   uninterrupted still window exists in the BEFORE behavior trace. Melt is irrelevant
   (−1.47 °C at snowfall; melt needs > 1 °C).
3. **Shed wiped partial loads instantly.** `snowShed 0.55` clears a 0.55 load in **1–2 s** at
   0.5–0.56 m/s (0.55 × 0.65 × 1 s ≈ 0.36/s), so even banked progress died at the first step.
   "Movement reduces load visibly" was true but over in one blink.
4. **Shake request strength too weak to matter** — dead code path in practice: `min(1, 0.35 + …)`
   topped out at 0.35 for a threshold-mass coat; combined with cause 1 it never fired at all.
5. Shelter dead zone: samples show sky 0.00 for the creature for t≈50–62 s (it parked under the
   canopy) — no exposure at all while snowing. Secondary, but it ate the last accumulation window.

Footprints/melt/vegetation release were **not** causes: grounded-only emission is already enforced
(`emitContacts` early-returns unless `physical.grounded`; `tests/contact.test.ts` passes), and
vegetation release passed in BEFORE.

## Fixes (proven causes only)

| file | change | why this number |
|---|---|---|
| `content/environment.json` + `src/core/envSchema.ts` | `snowRate` 0.04→**0.024** | threshold 0.55 reached in **24.1 s** of full snowfall (0.95) at sky 1.0 / 32.2 s at sky 0.75 (replay) — inside the 32–46 s settle wait below, at any sky ≥ 0.7 |
| same | `snowShed` 0.55→**0.28** | a 0.55 load now sheds in **4.9 s @ 0.5 m/s** (≈11 powder quanta ≈ 1 puff/0.45 s): visibly gradual, not a 1–2 s wipe |
| `src/core/creatureWeather.ts` | shake request `min(1, 0.5 + 0.5·…)` | a threshold-mass coat requests 0.5+, a soaked one up to 1.0 |
| `src/world/agent.ts` (`stepShake`) | snow release factor 1.1→**1.35** | threshold-mass shake releases **91 %** of the load over the 0.85 s animation (0.7 mass → 83 %, 0.9 → 76 %): "most of the load" |
| `src/core/schema.ts` | STIMULI += `snowfall` | new episode stimulus, validated by the behavior schema |
| `content/creatures/curlet.behavior.json` | new reaction `settle_in_snow` (priority 1, cooldown 110 s, chance 0.85, radius 2.5): face stimulus → exclaim → `sit_rest` → **wait 32–46 s** → look_around → needs | the missing stillness. 110 s cooldown = once per episode; interrupts only idle/wander-tier reactions (higher-priority poke/pet/tickle still win) |
| `src/world/creatureWeatherSystem.ts` | episode-latched `snowfall` stimulus emission when `snowfall > 0.4 && sky > 0.7`, position above the head; latch closes only on a real notice (busy/reacting creatures retry next frame); re-arms below 0.15 | mirrors the world's rain-latch pattern; sky-gated so sheltered creatures do not spend their settle |

Timing check: snowfall full at t≈5.6 s → stimulus ~t=5.6–7 → sit 32–46 s → threshold at
24.1–32.2 s of stillness → shake fires **mid-sit ≈ t=29–38 s** (measured: t=28.3), well
before snow stops at t=62.

`snowRate` is 0.024 (not lower) so visible coat coverage (load 0.05–0.3 per SceneCSnowMat's
visual pass) arrives at **2.1–12.5 s** — the coat reads snowy long before the shake.

## Verification

Commands (all run this session): `npm run typecheck` (exit 0) · `npm run validate` (0 errors,
31 warnings pre-existing) · `npm run schemas` (2 written) · `npm run bible:sync` (3 blocks:
`settle_in_snow` row lands in bible/05) · `npm test --` the six owned-adjacent suites
(`creatureWeather/brain/contact/causal/agent/vegetation`) → **73 passed** · wider batch
(envEvents, content, bible, approval, jump, characterJump, agentSeamHop, precipitation,
groundWeather, invariants, rng, anim, facing, motion) → 156 passed; the single failure is
`content.test.ts` canonical-format on **`content/techniques.json`, a concurrent worker's file**
(same failure exists independently of this work; my content files are canonical).
`node reports/tmp/p03/native/build-final.mjs` → OK (content matched, archived dist unchanged).
Native captures (port 9820, scenario C):

- Primary (460×430 matched milestones): `node reports/tmp/p03/native/native-capture.mjs
  --app=…/final-rec --scenario=C --primary --out=reports/p03_1/C/after/native/primary-C`
  → 7 milestones. Counters in the log: shakes 0→1 by t=30.1, 2 by t=56; powder 3 by t=56,
  63 by t=122. Diagnostic mode by design (state gates come from the detail run).
- Detail (920×860, no video): `…--scenario=C --no-video --out=reports/p03_1/C/after/native/detail-C`
  → **verdict PASS, all 8 C gates true**: snowfall, accumulation, footprints,
  refillWhileSnowing, persistenceAfterStop (`persistence.snowNow = 1`), **shake**
  (`creature-shake` milestone at **t=28.3 s**, `shake.active=true`, counter 0→1),
  **powder** (`creature-powder` at t=55.3), **vegetationRelease** (t=20.0, snowHeard 32 by end).
- Unit tests re-pinned to the new values (rate-coupled literals only): carry/shed assertions
  now derive from `cfg` (`cfg.snowShed * 0.65 * 0.25` etc.), plus a new test proving the
  episode-latched snowfall stimulus (busy → 0 notices, unbusy → exactly 1, latch, re-arm).

## Evidence paths

- Load traces (BEFORE measured + BEFORE replay + AFTER measured, thresholds marked):
  `reports/p03_1/C/behavior/load-trace-before-after.png` — AFTER peak **0.543 @ t=29.3 s**,
  shake-active samples at t=29.9/30.4 and 51.6/52.1.
- ROI pixel measurements vs the winter-clear control frame (protocol: >16/255 per channel,
  bbox in px): `reports/p03_1/C/behavior/roi-measurements.json`. Coat ROI (centered 300×300)
  changed-pixel share grows monotonically with the load: **21.8 %** (t=4.3) → 33.9 % (5.4) →
  **46.6 %** (12.1) → **56.6 %** at the 28.3 s shake peak → sustained 56–61 % through the
  powder/footprint walk (54.7–62.1) → 48.6 % at recovery. Full-frame bbox grows with ground
  snow + footprints as expected.
- Before/after sheets (nearest-neighbour upscale, 430 px high):
  `reports/p03_1/C/before-after-1-snow-cover-5-s.png`,
  `…-2-snowfall-12-s.png`, `…-3-snow-footprints.png`.
- Native state: `reports/p03_1/C/after/native/primary-C/` (milestones + events.json),
  `reports/p03_1/C/after/native/detail-C/` (13 milestones incl. creature-shake/creature-powder/
  vegetation-snow-release + events.json with the full 0.5 s sample trace).
- Replay rig + BEFORE trace: `reports/tmp/p03_1-c/replay.ts`, `before-trace.tsv`.

## Acceptance criteria

| criterion | verdict | evidence |
|---|---|---|
| Stationary Curlet under snowfall reaches visible coverage | **PASS** | ROI coat share 21.8→46.6 % by t=12; load 0.05–0.3 within 2.1–12.5 s (trace plot) |
| Stationary Curlet hits the shake threshold | **PASS** | `creature-shake` milestone t=28.3 s, `shake.active=true`, AFTER peak 0.543 measured at 0.5 s sampling, mass crossed 0.55 between samples (BEFORE: 0 shakes ever) |
| Movement reduces load visibly (not instantly) | **PASS** | shed 4.9 s for a 0.55 load @ 0.5 m/s, ≈1 puff/0.45 s; detail run powder counter 2→8 over t=54.7–55.9, load trace decays through the walk |
| Shake releases most of the load with powder at real mesh points | **PASS** (counter + unit-position) | release factor 1.35 → 91 % of threshold mass over 0.85 s; `creature-powder` milestone (counter 0→1+); puff origin = upper-back offset from `a.pos` verified only in the unit test against the fake rig — emission position at the live mesh is **NOT VERIFIED visually** |
| Brushing snowy grass releases snow | **NOT VERIFIED natively** (unit-verified) | the vegetationRelease gate PASSes, but its counter (`released` 36, snowHeard 32) counts *canopy/wind* shake-offs; the creature-brush counter `stats.bumped` stayed **0 all run** — Curlet never contacted a snowy plant. The brush path itself is unchanged by this work and covered by `tests/vegetation.test.ts` (green) |
| Footprints only on grounded contacts | **PASS** (code+unit) | `emitContacts` grounded-only unchanged; `tests/contact.test.ts` green; footprints gate true in both native runs |
| Perf budget (+0.5 ms / +4 calls per effect) | **NOT VERIFIED** | no dedicated frame-time A/B run this session; the changes are per-frame arithmetic + one Vector3 scratch, no new draw calls |

NOT VERIFIED (named honestly): airborne no-print **native** spot-frame (unit-tested only —
harness scenario C has no airborne window; code path unchanged by this work); grass-brush
snow release **natively** (`bumped` counter 0 all run, see table); powder emission position at
the live mesh (unit-test only). Visual judgment: **the GLM worker never saw any image** — the
ROI numbers above are pixel-diff statistics, not a look; the sheets, plot and milestone PNGs
are handed to the lead for the visual-qa pass. Nothing here is `approved/`; all output stays
provisional.
