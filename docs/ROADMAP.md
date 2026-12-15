# Development Roadmap — Pocket Biomes

**Status owner: lead.** This is the living development roadmap for Pocket Biomes. It records where the project
is now and the phased plan for the owner's **World Architecture, Camera & Performance Philosophy** directive
of 2026-12-15 (Bible [chapter 16](../bible/16-world-architecture-camera-performance.md), ADRs
[0038](../bible/decisions/0038-orthographic-world-camera-and-chunked-world.md) and
[0039](../bible/decisions/0039-adaptive-runtime-and-desktop-power.md)).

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
| **H01 — forest** (`forest-glade`) | integrated; art provisional | The original 3×3 diorama on the shared `PocketWorld`. `moonbell-springs` (Moonbell Springs) is also integrated as an early registered scene; its Moonbell tree is the documented provisional placeholder pending an owner-supplied GLB. |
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
