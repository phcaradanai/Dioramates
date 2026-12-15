# User-Controlled Graphics, Frame Rate & Desktop Power — integration record (2026-12-15)

**Owner:** lead agent (implementation and evidence); evidence-filled record prepared by `docs-user-graphics` from the final reports/raw evidence (`docs-user-graphics` did not run the gates or interpret raw telemetry beyond the recorded results). **Directive:** owner **User-Controlled Graphics, Frame Rate & Desktop Power Management**, 2026-12-15 (priority core product requirement, approved design direction; Bible chapter 16 binding section “USER-CONTROLLED QUALITY & RESOURCE MANAGEMENT”). **Worktree:** `C:\Users\phcar\Dioramates-worktrees\user-graphics` (branch `feat/user-graphics-performance`, from `main` `16ca436b`). **Status at this record:** implemented provisionally with evidence recorded; functional/policy acceptance is evidenced for the tested scope, including the measured High@60 shortfall and limited qualifiers below. **Art and framing remain provisional — no human art approval; numerical budgets and adaptive tuning remain provisional product tuning.** Final commits, integration, recovery checkpoint and any publication are **to be recorded by the lead** (placeholders in §8–§9); no commit, merge, checkpoint or remote publication is claimed here. Summary: [USER-GRAPHICS-REPORT.md](../../reports/user-graphics/USER-GRAPHICS-REPORT.md), [PERFORMANCE.md](../../reports/user-graphics/PERFORMANCE.md), [ACCEPTANCE.md](../../reports/user-graphics/ACCEPTANCE.md), [VISUAL-REVIEW.md](../../reports/user-graphics/VISUAL-REVIEW.md), [KNOWN-LIMITATIONS.md](../../reports/user-graphics/KNOWN-LIMITATIONS.md); statuses: [docs/ROADMAP.md](../ROADMAP.md#addendum--user-controlled-graphics-frame-rate--desktop-power-owner-directive-2026-12-15).

## 1. Directive summary

The owner requires that a player can control graphics quality and frame-rate limits **independently** and can prioritise beauty, smoothness or efficiency. The desktop game provides:

- **Graphics quality:** Low / Medium / High.
- **Render caps:** 15 / 22 / 30 / 60 FPS.
- **Window behaviour:** independently configured focused and unfocused limits; **Constant FPS** and **Adaptive Background FPS** policies; both selectable, with Adaptive's unfocused limit clamped so it never exceeds the focused limit.
- **Adaptive Graphics:** optional, separate from the background policy; when On, performance-driven budget reductions happen only within the player's selected quality ceiling; when Off, there is no performance-driven downgrade while visibility culling, overview coverage/LOD and frame scheduling remain.
- **Presets:** Eco / Balanced (default) / Beautiful / Performance; manual changes show **Custom**; Restore Defaults returns to Balanced.
- **Normal-player Settings page:** the desktop Settings sheet becomes **Graphics & Performance**, retaining sound, click-through and always-on-top below. Focused/unfocused frame limits, background behaviour, Adaptive Graphics and Restore Defaults are exposed with plain-language impact hints; Unfocused is disabled/explained under Constant; the clamp is explained under Adaptive.
- **Full world at every quality:** every mode supports the full connected 36-tile world; no quality mode or adaptive step removes a habitat, tile, creature, landmark, collectible-bearing or gameplay-authoritative object. Low preserves creature body, silhouette and face, the designer-toy art direction, habitat identity, major landmarks and essential readability.
- **Gameplay neutrality:** graphics and frame-rate settings never alter gameplay progression, reward rates, collectible outcomes, physics, AI or authoritative world state. Logical progression and rewards follow elapsed world time, not rendered frame count.
- **Hidden/minimized:** distinct from unfocused; presentation rendering (and presentation animation/particles) is suspended; logical-only fixed-step progression continues at 2 Hz; safe reconciliation on restore.
- **Persistence:** every preference persists across restarts in one validated settings object; legacy quality/frame-cap values migrate once; legacy fields never drive the new runtime.
- **Studio World Lab:** extended with shared settings/preset controls and honest diagnostics (requested/effective/measured FPS, frame-time distribution, focus/visibility, preset/effective budget, adaptive changes, draw calls, triangles, CPU, GPU where measurable, process memory/JS heap, simulation workload; estimated GPU memory stays clearly labelled an estimate). Actual desktop FPS caps are validated in the real Electron loop; Studio is an uncapped authoring viewport.

**Binding standard:** [Bible chapter 16 → USER-CONTROLLED QUALITY & RESOURCE MANAGEMENT](../../bible/16-world-architecture-camera-performance.md#user-controlled-quality--resource-management). **Provisional technical decision:** [ADR 0040](../../bible/decisions/0040-user-controlled-quality-frame-rate-and-desktop-power.md). **Acceptance criteria, results and statuses:** [docs/ROADMAP.md, addendum](../ROADMAP.md#addendum--user-controlled-graphics-frame-rate--desktop-power-owner-directive-2026-12-15).

## 2. Architecture and files

Final worktree files observed for this record. Module names are as implemented; source files are authoritative. “Present” is not a test result; gates are in §7.

| Area | Path | Responsibility / final state |
|---|---|---|
| Pure settings | `src/core/performanceSettings.ts` | Shared types (`GraphicsQuality`, `RenderFPS`, `BackgroundPolicy`, `PerformanceSettings`), content-backed presets/defaults + safe fallback, validation/normalisation, `Custom` matching, hints, one-time legacy migration. Present. |
| Pure performance policy | `src/core/performancePolicy.ts` | Window activity → frame policy (`resolveFramePolicy`: focused/unfocused/hidden, Constant/Adaptive, clamp); accumulator `FrameScheduler`; adaptive-graphics controller state with hysteresis/cooldown/recovery, ceiling-bound quality steps, and cadence/CPU/GPU pressure (final tuning in §3.4). Present. |
| Shared runtime | `src/world/performanceRuntime.ts` | `PerformanceRuntime`: applies effective graphics budgets to the one `PocketWorld`; resolves frame policy from settings + activity; exposes the frame scheduler, adaptive observation, measured diagnostics, player UI snapshot and reset/update methods. Present. |
| Content and schema | `content/desktop.json`, `src/core/schema.ts`, `schemas/desktop.schema.json` | `desktop.graphics` (Low/Medium/High inspectable budgets, default `medium`) and `desktop.performance` (default preset `balanced`, four presets, final 10-field adaptive tuning). Legacy `desktop.quality.tiers` retained as low-level authoring content. Final values in §3; schema regenerated. |
| Desktop shell, store and bridge | `electron/main.cjs`, `electron/preload.cjs` | Persists/loads the one `performance` object in Electron `userData/settings.json`; migrates legacy quality/frame-cap hints; exposes the `pb.performance` page bridge and evidence hooks/flags; forwards shell activity/settings; selftest environment/UI automation hooks. Present. |
| Desktop loop | `src/desktop/main.ts` | Integrates `PerformanceRuntime` with the rAF loop and real focus/blur/hidden/minimize signals; frame scheduling at the effective cap; graphics budget application; elapsed-world-time progression; diagnostics per-second report and desktop evidence instrumentation. Present. |
| Player UI | `src/desktop/player/index.ts`, `src/desktop/player/ui.css` | Settings sheet title is **Graphics & Performance**; preset chips + Custom indicator; Graphics quality; Focused frame limit; Background behaviour; Unfocused frame limit (disabled under Constant with explanation, clamp callout); Adaptive Graphics; effective-state status; Restore Defaults; existing Window & sound controls retained below. Verified by 11 real Electron clicks. |
| World presentation | `src/world/world.ts`, `src/world/adaptiveRuntime.ts`, `src/world/agent.ts`, `src/core/anim.ts`, `src/world/worldCamera.ts` | `applyGraphicsBudget` / graphics budget on the world; shadow map/caster budget, scatter/particle/effect/water/overview/LOD consult the active budget; presentation work counters and presentation flag for animation/rig; camera helper for scripted evidence tours. Present. |
| Studio World Lab | `src/studio/panels/worldLab.ts` (and related Studio UI/styles) | **Graphics & Performance — shared runtime (ADR 0040)** card: shared `PerformanceRuntime`, settings/preset controls, activity preview (focused/unfocused/hidden), live diagnostics readout and export fields. Studio is explicitly an uncapped authoring viewport; process working set is unavailable there (JS heap shown); GPU-resource estimate is labelled JS-side estimate, never measured GPU memory. Preview state uses separate local persistence and never the desktop player store. |
| Tests | `tests/performanceSettings.test.ts` | 19 tests covering settings/presets/default/Custom, validation and legacy migration, inspectable budgets/fixed systems, frame policy Constant/Adaptive/clamp, rAF scheduling on 60/120/144 Hz including 22 FPS cadence, adaptive Low floor/hysteresis/cooldown/recovery/GPU-only and cadence-miss pressure/Off/reset/oscillation guard. Pass on the final branch (63 files / 740 tests overall). |
| Evidence harness and reports | `tools/evidence/user-graphics-suite.mjs`, `tools/evidence/user-graphics-studio.mjs`; `reports/user-graphics/` | 23 real-Electron scenarios (23/23 exit 0, report produced) and real Studio automation (`ok:true`, 0 browser/console errors, 7 PNGs). Reports: [USER-GRAPHICS-REPORT.md](../../reports/user-graphics/USER-GRAPHICS-REPORT.md), [PERFORMANCE.md](../../reports/user-graphics/PERFORMANCE.md), [ACCEPTANCE.md](../../reports/user-graphics/ACCEPTANCE.md), [VISUAL-REVIEW.md](../../reports/user-graphics/VISUAL-REVIEW.md), [KNOWN-LIMITATIONS.md](../../reports/user-graphics/KNOWN-LIMITATIONS.md); raw JSON/logs/captures in `raw/`, `visual/`, `studio/`. |

### 2.1 Documentation files in this handoff

| Path | Change in this documentation handoff |
|---|---|
| `bible/16-world-architecture-camera-performance.md` | Added the binding `## USER-CONTROLLED QUALITY & RESOURCE MANAGEMENT` section, owner-directive blockquote, top cross-references and supersession notes; final tuning/status/evidence links updated; all prior pillar/mapping text retained. |
| `bible/decisions/0040-user-controlled-quality-frame-rate-and-desktop-power.md` | New ADR 0040, now final status with recorded evidence; final adaptive tuning values and evidence summary; art/framing/budgets remain provisional. |
| `bible/decisions/0039-adaptive-runtime-and-desktop-power.md` | Added explicit “Superseded in part by ADR 0040” note at top; historical Decision/Consequences text kept intact. |
| `bible/decisions/README.md` | ADR 0040 row added to generated `adr-index` in generator-exact form and updated to the ADR’s final status text; `bible:check` passes per final gate. |
| `bible/09-ux-ui-desktop.md` | Short pointer to Graphics & Performance Settings page; historical/legacy labels for old Auto/Frame-limit/tier prose; generated blocks untouched. |
| `bible/README.md` | **Unchanged:** it lists chapters but no ADR list/count; generated status table untouched. |
| `docs/ROADMAP.md` | Addendum filled with final statuses, measured outcome, U1–U9, AC-01–AC-19 results/statuses, conditions and lead final-outcome table. Existing milestones/results untouched. |
| `docs/consolidation/2026-12-15-user-graphics.md` | This evidence-filled integration record. |
| `docs/consolidation/INTEGRATION-STATUS.md`, `docs/consolidation/RECOVERY.md`, `AGENTS.md` | Additive final register/status/recovery entries; checkpoint path, commits and publication remain for lead. |

## 3. Policy tables

All values below mirror the final `content/desktop.json` and were the values tested. Numerical budgets and
adaptive tuning remain **provisional product tuning**; `content/desktop.json` is authoritative.

### 3.1 Presets (`desktop.performance.presets`)

| Preset | Graphics quality | Stored focused FPS | Stored unfocused FPS | Background policy | Adaptive Graphics | Intent |
|---|---|---:|---:|---|---|---|
| **Eco** | Low | 22 | 15 | Adaptive | On | Efficiency |
| **Balanced** (default) | Medium | 60 | 22 | Adaptive | On | Balanced default |
| **Beautiful** | High | 30 | 22 | Adaptive | On | Beauty over maximum smoothness |
| **Performance** | High | 60 | 60 | Constant | On | Smoothness while visible |

Manual deviation from a built-in combination shows **Custom**; built-in presets do not lock the controls.
Restore Defaults returns to Balanced. Performance's stored `unfocusedFps` is 60, but under Constant it is inert:
the focused limit (60) applies to any visible window regardless of focus. `Custom` is derived, not stored.
Balanced was verified as the default and Restore Defaults target in the real UI; Eco and Beautiful were clicked
in the real Studio/Electron UI. Exact named Performance and Eco Adaptive-on runs were not separately run for
30–60 s; their settings are covered by matrix rows (Adaptive off) and the Adaptive High@60 run.

### 3.2 Effective visible policy (`resolveFramePolicy`)

| Window state | Rendering | Effective render limit |
|---|---|---|
| Visible + focused | Renders | `focusedFps` (either background policy) |
| Visible + unfocused, background `constant` | Renders | `focusedFps`; unfocused FPS not used |
| Visible + unfocused, background `adaptive` | Renders | `min(unfocusedFps, focusedFps)`; UI explains when the configured unfocused value is clamped |
| Hidden / minimized / tray-hidden | Rendering suspended; no presentation animation or particles | Not governed by focused/unfocused caps; logical-only fixed-step progression at 2 Hz + bounded reconciliation on restore |

Focused/unfocused refer to OS window focus for a visible window. Hidden/minimized is a third state. Caps are
targets, not guarantees; measured results are in §4. Real Electron focus runs used a helper window to hold OS
focus while the diorama window stayed visible, not synthetic activity messages.

### 3.3 Graphics quality budgets (`desktop.graphics.presets`)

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

Fixed limits: orthographic AO/post unavailable and off in every quality; MSAA fixed at renderer creation;
shared native texture set with no runtime downscale; contact shadows baked; prop LOD remains
visibility/importance LOD (LOD1 = real single-mesh GLB without directional shadow casting; LOD2 hides
low-importance decor; hero/landmark and identity props keep protections), not authored lower-detail geometry;
water shader features are unchanged (only the ripple/impact quality scalar); animation evaluation follows render
frames 15–60 Hz and is suspended hidden, with no separate animation-quality downgrade. Overview disables dynamic
shadows at every quality; Medium/High dynamic shadows apply outside the overview guard. The effective budgets
were observed per matrix row: pixel ratio 0.75/0.90/1.00; Low shadows off, Medium 1024/160, High 2048/4096.

### 3.4 Adaptive Graphics (`desktop.performance.adaptive`)

When Adaptive Graphics is **On**, the selected quality is a ceiling. Effective quality may step High → Medium →
Low, Medium → Low, or stay Low; at most one step per cooldown; recovery is one step after calm; the ceiling is
never exceeded and stored settings are not rewritten. A manual setting change resets adaptation to the new
ceiling. When **Off**, there is no performance-driven downgrade; visibility culling, overview coverage/LOD and
frame scheduling remain. Final tuning tested on 2026-12-15:

| Parameter (`desktop.performance.adaptive`) | Final value (provisional tuning) | Role |
|---|---:|---|
| `windowSeconds` | 2 | Length of one observation window |
| `downshiftWindows` | 2 | Consecutive pressured windows required before one step down |
| `downshiftLoadRatio` | 0.74 | Sustained CPU frame work above this fraction of the frame interval is pressure |
| `gpuDownshiftRatio` | 0.90 | Sustained GPU timer time above this fraction of the interval is pressure where measurable |
| `intervalDownshiftRatio` | 1.12 | Sustained average rendered-frame interval above this multiple of the target interval counts as missed-cadence pressure |
| `upshiftWindows` | 3 | Consecutive calm windows required before one step up |
| `upshiftLoadRatio` | 0.72 | Sustained CPU and measurable GPU work below this fraction of the interval counts as calm |
| `intervalCalmRatio` | 1.05 | Average rendered-frame interval within this multiple of the target interval counts as calm cadence |
| `cooldownSeconds` | 8 | Minimum time between adaptive graphics changes |
| `historyLimit` | 24 | Observation history retained by the controller |

Pressure = missed cadence (average interval > `intervalDownshiftRatio × target interval`) **or** CPU work >
`downshiftLoadRatio × interval` **or** measurable GPU time > `gpuDownshiftRatio × interval`. Calm = average
interval ≤ `intervalCalmRatio × target interval` **and** CPU < `upshiftLoadRatio × interval` **and**, where
measurable, GPU < the same ratio. Measured real pressure/recovery trace: §4.2/§4.3 AC-15.

### 3.5 Persistence and migration

- **Store:** one player `performance` object (`graphicsQuality`, `focusedFps`, `unfocusedFps`,
  `backgroundPolicy`, `adaptiveGraphics`) in Electron `userData/settings.json`, written through the desktop
  shell. No second player performance store; browser preview uses a `localStorage` fallback for the same desktop
  object only. Studio World Lab keeps its own authoring-preview state locally; it is not a player preference and
  never feeds the desktop runtime.
- **Defaults/restore:** new or invalid/missing settings start at Balanced; Restore Defaults resets to Balanced;
  invalid fields normalise safely and malformed input never blocks startup. Balanced default, manual Custom and
  Restore Defaults were verified by the real 11-click UI run.
- **Legacy:** old `quality`/`frameCap` preferences migrate once; a stored `performance` object wins over legacy
  hints; legacy Player-save `quality`/`frameCap` fields remain only for migration/back-compat and never drive
  the new runtime. Migration mapping (eco→Eco, high→Performance, frameCap→focusedFps) is covered by unit tests;
  no real old-save fixture was launched in Electron.
- **Restart:** every preference survives closing and reopening the app — verified by `raw/persist-1-save` /
  `raw/persist-2-reboot` and the UI default/Restore checks (AC-06).

## 4. Acceptance test matrix and results

All results below are from the evidence recorded 2026-12-15 and match [ACCEPTANCE.md](../../reports/user-graphics/ACCEPTANCE.md)
and [PERFORMANCE.md](../../reports/user-graphics/PERFORMANCE.md). Conditions: Electron 45.7.0 dev runtime on built
`dist/` launched with `--no-sandbox` (session workaround), Windows 10.0.26300 x64, AMD Ryzen AI 7 350 w/ Radeon
860M, 16 logical CPUs, 31.1 GB RAM, 1920×1080 DPR1, desktop window 460×430, four-habitat/36-tile world, autumn
16.2 h, fixed orthographic yaw 45°/pitch 33°, camera tour. Raw evidence: `reports/user-graphics/raw/<id>/report.json`,
aggregate `reports/user-graphics/user-graphics-summary.json`.

### 4.1 Twelve-combination matrix — 3 graphics qualities × 4 focused FPS caps

Cells show **graph-measured fps (page mean fps)** over the measured window; settings per row:
`adaptiveGraphics:false` (so the requested budget is measured unchanged), background policy Adaptive, unfocused
22, focused cap = column, camera focused, tour on. 12/12 scenarios exited 0 on the full 36-tile world.

| Graphics quality \ focused cap | 15 FPS | 22 FPS | 30 FPS | 60 FPS |
|---|---|---|---|---|
| **Low** | 14.90 (14.99) | 22.03 (22.01) | 29.98 (29.98) | 59.80 (59.95) |
| **Medium** | 14.88 (14.99) | 21.93 (22.00) | 29.92 (29.98) | 59.78 (59.94) |
| **High** | 14.88 (14.99) | 21.93 (21.99) | 29.83 (29.98) | **58.10 (57.54)** |

**Measured detail (same 12 rows):**

| Quality | Cap | Interval p50 / p95 / p99 (ms) | CPU frame mean (ms) | GPU timer mean (ms) | Draw calls | Triangles | JS heap mean / working set mean (MB) | Tour moved / min visible tiles |
|---|---:|---|---:|---:|---:|---:|---|---|
| Low | 15 | 66.7 / 69.5 / 70.4 | 21.47 | 14.52 | 1,131 | 3,283,436 | 142.0 / 2,507.9 | 0.717 m / 36 |
| Low | 22 | 50.0 / 50.9 / 52.2 | 22.72 | 15.14 | 1,132 | 3,284,918 | 143.7 / 2,497.7 | 0.717 m / 36 |
| Low | 30 | 33.4 / 34.2 / 35.5 | 14.85 | 11.92 | 1,131 | 3,284,018 | 151.0 / 2,510.7 | 0.717 m / 36 |
| Low | 60 | 16.7 / 17.2 / 17.3 | 12.85 | 9.57 | 1,131 | 3,286,064 | 150.3 / 2,511.2 | 0.717 m / 36 |
| Medium | 15 | 66.7 / 69.3 / 71.1 | 27.32 | 17.13 | 1,187 | 3,362,848 | 134.4 / 2,442.2 | 0.718 m / 36 |
| Medium | 22 | 49.9 / 51.0 / 51.3 | 24.97 | 16.68 | 1,184 | 3,361,712 | 137.5 / 2,445.0 | 0.718 m / 36 |
| Medium | 30 | 33.3 / 34.2 / 35.6 | 17.80 | 14.14 | 1,186 | 3,364,862 | 138.5 / 2,461.1 | 0.718 m / 36 |
| Medium | 60 | 16.7 / 17.4 / 18.6 | 10.61 | 10.91 | 1,187 | 3,370,214 | 135.6 / 2,457.2 | 0.717 m / 36 |
| High | 15 | 66.6 / 69.1 / 70.1 | 27.80 | 17.07 | 1,188 | 3,388,912 | 154.0 / 2,513.7 | 0.717 m / 36 |
| High | 22 | 49.9 / 51.0 / 53.1 | 22.76 | 15.74 | 1,188 | 3,389,264 | 136.0 / 2,491.8 | 0.717 m / 36 |
| High | 30 | 33.4 / 34.1 / 35.1 | 17.30 | 12.88 | 1,187 | 3,388,736 | 170.4 / 2,535.0 | 0.717 m / 36 |
| High | 60 | 16.7 / 17.8 / **33.4** | 13.29 | 10.96 | 1,187 | 3,390,660 | 145.4 / 2,526.2 | 0.717 m / 36 |

- **Reading:** 15/22/30 rows hold their caps within measurement noise; 22 FPS is delivered by real accumulator
  pacing (p50 49.9–50.0 ms on the 60 Hz display), and unit tests cover 60/120/144 Hz including 22 cadence.
  Low costs less than Medium/High as intended (1,131 vs ~1,187 calls, ~3.28M vs ~3.37M tris, 0.75 vs 0.90/1.00
  pixel ratio, no shadow pass). High@60 is **58.10 fps** (page mean 57.54) with one 33.4 ms p99 sample — a small
  shortfall against the 60 target, recorded as a measured miss, not waived. Low@60 59.80 and Medium@60 59.78
  also sit slightly under 60 within measurement noise. Caps are targets, not guarantees.
- **Applied budgets:** effective pixel ratios Low 0.75 / Medium 0.90 / High 1.00; Low shadows off (512 map
  recorded, 0 prop casters); Medium shadows on 1024 px / 160 caster budget; High shadows on 2048 px / 4096
  caster budget; overview shadows false all; vegetation 0.55/0.80/1.00; particles 0.50/0.75/1.00; effects
  0.50/0.75/1.00; water 0.50/0.80/1.00; LOD1< 30/24/22 px; hide< 18/14/12 px; hysteresis 4/3/3 px; overview
  vegetation 0.14/0.18/0.22; overview particles 0.25/0.30/0.35; AO/post off all. Full tables:
  [PERFORMANCE.md](../../reports/user-graphics/PERFORMANCE.md).
- **Structural cost:** calls 1,131–1,188, triangles 3.28–3.39M and working set 2.44–2.54 GB remain dominated
  by single-mesh prop geometry. These presets do not meet the prior milestone’s provisional ≤150 calls / ≤300k
  tris / ≤600 MB budgets and do not claim to.
- **Progression equivalence across all 12 rows:** points **+5** over world time **+5.003–5.070 s** →
  **59.2–60.0 dew/min** (≤1.4 % spread on quantised 1-Dew ticks); brain needs stay in normal range (energy
  ≈0.836, joy 0.695–0.796, curiosity 0.21–0.61); same four creatures, 36 tiles and 246 colliders. World
  time/weather/surface advance by elapsed time, not frame count. Tested on the 4-creature fixture for ~6 s per
  cap; no dedicated gacha/hatching A/B run.
- **Animation evaluation:** evaluated once per rendered frame (last physics substep). Cumulative per-agent
  `animEvaluations` over comparable sessions: Low **199 @15, 284 @22, 364 @30, 659 @60**, identical across all
  four agents (15 and 22 evaluated; hidden phases froze evaluations). This is counter + still evidence, not
  frame-by-frame motion or human smoothness review.

### 4.2 Window-state / background-policy matrix

All real Electron runs below used a helper window for genuine OS focus changes and a real `win.hide()` /
`win.minimize()`, not synthetic activity messages.

| Scenario | Expected policy (binding) | Observed result | Evidence path |
|---|---|---|---|
| Visible + focused, Constant | Effective limit = focused cap | `constant-unfocused` Medium 60/15 Constant: focused **59.73 fps** (page 59.95) at effective cap 60; `mode:focused`, Electron focus true. | `raw/constant-unfocused/report.json`; [PERFORMANCE.md §2](../../reports/user-graphics/PERFORMANCE.md) |
| Visible + unfocused, Constant | Effective limit = focused cap; unfocused value inert | Real unfocused at 59.75 fps (page 59.96), effective cap 60, `mode:unfocused`, Electron focus false, visible true; stored unfocused 15 ignored; policy reason “keeps the focused 60 FPS limit”. | `raw/constant-unfocused/report.json`; [ACCEPTANCE.md](../../reports/user-graphics/ACCEPTANCE.md) AC-02 |
| Visible + focused, Adaptive | Effective limit = focused cap | `focus-transitions` Medium 60/22: focused **59.63 fps** (page 59.96) at cap 60; `adaptive-background-30` High 60/30: focused **59.67** at cap 60. | `raw/focus-transitions/report.json`, `raw/adaptive-background-30/report.json` |
| Visible + unfocused, Adaptive, unfocused ≤ focused | Effective limit = unfocused cap | Real unfocused Medium 60/22: **21.87 fps** (page 22.05) at effective cap 22; High 60/30: **29.67 fps** (page 29.98) at cap 30; mode unfocused, URL/window visible, Electron focus false. | `raw/focus-transitions/report.json`, `raw/adaptive-background-30/report.json`; AC-03 |
| Visible + unfocused, Adaptive, unfocused > focused | Effective limit = min(unfocused, focused); UI clamp explanation | Real Studio shared runtime: focused 15 / unfocused 60 → effective background **15**, `clampedToForeground:true`; 19 unit tests cover clamp; UI shows clamp callout. No separate clamped desktop selftest scenario. | `studio/studio-report.json`, `studio-export-perf.json`, `tests/performanceSettings.test.ts`, `raw/ui-settings/report.json`; AC-03 |
| Minimized | Presentation rendering/animation/particles suspended; logical-only progression continues; safe reconciliation on restore | Real `win.minimize()`→`restore()` 3.0 s: presentation steps **404→404**, particle updates **404→404**, per-agent animation **402→402** each frozen, particle pool **96→96**; logic-only steps **31→61**, world time **+3.0 s** (11.7143→14.7143); points 12→13→15→17, resumed 18; restore plan **simulated 3 s, missed/reconcile 0.0313 s, dropped 0, steps 1**; resumed **57.99 fps**. | `raw/hidden-minimized/report.json`; [PERFORMANCE.md §3](../../reports/user-graphics/PERFORMANCE.md); AC-05/AC-17 |
| Hidden / tray-hidden | Presentation rendering suspended; logical-only progression continues; safe reconciliation on show | Real `win.hide()`→`showInactive()` 3.0 s: `windowHidden:true` while page `document.hidden:false`; presentation steps **168→168**, particle updates **168→168**, per-agent animation **167→167** each frozen, particle pool **1→1**; logic-only steps **0→30**, world time **+3.0 s** (3.5527→6.5527); points 3→4→6→9 after restore, resumed 10; plan **simulated 3 s, missed/reconcile 0.0273 s, dropped 0, steps 1**; resumed **59.97 fps**. Tray-hidden is the same hidden policy; only `win.hide()` was exercised. | `raw/hidden-minimized/report.json`; PERFORMANCE §3; AC-05/AC-17 |
| Focus/blur and minimize/restore transitions | Correct policy switches; no hidden misclassification; no state reset/flicker | Real focus/blur transitions: Medium Adaptive 59.63→21.87→59.63; High Adaptive 59.67→29.67→59.67; Constant 59.73→59.75; Electron `focused` true→false→true, main window visible; tour continued (36 visible, same 0.705 m movement), world/time not reset. Restores: 59.97 / 57.99 fps. Visual flicker at transitions was not pixel-diff measured (AC-13 partial). | `raw/focus-transitions`, `raw/adaptive-background-30`, `raw/constant-unfocused`, `raw/hidden-minimized`; AC-04 |
| Two-launch restart | All five performance fields restored; preset/Custom state and policy restored | `persist-1-save` wrote exactly `{graphicsQuality:"high", focusedFps:30, unfocusedFps:15, backgroundPolicy:"constant", adaptiveGraphics:false}` to isolated profile `settings.json[performance]`; launch 2 without override booted same fields, preset **Custom**, effective cap 30, measured **29.50 fps** (page 29.65), effective quality High; file unchanged. UI also confirmed Balanced default/Restore and Custom transitions. | `raw/persist-1-save/report.json`, `raw/persist-2-reboot/report.json`, `raw/ui-settings/report.json`; PERFORMANCE §4; AC-06 |

**Additional real evidence (not in the table above):** `ui-settings` ran 11 real clicks in Electron from the
Settings dock: Balanced default (medium/60/22/adaptive/true) → Eco → High (Custom) → focused 30 → Constant
(unfocused disabled; attempted click inert, stored 15 unchanged) → Adaptive Off → focused 22 → Adaptive →
unfocused 60 → Restore Defaults = Balanced; 11 hints, 0 UI script errors, screenshot
[settings-ui.png](../../reports/user-graphics/visual/settings-ui.png). `adaptive-graphics-recovery`: requested
High@60 with tour; eight external CPU-bound Node workers for 28 s; High→Medium at 18,030 ms (14.4 ms CPU +
13.8 ms GPU), Medium→Low at 29,772 ms (16.4 ms CPU + 13.9 ms GPU; Δ11.74 s ≥8 s cooldown); Low→Medium at
47,886 ms (6.9 ms CPU + 8.2 ms GPU, calm 3 windows), Medium→High at 56,026 ms (7.6 ms CPU + 6.4 ms GPU;
Δ18.11 s and 8.14 s ≥ cooldown); 2 downgrades / 2 upgrades, final High = requested ceiling, never above
ceiling. One 187 ms CPU / 80.7 ms GPU stall sample occurred at the Medium→Low transition under load; duplicate
stale 1 Hz samples appear in the raw series — recorded as a hitch observation/limitation. Studio real run:
4-habitat/36-tile world, 0 browser/console errors, 7 captures, shared controls worked without dropping to solo,
GPU timer measurable 8.2–10.9 ms, export carries performance settings/policy/diagnostics; Studio is uncapped
(~60 fps even when diagnostic cap is 15/30). Process working set is null in Studio (desktop-shell only), JS
heap ~178–278 MB shown; `gpuResourceEstimate` 15.8–459.2 MB clearly labelled JS-side estimate, not measured GPU
memory.

### 4.3 Acceptance criteria matrix

Statuses mirror [ACCEPTANCE.md](../../reports/user-graphics/ACCEPTANCE.md). “PASS” is evidenced for the tested
scope; qualifiers and `PARTIAL` remain. Art/framing remain provisional; no human visual approval is claimed.

| ID | Criterion (short) | Result | Evidence path |
|---|---|---|---|
| AC-01 | 12-combination matrix (3 quality × 4 FPS caps) on full 36-tile world | **PASS (with measured shortfall at High@60)** — 12/12 exit 0; 36 tiles visible; page mean fps 14.88–14.90 @15, 21.93–22.03 @22, 29.83–29.98 @30, 59.80/59.78/**58.10** @60; High@60 page 57.54, p99 33.4 ms; caps are targets, shortfall recorded not waived. | `raw/m-{low,medium,high}-{15,22,30,60}/report.json`; [PERFORMANCE.md §1](../../reports/user-graphics/PERFORMANCE.md); AC-01 |
| AC-02 | Constant unfocused renders at focused limit; unfocused value unused | **PASS** — Medium 60/15 Constant focused 59.73 → real unfocused 59.75 fps, effective cap 60, mode unfocused, Electron focus false, visible true; stored 15 ignored. | `raw/constant-unfocused/report.json`; AC-02 |
| AC-03 | Adaptive background uses unfocused limit clamped to focused; both policies selectable | **PASS** — Adaptive unfocused Medium 60/22 → 21.87 fps @ cap 22; High 60/30 → 29.67 fps @ cap 30; Constant → 60. Clamp focused 15 / unfocused 60 → effective background 15 verified in real Studio + unit tests + UI clamp note; no separate clamped desktop scenario. | `raw/focus-transitions`, `raw/adaptive-background-30`, `raw/constant-unfocused`, `studio/studio-report.json`, `tests/performanceSettings.test.ts`; AC-03 |
| AC-04 | Focus/unfocus transitions correct under both policies; no hidden misclassification/reset/flicker | **PASS (functional)** — real OS focus transitions 59.63→21.87→59.63, 59.67→29.67→59.67, 59.73→59.75; main visible, `activityElectron.focused` true/false/true; tour 36 visible/0.705 m across phases; world/time not reset. Transition flicker not pixel-diff measured. | `raw/focus-transitions`, `raw/adaptive-background-30`, `raw/constant-unfocused`; AC-04 |
| AC-05 | Minimize/restore: rendering suspended, logical progression continues, safe reconciliation, stable restore | **PASS** — real hide/minimize 3.0 s each: presentation 168→168 / 404→404, particles 168→168 / 404→404, per-agent anim 167→167 / 402→402 frozen; logic-only 0→30 / 31→61; world time +3.0 s; plan missed 0.0273 s / 0.0313 s replayed in 1 step, dropped 0; resumed 59.97 / 57.99 fps; points continued without duplication. | `raw/hidden-minimized/report.json`; [PERFORMANCE.md §3](../../reports/user-graphics/PERFORMANCE.md); AC-05 |
| AC-06 | Restart persistence of every preference; Balanced default/Custom/Restore Defaults; legacy migration | **PASS** — two launches restored custom High/30/15/Constant/Adaptive Off exactly; second measured 29.50 fps at cap 30; UI 11 clicks verified Balanced default, Custom, disabled unfocused inert, Restore Defaults; legacy migration unit-tested only (no old-save Electron launch). | `raw/persist-1-save`, `raw/persist-2-reboot`, `raw/ui-settings`, `tests/performanceSettings.test.ts`; PERFORMANCE §4; AC-06 |
| AC-07 | Full 36-tile overview at every preset/quality; no missing world/gameplay objects | **PASS** — every matrix row `tour.minVisible:36`, profile world, 36 tiles, 4 habitats, 4 creatures; Low/Medium/High draw full world; screenshots `visual/matrix-m-*.png`; real Studio 36/36 at Balanced/Beautiful/custom/Restored. Onboarding card partly covers desktop stills; no missing habitat observed around it. | `raw/m-*/report.json`, `visual/matrix-m-*.png`, `studio/studio-report.json`; AC-07 |
| AC-08 | Continuous camera movement at every FPS profile; pacing incl. 22 FPS on common refresh rates | **PASS** — all 12 rows: continuous ground-target tour 0.717–0.718 m at fixed world overview height, yaw45°/pitch33° orthographic, 36 visible; 22 rows 21.93–22.03 fps, p50 49.9–50.0 ms (scheduler unit tests cover 60/120/144 Hz incl. 22 cadence); High@60 58.10 shortfall noted. | `raw/m-*/report.json`, `tests/performanceSettings.test.ts`; [PERFORMANCE.md §1](../../reports/user-graphics/PERFORMANCE.md); AC-08 |
| AC-09 | Creature animation at 15 and 22 FPS (follows rendered frames; no separate animation-quality downgrade) | **PASS (counters + stills; no human motion review)** — evaluated once per rendered frame; Low per-agent anim evaluations 199@15, 284@22, 364@30, 659@60, identical across all four agents; 15/22 evaluated; hidden froze animation. No frame-by-frame motion or human smoothness judgement recorded. | `raw/m-*/report.json` (`logical.agents[].animEvaluations`), `visual/matrix-m-*.png`; AC-09 |
| AC-10 | Equivalent logical progression across FPS; no simulation-timescale hack | **PASS (within tolerance; 6 s windows)** — points +5 over world time +5.003–5.070 s every row → 59.2–60.0 dew/min (≤1.4 % spread, 1-Dew ticks); needs normal (energy ≈0.836, joy 0.695–0.796, curiosity 0.21–0.61); no gacha/hatching/shop A/B run (architectural/unit-level). | `raw/m-*/report.json`, `series`/`logical`; PERFORMANCE §1; AC-10 |
| AC-11 | Graphics quality/adaptive steps never change progression, rewards, collectibles, physics, AI or authoritative state | **PASS (architectural + measured progression)** — budget resolver touches only presentation fields (tiles/nav/physics/agents/ledger untouched); equivalent measured progression across all qualities/caps; Adaptive sequence changed only effective visual budget while world time/points advanced; not every collectible outcome compared across presets in this run. | `src/world/world.ts` budget path (review), `raw/m-*/report.json`, `raw/adaptive-graphics-recovery/report.json`; AC-10/AC-11 |
| AC-12 | Weather/environment continuity across modes, caps, focus changes, adaptive steps, hidden/restore | **PASS (limited: two combinations, 7 s each)** — rain Medium@30: 29.86 fps, p50/p95/p99 33.4/33.5/33.5 ms, wetness 0.4288, water 0.0485, 1,488 itemised rain impacts (soil107/grass368/stone747/water84/foliage145/roof33/creature9), land18, step32, 36/36 visible; snow High@15: 14.93 fps, 66.7/66.8/66.9 ms, snow cover 0.1916, wetness0, land12, step20, grass27, 36/36; all 1 Hz reports at cap; no reset on activity changes. Snow-impact counter `rainHits`/`powder` read 0 while cover accumulated; not every quality×FPS; changing presets mid-weather not separately tested. | `raw/weather-rain-30/report.json`, `raw/weather-snow-15/report.json`; PERFORMANCE §7; AC-12 |
| AC-13 | No visible quality flickering; hysteresis/cooldown/recovery and preset changes stable | **PARTIAL** — no rapid oscillation: real Adaptive changes spaced 11.74 s, 18.11 s, 8.14 s (≥8 s cooldown); unit oscillation guard passes; manual changes reset cleanly. One **187 ms CPU / 80.7 ms GPU stall sample** at Medium→Low under external load; no pixel-diff/0.3 px sweep or video review; “no visible flicker” not fully evidenced beyond change spacing/oscillation — pending human visual review. | `raw/adaptive-graphics-recovery/report.json`, `tests/performanceSettings.test.ts`, [VISUAL-REVIEW.md](../../reports/user-graphics/VISUAL-REVIEW.md); AC-13 |
| AC-14 | No unacceptable Low degradation; creature identity/designer-toy direction/landmarks/readability preserved | **PASS (agent visual review only; art provisional, no human approval)** — agent reviewed Low row + Medium/High: same four habitats, maple landmark, forest, sakura, water features, torii/gazebo silhouettes, creature placements identifiable; Low softer/flatter (0.75, no dynamic shadows) but not stripped/corrupted. No clay/orbit/sub-pixel protocol; onboarding card covers centre; human art approval pending. | `visual/matrix-m-{low,medium,high}-{15,22,30,60}.png`, [VISUAL-REVIEW.md](../../reports/user-graphics/VISUAL-REVIEW.md); AC-14 |
| AC-15 | Adaptive Graphics hysteresis/cooldown/recovery/ceiling and Off semantics; stored settings not rewritten | **PASS** — real external CPU contention: High→Medium→Low→Medium→High; 2 down/2 up; cooldown intervals 11.74 s, 18.11 s, 8.14 s; final High = requested ceiling; pressure reasons cite measured CPU/GPU/cadence. Unit tests cover Low floor, Medium→Low, GPU-only, cadence-miss, Off (no changes at 40 ms CPU), reset, oscillation guard. Off real Electron runs: zero changes. External CPU contention only (no GPU-saturation run); one transition hitch noted. | `raw/adaptive-graphics-recovery/report.json`, `tests/performanceSettings.test.ts`; PERFORMANCE §5; AC-15 |
| AC-16 | No memory leak across repeated preset changes (sustained repetition, not a single snapshot) | **PASS (short stress only — not multi-hour)** — 17 changes in ~21 s: JS heap 130.7→176.3 MB peak with GC dips, final 169.6 MB; programs 35→68 then plateau 67–68; draw calls bounded 1,128–1,188; triangles follow budgets. No monotonic/unbounded growth in this short stress; long-duration/multi-hour leak behaviour not tested. | `raw/preset-cycle/report.json` (`presetCycle`); PERFORMANCE §6; AC-16 |
| AC-17 | No unnecessary rendering while minimized/hidden; presentation work suspended, logical work continues | **PASS** — see AC-05: presentation steps 168→168 / 404→404, particle updates 168→168 / 404→404, animation 167→167 / 402→402, particle pool 1→1 / 96→96 frozen; logic-only steps and world time advanced; rewards continued without duplication; bounded reconcile; restore 59.97 / 57.99 fps. | `raw/hidden-minimized/report.json`; PERFORMANCE §3; AC-17 |
| AC-18 | Sustained resource usage measured and actual hardware/resolution/DPI/runtime recorded | **PASS (bounded duration)** — conditions table in PERFORMANCE: Windows 10.0.26300 x64, AMD Ryzen AI 7 350 w/ Radeon 860M, 16 logical CPUs, 31.1 GB RAM, Electron 45.7.0/Chromium 156.0.8078.129/Node 24.23.0, 1920×1080 DPR1, desktop 460×430. 6 s per matrix row; 56 s Adaptive run; 3 s hide + 3 s minimize; 7 s rain/snow; 17-change stress. Bounded durations; not a multi-hour soak. GPU memory only JS-side estimate. | [PERFORMANCE.md](../../reports/user-graphics/PERFORMANCE.md) conditions + §§1–7; [KNOWN-LIMITATIONS.md](../../reports/user-graphics/KNOWN-LIMITATIONS.md); AC-18 |
| AC-19 | No PASS without evidence; measured misses recorded as missed; art/framing provisional | **PASS (process)** — statuses distinguish PASS / limited / PARTIAL and unmet shortfalls; every PASS maps to raw report JSON, unit test or real Studio report; dips/hitches/short-stress scope/agent-only review recorded; art/framing provisional; `approved/` and `assets/golden/` untouched. | [ACCEPTANCE.md](../../reports/user-graphics/ACCEPTANCE.md), [KNOWN-LIMITATIONS.md](../../reports/user-graphics/KNOWN-LIMITATIONS.md), this record; AC-19 |

## 5. Evidence paths and conditions

- **Evidence tools and reports (present):** `tools/evidence/user-graphics-suite.mjs`;
  `tools/evidence/user-graphics-studio.mjs`; reports [USER-GRAPHICS-REPORT.md](../../reports/user-graphics/USER-GRAPHICS-REPORT.md),
  [PERFORMANCE.md](../../reports/user-graphics/PERFORMANCE.md), [ACCEPTANCE.md](../../reports/user-graphics/ACCEPTANCE.md),
  [VISUAL-REVIEW.md](../../reports/user-graphics/VISUAL-REVIEW.md), [KNOWN-LIMITATIONS.md](../../reports/user-graphics/KNOWN-LIMITATIONS.md).
- **Raw data/captures (present):** `reports/user-graphics/raw/<id>/report.json` plus Electron stdout/stderr logs
  for all 23 scenarios; aggregate `reports/user-graphics/user-graphics-summary.json` (23 scenarios; 23/23 exit 0,
  report produced). Matrix visual captures `reports/user-graphics/visual/matrix-m-{low,medium,high}-{15,22,30,60}.png`
  (12) and `visual/settings-ui.png`; Studio `reports/user-graphics/studio/studio-report.json`,
  `studio-export-perf.json`, `studio/lab-perf-01…07-*.png` (7). Four synthetic “planned” states from the earlier
  scaffold were not present in the final layout; only the recorded paths above count.
- **Machine / runtime / display:** Windows 10.0.26300 x64; AMD Ryzen AI 7 350 w/ Radeon 860M (one AMD iGPU,
  ANGLE/D3D11 path; basic Electron GPU info lists adapters), 16 logical CPUs, 31.1 GB RAM; Electron **45.7.0 dev
  runtime** on built `dist/` (`node_modules/electron/dist/electron.exe .`; Chromium 156.0.8078.129, Node
  24.23.0; **not** a packaged portable executable); 1920×1080 display/work area at DPR1, 60 Hz; desktop window
  460×430 CSS px (backing pixels Low 345×323 / Medium 414×387 / High 460×430); Studio 1440×1080 DPR1. Only this
  display/DPR/hardware was exercised; no HiDPI or 120/144 Hz Electron validation (scheduler covered by unit
  simulation on 60/120/144 Hz).
- **`--no-sandbox` environment workaround:** Chromium’s normal Electron sandbox failed in this Windows session
  (`EXCEPTION_BREAKPOINT`). After the first successful sandboxed smoke, all matrix/extra runs launched Electron
  with `--no-sandbox`, so the Electron process ran at **Low mandatory integrity**. Its write targets (isolated
  `PB_USER_DATA` profiles plus raw report/screenshot staging) were placed in a dedicated Low-integrity directory
  (`icacls <stage> /setintegritylevel (OI)(CI)Low`); the runner copied raw outputs into the repo as the normal
  user. The real player profile was never used. This is an execution-environment workaround, not app code.
- **Evidence timing:** matrix and extra evidence was collected on the built `dist/` before final debug-log
  removal/CSS polish; the `ui-settings` scenario was re-collected on the final build. The final hot path differs
  only by removed temporary console debug logs (and a settings CSS top margin); no measured values changed.
- **Skills actually used:** `threejs-visual-validation` (loaded; reduced scope — fixed manifest stills and agent
  visual review; full clay/orbit/isolation/0.3 px flicker protocol not executed) and `ego-browser` (real Studio
  UI automation). Project skill registry untouched.

## 6. Known limitations

**These are the final known limits and gaps; measured shortfalls are not waived.** Full list:
[KNOWN-LIMITATIONS.md](../../reports/user-graphics/KNOWN-LIMITATIONS.md), [ACCEPTANCE.md](../../reports/user-graphics/ACCEPTANCE.md).

- **High@60 shortfall and 60-row noise:** High@60 measured **58.10 fps** (page mean 57.54; p99 33.4 ms) — below
  the 60 FPS target. Low@60 59.80 and Medium@60 59.78 also sit slightly under 60. Caps are targets, not
  guarantees; this is not a 60.00 achievement.
- **Prior milestone budgets unmet:** 3.28–3.39M triangles, 1,131–1,188 draw calls and 2.44–2.54 GB working set
  remain dominated by single-mesh prop geometry. Previews/presets apply real budget trade-offs but do not meet
  the earlier provisional ≤150 calls / ≤300k tris / ≤600 MB targets; the structural bottleneck is unchanged.
- **Adaptive evidence scope:** the real pressure/recovery run induced pressure with eight external CPU-bound Node
  workers for 28 s (no GPU-saturation scenario); the quiet machine holds its caps without downshift. One
  **187 ms CPU / 80.7 ms GPU stall sample** occurred at the Medium→Low transition under load; duplicate stale
  1 Hz samples appear in the raw series. The transition itself can hitch; no flicker-free guarantee or
  pixel-diff/0.3 px sweep was performed.
- **Preset-cycle leak stress is short only:** 17 changes over ~21 s (~4.25 cycles) with GC dips and a programs
  plateau; not a multi-hour or long-duration leak qualification. Frame-rate dips/hitches during artificial
  1.1 s preset changes are stress artefacts, not normal gameplay measurements.
- **Weather coverage is limited:** rain Medium@30 and snow High@15 for ~7 s each only (not every quality × FPS,
  no mid-weather preset/focus matrix). The itemised snow-impact counter (`rainHits`/`powder`) read 0 while snow
  cover accumulated to 0.1916; recorded gap. Snow/rain continuity was not tested across every mode.
- **Visual acceptance is agent-only and reduced-scope:** one reviewer’s fixed-still review, not human approval.
  No frame-by-frame/human motion review, clay/orbit/isolation, sub-pixel flicker or temporal-stability sweeps;
  onboarding card overlaps the centre of every desktop still; 12 matrix screenshots are at the end of a ~6 s
  tour at 460×430; Low is softer/flatter and judged acceptable only provisionally. Art, framing and all visual
  direction remain provisional; `approved/` and `assets/golden/` untouched.
- **Named presets:** Eco and Beautiful chips were clicked in the real Studio/Electron UI, Balanced default and
  Restore Defaults verified; exact named Performance and Eco Adaptive-on runs were not separately run for
  30–60 s. Their settings are covered by matrix rows (Adaptive Graphics off) and the Adaptive High@60 run.
- **Architecture/coverage boundaries:** legacy migration mapping is unit-tested, not exercised by launching an
  old real save in Electron. Adaptive clamp was verified in real Studio shared runtime + unit tests + UI note,
  not in a separate clamped desktop selftest. Architecture/unit level covers gameplay neutrality; not every
  collectible outcome was compared across presets in a dedicated A/B gacha run (measured progression equivalence
  across all 12 rows is the empirical evidence). The 6 s progression windows and one 4-creature world fixture bound
  the measured reach.
- **Studio limits:** Studio World Lab is an uncapped authoring viewport (~60 fps even when the diagnostic cap is
  15/30); caps are enforced in desktop Electron and Studio numbers are not desktop FPS proof. Process working set
  is null in Studio (desktop-only); JS heap shown; GPU-resource estimate is a JS-side estimate, never measured
  GPU memory. Studio export’s legacy `quality` field still showed the legacy tier (`high`); authoritative
  `performanceSettings`/`performancePolicy` are present. Studio Lab preview state uses its own local persistence,
  not the player store.
- **Fixed/declared renderer limits:** orthographic AO/post unavailable and off in every preset; MSAA fixed at
  renderer creation; shared native texture set with no runtime texture downscale; contact shadows baked and not
  independently downgraded; water shader features unchanged (only ripple/impact quality scalar); animation
  evaluation follows render cadence 15–60 Hz and is suspended hidden, with no separate animation-quality tier;
  overview disables dynamic shadows at every quality; Medium/High dynamic shadows only outside the overview guard;
  prop LOD remains visibility/importance LOD, not authored lower-detail geometry.
- **Environment and timing:** Electron **45.7.0 dev runtime on built `dist/`**, not a packaged portable `.exe`;
  one AMD iGPU at 1920×1080 DPR1 only; no HiDPI/120/144 Hz display validation in Electron; `--no-sandbox`
  Low-integrity execution-environment workaround after the first sandboxed smoke, with isolated Low-integrity
  staging (real player profile untouched); results describe that dev-runtime launch, not a sandboxed packaged
  executable. Matrix/extra evidence was collected before final debug-log removal/CSS polish; `ui-settings` was
  re-collected on the final build, whose hot path differs only by removed temporary debug logs and a settings CSS
  top margin; no measured values changed. Short bounded durations (6 s matrix rows, 56 s Adaptive run, 3 s
  hide/minimize, 7 s weather, 17-change stress) are not a long soak. All budgets/tuning and art/framing remain
  provisional.

## 7. Validation gates and assets manifest

| Check | Result |
|---|---|
| `npm run check` | **exit 0 — 63 files / 740 tests pass**; validate 0 errors / 36 warnings; format, schemas, Bible sync/check and skills checks pass (includes new `tests/performanceSettings.test.ts`, **19 tests**). |
| `npm run build` | exit 0 (Vite production build; only pre-existing chunk-size advisory). |
| `npm run production:smoke` | exit 0 — physics **16/16** gates. |
| `npm run assets:verify` | On the **linked worktree**, required selection reports **16 invalid generated-evidence entries** due to worktree-vs-primary byte differences (same manifest class as the previous milestone). **Not claimed green here.** Regenerate/normalise and verify on primary `main` after merge — lead records that outcome below. |
| Real Electron suite | 23/23 scenarios exit 0 with report produced (`reports/user-graphics/user-graphics-summary.json`); 12 matrix + 3 background/focus + hidden/minimized + 2 persistence + adaptive + preset-cycle + 2 weather + UI; raw logs/reports and 13 visual captures. |
| Real Studio World Lab | `reports/user-graphics/studio/studio-report.json`: `ok:true`, 0 browser/console errors, 7 PNGs, export payload with performance settings/policy/diagnostics, world four-connected, 36 visible tiles. |

## 8. Publication outcome

**Placeholder — no commit, merge, recovery checkpoint or publication outcome is recorded or claimed yet.** The
lead creates the external recovery checkpoint and appends the actual post-validation outcome below; push, if any,
only via the authorised lightweight `repo:publish` workflow (no force-push, no LFS, no direct local-history push).

| Item | Outcome |
|---|---|
| Local integration into `main` / merge or fast-forward range | to be recorded by lead after integration |
| Recovery checkpoint path and verification | to be recorded by lead after checkpoint creation (see `RECOVERY.md`) |
| Primary-`main` manifest normalisation and `assets:verify` | to be recorded by lead after merge |
| Lightweight publication dry-run / push / authorization | to be recorded by lead only if performed; no force-push, no LFS, no direct local-history push, public push only via the authorised `repo:publish` workflow |
| Remote pointer / provenance / fresh-clone verification | to be recorded by lead if published; state exactly what was and was not verified |

## 9. Commits

**Placeholder — no commits for this milestone are recorded or claimed by this record.** Base: `main`
`16ca436b`. Branch: `feat/user-graphics-performance` @ `C:\Users\phcar\Dioramates-worktrees\user-graphics`.
The lead fills actual commit hashes after committing and integration.

| Stage | Commit | Scope |
|---|---|---|
| Implementation (runtime, content, schema, UI, tests) | to be recorded by lead | to be recorded after commit |
| Evidence harness and measured evidence/reports | to be recorded by lead | to be recorded after commit |
| Documentation (Bible/ADR/roadmap/this record/status entries) | to be recorded by lead | to be recorded after commit |
| Integration / publishing follow-ups | to be recorded by lead | to be recorded after commit/publication |

## 10. Remaining lead fill-ins

1. Commit the final tree, create the external recovery checkpoint/bundle and record its verification in
   `RECOVERY.md`; fill the commit table and publication outcome above.
2. Merge/integrate, normalise the manifest on primary `main`, run/record `npm run assets:verify` there, and fill
   the post-merge outcome row; do not claim the worktree `assets:verify` as green.
3. Update `INTEGRATION-STATUS.md`, `RECOVERY.md`, `AGENTS.md` and any final status wording if the lead’s final
   outcome differs; final commits/publication/recovery remain lead-owned. All measured matrices, U1–U9 and
   AC-01–AC-19 statuses in this record and the roadmap addendum are filled from the recorded evidence; no
   validation cell is left open.
