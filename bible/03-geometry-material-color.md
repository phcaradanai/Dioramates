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
- **Smooth shading, no noise.** Normals are smoothed under the crease angle in the standard. No normal maps, no
  textures: form and colour carry the look.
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
| `grass_top` | `#9ED67F` | 0.82 / 0.13 / 135 | Meadow cap |  |
| `grass_shade` | `#82C270` | 0.75 / 0.13 / 139 | Stems, darker grass |  |
| `grass_tuft_a` | `#8CCB6F` | 0.78 / 0.139 / 136 | Grass tuft (dark) |  |
| `grass_tuft_b` | `#AEDD88` | 0.84 / 0.122 / 132 | Grass tuft (light) |  |
| `soil` | `#CC9B70` | 0.73 / 0.082 / 62 | Slab body (caramel soil) |  |
| `soil_dark` | `#A97856` | 0.61 / 0.078 / 55 | Slab body underside |  |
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
| `grass_cap` |  |  | grass_top | 0.9 |  |  |  |  |  |  |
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
<!-- bible:end materials-table -->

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
