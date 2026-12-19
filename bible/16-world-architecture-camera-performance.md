# 16 · WORLD ARCHITECTURE, CAMERA & PERFORMANCE PHILOSOPHY

**Status: provisional, binding owner directive (2026-12-15).** This chapter records the owner's
**WORLD ARCHITECTURE, CAMERA & PERFORMANCE PHILOSOPHY** for Pocket Biomes. Its seven pillars bind every
implementation of the world, camera, adaptive runtime and desktop frame policy. A further binding owner
directive of the same date, **User-Controlled Graphics, Frame Rate & Desktop Power Management**, is recorded
in [USER-CONTROLLED QUALITY & RESOURCE MANAGEMENT](#user-controlled-quality--resource-management) below and
binds the player-facing quality, frame-rate, persistence, Settings and diagnostic surfaces alongside the
pillars. It is a technical and design standard, **not approval of any artwork**: all art, composition and
camera framing remain provisional until a human approves them in the Studio, and no agent may mark anything
approved. Where this chapter describes how the repository currently implements the directive, that
description is marked provisional and implementation evidence is not art approval.

Read it with [chapter 07](07-lighting-camera-environment.md) (lighting, camera presets and environment),
[chapter 09](09-ux-ui-desktop.md) (the desktop window and its adaptive frame rate),
[chapter 10](10-performance-production-standards.md) (budgets and how they are measured),
[chapter 12](12-world-scale.md) (the metric standard and creature size limit),
[chapter 15](15-physical-world.md) (shared collision, navigation and contact), and the two decisions that
implement it: [ADR 0038](decisions/0038-orthographic-world-camera-and-chunked-world.md) and
[ADR 0039](decisions/0039-adaptive-runtime-and-desktop-power.md). The binding user-controlled graphics,
frame-rate and desktop-power requirements below are recorded as the provisional technical decision
[ADR 0040](decisions/0040-user-controlled-quality-frame-rate-and-desktop-power.md).

> **Owner directive, 2026-12-15.** One persistent living world of up to four connected habitats, seen through
> one fixed orthographic three-quarter camera, navigated freely by pan, zoom and focus, kept efficient by an
> adaptive runtime that never changes gameplay outcomes, and built for a desktop game that is left running all
> day. The seven pillars below are binding; performance targets are provisional. The first measured
> scorecard (2026-12-15) is in `reports/world-scalability/PERFORMANCE.md`: the 36-tile world does **not**
> meet the headline provisional budgets, and the gaps are recorded there rather than hidden here.

> **Owner directive, 2026-12-15 — User-Controlled Graphics, Frame Rate & Desktop Power Management.** The
> player controls graphics quality and frame-rate limits independently and can prioritise beauty, smoothness
> or efficiency. Low / Medium / High quality and 15 / 22 / 30 / 60 FPS render caps are available; focused and
> unfocused behaviour are configured independently; both **Constant FPS** and **Adaptive Background FPS**
> policies exist; **Adaptive Graphics** is optional. Every quality mode supports the full connected 36-tile
> world; graphics and frame-rate settings never alter gameplay progression, reward rates or collectible
> outcomes; Low preserves creature identity and the designer-toy art direction; hidden/minimized windows avoid
> unnecessary rendering; every preference persists across restarts. This is a **priority core product
> requirement and approved design direction**. Implementation and real-Electron evidence are recorded
> (2026-12-15); numerical budgets, adaptive tuning, art and framing remain provisional and human art
> review is still pending.

## The seven binding pillars

### 1. One Persistent Living World

Pocket Biomes is **one persistent living world**, not a menu of levels, not a set of separate mini-games and
not a fresh scene every time the view changes. The player returns to the same world: the same tiles, the same
creatures in the places they left them, the same weather and season, the same surface memory, the same clock
and the same progress.

- **One world state, one runtime.** A world is one shared `PocketWorld` built from one canonical content set
  and one authoritative world state. The Studio viewport and the desktop window run that same runtime; there
  is no separate "world view" implementation for the camera, the Lab or the desktop.
- **The world keeps living.** It does not pause, reload or reset because the camera moves, because a habitat
  is outside the viewport, because a window loses focus, or because the window is minimised, tray-hidden or
  the screen is locked. When hidden, rendering stops but the simulation continues in a bounded way so the
  world is still where it should be on return.
- **Nothing about the view owns the world.** Camera position, zoom, focus and adaptive quality are
  presentation state. They may change what is drawn and how much optional work is done; they never create,
  destroy or roll back world state, and they never replace or fork the simulation.
- **Persistence.** World state and camera state survive a save and a reload: reopening the game returns to
  the same living world and the same view. Camera state is versioned, parsed defensively and clamped to the
  current world; malformed or older state falls back to the default view rather than failing the world.
- **A solo habitat is a one-habitat world.** Playing one habitat uses the same architecture with a single
  habitat slot. It is not a special case with a different camera, runtime or state model.

### 2. Modular World Capacity

Worlds are composed from modular, connected habitats, and the capacity is bounded.

- **Maximum four connected habitats, 3×3 tiles each.** Each habitat is the existing modular 3×3 tile unit.
  A world contains **at most 4 connected habitats** and therefore **at most 36 tiles**.
- **The standard group is 2×2 habitats in a 6×6-tile world.** Four 3×3 habitats placed as a 2×2 group fill a
  6×6 tile footprint. That is the target shape for the full-world experience and for the stress-test
  configuration.
- **The tile unit does not change.** Tiles stay the metric unit of chapter 12: a 2 m × 2 m tile, its 0.5 m
  surface cell, the 0.25 m navigation cell and the 0.25 m elevation level. A bigger world is more standard
  tiles, never bigger tiles.
- **Capacity is enforced, not advisory.** A composition with more than four habitats, a habitat that is not
  3×3, overlapping habitat slots, a tile outside the 6×6 world grid or more than 36 tiles is invalid and must
  be rejected or reported, never silently rendered.
- **18 collectible themes are not 18 active habitats.** The collection's 18 habitat themes are collection and
  content targets. They do not mean 18 habitats are loaded or active at once. At most four connected habitats
  are active in a world under this capacity; the rest of the collection remains a catalog, not a live map.
- **Habitats are composed, not copied.** Composing a multi-habitat world namespaces every tile, creature and
  spawn by its habitat, places tiles by slot origin, sums ambient populations and uses one shared global
  season/weather. The source scenes and their content remain untouched; existing solo habitats and their
  saves keep working.
- **Rendered-world bounds are not monster capacity.** The four-habitat / 6×6 bound above is the composition
  and rendering limit for the approved connected-world layout. The player's purchasable land slots, starting
  3×3 area, approved expansion prices/progression and dynamic active-monster capacity are governed solely by
  the authoritative rules in [Bible 08](08-economy-rarity-gacha.md#authoritative-world-expansion-tile-ownership-and-monster-capacity).
  Land tiers extend into that grid by content data (`src/core/land.ts`), and maximum active monsters depends
  only on valid tiles currently placed in unlocked land (`src/core/capacity.ts`) — never on purchased land,
  owned tiles, inventory, composed habitats, completed plots or permanent slot entitlements. Future larger
  worlds extend the content grid and land tiers without hardcoding the current habitat or tile counts.

### 3. Free Navigation

Within the fixed perspective, the player moves through the whole world freely and continuously.

- **Pan, zoom, focus creature, focus habitat, view the whole world, return to the default view.** These are
  the supported camera operations. Panning is free within zoom-dependent bounds; zooming is anchored to the
  cursor and clamped to a close-up-to-overview range; focusing a creature may follow it until the player pans
  away; focusing a habitat frames that habitat; the world overview frames all connected tiles at once; reset
  returns to the default gameplay view.
- **No loading screens during navigation.** Moving between views never loads a scene, tears down and rebuilds
  the world, regenerates navigation or physics, or resets creatures, weather, surfaces or progress. There are
  no black frames, splash screens or hitching page transitions while panning, zooming or focusing.
- **Continuous and bounded.** Camera motion is damped and smooth. Fits are computed from the projected
  geometry of the real props and tiles in the current aspect ratio, so a habitat and the whole world both
  stay inside the safe frame at any supported window size and shape. Zoom-out and pan can never leave the
  world displayed as an empty void.
- **Navigation is not a gameplay control.** Where the camera is, how far it is zoomed and which view profile
  it is in never change creature decisions, physics, rewards, timers or progression. The same world simulated
  under the same inputs produces the same gameplay outcomes at every zoom and in every view.

### 4. Fixed Artistic Perspective

The world is presented through one authored view, not an orbitable 3D model.

- **Orthographic, elevated, front-biased three-quarter.** The gameplay camera is an orthographic camera
  looking down at the diorama from the front at a fixed three-quarter angle. The projection is orthographic so
  the composition, scale relationships and readability the art was built for do not drift with distance.
- **Yaw and pitch are fixed.** The player **cannot rotate the camera, tilt it, orbit around the world or spin
  a 360° view**. Panning, zooming and focusing translate and scale the same fixed view; they never change its
  orientation.
- **Angles are derived from approved compositions.** Yaw and pitch come from the approved Hero 3/4
  composition (the content-defined camera composition), not from an engine default or an arbitrary
  "isometric" preset. They live in content and are provisional until the owner approves the framing.
- **Not strict isometric unless a reference requires it.** "Three-quarter" here means the elevated
  front-biased view of the approved composition. It is not forced into a strict isometric or 30°/30° dimetric
  convention; if a future reference explicitly requires a different fixed angle, that is a content change
  with review, not a new player control.
- **One player camera; authoring tools are separate.** Studio authoring and evidence capture may inspect from
  other fixed orientations where a tool needs it. That is not a player feature, is never bound to a pointer,
  wheel, keyboard or touch gesture, and never runs in the desktop player.

### 5. Adaptive Performance

The world adapts how much work it does to what is visible, how large it is on screen and what the player is
doing — without touching what the world *is*.

- **Independent, layered levers.** Adaptation is not one coarse on/off switch. Geometry/detail, visibility
  (frustum culling, per-habitat grouping), shadows, materials, vegetation/scatter, particles, animation,
  physics, AI, environment and frame rate are independent levers that can each be reduced or restored without
  forcing the others. The policy is centralised; ad-hoc frame-rate or visibility hacks scattered through
  individual renderers are not the architecture.
- **Screen-space importance, not guesswork.** What gets reduced is decided from measured, screen-space
  quantities: projected size in pixels for props, chunk visibility against the current orthographic frustum,
  per-habitat groups, distance from the camera focus for creature activity, and view profile for whole-world
  overview reductions. World overview is where the cheap path is legitimate; close-up and habitat views keep
  full fidelity for what is visible.
- **Stable under change.** Choices use hysteresis, minimum dwell and cooldown so a pan, zoom or threshold
  crossing does not pop props, flicker shadows or oscillate quality every frame. Changes happen at safe
  boundaries and are reversible when the view returns.
- **Never a gameplay policy.** The camera's position, zoom or view profile, and the adaptive quality level,
  **never alter gameplay outcomes, rewards, progression, physics results, AI decisions or authoritative world
  state.** Physics and reward ticks stay stable when optional AI decision work is throttled. Weather,
  surfaces, season, clock and deposits keep running in the world state even when overview scales down the
  particles or vegetation that display them. The simulation stays faithful; only the cost of presenting and
  scheduling it may vary.

### 6. Desktop-first Efficiency

> **Superseded in part by [ADR 0040](decisions/0040-user-controlled-quality-frame-rate-and-desktop-power.md) — owner
> directive, 2026-12-15.** The player-facing controls recorded in the historical bullets below — the
> active/ambient/eco auto schedule, the Auto/60/30/15 **Frame limit** and automatic quality-tier stepping —
> are legacy/authoring-only and no longer drive the desktop player. The player runtime is now ADR 0040's user
> `PerformanceSettings` with real window focus/blur handling and the hidden/minimized logical-only 2 Hz path.
> The remaining Pillar 6 principles — hidden means no rendering with bounded logical simulation and safe
> reconciliation, desktop as the primary runtime and honest resource measurement — remain binding. Where the
> historical active/ambient/eco or frame-cap bullets differ,
> [USER-CONTROLLED QUALITY & RESOURCE MANAGEMENT](#user-controlled-quality--resource-management) below is the
> current player-control standard.

Pocket Biomes is a small, always-there desktop game first. It is judged by how little it costs to leave
running all day, and its runtime policy is designed for that from the start.

- **Power modes with targets.** While the window is visible the desktop follows power modes: **active 60 fps**
  (the player is interacting), **ambient 30 fps** (visible but idle; an unfocused window is not hidden), and
  **eco 15 fps** (long idle). Each target is **subject to the active quality tier's own caps and to an
  optional user frame cap**, so a lower tier or a player's preference can only lower the effective rate, never
  raise it above the mode target.
- **Hidden means no rendering.** When the window is hidden (tray-hidden, minimised, screen locked), the
  renderer does no work at all. The world continues as a **bounded hidden simulation at `hiddenSimHz`**, with a
  small bounded catch-up on restoration so the world remains consistent; it never freezes and never replays
  an unbounded backlog. Away-time rewards are the economy's offline accrual, counted once, not an accident of
  catch-up.
- **The user's frame cap is a real setting.** A player who chooses a lower cap gets it in every visible power
  mode; "auto" uses the policy targets.
- **The desktop is the primary runtime.** The Studio mirrors the same world for authoring, diagnosis and
  evidence, and the same adaptive and camera code serves both, but desktop efficiency drives the defaults
  and the budgets. Wall-clock frame time is not cost: CPU, GPU time, memory, draw calls and triangles are the
  measures (chapter 10), plus a documented estimate of GPU memory.
- **Idle cost is the product.** Active-phase numbers are a ceiling. Ambient and eco modes, hidden behaviour,
  and the absence of first-use hitches are what the player actually pays for.

### 7. Visual Integrity First

When performance and navigation change what is drawn, the look wins.

- **No trading the diorama's identity for a number.** The owner-approved art direction, owner-supplied assets
  (including the mandatory owner-tree reuse of ADR 0035) and the composition are not damaged to reach a
  target. No target is met by shrinking the creature or changing the metric standard, replacing owner art,
  regenerating approved geometry, removing hero landmarks from the world, or breaking water, lighting or
  shadows.
- **Reductions are graceful or they are not taken.** Adaptive changes should be imperceptible in the view
  where they apply, or degrade gracefully at overview distance: no popping, no visible LOD swaps on the hero
  path, no broken silhouettes, no missing hero pieces, no seams, no loading flashes, no colour or material
  drift. Trees and landmarks keep their real three-dimensional form; close-up and habitat views keep
  full-detail props for what is visible.
- **Re-validate the view that changed.** The orthographic fixed perspective and the world overview are new
  compositions. They are checked visually against the existing everyday look and against the owner-approved
  direction, at desktop and Studio sizes, in clear, rain, snow, dusk and night conditions, and with before/
  after comparison where a reduction is claimed to be free. A measurement without a visual check is not
  evidence of visual integrity.
- **Honest evidence, provisional targets.** Visual and performance claims are recorded with their tier,
  conditions and method. Known gaps are written down rather than hidden. Targets stay provisional until
  measured, and no target is declared met by prose, by a plan, or by an implementation existing.

## USER-CONTROLLED QUALITY & RESOURCE MANAGEMENT

**Status: binding owner directive, 2026-12-15 — approved design direction and priority core product
requirement; implemented provisionally with evidence recorded (2026-12-15).** This section is a binding standard alongside the
seven pillars. It governs the player's graphics and performance controls, the effective policy, persistence,
the Settings surface, Studio diagnostics and the evidence that may close the milestone. It is a technical and
product standard, **not approval of any artwork**: numerical budgets and adaptive tuning remain provisional
product tuning even after measurement, and all art and framing remain provisional. [ADR 0040](decisions/0040-user-controlled-quality-frame-rate-and-desktop-power.md)
records the provisional technical decision; [docs/ROADMAP.md](../docs/ROADMAP.md) tracks deliverable statuses
and the binding acceptance criteria.

**Relationship to the seven pillars.** Pillars 5 (adaptive performance), 6 (desktop-first efficiency) and 7
(visual integrity) remain in force. As player-facing policy, this section supersedes the earlier
active/ambient/eco auto schedule, automatic quality-tier stepping and the Auto/60/30/15 **Frame limit** in
Pillar 6, ADR 0039 and the implementation mapping below — all now legacy/authoring-only. The player runtime
uses these user `PerformanceSettings` with real window focus/blur handling and the hidden/minimized
logical-only 2 Hz path, and the player controls graphics quality and frame-rate limits explicitly. Hidden
rendering suspension with bounded logical simulation and safe reconciliation, chunk visibility culling,
effective-overview coverage/LOD, the one-runtime rule and gameplay neutrality continue. The implementation
mapping below describes the world-scalability baseline and is read subject to this section; where they
conflict, this section governs.

### Binding product rules

1. **Graphics quality and frame-rate limits are independent player controls.** Quality is always one of
   **Low**, **Medium** or **High**. Render caps are always one of **15, 22, 30 or 60 FPS**, for focused and
   unfocused behaviour independently. Any quality can be combined with any cap; focused and unfocused choices
   do not have to match. A player can prioritise **beauty** (more visual richness), **smoothness** (a higher
   focused cap at the chosen visual level) or **efficiency** (lower cap and/or quality, plus optional Adaptive
   Graphics). Presets are shortcuts to common combinations, never locks; manual selections stay available.
   Beyond the explicit Adaptive Graphics opt-in and physical limits, no automatic policy may silently
   override or rewrite the stored player choice.
2. **Focused, unfocused and hidden are distinct states.** Focused/unfocused here mean OS window focus for a
   visible window; they are unrelated to the camera's focus-creature or focus-habitat operations.
   - **Constant FPS** uses the focused limit while the window is visible, whether or not it has focus.
   - **Adaptive Background FPS** uses the focused limit while visible and focused, and the unfocused limit
     while visible and unfocused, clamped so it can never exceed the focused limit:
     **effective = `min(unfocusedFps, focusedFps)`**.
   - Both background policies are selectable and work with every quality and Adaptive Graphics setting.
     Hidden or minimized is **not** merely unfocused: rendering is suspended rather than rendered at any
     background rate (rule 6).
3. **Adaptive Graphics is optional and separate from Adaptive Background FPS.** It is a player-controlled
   on/off choice. **On:** the effective graphics budget may be lowered by performance pressure only within the
   player's selected quality ceiling, one step at a time, under hysteresis, cooldown and gradual recovery;
   the ceiling is never exceeded and the stored preference is never rewritten. **Off:** there is no
   performance-driven graphics downgrade; visibility/chunk culling, effective-overview coverage/LOD and frame
   scheduling remain. The two adaptive systems are independent: Adaptive Background FPS can be on while
   Adaptive Graphics is off, and Constant background can be combined with Adaptive Graphics on.
4. **Every quality level supports the whole world, and Low preserves the diorama's identity.** Low, Medium and
   High all render the full connected **36-tile world** and support overview and continuous camera movement.
   No quality mode or adaptive step removes a habitat, tile, creature, landmark, collectible-bearing or
   gameplay-authoritative object, or changes world capacity. Low is a lighter presentation of the same art,
   not a placeholder or a different style: it preserves every creature's body, silhouette and face, the
   designer-toy art direction, habitat identity, major landmarks, essential readability and gameplay objects.
   No visible quality flickering and no unacceptable Low degradation are binding acceptance criteria.
5. **Graphics and frame rate are never a gameplay policy.** Quality, adaptive steps, FPS caps, background
   policy and hidden/minimized state never alter gameplay progression, reward rates, collectible outcomes,
   physics results, AI decisions, timers or authoritative world state. Logical progression advances on
   elapsed world time independent of rendered frame count; rewards come from elapsed-time ledger ticks, never
   from a frame count. Equivalent logical progression across FPS profiles, and continuity of weather,
   surfaces, season and environment across modes, are binding requirements; any outcome drift is a defect
   to fix, not an accepted trade-off.
6. **Hidden/minimized windows avoid unnecessary rendering.** When the window is hidden, minimized or
   tray-hidden, presentation rendering is suspended: no presentation frames, no presentation animation and no
   presentation particles. The world still lives through the existing bounded hidden logical-only fixed-step
   simulation (`desktop.power.hiddenSimHz`, provisional) and safe reconciliation on restore
   (`maxCatchUpSeconds`; Pillar 6). Hidden mode is not governed by the Constant or Adaptive background FPS
   target. Returning to visible restores rendering from reconciled world state without freezing or replaying an
   unbounded backlog. This must be shown for both hiding and minimizing, not inferred from a flag alone.
7. **Every preference persists across restarts.** Every field of the performance settings — graphics
   quality, focused FPS, unfocused FPS, background policy and Adaptive Graphics — survives closing and
   reopening the desktop app, as do the derived preset/Custom state and the restored effective policy.
   Preferences are validated and normalised on load; malformed or missing values fall back safely rather than
   blocking startup. Restore Defaults returns to **Balanced**, the default. Legacy quality/frame-cap
   preferences migrate once into the new object; the new runtime does not read legacy player-save quality or
   frame-cap fields to drive behaviour.
8. **The controls live on a normal-player surface.** The desktop Settings sheet becomes the **Graphics &
   Performance** page, accessible to every player rather than only Studio or a hidden flag. It exposes the
   preset chips (Eco / Balanced / Beautiful / Performance plus a Custom indicator), Low/Medium/High quality,
   Focused FPS, Constant/Adaptive background policy, Unfocused FPS, Adaptive Graphics On/Off, Restore Defaults
   and human-readable impact hints. Existing sound, click-through and always-on-top controls remain below.
9. **Claims require evidence.** Caps are targets, not guarantees. The GPU-memory figure is an estimate and is
   never presented as measured GPU memory. Studio is an authoring viewport, not proof of desktop frame caps.
   No deliverable or acceptance criterion is **PASS** without recorded evidence at the stated conditions and
   hardware; nothing in this section or its tables is a measured result.

### Presets and effective policy

The initial values below mirror `content/desktop.json → desktop.performance` at documentation time. All
values and tuning are **provisional until measured**; the content file is authoritative.

| Preset | Graphics quality | Stored focused FPS | Stored unfocused FPS | Background policy | Adaptive Graphics | Intent |
|---|---|---:|---:|---|---|---|
| **Eco** | Low | 22 | 15 | Adaptive | On | Efficiency |
| **Balanced** (default) | Medium | 60 | 22 | Adaptive | On | Balanced default |
| **Beautiful** | High | 30 | 22 | Adaptive | On | Beauty over maximum smoothness |
| **Performance** | High | 60 | 60 | Constant | On | Smoothness while visible |

- Built-in presets are shipped starting points. A manual change to any performance field that no longer
  matches a built-in combination shows **Custom**; manual changes do not lock the player into a preset.
  **Restore Defaults** resets every performance field to Balanced. A new player, or missing/invalid stored
  settings, starts at Balanced.
- Performance's stored `unfocusedFps` is 60, but under `constant` the unfocused value is inert: the visible
  window renders at the focused limit (60) regardless of focus. The Unfocused FPS control is disabled or
  hidden under Constant with an explanation. Under Adaptive, an unfocused choice above the focused limit is
  explained in the UI as clamped to that limit.

| Window state | Rendering | Effective render limit |
|---|---|---|
| Visible + focused | Renders | `focusedFps` under either background policy |
| Visible + unfocused, background `constant` | Renders | `focusedFps` (unfocused FPS not used) |
| Visible + unfocused, background `adaptive` | Renders | `min(unfocusedFps, focusedFps)` |
| Hidden / minimized / tray-hidden | Rendering suspended; no presentation animation or particles | Not governed by focused/unfocused FPS caps; logical-only fixed-step progression continues, with safe reconciliation on restore |

### Frame scheduling and animation

- **Accumulator, not busy-wait.** The shared frame scheduler integrates actual `requestAnimationFrame` deltas
  and retains the remainder to decide when a presentation frame is due. It must not busy-wait or spin, and must
  not slow, stretch or otherwise hack the simulation timescale to make a cap easier to hit.
- **22 FPS is real, not rounded.** On a 60 Hz display a 22 FPS target is produced by alternating 2- and
  3-vsync intervals according to the accumulator remainder. Frame pacing must be validated at every supported
  cap, including 22 FPS on common display refresh rates, not only on the test host's default.
- **Caps are targets, not guarantees.** The effective limit is a requested ceiling for presentation; achieved
  FPS, frame-time distribution and any shortfall are measured and reported with hardware/runtime conditions.
- **Logic and animation are separate.** Logical progression, physics and rewards advance on elapsed world
  time independent of rendered frame count (with bounded fixed-step logical updates while hidden), so
  changing FPS or quality cannot change gameplay outcomes; rewards accrue from elapsed-time ledger ticks,
  never from rendered frames. Presentation animation is evaluated on render frames (15–60 Hz) and suspended
  while hidden. There is no separate animation-quality downgrade lever; none is claimed.

### Settings architecture and persistence

The shared preference is one validated object:

```ts
type GraphicsQuality = 'low' | 'medium' | 'high';
type RenderFPS = 15 | 22 | 30 | 60;
interface PerformanceSettings {
  graphicsQuality: GraphicsQuality;
  focusedFps: RenderFPS;
  unfocusedFps: RenderFPS;
  backgroundPolicy: 'constant' | 'adaptive';
  adaptiveGraphics: boolean;
}
```

- **Pure settings module — `src/core/performanceSettings.ts`.** Owns the
  types, content-backed preset definitions/defaults with a safe fallback, validation/normalisation, `Custom`
  matching, human-readable hints and one-time legacy migration. It has no DOM, Electron, rendering or gameplay
  dependency. The stored object has five fields; `Custom` is derived by matching them against built-in
  presets, not a separate hidden mode.
- **Shared runtime — `src/world/performanceRuntime.ts`.** One policy
  and state layer for desktop and Studio: resolves the effective FPS cap from focus/visibility and background
  policy, resolves selected quality and effective budget under Adaptive Graphics, owns frame pacing and
  adaptive observation, and exposes read-only diagnostics. Hosts do not fork the policy; gameplay state never
  reads it.
- **Pure policy helpers — `src/core/performancePolicy.ts`.** The
  window-activity → frame-policy resolver, accumulator `FrameScheduler` and adaptive-graphics controller
  (hysteresis/cooldown/recovery, ceiling) live as pure, testable functions/classes; the shared runtime applies
  them to the one world. They do not read or write gameplay state.
- **One player store.** The player's preference is stored once in Electron `userData/settings.json` under
  `performance`, written through the desktop shell. There is no second player performance store in the save,
  a desktop renderer-local key or Studio; Studio World Lab may keep its own authoring-preview state
  separately, but that is not a player preference and never feeds the desktop runtime. Browser preview uses a
  `localStorage` fallback for that same single desktop object. Loads validate and normalise; missing/invalid
  fields fall back safely; malformed data never blocks startup. A complete stored `performance` object wins
  over legacy hints.
- **Legacy migration.** Old `quality` / `frameCap` preferences are migrated once to the new object. Legacy
  Player-save `quality` and `frameCap` fields are retained only for migration/back-compatibility; they never
  drive the new runtime. The legacy `desktop.quality.tiers` list remains low-level authoring/selftest content;
  the new desktop path applies the `desktop.graphics` budgets directly.
- **Content ownership.** `desktop.performance` holds the default preset, preset values and adaptive
  controller tuning; `desktop.graphics` holds the inspectable Low/Medium/High budgets. The machine values in
  `content/desktop.json` are authoritative, with a safe fallback mirroring initial values in the pure module.
  Tuning changes require updated evidence; they never change gameplay rules.

### Graphics quality budgets (provisional)

These are the content budgets in `content/desktop.json → desktop.graphics` (the file is authoritative),
recorded here as tested on 2026-12-15. They remain **provisional product tuning**, are inspectable in the
effective budget and World Lab diagnostics, and are not a claim that any budget delivers a target frame rate
by itself. The existing
`desktop.quality.tiers` low-level authoring presets are retained but are not the new player-facing quality
levels.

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

**Unsupported or limited systems are stated in the inspectable budget, never faked.** Ambient occlusion and
the post-processing path are unavailable under the orthographic World Camera because the pinned GTAO pass is
perspective-only; every budget has them off and no orthographic AO is claimed. MSAA is fixed at renderer
creation and is not a per-preset toggle; render scale changes effective sampling. Textures use one shared
native set with no runtime texture-downscale lever. Contact shadows stay baked and are not an independent
runtime lever. Prop LOD remains the projected-size visibility policy of Pillar 5: LOD1 is the real single-mesh
GLB drawn without directional shadow casting, LOD2 hides low-importance decor; low-importance decor may hide
below `hideBelowPx`, while hero/landmark and identity props keep their protections and are never hidden by
the LOD rule. Low uses more aggressive thresholds; it is not geometric simplification. Dynamic sun shadows
may be off at Low and are off in effective overview at every quality; baked contact shadows remain. Animation
follows render frames and is suspended hidden; no separate animation-quality downgrade is claimed.

### Adaptive Graphics (optional)

Adaptive Graphics is a separate on/off control from the background frame-rate policy. Its changes are
presentation-only, runtime state: the player's stored quality ceiling and preset are not rewritten.

- **On — downgrade only inside the ceiling.** The selected quality is the ceiling. Under sustained frame-time
  pressure the effective budget may step **High → Medium → Low**, **Medium → Low**, or stay at **Low**. At most
  one step happens per cooldown. Pressure is indicated by sustained CPU frame work above its downshift ratio
  or, where measurable, GPU timer time above its downshift ratio; calm requires sustained CPU load below the
  upshift ratio and, where measurable, GPU time below it. Hysteresis requires multiple consecutive pressured
  windows before a downshift; a cooldown prevents rapid oscillation; after a calm period recovery is gradual,
  one step up at a time, and never above the player's ceiling. A manual setting change resets adaptation to
  the newly selected ceiling.
- **Off — no performance-driven downgrade.** With Adaptive Graphics off, the effective graphics budget stays
  at the selected quality. Visibility/chunk culling, effective-overview coverage/LOD and frame scheduling
  remain active because they are rendering policy, not a graphics downgrade. Both settings preserve full
  world support and identical gameplay logic.
- **Measured-scope provisional controller tuning** mirrors `desktop.performance.adaptive` (content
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

Pressure is missed cadence (average rendered-frame interval above `intervalDownshiftRatio × target interval`),
CPU work above `downshiftLoadRatio × interval`, **or** measurable GPU time above
`gpuDownshiftRatio × interval`. Calm requires the average interval within `intervalCalmRatio × target interval`,
CPU below `upshiftLoadRatio × interval`, and, where measurable, GPU below the same ratio. A manual setting
change resets adaptation to the new ceiling.

### Player interface and Studio diagnostics

- **Desktop → Settings → Graphics & Performance (normal-player surface).** Preset chips for Eco / Balanced /
  Beautiful / Performance with a **Custom** indicator; Graphics quality Low/Medium/High; **Focused frame
  limit** (Focused FPS) 15/22/30/60; **Background behaviour** (Background policy) Constant/Adaptive;
  **Unfocused frame limit** (Unfocused FPS) 15/22/30/60, disabled or hidden with an explanation under
  Constant and with a clamped explanation when Adaptive's unfocused value exceeds the focused limit; Adaptive
  Graphics On/Off; Restore Defaults; and human-readable impact hints. Existing sound, click-through and
  always-on-top controls stay available below. Every change is persisted and reflected in the derived
  preset/Custom indicator.
- **Studio → World Lab.** Extended with the shared settings/preset controls and diagnostics: requested FPS
  cap, effective FPS cap, actual measured FPS, frame-time distribution, focus/visibility state, selected
  graphics preset, effective budget, adaptive quality changes, draw calls, triangles, CPU workload, GPU timing
  where measurable, process memory in the desktop shell / JS heap in Studio, and simulation workload. The
  GPU-memory figure remains a documented JS-side **estimate**, clearly labelled as an estimate and never
  reported as measured GPU memory; unavailable timers or memory readings are shown as unavailable, not
  invented.
- **One policy, honest hosts.** Desktop and Studio use the shared runtime/settings; actual FPS caps are
  validated in the real Electron desktop loop. Studio remains an authoring viewport: its diagnostics can
  illustrate policy and pacing, but they cannot prove a desktop render cap or replace desktop acceptance.

### Acceptance and evidence

Acceptance was evidenced on 2026-12-15 in the real Electron 45.7.0 dev runtime on built `dist/` (Windows
10.0.26300 x64, AMD Ryzen AI 7 350 w/ Radeon 860M, 16 logical CPUs, 31.1 GB RAM, DPR1, desktop window
460×430). All **23/23** Electron scenarios exited 0 with a report produced; the real Studio run completed
`ok:true` with 0 browser/console errors and 7 captures. Measured values, conditions and limitations are in the
[main report](../reports/user-graphics/USER-GRAPHICS-REPORT.md),
[PERFORMANCE](../reports/user-graphics/PERFORMANCE.md),
[ACCEPTANCE](../reports/user-graphics/ACCEPTANCE.md),
[VISUAL-REVIEW](../reports/user-graphics/VISUAL-REVIEW.md) and
[KNOWN-LIMITATIONS](../reports/user-graphics/KNOWN-LIMITATIONS.md); per-criterion results/statuses are in the
[roadmap addendum](../docs/ROADMAP.md#addendum--user-controlled-graphics-frame-rate--desktop-power-owner-directive-2026-12-15)
and the [integration record](../docs/consolidation/2026-12-15-user-graphics.md). Functional/policy criteria are
evidenced for the tested scope, with limited PASS where noted; art and framing remain provisional and no
human art approval is implied.

- **Matrix, pacing and coverage:** all 12 combinations (3 graphics qualities × 4 FPS caps: 15/22/30/60) ran
  on the full 36-tile world with a continuous camera tour (min 36 visible tiles in every row). Page-mean FPS
  was **14.88–14.90 at 15, 21.93–22.03 at 22, 29.83–29.98 at 30 and 58.10–59.80 at 60**. All 15/22/30 rows
  are essentially on target; High@60 measured 58.10 fps, a small shortfall against the 60 target with one
  33.4 ms p99 sample. Calls 1,131–1,188, triangles 3.28–3.39M and working set 2.44–2.54 GB remain dominated
  by prop geometry. Creature animation was evaluated on rendered frames (15 and 22 FPS rows included; per-agent
  evaluations rose with cap, e.g. Low 199/284/364/659 at 15/22/30/60).
- **Window states, persistence and adaptation:** real focus/blur produced focused→unfocused→focused
  Medium 59.63→21.87→59.63 fps (Adaptive 60/22), Constant Medium focused 59.73→unfocused 59.75 at the 60 cap
  with stored unfocused 15 ignored, and High 59.67→29.67→59.67 (Adaptive 60/30). Hide and minimize each
  froze presentation steps/particles/animations while logical-only steps advanced and world time rose 3.0 s;
  restore reconciled 0.0273 s / 0.0313 s in one bounded step with 0 dropped seconds. Two-launch persistence
  restored custom High/30/15/Constant/Adaptive Off and measured 29.50 fps (page 29.65) at cap 30. Adaptive
  Graphics under real external CPU contention stepped High→Medium→Low then recovered Low→Medium→High within
  cooldown, ending at the requested High ceiling; unit tests cover the Low floor, hysteresis, cooldown,
  recovery, GPU/cadence pressure, Off and reset. The Settings UI and Studio controls were exercised by real
  clicks; Studio remains an uncapped authoring viewport and its clamp case (focused 15 / unfocused 60 →
  effective background 15) was covered there and in unit tests, not by a desktop selftest run.
- **Neutrality, continuity and resources:** across all 12 rows, points rose by 5 over 5.003–5.070 s world time
  (59.2–60.0 points/min; ≤1.4 % spread on quantised 1-Dew ticks), with the same 4 creatures, 36 tiles and 246
  colliders; rain (Medium/30: 29.86 fps, wetness 0.4288, 1,488 itemised hits) and snow (High/15: 14.93 fps,
  snow cover 0.1916) tours kept the full world visible. Repeated preset cycling (17 changes over ~21 s) showed
  non-monotonic JS heap 130.7→176.3 MB peak, programs 35→68 then plateau, and bounded draw calls — a short
  stress only, not a multi-hour leak qualification. Low keeps all creatures, habitats and landmarks; the
  visual review was agent-only (with the pre-existing onboarding card overlapping desktop screenshots) and no
  continuous flicker protocol or human art approval applies.
- **Evidence conditions and limits:** the suite launched Electron with `--no-sandbox` after the first
  successful sandboxed smoke because Chromium's normal sandbox was unavailable in this Windows session
  (`EXCEPTION_BREAKPOINT`); Electron therefore ran at Low mandatory integrity, with isolated profiles and raw
  staging in a dedicated Low-integrity directory (`icacls`) copied back by the runner. This is an
  execution-environment workaround, not app code. Results describe the Electron dev runtime on built `dist/`
  (not a packaged portable executable), one AMD iGPU at DPR1, and were collected before final debug-log
  removal/CSS polish; the UI scenario was re-collected on the final build, whose hot path differs only by
  removed temporary console debug logs and a settings CSS top margin. One brief CPU/GPU stall sample occurred
  during the Medium→Low transition under CPU contention; no flicker-free guarantee, long soak or
  multi-hardware qualification is claimed. Estimated GPU memory is never measured GPU memory, and Studio
  authoring numbers are not desktop FPS proof.

## Implementation mapping (provisional, 2026-12-15)

> **Superseded in part by [ADR 0040](decisions/0040-user-controlled-quality-frame-rate-and-desktop-power.md) — owner
> directive, 2026-12-15.** This mapping records the world-scalability baseline as implemented on
> `feat/world-camera-scalability`. The player-facing controls it describes — active/ambient/eco auto
> scheduling, automatic quality-tier stepping and the Auto/60/30/15 **Frame limit** in the player save — are
> legacy/authoring-only and no longer drive the desktop player. The player runtime is now ADR 0040's user
> `PerformanceSettings` with real window focus/blur handling and the hidden/minimized logical-only 2 Hz path;
> see [USER-CONTROLLED QUALITY & RESOURCE MANAGEMENT](#user-controlled-quality--resource-management) above for
> the current player-control standard. Chunk visibility culling, effective-overview coverage/LOD, adaptive
> shadow focus, hidden simulation and reconciliation, and the GPU-memory estimate continue as described; where
> this mapping and the new section differ, the new section governs. The measured results below are for that
> earlier baseline, not for the new controls or budgets.

This section maps the pillars to the repository as provisionally implemented for the owner directive of
2026-12-15. It is descriptive, not a second standard: source files and tests are authoritative, and if they
differ from this prose the prose is corrected. Nothing here is human art approval.

### Camera and navigation — Pillars 1, 3 and 4

- **`WorldCameraController` (`src/world/worldCamera.ts`)** is the gameplay camera, driven by pure,
  Node-testable math in **`src/core/worldCameraMath.ts`** (camera basis, projected fit height,
  cursor-anchored zoom, drag pan, zoom-dependent pan bounds, view-profile classification with hysteresis,
  versioned camera state). `PocketWorld.camera` is the controller's `THREE.OrthographicCamera` for both
  Studio and desktop; the former perspective rig and its distance search are replaced. The content preset
  names stay: `applyCameraPreset` uses the default Hero angles for gameplay, while in the **Studio only** a
  preset with a different yaw/pitch (`low`, `top`, `front`, `side`) is treated as an authoring view
  (`setAuthoringAngles` + world fit). The desktop never calls those presets, and no pointer, wheel or key
  gesture rotates or tilts the camera.
- **Fixed angles from content.** The controller reads `environment.camera.world` in
  [content/environment.json](../content/environment.json): orthographic projection, yaw 45° and pitch 33°
  taken from the Hero 3/4 composition (the same angles as the `hero` preset in chapter 07; both the preset and
  the world values are provisional content), fit and pan margins, damping, close/world height factors, view
  thresholds and zoom limits. The angles are construction values, not player controls: the controller exposes
  **no player rotation, tilt or orbit API**. `setAuthoringAngles`/`resetAuthoringAngles` exist solely for
  Studio authoring and legacy evidence captures; the desktop runtime never calls them and no gesture is bound
  to them.
- **Free navigation.** Public operations are pan (`panByPixels`), zoom (`zoomBy` around the cursor,
  `zoomTo`), `screenToGround`, `focusCreature` (optionally following until a pan cancels it), `focusHabitat`,
  `focusWorld` (all connected tiles), `setProfile` (`close` / `habitat` / `world`), `reset`, and `saveState` /
  `restoreState` (versioned `{ version: 1, x, z, viewHeight }`). Camera motion is damped in `step(dt)`; fits
  are computed from projected tile and prop extents, never from a perspective distance. Camera changes never
  rebuild the world: the controller only updates the camera and derived visibility state. Only a structural
  change (`PocketWorld.rebuildDiorama`, e.g. a content edit) calls `rebuildChunksAndCamera()` to hand chunk
  and habitat fits to the controller after the rebuild — never a pan, zoom, focus, profile or reset.
- **Studio and desktop integration.** Both hosts construct the same `PocketWorld`, so both use the same
  orthographic controller and camera maths. In the desktop, `bootCamera()` restores a saved `cameraState`
  through `parseCameraState` / `restoreState` when the saved `desktop.camera.revision` matches the content
  revision and the state parses; otherwise it opens through `cameraForFraming`, which maps the retained
  `framing` preference onto world-camera targets (`diorama` → default habitat view, `cozy` → habitat reset
  then zoom to 0.68 × habitat height, `creature` → follow the first creature). The old perspective zoom
  value is not used; raising `desktop.camera.revision` later drops a saved framing preference once.
  `persistCameraIfChanged` writes the versioned camera state (and the derived zoom) back to the desktop
  settings when the controller `revision` changes.
- **Studio viewport (`src/studio/viewport.ts`).** The default is the same fixed world camera: left/right
  drag pans with `worldCamera.panByPixels`, the wheel zooms at the cursor with `worldCamera.zoomBy`, and
  `setFraming` maps framing choices onto world-camera targets (reset / closer zoom / focus creature). The
  legacy `OrbitControls` are created but **disabled by default** and are enabled only by explicit Studio
  authoring helpers that call `takeCamera()`; `releaseCamera()` disables them and returns to the fixed world
  camera. Presets go through `applyCameraPreset` (authoring angles + world fit for non-default yaw/pitch).
  Authoring orbit/angles remain a Studio tool and are never bound in the desktop.

### World composition and chunks — Pillars 1 and 2

- **`src/core/worldLayout.ts`** holds the pure composition/capacity rules: `worldLayoutConfig` reads
  `environment.world`; `checkWorldCapacity` rejects more than four habitats, a habitat that is not nine tiles
  3×3, overlapping tiles, tiles outside the 6×6 grid or more than 36 tiles; `composeWorldContent` merges
  registered scenes into one shared world `Scene` without mutating input content; `habitatsFromSlots` builds
  the fixture from the content slots; `worldCapacityReport` summarises the result. Tile ids become
  `${habitatId}:${tileId}`, tiles are offset by their slot origin, creature ids and spawn tiles are
  namespaced, ambient counts are summed and one shared atmosphere profile (currently `atmosphereFrom:
  "autumn-hollow"`) is used for the composed world.
- **Loading the fixture.** `fetchWorldContent` in `src/core/content.ts` loads the base content plus every
  habitat scene named by `environment.world.slots` and composes them into one persistent world `Scene`
  through `composeWorldContent`; missing scenes are reported, not silently faked. The single-habitat game
  path keeps using `fetchContent` with the selected scene and never composes. The desktop shell can open the
  stress world with `?world=lab` (or `--world=lab` in the packaged shell; `lab`, `4` and `stress` are
  accepted), which loads the four-habitat, 36-tile world through this path; normal play remains a
  one-habitat world selected as before.
- **The Lab fixture.** `environment.world.slots` places the four existing production habitats —
  `forest-glade`, `moonbell-springs`, `sakura-retreat` and `autumn-hollow` — at origins `[0,0]`, `[3,0]`,
  `[0,3]` and `[3,3]`, composing a **2×2-habitat, 6×6-tile, 36-tile world** in the World Scalability Lab and
  world runtime fixture. A solo habitat remains a **one-habitat world** built the normal way; it is not
  composed with empty slots.
- **Chunks and shared state.** `buildWorldChunks` (`src/world/worldChunks.ts`) derives, from the built
  `ResolvedTile`s, tile views and prop views, **one chunk per tile**: stable id, habitat id, local id, tile
  type and level, bounds (tile body plus real prop boxes), projected fit points, its tile view and prop
  views, water count. It also derives one habitat runtime record per habitat (tile ids, spawn/creature
  ownership, bounds, fit points, centre) and the world fit points. `PocketWorld.chunks`,
  `PocketWorld.habitats` and `PocketWorld.worldFitPoints` hold them; `rebuildChunksAndCamera()` hands them
  to `WorldCameraController.setWorld(...)` and `AdaptiveRuntime.attach()` after a diorama rebuild. A chunk
  is a rendering/accounting unit only: all chunks belong to the **one `PocketWorld`**, one navigation grid,
  one physical world, one surface state and one economy/ledger; there is no per-chunk simulation.
- **Player-facing slot assembly is not wired yet.** `environment.world.slots` and the Lab compose the
  four-habitat fixture; there is no player UI yet for choosing, moving or unlocking habitat slots, and the
  solo player flow remains one habitat. That is a stated gap below, not a hidden claim.

### Adaptive rendering and simulation — Pillar 5

- **Pure policy: `src/core/adaptivePolicy.ts`.** `propImportance` grades props (4 = tree/hero landmark
  silhouette, never hidden; 3 = interactive/emitter identity prop; 2 = bush/flower; 1 = low decor).
  `choosePropLod` is the screen-space projected-size LOD policy with hysteresis and a minimum dwell: close
  and habitat views keep visible props at LOD0; in world overview, ordinary props drop below
  `lod1BelowPx`, low-importance decor drops further below `hideBelowPx`, while importance 4 and 3 props are
  never hidden by the rule. `desiredSimulationActivity` assigns `high` (pending interaction, or visible
  within `activeRadius` of the camera focus), `reduced` (visible, farther away) and `dormant` (off-screen and
  not interacting); `aiDecisionsPerSecond` maps those levels to the brain decision cadence. All thresholds
  are content values under `environment.adaptive`.
- **Runtime: `src/world/adaptiveRuntime.ts`.** `AdaptiveRuntime` executes those decisions and nothing else,
  through three hooks: `attach()` after a world/chunk/scatter rebuild; `beforeUpdate(dt)` after the camera
  step and before creatures update; and `beforeRender()` at the top of `PocketWorld.render()`. Its
  `probe()` returns an `AdaptiveReport` for the Lab and benchmark export: view profile, visible/total chunks
  and habitats, `lod0`/`lod1`/`lod2` counts, `culledChunks`, `shadowCasters`, `shadowsAllowed`,
  `postEnabled`, `particleScale`, `vegetationScale`, `activeHabitatId`, simulation counts and per-agent
  activity, plus `overviewActive` / `overviewReason` (`world-profile`, `visible-coverage` or `none`).
  - **Chunk culling.** The runtime builds the camera's orthographic frustum and tests every tile chunk's
    bounds expanded by `cullMargin` (provisional 0.8 m); hidden chunks lose their tile group and props, and
    their props count as LOD2. Culling is a display decision: navigation, physics, surfaces, creatures and
    the ledger keep running for every chunk.
  - **Effective overview (`world` profile or visible coverage).** A 2×2 connected world is dense enough
    that a habitat-fit or mid-zoom orthographic view can legitimately see 25–35 of the 36 chunks. Applying
    the overview budget only when the label is `world` made a 35-tile habitat framing draw every prop plus
    its shadow pass (measured Studio high before the fix: 1,948 calls / 6.30M triangles). The runtime
    therefore counts chunks intersecting the **tight** frustum (no culling margin) and treats the view as
    an effective overview when `profile === 'world'` **or** tight-visible chunks ≥
    `environment.camera.world.worldMinVisible` (provisional 22). It reports which rule fired. This is a
    rendering budget decision only: camera profile, navigation, simulation and rewards are unchanged.
  - **Prop visibility LOD (effective overview only).** Non-overview views restore every visible prop to
    LOD0 and the tier's normal shadow flags. In an effective overview the runtime projects each prop's real
    height to CSS pixels and asks `choosePropLod`. LOD1 is the real single-mesh GLB still drawn but **without
    directional shadow casting**; LOD2 is hidden. Importance-4 trees/landmarks stay LOD0, importance-3
    identity props never drop below LOD1, and only low-importance decor can reach LOD2 under `hideBelowPx`.
    Hysteresis and `minDwellSeconds` (0.8 s) apply as described above.
  - **World-overview budgets.** In an effective overview: directional shadow casters are off
    (`overview.shadows: false`; sun shading and contact shadows remain); the post-processing composer is
    skipped (`overview.post: false`; note the orthographic AO gap below); scatter draws
    `vegetationScale` (provisional 0.18) of each cluster, shuffled deterministically so the subset is
    spatially even; and particles, vegetation quality, precipitation, water spray and mist emitters are
    scaled by the effective overview particle budget (`effectiveParticleScale`, provisional
    `overview.particleScale: 0.3`). Scatter clusters of habitats with no visible chunk are hidden, so only
    habitats in view pay for scatter. These are drawing budgets: weather, surfaces, seasons, deposits and
    pool authority keep running.
  - **Adaptive local shadow focus.** When shadows are enabled and the effective overview is not active, the runtime
    calls `LightRig.setShadowFocus(center, radius)` with the camera target and a radius derived from the
    view height (clamped), re-centring the sun's shadow camera extent on the area being looked at while
    keeping the same shadow map and tier. It moves only when the target has moved more than 0.35 m or the
    radius changed by more than 0.4 m, so small pans do not thrash the shadow camera.
  - **AI activity levels.** Each frame the runtime projects each creature into the camera frame (with a
    small edge margin), measures its ground distance from the camera target, and detects pending interaction
    (the player's call target, a followed/focused creature, or a creature that is airborne/jumping). It then
    calls `desiredSimulationActivity`. Promotion to `high` is immediate; demotion waits for a 1.5 s dwell so
    panning and zooming do not flap the cadence. The resulting `simLevel` and `aiInterval` are set on the
    creature. **Physics and reward ticks are kept stable**: creature motion, path following, physics,
    animation and passive ledger ticks run every tick regardless of level; only the brain's decision
    cadence is reduced, and the brain receives the accumulated elapsed time when it runs. A level change
    never teleports a creature, drops its path or pauses its rewards, so the camera and AI cadence cannot
    change outcomes, rewards or progression. Weather, season, surfaces and deposits remain authoritative
    world state and continue to advance in overview and hidden modes.

### Desktop power and hidden behaviour — Pillar 6

> **Legacy player-control description — superseded in part by [ADR 0040](decisions/0040-user-controlled-quality-frame-rate-and-desktop-power.md).**
> The active/ambient/eco auto schedule, Auto/60/30/15 **Frame limit** and automatic quality-tier stepping
> described in this subsection are historical/authoring-only and are not the desktop player runtime. The
> player runtime is ADR 0040's user `PerformanceSettings` with real window focus/blur handling and the
> hidden/minimized logical-only 2 Hz path; see
> [USER-CONTROLLED QUALITY & RESOURCE MANAGEMENT](#user-controlled-quality--resource-management) above. The
> hidden bounded simulation/reconciliation and adaptive rendering described here remain in force.

- **Pure policy: `src/core/runtimePolicy.ts`.** `classifyPowerMode` maps hidden state and time since
  interaction to `active` / `ambient` / `eco` / `hidden`. `effectivePower` resolves the mode target against
  the quality tier's own caps and an optional user frame cap: `fps = min(mode target, tier cap, user cap)`;
  `hidden` returns no rendering (`fps: 0`, zero interval) with simulation continuing. `frameDue` is the frame
  limiter; `planHiddenReconcile` bounds restoration catch-up; `effectiveParticleScale` is shared with the
  rendering policy; `powerModeForPhase` maps legacy selftest phases (`idle` → `ambient`, `background` → `eco`).
- **Content: `content/desktop.json → power`.** Provisional values: active 60 fps, ambient 30 fps, eco 15 fps,
  ambient after 20 s, eco after 120 s, hidden simulation 2 Hz, maximum reconciliation 20 s. The existing
  `desktop.quality.tiers` caps and `desktop.adaptive` frame thresholds remain in force.
- **Desktop loop (`src/desktop/main.ts`).** `powerNow(now)` resolves the current mode (`forcedPhase` for
  self-tests through `powerModeForPhase`, otherwise `classifyPowerMode(isHidden(), seconds since
  interaction, desktop.power)`, where `isHidden()` is `document.hidden || windowHidden`) and calls
  `effectivePower(mode, desktop.power, world.tier, forcedFrameCap ?? settings.frameCap)`. `frame()` returns
  without scheduling a frame while hidden, asks
  `frameDue(now, lastFrame, power.intervalMs)` for the frame limit, and skips update+render when the
  interval has not elapsed. Auto-quality uses the same effective fps target for downshift/upshift (auto
  quality is disabled while the selftest forces a tier/phase so a measurement always describes the stated
  tier). The
  per-second report includes `powerMode`, `powerTargetFps`, `frameCap`, the camera probe, the adaptive
  report, the world composition (`solo` or connected four-habitat, habitats, tiles, creatures) and the last
  hidden reconcile plan; `window.pb.runtime` exposes camera/adaptive/power diagnostics for the Lab and
  evidence tools. The self-test's legacy `--yaw` flag is ignored: a benchmark cannot exercise an orbit state
  that players do not have.
- **User frame limit.** The player's desktop sheet has a **Frame limit** choice — Auto, 60, 30, 15
  (`frameLimitChoices()` in `src/desktop/player/viewModel.ts`). The choice is saved as `settings.frameCap`
  in the player save (`SaveState.settings.frameCap`), is part of `PlayerSettings`, and is forwarded to the
  shell settings. `effectivePower` can only lower the rate with it; `parseFrameCap` also accepts a positive
  numeric cap. "Auto" leaves the power targets and tier caps in charge.
- **Hidden behaviour.** Electron runs with `backgroundThrottling: false` so the world keeps living while
  the window is unfocused; a consequence is that a hidden or minimised `BrowserWindow` can keep
  `document.hidden === false`. The shell therefore also sends `pb:window-hidden` on its `hide`/`show` and
  `minimize`/`restore` events (preload: `onWindowHidden`); selftest sends the same signal explicitly around
  `win.hide()`/`showInactive()` for determinism. The page treats `document.hidden || windowHidden` as
  hidden. The rAF `frame()` loop stops rendering when hidden. Entering hidden calls `startHiddenSim()`, which runs a timer at `desktop.power.hiddenSimHz` (provisional
  2 Hz, clamped to ≥ 0.5 Hz). Each `hiddenTick` advances the world by `1 / hiddenSimHz` seconds in fixed
  sub-steps of at most 0.1 s (`advanceSimulation`) and counts the simulated time. When the window becomes
  visible again, `stopHiddenSim()` computes the wall-clock gap and the already-simulated time, calls
  `planHiddenReconcile(gap, hiddenSimulated, desktop.power)` and replays at most `reconcileSeconds` (capped
  by `maxCatchUpSeconds`, provisional 20 s) in the same small fixed steps before resetting
  `lastFrame`/`lastInteraction` and resuming the rAF loop. Time beyond the cap is recorded as
  `droppedSeconds` and not replayed; no single giant `dt` is applied. Ledger ticks happen only during the
  hidden updates and offline accrual uses its own `lastSeen` interval, so rewards are not doubled.
  `pagehide` stops the hidden timer when the page is hidden. A long gap while hidden (laptop sleep, timer
  throttling) is bounded this way instead of an unbounded catch-up.

### World Scalability Lab and measured evidence

- **Instrumentation and the GPU-memory estimate.** `src/render/gpuBudget.ts` (`estimateGpuMemory`) computes
  the documented JS-side estimate used for the provisional ≤ 256 MB GPU-memory target: unique
  `BufferGeometry` attribute and index bytes, `InstancedMesh` instance matrix/colour buffers, material
  textures at RGBA8 × 4/3 mip chain, the directional shadow depth map at the tier's `mapSize` (4 bytes per
  texel), and a 256² PMREM environment estimate when one is present. It returns the MB breakdown
  (`geometryMB`, `instanceMB`, `textureMB`, `shadowMB`, `envMB`), counts, the method string and explicit
  caveats, and is labelled an estimate in every report. It is **not** a driver VRAM query and does not use
  `renderer.info` for the figure; it excludes driver overhead, padding/alignment, shader program storage,
  compressed/internal format differences, framebuffer aliasing and transient uploads. The evidence report
  records it as an estimate with that method and those caveats.
- **Studio → World Lab (the World Scalability Lab, `src/studio/panels/worldLab.ts`).** This is a development
  workspace on the one shared `PocketWorld`, registered between Look and Performance as **World Lab**
  (`world-lab`, hint "Camera, chunks, LOD, simulation and 4-habitat scalability lab"). It never edits
  content, save data or approvals. It can load **One habitat (solo)** or **4 connected habitats · 36 tiles**
  (`fetchWorldContent` → `world.setContent(..., ['scene'])`), drive camera profiles (Close-up, Habitat view,
  World overview, Reset), focus buttons for every habitat and every creature, save/restore camera state,
  preview weather (clear, autumn clear, rain 80%, snow 80%), and toggle diagnostic overlays over the real
  viewport: chunk boxes (green = visible, dashed grey = culled), LOD markers (amber dot = LOD1 without
  shadow, red ✕ = LOD2 culled) and AI activity rings (green high, amber reduced, grey dormant). It also
  benchmarks the four quality tiers (1 s each), captures A/B/current PNG frames and shows a live metrics
  card.
- **Read-only probes behind the Lab.** `PocketWorld.runtimeProbe()` returns the snapshot used by the Lab and
  evidence scripts: world composition, camera probe, `AdaptiveRuntime` report, chunk/habitat records,
  workload (agents, physical colliders, physics Hz, per-agent AI level and interval), renderer readings
  (calls, triangles, fps, frame ms, GPU ms when the timer is enabled, pixel ratio, geometries, textures,
  programs), the `gpuEstimate` breakdown, surface summary and points. `AdaptiveRuntime.snapshotProps()`
  provides the per-prop LOD overlay data (projected px, importance, LOD, visibility). The desktop exposes
  equivalent camera/adaptive/power diagnostics through `window.pb.runtime` and its per-second report.
- **Exportable benchmark JSON.** "Export benchmark JSON" downloads
  `world-scalability-lab-{4hab|solo}-{timestamp}.json` (schema `dioramates-world-scalability-lab/v1`) and
  exposes the same payload as `window.__worldLabBenchmark` for automation. The payload carries the camera,
  adaptive, renderer, workload and GPU-estimate probes (with the explicit note that the GPU figure is a
  JS-side estimate, not measured VRAM), window statistics (mean fps, frame p50/p95/p99/max, GPU ms, sample
  count), the raw last probe, per-tier samples, recent frame history, saved camera state and capture
  markers. **Actual measured results live in `reports/world-scalability/`**; that path is the sole source
  of measured results, and this chapter does not restate, invent or round them. The status of each
  provisional target is maintained in [docs/ROADMAP.md](../docs/ROADMAP.md) by the lead after validation.

## Provisional targets (not results)

The owner directive sets the following **provisional targets** for the full 36-tile, four-habitat world.
They are targets to measure against, **not claims that anything is met**. No row below is marked met by this
chapter or by the code it describes; measured values come only from `reports/world-scalability/`, and the
lead updates the status in `docs/ROADMAP.md` after validation.

| # | Measure | Provisional target | Basis and notes |
|---|---|---|---|
| 1 | World capacity | **36 tiles** — 4 connected habitats × 3×3 tiles, 2×2 group in a 6×6 world | composition, navigation and rendering of the full World Lab fixture |
| 2 | Draw calls | **≤ 150** | full world, measured at the specified tier and view |
| 3 | Triangles | **≤ 300,000** | full world, measured at the specified tier and view |
| 4 | Frame rate, active | **60 fps** | visible, player interacting; subject to quality-tier caps |
| 5 | Frame rate, ambient | **30 fps** | visible, idle; subject to quality-tier caps |
| 6 | CPU frame time | **≤ 5 ms** | per-frame simulation + render CPU cost, measured method recorded with the result |
| 7 | GPU frame time | **≤ 10 ms** | GPU timer query where available; method and variance recorded with the result |
| 8 | RAM | **≤ 600 MB** | process/working-set measure stated with the result |
| 9 | Estimated GPU memory | **≤ 256 MB** | **must be estimated by a documented method**, never fabricated from `renderer.info` |

**On GPU memory.** `renderer.info` tracks the geometry and textures Three.js knows about; it is not the
GPU's allocated memory and must not be presented as if it were. GPU memory for the target is therefore an
**estimate** produced by a documented method: sum the live geometry attribute and index buffers, texture
storage at authored dimensions and formats (including mip levels where generated), render targets (shadow
map, AO/composer targets, any other off-screen buffers) and other known allocations, with the counting
rules, assumptions and exclusions recorded alongside the benchmark. It is labelled an estimate and never as
a driver-level measurement. Actual measured results, including the estimate and its method, are recorded in
`reports/world-scalability/`.

**How to read these numbers.** They are provisional until the lead's evidence run and owner review. A
measurement is only evidence with its tier, view/profile, conditions, sample length, machine state and
method recorded (chapter 10). Targets that are not measured stay open; targets that are measured but missed
are reported as missed. The roadmap tracks status; this chapter does not.

## Known gaps and honest limits (provisional, 2026-12-15)

- **No authored per-GLB LOD meshes yet.** Props are single-mesh GLBs. The adaptive LOD for props is an
  importance and projected-size **visibility** policy: in world overview, LOD0 is the normal prop, LOD1 is
  the same real mesh drawn without directional shadow casting, and LOD2 is hidden for low-importance decor.
  It is not geometric simplification or a swap to authored lower-detail meshes. Real LOD1/LOD2 assets and
  source-fidelity reviews per GLB are backlog.
- **Water reflection is unchanged.** The Fresnel-weighted warm sheen (ADR 0037) is a cheap approximation,
  not a planar mirror. No full/planar reflection pass exists and none is added by this work; it remains
  backlog with its own render-target and performance implications.
- **Player habitat-slot assembly UI is not wired.** The four-habitat, 36-tile composition is exercised by
  the World Scalability Lab and world runtime layout. Players cannot yet assemble, rearrange or unlock
  habitat slots through the player UI; the solo habitat remains a one-habitat world.
- **Physics workload is not throttled.** Adaptive AI activity changes brain/decision cadence only; physics
  and reward ticks remain every tick as required for stable outcomes. Throttling or spatialising physics
  work across a 36-tile world is backlog and was deliberately not traded against gameplay stability.
- **AI activity is simple by design.** High / reduced / dormant gates decision frequency by view
  visibility and distance; there is no pathfinding LOD, crowd scheduling or per-habitat simulation budget
  beyond that. Dormant creatures still move, are still physical and still earn passively.
- **Adaptive rendering covers the known hot spots, not everything.** Chunk frustum culling, per-habitat
  scatter clusters, prop visibility LOD, adaptive local shadow focus and world-overview
  shadow/post/particle/vegetation budgets are the implemented levers. Materials and animation adaptation,
  geometric LOD and GPU-memory-aware budgets are not implemented as separate policies.
- **Orthographic AO / post-processing.** The GTAO composer is not built for the orthographic camera: the
  pinned pass reconstructs depth for a perspective camera. The world-overview `post: false` switch therefore
  has no composer to skip today; an orthographic AO path is backlog. Overview relies on sun shading and
  contact shadows; do not assume GTAO is present in the orthographic view.
- **The World Lab is a development fixture.** A four-habitat composed world with a shared atmosphere is a
  stress-test and evidence configuration, not a new player mode, a new economy or approved content. The
  shared atmosphere (`atmosphereFrom: "autumn-hollow"`) is provisional.
- **Camera framing and composition await human review.** The orthographic Hero-derived view, its fit and
  pan margins and the world-overview look are provisional; the 45°/33° world values and the Hero preset are
  content that a human has not yet approved. Technical tests and captures are not art approval.
- **Measured targets are mostly missed (2026-12-15 evidence).** The real desktops run in
  `reports/world-scalability/PERFORMANCE.md` measured the 36-tile world at overview (medium, active,
  460×430) at ~58.9 fps, ~12.1 ms CPU frame, ~11.6 ms GPU, ~1,190 draw calls, ~3.37M triangles and
  ~2.50 GB working set, with a ~471 MB JS-side GPU-resource **estimate** — outside the provisional 60 fps /
  ≤5 ms / ≤10 ms / ≤150 / ≤300k / ≤600 MB / ≤256 MB budgets. The measured bottleneck is prop geometry:
  imported single-mesh GLBs with no authored lower-detail overview mesh or impostor proxy; LOD1 only drops
  shadow casting and overview thresholds gave only ~1 % triangle reduction. Adaptive follow/close views are
  materially lighter (follow Cider: ~268 calls / 487k tris / 4.1 ms GPU). Pre-existing eco/low tier
  shortfalls are not fixed; snow misses the active target (~53.2 fps), ambient/eco/frame-cap means sit
  ~1–4.5 % under their nominal targets, and the eco GPU timer is unreliable. No headline target is claimed
  met. Visual review (`VISUAL-REVIEW.md`) is an agent technical review, not human art approval; gaps include
  no orthographic AO, heavier foreground maple overlap, and no multi-hour leak soak (one 180 s active soak
  only). See `KNOWN-LIMITATIONS.md` for the full list.
- **No human art approval.** All art, all habitats and all new framing remain provisional. No `approved/`
  entry, `assets/golden/` reference or approval status was created or changed by this work.

## Verification

- **Tests.** The repository's Vitest suite is the place for unit and integrated checks of the camera math,
  world capacity/composition, adaptive policy, runtime power policy and the integrated
  world/camera/desktop behaviour; run `npx vitest run` (or `npm run check` for the full gate). The Bible's
  own consistency is checked by `tests/bible.test.ts` and `npm run bible:check`.
- **Studio.** Open **World Lab** (and the existing Scene, Performance and Desktop workspaces) to load the
  one-habitat or four-habitat fixture, exercise camera profiles/focus/pan/zoom, the chunk/LOD/AI overlays,
  the four-tier benchmark, the A/B captures and the benchmark-JSON export.
- **Desktop.** The Electron shell's `--world=lab` flag (or `?world=lab` on the desktop page) opens the
  connected stress world; the desktop self-test accepts the power modes (`active`, `ambient`/`idle`,
  `eco`/`background`, `hidden`). The lead's evidence run records the exact commands and results under
  `reports/world-scalability/`.
- **Evidence.** Measured benchmark JSON, captures and reports are written under `reports/world-scalability/`;
  status per phase and per target is tracked in [docs/ROADMAP.md](../docs/ROADMAP.md).

## Rules for every agent

1. Treat the seven pillars as binding for any change to the camera, world layout, chunks, adaptive runtime,
   frame policy or desktop loop. If a change cannot satisfy a pillar, report the conflict; do not weaken the
   pillar or hide the gap.
2. Do not add a player camera rotation, tilt, orbit or 360° control, a per-habitat loading screen, a
   rebuild-on-camera-move, or a gameplay/reward path that reads the camera zoom or adaptive level.
3. Put thresholds, targets, angles and tuning in content (`environment.camera.world`, `environment.world`,
   `environment.adaptive`, `desktop.power`, `desktop.quality`); do not scatter magic numbers through
   renderers.
4. Never claim a provisional target as met without evidence in `reports/world-scalability/` with its method,
   and never present a GPU-memory estimate as a measurement. Never invent benchmark numbers.
5. Preserve owner assets and the mandatory tree-reuse policy (ADR 0035); all art and all framing stay
   provisional; only a human approves in the Studio.
