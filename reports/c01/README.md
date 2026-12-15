# C01 · Creature Golden Base v1

**Provisional — human review only.** Curlet is a temporary technical fixture. This recipe neither authors a production model nor approves the look.

## Open the working preview

Run `npm run dev`, open [Studio → Creature](http://localhost:5173/#creature), and choose **Open the creature motion lab**. This opens a disposable 2 m stage in the existing Creature workspace. The diorama and saved content are not modified.

- **Idle**, **Walk**, **Into blocker**, **Hop up**, and **Hop down** start deterministic trials. Pause or drag the timeline to re-run to an exact fixed tick; the keyboard Home/End controls also work.
- Use **View** for repeatable camera presets and drag to orbit. **Representation** switches between the live runtime rig, the existing raw GLB parts, and the layered cutout experiment without changing the trial.
- Enable **Contacts & supports** for the support plane, each foot, and the hop target; expand **Per-frame diagnostics** for the physical state, last contact, refusal, and render counters. Trial-only tuning is discarded on close.

## Source and scale

| Role | Existing input | SHA-256 |
|---|---|---|
| Editable source | `assets/creature/curlet-hero.blend` | `af7fc3daa7fc51557f0def1683f80564bcd18c152e5c54c7eba26023be2a084d` |
| Runtime parts | `assets/creature/curlet-hero.glb` | `b40a0c2e4abf6f45829062971c29e9bc0d27d8e43883617dc5ca42ae448c02d5` |
| Species and pose data | [`curlet.json`](../../content/creatures/curlet.json), [`curlet.anim.json`](../../content/creatures/curlet.anim.json) | Versioned content |

Blender 5.3 reported metres (`METRIC`, unit scale `1`), 2,976 body, 1,520 foot and 2,592 tail triangles; no armatures, actions or shape keys. The GLB inspector reported 7,088 triangles, three meshes, no textures, skins or clips, and raw bounds of 0.843 × 0.818 × 0.786 m. Raw parts are not a complete posed actor. The mesh parts are not recentered, rescaled, or rewritten on disk. The runtime still uses the canonical creature scale and validates the existing 100 cm **standing** limit; airborne elevation is not creature height.

## Reuse contract

| Capability | Keep shared | Species supplies |
|---|---|---|
| Render | Real Three.js rig and normal material path; optional comparator must not drive simulation. | Material/geometry parts, face and silhouette, palette, authored scale and pivots. |
| Idle | Existing breath, deterministic blink scheduler and damped secondary channels; capsule stays grounded at rest. | Face/eyelid mapping and animation settings. |
| Walk | Drive the existing gait with achieved capsule speed, not desired speed; use posed foot probes and actual support, not nav height. | Feet, gait phase/stride, stance and attachment geometry. |
| Jump | Request → anticipation → physical impulse → ascent/descent → physical landing → recovery. No independent animated lift. | An appropriate, small squash/lean mapping and a compatible capsule. |
| Attachments | World position starts at the feet on the support plane; yaw is Y-up; forward is local +Z. Move attachment points with their owning pivot. Only supported foot probes emit ground contacts. | Body, curl, tail and foot shape, attachment locations, and fitting of source parts. |

Use the existing [shared physics contract](../../bible/15-physical-world.md) and [motion conventions](../../bible/06-motion-animation-vfx.md). Another creature can use compatible capabilities; it does not inherit Curlet’s anatomy, proportions, timing personality, or source file names. A new rig must demonstrate its own fit, pose mapping, grounding and metric height before it is reviewed.

The [versioned jump profile](../../content/creatures/curlet.jump.json) caps Curlet’s authored range at 0.30–1.20 m, rise and drop at 0.25 m, launch speed at 3.4 m/s, and horizontal air speed at 2.2 m/s. It gives the cue and recovery 0.32 s and 0.40 s, respectively. [`CreatureAgent.requestJump`](../../src/world/agent.ts) plans against real support, walkable terrain, route policy, and the fixed-step arc; [`PhysicsCharacter.jump`](../../src/world/characterPhysics.ts) alone applies the impulse. Rapier can still stop or shorten the move. Autostep and snap are disabled only during a physical jump; collision filters are unchanged. Ordinary navigation and AI do not automatically jump, and pond/cliff policy remains in force.

## Mandatory tools used

| Installed skill | Invocation or application |
|---|---|
| `blender-core`, `blender-animation` | `py .claude/skills/blender-core/scripts/run_in_blender.py --blend assets/creature/curlet-hero.blend .claude/skills/blender-core/scripts/env_report.py` and a headless `bpy` mesh/action probe. No asset changes or clip creation. |
| `threejs-model-inspect` | `node .claude/skills/threejs-model-inspect/scripts/inspect.mjs assets/creature/curlet-hero.glb`. |
| `threejs-animation`, `game-feel` | Existing `Animator`, speed-driven gait, blink and springs in the neutral Three.js stage. No generated skeleton. |
| `build-hybrid-game-assets`, `threejs-performance` | Source and runtime representation comparison at matched camera settings; capture render counters separately from physics. |
| `physics-tuning` | Shared Rapier kinematic capsule, fixed-timestep contacts and explicit collision fixtures. |
| `threejs-visual-validation`, `gamedev-verification`, `test-playable-web-games` | Real Studio playback and contact diagnostics; `scripts/measure.py --compare` on fixed-view renders. |

[Observed reference techniques and exclusions](REFERENCES.md) · [Decision and scope](../../bible/decisions/0031-creature-base-capabilities.md)

## Recorded trials

- [Idle](idle.mp4) — one deterministic blink cycle runs over subtle breathing and tail/curl motion.
- [Walk](walk.mp4) — fixed side view shows travel, alternating steps, and the return to rest.
- [Hop up](jump-up.mp4) and [hop down](jump-down.mp4) — anticipation, takeoff, and physical landing; the diagnostic reports `lab:platform` at 0.250 m and `lab:floor` at 0.000 m, respectively.
- [Blocked traversal](blocked.mp4) — the capsule makes contact and stops short of the blocker without leaving ground.
- [Layered hop](jump-layered.mp4) — same physical trial with the experimental representation.

Reference 27 informed the visible wind-up before travel; reference 20 informed the distinction between the cue, contact, and settling. Neither supplies the arc, timing constants or collision policy. The interaction check repeated Home/End scrubs, lowered launch speed to provoke a physical reach refusal, restored the authored launch, and verified that closing and reopening reset the preview.

## Representation decision

Use the **live runtime mesh**. In the [three-angle comparison](representations.png), live geometry keeps the eye rims, catchlights and fine smile cleaner than the layer. The layer keeps live feet and crown, requires a second pass every frame or orbit change, and does not match the live shadow silhouette. The raw source alone has neither assembled pose nor motion.

| Representation | Draws | Triangles | CPU submission on lab machine |
|---|---:|---:|---:|
| Live runtime mesh | 21 | 12,312 | 0.40–0.42 ms |
| Raw source parts + stage | 5 | 7,100 | 0.18–0.24 ms |
| Live layers, stage and bake combined | 22 | 12,314 | 0.48–0.61 ms |

Chromium WebGL, 940 × 541 viewport, contacts off, same idle tick across three views; 61–68 samples per view/representation. Combined layer counts include the bake and stage passes. These are CPU submission samples, not GPU time or a desktop benchmark. The [fixed-view pixel check](representation-delta.json) on body/face found a −2.7/255 change in first-percentile luma and −0.12 in local contrast. That small region-wide difference does not remove the visible edge defects. The layer costs more to maintain without improving measured cost or fidelity here.

## Limits

- The source comparison uses the unchanged local Blender/GLB pair above. Keep both inputs beside the project; the raw comparator reports an unavailable GLB rather than substituting different geometry.
- Source mode displays loose author parts at their original size and axes. It is not an animated equivalent of the assembled rig. The current source has no skin, morphs, or animation library to compare against.
- Lab diagnostics describe one neutral WebGL stage. They exclude Studio UI, the running diorama, shadow-map passes and GPU frame time. They do not establish desktop budgets.
- The layer trial re-renders the posed mesh. It neither validates baked sprite directions nor supplies reusable sprite art. Such a replacement would need its own motion, depth, shadow and fixed-view evidence.

## Visual acceptance at human review

- **Idle:** blink closes and reopens without displaced facial parts; breathing is legible but feet and floor shadow do not bob. The curl and tail settle without detachment or visible jitter.
- **Walk:** at a fixed side lens, a planted foot does not visibly skate, the body follows actual travel, toe clearance is legible, and coming to rest does not pop or stretch the rig.
- **Jump:** readable anticipation before support release; feet leave only after a real impulse. Side view shows clearance, physical landing on the selected support, and a brief, coherent recovery. A blocked route never clips through geometry.
- **Presentation:** compare the same camera and pose front, side and behind; reject detached facial features, incorrect depth ordering, flat edge-on layers, or camera-linked pops. Source-static and animated runtime measurements are not interchangeable. A cheaper layer count is not proof of equal fidelity.
