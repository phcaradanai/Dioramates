# ADR 0039: Centralised adaptive rendering/simulation policy and desktop power modes

Status: proposed / implemented provisionally (no human art approval implied)
Date: 2026-12-15
Branch: `feat/world-camera-scalability` (worktree `world-camera`, from `main` `e77c1ea4`)
Directive: owner **World Architecture, Camera & Performance Philosophy**, 2026-12-15 (Bible chapter 16)

> **Superseded in part by [ADR 0040](0040-user-controlled-quality-frame-rate-and-desktop-power.md) — owner
> directive, 2026-12-15.** The player-facing controls recorded in this decision — the active/ambient/eco auto
> schedule, the Auto/60/30/15 **Frame limit** and automatic quality-tier stepping — are legacy/authoring-only
> and no longer drive the desktop player. The player runtime is now ADR 0040's user `PerformanceSettings` with
> real window focus/blur handling and the hidden/minimized logical-only 2 Hz path. The shared adaptive
> rendering, visibility culling, hidden bounded simulation/reconciliation and GPU-memory-estimate architecture
> below remain in force; the historical Decision and Consequences text is kept intact for context and is not
> the current player-control policy. See [Bible chapter 16](../16-world-architecture-camera-performance.md) →
> USER-CONTROLLED QUALITY & RESOURCE MANAGEMENT and `docs/ROADMAP.md`.

## Context

Before this decision, adaptation lived in several separate places. `PocketWorld.setQuality` switched a
whole quality tier (pixel ratio, shadows and shadow-map size, AO, antialiasing, particle and grass scales);
the desktop page (`src/desktop/main.ts`) had its own phase logic (`active` / `idle` / `background` from
`idleAfterSeconds`), per-tier `fpsActive` / `fpsIdle` / `fpsBackground` limits, an auto-quality downshift/
upshift loop based on frame time and achieved fps, a hidden timer stepping the world at
`adaptive.hiddenSimHz` in 0.1 s increments, and a `catchUp()` path for long gaps. The world had no notion of
what was visible on screen: every prop, every scatter instance, every AI decision and every particle ran
regardless of camera view, chunk visibility or distance from the player's focus. Evidence from H02/H03
(`reports/sakura-retreat/`, `reports/autumn-hollow/`) showed a single habitat can reach about 2.0M
triangles and ~768 draw calls on the desktop medium tier, with pre-existing eco/low frame-rate shortfalls.

The owner directive of 2026-12-15 (Bible chapter 16, Pillars 5–6) requires **adaptive performance** that is
independent and layered across geometry, visibility, shadows, materials, vegetation, particles, animation,
physics, AI, environment and frame rate; **camera and adaptive choices never alter gameplay outcomes, rewards
or progression**; **desktop-first efficiency** with active 60 / ambient 30 / eco 15 targets subject to tier
caps, hidden means no rendering plus bounded hidden simulation at `hiddenSimHz` with safe reconciliation,
and a user frame cap; and visual integrity first. The new chunked four-habitat world (ADR 0038) needs this
policy to scale from a single habitat to 36 tiles without changing what the world is.

## Decision

1. **Centralise the policy in pure, Node-testable modules; keep execution in thin runtimes.**
   - `src/core/adaptivePolicy.ts` owns the rendering/simulation decisions: prop importance, screen-space
     projected-size LOD with hysteresis and minimum dwell, simulation activity levels and the AI decision
     cadence implied by them.
   - `src/core/runtimePolicy.ts` owns the desktop activity/power decisions: mode classification, effective
     frame rate from mode target × tier cap × user frame cap, frame limiting, bounded hidden reconciliation,
     and the overview particle-budget multiplier.
   - `src/world/adaptiveRuntime.ts` executes the adaptive decisions against the built world (chunks, habitats,
     props, scatter, lights, particles, composers and creatures); the desktop loop (`src/desktop/main.ts`)
     executes the power decisions. Neither invents thresholds; thresholds live in content
     (`environment.adaptive.overview`, `environment.adaptive.simulation`, `desktop.power`,
     `desktop.quality`, `desktop.adaptive`) and the generated schema. A change of tuning is a content change,
     not an edit scattered through renderers.

2. **Adaptive rendering levers (independent, screen-space driven, presentation only).**
   - **Projected-size prop LOD with hysteresis and minimum dwell.** `propImportance` grades props: 4 = tree /
     hero landmark silhouette (never hidden), 3 = interactive/emitter identity prop, 2 = bush/flower, 1 = low
     decor. `choosePropLod` keeps every visible prop at LOD0 in `close` and `habitat` views, so a creature
     walking past a landmark or a zoomed-in player never sees props vanish. In `world` overview only,
     ordinary props drop to LOD1 below `lod1BelowPx` (provisional 11 px), low-importance decor drops to LOD2
     below `hideBelowPx` (provisional 5 px); `hysteresisPx` (2.5 px) widens the current band and
     `minDwellSeconds` (0.8 s) prevents rapid oscillation while zooming. Importance 4 and 3 props are never
     hidden by this rule. **LOD1 is the real single-mesh GLB still drawn but without directional shadow
     casting; LOD2 is hidden.** This is a visibility/importance tier, not an authored lower-detail mesh (see
     Limits). `AdaptiveRuntime.probe()` reports the counts (`lod0`/`lod1`/`lod2`, `culledChunks`,
     `shadowCasters`, `visibleChunks`, `simulation`, per-agent activity) for the Lab and benchmark export.
   - **Chunk frustum culling.** Tile chunks from `buildWorldChunks` (ADR 0038) carry bounds including their
     real prop extents. The adaptive runtime intersects each chunk with the current orthographic frustum
     (expanded by `cullMargin`, provisional 0.8 m) and hides chunks outside it. The camera controller also
     counts the chunks intersecting its frustum to derive visible tiles and the view profile (close /
     habitat / world); both use the same chunk bounds and orthographic camera. Culling is a display decision:
     navigation, physics, surfaces, creatures and the ledger keep running for every chunk.
   - **Per-habitat scatter clusters.** `Scatter` groups instanced grass, flowers and pebbles per habitat in a
     deterministic shuffled order. A habitat outside the frustum hides its cluster; world overview lowers the
     drawn instance count to `vegetationScale` (provisional 0.3) of the tier's scatter budget. Because the
     order is shuffled, the reduced draw is spatially even rather than only the northern tiles. Logical
     surface state is untouched.
   - **World-overview reductions.** In the `world` profile the runtime applies the content-driven overview
     budget: directional shadow casters off (`overview.shadows: false`, shading and contact shadows remain),
     the post-processing composer off (`overview.post: false`; see the orthographic GTAO note in Limits),
     particles/precipitation budget
     multiplied by `particleScale` (provisional 0.4) and vegetation by `vegetationScale` (0.3). The weather,
     surface and particle-authority state still runs; only what is drawn is scaled.
   - **Adaptive local shadow focus.** `LightRig.setShadowFocus(center, radius)` keeps the same shadow map and
     tier but re-centres the sun's shadow camera extent on the area the player is actually looking at, so a
     6×6 world gets crisp habitat/close-up shadows instead of one low-resolution map stretched over 36 tiles.
     World overview replaces that with the overview shadow-off setting above.
   - **Views and profiles.** `WorldCameraController` classifies the view as `close`, `habitat` or `world`
     from visible chunks and orthographic view height, with `hysteresisTiles` (provisional 2) and the content
     factors (close visible max 5, world min visible 22, close height factor 0.52, world height factor 0.9).
     Overview-only reductions are legitimate where the view is a world map; close and habitat views keep
     full fidelity for what is visible.

3. **Adaptive simulation: AI activity levels throttle optional decisions only; physics and rewards stay
   stable.**
   - `desiredSimulationActivity` assigns each creature a level: **high** when it has a pending player
     interaction (the player's call target, a followed/focused creature, or a creature that is airborne /
     jumping), or is visible within `activeRadius` (provisional 5.5 m) of the camera focus; **reduced** when
     visible but farther from the focus; **dormant** when off-screen and not pending. `AdaptiveRuntime`
     tests visibility in the camera's projected frame (with a small edge margin) and ground distance from
     the camera target. Promotion to `high` is immediate; demotion waits for a 1.5 s dwell so panning and
     zooming do not flap the cadence.
   - `CreatureAgent` receives `simLevel` and an `aiInterval`; brain decisions are gated to
     `reducedDecisionHz` (provisional 6 Hz) for reduced and `dormantDecisionHz` (provisional 1 Hz) for
     dormant, while high activity decides every tick. The brain receives the accumulated elapsed time when it
     runs, so behaviour timing is not slowed or doubled by the cadence.
   - **Motion, path following, physics, animation and passive ledger/reward ticks run every tick regardless
     of level** (`environment.adaptive.simulation.keepPhysicsEveryTick: true`). A level change never
     teleports a creature, drops its path or pauses its physics; a creature walking between habitats keeps
     moving. Off-screen creatures still live, move and earn passively. The camera's position/zoom/profile and
     the AI level therefore cannot change gameplay outcomes, rewards or progression; they only change how
     often non-urgent brain decisions are evaluated.

4. **Desktop power modes: active / ambient / eco / hidden, gated by tier caps and a user frame cap.**
   - `classifyPowerMode(hidden, sinceInteractionSeconds, config)` returns `hidden` whenever the window is
     hidden, otherwise `active` until `ambientAfterSeconds` (provisional 20 s), `ambient` until
     `ecoAfterSeconds` (provisional 120 s), then `eco`. An unfocused but visible window is still visible and
     stays in ambient/eco — it is not "hidden".
     In `src/desktop/main.ts`, `powerNow(now)` resolves the mode from `document.hidden`, time since
     `lastInteraction` and `desktop.power` (self-tests force a legacy phase through `powerModeForPhase`), then
     calls `effectivePower(mode, desktop.power, world.tier, settings.frameCap)`; `frame()` uses `frameDue`
     with the resulting interval and auto-quality uses the same effective fps as its target.
   - `effectivePower(mode, config, tier, frameCap)` resolves the effective target:
     `fps = min(mode target, tier cap for that mode, user frame cap)`, never above the mode target.
     Content targets in `desktop.power`: active 60 fps, ambient 30 fps, eco 15 fps. Tier caps remain
     `desktop.quality.tiers.*.fpsActive / fpsIdle / fpsBackground`; legacy selftest phases
     (`active` / `idle` / `background`) map to `active` / `ambient` / `eco` via `powerModeForPhase`.
   - **User frame cap.** The player's desktop sheet exposes a **Frame limit** choice — Auto, 60, 30, 15
     (`frameLimitChoices()` in `src/desktop/player/viewModel.ts`). It is saved as
     `SaveState.settings.frameCap` (`'auto' | '60' | '30' | '15'`) in the player save, exposed through
     `PlayerSettings.frameCap`, and forwarded to the desktop shell's `settings.frameCap`. `parseFrameCap`
     resolves `'auto'` (no extra cap) or a positive number to a numeric cap; `effectivePower` takes the
     minimum with it, so it can only lower the effective rate in every visible power mode. "Auto" leaves the
     power targets and tier caps in charge. The effective mode, fps, interval and resolved cap are reported
     for diagnostics and evidence.
   - `frameDue(now, lastFrame, intervalMs)` keeps the desktop's existing frame-limiter tolerance; the desktop
     frame loop asks the policy rather than recomputing phase logic inline. The existing auto-quality
     downshift/upshift (`desktop.adaptive.sampleSeconds`, frame thresholds, calm windows) remains the tier
     controller above this policy.

5. **Hidden means no rendering; simulation is bounded and reconciled safely.**
   - When `document.hidden` is true, the rAF `frame()` loop stops producing frames: no `world.render()`, no
     composer/GTAO work. `visibilitychange` calls `startHiddenSim()`, which starts a timer at `hiddenSimHz`
     (provisional 2 Hz, clamped to ≥ 0.5 Hz). Each `hiddenTick` calls `advanceSimulation(1 / hiddenSimHz)`
     — the same `PocketWorld.update` loop as the visible path, in fixed sub-steps of at most 0.1 s — and adds
     the elapsed simulated time to `hiddenSimulated`, so the environment, creatures, physics, surfaces and
     accrual keep living. `pagehide` stops the hidden timer when the page is hidden.
   - On becoming visible again, `stopHiddenSim()` computes the wall-clock gap from `hiddenStartedAt` and calls
     `planHiddenReconcile(gap, hiddenSimulated, desktop.power)`. Missed time is replayed through
     `advanceSimulation(plan.reconcileSeconds)` in the same small fixed steps, up to `maxCatchUpSeconds`
     (provisional 20 s); anything older is reported as `droppedSeconds` and deliberately not replayed. The
     plan is kept as `lastHiddenPlan` and included in the per-second report. `lastFrame` and `lastInteraction`
     are then reset and the rAF loop resumes, so no single giant `dt`, no unbounded catch-up spike and no
     freeze: the world stays consistent on return and the first visible frames do not stutter.
   - **Rewards are not doubled.** Ledger ticks happen only during the hidden updates themselves; offline
     accrual uses its own `lastSeen` interval, and the reconciliation replay only advances the simulation
     clock. The split (hidden-tick accrual + offline accrual + bounded replay) must be demonstrated by the
     desktop acceptance/soak evidence (see Limits). Long gaps while hidden (laptop sleep, timer throttling)
     are bounded by this reconciliation; the pre-existing visible-gap catch-up for gaps over 60 s is
     unchanged.

6. **Authoritative environmental state is world-owned and independent of view and adaptation.**
   - Weather, season, clock, surfaces (wetness, snow, puddles, deposits), water/leaf/floating-debris pools,
     navigation, physical layout and the economy/ledger are owned by `PocketWorld` and advance regardless of
     camera profile, culling, prop LOD or AI level. Overview's particle and vegetation scales are drawing
     budgets only; the surface simulation and the precipitation/debris authority keep running. Hidden mode
     runs the same update on a slower bounded schedule, not a reduced or alternate environment model.
   - Adaptation changes are applied at safe boundaries and are reversible when the view returns; no logical
     state is created, destroyed or rolled back by entering or leaving close/habitat/world views or by
     changing power mode.

## Consequences

- **One place to reason about cost and fairness.** Rendering/simulation adaptation and desktop power are
  pure, deterministic, unit-testable functions with content-driven thresholds; Studio (the adaptive runtime
  and Studio → **World Lab**, `src/studio/panels/worldLab.ts`) and the desktop run the same policy.
  Hysteresis, minimum dwell, calm windows and
  explicit power thresholds keep quality/power transitions from flickering frame to frame.
- **Measured gains are partial; headline targets are not met.** The 2026-12-15 evidence
  (`reports/world-scalability/PERFORMANCE.md`) shows the adaptive levers do reduce work where coverage is
  low: following one creature measured ~268 calls / 487k tris / 4.1 ms GPU (desktop medium, 10 tiles
  visible) versus ~1,190 calls / 3.37M tris / 11.6 ms GPU at the 36-tile overview, and the coverage guard
  cut a connected-world focused-habitat case from 1,948 calls / 6.30M tris to ~1,127 calls / 3.24M tris
  (Studio high). It also shows the limits: the overview is prop-geometry-bound (3.06M of 3.31M counted
  triangles), the threshold tuning changed explicit-overview triangles by only ~1.3 %, and the provisional
  ≤150 calls / ≤300k tris / ≤5 ms CPU / ≤10 ms GPU-overview / ≤600 MB RAM / ≤256 MB estimate budgets are
  missed. Ambient 29.68 vs 30 fps, eco 14.33 vs 15 fps, cap-15 14.38 fps and an inconsistent cap-30
  (29.38 and 25.54 fps in two runs) are close but below nominal targets; snow measured 53.18 fps and the
  eco GPU timer is unreliable. No target is marked met by this ADR. The
  GPU-memory figure is a documented JS-side estimate (`src/render/gpuBudget.ts`: geometry, instance buffers,
  RGBA8 texture mip chain, shadow depth map and PMREM environment; with its caveats) and never a measured
  VRAM value or a `renderer.info` reading.
- **Visual review is required.** World overview deliberately drops directional shadow casters, most
  scatter and particles, and lowers low-importance props (and skips the post composer if one exists); that
  is a different look from a habitat close-up and must be reviewed visually against the art direction.
  Close and habitat views keep full
  fidelity for visible props and must not show popping; framing, LOD appearance and shadow focus are
  provisional until a human reviews them. No art is approved here.
- **AI cadence is a fairness-sensitive lever.** Only brain decision frequency changes; physics, motion,
  path following, animation and rewards stay every tick. Tests and runtime evidence must show that outcomes
  and reward accrual are unchanged across high/reduced/dormant and across camera views; if evidence shows a
  behavioural difference, that is a defect to fix, not an accepted trade-off. Dormant creatures keep moving
  and earning; no creature is frozen, despawned or teleported.
- **Hidden behaviour is bounded, which means some away-time is intentionally dropped from the simulation
  clock.** `maxCatchUpSeconds` caps replay; beyond it the world resumes from the current state without
  replaying hours of wall time. The economy's offline accrual is the mechanism for away-time rewards; the
  safety of that split (exactly once, no double count, no negative/NaN ledger state) must be demonstrated in
  the desktop acceptance/soak evidence. A hidden window stops rendering entirely, so GPU/CPU cost should
  approach the hidden simulation cost. The real `win.hide()` probe on this branch measured windowHidden
  active with simulation advancing 3.0 s, a 0.0924 s timer-drift reconcile in one bounded step, points
  48→53 and no doubled tick; the verification relies on page state and logical time, not a GPU counter.
  Measured values go to `reports/world-scalability/`.
- **Known limits, not hidden.** No authored LOD1/LOD2 meshes for the single-mesh GLB props; materials and
  animation are not separate adaptive policies; environment simulation is not reduced; physics workload is
  not throttled; full/planar water reflection is unchanged (stylised Fresnel sheen only, ADR 0037).
  **Orthographic AO / post-processing:** `PocketWorld` skips the GTAO composer while the camera is the
  orthographic `WorldCameraController` camera, because the pinned pass reconstructs depth for a perspective
  camera; an orthographic AO path is not evaluated. The `overview.post` lever is therefore inert until an
  orthographic composer exists, and world overview relies on sun shading and contact shadows rather than a
  post pass. AI activity only gates brain decision frequency (there is no pathfinding LOD or time-slicing,
  and `desiredSimulationActivity`'s `moving` input is not used as an exemption because path following runs
  every tick at every level). Player habitat-slot assembly UI is not wired; pre-existing eco/low tier
  shortfalls are not fixed; all performance targets are provisional and no target is claimed as PASS. The
  measured verdicts, including the unmet 36-tile budgets and the weak prop-LOD lever, are recorded in
  `reports/world-scalability/PERFORMANCE.md` and `KNOWN-LIMITATIONS.md`. See also Bible chapter 16 "Known
  gaps and honest limits" and `docs/ROADMAP.md`.
- **Schema/content surface grows.** `environment.adaptive`, `desktop.power` and the adaptive camera config
  become canonical content; `src/core/schema.ts` and generated schemas are regenerated. Older content without
  these blocks falls back conservatively in the pure helpers. The pure policies are Node-testable and the
  repository's Vitest suite is where their unit and runtime tests live; the full gate is `npm run check`.

## Related

- [Bible chapter 16](../16-world-architecture-camera-performance.md), [ADR 0038](0038-orthographic-world-camera-and-chunked-world.md)
  (orthographic camera, chunks, capacities and four-habitat composition that this policy operates on).
- ADR 0019 (measure GPU time; alternate builds), ADR 0020 (polygon density follows on-screen size), ADR 0009
  (desktop shell and adaptive quality), ADR 0023 (bounded reactive surfaces), ADR 0037 (H03 water sheen and
  atmosphere), `docs/ROADMAP.md`, `reports/world-scalability/`, `reports/autumn-hollow/`,
  `reports/sakura-retreat/`.
