# 12 · World Scale and Creature Size

Pocket Biomes is a miniature world, and a miniature world only convinces when its parts agree about size. A tree is
taller than a person, a person is taller than the creature, a mushroom is smaller than the creature, a pond is wider
than all of them. Milestones 01 and 02 never wrote this down: the creature was drawn a little larger than life "so it
reads at desktop-corner size", and the trees were barely taller than it (the creature measured 1.4 m at rest and 1.5 m
walking beside a 2.3 m tree and a 1.6 m pine). ADR 0022 fixes the scale once, in metres, and makes it checkable.

The numbers in this chapter are generated from `content/standards.json` (the `scale` block), `content/objects.json` and
the built creature rig. Change a number there, never in a chapter.

## The standard

**1 world unit is 1 metre.** The tile is 2 m, the surface cell 0.5 m, the navigation cell 0.25 m. The calibration human
is 175 cm. The creature never stands taller than 100 cm in a normal standing or resting pose, permanent features
included, and its size never follows its rarity.

<!-- bible:begin world-scale-standard -->
> Generated from `content/standards.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Quantity | Value | Meaning |
|---|---|---|
| World unit | 1 u = 1 m | Every distance in `content/` and in code is metres |
| Tile | 2 m × 2 m | The modular ground tile (`standards.tile.size`) |
| Surface cell | 0.5 m | 4 × 4 per tile: surface type, scatter, the surface state grid |
| Navigation cell | 0.25 m | 2 × 2 per surface cell: paths and blocking run here |
| Elevation level | 0.25 m | Height of one tile level |
| Clearance beyond capsule | 0.03 m | Extra horizontal navigation spacing from a solid collider, beyond the capsule radius |
| Calibration human | 175 cm tall | shoulders 46 cm, eyes 163 cm: the proposed calibration standard, drawn by Scale Reference Mode |
| Creature limit | ≤ 100 cm | Standing or resting height, permanent features (curl, bud, leaf) included; the poses counted are `idle`, `walk`, `rest`, `sleep`, `sit_rest`, `observe` |
| Creature peak | ≤ 175 cm | Not even a leap or a stretch carries a creature above the human reference |
| Trees against the creature | ≥ 3 × | The smallest placed tree is at least this many times the creature, so creatures read visibly smaller than trees |
| Rarity changes size | no | Never: size belongs to the species |

**Real-world height of a fully grown object, by category** (at placement scale 1)

| Category | Height | Note |
|---|---|---|
| `tree` | 300 cm to 700 cm | A young to mid-sized tree: clearly taller than a person. |
| `bush` | 50 cm to 160 cm | Knee to head height. |
| `rock` | 20 cm to 100 cm | Boulders, not pebbles. |
| `flower` | 15 cm to 150 cm | Meadow flowers 0.2 to 0.5 m; reeds and cattails reach 1.5 m. |
| `mushroom` | 6 cm to 30 cm | Real mushrooms are small; a fantasy glowcap may reach 0.3 m. |
| `log` | 25 cm to 70 cm | A fallen log or a stump. |
| `water` | 0 cm to 15 cm | Lily pads and floating plants. |
| `decor` | 5 cm to 200 cm | Anything else. |
| `building` | 250 cm to 350 cm | A creature-scale house or pavilion: 1.25 x a 2 m tile wide, never taller than a large tree. |
| `landmark` | 350 cm to 500 cm | The one tall feature of a habitat (pagoda, lighthouse, ruin): taller than a medium tree. |
<!-- bible:end world-scale-standard -->

Why metres, and not a scale factor on the creature: every system that touches distance (navigation, walking speed, hop
height, footprints, ripples, shadow extents, camera framing, weather) needs one answer to "how big is this?". A
metre has an answer anyone can check against the world; "1.2 × the design size" does not. The migration converted the
content once (ADR 0022): objects gained a metric `scale`, the creature `scale` came down, and the distances that were
tuned for the old size moved with it. Nothing is hidden behind a conversion at runtime.

## Creature size

The creature is measured, not declared: `measureCreature` (`src/render/scale.ts`) builds the real rig, poses it with
every animation clip, and takes the vertex-exact bounds of everything solid. The curl, the bud and the leaf are
permanent features, so they count (the body of Curlet is 52 cm tall; its curl brings it to about 85 cm at rest). The
night halo and the contact blob are flat helpers, not the body, and are excluded.

<!-- bible:begin creature-size-table -->
> Measured from the built rig by `measureCreature` (`src/render/scale.ts`): every clip sampled, every visible mesh counted vertex by vertex, the contact blob and the night halo excluded.

| Measure | Value | Limit |  |
|---|---|---|---|
| Standing or resting height (limit) | 90.2 cm | ≤ 100 cm | ok |
| Tallest of those poses | walk |  |  |
| Rest pose | 85 cm | ≤ 100 cm | ok |
| Highest point of any clip | 148.1 cm (startle) | ≤ 175 cm | ok |
| Body width / depth at rest | 60.9 cm / 68.4 cm | body.width × scale = 60.5 cm |  |
| Design size to metres | body.height 0.72 × scale 0.72 = 51.8 cm body | the curl, bud and leaf add the rest |  |
| Against the human | 52 % of 175 cm |  |  |

**Tallest pose of every clip**

| Clip | Height | Counts as |  |
|---|---|---|---|
| `startle` | 148.1 cm | action: reported | ok |
| `wake` | 135.2 cm | action: reported | ok |
| `hop` | 123.1 cm | action: reported | ok |
| `happy_bounce` | 114.5 cm | action: reported | ok |
| `wonder` | 114.2 cm | action: reported | ok |
| `curl_wiggle` | 110.7 cm | action: reported | ok |
| `hiccup` | 109.4 cm | action: reported | ok |
| `double_take` | 105.8 cm | action: reported | ok |
| `yawn` | 95 cm | action: reported | ok |
| `greet` | 94 cm | action: reported | ok |
| `sunset_gaze` | 94 cm | action: reported | ok |
| `play_bow` | 93 cm | action: reported | ok |
| `sneeze` | 92.8 cm | action: reported | ok |
| `walk` | 90.2 cm | standing or resting: limited | ok |
| `stargaze` | 89.6 cm | action: reported | ok |
| `observe` | 89.4 cm | standing or resting: limited | ok |
| `drink` | 88.9 cm | action: reported | ok |
| `tail_chase` | 87.2 cm | action: reported | ok |
| `dizzy` | 86 cm | action: reported | ok |
| `look_around` | 85.7 cm | action: reported | ok |
| `splash` | 85.6 cm | action: reported | ok |
| `giggle` | 85.4 cm | action: reported | ok |
| `idle` | 85 cm | standing or resting: limited | ok |
| `sniff` | 85 cm | action: reported | ok |
| `sit_rest` | 85 cm | standing or resting: limited | ok |
| `melt` | 85 cm | action: reported | ok |
| `soft_nod` | 85 cm | action: reported | ok |
| `rest` | 74.4 cm | standing or resting: limited | ok |
| `peek` | 69.2 cm | action: reported | ok |
| `sleep` | 67.9 cm | standing or resting: limited | ok |
<!-- bible:end creature-size-table -->

The limit applies to the poses a creature holds: idle, walking, resting, sleeping, observing. A leap, a startle or a
stretch is an action, so it is reported but not held to 100 cm; it still may not carry the creature above the human
reference (175 cm). **Rarity never changes size**: variants, finishes and placements carry no scale, the validator
refuses `sizeFollowsRarity: true`, and a test measures every variant.

A creature is kept readable at desktop-corner size by **framing, silhouette and colour, never by enlarging it**. A tall
curl with a glowing bud, a warm body colour against green, a clear outline, and a camera that follows the creature
closely (below) do that work.

## Objects

Every object category has a real-world height range, and every object's height is `height × scale` (design units times
metric scale). The validator checks the object, and every placement of it (a placement may stretch an object, but not
past the range by more than a quarter), and checks that trees stay visibly taller than the creature.

<!-- bible:begin object-scale-table -->
> Generated from `content/objects.json` (provisional, v1) and `content/standards.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

Heights in centimetres. The real height of an object is its design `height` times its metric `scale` (and times the placement scale, which the scene may set per slot).

| Object | Category | Design height (u) | Scale | Height (cm) | Category range (cm) | As placed (cm) |  |
|---|---|---|---|---|---|---|---|
| `hybrid_tree_v1` | tree | 3.6 | 1 | 360 | 300 to 700 | – | ok |
| `hybrid_tree_v2` | tree | 3.6 | 1 | 360 | 300 to 700 | – | ok |
| `hybrid_tree_v3` | tree | 3.4 | 1 | 340 | 300 to 700 | 313 | ok |
| `hybrid_tree_v4` | tree | 3.6 | 1 | 360 | 300 to 700 | – | ok |
| `hybrid_tree_cactus` | tree | 3.4 | 1 | 340 | 300 to 700 | – | ok |
| `hybrid_tree_coconut` | tree | 3.8 | 1 | 380 | 300 to 700 | – | ok |
| `hybrid_tree_dungeon` | tree | 3.5 | 1 | 350 | 300 to 700 | – | ok |
| `hybrid_tree_grape` | tree | 3.4 | 1 | 340 | 300 to 700 | – | ok |
| `hybrid_tree_hollow` | tree | 3.7 | 1 | 370 | 300 to 700 | – | ok |
| `hybrid_tree_mushroom` | tree | 3.4 | 1 | 340 | 300 to 700 | – | ok |
| `tree_round` | tree | 2.3 | 1.55 | 357 | 300 to 700 | – | ok |
| `tree_pine` | tree | 1.6 | 2.5 | 400 | 300 to 700 | – | ok |
| `bush_round` | bush | 0.45 | 1.6 | 72 | 50 to 160 | 54 to 68 | ok |
| `rock_cluster` | rock | 0.34 | 1.4 | 48 | 20 to 100 | 33 | ok |
| `mushroom_cluster` | mushroom | 0.26 | 0.7 | 18 | 6 to 30 | 11 | ok |
| `flower_patch` | flower | 0.27 | 1.4 | 38 | 15 to 150 | 21 to 30 | ok |
| `log_mossy` | log | 0.4 | 1.4 | 56 | 25 to 70 | 56 | ok |
| `stump` | log | 0.29 | 1.4 | 41 | 25 to 70 | – | ok |
| `reeds` | flower | 0.52 | 2.3 | 120 | 15 to 150 | 78 to 102 | ok |
| `lily_pads` | water | 0.06 | 1.5 | 9 | 0 to 15 | 9 | ok |
| `wooden_bridge` | decor | 0.44 | 1 | 44 | 5 to 200 | – | ok |
| `wooden_lantern` | decor | 0.74 | 1 | 74 | 5 to 200 | – | ok |
| `spring_waterfall` | rock | 0.9 | 1 | 90 | 20 to 100 | – | ok |
| `cozy_nest` | decor | 0.91 | 1.68 | 153 | 5 to 200 | – | ok |
| `mushroom_pastel_cluster` | mushroom | 0.3 | 1 | 30 | 6 to 30 | – | ok |
| `dream_flower_cluster` | flower | 0.47 | 1 | 47 | 15 to 150 | – | ok |
| `moonbell_sprout` | flower | 0.23 | 1 | 23 | 15 to 150 | – | ok |
| `lavender_berry_bush` | flower | 0.29 | 1 | 29 | 15 to 150 | – | ok |
| `stepping_stones` | decor | 0.05 | 1 | 5 | 5 to 200 | – | ok |
| `whisperwood_pine` | tree | 3.6 | 1 | 360 | 300 to 700 | – | ok |
| `hybrid_tree_birch` | tree | 3.35 | 1 | 335 | 300 to 700 | – | ok |
| `hybrid_tree_acacia` | tree | 3.5 | 1 | 350 | 300 to 700 | – | ok |
| `hybrid_tree_banyan` | tree | 3.8 | 1 | 380 | 300 to 700 | – | ok |
| `hybrid_tree_ginkgo` | tree | 3.4 | 1 | 340 | 300 to 700 | – | ok |
| `hybrid_tree_joshua` | tree | 3.3 | 1 | 330 | 300 to 700 | – | ok |
| `sakura_retreat_tree` | tree | 3.4 | 1 | 340 | 300 to 700 | – | ok |
| `bamboo_spring` | decor | 1.35 | 1 | 135 | 5 to 200 | – | ok |
| `bamboo_cluster` | bush | 1.64 | 0.95 | 156 | 50 to 160 | – | ok |
| `sakura_pavilion` | decor | 1.77 | 1.12 | 198 | 5 to 200 | – | ok |
| `stone_lantern` | decor | 1.05 | 1 | 105 | 5 to 200 | – | ok |
| `vermilion_bridge` | decor | 0.44 | 1 | 44 | 5 to 200 | – | ok |
| `zen_sand_garden` | decor | 0.62 | 1 | 62 | 5 to 200 | – | ok |
| `koi_pond_life` | water | 0.1 | 1 | 10 | 0 to 15 | – | ok |
| `cozy_tea_hut` | decor | 1.18 | 1.32 | 156 | 5 to 200 | – | ok |
| `sakura_blossom_cluster` | flower | 0.34 | 1 | 34 | 15 to 150 | – | ok |
| `sakura_moss_mound` | flower | 0.28 | 1 | 28 | 15 to 150 | – | ok |
| `sakura_garden_rocks` | decor | 0.32 | 1 | 32 | 5 to 200 | – | ok |
| `sakura_ornamental_tree` | decor | 1.16 | 1 | 116 | 5 to 200 | – | ok |
| `hybrid_tree_crystal` | tree | 3.5 | 1 | 350 | 300 to 700 | – | ok |
| `hybrid_tree_frozen` | tree | 3.7 | 1 | 370 | 300 to 700 | – | ok |
| `hybrid_tree_molten` | tree | 3.5 | 1 | 350 | 300 to 700 | – | ok |
| `hybrid_tree_streampunk` | tree | 3.4 | 1 | 340 | 300 to 700 | – | ok |
| `hybrid_tree_tropiary` | tree | 3.8 | 1 | 380 | 300 to 700 | – | ok |
| `autumn_maple_tree` | tree | 3.6 | 1 | 360 | 300 to 700 | – | ok |
| `autumn_golden_tree` | tree | 3.6 | 1 | 360 | 300 to 700 | – | ok |
| `woodland_waterfall` | decor | 1.3 | 1 | 130 | 5 to 200 | – | ok |
| `woodland_bridge` | decor | 0.44 | 1 | 44 | 5 to 200 | – | ok |
| `hollow_log_retreat` | decor | 0.98 | 1.55 | 152 | 5 to 200 | – | ok |
| `lantern_post` | decor | 1.1 | 1 | 110 | 5 to 200 | – | ok |
| `pumpkin_patch` | decor | 0.45 | 1 | 45 | 5 to 200 | – | ok |
| `rustic_fence` | decor | 0.32 | 1 | 32 | 5 to 200 | – | ok |
| `tree_stump` | decor | 0.37 | 1 | 37 | 5 to 200 | – | ok |
| `fallen_branch` | decor | 0.24 | 1 | 24 | 5 to 200 | – | ok |
| `woodland_mushrooms` | decor | 0.32 | 1 | 32 | 5 to 200 | – | ok |
| `acorn_forage` | decor | 0.24 | 1 | 24 | 5 to 200 | – | ok |
| `autumn_rocks` | decor | 0.29 | 1 | 29 | 5 to 200 | – | ok |
| `autumn_bush` | bush | 0.58 | 1 | 58 | 50 to 160 | – | ok |
| `autumn_leaf_pile` | decor | 0.06 | 1 | 6 | 5 to 200 | – | ok |
| `cattail_reeds` | bush | 0.62 | 1 | 62 | 50 to 160 | – | ok |
| `lagoon_coral_branch` | decor | 0.3 | 1 | 30 | 5 to 200 | – | ok |
| `lagoon_coral_fan` | decor | 0.44 | 1 | 44 | 5 to 200 | – | ok |
| `lagoon_coral_brain` | decor | 0.22 | 1 | 22 | 5 to 200 | – | ok |
| `lagoon_seagrass` | flower | 0.44 | 1 | 44 | 15 to 150 | – | ok |
| `lagoon_shell_scatter` | decor | 0.16 | 1 | 16 | 5 to 200 | – | ok |
| `lagoon_starfish` | decor | 0.09 | 1 | 9 | 5 to 200 | – | ok |
| `lagoon_driftwood` | decor | 0.205 | 1 | 21 | 5 to 200 | – | ok |
| `lagoon_coastal_rocks` | rock | 0.41 | 1 | 41 | 20 to 100 | – | ok |
| `lagoon_sea_arch` | decor | 1.02 | 1 | 102 | 5 to 200 | – | ok |
| `lagoon_pier` | decor | 0.29 | 1 | 29 | 5 to 200 | – | ok |
| `lagoon_seashell_retreat` | decor | 1 | 1.52 | 152 | 5 to 200 | – | ok |
| `frost_snow_mound` | decor | 0.27 | 1 | 27 | 5 to 200 | – | ok |
| `frost_snow_pavers` | decor | 0.065 | 1 | 7 | 5 to 200 | – | ok |
| `frost_snowcap_rocks` | rock | 0.364 | 1 | 36 | 20 to 100 | – | ok |
| `frost_berry_tuft` | flower | 0.2 | 1 | 20 | 15 to 150 | – | ok |
| `frost_crystal_cluster` | decor | 0.476 | 1 | 48 | 5 to 200 | – | ok |
| `frost_wooden_sled` | decor | 0.188 | 1 | 19 | 5 to 200 | – | ok |
| `frost_bench` | decor | 0.395 | 1 | 40 | 5 to 200 | – | ok |
| `frost_hearth_base` | decor | 0.148 | 1 | 15 | 5 to 200 | – | ok |
| `frost_lantern_post` | decor | 0.76 | 1 | 76 | 5 to 200 | – | ok |
| `frost_plaza_gateway` | decor | 0.815 | 1 | 82 | 5 to 200 | – | ok |
| `frost_crystal_cliff` | decor | 1.118 | 1 | 112 | 5 to 200 | – | ok |
| `frost_alpine_cottage` | decor | 1.165 | 1 | 117 | 5 to 200 | – | ok |
| `frost_igloo_retreat` | decor | 0.888 | 1 | 89 | 5 to 200 | – | ok |
| `frost_alpine_pine` | tree | 3.6 | 1 | 360 | 300 to 700 | – | ok |
| `sun_sun_mosaic` | decor | 0.105 | 1 | 11 | 5 to 200 | – | ok |
| `sun_sun_pavers` | decor | 0.058 | 1 | 6 | 5 to 200 | – | ok |
| `sun_sandstone_column` | decor | 0.606 | 1 | 61 | 5 to 200 | – | ok |
| `sun_desert_bloom` | flower | 0.286 | 1 | 29 | 15 to 150 | – | ok |
| `sun_succulent_rosette` | flower | 0.288 | 1 | 29 | 15 to 150 | – | ok |
| `sun_cactus_round` | flower | 0.34 | 1 | 34 | 15 to 150 | – | ok |
| `sun_saguaro_small` | flower | 0.461 | 1 | 46 | 15 to 150 | – | ok |
| `sun_oasis_reeds` | flower | 0.397 | 1 | 40 | 15 to 150 | – | ok |
| `sun_sandstone_rocks` | rock | 0.309 | 1 | 31 | 20 to 100 | – | ok |
| `sun_archaeology_fragments` | decor | 0.3 | 1 | 30 | 5 to 200 | – | ok |
| `sun_dune_large` | decor | 0.323 | 1 | 32 | 5 to 200 | – | ok |
| `sun_sandstone_canyon` | decor | 0.938 | 1 | 94 | 5 to 200 | – | ok |
| `sun_fossil_skeleton` | decor | 0.374 | 1 | 37 | 5 to 200 | – | ok |
| `sun_sun_temple` | decor | 0.997 | 1.9 | 189 | 5 to 200 | – | ok |
| `sun_nomad_retreat` | decor | 0.97 | 1.9 | 184 | 5 to 200 | – | ok |
| `sun_saguaro` | tree | 3.4 | 1 | 340 | 300 to 700 | – | ok |
| `barley_mill` | decor | 1.8 | 1 | 180 | 5 to 200 | – | ok |
| `orbit_dial` | decor | 1.43 | 1 | 143 | 5 to 200 | – | ok |
| `aurora_keep` | decor | 2 | 1 | 200 | 5 to 200 | – | ok |
| `garland_arch` | decor | 1.56 | 1 | 156 | 5 to 200 | – | ok |
| `palm_house` | decor | 1.67 | 1 | 167 | 5 to 200 | – | ok |
<!-- bible:end object-scale-table -->

Slot positions, footprints, anchors and particles of an object all scale with it, because the metric scale is folded into
the placement scale (`resolveSlots`) that every consumer already reads. A footprint is the real size of the solid part:
the trunk of a tree, not its crown.

## Composition: the camera does the work

The diorama is 6 m across and the creature is under 1 m tall, so the whole diorama in a 460 × 430 desktop window shows a
creature 34 px tall. The desktop therefore starts on a **follow framing**: the camera stays close to the creature
(85 px tall in that window, curl included) and the world scrolls past it, and a double click cycles to the wider
framings. The
framings, their zoom and their follow strength are content:

<!-- bible:begin framing-table -->
> Generated from `content/environment.json` (provisional, v1) and `content/desktop.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Framing | Zoom (× the distance that fits the diorama) | Follow (0 = fixed, 1 = on the creature) | Used as |
|---|---|---|---|
| `diorama` | 1 | 0 | desktop default (zoom 1) |
| `cozy` | 2 | 0.6 |  |
| `creature` | 3.2 | 0.9 |  |

The desktop zoom range is [0.6, 6]; its camera revision is 4 (a framing saved under an older revision is dropped once).
<!-- bible:end framing-table -->

**Behind foliage: the creature-focus cutaway.** A creature under 1 m tall among trees 3 to 4 m tall is hidden by a crown
whenever it walks behind one: from the default camera angle about a quarter of the walkable cells (102 of 393, tested
against the crowns' bounding spheres) put a crown between the lens and the creature. Making the creature larger is
ruled out, so the shared world shader cuts a dithered, soft-edged hole in the **crown materials only**, around the line of
sight to the creature, and fades it in over the last few decimetres in front of the creature so nothing next to it
pops. Shadows, collisions and the AO pass still see the whole crown. The hole is the same in the Studio and the desktop
window (it is part of the shared world shader) and its size is validated against the measured creature: the clear core must
cover at least half of its height.

<!-- bible:begin cutaway-settings -->
> Generated from `content/environment.json` (provisional, v1) and `content/materials.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Setting | Value | Meaning |
|---|---|---|
| Enabled | yes | Switch off to see every crown whole (the Cutaway chip in the Studio toolbar does the same for the session) |
| Hole radius | 85 cm | Around the line of sight from the camera to the creature |
| Softness | 0.45 | The outer 45 % of the radius is dithered; the clear core is 47 cm |
| Fade-in distance | 80 cm | Foliage this far in front of the creature or nearer fades in, so nothing next to the creature pops |
| Backing radius | 40 cm | Always cut: the creature itself is behind it. Further out the hole opens only where the view ray still ends on the tile footprint, so it never shows the backdrop (or the desktop) except in a thin ring around the creature at the very edge |
| Materials that are cut | `leaf_moonbell_petal`, `leaf_moonbell_glow`, `leaf_a`, `leaf_b`, `leaf_c`, `leaf_autumn_a`, `leaf_autumn_b`, `leaf_autumn_c`, `leaf_sakura_a`, `leaf_sakura_b`, `leaf_sakura_c`, `pine_a`, `pine_b` | Crowns only: bark, ground, props and the creature are never cut |
<!-- bible:end cutaway-settings -->

The camera fits the **real extent of every prop** (a tree is 3 to 4 m tall), so the whole-diorama framing still shows
every crown. Perspective never hides a wrong size: the lens is long (fov 24°), so the framings differ in distance and not in
proportion, and every distance in the world is the same metre in every framing.

## Movement is metric too

Navigation runs on 0.25 m cells, so a creature 0.6 m wide can pass between props, and a solid blocks a cell only when the
cell centre is within its footprint plus the clearance. A pocket smaller than one surface cell is sealed, so nothing
spawns or paths into a dead end. Walking speed, the contact radius, the distances in the behaviours (how near to a
butterfly, a leaf, the player) and the sizes of the emotes and the grass push were all brought down with the creature.

## How to check

- **Studio**: the **Scale** chip in the viewport toolbar turns on Scale Reference Mode: a 1 m ground grid, a metric
  ruler with the creature limit marked, the 175 cm human beside the creature, bounding dimensions in centimetres (the
  creature live, the selected object). The **World scale** card (Scene & Tiles and Creature workspaces) states the
  measured height against the limit, lines every object up beside the human with its category range, and lists every
  problem. None of it is drawn in the desktop window or in a clean capture.
- **CLI**: `npm run validate` measures the creature and fails the run if it is over the limit.
- **Tests**: `tests/scale.test.ts` measures the built rig, the human, every object and every placement.

## World Scale & Proportion Standard

Placement is measured in metres, not by eye (ADR 0044). `scaleReport` gives, for a placement, the measured size, the
canonical size, the instance multiplier, the category target and the creature reference. The target ranges are
`standards.spatial.scaleTargets`; each was reconciled against `standards.scale.categories`, the 2 m tile and the
1 m creature before adoption:

| Category | Brief range | Adopted | Reason |
|---|---|---|---|
| Small decoration | 0.1-0.4 m | 0.15-0.4 m | floor raised so groundcover shows at the camera angle |
| Bush | 0.3-0.8 m | 0.5-0.8 m | `categories.bush` is 0.5-1.6 m |
| Creature shelter | 1.5-2.2 m | 1.5-2.0 m (hard) | the creature fits (1 m x 1.5); a tile is 2 m |
| Standard building | 2.5-3.5 m | 2.5-3.5 m | new `categories.building` |
| Landmark | 3.5-5.0 m | 3.5-5.0 m | new `categories.landmark` |
| Small tree | 1.5-2.5 m | rejected | conflicts with `categories.tree` 3-7 m and `treeToCreatureMin` 3 |
| Medium / large tree | 2.5-3.5 / 3.5-5.0 m | 3.0-3.5 / 3.5-5.0 m | inside `categories.tree` |

Entrances, interiors and bridge decks are checked against the creature (width with navigation clearance, interior
height 1.5x). The Studio Scale Inspector shows the same report. Scale exceedances that remain outside a provisional
hard target are reported as information for owner review; hard placement violations fail the mandatory
[Spatial Integrity Quality Gate](14-production-toolchain.md#mandatory-habitat-spatial-integrity-quality-gate).
Corrected habitat layouts from the 2026-12-16 audit are provisional review candidates, not approved art.

## Rules for every agent

For creature comparisons, use the core body volume standard in [chapter 05](05-creature-identity-behavior.md).
Appendages contribute to the standing-height limit and remain visible in the metric review. Collision capsules
and navigation clearance follow the rendered scale. Variant rarity never changes it.

1. Never make a creature larger or smaller to fix a composition problem. Move the camera, change the framing, change the
   colour or the silhouette. Size is `creature.scale`, one number, and the validator holds it to 100 cm.
2. Never give a variant, a finish, a rarity or a placement a scale for a creature.
3. A new object states its category and a metric `scale`; the validator holds it to the real-world range of its category.
4. A distance in code is a content number in metres, or it is derived from one. A hard-coded size in a renderer is a bug.
5. A new asset from Blender is exported in metres (1 unit = 1 m, origin at the ground contact) and passes the same checks.
