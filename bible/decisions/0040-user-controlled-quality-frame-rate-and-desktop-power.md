# ADR 0040: User-controlled graphics quality, frame-rate limits and desktop power management

Status: proposed / implemented provisionally with evidence recorded (2026-12-15) — functional/policy acceptance evidenced for the tested scope; art, framing and numerical budgets remain provisional (no human art approval implied)
Date: 2026-12-15
Branch: `feat/user-graphics-performance` (worktree `user-graphics`, from `main` `16ca436b`)
Directive: owner **User-Controlled Graphics, Frame Rate & Desktop Power Management**, 2026-12-15 (priority core product requirement; approved design direction; Bible chapter 16, binding section “USER-CONTROLLED QUALITY & RESOURCE MANAGEMENT”)
Supersedes in part: ADR 0039 for the player-facing quality/tier and frame-limit controls and the active/ambient/eco auto schedule. Hidden rendering/simulation and the shared adaptive rendering foundation remain in force.

## Context

The world-scalability milestone (ADRs [0038](0038-orthographic-world-camera-and-chunked-world.md) and
[0039](0039-adaptive-runtime-and-desktop-power.md)) made the world one persistent orthographic 36-tile diorama,
added chunk/visibility/overview adaptation and introduced an automatic desktop power schedule: active 60 /
ambient 30 / eco 15 targets gated by the selected quality tier, with a player **Frame limit** of Auto / 60 / 30 /
15. Quality was inherited from the legacy tier list (`eco` / `low` / `medium` / `high`), and auto-quality could
step the tier up or down from measured frame time. The measured 36-tile overview (real Electron 45.7.0 on built
`dist/`, 460×430, medium, active) was ~58.86 fps with ~12.10 ms CPU frame, ~11.64 ms GPU, ~1,190 draw calls,
~3.37M triangles, ~2,501.6 MB working set and a ~471.22 MB JS-side GPU-resource **estimate**; the provisional
headline budgets were not met and single-mesh prop geometry was the measured bottleneck
(`reports/world-scalability/PERFORMANCE.md`). Those numbers describe the earlier baseline, not the controls
below.

The owner directive of 2026-12-15 (priority core product requirement, approved design direction) changes the
player contract. The player must be able to choose graphics quality and frame-rate limits **independently**, and
to prioritise beauty, smoothness or efficiency rather than accept one automatic policy. The binding requirements
are recorded in [Bible chapter 16](../16-world-architecture-camera-performance.md):

- Low / Medium / High graphics quality and 15 / 22 / 30 / 60 FPS render caps; focused and unfocused behaviour
  configured independently; both **Constant FPS** and **Adaptive Background FPS** background policies; optional
  **Adaptive Graphics** distinct from the background policy.
- Every quality mode supports the full connected 36-tile world, and graphics/frame-rate settings never alter
  gameplay progression, reward rates, collectible outcomes or authoritative world state.
- Low preserves creature identity and the designer-toy art direction; hidden/minimized windows avoid unnecessary
  rendering; every preference persists across restarts.

This ADR records the provisional technical decision for that contract. Art and framing remain provisional, and
every numerical budget and adaptive tuning value remains provisional product tuning even after measurement.
Implementation and real-Electron evidence are now recorded on the branch above; `content/desktop.json` is
authoritative for the machine values and `docs/ROADMAP.md` records the final status and evidence. Functional
and policy acceptance is evidenced for the tested scope; this is not human art approval and does not claim
unqualified visual, long-soak or packaged-executable acceptance.

## Decision

1. **Player control is independent and explicit; presets are starting points, not locks.**
   - The player controls three dimensions:
     - **Graphics quality:** `low` | `medium` | `high`.
     - **Render frame-rate limits:** `15 | 22 | 30 | 60` FPS for **Focused FPS** and, independently,
       **Unfocused FPS**, plus **Background policy:** `constant` | `adaptive`.
     - **Adaptive Graphics:** on | off — an optional performance-driven quality controller, separate from the
       background frame-rate policy.
   - **Focused** and **unfocused** mean OS window focus for a visible window, not the camera's focus-creature or
     focus-habitat operations. Hidden/minimized is a third state and is never treated as merely unfocused.
   - The initial product presets in `desktop.performance.presets` are:

     | Preset | Graphics quality | Stored focused FPS | Stored unfocused FPS | Background policy | Adaptive Graphics | Intent |
     |---|---|---:|---:|---|---|---|
     | **Eco** | Low | 22 | 15 | Adaptive | On | Efficiency |
     | **Balanced** (default) | Medium | 60 | 22 | Adaptive | On | Balanced default |
     | **Beautiful** | High | 30 | 22 | Adaptive | On | Beauty over maximum smoothness |
     | **Performance** | High | 60 | 60 | Constant | On | Smoothness while visible |

     Performance's stored `unfocusedFps` is 60, but under `constant` the unfocused value is inert: the focused
     limit applies while the window is visible regardless of focus. Balanced is the default and the target of
     **Restore Defaults**. Any manual deviation that no longer matches a built-in preset is shown as **Custom**;
     the built-in presets never disable the individual controls.
   - **Effective visible render limit:** a focused, visible window renders at `focusedFps` under either
     background policy. A visible, unfocused window renders at `focusedFps` when `backgroundPolicy` is
     `constant`, and at `min(unfocusedFps, focusedFps)` when it is `adaptive` — the unfocused value can lower the
     rate but is clamped so it can never exceed the focused limit. Under Adaptive, an unfocused value above the
     focused value is explained in the UI as clamped to the focused limit. A hidden/minimized window renders no
     presentation frames at all.

     | Window state | Rendering | Effective render limit |
     |---|---|---|
     | Visible + focused | Renders | `focusedFps` |
     | Visible + unfocused, background `constant` | Renders | `focusedFps` (unfocused FPS not used) |
     | Visible + unfocused, background `adaptive` | Renders | `min(unfocusedFps, focusedFps)` |
     | Hidden / minimized / tray-hidden | Rendering suspended; no presentation animation or particles | Not governed by focused/unfocused FPS caps; logical-only fixed-step progression continues, with safe reconciliation on restore |

   - **Caps are targets, not guarantees.** Actual achieved FPS depends on hardware, scene, quality, adaptive
     state and display refresh; evidence reports requested vs effective cap vs actual measured FPS. No
     acceptance claim may treat a cap as met without the measured result.

2. **Frame scheduling is presentation-only and simulation time is never hacked to meet a cap.**
   - A shared frame scheduler uses an accumulator over actual `requestAnimationFrame` deltas. It decides when a
     presentation frame is due from the effective interval and keeps the remainder. It must not busy-wait or
     spin, and must not slow, stretch or fake the simulation timescale to reach a target.
   - A 22 FPS target on a 60 Hz display is reached by alternating 2- and 3-vsync intervals according to the
     accumulator remainder, not by rounding to 20 or 30 FPS. Pacing at every cap, including 22 FPS on common
     refresh rates, is an acceptance requirement.
   - Logical world progression, physics and rewards advance on elapsed world time independent of rendered
     frame count (with bounded fixed-step updates while hidden); rewards accrue from elapsed-time ledger ticks,
     never from a frame count. Presentation animation follows render frames (15–60 Hz) and is suspended while
     hidden; no separate animation-quality downgrade is claimed or required. Logical progression, weather and
     environment continuity must remain equivalent across FPS profiles and quality modes.

3. **One validated, persisted settings object; legacy preferences migrate once and never drive the new runtime.**
   - The pure settings module (`src/core/performanceSettings.ts`) owns the shared types
     `GraphicsQuality = 'low' | 'medium' | 'high'`, `RenderFPS = 15 | 22 | 30 | 60`, `BackgroundPolicy =
     'constant' | 'adaptive'`, and `PerformanceSettings { graphicsQuality, focusedFps, unfocusedFps,
     backgroundPolicy, adaptiveGraphics: boolean }`. It also owns content-backed preset definitions/defaults,
     validation and normalisation, `Custom` matching, human-readable hints and one-time legacy migration. It
     contains no gameplay logic.
   - The stored player preference is a single `performance` object in Electron's `userData/settings.json`,
     written through the desktop shell. It is validated and normalised on load: missing/invalid fields fall
     back safely to defaults, malformed input never blocks startup, and a complete stored `performance` object
     wins over legacy hints. There is **no second player performance store**. The browser preview uses a
     `localStorage` fallback for the same single object only. Studio World Lab may keep its own
     authoring-preview Lab settings locally, but they are not player preferences, are not the desktop store
     and never feed the desktop runtime.
   - On first load after this milestone, legacy `quality` / `frameCap` preferences are migrated once into the
     new object. Legacy Player save fields `quality` and `frameCap` are retained only for migration and
     back-compatibility; they are never used to drive the new runtime. Changing a preset or any individual
     control persists all fields across restarts. Restore Defaults returns to Balanced. `Custom` is a derived
     indicator from comparing stored fields with the built-in presets, not a hidden extra performance mode.
   - Authoritative defaults and tuning live in `content/desktop.json`: `desktop.performance` for the default
     preset, preset values and adaptive controller tuning, and `desktop.graphics` for quality budgets. A safe
     fallback in the pure module mirrors the initial values. The existing `desktop.quality.tiers` block is
     retained as the legacy low-level authoring/selftest tier list; the new desktop path applies the
     `desktop.graphics` budgets directly, not the legacy tiers.

4. **Graphics quality is an inspectable, content-driven presentation budget; it never removes the world.**
   - Low, Medium and High are budgets for how the one persistent world is presented. All three support the
     full connected four-habitat / 36-tile world, including overview and continuous camera movement. No quality
     mode reduces world capacity, drops a habitat, tile, creature, landmark, collectible-bearing or
     gameplay-authoritative object, or changes logical simulation.
   - **Provisional content budgets in `desktop.graphics.presets`** (mirrored from the final worktree
     `content/desktop.json`; all values remain provisional product tuning and content is authoritative):

     | Resolution, shadows and fixed systems | Low | Medium | High |
     |---|---|---|---|
     | Render scale (× `devicePixelRatio`; effective pixel ratio capped at 2) | 0.75 | 0.9 | 1.0 |
     | Dynamic directional sun shadows | Off | On | On |
     | Shadow map size | 512 | 1024 | 2048 |
     | Prop shadow-caster budget | 0 | 160 | 4,096 (effectively all) |
     | Dynamic shadows in effective overview (`overviewShadows`) | Off | Off | Off |
     | Contact shadows | Baked, kept | Baked, kept | Baked, kept |
     | Ambient occlusion / post-processing | Unavailable under orthographic camera; off | Unavailable; off | Unavailable; off |
     | Anti-aliasing | MSAA fixed at renderer creation | MSAA fixed at renderer creation | MSAA fixed at renderer creation |
     | Texture resolution | Native shared texture set | Native shared set | Native shared set |

     | Scene density, effects and overview/LOD tuning | Low | Medium | High |
     |---|---|---|---|
     | Scatter / vegetation density (`vegetationDensity`) | 0.55 | 0.8 | 1.0 |
     | Overview scatter fraction (`overviewVegetationScale`) | 0.14 | 0.18 | 0.22 |
     | Particle density (`particleDensity`) | 0.5 | 0.75 | 1.0 |
     | Effect complexity (`effectComplexity`) | 0.5 | 0.75 | 1.0 |
     | Overview particle fraction (`overviewParticleScale`) | 0.25 | 0.30 | 0.35 |
     | Water ripple/impact quality (`waterComplexity`) | 0.5 | 0.8 | 1.0 |
     | Projected-size LOD1 threshold (`lod1BelowPx`) | 30 px | 24 px | 22 px |
     | Projected-size hide threshold (`hideBelowPx`) | 18 px | 14 px | 12 px |
     | LOD hysteresis (`hysteresisPx`) | 4 px | 3 px | 3 px |

   - **Unsupported or limited systems are declared, not faked.** Ambient occlusion/post-processing is
     unavailable under the orthographic World Camera (the pinned GTAO pass is perspective-only); it is off in
     every quality budget and no orthographic AO is claimed. MSAA is fixed at renderer creation and is not a
     per-preset toggle; render scale changes effective sampling. The renderer uses a shared native texture set
     with no runtime texture-downscale lever. Contact shadows remain baked and are not an independent runtime
     downgrade. Prop LOD remains the existing projected-size visibility policy (LOD1 is the real mesh without
     directional shadow casting; LOD2 hides low-importance decor), not authored lower-detail geometry. Low uses
     more aggressive LOD thresholds. Animation follows render frames and is suspended hidden; there is no
     separate animation-quality lever.
   - **Visual integrity is a constraint, not a trade-off.** Low must preserve every creature's body,
     silhouette and face, the designer-toy art direction, habitat identity, major landmarks, essential
     readability and gameplay objects. It is a softer, lighter presentation of the same diorama, not a
     placeholder, low-poly or different art style. Dynamic shadows may be off, scattering/effects lighter and
     resolution lower; hero silhouettes and landmarks stay. No quality or adaptive step may introduce visible
     quality flickering or unacceptable Low degradation. All art and framing remain provisional pending human
     review.

5. **Adaptive Graphics is optional, ceiling-bound and independent of Adaptive Background FPS.**
   - **On:** the effective graphics budget may step down only within the player's selected quality ceiling:
     High → Medium → Low; Medium → Low; Low stays Low. It never steps above the ceiling, never changes world
     capacity or gameplay, and never rewrites the stored preference or selected ceiling. Each change is at most
     one step per cooldown. Pressure is monitored over sustained windows from rAF cadence/CPU frame work and,
     where measurable, GPU timer time. Hysteresis requires multiple consecutive pressured windows before a
     downshift; a cooldown prevents rapid oscillation; recovery is gradual, stepping up one level after a calm
     period. The user's ceiling is never exceeded, including on recovery.
   - **Off:** there is no performance-driven graphics downgrade. Visibility/chunk culling, effective-overview
     coverage/LOD and frame scheduling remain in force; those are ordinary rendering policy, not a quality
     downgrade. Both settings keep gameplay and logical simulation identical.
   - **Final measured-scope provisional controller tuning in `desktop.performance.adaptive`** (content is
     authoritative; all values remain provisional product tuning even after the recorded tests):

     | Parameter | Value | Role |
     |---|---:|---|
     | `windowSeconds` | 2 | Length of one observation window |
     | `downshiftWindows` | 2 | Consecutive pressured windows required before one step down |
     | `downshiftLoadRatio` | 0.74 | Sustained CPU frame work above this fraction of the frame interval is pressure |
     | `gpuDownshiftRatio` | 0.90 | Sustained GPU timer time above this fraction of the interval is pressure, where the timer is measurable |
     | `intervalDownshiftRatio` | 1.12 | Sustained average rendered-frame interval above this multiple of the target interval counts as missed-cadence pressure |
     | `intervalCalmRatio` | 1.05 | Average rendered-frame interval within this multiple of the target interval counts as calm cadence |
     | `upshiftWindows` | 3 | Consecutive calm windows required before one step up |
     | `upshiftLoadRatio` | 0.72 | Sustained CPU and measurable GPU work below this fraction of the interval counts as calm |
     | `cooldownSeconds` | 8 | Minimum time between adaptive graphics changes |
     | `historyLimit` | 24 | Observation history retained by the controller |

     In the pure controller, pressure is missed cadence (average rendered-frame interval above
     `intervalDownshiftRatio × target interval`), CPU work above `downshiftLoadRatio × interval`, **or**
     measurable GPU time above `gpuDownshiftRatio × interval`. Calm requires the average interval within
     `intervalCalmRatio × target interval`, CPU below `upshiftLoadRatio × interval`, and, where measurable, GPU
     below the same ratio. A manual setting change resets adaptation to the new ceiling. These remain
     provisional tuning values; measured controller behaviour is recorded below and in the evidence reports.

6. **The normal player Settings surface becomes the Graphics & Performance page.**
   - The desktop app's **Settings** sheet is extended into a **Graphics & Performance** page accessible to
     normal players — not a Studio-only panel, hidden flag or developer option. It exposes preset chips for
     Eco / Balanced / Beautiful / Performance with a **Custom** indicator, **Graphics quality**
     (Low / Medium / High), **Focused frame limit** (Focused FPS: 15 / 22 / 30 / 60), **Background
     behaviour** (Background policy: Constant / Adaptive), **Unfocused frame limit** (Unfocused FPS:
     15 / 22 / 30 / 60), **Adaptive Graphics** (On / Off) and **Restore Defaults**, with human-readable impact
     hints. Under Constant, the Unfocused frame-limit control is disabled or hidden with a clear explanation
     that the focused limit applies while visible. Under Adaptive, an unfocused value above the focused value
     is shown with the clamp explanation. Existing sound, click-through and always-on-top controls remain
     available below; they are not removed by this page.
   - Changing any individual setting gives immediate, persisted effect and updates the Custom indicator
     honestly. Restore Defaults returns every performance field to Balanced. UI controls must not imply a
     guarantee of achieved FPS.

7. **Studio World Lab shares the controls and policy and reports honest diagnostics.**
   - The shared runtime/policy layer (`src/world/performanceRuntime.ts`) is used by both desktop and Studio.
     Pure window-activity/frame-policy, accumulator scheduling and adaptive-controller helpers live in
     `src/core/performancePolicy.ts`; the
     runtime resolves effective caps/quality, applies budgets to the one world and runs the adaptive graphics
     controller. The desktop and Studio do not fork the maths. Studio remains an authoring viewport: its
     numbers are authoring diagnostics, not proof that a desktop render cap is met. Actual FPS caps are
     validated in the real Electron desktop loop. Studio World Lab uses the shared runtime with
     authoring-preview activity states and its own local preview persistence; those preview settings are not
     the player store and never drive the desktop window.
   - Studio **World Lab** is extended with the shared settings/preset controls and diagnostics: requested FPS
     cap, effective FPS cap, actual measured FPS, frame-time distribution, focus/visibility state, selected
     graphics preset, effective budget, adaptive quality changes, draw calls, triangles, CPU workload, GPU
     timing where measurable, process memory in the desktop shell (JS heap in Studio) and simulation workload.
     The existing GPU-memory figure remains a documented JS-side **estimate** and is labelled as an estimate,
     never reported as measured GPU memory. Unmeasurable timers or memory readings are shown as unavailable,
     not fabricated.

8. **Acceptance is evidenced for the tested scope; limitations stay visible.**
   - The real-Electron suite `tools/evidence/user-graphics-suite.mjs` completed 23/23 scenarios (exit 0,
     report produced) on the Electron 45.7.0 dev runtime against built `dist/`, and the real Studio run
     `tools/evidence/user-graphics-studio.mjs` completed `ok:true` with 0 browser/console errors and 7
     captures. Reports under `reports/user-graphics/` ([main report](../../reports/user-graphics/USER-GRAPHICS-REPORT.md),
     [PERFORMANCE](../../reports/user-graphics/PERFORMANCE.md), [ACCEPTANCE](../../reports/user-graphics/ACCEPTANCE.md),
     [VISUAL-REVIEW](../../reports/user-graphics/VISUAL-REVIEW.md), [KNOWN-LIMITATIONS](../../reports/user-graphics/KNOWN-LIMITATIONS.md)),
     raw evidence in `raw/`, `visual/` and `studio/`, and the matrices in
     [docs/ROADMAP.md](../../docs/ROADMAP.md) and the
     [integration record](../../docs/consolidation/2026-12-15-user-graphics.md) carry the measured values and
     conditions.
   - The 12-combination matrix (full 36-tile world + continuous camera tour, Adaptive Graphics Off, Adaptive
     background, 460×430, DPR1) recorded page-mean FPS **14.88–14.90 at 15, 21.93–22.03 at 22, 29.83–29.98 at
     30 and 58.10–59.80 at 60**. All 15/22/30 rows are essentially on target; the 60 rows are 58.10–59.80,
     with High@60 at **58.10 fps a small shortfall** against the 60 target and one 33.4 ms p99 sample. Draw
     calls 1,131–1,188, triangles 3.28–3.39M and working set 2.44–2.54 GB remain dominated by prop geometry —
     the earlier structural bottleneck, not a target of these controls.
   - Real focus/blur runs recorded focused→unfocused→focused transitions under Adaptive (Medium
     59.63→21.87→59.63 fps; High 59.67→29.67→59.67) and Constant unfocused (Medium focused 59.73→unfocused
     59.75 at the 60 cap, stored unfocused 15 ignored). Hide and minimize each suspended presentation
     (steps, particles and animations frozen) while logical-only steps advanced and world time increased by
     3.0 s; restore reconciled 0.0273 s / 0.0313 s in one bounded step. Two-launch persistence restored
     custom High/30/15/Constant/Adaptive Off and measured 29.50 fps (page 29.65) at cap 30. Under real
     external CPU contention, Adaptive Graphics stepped High→Medium→Low, then recovered Low→Medium→High
     within cooldown, ending at the requested High ceiling.
   - **Qualified limits:** every functional/policy criterion is evidenced for the tested scope, with limited
     PASS where noted (agent-only visual review, no continuous flicker protocol, one brief CPU/GPU stall
     sample during the Medium→Low transition under CPU contention, short preset-cycle stress only, no long
     soak). Evidence was collected on built `dist/` before the final debug-log removal/CSS polish; the UI
     scenario was re-collected on the final build, whose hot path differs only by removed temporary debug logs
     and a settings CSS top margin. The suite launched Electron with `--no-sandbox` after the first
     sandboxed smoke because this Windows session's Chromium sandbox was unavailable (Electron ran at Low
     integrity; isolated profiles/raw staging under a dedicated Low-integrity directory). Results describe
     this Electron dev runtime on `dist/` (not a packaged portable executable), one AMD iGPU at DPR1; art
     and framing remain provisional and no human art approval is implied.

## Consequences

- **The player gets direct, understandable control.** Quality, focused/unfocused limits, background policy
  and Adaptive Graphics are independent; presets are convenient starting points; manual choices stay Custom;
  every preference is persisted in one place and survives restart. The earlier automatic active/ambient/eco
  schedule, automatic tier stepping and Auto/60/30/15 player Frame limit are superseded as player-facing
  policy; legacy values survive only for migration/back-compat and legacy authoring tiers remain in content.
- **The one-runtime and gameplay-neutrality rules stay intact.** Desktop and Studio share settings/policy
  code; graphics and frame rate change only presentation and render scheduling. All 36-tile content stays in
  every quality mode, and rewards, progression, collectibles, physics and authoritative weather/environment
  state stay independent of rendered frames. Any evidence of outcome drift with quality or FPS is a defect to
  fix, not an accepted trade-off.
- **The existing performance risk is not erased by adding controls.** In the 36-tile matrix, draw calls
  (1,131–1,188), triangles (3.28–3.39M) and working set (2.44–2.54 GB) remain dominated by prop geometry.
  The 15/22/30 rows held their caps, but the 60 rows measured 58.10–59.80 fps, with High@60 at 58.10 a small
  shortfall against the 60 target; presets and Adaptive Graphics are visual/performance trade-offs, not a
  structural optimisation of the prop mesh bottleneck or a pass of the earlier provisional budgets.
- **Fixed limits and honest gaps are visible.** No orthographic AO/post, fixed MSAA, native textures only, baked
  contact shadows, no separate animation-quality downgrade, visibility LOD rather than authored LOD geometry,
  and an estimated (never measured) GPU-memory figure are declared in the budgets and diagnostics. The Studio
  is not a substitute for desktop validation.
- **Art and framing remain provisional.** Low, Medium, High and adaptive steps change what the diorama looks
  like; a technical pass or benchmark is not human art approval. No `approved/` entry, `assets/golden/` file or
  `meta.status: approved` is created or changed by this work.
- **Status and evidence move through the lead.** The work is implemented provisionally with evidence recorded
  on `feat/user-graphics-performance`; final commits, integration and any publication are recorded by the lead
  in the roadmap addendum, the integration record `docs/consolidation/2026-12-15-user-graphics.md` and the
  integration register. Numerical budgets, tuning, art and framing remain provisional.

## Related

- [Bible chapter 16](../16-world-architecture-camera-performance.md), binding section **USER-CONTROLLED
  QUALITY & RESOURCE MANAGEMENT**; pillars 5–7 remain the foundation for adaptive rendering, desktop
  efficiency and visual integrity.
- [ADR 0039](0039-adaptive-runtime-and-desktop-power.md) (adaptive runtime and desktop power; player-facing
  controls superseded in part by this decision), [ADR 0038](0038-orthographic-world-camera-and-chunked-world.md)
  (camera, chunks and four-habitat world; capacity applies to every quality mode).
- [ADR 0009](0009-desktop-shell.md) (desktop shell and adaptive quality; player controls superseded),
  [ADR 0019](0019-measure-gpu-time-and-alternate-builds.md) (measure GPU time), [ADR 0037](0037-autumn-hollow-atmosphere-and-reflection.md)
  (water sheen and atmosphere kept across quality modes), [ADR 0035](0035-owner-tree-library-mandatory-reuse.md)
  (owner-tree reuse remains mandatory at every quality).
- [docs/ROADMAP.md](../../docs/ROADMAP.md) (binding acceptance criteria, results and statuses),
  [docs/consolidation/2026-12-15-user-graphics.md](../../docs/consolidation/2026-12-15-user-graphics.md)
  (integration record, policy tables, measured matrices and limitations), [chapter 09](../09-ux-ui-desktop.md)
  (desktop/Studio surfaces), [reports/user-graphics/](../../reports/user-graphics/USER-GRAPHICS-REPORT.md)
  (measured evidence: main report, PERFORMANCE, ACCEPTANCE, VISUAL-REVIEW, KNOWN-LIMITATIONS and raw data).
