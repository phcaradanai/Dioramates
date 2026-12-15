# 04 · Modular Tile and Object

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

**Cell codes allowed to face each other across a tile edge:** `g` ↔ `g`, `g` ↔ `s`, `s` ↔ `s`, `p` ↔ `p`, `w` ↔ `w`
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
| `hybrid_tree_v3` | tree | r 0.25, blocks | 3.4 | perch | **green** |  |
| `hybrid_tree_v4` | tree | r 0.25, blocks | 3.6 | rest_front, rest_back, perch | **green** |  |
| `hybrid_tree_cactus` | tree | r 0.578, blocks | 3.4 | leaf-fall_0, rain-drip_0, snow-cap_0, insect-perch_0, creature-shelter_0 | **original** | provisional |
| `hybrid_tree_coconut` | tree | r 2.131, blocks | 3.8 | leaf-fall_0, rain-drip_0, snow-cap_0, insect-perch_0, creature-shelter_0 | **original** | provisional |
| `hybrid_tree_dungeon` | tree | r 2.205, blocks | 3.5 | leaf-fall_0, rain-drip_0, snow-cap_0, insect-perch_0, creature-shelter_0 | **original** | provisional |
| `hybrid_tree_grape` | tree | r 1.924, blocks | 3.4 | leaf-fall_0, rain-drip_0, snow-cap_0, insect-perch_0, creature-shelter_0 | **original** | provisional |
| `hybrid_tree_hollow` | tree | r 2.226, blocks | 3.7 | leaf-fall_0, rain-drip_0, snow-cap_0, insect-perch_0, creature-shelter_0 | **original** | provisional |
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
| `placeholder_moonbell_tree` | tree | r 0.24, blocks | 3.35 | rest_front, perch | **lavender** | provisional |
| `sakura_retreat_tree` | tree | r 0.25, blocks | 3.4 | rest_front, perch | **original** | provisional |
| `bamboo_spring` | decor | r 0.46, blocks | 1.35 | observe | **classic** | provisional |
| `bamboo_cluster` | bush | r 0.24 | 1.6 |  | **classic** | provisional |
| `sakura_pavilion` | decor | r 0.58, blocks | 1.75 | observe | **classic** | provisional |
| `stone_lantern` | decor | r 0.28, blocks | 1.05 | observe | **classic** | provisional |
| `vermilion_bridge` | decor | r 0.12 | 0.44 |  | **classic** | provisional |
| `zen_sand_garden` | decor | r 0.82 | 0.62 | observe | **classic** | provisional |
| `koi_pond_life` | water | r 0.58 | 0.1 | observe | **classic** | provisional |
| `cozy_tea_hut` | decor | r 0.64, blocks | 1.18 | rest, observe | **classic** | provisional |
| `sakura_blossom_cluster` | flower | r 0.28 | 0.34 |  | **blush** | provisional |
| `sakura_moss_mound` | flower | r 0.3 | 0.28 |  | **sage** | provisional |
| `sakura_garden_rocks` | decor | r 0.22, blocks | 0.32 |  | **mossy** | provisional |
| `sakura_ornamental_tree` | decor | r 0.12, blocks | 1.16 |  | **blossom** | provisional |
| `hybrid_tree_crystal` | tree | r 1.26, blocks | 3.5 | leaf-fall_0, rain-drip_0, snow-cap_0, insect-perch_0, creature-shelter_0 | **original** | provisional |
| `hybrid_tree_frozen` | tree | r 0.999, blocks | 3.7 | leaf-fall_0, rain-drip_0, snow-cap_0, insect-perch_0, creature-shelter_0 | **original** | provisional |
| `hybrid_tree_molten` | tree | r 1.226, blocks | 3.5 | leaf-fall_0, rain-drip_0, snow-cap_0, insect-perch_0, creature-shelter_0 | **original** | provisional |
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
> Generated from `content/scenes/forest-glade.json` (provisional, v4). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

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
| Placed objects | 18 |
| Seams checked | 12 |
| Broken seams | 0 |
| Walkable cells | 409 |
| Navigation islands | 1 |
| Points of interest | 28 |
| Walk-to points reachable from spawn | 22 |
| Variant swaps proven neutral | 15 |
| Palette colours / outside limits | 171 / 0 |
| Validator errors / warnings | 0 / 36 |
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
