# 05 · Creature Identity and Behavior

The first creature is the **Golden Creature**: one original, memorable, adorable designer-toy being that anchors
the whole look. Its facts (name, personality, silhouette, proportions, colours) are generated from
`creatures/curlet.json`; this chapter explains the intent and the rules for anything that follows it.

Curlet remains the original procedural rig and the compatibility default. Six frozen body families
(pipkin, puddlim, cinderpuff, nimbus, noctule and grubbin) share the same PocketWorld agent, interaction,
navigation and save systems through `content/creatures/families.json` and the FamilyRig. Each family keeps its
own GLB-derived silhouette, socket nodes, motion scales and metric collider; Curlet's starter roster, behavior
content, hatch pools and economy are unchanged. Unknown saved species remain in the ledger and use Curlet at
runtime with a warning until a matching family is registered.

As of 2026-12-14, **44 native variants are human-approved**: Curlet CUR-001…CUR-010 (10), Pipkin PIP-001…PIP-009 (9),
Puddlim PUD-001…PUD-009 (9), Cinderpuff CIN-001…CIN-008 (8) and Nimbus NIM-001…NIM-008 (8) (Curlet's `peach` starter remains the compatibility default). They are registered in
`families.json`, listed as `Ready` in the Studio Collection Library, and reachable through the Creature Egg. The egg
rolls approved native variants only where a family has approvals; Noctule is held out of both eggs until human approval. Grubbin keeps its provisional pool until its first approval lands
([ADR 0033](../decisions/0033-egg-rolls-approved-native-variants.md)). Evidence and honest limits are in
`reports/art-production/creature-integration/`.

## Identity

- **A memorable silhouette** at a glance: a soft rounded body with one signature feature that no other creature
  here shares (a fiddlehead curl ending in a small bud). A viewer should be able to name it from its outline alone.
- **A face that carries emotion** with very little: two glossy eyes with a highlight, soft cheeks and a tiny mouth.
  Expression comes from motion (blinks, glances, squash) more than from changing the face.
- **A personality**, expressed through behaviour: what it is drawn to, what it avoids, how it rests. The behaviour
  data below is the personality in executable form.
- **Rounded, simple, low rig complexity.** There is no skeleton. The body is a squash-and-stretch blob built on
  analytic geometry, with springs for secondary motion (curl, tail). Fewer moving parts, more charm per part.

<!-- bible:begin creature-profile -->
> Generated from `content/creatures/curlet.json` (candidate, v3) and `content/standards.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

**Curlet**, the Fiddlehead Dumpling. Species id `curlet`.

> A plump pear-shaped forest sprite with a single fern fiddlehead growing from the crown of its head. The curl unfurls when it is curious, springs when it is happy and coils tight when it is sleepy; at its tip sits a lantern bud that glows softly after dusk.

**Personality:** Curious, dreamy and a little clumsy. Easily startled, instantly delighted. Treats every flower as a friend and every butterfly as a mystery.

- Traits: curious, gentle, dreamy, clumsy, easily delighted
- Likes: sniffing flowers, napping under big trees, watching ripples, butterflies, fireflies that mistake its bud for a friend
- Quirks: Sneezes petals after sniffing flowers too eagerly; Spins after its own tail puff and gets dizzy; Hiccups when surprised; Opens one eye and goes back to sleep if you poke it while it naps; Stargazes on clear nights, bud glowing

**Silhouette**

- Signature: Fiddlehead curl with a lantern bud rising from the crown, balanced by one broad leaf on the other side of the stem
- Details: Plump pear-dumpling body, wider than it is tall; Large low-set eyes with two catch-lights and blush; Cotton-puff tail; Stubby oval feet that peek out in front

**Checked against the standards**

| Measure | Curlet | Standard |  |
|---|---|---|---|
| Body height | 0.72 | [0.6, 1.3] | ok |
| Body width | 0.84 | [0.6, 1.1] | ok |
| Eye line (fraction of height) | 0.5 | [0.36, 0.62] | ok |
| Signature features | 1 | ≤ 1 | ok |
| Detail features | 4 | ≤ 4 | ok |
<!-- bible:end creature-profile -->

## Proportions and geometry

The shared designer-toy standard measures the core body in width, height and depth, excluding ears, wings,
tails, crowns and accessories. Its bounding-volume cube root provides a consistent measure of perceived mass.
Uniform scaling preserves each family’s shape, and the capsule follows that same scale. Native artwork remains
intact on disk. The runtime places facial pieces on the body surface using shared ratios. Closed eyes retain
their authored expression, and a family may lower its mouth to clear a snout. Soft cheek colour follows the surface.

The Creature Standards workspace compares every native variant with its authored appearance at fixed metric
framing. Review front and three-quarter views at gameplay size and inspect the silhouette, facial placement,
surface contact and blink and mouth anchors. These settings are provisional pending human art review. The
volume measure is a bounding-box approximation, so visual judgement remains necessary.

<!-- bible:begin creature-design-standard -->
> Generated from `content/creatures/families.json` (provisional, v2). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

Target core volume root: 0.55 m.

| Family | Authored core W × H × D (m) | Eye line | Mouth drop |
|---|---|---|---|
| `curlet` | [0.659, 0.503, 0.584] | 0.44 | 0.08 |
| `pipkin` | [0.653, 0.492, 0.598] | 0.55 | 0.08 |
| `puddlim` | [0.49, 0.359, 0.696] | 0.48 | 0.08 |
| `cinderpuff` | [0.663, 0.495, 0.567] | 0.55 | 0.08 |
| `nimbus` | [0.769, 0.481, 0.49] | 0.5 | 0.08 |
| `noctule` | [0.486, 0.418, 0.424] | 0.58 | 0.08 |
| `grubbin` | [0.647, 0.438, 0.562] | 0.58 | 0.25 |

| Face proportion | Value |
|---|---|
| `eyeWidth` | 0.115 |
| `eyeHeight` | 0.18 |
| `eyeSpacing` | 0.36 |
| `mouthWidth` | 0.11 |
| `mouthDrop` | 0.08 |
| `cheekWidth` | 0.13 |
| `cheekHeight` | 0.07 |
| `cheekSpacing` | 0.58 |
| `cheekDrop` | 0.15 |
| `surfaceOffset` | 0.001 |

| Review camera | Value |
|---|---|
| `verticalSpan` | 1 |
| `centerY` | 0.4 |
| `yaw` | 35 |
<!-- bible:end creature-design-standard -->

The creature's size and face placement are checked against ranges in the standards (above). The full definition is
data, so a proportion change is an edit in the Studio's Creature workspace with an immediate preview.

<!-- bible:begin creature-geometry -->
> Generated from `content/creatures/curlet.json` (candidate, v3). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Setting | Value | Meaning |
|---|---|---|
| `scale` | 0.72 | Metric scale of the whole creature: design size to metres (1 u = 1 m). The creature is never enlarged to read at desktop-corner size; framing and silhouette do that (ADR 0022). Its height at rest must stay within standards.scale.creature.maxHeight |
| `body.width` | 0.84 |  |
| `body.height` | 0.72 |  |
| `body.depth` | 0.78 |  |
| `body.pear` | 0.24 | >0 = wider at the bottom |
| `body.flatBottom` | 0.28 |  |
| `body.segments` | [44, 30] |  |
| `belly.enabled` | false |  |
| `belly.size` | [0.25, 0.2, 0.09] |  |
| `belly.y` | 0.2 |  |
| `face.eyeLine` | 0.5 | Eye height as fraction of body height |
| `face.eyeSpacingDeg` | 27 |  |
| `face.eyeSize` | [0.09, 0.12] |  |
| `face.highlight` | 0.024 |  |
| `face.highlight2` | 0.011 | Radius of the small second eye highlight, lower on the eye (0 = none) |
| `face.cheekLine` | 0.35 |  |
| `face.cheekSpacingDeg` | 43 |  |
| `face.cheekSize` | [0.1, 0.06] |  |
| `face.mouthLine` | 0.335 |  |
| `face.mouthSize` | 0.034 |  |
| `curl.length` | 0.9 |  |
| `curl.baseRadius` | 0.07 |  |
| `curl.tipRadius` | 0.034 |  |
| `curl.rest` | 0.8 | Resting curl amount (0 straight .. 1 tight spiral) |
| `curl.turns` | 1.35 | Total turning at full curl, in turns |
| `curl.planeYawDeg` | 78 |  |
| `curl.leanDeg` | -4 |  |
| `curl.helix` | 0.05 |  |
| `curl.budRadius` | 0.062 |  |
| `curl.rings` | 30 |  |
| `curl.radial` | 10 |  |
| `leaf.enabled` | true |  |
| `leaf.along` | 0.22 | Where on the stem it grows (0 base .. 1 tip) |
| `leaf.length` | 0.36 |  |
| `leaf.width` | 0.24 |  |
| `leaf.thickness` | 0.05 |  |
| `leaf.aroundDeg` | 160 | Which way it grows, around the stem: 0 = the side the curl leans toward, 180 = the opposite side |
| `leaf.liftDeg` | 50 | Resting angle: 0 straight out from the stem, + toward the tip, − drooping |
| `leaf.rollDeg` | 35 | Twist about its own length: 0 = flat face up, + turns the face toward the front |
| `leaf.fold` | 0.35 | Midrib fold: 0 flat .. 1 deep V |
| `leaf.bend` | 0.3 | Bend along its length: + curls up, − droops |
| `feet.size` | [0.17, 0.1, 0.22] |  |
| `feet.spacing` | 0.2 |  |
| `feet.forward` | 0.18 |  |
| `tail.radius` | 0.1 |  |
| `tail.height` | 0.2 |  |
| `motion.walkSpeed` | 0.54 |  |
| `motion.hopHeight` | 0.11 |  |
| `motion.turnRate` | 5.5 |  |
| `motion.radius` | 0.22 | Collision/clearance radius (u) |
| `motion.physical.height` | 0.56 | Standing collision capsule height (m), feet to top. Default: body.height x scale x metersPerUnit |
| `motion.physical.gravity` | 9.81 | Downward acceleration (m/s²). Default: 9.81 |
| `motion.physical.water` | blocked | 'blocked': invisible boundary walls keep the creature out of the water; 'wade': it may enter, standing on the pond bed |
| `motion.facing.enabled` | true | Pauses sometimes end with the creature turning to show its face to the camera |
| `motion.facing.chance` | 0.9 | Probability that a pause ends that way |
| `motion.facing.delay` | 0.9 | Seconds of standing still before it decides (s) |
| `motion.facing.lookLead` | 0.35 | Seconds the eyes lead the body when it turns (s) |
| `motion.facing.offsetDeg` | [8, 32] | How far off dead-on it settles, min and max, either side (deg): a three-quarter view reads better than a stare |
| `motion.facing.turnTime` | 0.5 | Smoothing time of the settle turn: bigger is lazier (s) |
| `motion.facing.turnSpeed` | 150 | Fastest the body turns while settling (deg/s) |
| `motion.facing.minTurnDeg` | 14 | Already within this many degrees of that: no turn (deg) |
| `motion.crowd.enabled` | true | Friends that walk into each other spring apart (equal and opposite) instead of passing through or dragging along |
| `motion.crowd.spacing` | 1.15 | Personal space as a multiple of the two capsule radii: below it they start to part |
| `motion.crowd.push` | 1.1 | Speed (m/s) a full overlap pushes them apart |
| `motion.crowd.decay` | 7 | How fast the bounce dies out (1/s): bigger is stiffer, smaller is bouncier |
| `motion.crowd.restResist` | 0.85 | How much a friend resting or asleep resists being pushed: 1 never moves, 0 moves like an awake one |
| `economy.basePointsPerMinute` | 10 |  |
<!-- bible:end creature-geometry -->

## Colour variants and rarity

Variants are **colour and finish stories on one form.** A variant changes palette keys and a finish; it never
changes the silhouette, the face layout or the proportions.

- **Recognisable in any colour.** The lineup and the flat-ink silhouette shot in every creature candidate exist to
  prove this. The darkest and palest variants are the hardest cases: check them first.
- **Rarity is presentation.** Rarer variants earn a richer colour story and a finish (pearl, starlit glow); they
  are not larger, not scarier and not funnier. See chapter 08 for how rarity maps to points and odds.
- **Future passive points** come from rarity and mood; the data seam is `creature.economy` plus
  `economy.rarities`.

<!-- bible:begin variants-table -->
> Generated from `content/creatures/curlet.json` (candidate, v3). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

Default variant: `peach`. Every variant must stay recognisable by silhouette alone.

| Variant | Label | Rarity | Finish | Colours (palette keys) | Status | Note |
|---|---|---|---|---|---|---|
| `peach` | Peach Cream | common | vinyl | body curlet_peach, belly curlet_peach_belly, feet curlet_peach_feet, curl curl_fern, bud bud_glow, cheek cheek, eye face_ink |  |  |
| `butter` | Buttercup | common | vinyl | body curlet_butter, belly curlet_butter_belly, feet curlet_butter_feet, curl curl_deep, bud bud_white, cheek cheek, eye face_ink |  |  |
| `lilac` | Lilac Dusk | uncommon | velvet | body curlet_lilac, belly curlet_lilac_belly, feet curlet_lilac_feet, curl curl_fern, bud bud_glow, cheek cheek_soft, eye face_ink |  |  |
| `mint` | Mint Dew | uncommon | vinyl | body curlet_mint, belly curlet_mint_belly, feet curlet_mint_feet, curl curl_deep, bud bud_glow, cheek cheek, eye face_ink |  |  |
| `maple` | Maple Ember | rare | velvet | body curlet_maple, belly curlet_maple_belly, feet curlet_maple_feet, curl curl_maple, bud bud_glow, cheek cheek, eye face_ink |  |  |
| `sakura` | Sakura Pearl | rare | pearl | body curlet_sakura, belly curlet_sakura_belly, feet curlet_sakura_feet, curl curl_pink, bud bud_white, cheek cheek, eye face_ink |  |  |
| `midnight` | Midnight Starlit | epic | starlit | body curlet_midnight, belly curlet_midnight_belly, feet curlet_midnight_feet, curl curl_sky, bud bud_mint, cheek cheek_soft, eye face_ink_deep |  |  |
| `aurora` | Aurora Veil | legendary | pearl | body curlet_lilac, belly curlet_sakura_belly, feet curlet_midnight_feet, curl curl_sky, bud bud_glow, cheek cheek, eye face_ink_deep | provisional | Legendary tier closure (Content & Collection V1.0): composed entirely from existing palette keys and the existing pearl finish — no new geometry. Awaiting Studio approval. |
<!-- bible:end variants-table -->

## Behaviour system

The brain is a **needs-driven utility AI** with a tiny step interpreter (`src/core/brain.ts`, pure logic, testable
without rendering).

1. **Needs** (energy, curiosity, joy) drift with the current mode and with night.
2. **Behaviours** are scored from the needs, time of day and a base weight; scores pass through a **softmax**
   with a temperature, a repeat penalty for recently chosen behaviours and per-behaviour cooldowns, so choices are
   varied but not random.
3. A chosen behaviour is a short **script of steps**: go to a point of interest by tag, face something, play a clip,
   wait (looking around, resting or asleep), emote, adjust needs, flip a coin (`chance`), pick one of several
   routines (`pick`), or run a named special.
4. Between behaviours the creature idles for a randomised, calm gap.
5. **Reactions** (poke, tickle, pet, call) interrupt politely: they have a cooldown and a priority and can have a
   different version for when the creature is asleep.

<!-- bible:begin needs-selection -->
> Generated from `content/creatures/curlet.behavior.json` (candidate, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

Need change per second while in each mode.

| Need | Label | Start | Active | Rest | Sleep | Play | Night |
|---|---|---|---|---|---|---|---|
| `energy` | Energy | 0.85 | -0.07 | 0.08 | 0.3 | -0.14 | -0.04 |
| `curiosity` | Curiosity | 0.6 | 0.06 | 0.08 | 0.04 | -0.02 | 0 |
| `joy` | Joy | 0.7 | -0.025 | 0.01 | 0 | 0.1 | 0 |

| Setting | Value | Meaning |
|---|---|---|
| `selection.temperature` | 0.32 | Softmax temperature: lower = more predictable choices |
| `selection.repeatPenalty` | 0.6 | Score multiplier loss for recently chosen behaviours |
| `selection.historySize` | 3 |  |
| `selection.idleGap` | [2, 6] | Seconds of quiet idling between behaviours (calm pacing) |
<!-- bible:end needs-selection -->

### The behaviours

<!-- bible:begin behaviors-table -->
> Generated from `content/creatures/curlet.behavior.json` (candidate, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Behaviour | Label | Mode | Weight | Cooldown | Allowed when | Score terms | Steps |
|---|---|---|---|---|---|---|---|
| `wander` | Wander | active | 1 | 4–9 s |  | base 0.5, energy 0.3, curiosity 0.2, night -0.7 | goto explore → wait (look) → 0.3: (anim sniff) → 0.2: (anim look_around) |
| `explore_object` | Investigate something | active | 1.2 | 10–24 s | minCuriosity=0.25 | base 0.25, curiosity 0.95, night -0.6 | goto poi#observe → face poi → wait (still) → anim observe → needs → 0.25: (anim happy_bounce) |
| `sniff_flowers` | Sniff flowers | active | 0.9 | 15–35 s | day=true | base 0.3, curiosity 0.45, night -0.7, day 0.15 | goto poi#flower → face poi → anim sniff → pick(3) → needs |
| `rest_in_shade` | Rest in the shade | rest | 1.1 | 30–60 s | maxEnergy=0.65 | base 0.1, fatigue 1.2 | goto poi#rest → face poi → anim sit_rest → wait (rest) → 0.5: (anim yawn) → needs |
| `nap` | Nap | sleep | 1 | 120–240 s | maxEnergy=0.7, day=true | base 0, fatigue 1.4 | goto poi#rest → face poi → anim sit_rest → wait (sleep) → anim wake → needs |
| `night_sleep` | Sleep through the night | sleep | 1.2 | 15–35 s | night=true | base 0.4, fatigue 0.6, night 2.2 | goto poi#rest → face poi → anim yawn → anim sit_rest → wait (sleep) → anim wake → needs |
| `pond_play` | Play at the pond | play | 1 | 25–60 s | minEnergy=0.35 | base 0.45, energy 0.35, joy -0.35, night -0.8, day 0.15 | goto poi#pond → face water → anim splash → 0.6: (anim splash) → anim happy_bounce → needs |
| `stargaze` | Stargaze | rest | 0.8 | 60–140 s | minEnergy=0.2, night=true | base 0.3, curiosity 0.2, night 0.8 | goto random → face camera → anim stargaze → wait (look) → needs |
| `tail_chase` | Chase own tail | play | 0.35 | 90–200 s | minEnergy=0.5, minJoy=0.45 | base 0.3, joy 0.3, night -0.9 | anim tail_chase → anim dizzy → needs |
| `hiccups` | Hiccups | active | 0.15 | 120–300 s |  | base 0.5, night -0.6 | anim hiccup → wait (still) → 0.6: (anim hiccup) |
| `groom` | Groom its curl | active | 0.5 | 40–90 s |  | base 0.3, joy 0.3, night -0.3 | anim curl_wiggle → wait (look) |
| `watch_butterfly` | Watch a butterfly | play | 0.8 | 20–50 s | minEnergy=0.25, day=true | base 0.4, curiosity 0.5, night -0.9 | face entity → wait (look) → goto entity → anim happy_bounce → needs |
| `idle_sit` | Just be | rest | 0.4 | 5–15 s |  | base 0.3, fatigue 0.3, night -0.2 | wait (look) → 0.3: (anim look_around) → 0.25: (signature) |
| `greet_camera` | Wave at you | active | 0.3 | 60–120 s |  | base 0.2, joy 0.4, night -0.4 | face camera → anim greet → signature → wait (look) |
| `drink_at_pond` | Drink at the pond | rest | 0.8 | 40–90 s | minEnergy=0.2 | base 0.35, energy -0.25, curiosity 0.1, night -0.6, day 0.1 | goto poi#pond → face water → anim drink → 0.35: (anim drink) → needs |
<!-- bible:end behaviors-table -->

### Reactions

<!-- bible:begin reactions-table -->
> Generated from `content/creatures/curlet.behavior.json` (candidate, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Reaction | Description | Set off by | Cooldown | Priority | Steps | Steps while asleep |
|---|---|---|---|---|---|---|
| `poke` | Clicked on Curlet. | the player | 1.1 s | 3 | face camera → pick(2) → needs | anim peek |
| `tickle` | Poked three times in quick succession. | the player | 5 s | 4 | face camera → anim giggle → anim happy_bounce → needs | anim peek |
| `pet` | The cursor rests on the friend for a moment: it leans into your hand and melts — eyes closed, blushing, nuzzling — and sometimes answers with its own flourish. | the player | 8 s | 2 | face camera → anim melt → 0.5: (signature) → needs | emote heart |
| `call` | Clicked on the ground: Curlet comes to see. | the player | 2 s | 2 | emote exclaim → goto player → anim sniff → emote question | anim peek |
| `notice_leaf` | A leaf or a petal lands close by: Curlet turns to look, and sometimes goes over to sniff it. | leaf / petal landing within 1.1 u (chance 0.6, curiosity ×0.8); interrupts `wander`, `idle_sit`, `explore_object`, `groom`, `stargaze`, `rest_in_shade`, `watch_butterfly`, `hiccups` | 14 s | 1 | face stimulus → 0.3: (anim double_take) → emote question → wait (look) → 0.65: (goto stimulus → face stimulus → anim sniff) → needs |  |
| `shelter_from_rain` | Rain sets in: the world points at the nearest reachable shelter and Curlet hurries under it to wait the shower out. The radius is the whole area on purpose — rain reaches everywhere; when no reachable shelter exists the world does not call this at all. | rain landing within 8 u (chance 0.9, curiosity ×0.15); interrupts `wander`, `idle_sit`, `explore_object`, `groom`, `stargaze`, `rest_in_shade`, `watch_butterfly`, `hiccups` | 120 s | 2 | face stimulus → emote exclaim → goto stimulus → face stimulus → wait (rest) → needs |  |
| `splash_puddle` | The world senses Curlet walking up to a puddle: if it feels like it, it steps in and splashes (the splash clip's own events ring the water). | puddle landing within 1.2 u (chance 0.7, curiosity ×0.6); interrupts `wander`, `idle_sit`, `explore_object`, `groom`, `stargaze`, `rest_in_shade`, `watch_butterfly`, `hiccups` | 40 s | 1 | face stimulus → wait (look) → 0.8: (goto stimulus → face stimulus → anim splash → anim happy_bounce) → needs |  |
| `play_in_leaves` | The world senses Curlet walking up to a pile of leaves: it trots over and sniffs it, bounces or giggles — piles are for playing in. | leaf_pile landing within 1.4 u (chance 0.75, curiosity ×0.7); interrupts `wander`, `idle_sit`, `explore_object`, `groom`, `stargaze`, `rest_in_shade`, `watch_butterfly`, `hiccups` | 45 s | 1 | face stimulus → goto stimulus → face stimulus → pick(3) → needs |  |
| `notice_snow` | The world senses Curlet walking into a settling patch of snow: it looks around at the whitened world and often sniffs the surface. | snow landing within 2.5 u (chance 0.8, curiosity ×0.4); interrupts `wander`, `idle_sit`, `explore_object`, `groom`, `stargaze`, `rest_in_shade`, `watch_butterfly`, `hiccups` | 90 s | 1 | face stimulus → emote question → anim look_around → 0.7: (goto stimulus → anim sniff) → needs |  |
| `notice_snow_release` | Snow slides off a branch nearby: Curlet looks up at the little fall, and about half the time trots over to sniff where it landed. | snow_release landing within 2.6 u (chance 0.8, curiosity ×0.5); interrupts `wander`, `idle_sit`, `explore_object`, `groom`, `stargaze`, `rest_in_shade`, `watch_butterfly`, `hiccups` | 24 s | 1 | face stimulus → emote question → wait (look) → 0.5: (goto stimulus → face stimulus → anim sniff) → needs |  |
| `settle_in_snow` | Snow is settling on its coat out in the open: Curlet stops, sits down and watches the flakes come down while the load builds — until a good shake clears it. | snowfall landing within 2.5 u (chance 0.85, curiosity ×0.3); interrupts `wander`, `idle_sit`, `explore_object`, `sniff_flowers`, `groom`, `stargaze`, `rest_in_shade`, `watch_butterfly`, `hiccups`, `pond_play`, `drink_at_pond`, `greet_camera`, `tail_chase` | 110 s | 1 | face stimulus → emote exclaim → anim sit_rest → wait (rest) → anim look_around → needs |  |
| `notice_gust` | A gust picks the fallen leaves off the ground and sends them drifting: Curlet turns to watch them scatter. | gust_leaf landing within 2.2 u (chance 0.75, curiosity ×0.6); interrupts `wander`, `idle_sit`, `explore_object`, `groom`, `stargaze`, `rest_in_shade`, `watch_butterfly`, `hiccups` | 18 s | 1 | face stimulus → anim look_around → wait (look) → needs |  |
| `spot_butterfly` | A butterfly drifts close by: Curlet watches it with a curious head-tilt — it treats every butterfly as a small mystery. | butterfly landing within 3 u (chance 0.8, curiosity ×0.85); interrupts `wander`, `idle_sit`, `explore_object`, `groom`, `stargaze`, `rest_in_shade`, `hiccups` | 30 s | 1 | face stimulus → 0.5: (anim double_take) → emote question → anim observe → needs |  |
| `greet_friend` | A friend it has not seen for a while comes close: it turns to face them, a little note pops up and it greets them with a wave of its curl or a happy bounce — and the friend answers a beat later. | friend landing within 1.5 u (chance 0.8, curiosity ×0.25); interrupts `wander`, `idle_sit`, `explore_object`, `groom`, `stargaze`, `rest_in_shade`, `sniff_flowers`, `watch_butterfly`, `hiccups` | 40 s | 1 | face stimulus → wait (still) → emote note → signature → needs |  |
| `startle_thunder` | Thunder rolls a beat after the lightning: the friend jumps, looks up at the sky, then settles (a sleeping friend sleeps through it). | thunder landing within 3 u (chance 0.85, curiosity ×0); interrupts `wander`, `idle_sit`, `explore_object`, `groom`, `stargaze`, `rest_in_shade`, `sniff_flowers`, `watch_butterfly`, `hiccups`, `tail_chase`, `pond_play`, `drink_at_pond`, `greet_camera` | 8 s | 2 | anim startle → emote exclaim → wait (still) → pick(2) → needs |  |
| `brace_gust` | A gust arrives: the friend turns its face into the wind, squints and holds on while its leaf and ears flutter, then shakes itself off (or sneezes when the air tickles its nose). A sleeping friend sleeps through it. | gust landing within 3 u (chance 0.45, curiosity ×0.3); interrupts `wander`, `idle_sit`, `explore_object`, `groom`, `stargaze`, `rest_in_shade`, `sniff_flowers`, `watch_butterfly`, `hiccups` | 30 s | 1 | face stimulus → wait (still) → pick(3) → needs |  |
| `greet_cursor` | Living World: the cursor comes back after a while away and lands near an awake friend: it perks up, turns to you, a little note pops up and it waves (each body form its own way). | cursor landing within 2 u (chance 0.75, curiosity ×0.3); interrupts `wander`, `idle_sit`, `explore_object`, `groom`, `stargaze`, `rest_in_shade`, `sniff_flowers`, `watch_butterfly`, `hiccups`, `drink_at_pond`, `pond_play`, `tail_chase`, `greet_camera` | 45 s | 1 | face camera → anim double_take → emote note → signature → needs |  |
| `wonder_rainbow` | Living World: a rainbow comes out after the shower — the friend turns to it, takes a little breath and gasps, looks up wide-eyed and then melts into a glowing smile; a playful one bounces. | rainbow landing within 3 u (chance 0.9, curiosity ×0.4); interrupts `wander`, `idle_sit`, `explore_object`, `groom`, `stargaze`, `rest_in_shade`, `sniff_flowers`, `watch_butterfly`, `hiccups`, `drink_at_pond`, `pond_play`, `greet_camera`, `tail_chase` | 120 s | 1 | face stimulus → wait (still) → anim wonder → 0.45: (anim happy_bounce) → wait (look) → needs |  |
| `follow_gaze` | Living World: a friend nearby has noticed something — a beat later this one follows its look in its own way (a quiet glance, a double-take, or its own flourish), and a curious one trots over to see for itself. | shared landing within 2.6 u (chance 0.85, curiosity ×0.6); interrupts `wander`, `idle_sit`, `explore_object`, `groom`, `stargaze`, `rest_in_shade`, `sniff_flowers`, `watch_butterfly`, `hiccups` | 20 s | 1 | face stimulus → pick(3) → 0.45: (goto stimulus → face stimulus → pick(3)) → needs |  |
| `watch_sunset` | Living World: the golden hour — the friend stops what it was doing, turns toward the low sun, settles and watches it go down with soft eyes and one long contented sigh. | sunset landing within 3 u (chance 0.7, curiosity ×0.1); interrupts `wander`, `idle_sit`, `explore_object`, `groom`, `stargaze`, `rest_in_shade`, `sniff_flowers`, `watch_butterfly`, `hiccups`, `drink_at_pond` | 300 s | 1 | face stimulus → wait (still) → anim sunset_gaze → wait (rest) → 0.4: (anim yawn) → needs |  |
<!-- bible:end reactions-table -->

### Causes and effects: stimuli (Milestone 02)

Random motion is not liveliness. Things in the world that happen near the creature can set a reaction off, and
the creature's own actions change the world:

- **A stimulus is a fact the world reports.** A leaf or a petal reaching the ground is reported once, with where
  and which kind (`Particles` → `PocketWorld.leafLanded` → `CreatureAgent.perceive`). A reaction with a `trigger`
  in `curlet.behavior.json` listens for it.
- **Noticing is a decision, not a trigger.** `src/core/stimulus.ts` (pure, tested) turns the distance to the landing,
  the creature's curiosity and what it is doing into a probability. Landing outside `radius` is never noticed; a
  sleeping creature never notices; only behaviours listed in `interrupts` can be put down for it (a creature in the
  middle of a pond game ignores the leaf); one reaction at a time; the reaction's own `cooldown` still applies.
  `noticeBlock()` names the reason when a stimulus is missed, and the soak report counts each reason.
- **The reaction is ordinary content.** `notice_leaf` turns to look (`face stimulus`), wonders (an emote), and
  most of the time walks over (`goto stimulus`, stopping at `near`) and sniffs. Steps that name a `stimulus` do
  nothing when the reaction is started by hand from the Studio (there is nothing to look at), and the reaction ends.
- **A leaf on the pond lands on the water**, rings it (`environment.vfx.leaves.landRipple`), and the creature
  walks to the nearest reachable shore to look.
- **The creature acts on the world too.** `drink_at_pond` goes to a pond point of interest, bends down (`drink`
  clip) and takes three sips; each `sip` event lets a few drops fall back and rings the water where its mouth was.
  Pond play does the same with splashes.

Measured over 90 simulated minutes (5 simulated days, Studio, `reports/m02/soak-m02.json`): 980 leaves landed, 71 on
the pond, 260 within the notice radius of the creature; 108 of those while it slept, 17 while it was busy, 18 while it was
already reacting, 107 lost the roll and 10 were noticed (7 walked over). It also took 63 sips, each of which rang the
pond. That is a noticed leaf about once every five awake minutes (an earlier run of the same length noticed 15: the roll
is random): a moment, not a tic. Tune `chance`, `curiosity`, `radius`,
`cooldown` and `interrupts` in the Studio (Behavior workspace → Reaction: notice_leaf); the **Drop a leaf** buttons
and the "Cause and effect" table show the effect of a change immediately.

## Behaviour rules

- **Wanders between tiles, explores, observes, rests, plays near the pond.** Each is a behaviour whose steps ask
  for points of interest by tag; the validator warns if a needed tag has no reachable POI in the scene.
- **Occasional unexpected charm.** Some behaviours are rare on purpose (a hiccup, a tail chase, a wave). Rare is a
  low weight and a long cooldown, never a timer that fires on schedule.
- **Never synchronised, never mechanical.** Randomised waits, varied choices and independent noise phases keep it
  natural (chapter 06).
- **Sleepy at night, curious by day.** Day and night terms in the scores and the needs make the rhythm follow the
  light without scripting the hours.
- **Gentle with the player.** Reactions acknowledge; they do not startle. A sleeping creature gets its own, softer
  version of a reaction.
- **Failures are silent.** If a destination is unreachable the behaviour aborts and the brain picks another; the
  creature never freezes or teleports.

### Adding a behaviour

1. Write it in the Behavior workspace (or `curlet.behavior.json`): label, mode, weight, cooldown, when, score terms
   and steps. Use existing clips and POI tags where possible.
2. Use **Force** in the Studio to run it now, and watch the score table and the brain log.
3. Add or adjust a clip if it needs a new pose (chapter 06).
4. Run the soak test (Performance workspace): every behaviour should fire, none should abort constantly, and no
   position should leave the navigation grid.
5. Run `npm run check`.
