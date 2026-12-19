# 04 · Modular Tile and Object

The shared [content registry](../docs/production/CONTENT_REGISTRY.md) identifies the registered scenes and
section files. The generated [habitat catalog](../docs/production/HABITAT_CATALOG.md) and
[asset registry](../docs/production/ASSET_REGISTRY.md) record active and parked assignments.

Tiles and objects are the building blocks of every diorama. The standard exists so that **any tile can sit next to
any compatible tile, in any rotation, and the creature can walk across the seam**, and so that cosmetic variants
can be swapped without breaking placement or navigation.

## Conventions

- **World axes:** +X east, +Z south, +Y up. Tile `(x, z)` has its centre at `(x·size, level·levelHeight, z·size)`.
- **Cells:** a tile's surface is a square grid of cells. Column `c` runs west to east, row `r` north to south, and
  `cells[r][c]` is a one-character surface code.
- **Rotation:** `rot` counts quarter turns **clockwise seen from above** (north becomes east). In three.js that is
  `rotation.y = −rot·π/2`. Slot `rot` values are three.js degrees (counter-clockwise), added to the tile rotation.
- **Edges are read clockwise** around the tile (N: west to east, E: north to south, S: east to west, W: south to
  north). Two facing edges run in opposite directions, so compare `a[i]` with `b[n−1−i]`.
- **Origin and anchors:** a tile's origin is its centre at its level height, so rotating a tile spins it in place.
  A slot's fill `offset` is a tile-local `[x, z]` added to the slot anchor *before* the tile rotation, so an
  offset rotates with the tile.

## Composing for the gameplay view

The locked three-quarter view is the first reading of a habitat. Compare the current placement with the
last integrated revision and earlier authored views. Keep successful tree trunks, roots, branches, hollow
openings and decorative details visible. Preserve correctly placed assets.

Choose each building or shelter angle from its own facade, entrance and accessible approach. Keep
sculptures and decorations legible while leaving creatures, neighboring tiles and walking space visible.
Avoid category-wide rotations. Change only the slots that improve the view and pass the connection checks.

Waterfalls and lava falls pour along their authored local +Z direction into their receiving channels or
pools. Span channels with bridge decks and preserve paths, building approaches and interactive access.
Reject changes that obscure important features, break a connection or reduce visual quality.

Use matched gameplay-camera captures for each habitat and check shared navigation, spatial clearance and
representative creature routes. Lab Studio shows the recorded baseline beside the live shared world and
retains the interactive preview. Tile-local rotations and offsets travel with freely moved tiles. Existing
gardens retain their saved tile positions and choices.

The [matched gameplay views](../reports/production/habitat-facades/index.html) and
[asset record](../reports/production/habitat-facades/selection.json) document the review. The art direction
remains provisional pending human review. See [ADR 0083](decisions/0083-targeted-camera-orientation.md).

<!-- bible:begin tile-standard -->
> Generated from `content/standards.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Setting | Value | Meaning |
|---|---|---|
| `tile.size` | 2 | Tile footprint edge length (u) |
| `tile.cellsPerSide` | 4 | Navigation/surface cells per tile edge |
| `tile.levelHeight` | 0.25 | Height of one elevation level (u) |
| `tile.minLevel` | 0 |  |
| `tile.maxLevel` | 2 |  |
| `tile.maxStepLevels` | 1 | Max level difference a creature can hop across |
| `tile.baseDepth` | 0.56 | Depth of the slab below level 0 (u) |
| `tile.gap` | 0.05 | Visible seam between neighbouring tiles (u) |
| `tile.capThickness` | 0.15 |  |
| `tile.capBevel` | 0.055 |  |
| `tile.cornerRadius` | 0.2 |  |
| `tile.bodyInset` | 0.03 |  |
| `tile.bodyRadius` | 0.1 |  |
| `tile.waterDepth` | 0.075 | Water surface below the cap top (u) |
| `tile.waterBank` | 0.2 | How far the pond opening grows past its water cells (u) |
| `tile.navSubdivision` | 2 | Navigation cells per surface cell, per axis. The surface grid stays cellsPerSide x cellsPerSide; paths and blocking run on this finer grid, so a creature smaller than a surface cell can pass between props |
| `tile.navClearance` | 0.2 | Extra radius (m) added around a solid footprint when it blocks navigation cells: how close a creature centre may come to a solid |
| `tile.physicalClearance` | 0.03 | Navigation blocking margin (m) beyond the creature capsule radius (M04). The one active clearance knob; old files without it keep their former navClearance, read as a conservative total blocking radius |

**Object slots** (tile-local x, z in u; origin at the tile centre)

| Slot | Position |
|---|---|
| `nw` | [-0.55, -0.55] |
| `n` | [0, -0.6] |
| `ne` | [0.55, -0.55] |
| `w` | [-0.6, 0] |
| `c` | [0, 0] |
| `e` | [0.6, 0] |
| `sw` | [-0.55, 0.55] |
| `s` | [0, 0.6] |
| `se` | [0.55, 0.55] |
<!-- bible:end tile-standard -->

## Surfaces and edge rules

A cell code names a surface (grass, path, water…). Two cells may face each other across a tile edge only if their
pair is in the compatibility list below, and only solid-ground surfaces may meet at an edge. Water cells form a
single rectangle that never touches the tile border, so a pond is always enclosed by a bank inside its tile and
can be rotated or moved like any other tile. Navigation is derived from the same cells (walkable surfaces and
their cost), so a seam that matches visually is also continuous for the creature.

<!-- bible:begin surfaces -->
> Generated from `content/tiles.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Code | Id | Label | Walkable | Ground | Cost | Scatter per cell |
|---|---|---|---|---|---|---|
| `g` | grass | Grass | yes | yes | 1 | grass 1, flowers 1, pebbles 0.35 |
| `p` | path | Stone path | yes | yes | 0.75 | grass 0.2, flowers 0, pebbles 0.5 |
| `s` | shore | Pond bank | yes | yes | 1.25 | grass 0.45, flowers 0.25, pebbles 0.9 |
| `w` | water | Water | no | no | 0 | grass 0, flowers 0, pebbles 0 |
| `a` | sand | Beach sand | yes | yes | 1 | grass 0, flowers 0, pebbles 0 |
| `n` | snow | Soft packed snow | yes | yes | 1.03 | grass 0, flowers 0, pebbles 0 |
| `d` | desert_sand | Sun-warmed dune sand | yes | yes | 1.02 | grass 0, flowers 0, pebbles 0 |
| `l` | lava | Lava | no | no | 0 | grass 0, flowers 0, pebbles 0 |

**Cell codes allowed to face each other across a tile edge:** `g` ↔ `g`, `g` ↔ `s`, `s` ↔ `s`, `p` ↔ `p`, `w` ↔ `w`, `a` ↔ `a`, `a` ↔ `w`, `n` ↔ `n`, `n` ↔ `w`, `d` ↔ `d`, `d` ↔ `w`, `l` ↔ `l`
<!-- bible:end surfaces -->

## Tile types

Every tile type must pass the standard in all four rotations (the validator rotates each one and re-checks). Tile
types are cosmetic *and* functional: their cells decide where the creature can walk, where water is, where the
path stones go.

<!-- bible:begin tile-types -->
> Generated from `content/tiles.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

Cells are listed north to south, rows separated by `/`; edges are read clockwise (N, E, S, W).

| Type | Label | Cells | Edges N E S W | Tags | Cap / body material | Status |
|---|---|---|---|---|---|---|
| `meadow` | Meadow | `gggg/gggg/gggg/gggg` | gggg gggg gggg gggg | forest, ground | grass_cap / soil |  |
| `path_straight` | Path, straight | `gppg/gppg/gppg/gppg` | gppg gggg gppg gggg | forest, path | grass_cap / soil |  |
| `path_end` | Path, end | `gppg/gppg/gggg/gggg` | gppg gggg gggg gggg | forest, path | grass_cap / soil |  |
| `path_corner` | Path, corner | `gppg/gppp/gppp/gggg` | gppg gppg gggg gggg | forest, path | grass_cap / soil |  |
| `path_tee` | Path, tee | `gppg/gppp/gppp/gppg` | gppg gppg gppg gggg | forest, path | grass_cap / soil |  |
| `pond` | Pond | `gssg/swws/swws/gssg` | gssg gssg gssg gssg | forest, water | grass_cap / soil |  |
| `spring_source` | Spring source | `gggg/swws/swws/swws` | gggg gsss swws sssg | forest, moonbell, water | grass_cap / soil |  |
| `stream_straight` | Stream, straight | `swws/swws/swws/swws` | swws ssss swws ssss | forest, moonbell, water | grass_cap / soil |  |
| `pond_inlet` | Pond, inlet | `swws/swws/swws/gssg` | swws sssg gssg gsss | forest, moonbell, water | grass_cap / soil |  |
| `palm_cape` | Palm Cape | `aaaa/aaaa/aaaa/aaaa` | aaaa aaaa aaaa aaaa | coral-lagoon, coast, ground, sand | lagoon_sand_cap / lagoon_sandstone |  |
| `tidal_cove` | Tidal Cove | `aaaa/awwa/awwa/aaaa` | aaaa aaaa aaaa aaaa | coral-lagoon, coast, water, tidal-pool | lagoon_sand_cap / lagoon_sandstone |  |
| `sea_arch_shoal` | Sea Arch Shoal | `aaaa/awwa/awwa/aaaa` | aaaa aaaa aaaa aaaa | coral-lagoon, coast, water, arch, tidepool | lagoon_sand_cap / lagoon_sandstone |  |
| `shell_beach` | Shell Beach | `aaaa/aaaa/aaaa/aaaa` | aaaa aaaa aaaa aaaa | coral-lagoon, coast, ground, sand, beach | lagoon_sand_cap / lagoon_sandstone |  |
| `coral_lagoon` | Coral Lagoon | `awwa/awwa/awwa/aaaa` | awwa aaaa aaaa aaaa | coral-lagoon, coast, water, lagoon, open-basin | lagoon_sand_cap / lagoon_sandstone |  |
| `coastal_pier` | Coastal Pier | `awwa/awwa/awwa/aaaa` | awwa aaaa aaaa aaaa | coral-lagoon, coast, water, lagoon, pier | lagoon_sand_cap / lagoon_sandstone |  |
| `sunlit_sandbar` | Sunlit Sandbar | `aaaa/aaaa/aaaa/aaaa` | aaaa aaaa aaaa aaaa | coral-lagoon, coast, ground, sand, sandbar | lagoon_sand_cap / lagoon_sandstone |  |
| `coral_garden` | Coral Garden | `aaaa/awwa/awwa/aaaa` | aaaa aaaa aaaa aaaa | coral-lagoon, coast, water, tidal-pool, coral | lagoon_sand_cap / lagoon_sandstone |  |
| `seashell_retreat` | Seashell Retreat | `aaaa/aaaa/aaaa/aaaa` | aaaa aaaa aaaa aaaa | coral-lagoon, coast, ground, sand, retreat | lagoon_sand_cap / lagoon_sandstone |  |
| `frost_grove` | Frost Grove | `nnnn/nnnn/nnnn/nnnn` | nnnn nnnn nnnn nnnn | frostveil, alpine, snow, ground, grove | frost_snow_cap / frost_slate |  |
| `crystal_cliff` | Crystal Cliff | `nnnn/nnnn/nnnn/nnnn` | nnnn nnnn nnnn nnnn | frostveil, alpine, snow, cliff, crystal, raised | frost_snow_cap / frost_slate |  |
| `frozen_willow` | Frozen Willow | `nnnn/nnnn/nnnn/nnnn` | nnnn nnnn nnnn nnnn | frostveil, alpine, snow, willow, raised | frost_snow_cap / frost_slate |  |
| `alpine_cottage` | Alpine Cottage | `nnnn/nnnn/nnnn/nnnn` | nnnn nnnn nnnn nnnn | frostveil, alpine, snow, cottage, village | frost_snow_cap / frost_slate |  |
| `snow_plaza` | Snow Plaza | `nnnn/nnnn/nnnn/nnnn` | nnnn nnnn nnnn nnnn | frostveil, alpine, snow, plaza, village, ground | frost_snow_cap / frost_slate |  |
| `snowy_slope` | Snowy Slope | `nnnn/nnnn/nnnn/nnnn` | nnnn nnnn nnnn nnnn | frostveil, alpine, snow, slope, sled, raised | frost_snow_cap / frost_slate |  |
| `frost_lake` | Frost Lake | `nnnn/nwwn/nwwn/nnnn` | nnnn nnnn nnnn nnnn | frostveil, alpine, snow, water, frozen-lake | frost_snow_cap / frost_slate |  |
| `warm_hearth` | Warm Hearth | `nnnn/nnnn/nnnn/nnnn` | nnnn nnnn nnnn nnnn | frostveil, alpine, snow, hearth, village, rest | frost_snow_cap / frost_slate |  |
| `igloo_retreat` | Igloo Retreat | `nnnn/nnnn/nnnn/nnnn` | nnnn nnnn nnnn nnnn | frostveil, alpine, snow, igloo, shelter | frost_snow_cap / frost_slate |  |
| `sunbloom_grove` | Sunbloom Grove | `dddd/dddd/dddd/dddd` | dddd dddd dddd dddd | sunbloom, desert, sand | sun_sand_cap / sun_sandstone_body |  |
| `sandstone_canyon` | Sandstone Canyon | `dddd/dddd/dddd/dddd` | dddd dddd dddd dddd | sunbloom, desert, sand, raised | sun_sand_cap / sun_sandstone_body |  |
| `sun_temple` | Sun Temple | `dddd/dddd/dddd/dddd` | dddd dddd dddd dddd | sunbloom, desert, sand, raised | sun_sand_cap / sun_sandstone_body |  |
| `golden_dunes` | Golden Dunes | `dddd/dddd/dddd/dddd` | dddd dddd dddd dddd | sunbloom, desert, sand, raised | sun_sand_cap / sun_sandstone_body |  |
| `sun_plaza` | Sun Plaza | `dddd/dddd/dddd/dddd` | dddd dddd dddd dddd | sunbloom, desert, sand | sun_sand_cap / sun_sandstone_body |  |
| `hidden_oasis` | Hidden Oasis | `dddd/dwwd/dwwd/dddd` | dddd dddd dddd dddd | sunbloom, desert, sand, water, oasis | sun_sand_cap / sun_sandstone_body |  |
| `succulent_garden` | Succulent Garden | `dddd/dddd/dddd/dddd` | dddd dddd dddd dddd | sunbloom, desert, sand | sun_sand_cap / sun_sandstone_body |  |
| `fossil_excavation` | Fossil Excavation | `dddd/dddd/dddd/dddd` | dddd dddd dddd dddd | sunbloom, desert, sand | sun_sand_cap / sun_sandstone_body |  |
| `nomad_retreat` | Nomad Retreat | `dddd/dddd/dddd/dddd` | dddd dddd dddd dddd | sunbloom, desert, sand | sun_sand_cap / sun_sandstone_body |  |
| `lava_pool` | Lava Pool | `gssg/slls/slls/gssg` | gssg gssg gssg gssg | lava, hazard | grass_cap / soil |  |
<!-- bible:end tile-types -->

### Adding a tile type

1. Draw its cells (rows north to south) in the Studio's Scene & Tiles workspace or `tiles.json`.
2. Keep to the compatible surface pairs; give it cap and body materials.
3. Check all four rotations against each neighbour you intend: the Studio's **Seams** overlay marks every broken
   edge, and `npm run validate` fails on them.
4. Place it, rotate it, rearrange it, and confirm **Nav** still shows one connected walkable area.

## Objects

An object is a set of rounded parts, a footprint, an optional collider, optional anchors and optional variants.

- **Footprint** describes occupied space for placement and ground dressing. An explicit **collider** governs physical
  blocking and navigation. Objects without one retain the legacy footprint rule. See [Physical World](15-physical-world.md).
  Soft dressing and explicit `none` colliders do not block movement.
- **Anchors** are named points with a facing and tags (`perch`, `rest`, `observe`, `lily`…). The behaviour system
  finds points of interest through anchor tags, so an anchor is how an object becomes "somewhere the creature goes".
- **Slots** are named positions on a tile; a scene fills a slot with an object, a variant, a rotation, a scale and
  a fine offset.
- **Variants are cosmetic.** A variant may change materials, particles and add decor parts; it may never change
  the collider, footprint, anchors or navigation. This is **enforced**: `npm run validate` swaps every placed object
  through each of its variants and fails if the walkable grid, the POIs or any anchor moves. The Studio's Variant
  swap test runs the same check. An object variant's capsule rarity is optional: if absent, it is unassigned and is
  never rolled or priced. Capsule eligibility and price come from explicit collection reward entries, not from
  descriptive `habitatThemes`.

<!-- bible:begin objects-table -->
> Generated from `content/objects.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

The default variant is bold.

| Object | Category | Footprint | Height | Anchors | Variants | Status |
|---|---|---|---|---|---|---|
| `hybrid_tree_v1` | tree | r 0.25, blocks | 3.6 | rest_front, rest_back, perch | **green** |  |
| `hybrid_tree_v2` | tree | r 0.25, blocks | 3.6 | rest_front, rest_back, perch | **green** |  |
| `hybrid_tree_v3` | tree | r 0.9, blocks | 3.4 | perch | **green** |  |
| `hybrid_tree_v4` | tree | r 0.25, blocks | 3.6 | rest_front, rest_back, perch | **green** |  |
| `hybrid_tree_cactus` | tree | r 0.578, blocks | 3.4 | leaf-fall_0, rain-drip_0, snow-cap_0, insect-perch_0, creature-shelter_0 | **original** | provisional |
| `hybrid_tree_coconut` | tree | r 2.131, blocks | 3.8 | leaf-fall_0, rain-drip_0, snow-cap_0, insect-perch_0, creature-shelter_0 | **original** | provisional |
| `hybrid_tree_dungeon` | tree | r 0.79, blocks | 3.5 | leaf-fall_0, rain-drip_0, snow-cap_0, insect-perch_0, creature-shelter_0 | **original** | provisional |
| `hybrid_tree_grape` | tree | r 1.924, blocks | 3.4 | leaf-fall_0, rain-drip_0, snow-cap_0, insect-perch_0, creature-shelter_0 | **original** | provisional |
| `hybrid_tree_hollow` | tree | r 0.84, blocks | 3.7 | leaf-fall_0, rain-drip_0, snow-cap_0, insect-perch_0, creature-shelter_0 | **original** | provisional |
| `hybrid_tree_mushroom` | tree | r 1.698, blocks | 3.4 | leaf-fall_0, rain-drip_0, snow-cap_0, insect-perch_0, creature-shelter_0 | **original** | provisional |
| `tree_round` | tree | r 0.13, blocks | 2.3 | rest_front, rest_back, perch | **green**, autumn, sakura |  |
| `tree_pine` | tree | r 0.08, blocks | 1.6 | perch | **green** |  |
| `bush_round` | bush | r 0.25, blocks | 0.45 | observe | **green**, berry, blossom |  |
| `rock_cluster` | rock | r 0.25, blocks | 0.34 | observe, perch | plain, **mossy** |  |
| `mushroom_cluster` | mushroom | r 0.14 | 0.26 | observe | **coral**, glowcap |  |
| `flower_patch` | flower | r 0.16 | 0.27 | observe | **pink**, white, yellow, lilac |  |
| `log_mossy` | log | r 0.3, blocks | 0.4 | rest_front, perch | **oak** |  |
| `stump` | log | r 0.2, blocks | 0.29 | observe, perch | **oak** |  |
| `reeds` | flower | r 0.08 | 0.52 |  | **green** |  |
| `lily_pads` | water | r 0.2 | 0.06 | lily | **pink** |  |
| `wooden_bridge` | decor | r 0.12 | 0.44 |  | **oak** | provisional |
| `wooden_lantern` | decor | r 0.09, blocks | 0.74 | observe | **warm** | provisional |
| `spring_waterfall` | rock | r 0.56, blocks | 0.9 | perch | **mossy** | provisional |
| `cozy_nest` | decor | r 0.46, blocks | 0.91 | rest, observe | **ivory** | provisional |
| `mushroom_pastel_cluster` | mushroom | r 0.22 | 0.3 | observe | **lavender** | provisional |
| `dream_flower_cluster` | flower | r 0.22 | 0.47 | observe | **starlight** | provisional |
| `moonbell_sprout` | flower | r 0.12 | 0.23 |  | **lavender** | provisional |
| `lavender_berry_bush` | flower | r 0.18 | 0.29 |  | **lavender** | provisional |
| `stepping_stones` | decor | r 0.3 | 0.05 |  | **cream** | provisional |
| `whisperwood_pine` | tree | r 0.25, blocks | 3.6 | rest_front, perch | **green** | provisional |
| `hybrid_tree_birch` | tree | r 0.24, blocks | 3.35 | leaf-fall_0, rain-drip_0, snow-cap_0, insect-perch_0, creature-shelter_0, rest_front, perch | **original** | provisional |
| `hybrid_tree_acacia` | tree | r 0.54, blocks | 3.5 | leaf-fall_0, rain-drip_0, snow-cap_0, insect-perch_0, creature-shelter_0, rest_front, perch | **original** | provisional |
| `hybrid_tree_banyan` | tree | r 1.04, blocks | 3.8 | leaf-fall_0, rain-drip_0, snow-cap_0, insect-perch_0, creature-shelter_0, rest_front, perch | **original** | provisional |
| `hybrid_tree_ginkgo` | tree | r 0.26, blocks | 3.4 | leaf-fall_0, rain-drip_0, snow-cap_0, insect-perch_0, creature-shelter_0, rest_front, perch | **original** | provisional |
| `hybrid_tree_joshua` | tree | r 0.34, blocks | 3.3 | leaf-fall_0, rain-drip_0, snow-cap_0, insect-perch_0, creature-shelter_0, rest_front, perch | **original** | provisional |
| `sakura_retreat_tree` | tree | r 0.25, blocks | 3.4 | rest_front, perch | **original** | provisional |
| `bamboo_spring` | decor | r 0.46, blocks | 1.35 | observe | **classic** | provisional |
| `bamboo_cluster` | bush | r 0.24 | 1.64 |  | **classic** | provisional |
| `sakura_pavilion` | decor | r 0.58, blocks | 1.77 | observe | **classic** | provisional |
| `stone_lantern` | decor | r 0.28, blocks | 1.05 | observe | **classic** | provisional |
| `vermilion_bridge` | decor | r 0.12 | 0.44 |  | **classic** | provisional |
| `zen_sand_garden` | decor | r 0.82 | 0.62 | observe | **classic** | provisional |
| `koi_pond_life` | water | r 0.58 | 0.1 | observe | **classic** | provisional |
| `cozy_tea_hut` | decor | r 0.64, blocks | 1.18 | rest, observe | **classic** | provisional |
| `sakura_blossom_cluster` | flower | r 0.28 | 0.34 |  | **blush** | provisional |
| `sakura_moss_mound` | flower | r 0.3 | 0.28 |  | **sage** | provisional |
| `sakura_garden_rocks` | decor | r 0.22, blocks | 0.32 |  | **mossy** | provisional |
| `sakura_ornamental_tree` | decor | r 0.12, blocks | 1.16 |  | **blossom** | provisional |
| `hybrid_tree_crystal` | tree | r 0.89, blocks | 3.5 | leaf-fall_0, rain-drip_0, snow-cap_0, insect-perch_0, creature-shelter_0 | **original** | provisional |
| `hybrid_tree_frozen` | tree | r 0.999, blocks | 3.7 | leaf-fall_0, rain-drip_0, snow-cap_0, insect-perch_0, creature-shelter_0 | **original** | provisional |
| `hybrid_tree_molten` | tree | r 0.84, blocks | 3.5 | leaf-fall_0, rain-drip_0, snow-cap_0, insect-perch_0, creature-shelter_0 | **original** | provisional |
| `hybrid_tree_streampunk` | tree | r 1.097, blocks | 3.4 | leaf-fall_0, rain-drip_0, snow-cap_0, insect-perch_0, creature-shelter_0 | **original** | provisional |
| `hybrid_tree_tropiary` | tree | r 0.277, blocks | 3.8 | leaf-fall_0, rain-drip_0, snow-cap_0, insect-perch_0, creature-shelter_0 | **original** | provisional |
| `autumn_maple_tree` | tree | r 0.26, blocks | 3.6 | rest_front, rest_back, perch | **maple** | provisional |
| `autumn_golden_tree` | tree | r 0.26, blocks | 3.6 | rest_front, rest_back, perch | **golden** | provisional |
| `woodland_waterfall` | decor | r 0.56, blocks | 1.3 | observe | **classic** | provisional |
| `woodland_bridge` | decor | r 0.12 | 0.44 |  | **classic** | provisional |
| `hollow_log_retreat` | decor | r 0.68, blocks | 0.98 | rest, observe | **classic** | provisional |
| `lantern_post` | decor | r 0.2, blocks | 1.1 | observe | **classic** | provisional |
| `pumpkin_patch` | decor | r 0.4, blocks | 0.45 | observe | **classic** | provisional |
| `rustic_fence` | decor | r 0.42 | 0.32 |  | **classic** | provisional |
| `tree_stump` | decor | r 0.22, blocks | 0.37 |  | **classic** | provisional |
| `fallen_branch` | decor | r 0.42 | 0.24 |  | **classic** | provisional |
| `woodland_mushrooms` | decor | r 0.2 | 0.32 |  | **classic** | provisional |
| `acorn_forage` | decor | r 0.22 | 0.24 |  | **classic** | provisional |
| `autumn_rocks` | decor | r 0.34, blocks | 0.29 |  | **classic** | provisional |
| `autumn_bush` | bush | r 0.28 | 0.58 |  | **classic** | provisional |
| `autumn_leaf_pile` | decor | r 0.27 | 0.06 |  | **classic** | provisional |
| `cattail_reeds` | bush | r 0.2 | 0.62 |  | **classic** | provisional |
| `lagoon_coral_branch` | decor | r 0.17 | 0.3 |  | **classic** | provisional |
| `lagoon_coral_fan` | decor | r 0.22 | 0.44 |  | **classic** | provisional |
| `lagoon_coral_brain` | decor | r 0.16 | 0.22 |  | **classic** | provisional |
| `lagoon_seagrass` | flower | r 0.23 | 0.44 |  | **classic** | provisional |
| `lagoon_shell_scatter` | decor | r 0.27 | 0.16 | observe | **classic** | provisional |
| `lagoon_starfish` | decor | r 0.13 | 0.09 | observe | **classic** | provisional |
| `lagoon_driftwood` | decor | r 0.38, blocks | 0.205 |  | **classic** | provisional |
| `lagoon_coastal_rocks` | rock | r 0.47, blocks | 0.41 |  | **classic** | provisional |
| `lagoon_sea_arch` | decor | r 0.7, blocks | 1.02 | observe | **classic** | provisional |
| `lagoon_pier` | decor | r 0.8 | 0.29 |  | **classic** | provisional |
| `lagoon_seashell_retreat` | decor | r 0.7, blocks | 1 | rest, observe | **classic** | provisional |
| `frost_snow_mound` | decor | r 0.34 | 0.27 |  | **classic** | provisional |
| `frost_snow_pavers` | decor | r 0.34 | 0.065 |  | **classic** | provisional |
| `frost_snowcap_rocks` | rock | r 0.34, blocks | 0.364 |  | **classic** | provisional |
| `frost_berry_tuft` | flower | r 0.19 | 0.2 |  | **classic** | provisional |
| `frost_crystal_cluster` | decor | r 0.25 | 0.476 | observe | **classic** | provisional |
| `frost_wooden_sled` | decor | r 0.3 | 0.188 |  | **classic** | provisional |
| `frost_bench` | decor | r 0.35, blocks | 0.395 | rest | **classic** | provisional |
| `frost_hearth_base` | decor | r 0.26, blocks | 0.148 | rest, observe | **classic** | provisional |
| `frost_lantern_post` | decor | r 0.18, blocks | 0.76 | observe | **classic** | provisional |
| `frost_plaza_gateway` | decor | r 0.4 | 0.815 |  | **classic** | provisional |
| `frost_crystal_cliff` | decor | r 0.6, blocks | 1.118 | observe | **classic** | provisional |
| `frost_alpine_cottage` | decor | r 0.62, blocks | 1.165 | rest, observe | **classic** | provisional |
| `frost_igloo_retreat` | decor | r 0.59, blocks | 0.888 | rest, observe | **classic** | provisional |
| `frost_alpine_pine` | tree | r 0.28, blocks | 3.6 | rest_front, rest_back, perch | **original** | provisional |
| `sun_sun_mosaic` | decor | r 0.45 | 0.105 |  | **classic** | provisional |
| `sun_sun_pavers` | decor | r 0.34 | 0.058 |  | **classic** | provisional |
| `sun_sandstone_column` | decor | r 0.18, blocks | 0.606 | observe | **classic** | provisional |
| `sun_desert_bloom` | flower | r 0.14 | 0.286 |  | **classic** | provisional |
| `sun_succulent_rosette` | flower | r 0.255 | 0.288 |  | **classic** | provisional |
| `sun_cactus_round` | flower | r 0.165 | 0.34 |  | **classic** | provisional |
| `sun_saguaro_small` | flower | r 0.2 | 0.461 |  | **classic** | provisional |
| `sun_oasis_reeds` | flower | r 0.18 | 0.397 |  | **classic** | provisional |
| `sun_sandstone_rocks` | rock | r 0.33, blocks | 0.309 |  | **classic** | provisional |
| `sun_archaeology_fragments` | decor | r 0.36 | 0.3 | observe | **classic** | provisional |
| `sun_dune_large` | decor | r 0.47 | 0.323 |  | **classic** | provisional |
| `sun_sandstone_canyon` | decor | r 0.57, blocks | 0.938 | observe | **classic** | provisional |
| `sun_fossil_skeleton` | decor | r 0.49, blocks | 0.374 | observe | **classic** | provisional |
| `sun_sun_temple` | decor | r 0.57, blocks | 0.997 | observe | **classic** | provisional |
| `sun_nomad_retreat` | decor | r 0.56, blocks | 0.97 | rest, observe | **classic** | provisional |
| `sun_saguaro` | tree | r 0.58, blocks | 3.4 | rest_front | **original** | provisional |
| `barley_mill` | decor | r 0.52, blocks | 1.8 | observe | **classic** | provisional |
| `orbit_dial` | decor | r 0.49, blocks | 1.43 | observe | **classic** | provisional |
| `aurora_keep` | decor | r 0.66, blocks | 2 | observe | **classic** | provisional |
| `garland_arch` | decor | r 0.61, blocks | 1.56 | observe | **classic** | provisional |
| `palm_house` | decor | r 0.65, blocks | 1.67 | observe | **classic** | provisional |
<!-- bible:end objects-table -->

### Tree variants

The round tree comes in a **green** default, an **autumn maple** and a **pink sakura**. The three share one
geometry and one set of anchors and differ in material remaps, falling particles (leaves or petals) and a little
cosmetic decor, so any round-tree slot can be cycled through all three with no change to the layout or to the
creature's paths. The pine has only its green variant for now. New seasonal looks follow the same rule: variants,
not new objects.

### Adding an object

1. Build it from parts in the Objects workspace; keep every part rounded and every material from the library.
2. Give it a footprint, a suitable simplified collider and the anchors it should offer.
3. Add variants only for cosmetic differences.
4. Place it in a slot, then run the Variant swap test and `npm run check`.

## The Golden Scene

Curlet’s Secret Garden is the provisional forest layout: one tall flowering landmark, sheltered rest, an open
meadow and a planted pond. Curlet can cross the same modular ground to reach the raised meadow. Tiles can be
dragged, rotated and re-levelled in the Studio; seams and navigation re-validate live.

<!-- bible:begin scene-layout -->
> Generated from `content/scenes/forest-glade.json` (provisional, v5). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

**Curlet's Secret Garden** (seed 7), 9 tiles

| z \ x | 0 | 1 | 2 |
|---|---|---|---|
| 0 | meadow_west (meadow, rot 0, level 0) | pines (meadow, rot 0, level 0) | trailhead (path_end, rot 0, level 0) |
| 1 | sakura (meadow, rot 0, level 0) | path_east (meadow, rot 0, level 0) | pond (pond, rot 0, level 0) |
| 2 | mound (meadow, rot 0, level 1) | log_rest (path_end, rot 1, level 0) | corner (path_end, rot 3, level 0) |

**Measured by the validator** (`npm run validate`)

| Check | Result |
|---|---|
| Tiles | 9 |
| Placed objects | 14 |
| Seams checked | 12 |
| Broken seams | 0 |
| Walkable cells | 400 |
| Navigation islands | 1 |
| Points of interest | 23 |
| Walk-to points reachable from spawn | 18 |
| Variant swaps proven neutral | 15 |
| Palette colours / outside limits | 463 / 0 |
| Validator errors / warnings | 0 / 38 |
<!-- bible:end scene-layout -->

Composition rules for any scene:

- Read the scene in the 3/4 hero view first; the silhouette of the whole diorama should be a pleasing, slightly
  irregular rounded shape, not a flat rectangle.
- Group objects to make small stories (a log by the pond, a mushroom ring under a tree) and leave breathing room
  for the creature to walk.
- Every walkable area should be one connected island and every walk-to point of interest reachable from the
  spawn; the validator warns when not.
- Put the tallest silhouettes at the back and the lowest, softest details at the front.
- Expansion follows the standard: add tiles on the grid, and the new edges either match or the validator says why.

### Fixed-camera orientation and tile ownership

- Review each landmark against its previous placement and the locked gameplay view. Show the entrance and distinctive details when the approach and surrounding space allow it. Keep successful tree, sculpture and decoration angles.
- Follow the authored flow of waterfalls and lava falls toward their receiving pools. Preserve bridge spans, path continuity and access to interactive objects. Reject a change that blocks a route or obscures a neighbouring landmark or creature.
- Each static object belongs to one tile and one slot. Its ground anchor and any modelled foundation travel with that tile. Roofs, branches and other overhanging geometry may cross tile boundaries naturally. Keep the original proportions and use a natural ground contact.
- An owned decoration stays associated with its tile while the tile is in inventory. Moving or replacing a tile restores the decoration with its owner. Return the decoration to inventory before exchanging its tile. Connected water may span tiles while each tile retains its identity.
- Compare matched gameplay captures and individual tiles after a targeted change. Review navigation, ground contact and placement, movement, replacement and removal. Flag uncertain cases for human review. Technical checks do not approve art.

### Comparing forest layouts

Use **Scene & Tiles → Forest compositions** to compare Secret Garden, Original Glade, and the other
layout studies. Switch to a layout before editing it: moving or rotating tiles, changing their level,
and placing props all edit the selected layout. Switching preserves those edits in the draft; **Save**
writes the selected layout and the other drafts together. The desktop hot-reloads the saved selection.
Use normal Undo to reverse a switch or edit. This does not create a new biome or reset player progress.

- Block out major masses and activity space before decorating. Compose in the hero three-quarter view,
  then turn the scene to check the opposite view and use the close creature framing.
- Use the golden section or thirds to place a focus, symmetry to make space legible, and asymmetry to
  create a lopsided but stable balance. None picks a winner. A small bright pond or flowering tree can
  balance a larger dark grove. Keep low windows between taller silhouettes so Curlet can be discovered
  in motion, not only in a posed shot.
- Leave the walking approach to the pond, log and other activities open before adding framing props.
  A visible anchor may still be inaccessible; confirm the path, banks, levels and solid clearance with
  the physical overlays and the movement trial. Turn on guides for diagnosis, then **Present** to
  compare unobstructed images at the desktop window size. Review rollover and show the same angles
  before changing any asset, camera preset, light or scale.
- Saving a layout does not approve it. Use the existing **Review & Approval** workflow for human
  selection of an art direction. Leave the original available when trying a proposal.
