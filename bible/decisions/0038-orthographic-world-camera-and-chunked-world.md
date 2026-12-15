# ADR 0038: Orthographic fixed-perspective world camera and chunked 4-habitat world

Status: proposed / implemented provisionally (no human art approval implied)
Date: 2026-12-15
Branch: `feat/world-camera-scalability` (worktree `world-camera`, from `main` `e77c1ea4`)
Directive: owner **World Architecture, Camera & Performance Philosophy**, 2026-12-15 (Bible chapter 16)

## Context

Before this decision every world was one registered 3×3 habitat scene (`HABITAT_SCENES`) running in one
`PocketWorld`: forest glade, Moonbell Springs, Sakura Retreat and Autumn Hollow each loaded as their own
9-tile world. The gameplay camera was a `PerspectiveCamera` (24° fov) moved by a rig of yaw/pitch/fov presets
(`hero` 45°/33°, `low`, `top`, `front`, `side`) and follow framings; the Studio handed the same camera to
`OrbitControls` on the first user drag. A world had exactly one habitat, one camera, and no notion of tiles as
groups of a larger persistent world. Evidence from H02/H03 showed a single habitat already costs up to about
2.0M triangles / ~768 draw calls at medium on the test host (`reports/sakura-retreat/`,
`reports/autumn-hollow/`), and the collection catalog names 18 collectible habitat themes.

The owner directive of 2026-12-15 sets a different architecture: **one persistent living world** of up to four
connected habitats (3×3 tiles each, at most 36 tiles, standard 2×2 group in a 6×6 grid), **free navigation**
(pan, zoom, focus creature, focus habitat, view all 36 tiles, default; no loading screens during navigation),
a **fixed artistic perspective** (orthographic, elevated, front-biased 3/4; yaw and pitch fixed; no player
rotation, tilt, orbit or 360°; angles derived from approved compositions; not strict isometric unless the
reference requires it), adaptive performance that never alters gameplay outcomes, desktop-first efficiency and
visual integrity first. Tiles stay metric and unchanged (ADR 0022); 18 collectible themes are not 18 active
habitats; owner-supplied assets and the tree-reuse policy (ADR 0035) stay untouched; all art remains
provisional and no agent approves it.

## Decision

1. **An orthographic fixed-perspective `WorldCameraController` replaces the perspective orbit camera for gameplay.**
   - Pure math in `src/core/worldCameraMath.ts`: fixed camera basis from yaw/pitch, projection into
     orthographic view units, projected fit (never a perspective distance), cursor-anchored zoom, drag pan,
     zoom-dependent pan bounds, view-profile classification with hysteresis, and a versioned camera state
     (`{ version: 1, x, z, viewHeight }`).
   - `WorldCameraController` in `src/world/worldCamera.ts` owns a `THREE.OrthographicCamera` and the
     game-facing operations: free pan, zoom (cursor-anchored, clamped), `focusCreature` (optionally following
     until a pan cancels it), `focusHabitat`, `focusWorld` (all connected tiles), `setProfile`
     (`close` / `habitat` / `world`), `reset`, `saveState` / `restoreState`, and a read-only `probe()` for
     diagnosis and the Lab. Motion is damped; fits come from the real tile and prop extents in the current
     aspect.
   - **Fixed angles from content.** Yaw and pitch are read from `environment.camera.world`
     ([content/environment.json](../../content/environment.json)) and match the Hero 3/4 composition (`hero`:
     yaw 45°, pitch 33° — provisional content, not a human-approved framing). Projection is `orthographic`.
     Nothing in the controller accepts player rotation, tilt or orbit, and no pointer/key/wheel gesture is bound
     to one. `setAuthoringAngles` / `resetAuthoringAngles` exist only for Studio authoring and legacy evidence
     captures; the desktop player runtime never calls them. The fixed view is not forced into a strict
     isometric/dimetric convention; if a reference requires a different fixed angle it is a content change with
     review.
   - **Replaces the perspective gameplay rig; other angles are Studio authoring only.** `PocketWorld.camera`
     is now the controller's orthographic camera for both Studio and desktop; the former perspective camera,
     its rig interpolation and perspective distance fit are removed from `src/world/world.ts`. The old preset
     names stay in content: `applyCameraPreset` uses the default `hero` angles (45°/33°) as the gameplay
     camera; in the Studio only, a preset with a different yaw/pitch (`low`, `top`, `front`, `side`) becomes
     an authoring view (`setAuthoringAngles` + world fit), and the desktop never calls those presets. No
     player gesture is bound to authoring angles. No new third-party dependency is introduced.
   - **Studio viewport.** `src/studio/viewport.ts` uses the same fixed world camera by default: left/right
     drag pans, the wheel zooms at the cursor, and framing choices map onto world-camera targets. The legacy
     `OrbitControls` stay disabled except for explicit Studio authoring helpers (`takeCamera()` /
     `releaseCamera()`), which are not part of the desktop player.

2. **Tile-oriented chunks: `ResolvedTile`-based rendering groups over one world-owned simulation.**
   - `src/world/worldChunks.ts` (`buildWorldChunks`) derives, from the built `ResolvedTile`s, tile views and
     props, one **chunk per tile** with stable metadata: habitat id, local tile id, tile view, its prop views,
     water count, world bounds (tile body plus real prop boxes) and projected fit points; plus habitat runtime
     records (label, scene, tile ids, spawn tile ids, bounds, fit points, centre). A solo habitat yields nine
     chunks in one habitat; the composed 6×6 world yields 36 chunks in four habitats. `PocketWorld` exposes
     them as `chunks`, `habitats` and `worldFitPoints`; only a diorama rebuild calls `rebuildChunksAndCamera()`
     to hand them to `WorldCameraController.setWorld(...)` and `AdaptiveRuntime.attach()`.
   - Chunks are a **rendering and accounting view only**. Navigation, physics, surfaces, creatures, POIs,
     economy and ledger state stay world-owned in the single `PocketWorld`; no chunk owns simulation, and
     culling or lowering detail for a chunk never touches logical state. Chunk bounds feed frustum culling and
     the camera's visible-tile count; habitat groups feed per-habitat scatter and LOD/visibility policy.
   - `Scatter` (`src/render/scatter.ts`) is grouped into per-habitat clusters with deterministic in-cluster
     shuffling, so a reduced scatter draw fraction is spatially even and a hidden habitat hides its cluster
     without rebuilding geometry or touching surface state.

3. **Four-habitat / 36-tile world composition with content-defined capacity and slots.**
   - `src/core/worldLayout.ts` holds the pure rules: `worldLayoutConfig` reads `environment.world`;
     `checkWorldCapacity` rejects more than four habitats, a habitat that is not 3×3/nine tiles, overlapping
     tiles, tiles outside the 6×6 grid and more than 36 tiles; `composeWorldContent` builds one shared world
     `Scene` from registered habitat scenes without mutating input content; `habitatsFromSlots` builds the
     fixture from the content slots; `worldCapacityReport` summarises it.
   - `environment.world` in [content/environment.json](../../content/environment.json) declares capacity
     `{ maxHabitats: 4, tilesPerHabitat: 9, maxTiles: 36, grid: [6, 6] }` and four slots placing the existing
     production habitats `forest-glade` `[0,0]`, `moonbell-springs` `[3,0]`, `sakura-retreat` `[0,3]`,
     `autumn-hollow` `[3,3]` — the 2×2-habitat, 6×6-tile **World Lab fixture**. Tile ids are namespaced
     `${habitatId}:${tileId}`, tile positions are offset by slot origin, creature ids and spawn tiles are
     namespaced, ambient counts are summed, scatter density is averaged and one shared atmosphere profile
     (`atmosphereFrom: "autumn-hollow"`, provisional) supplies the composed world's season/hour/leaf/water
     tuning. Original scene documents and solo worlds are not modified.
   - `fetchWorldContent` in `src/core/content.ts` loads the base content plus each habitat scene named by the
     slots and composes them into one persistent `Scene`; missing scenes are reported rather than faked. The
     single-habitat game path still uses `fetchContent` with the selected scene and never composes. The
     desktop shell can open the stress world with `?world=lab` (`--world=lab`; `lab`, `4` and `stress` are
     accepted), which goes through this path; normal play stays a one-habitat world.
   - **A solo habitat is a one-habitat world** built the normal way with one slot's worth of content; it is not
     a special runtime. The four-habitat composition is currently exercised by the World Scalability Lab
     (Studio → **World Lab**, `src/studio/panels/worldLab.ts`; desktop `--world=lab`) and the world runtime
     fixture, not by a player habitat-assembly UI.

4. **The camera never rebuilds the world; world and camera state are separate and persistent.**
   - A camera change (pan, zoom, focus, profile, reset, restore) updates the camera, its derived visibility and
     the adaptive runtime's presentation decisions. It never calls `rebuildDiorama`, re-resolves tiles, rebuilds
     navigation/physics/surfaces, respawns creatures or resets simulation. There is no loading screen or
     scene transition during navigation; the world keeps running under the camera.
   - World state stays the one `PocketWorld` state (save, ledger, surfaces, player scene, seed, clock). Camera
     state is versioned presentation state saved/restored alongside it: `parseCameraState` rejects malformed or
     old state, and `restoreState` clamps the restored target and view height to the current world and zoom
     bounds, falling back to the default view rather than failing the world. In the desktop,
     `bootCamera()` restores `settings.cameraState` when `settings.cameraRev` equals
     `content.desktop.camera.revision` and the state parses. A saved perspective `framing`/`zoom` pair from
     before this milestone carries no `cameraState`, so it falls back to `cameraForFraming`, which maps the
     retained `framing` preference onto world-camera targets (`diorama` → default habitat view, `cozy` →
     habitat reset then a closer zoom, `creature` → follow the first creature); the legacy perspective zoom
     value is ignored. Raising `desktop.camera.revision` later drops a saved framing preference once.
     `persistCameraIfChanged` writes the versioned state and zoom to the desktop settings when the controller
     revision changes (throttled), so a reopened window returns to the same view. A solo one-habitat world
     remains compatible with existing saves by construction (same `PocketWorld`, same content, same ids when
     not composed).

5. **Owner assets, art direction and the collection are preserved.**
   - No owner-supplied GLB is regenerated, replaced or overwritten; the mandatory owner-tree reuse policy
     (ADR 0035) applies unchanged. The fixed perspective reuses the existing Hero 3/4 angles and the existing
     world art rather than creating substitute art or a new visual language.
   - The 18-theme collection catalog, its validation and all saves/rewards are unchanged. Capacity limits
     active habitats (at most four per world), not collectible themes.
   - Every visual result — orthographic framing, world-overview look, four-habitat composition, shared
     autumn atmosphere — remains **provisional**. No candidate is added to `approved/`, `assets/golden/` is
     untouched, and no `meta.status` becomes approved.

## Consequences

- **One persistent world, free navigation.** A composed world can be viewed close, per habitat or as all
  36 tiles without reloading or rebuilding; camera math is pure and Node-testable; the same controller and
  layout serve Studio and desktop. The old preset names survive only as Studio authoring views; the desktop
  has no orbit, rotation or tilt path.
- **The world is ready for adaptive work.** Tile chunks, habitat groups, projected fit points and the camera's
  visible-tile count give the adaptive runtime stable inputs for culling, projected-size LOD, per-habitat
  scatter and overview reductions, and give the World Scalability Lab its resource/diagnostic records (see
  ADR 0039). None of these inputs influence gameplay logic.
- **Schema/content surface grows.** `environment.camera.world`, `environment.world`, `environment.adaptive`
  and `desktop.power` are new content blocks; `src/core/schema.ts` and the generated schemas change
  (`npm run schemas`). Existing content without them falls back conservatively in the pure helpers; the
  canonical content carries the provisional values.
- **The look changes and needs human review.** An orthographic fixed camera is not the former perspective
  hero view: silhouettes, crop, depth reading, the cutaway, hybrid-tree projected-pixel LOD and the diorama
  corner framing must be reviewed against the approved art direction at desktop and Studio sizes. Technical
  tests and captures are not approval. The 45°/33° world values, fit margins, zoom limits and world-overview
  framing are provisional tuning.
- **Composition is a fixture, not yet a player feature.** The four-habitat composition exists in the Lab and
  world runtime layout; players cannot yet assemble or rearrange slots, and solo play remains one habitat.
  Multi-habitat world persistence/placement flows and any player-facing slot UI are backlog.
- **Known limits carried honestly.** Single-mesh GLB props use importance/projected-size visibility LOD, not
  authored LOD1/LOD2 meshes; planar/real water reflection is unchanged (stylised Fresnel sheen only, ADR 0037);
  physics workload is not throttled; the shared atmosphere of a composed world is provisional. The first
  36-tile scorecard is recorded in `reports/world-scalability/PERFORMANCE.md`: the orthographic overview
  holds ~58.9 fps active at medium but misses the provisional draw-call, triangle, CPU, GPU-overview, RAM
  and estimated-GPU-memory budgets; solo H03 keeps ~59.95 fps and its GPU time (4.69 ms) is inside the
  provisional ≤10 ms target while CPU frame (7.82 ms) is above the ≤5 ms budget. No target is claimed met.
  Pre-existing eco/low tier shortfalls are not fixed.
- **Evidence.** Camera/world/capacity tests (`tests/worldScalability.test.ts`), the World Scalability Lab,
  real Electron captures and raw benchmark JSON are recorded under `reports/world-scalability/`; a two-launch
  desktop camera save/restore check passed. [docs/ROADMAP.md](../../docs/ROADMAP.md) tracks phase/target
  status; `KNOWN-LIMITATIONS.md` lists the gaps (Electron-dev-on-dist evidence rather than a newly packaged
  exe, no orthographic AO, single-mesh prop LOD, no player slot assembly, 180 s soak only).

## Related

- [Bible chapter 16](../16-world-architecture-camera-performance.md), [ADR 0039](0039-adaptive-runtime-and-desktop-power.md)
  (adaptive runtime and desktop power built on these chunks/habitats).
- ADR 0034 (Sakura Retreat), ADR 0037 (Autumn Hollow atmosphere and water sheen), ADR 0035 (owner tree
  library), ADR 0022 (metric world scale), ADR 0019 (measure GPU time), ADR 0028/0029/0030 (hybrid LOD and
  source fidelity), ADR 0001 (one runtime), `docs/ROADMAP.md`, `reports/world-scalability/`.
