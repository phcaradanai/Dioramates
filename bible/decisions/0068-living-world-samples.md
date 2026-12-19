# ADR 0068: Living World golden samples

Status: Proposed 2026-12-18 · Pending Human Art Approval

The owner asked for working in-game golden samples in five areas: personality and body language, context-aware interactions, social interactions, player interactions, and mood. Most of the machinery already existed (needs-driven brain, stimuli, signatures, friend greeting, wind and weather reactions, a rich animator). The gaps were in reacting cold, ignoring the cursor, friends never sharing attention, and world moments (the rainbow, the golden hour) passing unnoticed by the creatures.

**Decision.** Add one optional `behavior.living` block plus four authored clips, all on the existing stimulus → reaction pipeline. No new system, asset, pass or draw call.

- **Anticipation (personality).** New clip `double_take`: a blink, eyes snapping wide, a recoil-and-stretch, then a curious tilt. It plays sometimes (`chance` 0.3) in `notice_leaf` and (0.5) in `spot_butterfly`, as one of three answers in `follow_gaze`, and in `greet_cursor`: 0.5 per friend per minute in a 2.7-minute Forest Glade run (1.5 when it always played). `explore_object` gets a short still pause before `observe` instead (the friend chose to go there, so no surprise).
- **Context (weather).** New `rainbow` stimulus, sent once per rainbow when its visibility reaches `living.rainbow`, with reaction `wonder_rainbow` and clip `wonder`: a breath in, a gasp with a wide-eyed look up, then a glowing smile.
- **Social (joint attention).** When a friend's reaction to a `living.shared.stimuli` kind starts, the world calls `noticed()`. Each awake friend within `shared.radius` then gets a `shared` stimulus after `shared.delay`, with reaction `follow_gaze`: each follower answers its own way (a quiet glance, a double-take, or a question mark and its own flourish) and may trot over to see. A friend too busy to react still glances. Timing differs per friend through the delay and each body form's tempo.
- **Player.**
  - Both hosts call `setCursor()` (one runtime).
  - Idle, awake friends within `cursor.radius` keep eye contact. This is the lowest gaze priority, below every scripted look. A cursor held to one side makes the body turn too. A cursor on the friend itself means "you", so it looks at the camera.
  - A cursor that comes back after `cursor.greetAfter` s away earns a `greet_cursor` from the nearest free friend.
  - `pet` now plays clip `melt`: it leans in, its eyes close, it blushes and nuzzles. Half the time it adds its signature.
- **Mood.** When the time key labelled `living.sunsetLabel` arrives in fair weather, friends may stop and watch the sun in `watch_sunset`, with clip `sunset_gaze` (soft eyes and one long sigh).
- **Staging.** A far-away moment is watched in three-quarter view (`living.staging`), so the face stays readable instead of a back turned to the player.
- **Retries.** Once-only moments wait (0.5 s retries) for a friend that was *busy*. A friend that *declined* the roll is not asked again, so the authored chance stays the real chance (`CreatureAgent.lastMiss`).

Omitting `living` turns all of it off. The clips and the `pet`/`double_take` step changes apply in every habitat, because creature behaviour is shared.

Evidence: `reports/production/art-creature/living-world-samples.png`, `live-*`. Review: `docs/production/QA/ART-LIVING-WORLD.md`.
