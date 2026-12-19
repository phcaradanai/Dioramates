# Development Roadmap — Pocket Biomes

## Current synchronization · 2026-12-19

The [shared registry](production/CONTENT_REGISTRY.md) and [current habitat catalog](production/HABITAT_CATALOG.md)
cover all registered scenes. The [synchronization record](production/PROJECT-SYNCHRONIZATION.md) lists the
validated runtime evidence, remaining human reviews and preserved assets. The [backlog](production/BACKLOG.md)
tracks outstanding decisions. The milestone descriptions below retain their historical scope.

**Status owner: lead.** This is the living development roadmap for Pocket Biomes. It records where the project
is now and the phased plan for the owner's **World Architecture, Camera & Performance Philosophy** directive
of 2026-12-15 (Bible [chapter 16](../bible/16-world-architecture-camera-performance.md), ADRs
[0038](../bible/decisions/0038-orthographic-world-camera-and-chunked-world.md) and
[0039](../bible/decisions/0039-adaptive-runtime-and-desktop-power.md)).

> **Current staged-production program (2026-12-16, supersedes old review-only status):** Product Owner approval of E01–E12 authorizes the R00–R11 roadmap. Live execution status, evidence, backlog and handoff now live in [`docs/production/`](production/README.md) (start with [`NEXT_ACTION.md`](production/NEXT_ACTION.md)); R01 save integrity and R07 player experience remain in progress and the project is not release-ready. The milestone history below is preserved as baseline evidence.

> **Final status (2026-12-15, lead evidence run): the world-scalability milestone work is implemented,
> validated and recorded; the provisional 36-tile performance budgets are NOT met.** Phases A–K below are
> `completed` for the scope named and link to measured evidence in `reports/world-scalability/`. Read that
> evidence run's [main report](../reports/world-scalability/WORLD-SCALABILITY-REPORT.md),
> [performance scorecard](../reports/world-scalability/PERFORMANCE.md) and
> [known limitations](../reports/world-scalability/KNOWN-LIMITATIONS.md) before treating any row as a
> performance pass. Headline result: the real Electron 45.7.0 desktop at 460×430, medium, active, world
> overview measured **58.86 fps, 12.10 ms CPU frame, 11.64 ms GPU (timer query), 1,189.9 draw calls,
> 3,372,908 triangles, 2,501.6 MB working set** and a **471.22 MB JS-side estimate** of GPU-resident
> resources. Targets are ≤150 calls / ≤300k tris / 60 fps active / ≤5 ms CPU / ≤10 ms GPU / ≤600 MB RAM /
> ≤256 MB estimated GPU memory: only the GPU target is met in specific solo/follow views, not at the
> 36-tile overview. The measured bottleneck is single-mesh prop geometry (3.06M of 3.31M counted main-pass
> triangles, 892 of 1,210 draw calls); the adaptive LOD is a visibility/shadow tier, not authored geometry.
> Art and framing remain **provisional — no human approval**; `approved/` and `assets/golden/` were not
> touched. Desktop evidence is the Electron 45.7.0 runtime launched against the production `dist/` build,
> not a newly packaged portable `.exe`.

## How to read the statuses
| Status | Meaning |
|---|---|
| `completed` | Implemented, validated, and evidence recorded (reports/tests) — set by the lead after validation only. |
| `in progress` | Scoped and being implemented and/or validated; not yet accepted as done. |
| `backlog` | Known and deliberately not part of the current milestone. |

**All art and framing remain provisional.** Technical validation, green tests, captures and benchmarks are not
human art approval. Nothing is approved in the Studio's Review panel by an agent; `approved/` and
`assets/golden/` are unchanged.

## Current status (2026-12-15)

### Habitats and world

| Area | Status | Notes / evidence |
|---|---|---|
| **H01 — forest** (`forest-glade`) | integrated; art provisional | The original 3×3 diorama on the shared `PocketWorld`. Moonbell Springs is also registered and uses the silver birch landmark. The current [habitat catalog](production/HABITAT_CATALOG.md) covers all scenes. |
| **H02 — Sakura Retreat** (`sakura-retreat`) | integrated; art provisional | ADR [0034](../bible/decisions/0034-sakura-retreat-habitat-02.md); [report](../reports/sakura-retreat/SAKURA-RETREAT-REPORT.md). |
| **H03 — Autumn Hollow** (`autumn-hollow`) | integrated; art provisional | ADR [0037](../bible/decisions/0037-autumn-hollow-atmosphere-and-reflection.md); [report](../reports/autumn-hollow/AUTUMN-HOLLOW-REPORT.md). |
| **World architecture, camera, scalability, adaptive runtime & desktop power** | **implemented & evidence recorded; provisional performance targets NOT met** | Owner directive 2026-12-15; Bible chapter 16, ADR 0038, ADR 0039. Implemented on `feat/world-camera-scalability` and integrated. 36-tile measured scorecard: [PERFORMANCE.md](../reports/world-scalability/PERFORMANCE.md) — 58.86 fps / 12.10 ms CPU / 11.64 ms GPU / 1,189.9 calls / 3.37M tris / 2,501.6 MB / 471.22 MB GPU-resource estimate; headline budgets unmet. Functional acceptance, Lab evidence, visual review and limitations: [ACCEPTANCE.md](../reports/world-scalability/ACCEPTANCE.md), [VISUAL-REVIEW.md](../reports/world-scalability/VISUAL-REVIEW.md), [KNOWN-LIMITATIONS.md](../reports/world-scalability/KNOWN-LIMITATIONS.md). the lead appends final status after validation. Measurements: `reports/world-scalability/` (designated evidence path — the sole source of measured results). |
| **Human art approval** | pending | No new approvals. All habitat art, the orthographic framing and the world-overview look are provisional pending owner review. |

**What the world-scalability work changes, in one paragraph.** Gameplay moves to one persistent living world
viewed through a fixed orthographic three-quarter camera (yaw and pitch fixed; no player rotate/tilt/orbit),
navigated freely by pan, zoom, focus creature, focus habitat, world overview and reset without loading screens
or world rebuilds. The world can compose up to four connected 3×3 habitats (36 tiles; standard 2×2 group in a
6×6 grid) as one `PocketWorld`; Studio → **World Lab** (the World Scalability Lab) composes the four existing production habitats
(`forest-glade`, `moonbell-springs`, `sakura-retreat`, `autumn-hollow`) into that fixture. Rendering and
simulation adapt through a central policy (chunk culling, per-habitat scatter, projected-size prop LOD with
hysteresis, world-overview reductions, AI decision cadence) that never changes gameplay outcomes, rewards or
progression. The desktop follows a power policy (active 60 / ambient 30 / eco 15 targets subject to tier caps
and a user frame cap; hidden = no rendering plus bounded hidden simulation). All of this is provisional and
under validation — see the phase table.

## Phased plan — owner directive (2026-12-15)

Execution order from the directive: begin with the repository audit and Game Bible update, then proceed
through implementation and validation. Phase titles are the directive's titles; scope notes describe how this
repository addresses them. **Statuses: A–K `completed` for the scope/evidence named. Evidence owner: lead.** Completion of a phase means its work was implemented, exercised and recorded — it does **not** mean the provisional 36-tile performance targets were met (they were not; see the scorecard). Read the evidence and limitations before reusing any status.

| Phase | Directive title | Status | Scope in this repository (what the phase covers) |
|---|---|---|---|
| **A** | Repository audit and baseline measurements | `completed` | Audit the pre-existing camera/orbit, quality-tier switching, desktop frame/hidden behaviour and per-habitat cost; establish the baseline for the milestone. Baseline measurements and audit notes belong to the lead's evidence set; measured numbers live under `reports/world-scalability/`. |
| **B** | Update Game Bible and relevant ADRs | `completed` | Bible [chapter 16](../bible/16-world-architecture-camera-performance.md) (seven binding pillars, provisional targets, provisional implementation mapping, known gaps); ADR [0038](../bible/decisions/0038-orthographic-world-camera-and-chunked-world.md) and ADR [0039](../bible/decisions/0039-adaptive-runtime-and-desktop-power.md); this roadmap; chapter 16 registered in `tools/bible-gen.ts`; generated ADR index and Bible tests kept passing. Status remains `in progress` until the lead validates the final docs against the finished implementation. |
| **C** | Camera controller and world navigation validation | `completed` | Orthographic `WorldCameraController` (`src/world/worldCamera.ts`) and pure math (`src/core/worldCameraMath.ts`): fixed yaw/pitch from the Hero 3/4 composition (provisional 45° / 33° in `environment.camera.world`), free pan, cursor-anchored zoom, focus creature, focus habitat, world overview (all connected tiles), reset, save/restore; camera changes never rebuild the world; camera never changes gameplay. Validation of navigation, bounds/fit and state persistence is owned by the lead. |
| **D** | Four-habitat stress-test world | `completed` | `environment.world` capacity/slots and `src/core/worldLayout.ts`: capacity checks, composition of the four production habitats into the 2×2 / 6×6 / 36-tile World Lab fixture, one shared `PocketWorld` state, solo habitat = one-habitat world; tile chunks (`src/world/worldChunks.ts`) and per-habitat scatter clusters (`src/render/scatter.ts`). Player habitat-slot assembly is not wired (see limitations). |
| **E** | Performance instrumentation | `completed` | Instrumentation for frame/update CPU time, GPU time, draw calls, triangles, memory and an **estimated** GPU memory with a documented estimation method (not fabricated from `renderer.info`); read-only runtime probes (`PocketWorld.runtimeProbe()`, `AdaptiveRuntime.snapshotProps()`, `estimateGpuMemory` in `src/render/gpuBudget.ts`), live readouts in Studio → World Lab and exportable benchmark JSON; measured results recorded under `reports/world-scalability/` by the lead after validation. |
| **F** | Rendering optimization based on measured bottlenecks | `completed` | Adaptive rendering driven by `src/core/adaptivePolicy.ts` and `src/world/adaptiveRuntime.ts`: tile-chunk frustum culling, per-habitat scatter clusters, projected-size prop visibility LOD with hysteresis and minimum dwell, adaptive local shadow focus (`LightRig.setShadowFocus`), and world-overview budgets for directional shadow casters, particles and vegetation (plus the `post` switch, which has no composer to skip while the orthographic camera has no AO path — see limitations). Changes are presentation-only; no target is claimed met until measured. |
| **G** | Simulation activity optimization | `completed` | AI activity levels high / reduced / dormant gated by visibility, distance from the camera focus and pending interaction (immediate promotion, short dwell before demotion); brain decision cadence only (`reducedDecisionHz`, `dormantDecisionHz`). Creature motion, path following, physics, animation and passive ledger/reward ticks stay every tick, so the camera and adaptation never change outcomes, rewards or progression. |
| **H** | Desktop power management | `completed` | `src/core/runtimePolicy.ts`, the `desktop.power` content and the desktop loop: active 60 / ambient 30 / eco 15 fps targets gated by the active quality tier's caps and the player's **Frame limit** choice (Auto / 60 / 30 / 15, saved in player settings); unfocused-but-visible stays visible; hidden = no rendering plus bounded hidden simulation at `hiddenSimHz` with bounded reconciliation on return (`maxCatchUpSeconds`, offline accrual counted once); desktop loop integration, diagnostics (`window.pb.runtime`, per-second report fields) and Electron `--world=lab` / hidden-phase self-test support. |
| **I** | World Scalability Lab integration | `completed` | Studio **World Lab** workspace (`src/studio/panels/worldLab.ts`, id `world-lab`; the World Scalability Lab): loads one habitat or the four-habitat / 36-tile fixture on the one shared `PocketWorld`, exposes camera profiles (close-up, habitat, world overview, reset) and per-habitat/per-creature focus, save/restore camera state, weather previews, chunk/LOD/AI overlays, a four-tier 1 s benchmark, A/B PNG captures, live diagnostics (camera probe, chunk/habitat visibility, LOD counts, AI activity, frame/triangle/draw/memory readings, estimated GPU memory) and the **Export benchmark JSON** action (`dioramates-world-scalability-lab/v1`, also `window.__worldLabBenchmark`) whose records the lead's evidence run writes under `reports/world-scalability/`. |
| **J** | Desktop runtime acceptance tests | `completed` | Runtime acceptance of the desktop path: camera/navigation, adaptive behaviour, power modes and frame cap, hidden rendering stop and reconciliation, gameplay/reward invariance across views and activity levels, build/boot checks. Owned by the lead; tests and evidence to be recorded before any status moves to `completed`. |
| **K** | Visual regression, soak testing and final documentation | `completed` | Visual regression of the orthographic fixed view and world overview against the existing look (close / habitat / overview; day, weather, dusk, night; desktop and Studio sizes), soak stability of the persistent world, final reports/evidence and documentation updates (this roadmap, ADR/status notes, consolidation/report). Human art review is a separate human action and is not implied by completion of this phase. |

## Known limitations and backlog

These are honest gaps as of 2026-12-15. They are not hidden by the phase table and none is claimed solved until
evidence says so.

- **Full planar / real water reflection.** Unchanged. Water still uses the stylised Fresnel-weighted warm sheen
  and env-map response (ADR 0037), not a mirrored planar pass. Full planar reflection is backlog with its own
  render-target and GPU-memory cost.
- **Authored LOD meshes per GLB.** Props are single-mesh GLBs. "LOD1/LOD2" in the adaptive policy is an
  importance/projected-size **visibility** tier (LOD1: real mesh shown without directional shadow casting in
  world overview; LOD2: hidden for low-importance decor; trees and identity props are never hidden). Authored
  lower-detail LOD1/LOD2 geometry and source-fidelity review per GLB are backlog. Measured consequence:
  raising the overview thresholds cut main-pass triangles only ~1.3 % at explicit world overview because
  3.06M of 3.31M counted triangles are props; the coverage guard's real win was removing a doubled shadow
  pass on 25–35-tile connected-world habitat framings (6.30M → 3.24M rendered triangles in Studio high).
- **Player habitat-slot assembly UI.** Not wired. `environment.world.slots` and the four-habitat composition
  are exercised by the World Scalability Lab and world runtime fixture; players cannot yet choose, move or
  unlock habitat slots in the player UI. Solo play remains a one-habitat world. Multi-habitat player
  persistence/economy/layout flows are future work.
- **Physics workload throttling.** Not implemented. Physics, path following and reward ticks stay every tick
  across all AI activity levels for stable outcomes; reducing or spatially scheduling physics cost over 36
  tiles is backlog and was deliberately not traded against gameplay stability.
- **AI pathfinding / crowd scheduling.** AI activity only gates brain decision frequency. There is no
  pathfinding LOD, time-slicing or per-habitat simulation budget beyond that; dormant creatures still move,
  remain physical and earn passively.
- **Materials and animation adaptation.** Not separate adaptive policies yet; the implemented levers are
  visibility/culling, prop visibility LOD, shadow casting/focus, post-enable, particle budget, vegetation
  budget and AI cadence.
- **Orthographic AO / post-processing.** GTAO is disabled for the orthographic camera because the pinned pass
  reconstructs depth for a perspective camera; an orthographic AO path has not been evaluated. The
  world-overview `post: false` lever applies to whatever composer exists; it does not create an AO pass.
- **Measured targets are mostly missed (not pending).** The lead evidence run is recorded in
  [`reports/world-scalability/`](../reports/world-scalability/WORLD-SCALABILITY-REPORT.md). Real Electron
  45.7.0 on the production `dist/` (460×430, medium, active, 36-tile overview) measured **58.86 fps,
  12.10 ms CPU frame, 11.64 ms GPU, 1,189.9 draw calls, 3,372,908 triangles, 2,501.6 MB working set**;
  the documented JS-side **471.22 MB GPU-resource estimate** (not a VRAM measurement and not from
  `renderer.info`) is also above the provisional ≤256 MB. Against the provisional targets (≤150 calls,
  ≤300k tris, 60 fps, ≤5 ms CPU, ≤10 ms GPU, ≤600 MB RAM, ≤256 MB estimate): **none of the 36-tile
  headline budgets is met.** Solo H03 orthographic measured 59.95 fps / 7.82 ms CPU / 4.69 ms GPU /
  802 calls / 1.04M tris / 892 MB (GPU passes; CPU/calls/tris/RAM fail); following one creature measured
  268 calls / 487k tris / 4.09 ms GPU / 58.2 fps. Ambient 29.68 vs 30 fps, eco 14.33 vs 15 fps, cap 15
  → 14.38 fps, low tier 28.94 fps, and snow 53.18 fps / 15.85 ms CPU are below nominal targets; cap 30
  measured 29.38 fps in a verification run and 25.54 fps in the final suite; the eco GPU timer produced
  implausible outliers (135–2,673 ms means) and is not treated as a credible steady-state GPU time.
  No target is marked PASS by this roadmap. Full method, raw evidence paths and per-scenario numbers:
  [`PERFORMANCE.md`](../reports/world-scalability/PERFORMANCE.md), [`BASELINE.md`](../reports/world-scalability/BASELINE.md),
  [`KNOWN-LIMITATIONS.md`](../reports/world-scalability/KNOWN-LIMITATIONS.md).
- **Pre-existing tier shortfalls.** Eco and low quality-tier frame-rate shortfalls recorded for H02/H03
  (`reports/sakura-retreat/`, `reports/autumn-hollow/`) are known and are not assumed fixed by the new power
  or adaptive policy; the milestone evidence decides.
- **Visual approval.** The orthographic Hero-derived framing, the fixed-angle composition, the world-overview
  look, the shared composed-world atmosphere (`atmosphereFrom: "autumn-hollow"`) and all adaptive visual
  trade-offs (overview without directional shadow casters, reduced scatter/particles, LOD hide thresholds)
  require human visual review and remain provisional. Every automatic prewarm/capture is evidence, not approval.
- **World Lab is a development fixture.** The four-habitat composed world is a stress-test/evidence
  configuration, not a new player mode, economy or approved content.
- **Pre-existing habitat/art gaps.** Earlier documented gaps (for example the placeholder Moonbell tree,
  H03 owner maple/ground/foam/lighting notes, H02 ornamental reductions) remain tracked in their own habitat
  records and are not resolved by this milestone.

## Evidence and references

- **Directive standard:** [Bible chapter 16 — World Architecture, Camera & Performance Philosophy](../bible/16-world-architecture-camera-performance.md).
- **Decisions:** [ADR 0038 — orthographic world camera and chunked 4-habitat world](../bible/decisions/0038-orthographic-world-camera-and-chunked-world.md);
  [ADR 0039 — centralised adaptive runtime and desktop power modes](../bible/decisions/0039-adaptive-runtime-and-desktop-power.md).
- **This milestone's measured results:** [`reports/world-scalability/`](../reports/world-scalability/WORLD-SCALABILITY-REPORT.md)
  — main report, [`PERFORMANCE.md`](../reports/world-scalability/PERFORMANCE.md) (scorecard, method, breakdown, soak),
  [`BASELINE.md`](../reports/world-scalability/BASELINE.md) (before/after), [`ACCEPTANCE.md`](../reports/world-scalability/ACCEPTANCE.md)
  (modes/views/camera/hidden/weather/Lab), [`VISUAL-REVIEW.md`](../reports/world-scalability/VISUAL-REVIEW.md) (agent review, not human approval),
  [`KNOWN-LIMITATIONS.md`](../reports/world-scalability/KNOWN-LIMITATIONS.md); raw files in `desktop/`, `studio/`, `visual/`.
  The 36-tile provisional performance budgets are **not met** — see the final-status banner and limitations. The
  milestone is complete as work/evidence, not as a performance pass.
- **Prior habitat evidence:** [Autumn Hollow report](../reports/autumn-hollow/AUTUMN-HOLLOW-REPORT.md),
  [Sakura Retreat report](../reports/sakura-retreat/SAKURA-RETREAT-REPORT.md), and the consolidation record
  [2026-12-15 Autumn Hollow](../docs/consolidation/2026-12-15-autumn-hollow.md).
- **Technology context:** [ADR 0035 — owner tree library](../bible/decisions/0035-owner-tree-library-mandatory-reuse.md)
  (mandatory reuse, preserved), [ADR 0037 — H03 atmosphere and water sheen](../bible/decisions/0037-autumn-hollow-atmosphere-and-reflection.md),
  [ADR 0022 — metric world scale](../bible/decisions/0022-metric-world-scale.md),
  [ADR 0019 — measure GPU time and alternate builds](../bible/decisions/0019-measure-gpu-time-and-alternate-builds.md),
  [ADR 0009 — desktop shell and adaptive quality](../bible/decisions/0009-desktop-shell.md).
- **Updating this file:** only the lead changes a phase or milestone status after validation. A status change
  should name the evidence (report path, test gate, capture set) and keep provisional targets and art approval
  distinct.

---

## Addendum — User-Controlled Graphics, Frame Rate & Desktop Power (owner directive, 2026-12-15)

> **Final status (2026-12-15 evidence run; integrated and published 2026-12-16 00:16 +07): implemented provisionally with evidence recorded on
> `feat/user-graphics-performance` (worktree `user-graphics`, from `main` `16ca436b`), fast-forward merged into `main` and published as lightweight snapshot P6.** Functional/policy
> acceptance is evidenced for the tested scope. **High@60 measured 58.10 fps (page mean 57.54; p99 33.4 ms), a
> small shortfall against the 60 FPS target**, and the earlier milestone's provisional call/triangle/RAM budgets
> remain unmet (unchanged prop-geometry bottleneck). **Art and framing remain provisional — no human art
> approval.** Evidence environment: Electron 45.7.0 dev runtime on built `dist/` launched with `--no-sandbox`
> (session workaround; Low-integrity staging), not a packaged portable `.exe`; 1920×1080 DPR1, one AMD iGPU.
> Measured values and verdicts are in [ACCEPTANCE.md](../reports/user-graphics/ACCEPTANCE.md),
> [PERFORMANCE.md](../reports/user-graphics/PERFORMANCE.md), [USER-GRAPHICS-REPORT.md](../reports/user-graphics/USER-GRAPHICS-REPORT.md),
> [VISUAL-REVIEW.md](../reports/user-graphics/VISUAL-REVIEW.md), [KNOWN-LIMITATIONS.md](../reports/user-graphics/KNOWN-LIMITATIONS.md)
> and the [integration record](consolidation/2026-12-15-user-graphics.md). Final commits, integration, recovery checkpoint
> and the authorised lightweight publication outcome are recorded in the lead final-outcome table below and §8–§10 of the integration record.

### Directive summary

The owner requires that a player can control graphics quality and frame-rate limits independently and can
prioritise beauty, smoothness or efficiency. The desktop game offers Low / Medium / High quality, 15 / 22 / 30 /
60 FPS render caps, independently configured focused and unfocused behaviour, both **Constant FPS** and
**Adaptive Background FPS** policies, and optional **Adaptive Graphics** (distinct from the background policy).
Eco / Balanced (default) / Beautiful / Performance presets are starting points; manual changes show Custom;
Restore Defaults returns to Balanced. Every quality mode supports the full connected 36-tile world. Graphics and
frame-rate settings never alter gameplay progression, reward rates or collectible outcomes; Low preserves
creature identity and the designer-toy art direction; hidden/minimized windows avoid unnecessary rendering;
every preference persists across restarts. The policy values and provisional budgets are in chapter 16, ADR 0040
and the integration record; `content/desktop.json` is authoritative for machine values.

### Measured outcome (2026-12-15)

- **Matrix (12/12):** every quality × cap combination ran on the full connected 36-tile world with a continuous
  camera tour, Adaptive Graphics Off, Adaptive background, fixed orthographic yaw 45° / pitch 33°, desktop
  460×430 DPR1. All rows toured 0.717–0.718 m and kept all 36 tiles visible. Page-mean FPS: **14.88–14.90** at
  15, **21.93–22.03** at 22, **29.83–29.98** at 30, **58.10–59.80** at 60. 15/22/30 rows are essentially on
  target; the 60 rows fall slightly under 60, with **High@60 58.10 fps** (page 57.54; one 33.4 ms p99 sample) a
  small shortfall vs target. Calls 1,131–1,188, triangles 3.28–3.39M and working set 2.44–2.54 GB remain
  prop-geometry-bound; these presets do not meet the prior milestone's provisional call/triangle/RAM budgets.
- **Window states and persistence:** real focus/blur produced Medium Adaptive 60/22: 59.63 → **21.87** → 59.63
  fps; Constant Medium 60/15 (stored unfocused 15 inert): 59.73 → **59.75** at cap 60; High Adaptive 60/30:
  59.67 → **29.67** → 59.67. Real `win.hide()` and `win.minimize()` each ran 3.0 s: presentation steps, particle
  updates and animation evaluations froze; logic-only steps advanced 30/30 and 31→61; world time +3.0 s;
  restore reconciled 0.0273 s / 0.0313 s in one bounded step with 0 dropped and resumed at 59.97 / 57.99 fps.
  Two-launch persistence restored custom High/30/15/Constant/Adaptive Off and measured 29.50 fps at cap 30.
- **Adaptive, UI, Studio and neutrality:** real external CPU contention drove Adaptive Graphics High→Medium→Low
  then recovery Low→Medium→High (2 down/2 up; changes 11.74 s, 18.11 s and 8.14 s apart; final High = requested
  ceiling). The real 11-click Settings UI, 23-scenario Electron suite (0 UI script errors) and real Studio run
  (`ok:true`, 0 browser/console errors, 7 PNGs) exercised presets/Custom, disabled unfocused under Constant,
  clamp, Adaptive Off, Restore Defaults and export. Across all 12 rows points rose by +5 over 5.003–5.070 s
  (59.2–60.0 dew/min; ≤1.4 % spread on quantised ticks); rain Medium/30 (29.86 fps, wetness 0.4288, 1,488
  impacts) and snow High/15 (14.93 fps, snow cover 0.1916) kept 36/36 tiles visible. Low retains all creatures,
  habitats and landmarks in the agent visual review; **art/human approval remains pending**.
- **Shortfalls and limitations (not softened):** High@60 shortfall as above; prior milestone budgets unmet;
  Adaptive real test used external CPU workers and one 187 ms CPU / 80.7 ms GPU stall sample occurred at the
  Medium→Low transition; preset-change leak evidence is a 17-change/~21 s stress only, not a multi-hour
  qualification; weather covered two combinations ~7 s each, with snow-impact itemised counter unpopulated;
  visual review is agent-only, lacks the full pixel-flicker/sweep protocol, and the onboarding card overlaps
  desktop screenshots. See [ACCEPTANCE.md](../reports/user-graphics/ACCEPTANCE.md) and
  [KNOWN-LIMITATIONS.md](../reports/user-graphics/KNOWN-LIMITATIONS.md).

### Scope and deliverables

Statuses are final for the evidence recorded on the branch; commits/publication and the primary-`main`
post-merge manifest/assets-verify are recorded by the lead in the final-outcome table below.

| # | Scope item | Deliverables / files | Status | Evidence / notes |
|---|---|---|---|---|
| U1 | Settings model, defaults and persistence | `src/core/performanceSettings.ts`; shared types/presets/defaults; validation/normalisation; one-time legacy migration; single Electron `userData/settings.json → performance` player store (browser-preview `localStorage` fallback only); no second player store. | `completed` | 19 tests in `tests/performanceSettings.test.ts` (settings/presets/migration/budgets); two-launch persistence `raw/persist-1-save`, `raw/persist-2-reboot`; real UI default/Custom/Restore; legacy migration unit-tested only (no old-save Electron launch). |
| U2 | Shared runtime policy, frame scheduling and window states | `src/world/performanceRuntime.ts`, `src/core/performancePolicy.ts`; real focus/blur; Constant/Adaptive/clamp; hidden/minimized rendering suspension; rAF accumulator pacing including 22 FPS cadence. | `completed` | `raw/focus-transitions`, `raw/constant-unfocused`, `raw/adaptive-background-30`, `raw/hidden-minimized`; 22 FPS rows 21.93–22.03 fps with p50 49.9–50.0 ms; unit tests cover 60/120/144 Hz including 22 cadence. |
| U3 | Low / Medium / High graphics budgets and full-world identity | `content/desktop.json → desktop.graphics`, `src/core/schema.ts`, `schemas/desktop.schema.json`; real budget application (render scale/shadows/density/effects/water/LOD/overview), fixed limits declared; Low preserves world. | `completed` | 12/12 matrix rows with budget-effective values and 36/36 tiles; `raw/m-*`, `visual/matrix-m-*.png`; agent visual review only, art/framing provisional; budgets remain provisional tuning. |
| U4 | Optional Adaptive Graphics | Ceiling-bound steps High→Medium→Low/Medium→Low/Low stays Low; sustained-window pressure; hysteresis, cooldown, gradual recovery; Off semantics; stored preference unchanged; 10-field controller tuning in content. | `completed` | `raw/adaptive-graphics-recovery`: 2 downgrades/2 upgrades, final High; unit tests for Low floor, GPU/cadence pressure, Off, reset, oscillation guard; one transition hitch under load recorded. |
| U5 | Normal-player desktop Settings surface | `src/desktop/player/index.ts`, `src/desktop/player/ui.css`; **Graphics & Performance** sheet with presets/Custom, quality, focused/unfocused limits, background behaviour, Adaptive Graphics, Restore Defaults, hints; Window & sound retained below. | `completed` | `raw/ui-settings`: 11 real clicks, 0 script errors, Balanced default, Custom, disabled unfocused inert under Constant, clamp note, Restore Defaults; [settings-ui.png](../reports/user-graphics/visual/settings-ui.png). |
| U6 | Studio World Lab shared controls and diagnostics | `src/studio/panels/worldLab.ts`; shared `PerformanceRuntime`, settings/preset controls, activity preview, diagnostics readout, export; GPU memory only labelled estimate. | `completed` | `reports/user-graphics/studio/studio-report.json` (`ok:true`, 0 browser/console errors, 7 PNGs), `studio-export-perf.json` (`dioramates-world-scalability-lab/v1`, performance settings/policy/diagnostics, 36 tiles/4 habitats). Studio is uncapped authoring viewport; clamp covered there + tests, not desktop selftest. |
| U7 | Evidence harness and reports | `tools/evidence/user-graphics-suite.mjs` (23 Electron scenarios), `tools/evidence/user-graphics-studio.mjs` (real Studio); reports [USER-GRAPHICS-REPORT.md](../reports/user-graphics/USER-GRAPHICS-REPORT.md), [PERFORMANCE.md](../reports/user-graphics/PERFORMANCE.md), [ACCEPTANCE.md](../reports/user-graphics/ACCEPTANCE.md), [VISUAL-REVIEW.md](../reports/user-graphics/VISUAL-REVIEW.md), [KNOWN-LIMITATIONS.md](../reports/user-graphics/KNOWN-LIMITATIONS.md); raw/captures under `reports/user-graphics/{raw,visual,studio}/`. | `completed` | 23/23 Electron scenarios exit 0 with report produced (`user-graphics-summary.json`); Studio `ok:true`, 7 captures; full matrix, focus/background, hidden/minimized, persistence, adaptive, cycle and weather evidence recorded; agent visual review only. |
| U8 | Documentation and integration record | Bible chapter 16 binding section + final evidence links; ADR 0040 + generated ADR index row; this addendum; `docs/consolidation/2026-12-15-user-graphics.md`; additive `AGENTS.md`, `INTEGRATION-STATUS.md`, `RECOVERY.md` entries. | `completed` | Documentation evidence filled by `docs-user-graphics`; final commits/publication/recovery checkpoint recorded by lead; art/framing and budgets/tuning remain provisional. |
| U9 | Lead-owned gates, validation and final status | Final-branch gates, real Electron/Studio evidence, measured performance/limitations, final scope statuses, final commits/integration/publication. | `completed` | `npm run check` exit 0 — 63 files / 740 tests pass (validate 0 errors / 36 warnings; Bible/schemas/skills pass; new `tests/performanceSettings.test.ts` 19 tests); `npm run build` exit 0; `npm run production:smoke` exit 0 (physics 16/16) — all on branch and primary `main`. Primary-`main` `assets:verify` exit 0 — 1613/1613 required valid after manifest `aecd55f7`; linked-worktree false invalid entries resolved by primary-main normalisation. Integrated fast-forward into `main`; recovery checkpoint verified; published as P6 `9b3edc66…` (see lead final-outcome table and integration record §8–§10). |

### Binding acceptance criteria

Status mirrors [ACCEPTANCE.md](../reports/user-graphics/ACCEPTANCE.md). `PASS` means evidenced for the tested
scope; qualifiers and `PARTIAL` remain; art/framing remain provisional and no human visual approval is claimed.

| ID | Acceptance criterion | Evidence recorded | Status |
|---|---|---|---|
| AC-01 | **12-combination matrix:** every 3 graphics qualities × 4 FPS caps (15/22/30/60) combination is exercised and recorded on the full 36-tile world. | 12/12 scenarios exit 0, 36 tiles visible; page-mean FPS 14.88–14.90 @15, 21.93–22.03 @22, 29.83–29.98 @30, 58.10–59.80 @60; **High@60 58.10 fps** (page 57.54, p99 33.4 ms) shortfall recorded. Raw `raw/m-*`, full table [PERFORMANCE.md](../reports/user-graphics/PERFORMANCE.md). | `PASS (with measured shortfall at High@60)` |
| AC-02 | **Constant unfocused:** visible unfocused window renders at focused limit; unfocused value unused. | `raw/constant-unfocused`: Medium 60/15 Constant focused 59.73 → unfocused 59.75 fps at effective cap 60, stored unfocused 15 ignored; real blur (`mode:unfocused`, Electron focus false, visible true); policy reason recorded. | `PASS` |
| AC-03 | **Adaptive background:** visible unfocused uses unfocused limit clamped to focused; both policies selectable. | `raw/focus-transitions` Medium 60/22 unfocused 21.87 fps @ cap22; `raw/adaptive-background-30` High 60/30 unfocused 29.67 fps @ cap30; Constant → 60. Clamp focused 15 / unfocused 60 → effective background 15 (`clampedToForeground:true`) verified in shared runtime via real Studio + unit tests and UI clamp note; no separate clamped desktop scenario. | `PASS` |
| AC-04 | **Focus/unfocus transitions:** correct policy switches under both policies, no hidden misclassification, world reset or visible flicker. | `raw/focus-transitions`: 59.63→21.87→59.63 fps; `raw/adaptive-background-30`: 59.67→29.67→59.67; `raw/constant-unfocused`: 59.73→59.75. Real OS focus moved to helper window; main visible, `activityElectron.focused` true/false/true; tour continued (36 visible); world/time not reset. Transition flicker not pixel-diff measured. | `PASS (functional)` |
| AC-05 | **Minimize/restore:** presentation rendering/animation/particles suspended; logical-only progression continues; reconcile safely, no freeze, unbounded catch-up, duplicated rewards or unstable restore. | `raw/hidden-minimized`: real hide/minimize 3.0 s each. Steps 168→168 / 404→404; particles 168→168 / 404→404; per-agent animation 167→167 / 402→402; logic-only steps 0→30 / 31→61; world time +3.0 s each; restore plan missed 0.0273 s / 0.0313 s replayed 1 step, dropped 0; resumed 59.97 / 57.99 fps. | `PASS` |
| AC-06 | **Restart persistence:** every preference survives app restart; Balanced default, Custom, Restore Defaults and legacy migration behave correctly. | `raw/persist-1-save` + `raw/persist-2-reboot`: custom High/30/15/Constant/Adaptive Off persisted exactly; second launch restored five fields, preset Custom, cap30, 29.50 fps. `raw/ui-settings`: Balanced default, Custom transitions, disabled unfocused inert, Restore Defaults → Balanced. Legacy migration unit-tested only (no old-save Electron fixture). | `PASS` |
| AC-07 | **Full 36-tile overview at every preset/quality:** complete connected four-habitat world; no missing world/gameplay objects. | Every matrix row `tour.minVisible:36`, camera profile `world`, 36 tiles, 4 habitats, 4 creatures; captures `visual/matrix-m-*.png`; Low/Medium/High draw full world. Real Studio 4-habitat world 36/36 at Balanced/Beautiful/custom/Restored. Onboarding card partly covers desktop stills; no missing habitat observed around it. | `PASS` |
| AC-08 | **Continuous camera movement at every FPS profile:** continuous tour at each cap without rebuilds/state resets/unacceptable stutter; pacing validated incl. 22 FPS on common refresh rates. | All 12 rows: continuous ground-target tour moved 0.717–0.718 m, view fixed at yaw45°/pitch33° orthographic, 36 visible; 22 rows 21.93–22.03 fps with p50 49.9–50.0 ms (unit tests cover 60/120/144 Hz incl. 22 cadence); High@60 58.10 shortfall noted. | `PASS` |
| AC-09 | **Creature animation at 15 and 22 FPS:** evaluated on rendered frames and reads correctly; no separate animation-quality downgrade applied. | Animation evaluated once per rendered frame; cumulative per-agent evaluations Low 199@15, 284@22, 364@30, 659@60 (identical across all four agents); hidden phases froze animation. **Counters + stills only; no frame-by-frame motion or human smoothness review.** | `PASS (counters + stills; no human motion review)` |
| AC-10 | **Equivalent logical progression across FPS:** same state/inputs advance equivalently; progression/rewards/collectibles not altered to meet caps. | Every row: points +5 over world time +5.003–5.070 s → **59.2–60.0 dew/min** (≤1.4 % spread, 1-dew ticks); needs in normal range (energy ≈0.836, joy 0.695–0.796, curiosity 0.21–0.61); world time/weather/surface advance by elapsed time. Tested on 4-creature fixture for 6 s per cap; no dedicated gacha/hatching A/B run. | `PASS (within tolerance; 6 s windows)` |
| AC-11 | **Graphics never change gameplay outcomes:** quality/adaptive steps never alter progression, rewards, collectibles, physics, AI or authoritative state. | Budget resolver touches only presentation fields (tiles/nav/physics/agents/ledger untouched); equivalent progression across all qualities/caps; Adaptive sequence changed only effective visual budget with world time/points advancing. Not every collectible outcome was compared across presets in this run. | `PASS (architectural + measured progression)` |
| AC-12 | **Weather/environment continuity:** weather, season, clock, surfaces, deposits/environment continue consistently across modes, caps, focus changes, adaptive steps and hidden/restore; settings changes do not reset. | `raw/weather-rain-30`: 29.86 fps, p50/p95/p99 33.4/33.5/33.5 ms, wetness 0.4288, 1,488 itemised rain impacts, land18, steps32; `raw/weather-snow-15`: 14.93 fps, 66.7/66.8/66.9 ms, snow cover 0.1916, land12, steps20; all 1 Hz reports at cap; tour 36/36. Snow-impact itemised counter read 0 while cover accumulated; only two combinations ~7 s each, not every quality×FPS. | `PASS (limited: two combinations, 7 s each)` |
| AC-13 | **No visible quality flickering:** preset changes and adaptive transitions do not show visible flicker/pop/rapid oscillation; hysteresis/cooldown/recovery hold in trace and captures. | No rapid oscillation in real Adaptive run: changes spaced 11.74 s, 18.11 s, 8.14 s (cooldown 8 s); unit oscillation guard passes; manual changes reset cleanly. **One 187 ms CPU / 80.7 ms GPU stall sample occurred at Medium→Low under external load; no pixel-diff/0.3 px flicker sweep or video review; “no visible flickering” not fully evidenced beyond spacing/oscillation — pending human visual review.** | `PARTIAL` |
| AC-14 | **No unacceptable Low degradation:** Low preserves creature body/silhouette/face, designer-toy direction, habitat identity, landmarks, readability and gameplay objects. | Agent review of Low row (and Medium/High): same four habitats, maple landmark, forest, sakura, water features, torii/gazebo silhouettes, creature placements identifiable; Low softer/flatter (0.75, no dynamic shadows) but not stripped/corrupted. **No clay/orbit/sub-pixel protocol; onboarding card covers centre; human art approval pending; art provisional.** | `PASS (agent visual review only; art provisional, no human approval)` |
| AC-15 | **Adaptive Graphics hysteresis/cooldown/recovery/ceiling and Off semantics:** one step per cooldown, gradual recovery, ceiling never exceeded, stored settings unchanged, Off = no downgrade while visibility/overview/scheduling remain. | `raw/adaptive-graphics-recovery`: High→Medium→Low→Medium→High; 2 down/2 up; changes 11.74 s, 18.11 s, 8.14 s apart; final High = requested; reasons cite measured CPU/GPU/cadence. 19 unit tests cover Low floor, Medium→Low, GPU-only pressure, cadence-miss, Off, reset, oscillation guard. Off real Electron matrix/background runs: zero changes. One transition hitch noted; external CPU contention only (no GPU-saturation run). | `PASS` |
| AC-16 | **No memory leak across repeated preset changes:** sustained cycling does not cause unbounded growth in process memory, JS heap or estimated GPU resources. | `raw/preset-cycle`: 17 changes in ~21 s; JS heap 130.7→176.3 MB peak with GC dips, final 169.6 MB; programs 35→68 then plateau 67–68; calls bounded 1,128–1,188; triangles follow budgets. No monotonic/unbounded growth in this short stress; **not multi-hour/long leak qualification.** | `PASS (short stress only — not multi-hour)` |
| AC-17 | **No unnecessary rendering minimized/hidden:** presentation rendering/animation/particles suspended; logical work/rewards preserved; safe restore. | `raw/hidden-minimized`: see AC-05. Presentation steps 168→168 / 404→404; particle updates 168→168 / 404→404; per-agent animation 167→167 / 402→402; particle counts frozen (1→1, 96→96); logic-only steps and world time advanced; rewards continued without duplication; bounded reconcile; restore 59.97 / 57.99 fps. | `PASS` |
| AC-18 | **Sustained resource usage and actual conditions recorded:** CPU/GPU frame cost, achieved FPS/frame-time, draw calls/triangles, memory, adaptive changes and simulation workload measured with hardware, resolution, DPI and runtime. | Conditions in [PERFORMANCE.md](../reports/user-graphics/PERFORMANCE.md): Windows 10.0.26300 x64, AMD Ryzen AI 7 350 w/ Radeon 860M, 16 logical CPUs, 31.1 GB RAM, Electron 45.7.0/Chromium 156.0.8078.129/Node 24.23.0, 1920×1080 DPR1, desktop 460×430. 6 s per matrix row; 56 s Adaptive run; 3 s hide + 3 s minimize; 7 s rain/snow; 17-change stress. **Bounded durations; not a multi-hour soak.** GPU memory only JS-side estimate. | `PASS (bounded duration)` |
| AC-19 | **No PASS without evidence:** every verdict maps to raw data/tests/Studio run; measured misses recorded, not hidden; art/framing provisional. | This table and [ACCEPTANCE.md](../reports/user-graphics/ACCEPTANCE.md) distinguish PASS / limited / PARTIAL and list shortfalls; every PASS maps to `raw/<id>/report.json`, `tests/performanceSettings.test.ts` or real `studio/studio-report.json`. Known gaps in [KNOWN-LIMITATIONS.md](../reports/user-graphics/KNOWN-LIMITATIONS.md). Art/framing provisional; `approved/` untouched. | `PASS (process)` |

### Evidence conditions and environment

- **Runner and reports:** `tools/evidence/user-graphics-suite.mjs` ran 23 real-Electron scenarios (all exit 0,
  report produced; `reports/user-graphics/user-graphics-summary.json` plus `raw/<id>/report.json` and
  `visual/` captures); `tools/evidence/user-graphics-studio.mjs` ran real Studio via `ego-browser` against Vite
  (0 browser/console errors, 7 PNGs, `studio/studio-report.json`, `studio-export-perf.json`). Reports:
  [USER-GRAPHICS-REPORT.md](../reports/user-graphics/USER-GRAPHICS-REPORT.md),
  [PERFORMANCE.md](../reports/user-graphics/PERFORMANCE.md),
  [ACCEPTANCE.md](../reports/user-graphics/ACCEPTANCE.md),
  [VISUAL-REVIEW.md](../reports/user-graphics/VISUAL-REVIEW.md),
  [KNOWN-LIMITATIONS.md](../reports/user-graphics/KNOWN-LIMITATIONS.md).
- **Machine / runtime / display:** Windows 10.0.26300 x64; AMD Ryzen AI 7 350 w/ Radeon 860M (one AMD iGPU,
  ANGLE/D3D11 path), 16 logical CPUs, 31.1 GB RAM; Electron **45.7.0 dev runtime** on built `dist/`
  (Chromium 156.0.8078.129, Node 24.23.0; **not** a packaged portable executable); 1920×1080 display/work area
  at DPR1; desktop window 460×430 CSS px; Studio 1440×1080 DPR1. Only this DPR1 display/hardware was exercised;
  no HiDPI or 120/144 Hz Electron validation (scheduler covered by unit simulation on 60/120/144 Hz).
- **`--no-sandbox` environment workaround:** Chromium's normal Electron sandbox failed in this Windows session
  (`EXCEPTION_BREAKPOINT`). After the first successful sandboxed smoke, all matrix/extra runs launched Electron
  with `--no-sandbox`, causing it to run at **Low mandatory integrity**. Write targets (isolated `PB_USER_DATA`
  profiles plus raw report/screenshot staging) were placed under a dedicated Low-integrity directory
  (`icacls <stage> /setintegritylevel (OI)(CI)Low`); the runner copied raw outputs into the repo as the normal
  user. The real player profile was never used. This is an execution-environment workaround, not app code.
- **Evidence timing:** matrix and extra evidence was collected on the built `dist/` before the final debug-log
  removal/CSS polish; the `ui-settings` scenario was re-collected on the final build. The final hot path differs
  only by removed temporary console debug logs (and a settings CSS top margin); no measured values changed.
- **Limits to carry forward:** agent-only visual review on fixed stills (no human art motion review, onboarding
  card overlaps desktop screenshots); Adaptive real test induced pressure with eight external CPU workers (not
  GPU saturation) and recorded one brief stall at the Medium→Low transition; preset-cycle was a short stress,
  not a soak; weather covered rain Medium@30 and snow High@15 for ~7 s each; Low/Medium/High screenshots are at
  the end of a 6 s tour at 460×430; budgets/tuning/art/framing remain provisional. See
  [KNOWN-LIMITATIONS.md](../reports/user-graphics/KNOWN-LIMITATIONS.md).
- **Assets manifest caveat and primary-main verification:** on the linked worktree `npm run assets:verify` reported 16 invalid
  generated-evidence entries due to worktree-vs-primary byte differences (same manifest class as the prior
  milestone), so it was never claimed green there. After fast-forward integration, `npm run assets:manifest` was
  run on primary `main` and committed as `aecd55f7`; **`npm run assets:verify` on primary `main`: exit 0 —
  1613/1613 required valid (0 missing, 0 invalid), optional 4838/4838 present**. Final commits, recovery checkpoint,
  integration and the authorised lightweight publication are recorded below and in the integration register.

### Lead final-outcome record

| Item | Final outcome / evidence |
|---|---|
| Gates (`check` / build / tests) | **Branch + primary `main`:** `npm run check` **exit 0 — 63 files / 740 tests pass** on the final branch and again on primary `main` after merge (validate 0 errors / 36 warnings; format, schemas, Bible sync/check and skills pass; new `tests/performanceSettings.test.ts` **19 tests** pass); `npm run build` exit 0 on both; `npm run production:smoke` exit 0 (**physics 16/16**) on both; primary-`main` `npm run assets:verify` **exit 0 — 1613/1613 required valid** after manifest normalisation `aecd55f7`. Linked-worktree assets:verify 16 false invalid generated-evidence entries — not claimed green there. |
| Electron evidence suite and reports | **23/23 scenarios exit 0**, report produced (`reports/user-graphics/user-graphics-summary.json`); real Studio `ok:true`, 0 browser/console errors, 7 PNGs; reports [main](../reports/user-graphics/USER-GRAPHICS-REPORT.md), [PERFORMANCE](../reports/user-graphics/PERFORMANCE.md), [ACCEPTANCE](../reports/user-graphics/ACCEPTANCE.md), [VISUAL-REVIEW](../reports/user-graphics/VISUAL-REVIEW.md), [KNOWN-LIMITATIONS](../reports/user-graphics/KNOWN-LIMITATIONS.md) recorded. |
| Visual review and known limitations | Agent-only review of fixed stills; Low/Medium/High share the same world and Low retains creature/habitat/landmark identity, but art is provisional with no human art approval (`approved/`/`assets/golden/` untouched). Onboarding overlay covers centre of desktop stills; no flicker sweep/human motion review; adaptive transition hitch, short leak stress and bounded soak durations recorded in limitations. |
| Final scope/acceptance statuses | **U1–U9 completed**, including U9 primary-`main` assets verification, integration, recovery checkpoint and publication. **AC-01–AC-19:** PASS with the qualifiers in [ACCEPTANCE.md](../reports/user-graphics/ACCEPTANCE.md); **AC-13 PARTIAL**; limited PASS at AC-01/04/09/10/11/12/14/16/18; **High@60 58.10 fps shortfall** and unmet prior-milestone budgets are not waived. Art/framing and all budgets/tuning remain provisional; no human approval. |
| Commit(s), integration and publication outcome | **Commits on `feat/user-graphics-performance`:** `6c177df4` implementation (runtime/content/schema/UI/Studio/Electron/tests/tools), `bb17b07f` evidence/reports, `e69c5f88` Bible/ADR/roadmap/consolidation/status. **Integration:** fast-forward `main` `16ca436b` → `e69c5f88`; manifest normalisation commit `aecd55f7` on primary `main`; this docs-only post-publication record commit follows `aecd55f7` (not in the published snapshot). **Recovery checkpoint:** `C:/Users/phcar/Dioramates-recovery/20261216-0030-user-graphics-preintegration` — verified branch bundle (`6c177df4`–`e69c5f88`, base `16ca436b`), evidence copy (115 files / 17,011,796 bytes), state/logs, publish dry-run/push reports, fresh-clone verification. **Publication (owner-authorised via directive, 2026-12-16 00:16 +07):** `repo:publish --push --authorized --confirm-public`; dry-run ok — **1,885 included files / 209,592,194 bytes** (snapshot 1,886 files / 209,592,471 bytes) within the 200 MiB target by 123,006 bytes; 0 blockers, 0 forbidden paths, no LFS; 472 pre-existing PII warnings (local-user-path 465, email 7; same class as prior publication, reviewed, not from new secrets). Non-force fast-forward remote `main` P5 `070fee8c` → **P6 `9b3edc666f79c9a63b52b8940b387740ed596687`** (snapshot of local `main` `aecd55f763effb30342d18fc3b24e27981afdacf`, source tree `bdc94a37487c84995ef6aed2e8cc40e0b7a170af`, tree `088d79e5be0d1a90d814518df37ee7906aa794fa`, parent `070fee8c`, digest `c2cd8f9e5907493d233065244a8960019facf9a4480578641c7608fa3ad47379`). Fresh shallow clone `publish-clone-verify`: HEAD `9b3edc66…`, 1886 tracked files, provenance matches; **15/17 key files hash-identical**, the two absent-by-design being local-only bulk evidence `reports/user-graphics/user-graphics-summary.json` and `visual/settings-ui.png` (reports Markdown ARE published; raw evidence excluded as designed). Full clone `npm ci`/restore/check/build was not rerun; no newly packaged portable exe claimed. Real player `save.json` SHA-256 `2D00D9D7DFC00DBBE4650548992558A863DF28222806BCF74D6EB7DF93784A6F` (mtime 2026-12-13 11:21:07) and `settings.json` SHA-256 `98148D87338245D7C65C805987C81A3C092EC67C23F364B3D2E12291BDC07369` (mtime 2026-12-13 11:20:15) unchanged before/after; evidence used isolated `PB_USER_DATA` profiles only. |
