# 14 · Production toolchain

The Production workspace in the development Studio tests disposable assets and effects. It does not edit the diorama, new artwork, canonical weather, gameplay, saves or approvals. The desktop and Studio still use the same `PocketWorld`. A successful fixture is infrastructure evidence, not an approved look or a replacement for a production system.

## Set up on native Windows

Use Node/npm, Blender and OMP on the same Windows host, not a mixture of Windows and WSL paths. Exact observed versions and commands are in [`tools/production/manifest.json`](../tools/production/manifest.json); `package-lock.json` pins npm packages. Use the installed Blender version in the manifest; `BLENDER_EXE` may be set to the full local executable path for a nonstandard installation. Blender uses its bundled Python and does not need a global `bpy`, pip packages, a Blender MCP listener or remote asset services. Retain the existing `balanced` preset and subscription credentials in OMP; never add credentials to the project.

| Command | Use |
|---|---|
| `npm run production:setup` | Restore the locked dependencies and verify callable tools, skill hashes and OMP discovery. Safe to rerun; no changes to user settings or saves. |
| `npm run production:smoke` | Verify the environment, generate the editable Blender fixture, validate/optimize the GLB, and exercise physics and navigation. |
| `npm run dev -- --host 127.0.0.1` | Open the working Studio at port 5173. Choose **Production** for composition, paired GLBs or particle authoring; **Performance** for the real world. |
| `npm run production:browser` | Run the real Studio through Ego Chromium and write captures, a playback recording, and assertions. Pass `-- assets`, `-- effects`, `-- composition`, or `-- runtime` for a single surface. `PRODUCTION_STUDIO_URL` overrides the loopback URL. |
| `npm run production:desktop` | Build and measure the real Electron window with default settings, a fresh clear-weather scenario and no save writes. Captures and diagnostics go to the fixture output directory. |
| `npm run check` | Standard project gate, including the Bible and pinned skill registry. |

Close any TypeScript language server or Electron process holding this project's `node_modules` open before reinstalling on Windows. `EPERM` on `tsc.exe` is a file lock, not a registry or credential problem. Electron may fetch its pinned native binary from the public package release on first use.

Generated sources, interchange files, profiles and browser evidence go to ignored `reports/tmp/toolchain/`. For a toolchain change, record the command, observed tool version, test status and evidence path. Separate installed, discoverable, invoked and verified; missing tools or untested states remain explicit. The browser and headless paths use local assets; no MCP endpoint is required. Blender MCP is optional only if an operator needs live DCC control; never expose a command-execution listener on a network interface. Do not run a vendored script until it and its local helpers have been inspected and recorded in [chapter 13](13-hybrid-pipeline-and-skills.md).

Inspect a supplied GLB with `npm run production:assets -- inspect <file.glb>`; this reports world bounds, triangle counts, material values, texture dimensions, bones and clip channels. `-- validate <file.glb>` runs the Khronos gate. `-- optimize <source.glb> <destination.glb> [--webp]` writes a separate lossless Meshopt GLB; use `--webp` only when the decoded image equality check passes. The tool checks both files before writing output. The Studio has a Meshopt decoder. Khronos's validator reports unsupported compression extensions as information; inspect the decoded output and use a real runtime render as additional gates.

Use `npm run production:assets -- angles <source.blend> [sheet.png]` to run the inspected multi-angle Blender review script in a background process with auto-execution disabled. This is a solid-mode topology and silhouette check, not a substitute for inspecting the delivery materials in Three.js.

## Specialists

Project definitions in [`.omp/agents/`](../.omp/agents/) use the preset's roles, tool allowlists and one automatically loaded entry skill each. Use one specialist per distinct assignment. Load additional allowed skills progressively. GPT Sol handles architecture and visual review (`@default`, `@plan`, `@vision`); GLM handles implementation (`@task`); Sonnet handles difficult rigging, physics and technical art (`@slow`); DeepSeek Flash handles routine verification (`@smol`). The definitions do not set provider accounts, fallback policy, service tiers, budgets or memory settings.

| Role | Responsibilities |
|---|---|
| 3D Artist | Editable metric mesh, topology, materials and export QA. |
| Environment Artist | Terrain, plant and prop silhouettes, tile seams and reusable vegetation. |
| Character and Motion Artist | Rig, shape keys, authored action, grounded motion and export playback. |
| VFX Artist | Contact-driven effects, readable silhouettes, pooling, replay and cleanup. |
| Physics and Navigation Engineer | Support, collision, water constraints and path route at tile seams. |
| Technical Artist | Shader and export compatibility; CPU/GPU and resource diagnostics. |
| Game Systems Developer | Deterministic shared runtime and Studio/desktop compatibility. |
| Visual QA Reviewer | Look at the actual render and motion, report regressions, never approve. |
| Technical QA Engineer | Repeat fixture gates and report exact failures and artifact paths. |
| Composition Artist | Compare controlled scenes and cameras without removing physical clearance or creature visibility. |

## Asset and effect handoff

1. Keep native `.blend` source (mesh, modifiers, node graph, armature, shape keys and clips) separate from delivery GLBs. Inspect actual evaluated dimensions in metres, topology, normals, winding, UVs, vertex colors and animation. Render a fixed multi-angle sweep. Use the current project scale standard rather than sizing to camera perspective.
2. Export a GLB; use Khronos validation and glTF Transform for a structural inventory and a derived optimized GLB. Measure the serialized result again. Require matching metric bounds, materials/attributes and clips and inspect the optimized file in Three.js before delivery. A smaller byte count is not evidence of equivalent appearance.
3. In **GLB comparison**, freeze or scrub a common clip and compare at a matched angle and camera; play the clip and inspect motion and material response. In **Particle authoring**, choose an effect, edit parameters, sample a fixed pose or play, and save/reload its JSON recipe. A recipe is not game state. The isolated fixture reuses the bounded runtime emitter; no Quarks runtime or archived editor is installed. Evaluate a third-party editor only if an actual effect cannot be authored or maintained with the existing system.
4. For a production asset, submit the editable and optimized deliverables with multi-angle evidence to Studio Review. Only a human may approve them. Disposable fixture artifacts do not enter the candidate queue.

## Physical movement and composition

A path is not a collision or a ground-contact proof. Use separate policies for walkable surface, water ability and physical blocking/support. Test a solid obstacle, unsupported ground, water rejection and a route around an obstacle spanning a tile seam. Motion and effects must consume resolved contact positions, not planned path samples or unrelated timers. The Rapier controller is a fixture, not installed in the game runtime; existing grid A* remains the pathfinding baseline until there is a demonstrated need to replace it.

Use the [environment-composition skill](../.agents/skills/environment-composition/SKILL.md) and Studio **Composition lab**. Keep seed, asset inventory, scale, camera and lighting matched when comparing random, symmetric, golden-ratio and natural asymmetric placements. Check single tiles and connected layouts at desktop viewing size. Inspect focal visibility, massing and foreground/midground/background separation with guides on and off. Reserve physical prop clearance, navigation and activity space before placing decoration. A golden spiral, third lines or a visibility score never selects the winning image: inspect real captures and require human art review.

For the real forest, work in [Scene & Tiles](04-tiles-objects.md#comparing-forest-layouts), not the
disposable Composition lab. `npm run production:massing` builds an editable `.blend` with one metric scene
per layout and matched solid-mode renders in `reports/tmp/m05/massing/`. It shows prop envelopes and path cells,
not final foliage, terrain surfaces or lighting. `npm run production:compositions` opens the actual editors
and desktop renderer against a temporary content copy; it writes clean renders and movement evidence without
editing the working layouts or player saves. Inspect those renders before recommending a candidate.
Use `npm run production:composition-desktop` for an additional smoke capture of each layout in the
isolated native Electron window.

## Mandatory Habitat Spatial Integrity Quality Gate

Every habitat addition or correction must pass this gate before it goes to owner review. It is not optional and it
applies to the single default scene, all registered habitats and the connected 36-tile world.

1. **Place with the shared system.** Every placed object is positioned by the slot anchor compensation in
   `resolveSlots` (`src/core/tiles.ts`): the measured ground anchor, not the raw model origin, lands on the slot.
   Never hand-tune a model origin or add scene-only offsetting code.
2. **Validate before proposing.** Run `npm run validate` (it includes `validateLayout` from
   `src/core/placement.ts`: ground anchoring and support, tile-edge support, water/frozen surfaces, trunk and solid
   intersection, canopy overlap, structure clearance, density, entrance, bridge-width and shelter-interior checks,
   creature navigation connectivity and metric scale). `standards.spatial.enforce` is `true`: spatial errors fail
   the run and any remaining warning or informational scale-target note is listed for owner review.
   `node tools/spatial/measure.ts --tag=<name>`
   writes per-habitat JSON plus `reports/spatial-integrity/summary-<name>.{json,md}`.
3. **Repair at the cause.** Fix the offset, scale or placement metadata, or use Studio Spatial Inspector Auto-Fix
   (deterministic, reversible patch applied as a working edit with Undo); never suppress a finding or weaken the
   standard to make a habitat pass.
4. **Store as a review candidate.** Corrected layouts are provisional candidates until the owner approves exact
   hashes in `approved/approvals.jsonl`; agents never approve, never edit `approved/` or `assets/golden/`, and
   never silently overwrite owner-approved scenes or player saves.
5. **Proof.** Keep before/after captures at consistent cameras, the validation report, navigation evidence, Studio
   runtime evidence and the measured cost from `tools/spatial/measure.ts`. Automated coverage: `tests/spatial.test.ts`.

Regenerate measured anchors with `node tools/spatial/derive-bounds.mjs` (`--write` to apply; it reads GLBs only) and
keep manual overrides in `content/objects.json`. Studio Spatial Inspector shows the same findings live and previews
dragged placements with `validatePlacement`. Details, adjudicated scale ranges and known limits: ADR 0044,
`reports/spatial-integrity/REPORT.md`, [World Scale & Proportion Standard](12-world-scale.md#world-scale--proportion-standard).

## Development work still open

This gate owns placement consistency, not art identity: it does not improve tree branching, canopy silhouettes or
Curlet's original authored design. Keep the [metric world and creature height cap](12-world-scale.md); corrected
layouts remain provisional review candidates until owner approval (ADR 0044). Runtime work still open: preventing
solid-object penetration in gameplay physics, permitting water only when the creature's movement supports it, and
driving footprints and surface responses from actual ground contact. No approved art standard was changed to make
the tooling pass.

## Production model policy

Production 3D models are supplied and artistically approved by the user ([ADR 0027](decisions/0027-user-supplied-production-models.md)). Agents do not generate, redesign or replace production model geometry without explicit user approval. They integrate assets (scale, pivots, collision, navigation), optimize non-destructively, and own rigging, animation, VFX and game systems. Original user-supplied assets are preserved; derived files go beside them. The agent-authored M06 forest art was rejected and restored to its pre-M06 state; it survives only in the Git branch `rejected/m06-art`.
