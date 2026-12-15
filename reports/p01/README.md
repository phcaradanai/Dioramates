# P01 · Curlet Golden Base v2

**Provisional — human review only.** Extends the [C01 technical base](../c01/README.md) into the shared Studio/Electron creature. It does not approve Curlet or change the model, scale, navigation policy, weather contract, or save schema.

## Play and inspect

- **Desktop**: `npm run desktop`, then select **View → Creature** in the tray for close inspection. Watch Curlet choose its own actions. Click Curlet for attention; click reachable ground to call it over. Let the day advance to see it settle and sleep.
- **Studio**: `npm run dev`, open **Creature → Open the creature motion lab**. Use **Idle**, **Walk**, **Walk and turn**, **Hop up**, **Hop down**, and **Into blocker**. Pause, scrub, change the view, and turn on **Contacts & supports** and **Per-frame diagnostics**. The Lab runs the real agent and Rapier controller in isolation. Trial knobs are disposable; production values live in `content/`.
- Compare **Runtime rig (live)** and **Source GLB (static author parts)** at the same view. The source parts are static, not an authored idle or a skinned actor. The optional layered view is an experiment, not the desktop representation.

## Reuse contract

| Capability | Shared runtime | Species-owned input |
|---|---|---|
| Render | Three.js live mesh and existing WebGL materials. No sprite bake/mixer, rig export, or new geometry for this source. | Existing [Blender/GLB parts and hashes](../c01/README.md#source-and-scale), Curlet face, materials, colors, pivots, and scale in [`curlet.json`](../../content/creatures/curlet.json). |
| Motion | `Animator` evaluates shared pose channels; `CreatureAgent` feeds achieved physical speed and intent; the jump pose layer consumes the physical phases. | [`curlet.anim.json`](../../content/creatures/curlet.anim.json) owns timing, stance windows, breath, blink, secondary response, and expression poses. Curlet's visible blink is a reversible eyelid treatment, not a mutation of the GLB. |
| Ground and traversal | Navigation chooses the route; the fixed-step Rapier capsule owns position, support, impulses, and landing. Contact events are tied to actual support and are consumed by the existing reactive surface system. | [`curlet.jump.json`](../../content/creatures/curlet.jump.json), including 0.25 m maximum rise and drop, and the physical body dimensions in `curlet.json`. |
| Behavior and interaction | Utility chooses goals at boundaries; the existing step machine runs one activity at a time. Pointer Events and Raycaster resolve the visible hit before dispatch. | [`curlet.behavior.json`](../../content/creatures/curlet.behavior.json) defines personality, needs, sequences, and reaction timings. |

Metres (`1 u = 1 m`), Y up, local +Z forward; root origin at the feet. The 100 cm limit is the supported standing height, not jump altitude. Feet use the ground plane, not the breathing body pivot. Face and appendage landmarks must follow their owning transforms. A new model needs its own anatomy, pivot/landmark fit, supported bounds, and pose-range review; do not reuse Curlet's scaling or reach to make a different silhouette work. See the [source/pose/representation boundary](../../bible/decisions/0031-creature-base-capabilities.md) and the [physical world contract](../../bible/15-physical-world.md).

The C01 live-mesh decision still applies: its [matched-angle comparison](../c01/representations.png) retains the eye rims, catchlights, smile, and volume better than the layered trial; the layer also required an extra pass. That was a Lab submission comparison, not a GPU benchmark. No new material or source asset was authored for P01.

## Motion recipe

- Preserve the rig's attachment hierarchy. Run the existing breath and look channels on the body and face, offset the two eyes during the end of an awake blink, and leave the feet out of body breathing. Let tail sway fade out in favor of the walk clip rather than summing two wags.
- Keep the authored foot-lift windows. During stance, accumulate achieved travel against the last landing anchor, bounded by `gait.maxReach`. Ease an offset foot home after a stop instead of sliding it back at floor height. Bank with achieved yaw rate; `bank` sets damping, response, and the yaw-rate limit.
- During a hop, play anticipation on the support plane, then let Rapier take off and land. `flight` moves the curl and leaf against measured vertical velocity using their existing springs. These visual offsets cannot move the capsule or change reach.
- For waypoint travel, approach a reachable one-level rise and hand the crossing to the same jump request as the Lab. The route resumes after a supported recovery; declined hops fall back to ordinary collision-constrained walking. Neither player clicks nor AI create a bypass through solids, ponds, or cliffs.
- A ground click requests travel; a click on Curlet gets an awake turn and expression or a sleepy peek before it settles again. Sleeping is a pose/state reached at its rest location, not a synonym for walking to the bed.

## Applied references and tools

- [C01 reference review](../c01/REFERENCES.md): 20 informed cue → event → settle; 27 informed anticipation and directional follow-through; 10 informed verification with a fixed camera and visible ground marks; 16 was relevant to feedback sequencing only; 15 supplied no applicable creature technique. None validates a creature-specific arc or collision model.
- Loaded `blender-core`, `blender-animation`, and `blender-asset-qa`; reused the completed Blender Python/CLI inspection (no armature, actions or shape keys). No conditional rigging, shape-key or export skill was required because the source was not edited or exported.
- `threejs-animation` and `threejs-materials`: existing procedural transforms and live material path; `game-ai`: contextual states and transitions in the existing brain; `game-feel`: physically timed movement and damped follow-through. `threejs-interaction` was waived; browser and Electron both use Pointer Events and the existing Three.js Raycaster.

## Recorded evidence

| Recording | What to look for |
|---|---|
| [Creature Lab](lab-motion.mp4) | Idle, walk, walk and turn, hop up, hop down, blocker, in that order. The diagnostics reported `lab:platform` at +0.250 m and `lab:floor` at 0.000 m on landing; `lab:blocker` stopped the straight walk. |
| [Desktop: day](desktop-day-close.mp4) | Settled rest, awake click → `giggle` at ~3.4 s, then exploration and butterfly observation at ~19.6 s. |
| [Desktop: bedtime](desktop-night-close.mp4) | Approaches awake, yawns at ~6.2 s, sits, sleeps at ~9.0 s, peeks after a click at ~11.3 s, and returns to sleep. The log and viewing angle partly hide the face. |
| [Desktop: elevation and play](desktop-elevation-close.mp4) | Ground click → approach with solid contact → physical ascent and descent → `mound:cap` landing at +0.250 m (~4.2 s). Watch for the later autonomous pond splash (~22.7 s). The Lab gives a clearer view of the feet at landing. |

These are Playwright captures of the actual Studio canvas and packaged Electron renderer, encoded with FFmpeg. [Native checkpoints](desktop-checkpoints.json) tie events to frames and support samples. Day uses the normal spawn; bedtime seeds 22:00 and lower initial energy, and elevation seeds a spawn near the mound. These are disposable fixture inputs, not changes to production settings or substitutes for the controller. All three native cases loaded and wrote an isolated version-1 save while retaining the fixture’s unlock and points. Both asset hashes still match C01. The C01 baseline is a comparator, not P01 acceptance evidence.

[Native performance](desktop-performance.json): 59.5 fps, 6.03 ms mean CPU update/render submission (8.10 ms p95), and 3.661 ms mean GPU time on Windows, medium tier, clear weather, 460 × 430. This is a three-second active-window spot check, not a long-run or cross-device budget.

### Verification and limits

- 214 focused tests cover motion, physical traversal, navigation, contacts, behavior, saves, surfaces, and metric scale. The supported walk pose measured 90.25 cm; the 100 cm standing limit and canonical scale are unchanged.
- Typecheck, production build, content validation, format, schema sync, and registry verification passed. Bible sync still flags the pre-existing scene-layout table in chapter 04.
- In the sampled render the turn reads clearly but the last pivot can still look slightly glide-like. The belly hides some foot contact from the three-quarter view; the gait uses a bounded forward stance anchor, not full world-space foot IK. Review the fixed Lab view before accepting it. Existing foliage and props can still hide parts of the creature in the desktop view.

## Human acceptance criteria

- In a fixed view, notice the blink and breathing without feet bobbing; eyes and appendages must not visibly detach or vibrate. Reject foot skating or pops at stops and turns.
- See anticipation, physically clear takeoff, descent, and recovery in order. Reject a step with a false landing or an uphill crossing through a solid collider.
- Read the difference between an awake click and disturbing a sleeper. A hover, canceled pointer, or drag is not a click. Sleep, rest, curiosity, and play should remain distinguishable, not just different labels.
- Confirm the roughness, face definition, shadows, volume, and proportions against the existing source and baseline. Tests and performance recordings are evidence, not artistic approval.
