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

## Development work still open

The setup does not improve existing tree branching, canopy silhouettes and visual coherence, or Curlet's original authored design. Preserve the [metric world and creature height cap](12-world-scale.md). Future runtime work must prevent solid-object penetration, permit water only when the creature's movement supports it, and drive footprints and other surface responses from real ground contact. No world content or art standards were changed to make the tooling pass.

## Production model policy

Production 3D models are supplied and artistically approved by the user ([ADR 0027](decisions/0027-user-supplied-production-models.md)). Agents do not generate, redesign or replace production model geometry without explicit user approval. They integrate assets (scale, pivots, collision, navigation), optimize non-destructively, and own rigging, animation, VFX and game systems. Original user-supplied assets are preserved; derived files go beside them. The agent-authored M06 forest art was rejected and restored to its pre-M06 state; it survives only in the Git branch `rejected/m06-art`.
