# 06 · Motion, Animation and VFX

Motion is where a still diorama becomes a living one. The rules here keep it charming, natural and cheap.

## Principles

- **Soft, squashy, a little late.** Weight shows as squash on landing, a small anticipation before a hop, an
  overshoot that settles. Nothing snaps; nothing is perfectly linear.
- **Calm tempo.** Idle is the most important clip: slow breathing, an occasional blink, a glance. The creature must
  look good doing almost nothing.
- **Never in lock-step.** Every recurring thing runs on its own timer and noise phase: blinks, saccades, wind
  gusts, butterfly paths, cloud drift, bird visits, firefly wander. No two things share a period, and waits are
  randomised, so the world does not visibly repeat. Never drive two effects from one shared sine.
- **The world answers back.** Grass bends away from the creature, trees shake when touched, water ripples where
  something splashes or is called to, butterflies and fireflies react to it, the bud lights up the fireflies at
  night. Environment reactions are what make the creature feel *in* the world.
- **Same style as the world.** Every particle and emote is a tiny soft 3D mesh in the world's own materials: no
  sprites, no textures, no flat UI-style effects.

## How a pose is made

The animator (`src/core/anim.ts`, pure logic) layers, in order:

1. **Rest pose** for every channel.
2. A **base loop** (idle, walk, rest, sleep), crossfaded as the behaviour changes.
3. A **one-shot action** (hop, wave, hiccup…), faded in and out over the base.
4. A **mood bias** from the needs, so a happy creature carries itself differently from a sleepy one.
5. **Procedural layers:** breathing, blinks (sometimes double), eye saccades, gaze toward what it is watching, and
   spring-driven secondary motion for the curl and the tail.
6. **Body inertia (Milestone 02):** the body leans into a start and rocks back when it brakes, a brake and a hop's
   landing compress it, and a short crouch comes before it sets off from rest. All of it is springs with a little
   overshoot, so a motion has a lead-in and a follow-through instead of starting and stopping on a frame.
7. **Gait (Milestone 02):** the feet are placed, not slid. See below.

The render rig only reads the final pose. Clips are therefore tiny and shareable: sparse keyframes over named
channels, with optional per-key easing and named events (a sniff, a touch, a splash, an emote) that the world
reacts to.

<!-- bible:begin animation-channels -->
> Generated from `content/creatures/curlet.anim.json` (candidate, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Channel | Label | Rest | Min | Max |
|---|---|---|---|---|
| `lift` | Hop lift (u) | 0 | -0.1 | 0.6 |
| `squash` | Squash (+) / stretch (−) | 0 | -0.35 | 0.4 |
| `lean` | Lean forward (deg) | 0 | -30 | 35 |
| `roll` | Roll / head tilt (deg) | 0 | -30 | 30 |
| `twist` | Body twist (deg) | 0 | -60 | 60 |
| `spin` | Whole-body spin (turns) | 0 | -4 | 4 |
| `curl` | Curl amount (0 straight – 1 tight) | 0.7 | 0 | 1 |
| `curlBend` | Curl bend fwd/back (deg) | 0 | -40 | 40 |
| `curlSway` | Curl sway side (deg) | 0 | -40 | 40 |
| `leaf` | Stem leaf lift (deg) | 22 | -40 | 70 |
| `eyeOpen` | Eye openness | 1 | 0 | 1.3 |
| `eyeHappy` | Happy eyes (^ ^) | 0 | 0 | 1 |
| `eyeSleep` | Sleepy closed eyes | 0 | 0 | 1 |
| `peek` | One-eye peek (right eye) | 0 | 0 | 1 |
| `lookX` | Gaze left/right | 0 | -1 | 1 |
| `lookY` | Gaze down/up | 0 | -1 | 1 |
| `mouthOpen` | Mouth open | 0 | 0 | 1 |
| `mouthSmile` | Smile (− frown) | 0.4 | -1 | 1 |
| `cheekGlow` | Blush | 0.35 | 0 | 1 |
| `footL` | Left foot step | 0 | 0 | 1 |
| `footR` | Right foot step | 0 | 0 | 1 |
| `tailWag` | Tail wag | 0 | -1 | 1 |
| `budGlow` | Bud glow boost | 0 | 0 | 2 |
<!-- bible:end animation-channels -->

### Procedural motion

<!-- bible:begin procedural-motion -->
> Generated from `content/creatures/curlet.anim.json` (candidate, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Setting | Value | Meaning |
|---|---|---|
| `procedural.breath.rate` | 0.27 |  |
| `procedural.breath.amount` | 0.018 |  |
| `procedural.breath.variation` | 0.5 | How much the rate and the depth of the breathing drift: 0 = a metronome |
| `procedural.breath.skew` | 0.3 | Shape of one breath: 0 = even, + = quick in and slow out |
| `procedural.breath.sigh.every` | [16, 30] |  |
| `procedural.breath.sigh.scale` | 2.4 |  |
| `procedural.blink.min` | 2.2 |  |
| `procedural.blink.max` | 6.5 |  |
| `procedural.blink.duration` | 0.17 |  |
| `procedural.blink.doubleChance` | 0.18 |  |
| `procedural.saccade.min` | 0.7 |  |
| `procedural.saccade.max` | 2.6 |  |
| `procedural.saccade.amount` | 0.16 |  |
| `procedural.curlSpring.stiffness` | 55 |  |
| `procedural.curlSpring.damping` | 6.5 |  |
| `procedural.curlSpring.response` | 1 |  |
| `procedural.tailSpring.stiffness` | 85 |  |
| `procedural.tailSpring.damping` | 8 |  |
| `procedural.tailSpring.response` | 0.7 |  |
| `procedural.leafSpring.stiffness` | 70 |  |
| `procedural.leafSpring.damping` | 6 |  |
| `procedural.leafSpring.response` | 1 |  |
| `procedural.lookAt.speed` | 3.2 |  |
| `procedural.lookAt.maxYawDeg` | 38 |  |
| `procedural.gait.enabled` | true | Planted feet stay planted while the body travels over them |
| `procedural.gait.swing` | [[0,0.5],[0.5,1]] | Per foot (left, right): the part of the walk cycle it is in the air [start, end), as fractions. Must match the walk clip footL / footR tracks |
| `procedural.gait.maxReach` | 0.24 | Furthest a foot may travel from its home (u) |
| `procedural.gait.startPhase` | 0.25 | Where in the walk cycle it starts from rest. 0.25 = one foot mid-swing and the other mid-stance, so both are at home and nothing pops |
| `procedural.inertia.lean.stiffness` | 62 |  |
| `procedural.inertia.lean.damping` | 8.5 |  |
| `procedural.inertia.lean.response` | 1.1 | Degrees of pitch per u/s² of acceleration: leans into a start, rocks back when braking, and settles with a little overshoot |
| `procedural.inertia.squash.stiffness` | 95 |  |
| `procedural.inertia.squash.damping` | 9.5 |  |
| `procedural.inertia.squash.brake` | 0.004 | Squash per u/s² of braking: weight pushes down when it stops |
| `procedural.inertia.squash.landing` | 0.25 | Squash impulse per u/s of landing speed: a hop absorbs its landing and rebounds |
| `procedural.inertia.squash.landingMin` | 1 | Slowest landing that counts (u/s): the little steps of a walk do not, a hop does |
| `procedural.inertia.anticipation.time` | 0.16 | Seconds it crouches before setting off from rest (0 = no wind-up) |
| `procedural.inertia.anticipation.squash` | 0.1 | How far it sinks while it crouches |
| `procedural.inertia.anticipation.lean` | 6 | Degrees it rocks back while it crouches |
| `procedural.inertia.anticipation.stiffness` | 260 | How quickly the crouch is reached; it springs back up past rest when it sets off |
| `procedural.inertia.anticipation.damping` | 22 |  |
| `procedural.posture.slump` | 0.05 | How much flatter a tired creature sits (squash at zero energy) |
| `procedural.posture.droop` | 14 | Degrees its leaf droops at zero energy |
| `procedural.flight.curlPerVy` | 7 | Degrees of curlBend lagging each m/s of vertical speed in a hop: dragged back while it rises, flopping forward while it falls, settling past rest on touchdown. 0 = none |
| `procedural.flight.leafPerVy` | 12 | Degrees of leaf lift lagging each m/s of vertical speed in a hop. 0 = none |
| `procedural.bank.damp` | 6 | How quickly the bank follows the turn rate (1/s): it eases in and out, never a jerk |
| `procedural.bank.response` | 2.2 | Degrees of roll per rad/s of turning: it tips into a turn. 0 = no banking |
| `procedural.bank.limit` | 2 | Fastest turn rate the bank responds to (rad/s) |
| `procedural.fade` | 0.22 |  |
<!-- bible:end procedural-motion -->

### Weight, planted feet and breathing (Milestone 02)

These are all in `content/creatures/curlet.anim.json` → `procedural`, with the numbers in the table above, and every
one is a pure function in `src/core/` that `tests/motion.test.ts` checks without a renderer.

- **Planted feet (`gait`, `src/core/gait.ts`).** A walking foot that is down must stay where it was put while the
  body passes over it. The reach of each foot is a stateless function of the walk phase and the real speed: during
  the stance share of the cycle the foot slides back under the body at exactly the body's speed, during the swing it
  goes forward again. The reach is converted into the root's own units (the creature is scaled; the first version
  forgot this and left a 20 % residual slide). The walk begins mid-step (`startPhase`) so nothing pops when it starts.
  Measured on the real foot meshes in the real agent: a planted foot moves **110 % of the body's step per frame
  with the gait off (Milestone 01) and 11 % with it on**.
- **Anticipation and follow-through (`inertia`).** The agent holds a start for `anticipation.time` while the body
  crouches (its own faster spring), then the walk begins; the body pitches into it (`lean`), rocks back on braking
  (`lean`/`squash.brake`) and a hop's landing is an impulse into the squash spring (`squash.landing`). Measured: the
  walk starts 0.18 s after it is asked for, and every spring settles.
- **Irregular breathing (`breath`).** Rate drifts slowly, each breath's depth varies, the in-breath is quicker than the
  out-breath (`skew`), and now and then there is a deeper sigh (`sigh`). It has its own random stream, so changing it
  does not reshuffle the blinks and glances. A tired creature sits flatter and its leaf droops (`posture`).
- **What is still not done:** below 0.4 × walking speed (the first and last tenth of a second of a walk) the walk
  cycle rate is clamped and a planted foot can creep by up to 0.01 u per frame; turning on the spot does not step the
  feet; stopping has no explicit "feet together" settle step.

## Clips

<!-- bible:begin clips-table -->
> Generated from `content/creatures/curlet.anim.json` (candidate, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Clip | Duration | Type | Tracks | Events | Description |
|---|---|---|---|---|---|
| `idle` | 4.6 s | loop | roll, squash, curlSway, leaf |  | Base idle: tiny weight shifts (breath and blinks are procedural). |
| `walk` | 0.62 s | loop | lift, squash, roll, lean, footL, footR, curlBend, tailWag, leaf |  | Waddle-hop gait. One cycle = left + right step. Playback rate follows ground speed so feet never slide. |
| `hop` | 0.72 s | one-shot | squash, lift, footL, footR, curlBend, eyeOpen, leaf |  | Bigger hop used for level steps and joyful jumps. |
| `look_around` | 3.2 s | one-shot | twist, lookX, roll, leaf |  | Turns to look left, then right. |
| `sniff` | 2.1 s | one-shot | lean, squash, lookY, eyeOpen, curlBend, leaf | sniff@0.6 | Leans in and sniffs three times. |
| `sneeze` | 2.3 s | one-shot | lean, squash, eyeOpen, mouthOpen, curl, cheekGlow | sneeze@1, emote:sparkle@1.7 | Flower-pollen sneeze: wind-up, snap, a puff of petals. |
| `happy_bounce` | 1.6 s | one-shot | lift, squash, eyeHappy, mouthOpen, mouthSmile, cheekGlow, curl, leaf | emote:heart@0.3 | Two delighted bounces. |
| `curl_wiggle` | 1.9 s | one-shot | curl, curlSway, eyeHappy, budGlow, lean |  | Unfurls and re-curls its fiddlehead (self-grooming). |
| `sit_rest` | 1.3 s | one-shot | squash, lift, eyeOpen, curl, curlBend, mouthSmile, leaf |  | Settles down to rest. |
| `rest` | 5 s | loop | squash, lift, eyeOpen, curl, curlBend, mouthSmile, roll, leaf |  | Resting loop (half-lidded, slow sway). |
| `sleep` | 6 s | loop | squash, lift, eyeSleep, curl, curlBend, roll, mouthOpen, mouthSmile, budGlow, leaf | emote:zzz@3 | Sleeping loop: closed eyes, drooping curl, soft bud glow. |
| `wake` | 2.6 s | one-shot | squash, lift, eyeSleep, eyeOpen, mouthOpen, curl, curlBend, roll, leaf | emote:sparkle@2.2 | Big stretch and yawn after sleeping. |
| `yawn` | 2 s | one-shot | mouthOpen, eyeOpen, squash, lean, leaf |  | A sleepy yawn. |
| `observe` | 3.2 s | one-shot | lean, roll, eyeOpen, curlBend, lookY, mouthOpen, leaf | emote:question@0.8, touch@2.15 | Curious head-tilt, leans in and boops the object with its curl. |
| `splash` | 1.6 s | one-shot | lean, footR, squash, eyeHappy, mouthOpen, mouthSmile, leaf | splash@0.3, splash@0.9 | Paddles at the pond's edge. |
| `tail_chase` | 2.8 s | one-shot | spin, lift, lean, lookX, eyeOpen, mouthOpen, tailWag |  | Spots its own tail and chases it in two circles. |
| `dizzy` | 2.4 s | one-shot | roll, eyeOpen, lookX, mouthSmile, mouthOpen | emote:dizzy@0.25 | Wobbly and dizzy after spinning. |
| `startle` | 1.2 s | one-shot | lift, squash, eyeOpen, mouthOpen, curl, leaf | emote:exclaim@0.05 | Poked while awake: a little jump of surprise. |
| `giggle` | 1.6 s | one-shot | roll, squash, eyeHappy, mouthOpen, mouthSmile, cheekGlow, leaf | emote:heart@0.4 | Ticklish giggle. |
| `peek` | 2.6 s | one-shot | eyeSleep, peek, lookX, squash, lift, curl, curlBend, roll, mouthSmile | emote:zzz@2.4 | Poked while asleep: one eye peeks open, then dozes off again. |
| `stargaze` | 6 s | one-shot | lookY, lean, budGlow, curl, eyeHappy, leaf | emote:star@2.5 | Night: gazes up at the sky while its bud glows in slow pulses. |
| `hiccup` | 1.4 s | one-shot | lift, squash, eyeOpen, mouthOpen, curl | emote:bubble@0.06 | A surprised little hiccup. |
| `greet` | 1.7 s | one-shot | curlSway, eyeHappy, mouthOpen, lift, cheekGlow, leaf | emote:note@0.2 | Waves its curl at the player. |
| `drink` | 3.1 s | one-shot | lean, squash, lookY, eyeOpen, curlBend, mouthOpen, mouthSmile, tailWag, leaf | sip@1.02, sip@1.67, sip@2.27 | Bends to the water and takes three small sips; each sip lets a few drops fall back and rings the pond. |
| `double_take` | 1.15 s | one-shot | eyeOpen, squash, lift, lean, roll, mouthOpen, curl, leaf |  | Living World: a double-take — a quick blink, eyes snap wide, a little recoil and a stretch, then a curious tilt while it works out what it saw. |
| `melt` | 2.6 s | one-shot | lean, squash, roll, eyeHappy, mouthSmile, cheekGlow, curl, budGlow, leaf | emote:heart@0.9 | Living World: being petted — it leans into your hand, its eyes close happily, it sinks a little and nuzzles from side to side while it blushes. |
| `wonder` | 3.6 s | one-shot | squash, lift, lean, lookY, eyeOpen, eyeHappy, mouthOpen, mouthSmile, cheekGlow, budGlow, curl, leaf | emote:sparkle@0.45 | Living World: awe — a little breath in, then a gasp that stretches it tall with wide eyes and an open mouth while it looks up, softening into a happy, glowing smile. |
| `sunset_gaze` | 6.5 s | one-shot | squash, lean, lookY, eyeHappy, mouthSmile, mouthOpen, cheekGlow, budGlow, curl, leaf |  | Living World: watching the sun go down — it settles, looks a little up toward the light with soft, half-closed eyes and a smile, and lets out one long, slow, contented sigh. |
| `play_bow` | 1.62 s | one-shot | lean, roll, squash, curl, leaf, eyeOpen, mouthSmile, cheekGlow | emote:note@0.71 | An invitation. Catch the eye, fold forward, hold while the curl lifts, then spring back and cock the head. |
| `soft_nod` | 1.82 s | one-shot | lean, squash, roll, eyeHappy, eyeOpen, curl, leaf, cheekGlow |  | A slow blink of trust. The body settles before the curled tip follows. |
<!-- bible:end clips-table -->

### Authoring a clip

1. In the Studio's Animation workspace pick or duplicate a clip; the live creature plays it.
2. Drag keys on the timeline (or edit the key list). Keep keys sorted and values inside the channel's range; the
   validator errors on unsorted keys and warns on out-of-range values and keys past the duration.
3. Loop clips must end where they start. One-shots should return to rest so the fade-out is invisible.
4. Add events for anything the world should react to (a splash ripples the pond, a touch shakes a tree, an emote
   rises as a heart or a bubble).
5. Preview **in the world** with *Play in world (blended)* to see it with the base loop and procedural layers.
6. Reference it from a behaviour step (`anim`) and run `npm run check`.

## VFX and ambient life

All effects are data-driven from the environment (the table below) and implemented as pooled, instanced soft
meshes, so they cost almost nothing when idle.

- **Falling leaves and petals** come from tree variants (autumn maple leaves, sakura petals) and drift on the wind.
  Each one reports once when it reaches the ground: a leaf that lands on the pond rings it
  (`environment.vfx.leaves.landRipple`), and one that lands near the creature may be noticed (chapter 05, causes and
  effects).
- **Wind and gusts** sway trees, bushes and grass in the shader; gusts arrive at random intervals.
- **Water** has soft moving wave normals and expanding ripple rings from splashes, drops and calls. Every ripple has a
  cause in the scene: a splash, a sip while drinking, a leaf landing, a click.
- **Clouds** drift slowly and their shadows slide across the tiles.
- **Butterflies, a visiting bird and fireflies** each run on independent timers; butterflies sometimes land,
  fireflies appear as the light fades and are drawn toward the creature's glowing bud.
- **Wildlife (ADR 0085, provisional).** Habitats that ask for it (`scene.wildlife` counts) get small visiting
  creatures on one shared rule set (`src/core/wildlife.ts`): dragonflies hover over pond water in daylight, frogs sit
  on and hop between pond surfaces at any hour (they come out in rain) and leave a real ripple where they land and
  dive, and bees visit flower tops by day. Each one arrives, rests, then leaves, and stays away during a storm or at
  night when its kind is day-only. Every number lives in `environment.vfx.wildlife`. Sakura Retreat is the benchmark;
  its koi school (`atmosphere.marine`) swims under the pond surface. Creatures are procedural, presentation-only and
  not saved; they freeze while hidden and stand down in the world overview. Not yet built: a dragonfly catching a koi,
  a bird bath, bat emergence and rare observation moments.
- **Emotes** (a heart, a note, a zzz…) rise from the creature as small rounded 3D shapes.
- **Contact shadow** keeps the creature grounded even where the sun shadow is soft.

<!-- bible:begin vfx-table -->
> Generated from `content/environment.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Setting | Value | Meaning |
|---|---|---|
| `vfx.leaves.rateScale` | 1 |  |
| `vfx.leaves.fallSpeed` | 0.3 |  |
| `vfx.leaves.flutter` | 1 |  |
| `vfx.leaves.life` | 10 |  |
| `vfx.leaves.groundLife` | 6 |  |
| `vfx.leaves.landRipple` | 0.28 | Strength of the ripple when a leaf or a petal lands on water (0 = none) |
| `vfx.leaves.cap` | 90 | Most leaves in the air or resting on the ground as a particle at once (instanced, no physics bodies) |
| `vfx.leaves.size` | 3.4 | Visual scale of a leaf particle at the diorama presentation; the physical falling model is untouched. 3.4 renders a ~0.2 m blade ≈ 7 px at the 460x430 desktop scale (35 px/m) |
| `vfx.leaves.drag` | 2.4 | How fast (1/s) a leaf takes up the local wind: a kicked leaf loses its throw at this rate |
| `vfx.leaves.tumble` | 1 | How much the air slipping past a leaf spins it and swings it side to side |
| `vfx.leaves.updraft` | 0.55 | Upward speed (m/s) a leaf gains in a full gust front |
| `vfx.leaves.gustCarry` | 6 | How much a full gust adds to the calm drift of a falling leaf (multiples of the drift) |
| `vfx.leaves.detachThreshold` | 0.35 | Local gust strength at which a tree or a flower patch lets go of a burst of leaves or petals |
| `vfx.leaves.detachBurst` | 14 | Leaves or petals one source releases per gust front, before the quality scale |
| `vfx.leaves.liftThreshold` | 0.55 | Local gust strength above which a gust picks settled litter off the ground |
| `vfx.leaves.liftPerSecond` | 6 | Most litter particles a gust lifts per second (they come out of the pool, so the cap still holds) |
| `vfx.leaves.liftTake` | 0.1 | Ground litter (0..1 of a tile cell) one lifted particle carries away and later puts back down |
| `vfx.leaves.settledDark` | 0.22 | How much darker than the airborne palette a settled leaf renders: the ground-contact tone |
| `vfx.leaves.settledDesat` | 0.35 | How much of its colour a settled leaf loses toward grey: damp resting litter, not fresh canopy |
| `vfx.petals.cap` | 110 | Most petals alive at once |
| `vfx.petals.size` | 4.5 | Visual scale of a petal particle (petals are physically ~0.04 m; 4.5 renders ≈ 7 px at the 460x430 desktop scale) |
| `vfx.petals.fallSpeed` | 0.21 | Terminal fall speed (m/s) of a petal |
| `vfx.petals.flutter` | 1.3 | Side-to-side flutter of a petal |
| `vfx.petals.life` | 10 | Seconds a petal lives before it fades |
| `vfx.fireflies.color` | firefly | Palette key (preferred) or #rrggbb |
| `vfx.fireflies.size` | 0.24 |  |
| `vfx.fireflies.speed` | 0.22 |  |
| `vfx.fireflies.budAttraction` | 0.55 |  |
| `vfx.butterflies.colors` | butterfly_a, butterfly_b, butterfly_c |  |
| `vfx.butterflies.speed` | 0.75 |  |
| `vfx.butterflies.landChance` | 0.55 |  |
| `vfx.birds.visitEvery` | [55, 140] |  |
| `vfx.birds.stay` | [10, 26] |  |
| `vfx.birds.colors` | bird_body, bird_belly, bird_beak |  |
| `vfx.wildlife.dragonfly.speed` | 1.6 |  |
| `vfx.wildlife.dragonfly.restSeconds` | [3, 7] |  |
| `vfx.wildlife.dragonfly.awaySeconds` | [16, 36] |  |
| `vfx.wildlife.dragonfly.hoverHeight` | [0.22, 0.36] |  |
| `vfx.wildlife.dragonfly.hopArc` | 0 |  |
| `vfx.wildlife.dragonfly.hopSeconds` | 1 |  |
| `vfx.wildlife.dragonfly.splashStrength` | 0 |  |
| `vfx.wildlife.dragonfly.activity` | day |  |
| `vfx.wildlife.dragonfly.stormMax` | 0.3 |  |
| `vfx.wildlife.dragonfly.colors` | coral_aqua, pearl_white, pearl_white | Ordered slots: [body, accent, wing-or-belly] |
| `vfx.wildlife.frog.speed` | 0.5 |  |
| `vfx.wildlife.frog.restSeconds` | [9, 22] |  |
| `vfx.wildlife.frog.awaySeconds` | [20, 45] |  |
| `vfx.wildlife.frog.hoverHeight` | [0, 0] |  |
| `vfx.wildlife.frog.hopArc` | 0.16 |  |
| `vfx.wildlife.frog.hopSeconds` | 0.9 |  |
| `vfx.wildlife.frog.splashStrength` | 0.55 |  |
| `vfx.wildlife.frog.activity` | any |  |
| `vfx.wildlife.frog.stormMax` | 1 |  |
| `vfx.wildlife.frog.colors` | leaf_green_b, shell_cream, face_ink | Ordered slots: [body, accent, wing-or-belly] |
| `vfx.wildlife.bee.speed` | 1.1 |  |
| `vfx.wildlife.bee.restSeconds` | [2.5, 5] |  |
| `vfx.wildlife.bee.awaySeconds` | [10, 22] |  |
| `vfx.wildlife.bee.hoverHeight` | [0.14, 0.3] |  |
| `vfx.wildlife.bee.hopArc` | 0 |  |
| `vfx.wildlife.bee.hopSeconds` | 1 |  |
| `vfx.wildlife.bee.splashStrength` | 0 |  |
| `vfx.wildlife.bee.activity` | day |  |
| `vfx.wildlife.bee.stormMax` | 0.25 |  |
| `vfx.wildlife.bee.colors` | sun_gold, face_ink, pearl_white | Ordered slots: [body, accent, wing-or-belly] |
| `vfx.clouds.speed` | 0.12 |  |
| `vfx.clouds.height` | 9 |  |
| `vfx.clouds.scale` | 1 |  |
| `vfx.clouds.shadowOpacity` | 0.13 |  |
| `vfx.clouds.area` | 9 |  |
| `vfx.water.shallow` | water_shallow | Palette key (preferred) or #rrggbb |
| `vfx.water.deep` | water_deep | Palette key (preferred) or #rrggbb |
| `vfx.water.foam` | water_foam | Palette key (preferred) or #rrggbb |
| `vfx.water.waveSpeed` | 0.6 |  |
| `vfx.water.waveScale` | 1 |  |
| `vfx.water.rippleStrength` | 1.6 |  |
| `vfx.water.opacity` | 0.94 |  |
| `vfx.water.rippleCap` | 24 | Live ripple rings per pond (uniform array length; the oldest weakest ring is recycled for a stronger event, rain never evicts) |
| `vfx.water.rainRippleCapPerFrame` | 4 | Most real rain-impact rings one frame may start |
| `vfx.water.rainRippleReserve` | 6 | Ring slots rain may never take, kept for creature and landing rings |
| `vfx.water.rippleLife` | [1.1, 2.8] | Seconds a ring lives: [smallest rain ring, strongest landing ring] |
| `vfx.water.ringSpeed` | [0.24, 0.4] | Ring expansion speed (m/s): [smallest rain ring, strongest landing ring] |
| `vfx.water.ringWidth` | [0.075, 0.15] | Ring crest half width (m): [smallest rain ring, strongest landing ring] |
| `vfx.water.strengthMax` | 1.5 | Ring strength is clamped to this |
| `vfx.water.bankReach` | 0.3 | A foot or landing this close to the bank (m, outside the open water) still rings the pond |
| `vfx.water.contact.step` | 1.05 | Ring strength of a foot step on the bank at full intensity |
| `vfx.water.contact.land` | 1.5 | Ring strength of a landing on the bank at full intensity |
| `vfx.water.contact.inset` | 0.14 | How far (m) into the open water the contact ring starts, so it clears the foam line |
| `vfx.water.contact.rain` | 0.42 | Ring strength of one real raindrop impact on the open water (a +/-25% per-position jitter keeps no two drops identical) |
| `vfx.water.windWaves.amp` | 1 | Overall wind-wave normal strength |
| `vfx.water.windWaves.calm` | 0.12 | Share of the wave strength that stays at zero wind (glassy pond) |
| `vfx.water.windWaves.windToAmp` | 1.6 | Wave strength gained per unit of normalised wind (base breeze + gust) |
| `vfx.water.windWaves.windRef` | 0.07 | uWind z + w that counts as normalised wind 1 |
| `vfx.water.windWaves.choppiness` | 0.85 | How sharp the wind crests are (0 = rolling swell, 2 = short chop) |
| `vfx.water.shore.swash` | 0.012 | How far (m) the foam line moves in and out at zero wind |
| `vfx.water.shore.swashWind` | 0.03 | Extra swash (m) at full wind |
| `vfx.floating.cap` | 48 | Pooled floating pieces per pond (one instanced draw call) |
| `vfx.floating.ambientMax` | 10 | Most pieces the bank wind may add itself (landed leaves can use the rest of the cap) |
| `vfx.floating.initial` | 5 | Pieces already floating on a pond when it first appears |
| `vfx.floating.shoreRate` | 3.6 | Pieces per minute the wind blows from the upwind bank onto the water at full litter |
| `vfx.floating.drag` | 0.55 | Share of the wind the water holds back: drift = current + wind x (1 - drag) |
| `vfx.floating.windDrift` | 0.55 | World wind speed to surface drift speed |
| `vfx.floating.current.speed` | 0.05 | Peak speed (m/s) of the slow surface current |
| `vfx.floating.current.swirl` | 2.4 | How much the current turns around the pond instead of running straight |
| `vfx.floating.shoreRepel` | 0.2 | Peak speed (m/s) the surface pushes pieces off the bank, so wind never pins them to it |
| `vfx.floating.shoreRange` | 0.4 | Distance from the bank (m) over which that push fades in |
| `vfx.floating.leeReturn` | 1.5 | How strongly the wind drift is cancelled near the lee bank (1 = none left there, >1 = a return flow), so pieces circulate |
| `vfx.floating.spin` | 0.45 | Peak yaw rate (rad/s) |
| `vfx.floating.bob` | 0.045 | Bob height (m); the piece never dips below the surface. 0.045 reads as 1-2 px at the 460x430 desktop scale (36 px/m) |
| `vfx.floating.lifeOnWater` | 90 | Seconds a piece floats before it starts to fade |
| `vfx.floating.fade` | 3 | Seconds the fade-out takes (it shrinks into the water) |
| `vfx.floating.size` | 3.4 | Scale of a floating piece against a falling one; 3.4 keeps floaters legible next to vfx.leaves.size 3.4 |
| `vfx.floating.petalChance` | 0.35 | Chance a blown-on piece is a petal |
| `vfx.floating.wetShade` | 0.55 | Wet look of a floating piece: darkening and desaturation against the dry airborne palette |
| `vfx.floating.leafColors` | leaf_autumn_a, leaf_autumn_b, leaf_green_a, leaf_green_b |  |
| `vfx.floating.petalColors` | leaf_sakura_a, leaf_sakura_b |  |
| `vfx.emotes.scale` | 0.6 |  |
| `vfx.emotes.rise` | 0.35 |  |
| `vfx.emotes.life` | 1.9 |  |
| `vfx.contactShadow.opacity` | 0.3 |  |
| `vfx.contactShadow.softness` | 0.55 |  |
| `vfx.contactShadow.footScale` | 0.7 | Scale of the soft shadow under a creature against its old size: below 1 keeps it inside the feet |
| `vfx.dust.enabled` | true |  |
| `vfx.dust.opacity` | 0.35 |  |
<!-- bible:end vfx-table -->

### Adding an effect

1. Decide what it *answers* (a behaviour, the wind, the creature, the time of day). An effect with no cause feels
   like decoration.
2. Build it from the existing soft meshes and the pooled particle system; do not add textures.
3. Ambient effects may have their own noise phase. Contact effects take [physical contact events](15-physical-world.md)
   at the supported foot plant, landing or rest. Never add a parallel timer for steps, splashes, footprints or powder.
   Surface material, footprint scale, direction and intensity decide the response. Keep recovery rates in `environment.json`.
4. Check it at day, golden hour and night, and check the frame cost in the Performance workspace.

## Body-specific movement · trial

Each family uses its travel profile in content/creatures/families.json. Drive and braking shape the speed response. Stride changes cadence with measured ground speed. Bank fades at a stop and yields to the jump pose. The native rigs reuse the gait channels and planted-foot reach, with diagonal partners on four-footed bodies. Keep the slow glide of Nimbus distinct from the short steps of Pipkin. Judge a turn, a sustained walk and a settling step together. See [ADR 0055](decisions/0055-living-glade.md).
