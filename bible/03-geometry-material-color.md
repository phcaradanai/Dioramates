# 03 · Geometry, Material and Color

This chapter is the vocabulary every asset is built from. Its tables are generated from `standards.json`,
`palette.json` and `materials.json`.

## Units and proportions

The world unit **u** is defined relative to the creature, not to the real world: the standard fixes the creature's
body width as the reference, and tiles, objects and cameras scale from it. Keep proportions consistent: a tree is
a toy tree next to a toy creature, never a realistic one. Chunky beats accurate.

## Geometry rules

- **Rounded forms only.** Every part is one of a small set of rounded primitives (sphere, rounded box, cylinder,
  cone, dome, capsule, torus, leaf, disc) with bevels. The object schema lists the exact shape ids.
- **Bevel is structural.** A rounded part's bevel or round radius must be at least the standard's minimum ratio of
  its smallest dimension. A sharp edge is a bug, not a style.
- **Smooth shading.** Normals are smoothed under the crease angle in the standard. Form and colour carry the look.
  Natural terrain can use filtered procedural tone and grain at low contrast. Prop and creature finishes keep their authored form.
- **Vertex ambient occlusion** darkens ground contact and down-facing surfaces a little, baked into vertex colour
  at build time, so forms sit on the ground without costly post effects.
- **Polygon density follows size.** The segment counts in the standard are the ceiling, reached by any part with a
  half-extent of `tessellation.fullAt` (0.3 u) or more. A smaller part gets `sqrt(extent / fullAt)` of them, never below
  `tessellation.floor`, so a 2 cm petal costs about a tenth of what it cost at the global 28 x 18 while a tree crown is
  untouched (ADR 0020). The instanced ground scatter has its own budget in `tiles.scatter.detail`. Smoother is not
  better if it costs triangles for no visible gain (chapter 10): never raise a global segment count to fix one
  silhouette, give that part a larger size or its own `seg` multiplier.
- **Procedural, not imported.** Props are assembled from parts in `objects.json`; the creature is built from
  `curlet.json`. Editing the data edits the asset.

<!-- bible:begin units-geometry -->
> Generated from `content/standards.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Setting | Value | Meaning |
|---|---|---|
| `units.unit` | u |  |
| `units.creatureBodyWidth` | 0.6 |  |
| `units.note` | 1 u is exactly 1 metre (ADR 0022). A tile is 2 m square, one elevation level is 0.25 m, the calibration human is 1.75 m. The creature body is about 0.6 m wide (body.width x creature.scale); creature size lives in creature.scale and is capped by scale.creature.maxHeight. |  |
| `geometry.minBevelRatio` | 0.12 | Rounded parts: bevel/round radius >= ratio * smallest dimension |
| `geometry.creaseAngleDeg` | 48 |  |
| `geometry.sphereSegments` | [28, 18] |  |
| `geometry.latheSegments` | 24 |  |
| `geometry.vertexAO.ground` | 0.4 |  |
| `geometry.vertexAO.downFacing` | 0.28 |  |
| `geometry.tessellation.enabled` | true | Scale the segment counts of every part by its size, so a 2 cm petal does not get the segments of a 70 cm crown |
| `geometry.tessellation.fullAt` | 0.3 | The largest half-extent (u) that still gets the full sphere and lathe segments; a smaller part gets sqrt(extent / fullAt) of them |
| `geometry.tessellation.floor` | 0.34 | The least share of the segments any part keeps (the builders keep their own floors on top: 8 x 6 for a sphere, 8 around a lathe) |
| `palette.maxChroma` | 0.165 | OKLCH chroma ceiling for base colours |
| `palette.accentMaxChroma` | 0.2 | OKLCH chroma ceiling for colours flagged accent |
| `palette.minLightness` | 0.28 |  |
| `palette.maxLightness` | 0.985 |  |
<!-- bible:end units-geometry -->

## Colour

- **Always a palette key.** Content refers to colours by key. A literal `#rrggbb` is allowed but flagged by the
  validator, because literals bypass the audit and cannot be re-themed.
- **Harmony by construction.** The palette is organised in named groups (listed below). New colours join a group
  and carry a role; they are not one-offs.
- **OKLCH limits.** Chroma and lightness live inside the standard's window; colours flagged `accent` get a higher
  chroma ceiling for small bright details only (flowers, buds, glow). Neon oversaturation and crushed or blown
  values are validator warnings and review failures.
- **Night is a grade, not a second palette.** The same colours are tinted toward moonlight by the shader
  (chapter 07). Emissive colours (the bud, fireflies, glowcaps) are excluded from the grade so warm light stays warm.

<!-- bible:begin palette-table -->
> Generated from `content/palette.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

#### terrain

Tile caps, soil, stones, paths

| Key | Hex | OKLCH L / C / h | Role |  |
|---|---|---|---|---|
| `grass_top` | `#79C38B` | 0.75 / 0.11 / 151 | Meadow cap |  |
| `grass_shade` | `#5FA571` | 0.66 / 0.105 / 151 | Stems, darker grass |  |
| `grass_tuft_a` | `#71B875` | 0.72 / 0.12 / 145 | Grass tuft (dark) |  |
| `grass_tuft_b` | `#A3D87F` | 0.82 / 0.13 / 134 | Grass tuft (light) |  |
| `soil` | `#CB9878` | 0.72 / 0.076 / 53 | Slab body (caramel soil) |  |
| `soil_dark` | `#B38C6D` | 0.67 / 0.064 / 60 | Slab body underside |  |
| `stone` | `#BDB7CE` | 0.79 / 0.033 / 298 | Rocks (lavender grey) |  |
| `stone_light` | `#D6D1E2` | 0.87 / 0.024 / 299 | Small rocks, pebbles |  |
| `stone_dark` | `#9A94AE` | 0.68 / 0.038 / 296 | Shaded rocks |  |
| `path_stone` | `#E3D5BF` | 0.88 / 0.033 / 79 | Stepping stones |  |
| `path_stone_alt` | `#D2C2A9` | 0.82 / 0.038 / 79 | Stepping stones (alt) |  |
| `bridge_wood` | `#D3A679` | 0.76 / 0.08 / 66 | Honey-oak wooden bridge planks |  |
| `bridge_wood_dark` | `#B5865B` | 0.66 / 0.082 / 63 | Wooden bridge rails and lantern posts |  |
| `nest_dome` | `#F5E6CF` | 0.93 / 0.035 / 79 | Cozy Nest sculpted ivory-clay dome |  |
| `nest_dome_shade` | `#E3CEB2` | 0.86 / 0.044 / 75 | Cozy Nest clay trim and inner shade |  |
| `nest_basket` | `#E6B87A` | 0.81 / 0.095 / 74 | Cozy Nest woven golden basket |  |
| `nest_cushion` | `#F7D79E` | 0.89 / 0.081 / 82 | Cozy Nest tufted sleeping cushion |  |
| `sand` | `#F1DCAA` | 0.9 / 0.069 / 88 | Pond bank |  |
| `vermilion_wood` | `#D47A6C` | 0.67 / 0.115 / 30 | Vermilion painted wood (bridge, pavilion frames) |  |
| `vermilion_wood_dark` | `#B85F54` | 0.59 / 0.117 / 28 | Vermilion shaded wood (rails, stringers, posts) |  |
| `roof_slate` | `#948E99` | 0.66 / 0.017 / 310 | Warm slate roof tiles |  |
| `roof_slate_dark` | `#78727E` | 0.56 / 0.02 / 308 | Slate roof ridges and shadow ribs |  |
| `roof_coral` | `#DC9A84` | 0.75 / 0.086 / 39 | Dusty coral tea-hut roof planks |  |
| `roof_coral_dark` | `#C57D6B` | 0.66 / 0.094 / 35 | Coral roof ribs and shaded underside |  |
| `plaster_cream` | `#F4E7CE` | 0.93 / 0.036 / 84 | Warm cream plaster wall and paper panels |  |
| `basin_stone` | `#CFC6B5` | 0.83 / 0.025 / 83 | Warm beige basin and lantern stone |  |
| `basin_stone_dark` | `#B0A796` | 0.73 / 0.026 / 83 | Shaded basin stone and carving accents |  |
| `zen_sand` | `#EFE0BF` | 0.91 / 0.046 / 86 | Raked zen garden sand |  |
| `zen_sand_dark` | `#DCC9A5` | 0.84 / 0.053 / 83 | Raked sand furrows and shadow ridges |  |
| `rope_tan` | `#D9B98A` | 0.8 / 0.072 / 77 | Bridge and lantern-post rope |  |
| `hollow_bark_shadow` | `#5F4237` | 0.41 / 0.044 / 42 | Deep interior of hollow log and bark creases |  |
| `lagoon_sand` | `#f0d7aa` | 0.89 / 0.065 / 82 | H04 sunlit warm sand cap |  |
| `lagoon_sandstone` | `#d6b489` | 0.79 / 0.069 / 73 | H04 warm sandstone slab body |  |
| `driftwood_tan` | `#cfb292` | 0.78 / 0.055 / 70 | H04 weathered driftwood |  |
| `frost_snow_top` | `#eaf2f9` | 0.96 / 0.013 / 244 | H05 soft cool snow white |  |
| `frost_snow_shade` | `#c4d4ea` | 0.86 / 0.035 / 256 | H05 shaded lavender-blue snow |  |
| `frost_slate_body` | `#85a0ca` | 0.7 / 0.069 / 259 | H05 blue slate slab body |  |
| `frost_slate_light` | `#a5bddc` | 0.79 / 0.051 / 255 | H05 lighter slate highlight |  |
| `frost_roof_warm` | `#b97c56` | 0.64 / 0.093 / 52 | H05 warm alpine roof timber |  |
| `sun_sand_top` | `#f3d2a0` | 0.88 / 0.075 / 78 | H06 soft sunlit golden sand cap |  |
| `sun_sand_deep` | `#dcae7c` | 0.78 / 0.085 / 68 | H06 compacted warm sand shadow |  |
| `sun_sandstone_body` | `#cd976f` | 0.72 / 0.085 / 57 | H06 warm sandstone slab body |  |
| `sun_sandstone_light` | `#ecc296` | 0.84 / 0.075 / 68 | H06 pale sandstone strata |  |
| `sun_sandstone_mid` | `#dca87c` | 0.77 / 0.085 / 61 | H06 mid sandstone strata |  |
| `sun_sandstone_dark` | `#b77c5f` | 0.64 / 0.085 / 47 | H06 deep sandstone strata |  |
| `sun_terracotta` | `#d49375` | 0.72 / 0.09 / 46 | H06 muted terracotta architecture |  |
| `sun_terracotta_dark` | `#c17a64` | 0.65 / 0.095 / 38 | H06 shaded terracotta |  |
| `sun_peach` | `#edb793` | 0.82 / 0.079 / 55 | H06 dusty peach stone/plaster |  |
| `sun_ivory` | `#fbedd1` | 0.95 / 0.04 / 85 | H06 warm ivory plaster/bone |  |
| `sun_gold` | `#f2c26f` | 0.84 / 0.115 / 80 | H06 sun gold ornament |  |
| `sun_gold_deep` | `#e3a34f` | 0.76 / 0.126 / 71 | H06 amber bronze accent |  |
| `sun_coral` | `#e58870` | 0.72 / 0.12 / 35 | H06 muted coral-terracotta fabric |  |
| `glade_grass_dim` | `#65966A` | 0.63 / 0.084 / 147 | Forest Glade cool moss pockets |  |
| `glade_grass_lit` | `#A8C684` | 0.79 / 0.095 / 128 | Forest Glade sunlit clover |  |
| `glade_wet_bank` | `#B2A27A` | 0.72 / 0.058 / 89 | Forest Glade weathered pond-bank loam |  |
| `glade_loam_deep` | `#AC795F` | 0.62 / 0.074 / 48 | Forest Glade deep loam |  |
| `glade_loam_lit` | `#D7AA85` | 0.77 / 0.073 / 61 | Forest Glade dry loam |  |
| `moonbell_grass_dim` | `#6D9987` | 0.65 / 0.055 / 167 | Moonbell Springs shaded celadon |  |
| `moonbell_grass_lit` | `#A7BA97` | 0.76 / 0.053 / 131 | Moonbell Springs pale meadow sage |  |
| `moonbell_bank` | `#ACA0A4` | 0.72 / 0.015 / 355 | Moonbell Springs silty lavender stone |  |
| `moonbell_loam_deep` | `#9C7F80` | 0.62 / 0.036 / 16 | Moonbell Springs mauve clay |  |
| `moonbell_loam_lit` | `#C2A496` | 0.74 / 0.041 / 46 | Moonbell Springs warm ash clay |  |
| `sakura_grass_dim` | `#738D60` | 0.61 / 0.072 / 133 | Sakura Retreat tea-leaf shade |  |
| `sakura_grass_lit` | `#ADBE80` | 0.77 / 0.085 / 121 | Sakura Retreat tea-leaf in warm sun |  |
| `sakura_wet_bank` | `#BFAC90` | 0.75 / 0.044 / 78 | Sakura Retreat weathered tea-garden bank |  |
| `sakura_loam_deep` | `#A27D65` | 0.62 / 0.058 / 54 | Sakura Retreat shaded garden clay |  |
| `sakura_loam_lit` | `#D4A888` | 0.76 / 0.068 / 58 | Sakura Retreat warm terracotta clay |  |
| `autumn_grass_dim` | `#828B50` | 0.62 / 0.082 / 116 | Autumn Hollow shaded olive |  |
| `autumn_grass_lit` | `#CFB96C` | 0.79 / 0.1 / 94 | Autumn Hollow golden dry grass |  |
| `autumn_wet_bank` | `#AF9466` | 0.68 / 0.07 / 80 | Autumn Hollow ochre water margin |  |
| `autumn_loam_deep` | `#A46F55` | 0.59 / 0.078 / 47 | Autumn Hollow russet loam |  |
| `autumn_loam_lit` | `#CB9668` | 0.71 / 0.089 / 62 | Autumn Hollow ochre loam ribs |  |
| `lagoon_sand_shade` | `#D8BB93` | 0.81 / 0.063 / 76 | Coral Lagoon shaded shell sand |  |
| `lagoon_sand_high` | `#F8E4BE` | 0.93 / 0.054 / 83 | Coral Lagoon powdered shell sand |  |
| `lagoon_wet_bank` | `#BFA788` | 0.74 / 0.051 / 74 | Coral Lagoon tide-wet sand |  |
| `lagoon_sandstone_deep` | `#BD987A` | 0.71 / 0.061 / 61 | Coral Lagoon shaded sandstone |  |
| `lagoon_sandstone_light` | `#E0C19E` | 0.83 / 0.059 / 70 | Coral Lagoon pale shell-rich sandstone |  |
| `frost_surface_blue` | `#D5E3EF` | 0.91 / 0.022 / 244 | Frostveil Village blue-white snow pockets |  |
| `frost_surface_white` | `#F6F7F4` | 0.97 / 0.004 / 122 | Frostveil Village dry porcelain snow |  |
| `frost_wet_bank` | `#A9C1D9` | 0.8 / 0.043 / 248 | Frostveil Village blue ice margin |  |
| `frost_slate_deep` | `#748BB2` | 0.63 / 0.065 / 261 | Frostveil Village shaded slate bands |  |
| `sun_wet_bank` | `#BEA178` | 0.72 / 0.065 / 76 | Sunbloom Desert cool damp oasis sand |  |
| `path_gray_light` | `#E6DFD9` | 0.91 / 0.011 / 63 | Soft grey stream stepping stone |  |
| `hush_shade` | `#374059` | 0.37 / 0.045 / 269 | Forgotten Hollow shade |  |
| `hush_lit` | `#655574` | 0.48 / 0.053 / 308 | Forgotten Hollow lit |  |
| `hush_earth` | `#393447` | 0.34 / 0.034 / 297 | Forgotten Hollow earth |  |
| `hush_stone` | `#797189` | 0.56 / 0.038 / 300 | Forgotten Hollow stone |  |
| `hush_trim` | `#91654C` | 0.55 / 0.068 / 50 | Forgotten Hollow trim |  |
| `jade_shade` | `#C68E62` | 0.69 / 0.09 / 59 | Oasis Ruins Sanctuary shade |  |
| `jade_lit` | `#EAC990` | 0.85 / 0.082 / 81 | Oasis Ruins Sanctuary lit |  |
| `jade_earth` | `#9B5D46` | 0.54 / 0.089 / 41 | Oasis Ruins Sanctuary earth |  |
| `jade_stone` | `#E9BC8B` | 0.82 / 0.082 / 69 | Oasis Ruins Sanctuary stone |  |
| `jade_trim` | `#B77644` | 0.62 / 0.105 / 57 | Oasis Ruins Sanctuary trim |  |
| `mill_shade` | `#79AA52` | 0.68 / 0.13 / 133 | Countryside Waterfall Village shade |  |
| `mill_lit` | `#C5DC77` | 0.86 / 0.13 / 120 | Countryside Waterfall Village lit |  |
| `mill_earth` | `#9D6C46` | 0.57 / 0.082 / 58 | Countryside Waterfall Village earth |  |
| `mill_stone` | `#D6BD93` | 0.81 / 0.063 / 80 | Countryside Waterfall Village stone |  |
| `mill_trim` | `#AA633C` | 0.57 / 0.106 / 48 | Countryside Waterfall Village trim |  |
| `matcha_shade` | `#839745` | 0.64 / 0.111 / 121 | Fantasy Tea Garden shade |  |
| `matcha_lit` | `#C4C970` | 0.81 / 0.113 / 111 | Fantasy Tea Garden lit |  |
| `matcha_earth` | `#887345` | 0.56 / 0.069 / 86 | Fantasy Tea Garden earth |  |
| `matcha_stone` | `#B4AC85` | 0.74 / 0.054 / 98 | Fantasy Tea Garden stone |  |
| `matcha_trim` | `#98713B` | 0.58 / 0.087 / 74 | Fantasy Tea Garden trim |  |
| `rime_shade` | `#B0C7EB` | 0.82 / 0.057 / 259 | Frostland Kingdom shade |  |
| `rime_lit` | `#F3F6FE` | 0.97 / 0.011 / 270 | Frostland Kingdom lit |  |
| `rime_earth` | `#778FB9` | 0.65 / 0.069 / 261 | Frostland Kingdom earth |  |
| `rime_stone` | `#DAEAFF` | 0.93 / 0.033 / 255 | Frostland Kingdom stone |  |
| `rime_trim` | `#7A90BD` | 0.65 / 0.072 / 264 | Frostland Kingdom trim |  |
| `rose_shade` | `#AEC39B` | 0.79 / 0.06 / 130 | Pastel French Garden shade |  |
| `rose_lit` | `#F1EDC6` | 0.94 / 0.051 / 102 | Pastel French Garden lit |  |
| `rose_earth` | `#BD938B` | 0.7 / 0.052 / 31 | Pastel French Garden earth |  |
| `rose_stone` | `#FFE6D8` | 0.94 / 0.033 / 51 | Pastel French Garden stone |  |
| `rose_trim` | `#BB917B` | 0.69 / 0.06 / 49 | Pastel French Garden trim |  |
| `dune_shade` | `#D38C38` | 0.7 / 0.13 / 67 | Golden Oasis shade |  |
| `dune_lit` | `#F1C46B` | 0.84 / 0.119 / 83 | Golden Oasis lit |  |
| `dune_earth` | `#A56038` | 0.56 / 0.105 / 49 | Golden Oasis earth |  |
| `dune_stone` | `#EBA559` | 0.77 / 0.124 / 66 | Golden Oasis stone |  |
| `dune_trim` | `#A95338` | 0.54 / 0.12 / 38 | Golden Oasis trim |  |
| `dusk_shade` | `#444476` | 0.41 / 0.083 / 282 | Enchanted Twilight Forest shade |  |
| `dusk_lit` | `#8675AB` | 0.6 / 0.083 / 298 | Enchanted Twilight Forest lit |  |
| `dusk_earth` | `#433962` | 0.37 / 0.07 / 294 | Enchanted Twilight Forest earth |  |
| `dusk_stone` | `#9985BF` | 0.66 / 0.087 / 300 | Enchanted Twilight Forest stone |  |
| `dusk_trim` | `#905C86` | 0.55 / 0.089 / 334 | Enchanted Twilight Forest trim |  |
| `fern_shade` | `#496938` | 0.48 / 0.083 / 136 | Mossy Sanctuary shade |  |
| `fern_lit` | `#92AC56` | 0.71 / 0.117 / 123 | Mossy Sanctuary lit |  |
| `fern_earth` | `#5E583E` | 0.46 / 0.04 / 97 | Mossy Sanctuary earth |  |
| `fern_stone` | `#9D9B7D` | 0.68 / 0.042 / 104 | Mossy Sanctuary stone |  |
| `fern_trim` | `#8F784A` | 0.58 / 0.069 / 84 | Mossy Sanctuary trim |  |
| `forge_shade` | `#463C40` | 0.37 / 0.015 / 352 | Ember Valley shade |  |
| `forge_lit` | `#835145` | 0.49 / 0.07 / 34 | Ember Valley lit |  |
| `forge_earth` | `#483638` | 0.35 / 0.026 / 11 | Ember Valley earth |  |
| `forge_stone` | `#A66345` | 0.57 / 0.097 / 44 | Ember Valley stone |  |
| `forge_trim` | `#BA6541` | 0.6 / 0.12 / 43 | Ember Valley trim |  |
| `luna_shade` | `#A1AECE` | 0.75 / 0.048 / 268 | Alien Lunar Garden shade |  |
| `luna_lit` | `#E0E0EC` | 0.91 / 0.016 / 286 | Alien Lunar Garden lit |  |
| `luna_earth` | `#8685AA` | 0.63 / 0.055 / 286 | Alien Lunar Garden earth |  |
| `luna_stone` | `#C5CFE8` | 0.85 / 0.036 / 268 | Alien Lunar Garden stone |  |
| `luna_trim` | `#879BB9` | 0.68 / 0.05 / 258 | Alien Lunar Garden trim |  |
| `brass_shade` | `#77814C` | 0.58 / 0.076 / 118 | Clockwork Botanical Garden shade |  |
| `brass_lit` | `#B4B574` | 0.76 / 0.086 / 109 | Clockwork Botanical Garden lit |  |
| `brass_earth` | `#885A3A` | 0.51 / 0.076 / 55 | Clockwork Botanical Garden earth |  |
| `brass_stone` | `#C18950` | 0.67 / 0.101 / 65 | Clockwork Botanical Garden stone |  |
| `brass_trim` | `#A66A3F` | 0.58 / 0.097 / 55 | Clockwork Botanical Garden trim |  |
| `geode_shade` | `#403861` | 0.37 / 0.07 / 292 | Crystal Cavern shade |  |
| `geode_lit` | `#7857A2` | 0.52 / 0.119 / 303 | Crystal Cavern lit |  |
| `geode_earth` | `#382F50` | 0.33 / 0.058 / 296 | Crystal Cavern earth |  |
| `geode_stone` | `#927BC1` | 0.63 / 0.106 / 298 | Crystal Cavern stone |  |
| `geode_trim` | `#7757A6` | 0.53 / 0.124 / 301 | Crystal Cavern trim |  |
| `lava_bed` | `#4D332E` | 0.35 / 0.039 / 31 | Basalt bed under a lava pool |  |

#### flora

Trees, bushes, flowers, mushrooms

| Key | Hex | OKLCH L / C / h | Role |  |
|---|---|---|---|---|
| `moss` | `#94C973` | 0.78 / 0.128 / 134 | Moss caps on rocks and logs |  |
| `bark` | `#AE8160` | 0.64 / 0.073 / 57 | Trunks, logs |  |
| `bark_dark` | `#8E664B` | 0.54 / 0.065 / 55 | Bark detail, rings |  |
| `moonbell_bark` | `#EDE0CE` | 0.91 / 0.028 / 76 | Warm cream Moonbell tree trunk |  |
| `moonbell_lavender` | `#C8A8F0` | 0.79 / 0.106 / 304 | Moonbell blossoms and pastel mushroom caps |  |
| `moonbell_lavender_deep` | `#AE8CE2` | 0.7 / 0.127 / 301 | Moonbell lavender sprouts and deep accents |  |
| `wood_ring` | `#E8CFA6` | 0.87 / 0.061 / 80 | Cut wood faces |  |
| `leaf_green_a` | `#7DC97C` | 0.77 / 0.132 / 144 | Canopy (green) main |  |
| `leaf_green_b` | `#9CD98B` | 0.82 / 0.123 / 139 | Canopy (green) light |  |
| `leaf_green_c` | `#62B378` | 0.7 / 0.118 / 151 | Canopy (green) deep |  |
| `leaf_autumn_a` | `#F2A55E` | 0.78 / 0.126 / 62 | Canopy (autumn maple) main |  |
| `leaf_autumn_b` | `#F6C468` | 0.85 / 0.124 / 81 | Canopy (autumn maple) light |  |
| `leaf_autumn_c` | `#E57C5C` | 0.7 / 0.138 / 38 | Canopy (autumn maple) deep |  |
| `leaf_sakura_a` | `#F7BBD3` | 0.85 / 0.075 / 353 | Canopy (sakura) main |  |
| `leaf_sakura_b` | `#FCD7E6` | 0.91 / 0.045 / 352 | Canopy (sakura) light |  |
| `leaf_sakura_c` | `#EE9BBE` | 0.78 / 0.108 / 353 | Canopy (sakura) deep |  |
| `pine_a` | `#5FAF82` | 0.69 / 0.104 / 158 | Pine tiers (deep) |  |
| `pine_b` | `#7BC493` | 0.76 / 0.102 / 154 | Pine tiers (light) |  |
| `bush_a` | `#79C27A` | 0.75 / 0.125 / 144 | Bush main |  |
| `bush_b` | `#95D387` | 0.81 / 0.122 / 140 | Bush light |  |
| `berry` | `#F0707A` | 0.7 / 0.158 / 17 | Berries | accent |
| `mush_cap` | `#F27D66` | 0.72 / 0.149 / 32 | Mushroom cap (coral) | accent |
| `mush_spot` | `#FFF6EA` | 0.98 / 0.019 / 75 | Mushroom spots |  |
| `mush_stem` | `#F6E7D2` | 0.93 / 0.032 / 76 | Mushroom stems |  |
| `glowcap` | `#9DB7F5` | 0.78 / 0.093 / 267 | Glowcap mushroom (night accent) |  |
| `glowcap_spot` | `#DFF4FF` | 0.96 / 0.027 / 230 | Glowcap spots |  |
| `flower_pink` | `#FF9FBB` | 0.81 / 0.118 / 1 | Petals |  |
| `flower_white` | `#FFF8F1` | 0.98 / 0.012 / 68 | Petals |  |
| `flower_yellow` | `#FFD96F` | 0.9 / 0.132 / 90 | Petals |  |
| `flower_lilac` | `#C6A9F4` | 0.79 / 0.109 / 302 | Petals |  |
| `flower_coral` | `#FF9F82` | 0.79 / 0.122 / 38 | Petals |  |
| `flower_center` | `#FFC75A` | 0.86 / 0.14 / 82 | Flower centres |  |
| `reed` | `#8DBE6B` | 0.75 / 0.124 / 134 | Reeds |  |
| `reed_head` | `#B5805A` | 0.64 / 0.084 / 56 | Cattail heads |  |
| `lily_pad` | `#73C27F` | 0.75 / 0.124 / 148 | Lily pads |  |
| `lily_flower` | `#FFD0E2` | 0.9 / 0.057 / 353 | Water lily |  |
| `bamboo_green` | `#9CB86A` | 0.74 / 0.108 / 125 | Bamboo culm green |  |
| `bamboo_dark` | `#76924C` | 0.62 / 0.102 / 127 | Bamboo nodes, shaded culms |  |
| `bamboo_leaf` | `#B5D181` | 0.82 / 0.109 / 124 | Bamboo leaf blades |  |
| `koi_white` | `#FFF4E8` | 0.97 / 0.02 / 70 | Koi pearl-white body |  |
| `koi_orange` | `#F28B62` | 0.74 / 0.137 / 42 | Koi orange-red patches and fins |  |
| `koi_dark` | `#4A3D3C` | 0.37 / 0.018 / 23 | Koi eyes and mouth ink |  |
| `pumpkin_orange` | `#F39A4E` | 0.76 / 0.14 / 59 | Pumpkin main body |  |
| `pumpkin_orange_dark` | `#DD7E3A` | 0.69 / 0.143 / 53 | Pumpkin ribs and shaded lobes |  |
| `pumpkin_stem` | `#86A05B` | 0.67 / 0.099 / 126 | Pumpkin/vine stems |  |
| `acorn_nut` | `#D8A35D` | 0.75 / 0.108 / 73 | Acorn nut body |  |
| `acorn_cap` | `#8E5E42` | 0.53 / 0.075 / 51 | Acorn cap and texture |  |
| `coral_pink` | `#f7888d` | 0.75 / 0.135 / 18 | H04 rounded coral pink |  |
| `coral_rose` | `#e56c7f` | 0.68 / 0.151 / 12 | H04 deeper coral accent |  |
| `coral_peach` | `#ffad81` | 0.82 / 0.113 / 49 | H04 peach coral / starfish |  |
| `coral_gold` | `#f6c16b` | 0.84 / 0.12 / 78 | H04 golden coral |  |
| `coral_lilac` | `#b397e5` | 0.73 / 0.114 / 300 | H04 lilac coral |  |
| `coral_lavender` | `#c2b1f8` | 0.8 / 0.1 / 295 | H04 pale lavender coral / fan |  |
| `coral_aqua` | `#68ccd7` | 0.79 / 0.095 / 205 | H04 aqua coral / fish |  |
| `coral_mint` | `#91dab0` | 0.83 / 0.094 / 158 | H04 mint coral |  |
| `coral_coral` | `#f98b6f` | 0.75 / 0.14 / 35 | H04 coral-orange accent |  |
| `shell_pink` | `#f6b7c4` | 0.84 / 0.075 / 5 | H04 shell pink |  |
| `shell_blush` | `#fdcdcc` | 0.89 / 0.055 / 20 | H04 blush shell inner |  |
| `shell_cream` | `#f7e9d1` | 0.94 / 0.035 / 81 | H04 cream shell / pillow |  |
| `shell_peach` | `#f8c5a2` | 0.86 / 0.075 / 56 | H04 peach shell |  |
| `shell_rose` | `#ed9ea9` | 0.78 / 0.095 / 10 | H04 rose shell ridge |  |
| `pearl_white` | `#eaf5ee` | 0.96 / 0.015 / 158 | H04 pearl white |  |
| `seaweed_a` | `#7ec798` | 0.77 / 0.1 / 155 | H04 sunlit seagrass |  |
| `seaweed_b` | `#49a682` | 0.66 / 0.105 / 165 | H04 seagrass mid |  |
| `seaweed_c` | `#338c77` | 0.58 / 0.091 / 175 | H04 deep seagrass / algae |  |
| `frost_pine_deep` | `#518f76` | 0.6 / 0.076 / 166 | H05 muted evergreen deep |  |
| `frost_pine_mid` | `#75b194` | 0.71 / 0.076 / 163 | H05 frosted evergreen mid |  |
| `frost_holly` | `#68a677` | 0.67 / 0.095 / 151 | H05 winter holly leaves |  |
| `frost_berry` | `#ec7a7d` | 0.71 / 0.141 / 20 | H05 coral-red winter berries |  |
| `sun_sage_dark` | `#6e9f81` | 0.66 / 0.069 / 157 | H06 deep sage succulent |  |
| `sun_sage_mid` | `#95b995` | 0.75 / 0.064 / 145 | H06 soft sage leaf |  |
| `sun_sage_light` | `#bbd0a7` | 0.83 / 0.06 / 130 | H06 pale sage accent |  |
| `sun_leaf_green` | `#9bbe7f` | 0.76 / 0.094 / 132 | H06 sunlit desert leaf |  |
| `sun_cactus_green` | `#89ad81` | 0.71 / 0.074 / 140 | H06 muted cactus green |  |
| `sun_succulent_teal` | `#8abaa5` | 0.75 / 0.059 / 166 | H06 teal succulent |  |
| `sun_succulent_rose` | `#e58c9a` | 0.74 / 0.109 / 10 | H06 dusty rose succulent |  |
| `sun_succulent_lilac` | `#c1b2df` | 0.79 / 0.065 / 300 | H06 pale lilac succulent |  |
| `sun_flower_gold` | `#fdcc6e` | 0.87 / 0.125 / 82 | H06 golden desert bloom |  |
| `sun_flower_peach` | `#f3be97` | 0.84 / 0.08 / 58 | H06 peach desert bloom |  |
| `sun_flower_ivory` | `#f8edd8` | 0.95 / 0.03 / 84 | H06 ivory desert bloom |  |
| `hush_grass` | `#447674` | 0.53 / 0.054 / 192 | Forgotten Hollow grass |  |
| `hush_crown` | `#655072` | 0.47 / 0.06 / 312 | Forgotten Hollow crown |  |
| `hush_petal` | `#ECA75A` | 0.78 / 0.124 / 67 | Forgotten Hollow petal | accent |
| `jade_grass` | `#808D45` | 0.62 / 0.098 / 118 | Oasis Ruins Sanctuary grass |  |
| `jade_crown` | `#819C53` | 0.65 / 0.104 / 126 | Oasis Ruins Sanctuary crown |  |
| `jade_petal` | `#D77D61` | 0.68 / 0.119 / 38 | Oasis Ruins Sanctuary petal | accent |
| `mill_grass` | `#55984C` | 0.62 / 0.129 / 141 | Countryside Waterfall Village grass |  |
| `mill_crown` | `#94BE54` | 0.75 / 0.143 / 128 | Countryside Waterfall Village crown |  |
| `mill_petal` | `#F5BD64` | 0.83 / 0.124 / 77 | Countryside Waterfall Village petal | accent |
| `matcha_grass` | `#678747` | 0.58 / 0.098 / 131 | Fantasy Tea Garden grass |  |
| `matcha_crown` | `#B7BD5A` | 0.77 / 0.123 / 112 | Fantasy Tea Garden crown |  |
| `matcha_petal` | `#E5C885` | 0.84 / 0.091 / 87 | Fantasy Tea Garden petal | accent |
| `rime_grass` | `#A6C4DC` | 0.81 / 0.047 / 242 | Frostland Kingdom grass |  |
| `rime_crown` | `#AFDAF8` | 0.87 / 0.061 / 239 | Frostland Kingdom crown |  |
| `rime_petal` | `#C8B4EC` | 0.81 / 0.081 / 301 | Frostland Kingdom petal | accent |
| `rose_grass` | `#7B9D7B` | 0.66 / 0.062 / 145 | Pastel French Garden grass |  |
| `rose_crown` | `#A3B482` | 0.74 / 0.071 / 123 | Pastel French Garden crown |  |
| `rose_petal` | `#E8A6B8` | 0.79 / 0.081 / 1 | Pastel French Garden petal | accent |
| `dune_grass` | `#B39549` | 0.68 / 0.102 / 88 | Golden Oasis grass |  |
| `dune_crown` | `#E1B051` | 0.78 / 0.126 / 82 | Golden Oasis crown |  |
| `dune_petal` | `#DF7946` | 0.68 / 0.143 / 46 | Golden Oasis petal | accent |
| `dusk_grass` | `#6D789F` | 0.58 / 0.062 / 272 | Enchanted Twilight Forest grass |  |
| `dusk_crown` | `#AC79D0` | 0.66 / 0.136 / 310 | Enchanted Twilight Forest crown |  |
| `dusk_petal` | `#E59DC5` | 0.78 / 0.099 / 345 | Enchanted Twilight Forest petal | accent |
| `fern_grass` | `#507938` | 0.53 / 0.105 / 135 | Mossy Sanctuary grass |  |
| `fern_crown` | `#497539` | 0.52 / 0.101 / 138 | Mossy Sanctuary crown |  |
| `fern_petal` | `#E4C371` | 0.83 / 0.108 / 88 | Mossy Sanctuary petal | accent |
| `forge_grass` | `#955640` | 0.52 / 0.09 / 40 | Ember Valley grass |  |
| `forge_crown` | `#E77540` | 0.69 / 0.156 / 44 | Ember Valley crown |  |
| `forge_petal` | `#F9AA52` | 0.8 / 0.139 / 66 | Ember Valley petal | accent |
| `luna_grass` | `#84BDB8` | 0.76 / 0.06 / 189 | Alien Lunar Garden grass |  |
| `luna_crown` | `#86D8D4` | 0.83 / 0.081 / 192 | Alien Lunar Garden crown |  |
| `luna_petal` | `#ECAEDB` | 0.82 / 0.093 / 337 | Alien Lunar Garden petal | accent |
| `brass_grass` | `#618870` | 0.59 / 0.057 / 157 | Clockwork Botanical Garden grass |  |
| `brass_crown` | `#729D76` | 0.65 / 0.074 / 147 | Clockwork Botanical Garden crown |  |
| `brass_petal` | `#ECB357` | 0.8 / 0.127 / 77 | Clockwork Botanical Garden petal | accent |
| `geode_grass` | `#6372AA` | 0.56 / 0.089 / 272 | Crystal Cavern grass |  |
| `geode_crown` | `#BC89E8` | 0.72 / 0.144 / 308 | Crystal Cavern crown |  |
| `geode_petal` | `#93E7F1` | 0.88 / 0.083 / 205 | Crystal Cavern petal | accent |

#### water

Pond surface and shoreline

| Key | Hex | OKLCH L / C / h | Role |  |
|---|---|---|---|---|
| `water_shallow` | `#94DCEB` | 0.85 / 0.074 / 212 | Pond edge |  |
| `water_deep` | `#5FB2DB` | 0.73 / 0.1 / 232 | Pond centre |  |
| `water_foam` | `#EAF8FA` | 0.97 / 0.015 / 207 | Shoreline foam, ripples |  |
| `autumn_water_shallow` | `#86D2D4` | 0.82 / 0.075 / 198 | Autumn pond edge / waterfall sheet |  |
| `autumn_water_deep` | `#4B9FB4` | 0.66 / 0.087 / 217 | Autumn pond centre |  |
| `autumn_water_foam` | `#FFF4DD` | 0.97 / 0.032 / 85 | Warm foam and ripple highlights |  |
| `lagoon_water_shallow` | `#7ddfd3` | 0.84 / 0.095 / 185 | H04 shallow turquoise sea edge |  |
| `lagoon_water_deep` | `#27afbc` | 0.69 / 0.11 / 205 | H04 deeper aqua lagoon |  |
| `lagoon_water_foam` | `#e9faf2` | 0.97 / 0.021 / 166 | H04 seafoam wash and tide line |  |
| `lagoon_water_glint` | `#fae6b7` | 0.93 / 0.065 / 88 | H04 warm sunlit caustic glint |  |
| `frost_lake_pale` | `#c2e8f8` | 0.91 / 0.045 / 225 | H05 frozen lake pale edge |  |
| `frost_lake_deep` | `#6ab8e4` | 0.75 / 0.1 / 235 | H05 frozen lake deep centre |  |
| `frost_lake_glint` | `#e7fbff` | 0.97 / 0.022 / 211 | H05 ice specular glint and frost rim |  |
| `frost_lake_crack` | `#daf6ff` | 0.96 / 0.032 / 219 | H05 sparse pale ice cracks |  |
| `sun_oasis_shallow` | `#80dfcd` | 0.84 / 0.095 / 180 | H06 oasis shallow turquoise |  |
| `sun_oasis_deep` | `#4ab9b2` | 0.72 / 0.101 / 189 | H06 oasis deeper teal |  |
| `sun_oasis_foam` | `#eafaf0` | 0.97 / 0.021 / 159 | H06 oasis foam and bank glint |  |
| `sun_oasis_glint` | `#f7deb1` | 0.91 / 0.065 / 82 | H06 sunlit water reflection sheen |  |
| `hush_surf` | `#63999D` | 0.65 / 0.057 / 202 | Forgotten Hollow surf | accent |
| `hush_deep` | `#304961` | 0.4 / 0.051 / 248 | Forgotten Hollow deep |  |
| `jade_surf` | `#68C7A4` | 0.76 / 0.105 / 167 | Oasis Ruins Sanctuary surf | accent |
| `jade_deep` | `#24766A` | 0.51 / 0.08 / 181 | Oasis Ruins Sanctuary deep |  |
| `mill_surf` | `#74BFEC` | 0.77 / 0.099 / 236 | Countryside Waterfall Village surf | accent |
| `mill_deep` | `#407DB4` | 0.57 / 0.106 / 248 | Countryside Waterfall Village deep |  |
| `matcha_surf` | `#8EBFA7` | 0.76 / 0.062 / 163 | Fantasy Tea Garden surf | accent |
| `matcha_deep` | `#406B62` | 0.49 / 0.05 / 179 | Fantasy Tea Garden deep |  |
| `rime_surf` | `#99DCFA` | 0.86 / 0.079 / 228 | Frostland Kingdom surf | accent |
| `rime_deep` | `#547CBC` | 0.59 / 0.109 / 259 | Frostland Kingdom deep |  |
| `rose_surf` | `#A8CEDA` | 0.83 / 0.044 / 219 | Pastel French Garden surf | accent |
| `rose_deep` | `#739BB0` | 0.67 / 0.054 / 231 | Pastel French Garden deep |  |
| `dune_surf` | `#41AFA5` | 0.69 / 0.1 / 187 | Golden Oasis surf | accent |
| `dune_deep` | `#205567` | 0.42 / 0.063 / 224 | Golden Oasis deep |  |
| `dusk_surf` | `#8BACEF` | 0.75 / 0.104 / 264 | Enchanted Twilight Forest surf | accent |
| `dusk_deep` | `#4C509B` | 0.47 / 0.12 / 278 | Enchanted Twilight Forest deep |  |
| `fern_surf` | `#80BE84` | 0.74 / 0.104 / 146 | Mossy Sanctuary surf | accent |
| `fern_deep` | `#326856` | 0.47 / 0.065 / 169 | Mossy Sanctuary deep |  |
| `forge_surf` | `#FFA35B` | 0.79 / 0.14 / 57 | Ember Valley surf | accent |
| `forge_deep` | `#B94B30` | 0.55 / 0.149 / 35 | Ember Valley deep |  |
| `luna_surf` | `#B5EFE5` | 0.91 / 0.06 / 183 | Alien Lunar Garden surf | accent |
| `luna_deep` | `#6390C9` | 0.64 / 0.099 / 255 | Alien Lunar Garden deep |  |
| `brass_surf` | `#78BFA9` | 0.75 / 0.079 / 172 | Clockwork Botanical Garden surf | accent |
| `brass_deep` | `#306D66` | 0.49 / 0.064 / 185 | Clockwork Botanical Garden deep |  |
| `geode_surf` | `#62D6EC` | 0.82 / 0.108 / 212 | Crystal Cavern surf | accent |
| `geode_deep` | `#4050A2` | 0.46 / 0.133 / 272 | Crystal Cavern deep |  |

#### creature

Collectible creature bodies, curls and buds

| Key | Hex | OKLCH L / C / h | Role |  |
|---|---|---|---|---|
| `curlet_peach` | `#FFC6A2` | 0.87 / 0.081 / 54 | Curlet body (Peach) |  |
| `curlet_peach_belly` | `#FFE6D2` | 0.94 / 0.038 / 61 | Curlet belly (Peach) |  |
| `curlet_peach_feet` | `#F5AA88` | 0.8 / 0.1 / 45 | Curlet feet (Peach) |  |
| `curlet_butter` | `#FFE09B` | 0.92 / 0.093 / 86 | Curlet body (Butter) |  |
| `curlet_butter_belly` | `#FFF2CF` | 0.96 / 0.048 / 90 | Curlet belly (Butter) |  |
| `curlet_butter_feet` | `#F4C278` | 0.84 / 0.108 / 76 | Curlet feet (Butter) |  |
| `curlet_lilac` | `#CDB9F2` | 0.82 / 0.082 / 301 | Curlet body (Lilac) |  |
| `curlet_lilac_belly` | `#EEE6FF` | 0.94 / 0.034 / 300 | Curlet belly (Lilac) |  |
| `curlet_lilac_feet` | `#B29CE3` | 0.74 / 0.103 / 298 | Curlet feet (Lilac) |  |
| `curlet_mint` | `#B6E8C9` | 0.89 / 0.067 / 158 | Curlet body (Mint) |  |
| `curlet_mint_belly` | `#E6F8EC` | 0.96 / 0.025 / 157 | Curlet belly (Mint) |  |
| `curlet_mint_feet` | `#93D3AE` | 0.81 / 0.084 / 159 | Curlet feet (Mint) |  |
| `curlet_sakura` | `#FFD1E2` | 0.9 / 0.056 / 354 | Curlet body (Sakura pearl) |  |
| `curlet_sakura_belly` | `#FFEDF4` | 0.96 / 0.021 / 352 | Curlet belly (Sakura pearl) |  |
| `curlet_sakura_feet` | `#F7AFCB` | 0.83 / 0.091 / 354 | Curlet feet (Sakura pearl) |  |
| `curlet_midnight` | `#6266A8` | 0.54 / 0.103 / 280 | Curlet body (Midnight) |  |
| `curlet_midnight_belly` | `#9094D6` | 0.69 / 0.097 / 281 | Curlet belly (Midnight) |  |
| `curlet_midnight_feet` | `#4E5290` | 0.46 / 0.1 / 279 | Curlet feet (Midnight) |  |
| `curlet_maple` | `#F6B47F` | 0.82 / 0.103 / 59 | Curlet body (Maple) |  |
| `curlet_maple_belly` | `#FFE0C2` | 0.92 / 0.052 / 66 | Curlet belly (Maple) |  |
| `curlet_maple_feet` | `#E58F69` | 0.73 / 0.117 / 44 | Curlet feet (Maple) |  |
| `curl_fern` | `#86D29A` | 0.8 / 0.11 / 152 | Fiddlehead curl (fern) |  |
| `curl_deep` | `#62B887` | 0.72 / 0.111 / 157 | Fiddlehead curl (deep fern) |  |
| `curl_pink` | `#F39CC0` | 0.79 / 0.112 / 354 | Fiddlehead curl (blossom) |  |
| `curl_sky` | `#A8E0F2` | 0.87 / 0.062 / 220 | Fiddlehead curl (sky) |  |
| `curl_maple` | `#E57C5C` | 0.7 / 0.138 / 38 | Fiddlehead curl (maple) |  |
| `bud_glow` | `#FFE48C` | 0.92 / 0.112 / 93 | Lantern bud (warm) |  |
| `bud_white` | `#FFF8E6` | 0.98 / 0.025 / 89 | Lantern bud (pearl) |  |
| `bud_mint` | `#C8F7D9` | 0.94 / 0.063 / 157 | Lantern bud (mint) |  |

#### face

Eyes, cheeks, mouths (shared by all creatures)

| Key | Hex | OKLCH L / C / h | Role |  |
|---|---|---|---|---|
| `face_ink` | `#3B2C40` | 0.32 / 0.04 / 318 | Eyes, mouth line |  |
| `face_ink_deep` | `#231C33` | 0.25 / 0.044 / 297 | Eyes on dark bodies |  |
| `cheek` | `#FF8FA1` | 0.77 / 0.136 / 10 | Blush |  |
| `cheek_soft` | `#FFA5B6` | 0.82 / 0.108 / 7 | Blush (light bodies) |  |
| `highlight` | `#FFFFFF` | 1 / 0 / 90 | Eye highlight |  |
| `mouth_inner` | `#C25A6E` | 0.6 / 0.134 / 10 | Open mouth |  |

#### sky

Backdrop gradients per time of day

| Key | Hex | OKLCH L / C / h | Role |  |
|---|---|---|---|---|
| `sky_day_top` | `#9FD3FF` | 0.85 / 0.082 / 245 | Day sky top |  |
| `sky_day_bottom` | `#E7F5FF` | 0.96 / 0.02 / 239 | Day sky horizon |  |
| `sky_dawn_top` | `#9EB1E8` | 0.77 / 0.082 / 270 | Dawn sky top |  |
| `sky_dawn_bottom` | `#FFD4BD` | 0.9 / 0.058 / 50 | Dawn horizon |  |
| `sky_golden_top` | `#A6B8E6` | 0.78 / 0.069 / 268 | Golden hour top |  |
| `sky_golden_bottom` | `#FFD7B0` | 0.9 / 0.068 / 66 | Golden hour horizon |  |
| `sky_dusk_top` | `#6D69B5` | 0.56 / 0.116 / 284 | Dusk top |  |
| `sky_dusk_bottom` | `#F2A7A9` | 0.8 / 0.089 / 17 | Dusk horizon |  |
| `sky_night_top` | `#161B3F` | 0.24 / 0.068 / 274 | Night top |  |
| `sky_night_bottom` | `#2E2C5F` | 0.32 / 0.088 / 282 | Night horizon |  |

#### light

Key, fill and hemisphere light colours

| Key | Hex | OKLCH L / C / h | Role |  |
|---|---|---|---|---|
| `sun_day` | `#FFF5E7` | 0.97 / 0.021 / 77 | Daylight key |  |
| `sun_warm` | `#FFE6C8` | 0.94 / 0.048 / 72 | Afternoon key |  |
| `sun_golden` | `#FFCF98` | 0.88 / 0.089 / 70 | Golden hour key |  |
| `sun_dawn` | `#FFBB9E` | 0.85 / 0.088 / 44 | Dawn key |  |
| `sun_dusk` | `#FFA28F` | 0.8 / 0.115 / 32 | Dusk key |  |
| `moon` | `#AFBCFF` | 0.81 / 0.096 / 276 | Moonlight key |  |
| `moonlight_silver` | `#D2DBF5` | 0.89 / 0.037 / 270 | Moonlight with the moon high: silver white, faintly blue |  |
| `moonlight_lavender` | `#A9A6E4` | 0.75 / 0.089 / 286 | Moonlight with the moon low: cool lavender toward soft indigo |  |
| `moonlight_indigo` | `#8F92D8` | 0.69 / 0.103 / 281 | Forgotten Hollow moonlight: muted indigo |  |
| `moonlight_ice` | `#D6E6FB` | 0.92 / 0.033 / 255 | Frostland moonlight: soft blue-white off snow and ice |  |
| `fill_cool` | `#C8D6FF` | 0.88 / 0.059 / 270 | Cool back/fill light |  |
| `hemi_day_sky` | `#D7EBFF` | 0.93 / 0.035 / 248 | Hemisphere sky (day) |  |
| `hemi_day_ground` | `#A9997A` | 0.69 / 0.047 / 84 | Hemisphere ground bounce (day) |  |
| `hemi_dawn_sky` | `#CBBEEA` | 0.83 / 0.062 / 299 | Hemisphere sky (dawn) |  |
| `hemi_dawn_ground` | `#8E7B76` | 0.6 / 0.025 / 35 | Hemisphere ground (dawn) |  |
| `hemi_golden_sky` | `#F1D8C6` | 0.9 / 0.037 / 58 | Hemisphere sky (golden) |  |
| `hemi_golden_ground` | `#8D7567` | 0.58 / 0.037 / 52 | Hemisphere ground (golden) |  |
| `hemi_dusk_sky` | `#A898D8` | 0.72 / 0.093 / 295 | Hemisphere sky (dusk) |  |
| `hemi_dusk_ground` | `#5C4C67` | 0.44 / 0.048 / 311 | Hemisphere ground (dusk) |  |
| `hemi_night_sky` | `#5762A6` | 0.52 / 0.108 / 275 | Hemisphere sky (night) |  |
| `hemi_night_ground` | `#2F2848` | 0.3 / 0.057 / 293 | Hemisphere ground (night) |  |
| `night_grade` | `#8E9EFF` | 0.73 / 0.142 / 275 | Moonlight grade tint (environment.nightGrade) |  |
| `glade_sun_sunrise` | `#FFB596` | 0.84 / 0.096 / 44 | Forest Glade sunrise key (peach-rose) |  |
| `glade_sun_morning` | `#FFEBCC` | 0.95 / 0.046 / 79 | Forest Glade morning key (soft warm) |  |
| `glade_sun_noon` | `#FFF7EC` | 0.98 / 0.017 / 76 | Forest Glade noon key (near-neutral) |  |
| `glade_sun_afternoon` | `#FFDDB2` | 0.92 / 0.067 / 73 | Forest Glade afternoon key (honey) |  |
| `glade_sun_golden` | `#FFB868` | 0.83 / 0.127 / 68 | Forest Glade golden-hour key (amber) |  |
| `glade_sun_sunset` | `#FF9463` | 0.77 / 0.144 / 45 | Forest Glade sunset key (apricot) |  |
| `glade_hemi_golden_sky` | `#B6BEEB` | 0.81 / 0.064 / 277 | Forest Glade golden-hour sky fill (cool lavender, complements the amber key) |  |
| `glade_hemi_golden_ground` | `#A4785A` | 0.61 / 0.07 / 55 | Forest Glade golden-hour ground bounce (warm) |  |
| `glade_hemi_sunset_sky` | `#C2A6CF` | 0.76 / 0.065 / 315 | Forest Glade sunset sky fill (rose-lavender) |  |
| `glade_hemi_sunset_ground` | `#7A5560` | 0.49 / 0.051 / 360 | Forest Glade sunset ground bounce (plum) |  |
| `glade_hemi_night_sky` | `#6874B4` | 0.58 / 0.1 / 275 | Forest Glade night sky fill (moonlit blue, a touch brighter for readability) |  |
| `glade_hemi_night_ground` | `#352E52` | 0.33 / 0.063 / 291 | Forest Glade night ground bounce |  |
| `glade_night_grade` | `#9BA9E6` | 0.75 / 0.09 / 274 | Forest Glade moonlight grade (softer, less saturated than night_grade) |  |
| `glade_cloud_cool` | `#B9C8F2` | 0.84 / 0.061 / 270 | Forest Glade cloud-shadow skylight (cool blue left where the sun is blocked) |  |
| `glade_trail` | `#F2F7C8` | 0.96 / 0.061 / 112 | Forest Glade trodden-grass multiplier (flattened blades catch the sky) |  |
| `glade_firefly_pool` | `#FFB85C` | 0.83 / 0.136 / 71 | Forest Glade warm pool of light under a firefly |  |
| `glade_dawn_mist` | `#F2F6FF` | 0.97 / 0.013 / 267 | Forest Glade dawn ground mist (lit by sky and sun at runtime) |  |
| `hush_sun` | `#FFD6A1` | 0.9 / 0.082 / 74 | Forgotten Hollow sun |  |
| `hush_sky` | `#9FAEDB` | 0.76 / 0.067 / 270 | Forgotten Hollow sky |  |
| `jade_sun` | `#FFE3B3` | 0.93 / 0.069 / 81 | Oasis Ruins Sanctuary sun |  |
| `jade_sky` | `#ACDDD6` | 0.86 / 0.052 / 186 | Oasis Ruins Sanctuary sky |  |
| `mill_sun` | `#FFF1CD` | 0.96 / 0.049 / 89 | Countryside Waterfall Village sun |  |
| `mill_sky` | `#B3E2FB` | 0.89 / 0.06 / 231 | Countryside Waterfall Village sky |  |
| `matcha_sun` | `#FFE8AF` | 0.94 / 0.077 / 89 | Fantasy Tea Garden sun |  |
| `matcha_sky` | `#CFDCC4` | 0.88 / 0.035 / 131 | Fantasy Tea Garden sky |  |
| `rime_sun` | `#F7F5FF` | 0.97 / 0.013 / 295 | Frostland Kingdom sun |  |
| `rime_sky` | `#BFCDF4` | 0.85 / 0.057 / 270 | Frostland Kingdom sky |  |
| `rose_sun` | `#FFF3DF` | 0.97 / 0.029 / 81 | Pastel French Garden sun |  |
| `rose_sky` | `#E9DAED` | 0.91 / 0.03 / 319 | Pastel French Garden sky |  |
| `dune_sun` | `#FFD993` | 0.9 / 0.097 / 82 | Golden Oasis sun |  |
| `dune_sky` | `#B5D9DF` | 0.86 / 0.039 / 209 | Golden Oasis sky |  |
| `dusk_sun` | `#FFE1F2` | 0.94 / 0.04 / 343 | Enchanted Twilight Forest sun |  |
| `dusk_sky` | `#BDB9FA` | 0.81 / 0.091 / 287 | Enchanted Twilight Forest sky |  |
| `fern_sun` | `#FFE9A4` | 0.94 / 0.09 / 92 | Mossy Sanctuary sun |  |
| `fern_sky` | `#B6DDB6` | 0.86 / 0.067 / 145 | Mossy Sanctuary sky |  |
| `forge_sun` | `#FFBC82` | 0.84 / 0.107 / 61 | Ember Valley sun |  |
| `forge_sky` | `#C097A1` | 0.72 / 0.051 / 2 | Ember Valley sky |  |
| `luna_sun` | `#FFE9FA` | 0.96 / 0.033 / 334 | Alien Lunar Garden sun |  |
| `luna_sky` | `#B2D9F0` | 0.86 / 0.052 / 234 | Alien Lunar Garden sky |  |
| `brass_sun` | `#FFDB9E` | 0.91 / 0.087 / 80 | Clockwork Botanical Garden sun |  |
| `brass_sky` | `#A4CFBD` | 0.82 / 0.052 / 168 | Clockwork Botanical Garden sky |  |
| `geode_sun` | `#E7DBFF` | 0.91 / 0.05 / 301 | Crystal Cavern sun |  |
| `geode_sky` | `#A1C5F3` | 0.81 / 0.076 / 255 | Crystal Cavern sky |  |

#### vfx

Particles, ambient life, glow

| Key | Hex | OKLCH L / C / h | Role |  |
|---|---|---|---|---|
| `firefly` | `#E9FF9E` | 0.96 / 0.123 / 119 | Firefly glow | accent |
| `cloud` | `#FFFFFF` | 1 / 0 / 90 | Clouds |  |
| `butterfly_a` | `#FFB3CF` | 0.85 / 0.095 / 356 | Butterfly wings |  |
| `butterfly_b` | `#B9D7FF` | 0.87 / 0.064 / 256 | Butterfly wings |  |
| `butterfly_c` | `#FFE08C` | 0.91 / 0.109 / 90 | Butterfly wings |  |
| `bird_body` | `#8DB6E8` | 0.77 / 0.085 / 254 | Songbird body |  |
| `bird_belly` | `#FFF1DE` | 0.96 / 0.029 / 76 | Songbird belly |  |
| `bird_beak` | `#FFB561` | 0.83 / 0.132 / 68 | Songbird beak |  |
| `emote_heart` | `#FF8FA8` | 0.78 / 0.137 / 6 | Heart emote |  |
| `emote_ink` | `#4A3A55` | 0.38 / 0.049 / 311 | Emote outlines |  |
| `dew` | `#8FD8F0` | 0.84 / 0.08 / 221 | Dewdrop currency |  |
| `lantern_glow` | `#FFF0B8` | 0.95 / 0.073 / 95 | Warm garden lantern and Moonbell inner glow |  |
| `frost_crystal_aqua` | `#80d8ee` | 0.83 / 0.09 / 216 | H05 aqua ice crystal |  |
| `frost_crystal_blue` | `#5aaee5` | 0.72 / 0.115 / 240 | H05 blue ice crystal |  |
| `frost_crystal_lilac` | `#c1b3ef` | 0.8 / 0.085 / 295 | H05 lavender ice crystal |  |
| `frost_window_glow` | `#fdcc6e` | 0.87 / 0.125 / 82 | H05 warm amber window/honey light |  |
| `frost_window_soft` | `#ffe5af` | 0.93 / 0.075 / 85 | H05 soft warm interior glow |  |
| `frost_ember_orange` | `#ff9955` | 0.78 / 0.148 / 52 | H05 hearth warm orange flame |  |
| `frost_ember_gold` | `#ffd173` | 0.88 / 0.124 / 84 | H05 hearth golden core and embers |  |
| `frost_ember_red` | `#f47d67` | 0.72 / 0.15 / 32 | H05 hearth coral-red tongue |  |
| `frost_smoke` | `#aab9ce` | 0.78 / 0.034 / 257 | H05 pale hearth smoke |  |
| `sun_dust_gold` | `#ecd4ab` | 0.88 / 0.06 / 81 | H06 warm drifting sand dust |  |
| `sun_dust_peach` | `#ecc1a2` | 0.84 / 0.065 / 57 | H06 peach low dust accent |  |
| `glade_ray_gold` | `#FF9648` | 0.77 / 0.155 / 54 | Forest Glade sun shaft warm amber silk at the canopy |  |
| `glade_ray_champagne` | `#FFD48A` | 0.89 / 0.104 / 80 | Forest Glade sun shaft pale champagne where it dissolves |  |
| `glade_ray_mote` | `#FFE08F` | 0.91 / 0.106 / 89 | Forest Glade sunlit pollen motes inside the shafts |  |

#### backdrop

Studio presentation backdrops

| Key | Hex | OKLCH L / C / h | Role |  |
|---|---|---|---|---|
| `backdrop_navy_top` | `#0C1236` | 0.2 / 0.07 / 271 | Navy reference backdrop (tile-art) |  |
| `backdrop_navy_bottom` | `#1C2357` | 0.28 / 0.094 / 273 | Navy reference backdrop |  |
| `backdrop_pink_top` | `#E3A6B0` | 0.79 / 0.073 / 8 | Pink reference backdrop (mon-concepts) |  |
| `backdrop_pink_bottom` | `#D58F9B` | 0.72 / 0.086 / 8 | Pink reference backdrop |  |
| `backdrop_cream_top` | `#FBF6EE` | 0.97 / 0.012 / 80 | Cream studio backdrop |  |
| `backdrop_cream_bottom` | `#EADFCF` | 0.91 / 0.025 / 77 | Cream studio backdrop |  |

#### ui

Interface and rarity colours

| Key | Hex | OKLCH L / C / h | Role |  |
|---|---|---|---|---|
| `rarity_common` | `#B9C3CC` | 0.81 / 0.017 / 245 | Rarity: common |  |
| `rarity_uncommon` | `#8FD6A0` | 0.81 / 0.104 / 151 | Rarity: uncommon |  |
| `rarity_rare` | `#8CC2F5` | 0.8 / 0.092 / 248 | Rarity: rare |  |
| `rarity_epic` | `#C39BF2` | 0.76 / 0.128 / 305 | Rarity: epic |  |
| `rarity_legendary` | `#FFCB6B` | 0.87 / 0.128 / 81 | Rarity: legendary | accent |
| `base_white` | `#FFFFFF` | 1 / 0 / 90 | Neutral base for materials whose hue comes from vertex/instance colours |  |

#### hazard

Lava pools and the basalt bed under them

| Key | Hex | OKLCH L / C / h | Role |  |
|---|---|---|---|---|
| `lava_core` | `#FFEB73` | 0.93 / 0.142 / 100 | Lava pool bright molten core |  |
| `lava_hot` | `#FF851F` | 0.74 / 0.179 / 53 | Lava pool hot glow | accent |
| `lava_crust` | `#43241F` | 0.3 / 0.049 / 30 | Lava pool cooling crust |  |
<!-- bible:end palette-table -->

## Materials

- **Soft matte.** No material is metallic and roughness stays high; only small details are allowed to be glossier,
  and a little sheen is the usual highlight. The tables below show every value.
- **One world shader.** All materials are patched with the same shader chunk: GPU wind and gusts for foliage,
  creature push for grass, impulse shakes when a tree is touched, cloud shadows and the night grade. A material
  never ships its own bespoke shader.
- **Materials are data.** `materials.json` is the library; objects and tiles reference materials by key, and a
  material can extend another. Changing one updates every user live in the Studio.
- **Finishes present rarity.** Creature finishes are surface treatments (vinyl, velvet, pearl and starlit today)
  that make a rare creature feel special without changing its form or its silhouette.

<!-- bible:begin materials-table -->
> Generated from `content/materials.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Material | Extends | Type | Colour | Roughness | Metalness | Sheen | Clearcoat | Emissive | Wind | Note |
|---|---|---|---|---|---|---|---|---|---|---|
| `grass_cap` |  |  | grass_top | 0.96 |  |  |  |  |  |  |
| `soil` |  |  | soil | 0.92 |  |  |  |  |  |  |
| `sand` |  |  | sand | 0.9 |  |  |  |  |  |  |
| `path_stone` |  |  | path_stone | 0.82 |  |  |  |  |  |  |
| `path_stone_alt` |  |  | path_stone_alt | 0.85 |  |  |  |  |  |  |
| `stone` |  |  | stone | 0.8 |  |  |  |  |  |  |
| `stone_light` |  |  | stone_light | 0.8 |  |  |  |  |  |  |
| `stone_dark` |  |  | stone_dark | 0.82 |  |  |  |  |  |  |
| `moss` |  |  | moss | 0.95 |  |  |  |  |  |  |
| `bark` |  |  | bark | 0.86 |  |  |  |  |  |  |
| `bark_dark` |  |  | bark_dark | 0.88 |  |  |  |  |  |  |
| `bridge_wood` |  |  | bridge_wood | 0.76 |  |  |  |  |  |  |
| `bridge_wood_dark` |  |  | bridge_wood_dark | 0.8 |  |  |  |  |  |  |
| `lantern_globe` |  |  | lantern_glow | 0.38 |  |  |  | bud_glow × 0.45 |  |  |
| `nest_dome` |  |  | nest_dome | 0.82 |  |  |  |  |  |  |
| `nest_dome_shade` |  |  | nest_dome_shade | 0.85 |  |  |  |  |  |  |
| `nest_basket` |  |  | nest_basket | 0.84 |  |  |  |  |  |  |
| `nest_cushion` |  | physical | nest_cushion | 0.78 |  | 0.55 |  |  |  |  |
| `moonbell_bark` |  |  | moonbell_bark | 0.78 |  |  |  |  |  |  |
| `moonbell_petal` |  |  | moonbell_lavender | 0.62 |  |  |  | moonbell_lavender × 0.08 |  |  |
| `leaf_moonbell_petal` | moonbell_petal |  |  |  |  |  |  |  |  |  |
| `leaf_moonbell_glow` |  |  | lantern_glow | 0.45 |  |  |  | bud_glow × 0.35 |  |  |
| `lavender_sprout` |  |  | moonbell_lavender_deep | 0.74 |  |  |  |  |  |  |
| `mush_lavender` |  |  | moonbell_lavender | 0.58 |  |  |  |  |  |  |
| `mush_lavender_deep` |  |  | moonbell_lavender_deep | 0.6 |  |  |  |  |  |  |
| `mush_pink` |  |  | flower_pink | 0.58 |  |  |  |  |  |  |
| `waterfall_sheet` |  |  | water_shallow | 0.24 |  |  |  | water_shallow × 0.1 |  |  |
| `waterfall_foam` |  |  | water_foam | 0.52 |  |  |  | water_foam × 0.08 |  |  |
| `wood_ring` |  |  | wood_ring | 0.8 |  |  |  |  |  |  |
| `leaf_a` |  |  | leaf_green_a | 0.78 |  |  |  |  |  |  |
| `leaf_b` |  |  | leaf_green_b | 0.78 |  |  |  |  |  |  |
| `leaf_c` |  |  | leaf_green_c | 0.8 |  |  |  |  |  |  |
| `leaf_autumn_a` | leaf_a |  | leaf_autumn_a |  |  |  |  |  |  |  |
| `leaf_autumn_b` | leaf_b |  | leaf_autumn_b |  |  |  |  |  |  |  |
| `leaf_autumn_c` | leaf_c |  | leaf_autumn_c |  |  |  |  |  |  |  |
| `leaf_sakura_a` | leaf_a |  | leaf_sakura_a |  |  |  |  |  |  |  |
| `leaf_sakura_b` | leaf_b |  | leaf_sakura_b |  |  |  |  |  |  |  |
| `leaf_sakura_c` | leaf_c |  | leaf_sakura_c |  |  |  |  |  |  |  |
| `blossom` |  |  | flower_white | 0.7 |  |  |  |  |  |  |
| `pine_a` |  |  | pine_a | 0.8 |  |  |  |  |  |  |
| `pine_b` |  |  | pine_b | 0.8 |  |  |  |  |  |  |
| `bush_a` |  |  | bush_a | 0.8 |  |  |  |  |  |  |
| `bush_b` |  |  | bush_b | 0.8 |  |  |  |  |  |  |
| `berry` |  |  | berry | 0.45 |  |  |  |  |  |  |
| `mush_cap` |  |  | mush_cap | 0.55 |  |  |  |  |  |  |
| `mush_spot` |  |  | mush_spot | 0.6 |  |  |  | mush_spot × 0 |  |  |
| `mush_stem` |  |  | mush_stem | 0.75 |  |  |  |  |  |  |
| `glowcap` |  |  | glowcap | 0.5 |  |  |  | glowcap × 0.05 |  |  |
| `glowcap_spot` |  |  | glowcap_spot | 0.5 |  |  |  | glowcap_spot × 0.1 |  |  |
| `petal` |  |  | flower_pink | 0.7 |  |  |  |  |  |  |
| `petal_white` | petal |  | flower_white |  |  |  |  |  |  |  |
| `petal_yellow` | petal |  | flower_yellow |  |  |  |  |  |  |  |
| `petal_lilac` | petal |  | flower_lilac |  |  |  |  |  |  |  |
| `petal_coral` | petal |  | flower_coral |  |  |  |  |  |  |  |
| `flower_center` |  |  | flower_center | 0.65 |  |  |  |  |  |  |
| `stem` |  |  | grass_shade | 0.85 |  |  |  |  |  |  |
| `reed` |  |  | reed | 0.85 |  |  |  |  |  |  |
| `reed_head` |  |  | reed_head | 0.9 |  |  |  |  |  |  |
| `lily_pad` |  |  | lily_pad | 0.55 |  |  |  |  |  |  |
| `lily_flower` |  |  | lily_flower | 0.6 |  |  |  |  |  |  |
| `grass_tuft_a` |  |  | grass_tuft_a | 0.9 |  |  |  |  | 1 |  |
| `grass_tuft_b` |  |  | grass_tuft_b | 0.9 |  |  |  |  | 1 |  |
| `face_ink` |  |  | face_ink | 0.3 |  |  |  |  |  |  |
| `highlight` |  |  | highlight | 0.4 |  |  |  | highlight × 0.35 |  |  |
| `cheek` |  |  | cheek | 0.7 |  |  |  |  |  |  |
| `mouth_inner` |  |  | mouth_inner | 0.6 |  |  |  |  |  |  |
| `cloud` |  |  | cloud | 1 |  |  |  | cloud × 0.12 |  |  |
| `scatter_white` |  |  | base_white | 0.85 |  |  |  |  |  | Instanced scatter (grass, pebbles, stems): hue comes from palette-driven instance/vertex colours |
| `scatter_blade` |  |  | base_white | 0.85 |  |  |  |  |  | Instanced grass tufts: scatter_white plus snow burying the blade bases and dusting the tips |
| `scatter_petal` |  |  | base_white | 0.7 |  |  |  |  |  | Instanced flower heads: hue = palette flower colour per instance |
| `vermilion_wood` |  |  | vermilion_wood | 0.72 |  |  |  |  |  |  |
| `vermilion_wood_dark` |  |  | vermilion_wood_dark | 0.76 |  |  |  |  |  |  |
| `roof_slate` |  |  | roof_slate | 0.8 |  |  |  |  |  |  |
| `roof_slate_dark` |  |  | roof_slate_dark | 0.84 |  |  |  |  |  |  |
| `roof_coral` |  |  | roof_coral | 0.78 |  |  |  |  |  |  |
| `roof_coral_dark` |  |  | roof_coral_dark | 0.82 |  |  |  |  |  |  |
| `plaster_cream` |  |  | plaster_cream | 0.88 |  |  |  |  |  |  |
| `bamboo_green` |  |  | bamboo_green | 0.62 |  |  |  |  |  |  |
| `bamboo_dark` |  |  | bamboo_dark | 0.68 |  |  |  |  |  |  |
| `bamboo_leaf` |  |  | bamboo_leaf | 0.72 |  |  |  |  |  |  |
| `basin_stone` |  |  | basin_stone | 0.86 |  |  |  |  |  |  |
| `basin_stone_dark` |  |  | basin_stone_dark | 0.88 |  |  |  |  |  |  |
| `zen_sand` |  |  | zen_sand | 0.92 |  |  |  |  |  |  |
| `zen_sand_dark` |  |  | zen_sand_dark | 0.92 |  |  |  |  |  |  |
| `koi_white` |  |  | koi_white | 0.36 |  |  |  |  |  |  |
| `koi_orange` |  |  | koi_orange | 0.38 |  |  |  |  |  |  |
| `koi_dark` |  |  | koi_dark | 0.3 |  |  |  |  |  |  |
| `basin_water` |  |  | water_shallow | 0.16 |  |  |  | water_shallow × 0.1 |  |  |
| `pumpkin_orange` |  |  | pumpkin_orange | 0.6 |  |  |  |  |  |  |
| `pumpkin_orange_dark` |  |  | pumpkin_orange_dark | 0.68 |  |  |  |  |  |  |
| `pumpkin_stem` |  |  | pumpkin_stem | 0.82 |  |  |  |  |  |  |
| `rope_tan` |  |  | rope_tan | 0.88 |  |  |  |  |  |  |
| `acorn_nut` |  |  | acorn_nut | 0.52 |  |  |  |  |  |  |
| `acorn_cap` |  |  | acorn_cap | 0.84 |  |  |  |  |  |  |
| `hollow_bark_shadow` |  |  | hollow_bark_shadow | 0.9 |  |  |  |  |  |  |
| `autumn_waterfall_sheet` | waterfall_sheet |  | autumn_water_shallow |  |  |  |  | autumn_water_shallow × 1 |  |  |
| `autumn_basin_water` | basin_water |  | autumn_water_shallow |  |  |  |  | autumn_water_shallow × 1 |  |  |
| `lagoon_sand_cap` |  |  | lagoon_sand | 0.86 |  |  |  |  |  |  |
| `lagoon_sandstone` |  |  | lagoon_sandstone | 0.9 |  |  |  |  |  |  |
| `lagoon_driftwood` |  |  | driftwood_tan | 0.82 |  |  |  |  |  |  |
| `coral_pink` |  |  | coral_pink | 0.56 |  |  |  |  |  |  |
| `coral_rose` |  |  | coral_rose | 0.58 |  |  |  |  |  |  |
| `coral_peach` |  |  | coral_peach | 0.56 |  |  |  |  |  |  |
| `coral_gold` |  |  | coral_gold | 0.56 |  |  |  |  |  |  |
| `coral_lilac` |  |  | coral_lilac | 0.58 |  |  |  |  |  |  |
| `coral_lavender` |  |  | coral_lavender | 0.58 |  |  |  |  |  |  |
| `coral_aqua` |  |  | coral_aqua | 0.56 |  |  |  |  |  |  |
| `coral_mint` |  |  | coral_mint | 0.58 |  |  |  |  |  |  |
| `coral_coral` |  |  | coral_coral | 0.56 |  |  |  |  |  |  |
| `shell_pink` |  |  | shell_pink | 0.5 |  |  |  |  |  |  |
| `shell_blush` |  |  | shell_blush | 0.46 |  |  |  |  |  |  |
| `shell_cream` |  |  | shell_cream | 0.58 |  |  |  |  |  |  |
| `shell_peach` |  |  | shell_peach | 0.5 |  |  |  |  |  |  |
| `shell_rose` |  |  | shell_rose | 0.52 |  |  |  |  |  |  |
| `pearl_white` |  |  | pearl_white | 0.38 |  |  |  |  |  |  |
| `seaweed_a` |  |  | seaweed_a | 0.66 |  |  |  |  |  |  |
| `seaweed_b` |  |  | seaweed_b | 0.68 |  |  |  |  |  |  |
| `seaweed_c` |  |  | seaweed_c | 0.68 |  |  |  |  |  |  |
| `frost_snow_cap` |  |  | frost_snow_top | 0.84 |  |  |  |  |  |  |
| `frost_snow` |  |  | frost_snow_top | 0.82 |  |  |  |  |  |  |
| `frost_snow_shade` |  |  | frost_snow_shade | 0.86 |  |  |  |  |  |  |
| `frost_slate` |  |  | frost_slate_body | 0.84 |  |  |  |  |  |  |
| `frost_slate_light` |  |  | frost_slate_light | 0.82 |  |  |  |  |  |  |
| `frost_igloo_block` |  |  | frost_snow_shade | 0.72 |  |  |  |  |  |  |
| `frost_roof_timber` |  |  | frost_roof_warm | 0.78 |  |  |  |  |  |  |
| `frost_pine_deep` |  |  | frost_pine_deep | 0.8 |  |  |  |  |  |  |
| `frost_pine_mid` |  |  | frost_pine_mid | 0.8 |  |  |  |  |  |  |
| `frost_holly` |  |  | frost_holly | 0.74 |  |  |  |  |  |  |
| `frost_berry` |  |  | frost_berry | 0.55 |  |  |  |  |  |  |
| `frost_crystal_aqua` |  |  | frost_crystal_aqua | 0.27 |  |  |  | frost_crystal_aqua × 0.12 |  |  |
| `frost_crystal_blue` |  |  | frost_crystal_blue | 0.25 |  |  |  | frost_crystal_blue × 0.1 |  |  |
| `frost_crystal_lilac` |  |  | frost_crystal_lilac | 0.29 |  |  |  | frost_crystal_lilac × 0.08 |  |  |
| `frost_window_warm` |  |  | frost_window_glow | 0.36 |  |  |  | frost_window_glow × 0.85 |  |  |
| `frost_interior_warm` |  |  | frost_window_soft | 0.62 |  |  |  | frost_window_glow × 0.32 |  |  |
| `frost_ember_orange` |  |  | frost_ember_orange | 0.55 |  |  |  | frost_ember_orange × 0.9 |  |  |
| `frost_ember_gold` |  |  | frost_ember_gold | 0.5 |  |  |  | frost_ember_gold × 1.1 |  |  |
| `frost_ember_red` |  |  | frost_ember_red | 0.56 |  |  |  | frost_ember_red × 0.8 |  |  |
| `sun_sand_cap` |  |  | sun_sand_top | 0.86 |  |  |  |  |  |  |
| `sun_sandstone_body` |  |  | sun_sandstone_body | 0.9 |  |  |  |  |  |  |
| `sun_sandstone_light` |  |  | sun_sandstone_light | 0.82 |  |  |  |  |  |  |
| `sun_sandstone_mid` |  |  | sun_sandstone_mid | 0.84 |  |  |  |  |  |  |
| `sun_sandstone_dark` |  |  | sun_sandstone_dark | 0.86 |  |  |  |  |  |  |
| `sun_terracotta` |  |  | sun_terracotta | 0.76 |  |  |  |  |  |  |
| `sun_terracotta_dark` |  |  | sun_terracotta_dark | 0.8 |  |  |  |  |  |  |
| `sun_peach` |  |  | sun_peach | 0.82 |  |  |  |  |  |  |
| `sun_ivory_plaster` |  |  | sun_ivory | 0.86 |  |  |  |  |  |  |
| `sun_gold` |  |  | sun_gold | 0.46 |  |  |  |  |  |  |
| `sun_gold_deep` |  |  | sun_gold_deep | 0.5 |  |  |  |  |  |  |
| `sun_coral_fabric` |  |  | sun_coral | 0.82 |  |  |  |  |  |  |
| `sun_ivory_fabric` |  |  | sun_ivory | 0.86 |  |  |  |  |  |  |
| `sun_sage_dark` |  |  | sun_sage_dark | 0.78 |  |  |  |  |  |  |
| `sun_sage_mid` |  |  | sun_sage_mid | 0.76 |  |  |  |  |  |  |
| `sun_sage_light` |  |  | sun_sage_light | 0.76 |  |  |  |  |  |  |
| `sun_cactus` |  |  | sun_cactus_green | 0.68 |  |  |  |  |  |  |
| `sun_succulent_teal` |  |  | sun_succulent_teal | 0.6 |  |  |  |  |  |  |
| `sun_succulent_rose` |  |  | sun_succulent_rose | 0.58 |  |  |  |  |  |  |
| `sun_succulent_lilac` |  |  | sun_succulent_lilac | 0.6 |  |  |  |  |  |  |
| `sun_flower_gold` |  |  | sun_flower_gold | 0.62 |  |  |  |  |  |  |
| `sun_flower_peach` |  |  | sun_flower_peach | 0.62 |  |  |  |  |  |  |
| `sun_flower_ivory` |  |  | sun_flower_ivory | 0.62 |  |  |  |  |  |  |
| `sun_bone_ivory` |  |  | sun_ivory | 0.72 |  |  |  |  |  |  |
| `sun_pottery_teal` |  |  | sun_succulent_teal | 0.55 |  |  |  |  |  |  |
| `sun_amber_glow` |  |  | sun_flower_gold | 0.38 |  |  |  | sun_flower_gold × 0.72 |  |  |
| `sun_coral_fabric_rug` |  |  | sun_coral | 0.9 |  |  |  |  |  |  |
| `moonbell_terrain_cap` | grass_cap |  |  |  |  |  |  |  |  |  |
| `moonbell_terrain_body` | soil |  |  |  |  |  |  |  |  |  |
| `moonbell_terrain_shelf` | sand |  |  |  |  |  |  |  |  |  |
| `sakura_terrain_cap` | grass_cap |  |  |  |  |  |  |  |  |  |
| `sakura_terrain_body` | soil |  |  |  |  |  |  |  |  |  |
| `sakura_terrain_shelf` | sand |  |  |  |  |  |  |  |  |  |
| `autumn_terrain_cap` | grass_cap |  |  |  |  |  |  |  |  |  |
| `autumn_terrain_body` | soil |  |  |  |  |  |  |  |  |  |
| `autumn_terrain_shelf` | sand |  |  |  |  |  |  |  |  |  |
| `lagoon_terrain_shelf` | sand |  |  |  |  |  |  |  |  |  |
| `frost_terrain_shelf` | sand |  |  |  |  |  |  |  |  |  |
| `sun_terrain_shelf` | sand |  |  |  |  |  |  |  |  |  |
| `hush_terrain_cap` | grass_cap |  | hush_lit |  |  |  |  |  |  |  |
| `hush_terrain_body` | soil |  | hush_shade |  |  |  |  |  |  |  |
| `hush_terrain_shelf` | sand |  | hush_stone |  |  |  |  |  |  |  |
| `hush_glaze_wall` | stone |  | hush_stone |  |  |  |  |  |  |  |
| `hush_glaze_step` | stone_light |  | hush_lit |  |  |  |  |  |  |  |
| `hush_glaze_foot` | stone_dark |  | hush_earth |  |  |  |  |  |  |  |
| `hush_glaze_rail` | bridge_wood |  | hush_trim |  |  |  |  |  |  |  |
| `hush_glaze_sprig` | bush_a |  | hush_grass |  |  |  |  |  |  |  |
| `hush_glaze_leaf` | bush_b |  | hush_crown |  |  |  |  |  |  |  |
| `hush_glaze_bloom` | petal |  | hush_petal |  |  |  |  | hush_petal × 0.22 |  |  |
| `hush_glaze_water` | waterfall_sheet |  | hush_surf |  |  |  |  | hush_surf × 0.14 |  |  |
| `hush_glaze_foam` | waterfall_foam |  | hush_sun |  |  |  |  |  |  |  |
| `hush_glaze_gilt` | sun_gold |  | hush_petal | 0.56 | 0.37 |  |  |  |  |  |
| `jade_terrain_cap` | grass_cap |  | jade_lit |  |  |  |  |  |  |  |
| `jade_terrain_body` | soil |  | jade_shade |  |  |  |  |  |  |  |
| `jade_terrain_shelf` | sand |  | jade_stone |  |  |  |  |  |  |  |
| `jade_glaze_wall` | stone |  | jade_stone |  |  |  |  |  |  |  |
| `jade_glaze_step` | stone_light |  | jade_lit |  |  |  |  |  |  |  |
| `jade_glaze_foot` | stone_dark |  | jade_earth |  |  |  |  |  |  |  |
| `jade_glaze_rail` | bridge_wood |  | jade_trim |  |  |  |  |  |  |  |
| `jade_glaze_sprig` | bush_a |  | jade_grass |  |  |  |  |  |  |  |
| `jade_glaze_leaf` | bush_b |  | jade_crown |  |  |  |  |  |  |  |
| `jade_glaze_bloom` | petal |  | jade_petal |  |  |  |  |  |  |  |
| `jade_glaze_water` | waterfall_sheet |  | jade_surf |  |  |  |  | jade_surf × 0.14 |  |  |
| `jade_glaze_foam` | waterfall_foam |  | jade_sun |  |  |  |  |  |  |  |
| `mill_terrain_cap` | grass_cap |  | mill_lit |  |  |  |  |  |  |  |
| `mill_terrain_body` | soil |  | mill_shade |  |  |  |  |  |  |  |
| `mill_terrain_shelf` | sand |  | mill_stone |  |  |  |  |  |  |  |
| `mill_glaze_wall` | stone |  | mill_stone |  |  |  |  |  |  |  |
| `mill_glaze_step` | stone_light |  | mill_lit |  |  |  |  |  |  |  |
| `mill_glaze_foot` | stone_dark |  | mill_earth |  |  |  |  |  |  |  |
| `mill_glaze_rail` | bridge_wood |  | mill_trim |  |  |  |  |  |  |  |
| `mill_glaze_sprig` | bush_a |  | mill_grass |  |  |  |  |  |  |  |
| `mill_glaze_leaf` | bush_b |  | mill_crown |  |  |  |  |  |  |  |
| `mill_glaze_bloom` | petal |  | mill_petal |  |  |  |  |  |  |  |
| `mill_glaze_water` | waterfall_sheet |  | mill_surf |  |  |  |  | mill_surf × 0.14 |  |  |
| `mill_glaze_foam` | waterfall_foam |  | mill_sun |  |  |  |  |  |  |  |
| `matcha_terrain_cap` | grass_cap |  | matcha_lit |  |  |  |  |  |  |  |
| `matcha_terrain_body` | soil |  | matcha_shade |  |  |  |  |  |  |  |
| `matcha_terrain_shelf` | sand |  | matcha_stone |  |  |  |  |  |  |  |
| `matcha_glaze_wall` | stone |  | matcha_stone |  |  |  |  |  |  |  |
| `matcha_glaze_step` | stone_light |  | matcha_lit |  |  |  |  |  |  |  |
| `matcha_glaze_foot` | stone_dark |  | matcha_earth |  |  |  |  |  |  |  |
| `matcha_glaze_rail` | bridge_wood |  | matcha_trim |  |  |  |  |  |  |  |
| `matcha_glaze_sprig` | bush_a |  | matcha_grass |  |  |  |  |  |  |  |
| `matcha_glaze_leaf` | bush_b |  | matcha_crown |  |  |  |  |  |  |  |
| `matcha_glaze_bloom` | petal |  | matcha_petal |  |  |  |  |  |  |  |
| `matcha_glaze_water` | waterfall_sheet |  | matcha_surf |  |  |  |  | matcha_surf × 0.14 |  |  |
| `matcha_glaze_foam` | waterfall_foam |  | matcha_sun |  |  |  |  |  |  |  |
| `rime_terrain_cap` | grass_cap |  | rime_lit |  |  |  |  |  |  |  |
| `rime_terrain_body` | soil |  | rime_shade |  |  |  |  |  |  |  |
| `rime_terrain_shelf` | sand |  | rime_stone |  |  |  |  |  |  |  |
| `rime_glaze_wall` | stone |  | rime_stone |  |  |  |  |  |  |  |
| `rime_glaze_step` | stone_light |  | rime_lit |  |  |  |  |  |  |  |
| `rime_glaze_foot` | stone_dark |  | rime_earth |  |  |  |  |  |  |  |
| `rime_glaze_rail` | bridge_wood |  | rime_trim |  |  |  |  |  |  |  |
| `rime_glaze_sprig` | bush_a |  | rime_grass |  |  |  |  |  |  |  |
| `rime_glaze_leaf` | bush_b |  | rime_crown |  |  |  |  |  |  |  |
| `rime_glaze_bloom` | petal |  | rime_petal |  |  |  |  |  |  |  |
| `rime_glaze_water` | waterfall_sheet |  | rime_surf |  |  |  |  | rime_surf × 0.14 |  |  |
| `rime_glaze_foam` | waterfall_foam |  | rime_sun |  |  |  |  |  |  |  |
| `rime_glaze_aqua` | frost_crystal_aqua |  | rime_surf |  |  |  |  | rime_surf × 0.16 |  |  |
| `rime_glaze_blue` | frost_crystal_blue |  | rime_sky |  |  |  |  | rime_sky × 0.16 |  |  |
| `rime_glaze_lilac` | frost_crystal_lilac |  | rime_petal |  |  |  |  | rime_petal × 0.16 |  |  |
| `rose_terrain_cap` | grass_cap |  | rose_lit |  |  |  |  |  |  |  |
| `rose_terrain_body` | soil |  | rose_shade |  |  |  |  |  |  |  |
| `rose_terrain_shelf` | sand |  | rose_stone |  |  |  |  |  |  |  |
| `rose_glaze_wall` | stone |  | rose_stone |  |  |  |  |  |  |  |
| `rose_glaze_step` | stone_light |  | rose_sun |  |  |  |  |  |  |  |
| `rose_glaze_foot` | stone_dark |  | rose_earth |  |  |  |  |  |  |  |
| `rose_glaze_rail` | bridge_wood |  | rose_stone |  |  |  |  |  |  |  |
| `rose_glaze_sprig` | bush_a |  | rose_grass |  |  |  |  |  |  |  |
| `rose_glaze_leaf` | bush_b |  | rose_crown |  |  |  |  |  |  |  |
| `rose_glaze_bloom` | petal |  | rose_petal |  |  |  |  |  |  |  |
| `rose_glaze_water` | waterfall_sheet |  | rose_surf |  |  |  |  | rose_surf × 0.14 |  |  |
| `rose_glaze_foam` | waterfall_foam |  | rose_sun |  |  |  |  |  |  |  |
| `dune_terrain_cap` | grass_cap |  | dune_lit |  |  |  |  |  |  |  |
| `dune_terrain_body` | soil |  | dune_shade |  |  |  |  |  |  |  |
| `dune_terrain_shelf` | sand |  | dune_stone |  |  |  |  |  |  |  |
| `dune_glaze_wall` | stone |  | dune_stone |  |  |  |  |  |  |  |
| `dune_glaze_step` | stone_light |  | dune_lit |  |  |  |  |  |  |  |
| `dune_glaze_foot` | stone_dark |  | dune_earth |  |  |  |  |  |  |  |
| `dune_glaze_rail` | bridge_wood |  | dune_trim |  |  |  |  |  |  |  |
| `dune_glaze_sprig` | bush_a |  | dune_grass |  |  |  |  |  |  |  |
| `dune_glaze_leaf` | bush_b |  | dune_crown |  |  |  |  |  |  |  |
| `dune_glaze_bloom` | petal |  | dune_petal |  |  |  |  |  |  |  |
| `dune_glaze_water` | waterfall_sheet |  | dune_surf |  |  |  |  | dune_surf × 0.14 |  |  |
| `dune_glaze_foam` | waterfall_foam |  | dune_sun |  |  |  |  |  |  |  |
| `dusk_terrain_cap` | grass_cap |  | dusk_lit |  |  |  |  |  |  |  |
| `dusk_terrain_body` | soil |  | dusk_shade |  |  |  |  |  |  |  |
| `dusk_terrain_shelf` | sand |  | dusk_stone |  |  |  |  |  |  |  |
| `dusk_glaze_wall` | stone |  | dusk_stone |  |  |  |  |  |  |  |
| `dusk_glaze_step` | stone_light |  | dusk_lit |  |  |  |  |  |  |  |
| `dusk_glaze_foot` | stone_dark |  | dusk_earth |  |  |  |  |  |  |  |
| `dusk_glaze_rail` | bridge_wood |  | dusk_trim |  |  |  |  |  |  |  |
| `dusk_glaze_sprig` | bush_a |  | dusk_grass |  |  |  |  |  |  |  |
| `dusk_glaze_leaf` | bush_b |  | dusk_crown |  |  |  |  |  |  |  |
| `dusk_glaze_bloom` | petal |  | dusk_petal |  |  |  |  | dusk_petal × 0.22 |  |  |
| `dusk_glaze_water` | waterfall_sheet |  | dusk_surf |  |  |  |  | dusk_surf × 0.14 |  |  |
| `dusk_glaze_foam` | waterfall_foam |  | dusk_sun |  |  |  |  |  |  |  |
| `fern_terrain_cap` | grass_cap |  | fern_lit |  |  |  |  |  |  |  |
| `fern_terrain_body` | soil |  | fern_shade |  |  |  |  |  |  |  |
| `fern_terrain_shelf` | sand |  | fern_stone |  |  |  |  |  |  |  |
| `fern_glaze_wall` | stone |  | fern_stone |  |  |  |  |  |  |  |
| `fern_glaze_step` | stone_light |  | fern_lit |  |  |  |  |  |  |  |
| `fern_glaze_foot` | stone_dark |  | fern_earth |  |  |  |  |  |  |  |
| `fern_glaze_rail` | bridge_wood |  | fern_trim |  |  |  |  |  |  |  |
| `fern_glaze_sprig` | bush_a |  | fern_grass |  |  |  |  |  |  |  |
| `fern_glaze_leaf` | bush_b |  | fern_crown |  |  |  |  |  |  |  |
| `fern_glaze_bloom` | petal |  | fern_petal |  |  |  |  |  |  |  |
| `fern_glaze_water` | waterfall_sheet |  | fern_surf |  |  |  |  | fern_surf × 0.14 |  |  |
| `fern_glaze_foam` | waterfall_foam |  | fern_sun |  |  |  |  |  |  |  |
| `fern_glaze_gilt` | sun_gold |  | fern_petal | 0.56 | 0.37 |  |  |  |  |  |
| `forge_terrain_cap` | grass_cap |  | forge_lit |  |  |  |  |  |  |  |
| `forge_terrain_body` | soil |  | forge_shade |  |  |  |  |  |  |  |
| `forge_terrain_shelf` | sand |  | forge_stone |  |  |  |  |  |  |  |
| `forge_glaze_wall` | stone |  | forge_stone |  |  |  |  |  |  |  |
| `forge_glaze_step` | stone_light |  | forge_lit |  |  |  |  |  |  |  |
| `forge_glaze_foot` | stone_dark |  | forge_earth |  |  |  |  |  |  |  |
| `forge_glaze_rail` | bridge_wood |  | forge_trim |  |  |  |  |  |  |  |
| `forge_glaze_sprig` | bush_a |  | forge_grass |  |  |  |  |  |  |  |
| `forge_glaze_leaf` | bush_b |  | forge_crown |  |  |  |  |  |  |  |
| `forge_glaze_bloom` | petal |  | forge_petal |  |  |  |  | forge_petal × 0.22 |  |  |
| `forge_glaze_water` | waterfall_sheet |  | forge_surf |  |  |  |  | forge_surf × 0.84 |  |  |
| `forge_glaze_foam` | waterfall_foam |  | forge_petal |  |  |  |  |  |  |  |
| `forge_glaze_aqua` | frost_crystal_aqua |  | forge_surf |  |  |  |  | forge_surf × 0.56 |  |  |
| `forge_glaze_blue` | frost_crystal_blue |  | forge_trim |  |  |  |  | forge_trim × 0.56 |  |  |
| `forge_glaze_lilac` | frost_crystal_lilac |  | forge_petal |  |  |  |  | forge_petal × 0.56 |  |  |
| `luna_terrain_cap` | grass_cap |  | luna_lit |  |  |  |  |  |  |  |
| `luna_terrain_body` | soil |  | luna_shade |  |  |  |  |  |  |  |
| `luna_terrain_shelf` | sand |  | luna_stone |  |  |  |  |  |  |  |
| `luna_glaze_wall` | stone |  | luna_stone |  |  |  |  |  |  |  |
| `luna_glaze_step` | stone_light |  | luna_lit |  |  |  |  |  |  |  |
| `luna_glaze_foot` | stone_dark |  | luna_earth |  |  |  |  |  |  |  |
| `luna_glaze_rail` | bridge_wood |  | luna_trim |  |  |  |  |  |  |  |
| `luna_glaze_sprig` | bush_a |  | luna_grass |  |  |  |  |  |  |  |
| `luna_glaze_leaf` | bush_b |  | luna_crown |  |  |  |  |  |  |  |
| `luna_glaze_bloom` | petal |  | luna_petal |  |  |  |  |  |  |  |
| `luna_glaze_water` | waterfall_sheet |  | luna_surf |  |  |  |  | luna_surf × 0.14 |  |  |
| `luna_glaze_foam` | waterfall_foam |  | luna_sun |  |  |  |  |  |  |  |
| `luna_glaze_aqua` | frost_crystal_aqua |  | luna_surf |  |  |  |  | luna_surf × 0.16 |  |  |
| `luna_glaze_blue` | frost_crystal_blue |  | luna_sky |  |  |  |  | luna_sky × 0.16 |  |  |
| `luna_glaze_lilac` | frost_crystal_lilac |  | luna_petal |  |  |  |  | luna_petal × 0.16 |  |  |
| `brass_terrain_cap` | grass_cap |  | brass_lit |  |  |  |  |  |  |  |
| `brass_terrain_body` | soil |  | brass_shade |  |  |  |  |  |  |  |
| `brass_terrain_shelf` | sand |  | brass_stone |  |  |  |  |  |  |  |
| `brass_glaze_wall` | stone |  | brass_stone |  |  |  |  |  |  |  |
| `brass_glaze_step` | stone_light |  | brass_sun |  |  |  |  |  |  |  |
| `brass_glaze_foot` | stone_dark |  | brass_earth |  |  |  |  |  |  |  |
| `brass_glaze_rail` | bridge_wood |  | brass_trim | 0.53 | 0.46 |  |  |  |  |  |
| `brass_glaze_sprig` | bush_a |  | brass_grass |  |  |  |  |  |  |  |
| `brass_glaze_leaf` | bush_b |  | brass_crown |  |  |  |  |  |  |  |
| `brass_glaze_bloom` | petal |  | brass_petal |  |  |  |  |  |  |  |
| `brass_glaze_water` | waterfall_sheet |  | brass_surf |  |  |  |  | brass_surf × 0.14 |  |  |
| `brass_glaze_foam` | waterfall_foam |  | brass_sun |  |  |  |  |  |  |  |
| `brass_glaze_gilt` | sun_gold |  | brass_petal | 0.56 | 0.37 |  |  |  |  |  |
| `geode_terrain_cap` | grass_cap |  | geode_lit |  |  |  |  |  |  |  |
| `geode_terrain_body` | soil |  | geode_shade |  |  |  |  |  |  |  |
| `geode_terrain_shelf` | sand |  | geode_stone |  |  |  |  |  |  |  |
| `geode_glaze_wall` | stone |  | geode_stone |  |  |  |  |  |  |  |
| `geode_glaze_step` | stone_light |  | geode_lit |  |  |  |  |  |  |  |
| `geode_glaze_foot` | stone_dark |  | geode_earth |  |  |  |  |  |  |  |
| `geode_glaze_rail` | bridge_wood |  | geode_trim |  |  |  |  |  |  |  |
| `geode_glaze_sprig` | bush_a |  | geode_grass |  |  |  |  |  |  |  |
| `geode_glaze_leaf` | bush_b |  | geode_crown |  |  |  |  |  |  |  |
| `geode_glaze_bloom` | petal |  | geode_petal |  |  |  |  | geode_petal × 0.22 |  |  |
| `geode_glaze_water` | waterfall_sheet |  | geode_surf |  |  |  |  | geode_surf × 0.14 |  |  |
| `geode_glaze_foam` | waterfall_foam |  | geode_sun |  |  |  |  |  |  |  |
| `geode_glaze_aqua` | frost_crystal_aqua |  | geode_surf |  |  |  |  | geode_surf × 0.16 |  |  |
| `geode_glaze_blue` | frost_crystal_blue |  | geode_sky |  |  |  |  | geode_sky × 0.16 |  |  |
| `geode_glaze_lilac` | frost_crystal_lilac |  | geode_petal |  |  |  |  | geode_petal × 0.16 |  |  |
| `geode_glaze_gilt` | sun_gold |  | geode_petal | 0.56 | 0.37 |  |  |  |  |  |
| `hush_glaze_basin` | autumn_basin_water |  | hush_surf |  |  |  |  |  |  |  |
| `hush_glaze_cascade` | autumn_waterfall_sheet |  | hush_surf |  |  |  |  | hush_surf × 0.14 |  |  |
| `mill_glaze_basin` | autumn_basin_water |  | mill_surf |  |  |  |  |  |  |  |
| `mill_glaze_cascade` | autumn_waterfall_sheet |  | mill_surf |  |  |  |  | mill_surf × 0.14 |  |  |
| `rime_glaze_basin` | autumn_basin_water |  | rime_surf |  |  |  |  |  |  |  |
| `rime_glaze_cascade` | autumn_waterfall_sheet |  | rime_surf |  |  |  |  | rime_surf × 0.14 |  |  |
| `rose_glaze_cupola` | roof_slate |  | rose_grass |  |  |  |  |  |  |  |
| `rose_glaze_trim` | vermilion_wood_dark |  | rose_trim |  |  |  |  |  |  |  |
| `dusk_glaze_basin` | autumn_basin_water |  | dusk_surf |  |  |  |  |  |  |  |
| `dusk_glaze_cascade` | autumn_waterfall_sheet |  | dusk_surf |  |  |  |  | dusk_surf × 0.14 |  |  |
| `fern_glaze_ruin` | sun_ivory_plaster |  | fern_stone |  |  |  |  |  |  |  |
| `fern_glaze_basin` | autumn_basin_water |  | fern_surf |  |  |  |  |  |  |  |
| `fern_glaze_cascade` | autumn_waterfall_sheet |  | fern_surf |  |  |  |  | fern_surf × 0.14 |  |  |
| `forge_glaze_slag` | stone |  | forge_earth |  |  |  |  |  |  |  |
| `forge_glaze_scoria` | stone_light |  | forge_shade |  |  |  |  |  |  |  |
| `forge_glaze_basin` | autumn_basin_water |  | forge_surf |  |  |  |  |  |  |  |
| `forge_glaze_cascade` | autumn_waterfall_sheet |  | forge_surf |  |  |  |  | forge_surf × 0.84 |  |  |
| `luna_glaze_pearl` | nest_dome | physical | luna_sky |  |  | 0.5 |  |  |  |  |
| `brass_glaze_copper` | sun_gold_deep |  | brass_trim |  | 0.5 |  |  |  |  |  |
| `brass_glaze_verdigris` | bush_b |  | brass_deep |  |  |  |  |  |  |  |
| `geode_glaze_geode` | stone |  | geode_shade |  |  |  |  |  |  |  |
| `geode_glaze_basin` | autumn_basin_water |  | geode_surf |  |  |  |  |  |  |  |
| `geode_glaze_cascade` | autumn_waterfall_sheet |  | geode_surf |  |  |  |  | geode_surf × 0.14 |  |  |
<!-- bible:end materials-table -->

### Natural terrain finishes

Grass, soil, sand, snow and rock use opt-in two-tone finishes on their existing meshes. World-space tone and grain move across the tiles while the painted bevel and contact shade keep each toy slab readable. The ground bake stores the broken shoreline gradient in its alpha channel. In the connected Lab, each habitat keeps its own terrain remaps. Explicit reward looks take precedence. [ADR 0067](decisions/0067-natural-terrain-finishes.md).

<!-- bible:begin terrain-finishes -->
> Generated from `content/materials.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Material | Shade | Light | Patch scale | Grain scale | Grain | Roughness | Vertex | Wall strata | Shore |
|---|---|---|---|---|---|---|---|---|---|
| `grass_cap` | glade_grass_dim | glade_grass_lit | 0.14 | 0.74 | 0.1 | 0.07 | 0.11 |  | glade_wet_bank × 0.72 |
| `soil` | glade_loam_deep | glade_loam_lit | 0.12 | 0.74 | 0.055 | 0.07 | 0.16 | 1.45 |  |
| `sand` | lagoon_sand_shade | lagoon_sand_high | 0.21 | 1.18 | 0.08 | 0.07 | 0.11 |  | glade_wet_bank × 0.53 |
| `path_stone` | path_stone_alt | path_gray_light | 0.28 | 0.98 | 0.064 | 0.07 | 0.07 |  |  |
| `path_stone_alt` | basin_stone_dark | path_stone | 0.28 | 0.98 | 0.064 | 0.07 | 0.07 |  |  |
| `stone` | stone_dark | stone_light | 0.28 | 0.98 | 0.064 | 0.07 | 0.07 |  |  |
| `stone_light` | stone | stone_light | 0.28 | 0.98 | 0.064 | 0.07 | 0.07 |  |  |
| `stone_dark` | stone_dark | stone | 0.28 | 0.98 | 0.064 | 0.07 | 0.07 |  |  |
| `basin_stone` | basin_stone_dark | path_gray_light | 0.28 | 0.98 | 0.064 | 0.07 | 0.07 |  |  |
| `lagoon_sand_cap` | lagoon_sand_shade | lagoon_sand_high | 0.18 | 1.36 | 0.09 | 0.07 | 0.11 |  | lagoon_wet_bank × 0.66 |
| `lagoon_sandstone` | lagoon_sandstone_deep | lagoon_sandstone_light | 0.1 | 0.74 | 0.065 | 0.07 | 0.14 | 1.32 |  |
| `frost_snow_cap` | frost_surface_blue | frost_surface_white | 0.13 | 0.82 | 0.043 | 0.041 | 0.11 |  | frost_wet_bank × 0.58 |
| `frost_slate` | frost_slate_deep | frost_slate_light | 0.17 | 0.74 | 0.07 | 0.07 | 0.14 | 1.33 |  |
| `frost_slate_light` | frost_slate_body | frost_slate_light | 0.28 | 0.98 | 0.064 | 0.07 | 0.07 |  |  |
| `sun_sand_cap` | sun_sand_deep | sun_sandstone_light | 0.11 | 1.09 | 0.085 | 0.067 | 0.11 |  | sun_wet_bank × 0.71 |
| `sun_sandstone_body` | sun_sandstone_dark | sun_sandstone_light | 0.12 | 0.74 | 0.067 | 0.07 | 0.16 | 1.65 |  |
| `sun_sandstone_light` | sun_sandstone_mid | sun_sandstone_light | 0.28 | 0.98 | 0.064 | 0.07 | 0.07 |  |  |
| `sun_sandstone_mid` | sun_sandstone_dark | sun_sandstone_light | 0.28 | 0.98 | 0.064 | 0.07 | 0.07 |  |  |
| `sun_sandstone_dark` | sun_sandstone_dark | sun_sandstone_mid | 0.28 | 0.98 | 0.064 | 0.07 | 0.07 |  |  |
| `moonbell_terrain_cap` | moonbell_grass_dim | moonbell_grass_lit | 0.16 | 0.74 | 0.088 | 0.07 | 0.11 |  | moonbell_bank × 0.68 |
| `moonbell_terrain_body` | moonbell_loam_deep | moonbell_loam_lit | 0.13 | 0.74 | 0.06 | 0.07 | 0.14 | 1.42 |  |
| `moonbell_terrain_shelf` | basin_stone | lagoon_sand_high | 0.22 | 1.24 | 0.07 | 0.07 | 0.11 |  | moonbell_bank × 0.62 |
| `sakura_terrain_cap` | sakura_grass_dim | sakura_grass_lit | 0.14 | 0.74 | 0.088 | 0.07 | 0.11 |  | sakura_wet_bank × 0.68 |
| `sakura_terrain_body` | sakura_loam_deep | sakura_loam_lit | 0.13 | 0.74 | 0.06 | 0.07 | 0.14 | 1.42 |  |
| `sakura_terrain_shelf` | basin_stone | lagoon_sand_high | 0.22 | 1.24 | 0.07 | 0.07 | 0.11 |  | sakura_wet_bank × 0.62 |
| `autumn_terrain_cap` | autumn_grass_dim | autumn_grass_lit | 0.11 | 0.74 | 0.088 | 0.07 | 0.11 |  | autumn_wet_bank × 0.68 |
| `autumn_terrain_body` | autumn_loam_deep | autumn_loam_lit | 0.13 | 0.74 | 0.06 | 0.07 | 0.14 | 1.42 |  |
| `autumn_terrain_shelf` | basin_stone | lagoon_sand_high | 0.22 | 1.24 | 0.07 | 0.07 | 0.11 |  | autumn_wet_bank × 0.62 |
| `lagoon_terrain_shelf` | lagoon_sand_shade | lagoon_sand_high | 0.21 | 1.16 | 0.06 | 0.07 | 0.11 |  | lagoon_wet_bank × 0.67 |
| `frost_terrain_shelf` | frost_surface_blue | frost_surface_white | 0.21 | 1.16 | 0.06 | 0.07 | 0.11 |  | frost_wet_bank × 0.67 |
| `sun_terrain_shelf` | sun_sand_deep | sun_sand_top | 0.21 | 1.16 | 0.06 | 0.07 | 0.11 |  | sun_wet_bank × 0.67 |
| `hush_terrain_cap` | hush_shade | hush_lit | 0.153 | 0.74 | 0.075 | 0.07 | 0.11 |  | hush_stone × 0.56 |
| `hush_terrain_body` | hush_earth | hush_shade | 0.153 | 0.74 | 0.075 | 0.07 | 0.14 | 1.42 |  |
| `hush_terrain_shelf` | hush_shade | hush_stone | 0.153 | 1.24 | 0.075 | 0.07 | 0.11 |  | moonbell_bank × 0.62 |
| `jade_terrain_cap` | jade_shade | jade_lit | 0.19 | 0.74 | 0.125 | 0.07 | 0.11 |  | jade_stone × 0.56 |
| `jade_terrain_body` | jade_earth | jade_shade | 0.19 | 0.74 | 0.125 | 0.07 | 0.14 | 1.42 |  |
| `jade_terrain_shelf` | jade_shade | jade_stone | 0.19 | 1.24 | 0.125 | 0.07 | 0.11 |  | moonbell_bank × 0.62 |
| `mill_terrain_cap` | mill_shade | mill_lit | 0.153 | 0.74 | 0.075 | 0.07 | 0.11 |  | mill_stone × 0.56 |
| `mill_terrain_body` | mill_earth | mill_shade | 0.153 | 0.74 | 0.075 | 0.07 | 0.14 | 1.42 |  |
| `mill_terrain_shelf` | mill_shade | mill_stone | 0.153 | 1.24 | 0.075 | 0.07 | 0.11 |  | moonbell_bank × 0.62 |
| `matcha_terrain_cap` | matcha_shade | matcha_lit | 0.153 | 0.74 | 0.075 | 0.07 | 0.11 |  | matcha_stone × 0.56 |
| `matcha_terrain_body` | matcha_earth | matcha_shade | 0.153 | 0.74 | 0.075 | 0.07 | 0.14 | 1.42 |  |
| `matcha_terrain_shelf` | matcha_shade | matcha_stone | 0.153 | 1.24 | 0.075 | 0.07 | 0.11 |  | moonbell_bank × 0.62 |
| `rime_terrain_cap` | rime_shade | rime_lit | 0.153 | 0.74 | 0.075 | 0.07 | 0.11 |  | rime_stone × 0.56 |
| `rime_terrain_body` | rime_earth | rime_shade | 0.153 | 0.74 | 0.075 | 0.07 | 0.14 | 1.42 |  |
| `rime_terrain_shelf` | rime_shade | rime_stone | 0.153 | 1.24 | 0.075 | 0.07 | 0.11 |  | moonbell_bank × 0.62 |
| `rose_terrain_cap` | rose_shade | rose_lit | 0.105 | 0.74 | 0.075 | 0.07 | 0.11 |  | rose_stone × 0.56 |
| `rose_terrain_body` | rose_earth | rose_shade | 0.105 | 0.74 | 0.075 | 0.07 | 0.14 | 1.42 |  |
| `rose_terrain_shelf` | rose_shade | rose_stone | 0.105 | 1.24 | 0.075 | 0.07 | 0.11 |  | moonbell_bank × 0.62 |
| `dune_terrain_cap` | dune_shade | dune_lit | 0.19 | 0.74 | 0.125 | 0.07 | 0.11 |  | dune_stone × 0.56 |
| `dune_terrain_body` | dune_earth | dune_shade | 0.19 | 0.74 | 0.125 | 0.07 | 0.14 | 1.42 |  |
| `dune_terrain_shelf` | dune_shade | dune_stone | 0.19 | 1.24 | 0.125 | 0.07 | 0.11 |  | moonbell_bank × 0.62 |
| `dusk_terrain_cap` | dusk_shade | dusk_lit | 0.153 | 0.74 | 0.075 | 0.07 | 0.11 |  | dusk_stone × 0.56 |
| `dusk_terrain_body` | dusk_earth | dusk_shade | 0.153 | 0.74 | 0.075 | 0.07 | 0.14 | 1.42 |  |
| `dusk_terrain_shelf` | dusk_shade | dusk_stone | 0.153 | 1.24 | 0.075 | 0.07 | 0.11 |  | moonbell_bank × 0.62 |
| `fern_terrain_cap` | fern_shade | fern_lit | 0.153 | 0.74 | 0.075 | 0.07 | 0.11 |  | fern_stone × 0.56 |
| `fern_terrain_body` | fern_earth | fern_shade | 0.153 | 0.74 | 0.075 | 0.07 | 0.14 | 1.42 |  |
| `fern_terrain_shelf` | fern_shade | fern_stone | 0.153 | 1.24 | 0.075 | 0.07 | 0.11 |  | moonbell_bank × 0.62 |
| `forge_terrain_cap` | forge_shade | forge_lit | 0.19 | 0.74 | 0.125 | 0.07 | 0.11 |  | forge_stone × 0.56 |
| `forge_terrain_body` | forge_earth | forge_shade | 0.19 | 0.74 | 0.125 | 0.07 | 0.14 | 1.42 |  |
| `forge_terrain_shelf` | forge_shade | forge_stone | 0.19 | 1.24 | 0.125 | 0.07 | 0.11 |  | moonbell_bank × 0.62 |
| `luna_terrain_cap` | luna_shade | luna_lit | 0.153 | 0.74 | 0.075 | 0.07 | 0.11 |  | luna_stone × 0.56 |
| `luna_terrain_body` | luna_earth | luna_shade | 0.153 | 0.74 | 0.075 | 0.07 | 0.14 | 1.42 |  |
| `luna_terrain_shelf` | luna_shade | luna_stone | 0.153 | 1.24 | 0.075 | 0.07 | 0.11 |  | moonbell_bank × 0.62 |
| `brass_terrain_cap` | brass_shade | brass_lit | 0.105 | 0.74 | 0.075 | 0.07 | 0.11 |  | brass_stone × 0.56 |
| `brass_terrain_body` | brass_earth | brass_shade | 0.105 | 0.74 | 0.075 | 0.07 | 0.14 | 1.42 |  |
| `brass_terrain_shelf` | brass_shade | brass_stone | 0.105 | 1.24 | 0.075 | 0.07 | 0.11 |  | moonbell_bank × 0.62 |
| `geode_terrain_cap` | geode_shade | geode_lit | 0.153 | 0.74 | 0.075 | 0.07 | 0.11 |  | geode_stone × 0.56 |
| `geode_terrain_body` | geode_earth | geode_shade | 0.153 | 0.74 | 0.075 | 0.07 | 0.14 | 1.42 |  |
| `geode_terrain_shelf` | geode_shade | geode_stone | 0.153 | 1.24 | 0.075 | 0.07 | 0.11 |  | moonbell_bank × 0.62 |

| Habitat | Terrain material remaps |
|---|---|
| `moonbell-springs` | grass_cap → moonbell_terrain_cap, soil → moonbell_terrain_body, sand → moonbell_terrain_shelf |
| `sakura-retreat` | grass_cap → sakura_terrain_cap, soil → sakura_terrain_body, sand → sakura_terrain_shelf |
| `autumn-hollow` | grass_cap → autumn_terrain_cap, soil → autumn_terrain_body, sand → autumn_terrain_shelf |
| `coral-lagoon` | sand → lagoon_terrain_shelf |
| `frostveil-village` | sand → frost_terrain_shelf |
| `sunbloom-desert` | sand → sun_terrain_shelf |
| `forgotten-hollow` | grass_cap → hush_terrain_cap, soil → hush_terrain_body, sand → hush_terrain_shelf |
| `oasis-ruins-sanctuary` | grass_cap → jade_terrain_cap, soil → jade_terrain_body, sand → jade_terrain_shelf |
| `countryside-waterfall-village` | grass_cap → mill_terrain_cap, soil → mill_terrain_body, sand → mill_terrain_shelf |
| `fantasy-tea-garden` | grass_cap → matcha_terrain_cap, soil → matcha_terrain_body, sand → matcha_terrain_shelf |
| `frostland-kingdom` | grass_cap → rime_terrain_cap, soil → rime_terrain_body, sand → rime_terrain_shelf |
| `pastel-french-garden` | grass_cap → rose_terrain_cap, soil → rose_terrain_body, sand → rose_terrain_shelf |
| `golden-oasis` | grass_cap → dune_terrain_cap, soil → dune_terrain_body, sand → dune_terrain_shelf |
| `enchanted-twilight-forest` | grass_cap → dusk_terrain_cap, soil → dusk_terrain_body, sand → dusk_terrain_shelf |
| `mossy-sanctuary` | grass_cap → fern_terrain_cap, soil → fern_terrain_body, sand → fern_terrain_shelf |
| `ember-valley` | grass_cap → forge_terrain_cap, soil → forge_terrain_body, sand → forge_terrain_shelf |
| `alien-lunar-garden` | grass_cap → luna_terrain_cap, soil → luna_terrain_body, sand → luna_terrain_shelf |
| `clockwork-botanical-garden` | grass_cap → brass_terrain_cap, soil → brass_terrain_body, sand → brass_terrain_shelf |
| `crystal-cavern` | grass_cap → geode_terrain_cap, soil → geode_terrain_body, sand → geode_terrain_shelf |

| Setting | Value | Meaning |
|---|---|---|
| `terrainToneMix` | 0.86 | Weight of the procedural ramp over the material base color |
| `terrainShore.width` | 0.43 | Width of sediment and damp ground from the waterline in metres |
| `terrainShore.breakup` | 0.085 | Maximum shoreline width perturbation in metres |
| `terrainShore.scale` | 4.1 | Spatial frequency of the broken shoreline |
<!-- bible:end terrain-finishes -->

### Creature finishes

<!-- bible:begin finishes-table -->
> Generated from `content/materials.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Finish | Roughness | Sheen | Sheen colour | Clearcoat | Iridescence | Emissive | Note |
|---|---|---|---|---|---|---|---|
| `vinyl` | 0.55 | 0.3 | highlight |  |  |  | Default soft designer-toy vinyl |
| `velvet` | 0.78 | 0.75 | highlight |  |  |  | Plush, flocked finish |
| `pearl` | 0.36 | 0.2 | highlight | 0.35 | 0.55 |  | Rare pearlescent finish |
| `starlit` | 0.48 | 0.45 | curl_sky | 0.2 |  |  | Epic finish: cool sheen + brighter bud at night |
<!-- bible:end finishes-table -->

## Adding a colour or a material

1. Add it to the Studio's Palette & Materials workspace (or the JSON): pick a group, a role, set `accent` only for
   small bright details.
2. Check the OKLCH readout; fix anything flagged.
3. Use it by key. Run `npm run check`.
4. If it changes how the world looks, put the before/after in a candidate (chapter 02).
