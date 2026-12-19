/**
 * Art-direction layouts for the 13 Living gardens (habitat art correction, 2026-12-18). Data only.
 *
 * Grid: x runs to the right-front and z to the left-front of the desktop camera, so (0,0) is the back corner,
 * (2,2) the front corner and (1,1) the visual centre. Tile rot = clockwise quarter turns (N→E→S→W).
 * Path/stream/water edges always stay inside the habitat so every habitat border is grass/shore and composes
 * with any neighbour; every tile stays at level 0 (the 36-tile seam continuity invariant, see BL-0065).
 *
 * tile: [id, type, x, z, rot, { slot: [object, variant|null, rotDeg, scale, [offsetX, offsetZ]] }]
 * trees: [object, role, note]  — the first entry is the habitat's primary owner tree.
 * dye: tree glaze strength. Correct owner geometry keeps its authored colours, so dye stays low; it is a palette
 *      harmoniser, never a substitute for the right tree.
 */
const T = (id, type, x, z, rot, slots) => [id, type, x, z, rot, slots];

export const LAYOUTS = {
  // Dark cozy fantasy: the leafless twisted hollow tree rises from the centre; a short lantern path leads to it,
  // the witch's cottage and ruined gate sit behind, two still black pools on the right. No stream, no bridge.
  'forgotten-hollow': {
    dye: 0.08,
    trees: [['hybrid_tree_hollow', 'Old Watch Tree (dominant landmark)', 'Owner Enchanted Twisted Hollow Tree, authored bark kept (dye 0.08).']],
    tiles: [
      T('hush_ruined_gate', 'meadow', 0, 0, 0, {
        c: ['garland_arch', null, 45, 1, [0.05, 0.05]],
        nw: ['sun_sandstone_column', null, 10, 1.05, [0, 0]],
        ne: ['sun_sandstone_column', null, -20, 0.8, [0, 0]],
        se: ['mushroom_pastel_cluster', null, 0, 0.9, [0, 0]],
      }),
      T('hush_ember_circle', 'meadow', 1, 0, 0, {
        c: ['frost_hearth_base', null, 13, 1, [0, 0.1]],
        n: ['fallen_branch', null, 38, 0.9, [0, 0]],
        sw: ['mushroom_pastel_cluster', null, -18, 0.85, [0, 0]],
      }),
      T('hush_glowcap_bend', 'meadow', 2, 0, 0, {
        nw: ['mushroom_pastel_cluster', null, 18, 1.05, [0, 0]],
        ne: ['mushroom_pastel_cluster', null, 11, 0.9, [0, 0]],
        c: ['wooden_lantern', null, 0, 1, [0, 0]],
        sw: ['moonbell_sprout', null, 14, 1.1, [0, 0]],
        se: ['flower_patch', 'lilac', 60, 1, [0, 0]],
      }),
      T('hush_witchs_cottage', 'meadow', 0, 2, 0, {
        c: ['cozy_tea_hut', null, 90, 0.92, [-0.15, 0.15]],
        nw: ['mushroom_pastel_cluster', null, -17, 1, [0, 0]],
        se: ['moonbell_sprout', null, 32, 1.2, [0, 0]],
      }),
      T('hush_old_watch_tree', 'path_end', 1, 1, 2, {
        c: ['hybrid_tree_hollow', null, -30, 0.86, [0.05, 0.15]],
        se: ['moonbell_sprout', null, -12, 1, [0.05, -0.1]],
      }),
      T('hush_mirror_pool', 'pond', 2, 1, 0, {
        c: ['lily_pads', null, 25, 0.85, [0.02, 0.08]],
        nw: ['moonbell_sprout', null, 27, 0.85, [-0.2, -0.2]],
        se: ['moonbell_sprout', null, 0, 0.9, [0.2, 0.2]],
      }),
      T('hush_sunken_ruins', 'meadow', 0, 1, 0, {
        n: ['sun_sandstone_column', null, 0, 0.95, [0.1, 0]],
        c: ['sun_archaeology_fragments', null, 30, 1, [0, 0]],
        sw: ['flower_patch', 'lilac', -30, 1, [0, 0]],
        se: ['mushroom_pastel_cluster', null, 40, 0.8, [0, 0]],
        e: ['wooden_lantern', null, 0, 0.9, [0, 0]],
      }),
      T('hush_lamplighters_walk', 'path_end', 1, 2, 0, {
        w: ['lantern_post', null, 115, 0.92, [0.05, -0.2]],
        e: ['lantern_post', null, -65, 0.92, [-0.05, -0.2]],
        sw: ['mushroom_pastel_cluster', null, 0, 0.8, [0, 0]],
        se: ['moonbell_sprout', null, 20, 1, [0, 0]],
      }),
      T('hush_black_pool', 'pond', 2, 2, 0, {
        c: ['lily_pads', null, -40, 0.7, [-0.05, 0]],
        sw: ['reeds', null, 0, 0.9, [-0.2, 0.2]],
        ne: ['mushroom_pastel_cluster', null, 10, 0.8, [0.2, -0.2]],
      }),
    ],
  },

  // Sandstone ruins on turquoise springs: the spring runs down the LEFT edge to a votive pool; a broken
  // colonnade walk crosses the middle to the sun archive; palm court and savanna acacia hold the back.
  'oasis-ruins-sanctuary': {
    dye: 0.06,
    trees: [
      ['hybrid_tree_coconut', 'Palm Court', 'Owner Tropical Palm Tree (primary), authored greens kept.'],
      ['hybrid_tree_acacia', 'Acacia Rise', 'Owner Stylized Low-Poly Acacia Tree (secondary).'],
    ],
    tiles: [
      T('jade_jade_spring', 'spring_source', 0, 0, 0, {
        n: ['spring_waterfall', null, 0, 1, [0, 0.05]],
        e: ['sun_succulent_rosette', null, 20, 0.9, [0, 0]],
      }),
      T('jade_palm_court', 'meadow', 1, 2, 0, {
        c: ['hybrid_tree_coconut', null, 200, 0.88, [0.05, 0.05]],
        nw: ['flower_patch', 'pink', 0, 1, [0, 0]],
        se: ['sun_succulent_rosette', null, 40, 0.9, [0, 0]],
      }),
      T('jade_acacia_rise', 'meadow', 2, 0, 0, {
        c: ['hybrid_tree_acacia', null, 30, 0.86, [0.15, -0.15]],
        sw: ['sun_cactus_round', null, 0, 1, [0, 0]],
      }),
      T('jade_processional_bridge', 'stream_straight', 0, 1, 0, {
        c: ['vermilion_bridge', null, 0, 1, [0, 0]],
        e: ['sun_sandstone_column', null, 0, 0.9, [0, -0.35]],
      }),
      T('jade_broken_colonnade', 'path_end', 1, 1, 1, {
        n: ['sun_sandstone_column', null, 0, 1, [0, 0]],
        s: ['sun_sandstone_column', null, 30, 0.8, [0, 0]],
        sw: ['sun_desert_bloom', null, 0, 1, [0, 0]],
      }),
      T('jade_sun_archive', 'meadow', 1, 0, 0, {
        c: ['sun_sun_temple', null, 0, 0.96, [-0.1, -0.1]],
        se: ['sun_desert_bloom', null, 0, 1, [0, 0]],
      }),
      T('jade_votive_pool', 'pond_inlet', 0, 2, 0, {
        c: ['lily_pads', null, 25, 0.85, [0, 0]],
        s: ['sun_oasis_reeds', null, 0, 1, [0, 0.1]],
      }),
      T('jade_water_garden', 'path_end', 2, 1, 3, {
        n: ['sun_sandstone_column', null, 0, 0.9, [0, 0]],
        s: ['sun_sandstone_column', null, 0, 0.75, [0, 0]],
        e: ['sun_oasis_reeds', null, 0, 1, [0, 0]],
      }),
      T('jade_sandstone_door', 'meadow', 2, 2, 0, {
        c: ['garland_arch', null, 45, 1, [0, 0]],
        sw: ['sun_desert_bloom', null, 0, 1, [0, 0]],
        ne: ['sun_saguaro_small', null, 0, 1, [0, 0]],
      }),
    ],
  },

  // Rural village where the waterfall leads: the millrace drops at the right corner and runs down the RIGHT
  // edge to the duck pond; a farm lane runs the middle column; mill, cottage, birch and pine on the left.
  'countryside-waterfall-village': {
    dye: 0.08,
    trees: [
      ['hybrid_tree_birch', 'Birch Pasture', 'Owner silver birch (primary), authored bark kept.'],
      ['hybrid_tree_v4', 'Pine Corner', 'Owner Stylized Layered Evergreen pine (secondary).'],
    ],
    tiles: [
      T('mill_flour_mill', 'meadow', 0, 0, 0, {
        c: ['barley_mill', null, 20, 1, [0, 0]],
        se: ['flower_patch', 'yellow', 0, 1, [0, 0]],
      }),
      T('mill_birch_pasture', 'path_end', 1, 0, 2, {
        n: ['hybrid_tree_birch', null, 0, 1, [0, 0.1]],
        nw: ['flower_patch', 'white', 0, 1, [0, 0]],
        e: ['bush_round', 'blossom', 0, 0.9, [0.1, 0.1]],
      }),
      T('mill_millrace_falls', 'spring_source', 2, 0, 0, {
        c: ['woodland_waterfall', null, 0, 1, [0, 0.02]],
        nw: ['sakura_garden_rocks', null, 0, 1, [0, 0]],
      }),
      T('mill_bakers_cottage', 'meadow', 0, 1, 0, {
        c: ['frost_alpine_cottage', null, 90, 1.4, [-0.1, 0]],
        se: ['flower_patch', 'pink', 0, 1, [0, 0]],
      }),
      T('mill_daisy_lane', 'path_straight', 1, 1, 0, {
        w: ['flower_patch', 'white', 0, 1, [0, 0]],
        e: ['rustic_fence', null, 90, 0.9, [0, 0]],
        nw: ['flower_patch', 'yellow', 0, 0.9, [0, 0]],
      }),
      T('mill_barley_bridge', 'stream_straight', 2, 1, 0, {
        c: ['woodland_bridge', null, 0, 1, [0, 0]],
        w: ['wooden_lantern', null, 0, 1, [0, -0.4]],
      }),
      T('mill_pine_corner', 'meadow', 0, 2, 0, {
        c: ['hybrid_tree_v4', null, 0, 0.86, [-0.1, 0.15]],
        ne: ['rustic_fence', null, 0, 0.9, [0, 0]],
      }),
      T('mill_pumpkin_stall', 'path_end', 1, 2, 0, {
        s: ['pumpkin_patch', null, 0, 1, [0, 0]],
        sw: ['rustic_fence', null, 0, 0.9, [0, 0]],
        e: ['flower_patch', 'yellow', 0, 1, [0, 0]],
      }),
      T('mill_duck_pond', 'pond_inlet', 2, 2, 0, {
        c: ['lily_pads', null, 0, 0.9, [0, 0]],
        s: ['reeds', null, 0, 1, [0, 0.1]],
      }),
    ],
  },

  // Golden ginkgo tea garden: the bamboo spout runs along the FRONT edge into the koi pool; ginkgo pair
  // frames the back with the tasting pavilion between; raked sand and the tea kitchen in the middle row.
  'fantasy-tea-garden': {
    dye: 0.04,
    trees: [['hybrid_tree_ginkgo', 'Golden Tea Tree', 'Owner Golden Ginkgo Tree (two placements), authored gold kept.']],
    tiles: [
      T('matcha_golden_tea_tree', 'meadow', 0, 0, 0, {
        c: ['hybrid_tree_ginkgo', null, 0, 1, [-0.15, -0.15]],
        se: ['flower_patch', 'yellow', 0, 1, [0, 0]],
      }),
      T('matcha_tasting_pavilion', 'meadow', 1, 1, 0, {
        c: ['sakura_pavilion', null, 0, 1, [0, 0]],
        sw: ['sakura_blossom_cluster', null, 0, 0.9, [0, 0]],
      }),
      T('matcha_bamboo_walk', 'meadow', 2, 0, 0, {
        c: ['hybrid_tree_ginkgo', null, 120, 0.9, [0.15, -0.1]],
        sw: ['bamboo_cluster', null, 40, 0.9, [0, 0]],
      }),
      T('matcha_raked_sand', 'meadow', 0, 1, 0, {
        c: ['zen_sand_garden', null, 0, 1, [0, 0]],
        nw: ['stone_lantern', null, 0, 0.9, [0, 0]],
      }),
      T('matcha_stone_basin', 'meadow', 1, 0, 0, {
        c: ['stepping_stones', null, 45, 1, [0, 0]],
        n: ['stone_lantern', null, 0, 1, [0, 0]],
        se: ['bamboo_cluster', null, 0, 0.9, [0, 0]],
        sw: ['sakura_moss_mound', null, 0, 1, [0, 0]],
      }),
      T('matcha_tea_kitchen', 'meadow', 2, 1, 0, {
        c: ['cozy_tea_hut', null, 180, 0.95, [0, 0]],
        sw: ['sakura_blossom_cluster', null, 0, 0.9, [0, 0]],
      }),
      T('matcha_bamboo_spout', 'spring_source', 0, 2, 3, {
        n: ['bamboo_spring', null, 0, 1, [0, 0.05]],
        sw: ['bamboo_cluster', null, 0, 0.9, [0, 0]],
      }),
      T('matcha_honey_bridge', 'stream_straight', 1, 2, 3, {
        c: ['vermilion_bridge', null, 0, 1, [0, 0]],
        w: ['wooden_lantern', null, 0, 1, [0, -0.4]],
      }),
      T('matcha_koi_pool', 'pond_inlet', 2, 2, 3, {
        c: ['koi_pond_life', null, 0, 0.9, [0, 0]],
        s: ['sakura_blossom_cluster', null, 0, 0.9, [0, 0.1]],
      }),
    ],
  },

  // Frozen kingdom: the ice palace stands on the back axis, the frozen willow at the back-left corner; a short
  // frozen cascade on the right feeds a thaw pool; a mirror lake lies at the front; no bridge.
  'frostland-kingdom': {
    dye: 0.12,
    trees: [['hybrid_tree_frozen', 'Silver Bough', 'Owner Frozen Crystal Weeping Willow, cascading branches kept.']],
    tiles: [
      T('rime_silver_bough', 'meadow', 0, 0, 0, {
        c: ['hybrid_tree_frozen', null, 0, 0.92, [0, 0]],
        se: ['frost_crystal_cluster', null, 0, 0.9, [0, 0]],
      }),
      T('rime_ice_palace', 'meadow', 1, 0, 0, {
        c: ['aurora_keep', null, 0, 1, [0, 0]],
        sw: ['frost_berry_tuft', null, 0, 1, [0, 0]],
      }),
      T('rime_frozen_cascade', 'spring_source', 2, 0, 0, {
        c: ['woodland_waterfall', null, 0, 1, [0, 0.02]],
        nw: ['frost_crystal_cluster', null, 0, 1, [0, 0]],
      }),
      T('rime_sled_run', 'meadow', 0, 1, 0, {
        c: ['frost_wooden_sled', null, 30, 1, [0, 0]],
        nw: ['frost_snow_mound', null, 0, 1, [0, 0]],
        se: ['frost_berry_tuft', null, 0, 1, [0, 0]],
      }),
      T('rime_snow_gate', 'meadow', 1, 1, 0, {
        c: ['frost_snow_pavers', null, 0, 1.1, [0, 0]],
        n: ['frost_plaza_gateway', null, 0, 0.92, [0, 0]],
        se: ['frost_lantern_post', null, 0, 1, [0, 0]],
      }),
      T('rime_thaw_pool', 'pond_inlet', 2, 1, 0, {
        s: ['frost_crystal_cluster', null, 0, 0.8, [0, 0.1]],
      }),
      T('rime_lavender_snow', 'meadow', 0, 2, 0, {
        nw: ['frost_crystal_cluster', null, 0, 1, [0, 0]],
        c: ['frost_snow_mound', null, 0, 1.1, [0, 0]],
        se: ['frost_snowcap_rocks', null, 0, 0.9, [0, 0]],
        ne: ['frost_berry_tuft', null, 0, 1, [0, 0]],
      }),
      T('rime_mirror_lake', 'pond', 1, 2, 0, {
        nw: ['frost_crystal_cluster', null, 0, 0.8, [-0.2, -0.2]],
        se: ['frost_berry_tuft', null, 0, 1, [0.2, 0.2]],
      }),
      T('rime_aurora_igloo', 'meadow', 2, 2, 0, {
        c: ['frost_igloo_retreat', null, -45, 1.65, [0, 0]],
        nw: ['flower_patch', 'lilac', 0, 1, [0, 0]],
      }),
    ],
  },

  // Formal French garden, mirror-symmetric about the camera axis (0,0)→(2,2): gazebo at the back, twin cubic
  // topiaries, a formal lily basin in the exact centre, twin parterres, bench and sculpture, arch at the front.
  'pastel-french-garden': {
    dye: 0.1,
    trees: [['hybrid_tree_tropiary', 'Topiary Terrace', 'Owner Low-Poly Cubic Green Topiary Tree (mirrored pair).']],
    tiles: [
      T('rose_ivory_gazebo', 'meadow', 0, 0, 0, {
        c: ['sakura_pavilion', null, 0, 1, [0.12, 0.12]],
      }),
      T('rose_topiary_terrace', 'meadow', 1, 0, 0, {
        c: ['hybrid_tree_tropiary', null, 0, 0.9, [0.15, 0]],
        sw: ['bush_round', 'green', 0, 0.9, [0, 0]],
        se: ['dream_flower_cluster', null, 0, 1, [0, 0]],
      }),
      T('rose_topiary_walk', 'meadow', 0, 1, 0, {
        c: ['hybrid_tree_tropiary', null, 0, 0.9, [0, 0.15]],
        ne: ['bush_round', 'green', 0, 0.9, [0, 0]],
        se: ['dream_flower_cluster', null, 0, 1, [0, 0]],
      }),
      T('rose_lily_basin', 'pond', 1, 1, 0, {
        c: ['lily_pads', null, 0, 0.8, [0, 0]],
        nw: ['bush_round', 'blossom', 0, 0.7, [-0.2, -0.2]],
        se: ['bush_round', 'blossom', 0, 0.7, [0.2, 0.2]],
        ne: ['bush_round', 'blossom', 0, 0.7, [0.2, -0.2]],
        sw: ['bush_round', 'blossom', 0, 0.7, [-0.2, 0.2]],
      }),
      T('rose_rose_parterre', 'meadow', 2, 0, 0, {
        nw: ['sakura_blossom_cluster', null, 0, 1, [0, 0]],
        se: ['sakura_blossom_cluster', null, 0, 1, [0, 0]],
        ne: ['bush_round', 'green', 0, 0.85, [0, 0]],
        sw: ['bush_round', 'green', 0, 0.85, [0, 0]],
        c: ['flower_patch', 'pink', 0, 1, [0, 0]],
      }),
      T('rose_lilac_parterre', 'meadow', 0, 2, 0, {
        nw: ['sakura_blossom_cluster', null, 0, 1, [0, 0]],
        se: ['sakura_blossom_cluster', null, 0, 1, [0, 0]],
        ne: ['bush_round', 'green', 0, 0.85, [0, 0]],
        sw: ['bush_round', 'green', 0, 0.85, [0, 0]],
        c: ['flower_patch', 'lilac', 0, 1, [0, 0]],
      }),
      T('rose_lovers_bench', 'meadow', 2, 1, 0, {
        c: ['frost_bench', null, -90, 1, [0, 0]],
        ne: ['dream_flower_cluster', null, 0, 1, [0, 0]],
        sw: ['dream_flower_cluster', null, 0, 1, [0, 0]],
      }),
      T('rose_sculpture_lawn', 'meadow', 1, 2, 0, {
        c: ['orbit_dial', null, 0, 0.9, [0, 0]],
        ne: ['dream_flower_cluster', null, 0, 1, [0, 0]],
        sw: ['dream_flower_cluster', null, 0, 1, [0, 0]],
      }),
      T('rose_lavender_arch', 'meadow', 2, 2, 0, {
        c: ['garland_arch', null, 45, 1, [0, 0]],
        nw: ['lavender_berry_bush', null, 0, 1, [0, 0]],
        se: ['lavender_berry_bush', null, 0, 1, [0, 0]],
      }),
    ],
  },

  // Dry golden savanna-desert: open sand, joshua, saguaro and acacia spaced apart, the split mesa at the back,
  // one deep well at the left; no stream, no bridge, wide open walking ground in the middle.
  'golden-oasis': {
    dye: 0.05,
    trees: [
      ['hybrid_tree_joshua', 'Joshua Grove', 'Owner Stylized Joshua Tree in Bloom (primary).'],
      ['sun_saguaro', 'Saguaro Ridge', 'Owner Flowering Saguaro Cactus via the existing sun_saguaro object.'],
      ['hybrid_tree_acacia', 'Acacia Shade', 'Owner Stylized Low-Poly Acacia Tree.'],
    ],
    tiles: [
      T('dune_acacia_shade', 'meadow', 0, 0, 0, {
        c: ['hybrid_tree_acacia', null, -60, 0.86, [-0.1, -0.1]],
        se: ['sun_desert_bloom', null, 0, 1, [0, 0]],
      }),
      T('dune_split_mesa', 'meadow', 1, 0, 0, {
        c: ['sun_sandstone_canyon', null, 0, 0.9, [0, -0.05]],
        sw: ['sun_cactus_round', null, 0, 1, [0, 0]],
      }),
      T('dune_saguaro_ridge', 'meadow', 2, 0, 0, {
        c: ['sun_saguaro', null, 0, 0.95, [0, 0]],
        sw: ['sun_saguaro_small', null, 0, 1, [0, 0]],
      }),
      T('dune_singing_dunes', 'meadow', 0, 1, 0, {
        c: ['sun_dune_large', null, 30, 1.1, [0, 0]],
        ne: ['sun_oasis_reeds', null, 0, 0.9, [0, 0]],
      }),
      T('dune_sun_dial', 'meadow', 1, 1, 0, {
        sw: ['sun_desert_bloom', null, 0, 1, [0, 0]],
        ne: ['sun_sandstone_rocks', null, 0, 0.8, [0, 0]],
      }),
      T('dune_joshua_grove', 'meadow', 1, 2, 0, {
        c: ['hybrid_tree_joshua', null, 0, 1, [0, 0.05]],
        nw: ['flower_patch', 'yellow', 0, 1, [0, 0]],
      }),
      T('dune_deep_well', 'pond', 0, 2, 0, {
        nw: ['sun_oasis_reeds', null, 0, 1, [-0.2, -0.2]],
        se: ['sun_desert_bloom', null, 0, 1, [0.2, 0.2]],
      }),
      T('dune_prickly_pear', 'meadow', 2, 2, 0, {
        nw: ['sun_cactus_round', null, 0, 1.1, [0, 0]],
        se: ['sun_succulent_rosette', null, 0, 1, [0, 0]],
        e: ['sun_desert_bloom', null, 0, 1, [0, 0]],
      }),
      T('dune_nomad_camp', 'meadow', 2, 1, 0, {
        c: ['sun_nomad_retreat', null, -45, 1.06, [0.05, 0]],
      }),
    ],
  },

  // Dreamy twilight: two dungeon-crystal trees frame the side corners; a veil cascade at the back-left fills a
  // corner pool; a star arch in the centre, luminous flowers and the sleeping log toward the front.
  'enchanted-twilight-forest': {
    dye: 0.06,
    trees: [['hybrid_tree_dungeon', 'Violet Crown', 'Owner Enchanted Dungeon Crystal Tree (two placements), authored violet kept.']],
    tiles: [
      T('dusk_starry_pond', 'pond_inlet', 0, 0, 1, {
        c: ['lily_pads', null, 0, 0.9, [0, 0]],
        s: ['moonbell_sprout', null, 0, 1, [0, 0.1]],
      }),
      T('dusk_evening_veil', 'spring_source', 1, 0, 1, {
        c: ['woodland_waterfall', null, 0, 1, [0, 0.02]],
        nw: ['dream_flower_cluster', null, 0, 1, [0, 0]],
      }),
      T('dusk_violet_crown', 'meadow', 2, 0, 0, {
        c: ['hybrid_tree_dungeon', null, 0, 0.9, [0, 0]],
      }),
      T('dusk_fairy_rings', 'meadow', 0, 1, 0, {
        nw: ['mushroom_pastel_cluster', null, 0, 1, [0, 0]],
        se: ['mushroom_pastel_cluster', null, 40, 0.9, [0, 0]],
        ne: ['dream_flower_cluster', null, 0, 1, [0, 0]],
      }),
      T('dusk_star_arch', 'meadow', 2, 2, 0, {
        c: ['garland_arch', null, 45, 1, [0, 0]],
        se: ['dream_flower_cluster', null, 0, 1, [0, 0]],
      }),
      T('dusk_firefly_hill', 'meadow', 2, 1, 0, {
        c: ['stone_lantern', null, 0, 1, [0, 0]],
        sw: ['lavender_berry_bush', null, 0, 1, [0, 0]],
        ne: ['moonbell_sprout', null, 0, 1, [0, 0]],
      }),
      T('dusk_amethyst_crown', 'meadow', 0, 2, 0, {
        c: ['hybrid_tree_dungeon', null, 150, 0.86, [0.05, -0.05]],
      }),
      T('dusk_blush_ferns', 'meadow', 1, 2, 0, {
        nw: ['dream_flower_cluster', null, 0, 1, [0, 0]],
        se: ['flower_patch', 'lilac', 0, 1, [0, 0]],
        e: ['sakura_garden_rocks', null, 0, 1, [0, 0]],
      }),
      T('dusk_sleeping_log', 'meadow', 1, 1, 0, {
        c: ['hollow_log_retreat', 'classic', 45, 1, [0, 0]],
        nw: ['mushroom_pastel_cluster', null, 0, 0.9, [0, 0]],
      }),
    ],
  },

  // Ancient moss shrine: the banyan dominates the back corner, the shrine temple sits in the centre, the fern
  // falls drop at the left corner into a lotus pool; a pilgrim path climbs the right edge past moss lanterns.
  'mossy-sanctuary': {
    dye: 0.08,
    trees: [['hybrid_tree_banyan', 'Sacred Grove', 'Owner Majestic Stylized Banyan Tree, aerial roots kept.']],
    tiles: [
      T('fern_sacred_grove', 'meadow', 0, 0, 0, {
        c: ['hybrid_tree_banyan', null, 20, 0.8, [-0.15, -0.15]],
      }),
      T('fern_guardian_stones', 'meadow', 1, 0, 0, {
        c: ['stone_lantern', null, 0, 1, [0, 0]],
        ne: ['sun_sandstone_column', null, 0, 0.9, [0, 0]],
        sw: ['sakura_moss_mound', null, 0, 1, [0, 0]],
      }),
      T('fern_prayer_steps', 'meadow', 2, 0, 0, {
        c: ['stepping_stones', null, 30, 1, [0, 0]],
        nw: ['sun_sandstone_column', null, 0, 0.85, [0, 0]],
        se: ['sakura_moss_mound', null, 0, 1, [0, 0]],
      }),
      T('fern_ivy_ruin', 'meadow', 0, 1, 0, {
        c: ['garland_arch', null, 45, 1, [0, 0]],
        sw: ['sakura_moss_mound', null, 0, 1, [0, 0]],
      }),
      T('fern_sun_shrine', 'meadow', 1, 1, 0, {
        c: ['sun_sun_temple', null, 45, 0.96, [0.1, 0.1]],
      }),
      T('fern_moss_lantern', 'path_end', 2, 1, 2, {
        n: ['stone_lantern', null, 0, 0.9, [0, 0]],
        nw: ['sakura_garden_rocks', null, 0, 1, [0, 0]],
      }),
      T('fern_fern_falls', 'spring_source', 0, 2, 3, {
        c: ['woodland_waterfall', null, 0, 1, [0, 0.02]],
        nw: ['sakura_moss_mound', null, 0, 1, [0, 0]],
      }),
      T('fern_lotus_pool', 'pond_inlet', 1, 2, 3, {
        c: ['lily_pads', null, 0, 0.9, [0, 0]],
        s: ['flower_patch', 'white', 0, 1, [0, 0.1]],
      }),
      T('fern_pilgrim_path', 'path_end', 2, 2, 0, {
        w: ['wooden_lantern', null, 0, 1, [0, 0]],
        se: ['sakura_moss_mound', null, 0, 1, [0, 0]],
      }),
    ],
  },

  // Volcanic valley: a lava river runs the BACK edge from the molten falls into the fire pool; molten trees in
  // the centre and on the coal bed; basalt spires on the left, a hot spring at the left corner, kiln at front.
  'ember-valley': {
    dye: 0.06,
    trees: [['hybrid_tree_molten', 'Cinder Tree', 'Owner Molten Crystal Tree (two placements), authored lava glow kept.']],
    tiles: [
      T('forge_molten_falls', 'spring_source', 0, 0, 3, {
        c: ['woodland_waterfall', null, 0, 1, [0, 0.02]],
        nw: ['frost_crystal_cluster', null, 0, 1, [0, 0]],
      }),
      T('forge_anvil_bridge', 'stream_straight', 1, 0, 3, {
        c: ['wooden_bridge', null, 0, 1, [0, 0]],
      }),
      T('forge_fire_pool', 'pond_inlet', 2, 0, 3, {
        s: ['frost_crystal_cluster', null, 0, 0.9, [0, 0.1]],
      }),
      T('forge_basalt_spires', 'meadow', 0, 1, 0, {
        c: ['frost_crystal_cliff', null, 0, 0.9, [0, 0]],
        se: ['frost_crystal_cluster', null, 0, 0.9, [0, 0]],
      }),
      T('forge_cinder_tree', 'meadow', 2, 1, 0, {
        c: ['hybrid_tree_molten', null, 0, 0.9, [-0.1, -0.2]],
      }),
      T('forge_coal_bed', 'meadow', 0, 2, 0, {
        c: ['hybrid_tree_molten', null, 140, 0.88, [-0.1, 0.1]],
        ne: ['flower_patch', 'yellow', 0, 1, [0, 0]],
      }),
      T('forge_hot_spring', 'pond', 1, 2, 0, {
        nw: ['autumn_rocks', null, 0, 0.8, [-0.15, -0.15]],
        se: ['frost_crystal_cluster', null, 0, 0.8, [0.2, 0.2]],
      }),
      T('forge_copper_forge', 'meadow', 1, 1, 0, {
        c: ['frost_hearth_base', null, 0, 1, [0, 0]],
        ne: ['frost_crystal_cluster', null, 0, 1, [0, 0]],
        sw: ['autumn_rocks', null, 0, 0.8, [0, 0]],
      }),
      T('forge_kiln_hollow', 'meadow', 2, 2, 0, {
        c: ['frost_crystal_cluster', null, 20, 1.25, [0, 0]],
        nw: ['autumn_rocks', null, 0, 0.9, [0, 0]],
        se: ['frost_crystal_cluster', null, 60, 0.8, [0, 0]],
      }),
    ],
  },

  // Extraterrestrial garden: a giant spore tree at the back and a smaller one on the reef, two crater pools on
  // the side corners, regolith mounds and prism crystals; the observatory dial and the moon pod. No river.
  'alien-lunar-garden': {
    dye: 0.08,
    trees: [['hybrid_tree_mushroom', 'Spore Tree', 'Owner Alien Mushroom Tree Sculptures (two placements); crystals only as small accents.']],
    tiles: [
      T('luna_spore_tree', 'meadow', 0, 0, 0, {
        c: ['hybrid_tree_mushroom', null, 0, 1, [0.1, 0.1]],
      }),
      T('luna_observatory', 'meadow', 1, 0, 0, {
        c: ['orbit_dial', null, 0, 1, [0, 0]],
        sw: ['frost_crystal_cluster', null, 0, 0.8, [0, 0]],
      }),
      T('luna_tidal_mirror', 'pond', 2, 0, 0, {
        nw: ['frost_crystal_cluster', null, 0, 0.8, [-0.2, -0.2]],
        se: ['mushroom_pastel_cluster', null, 0, 1, [0.2, 0.2]],
      }),
      T('luna_spore_ring', 'meadow', 0, 1, 0, {
        nw: ['mushroom_pastel_cluster', null, 0, 1, [0, 0]],
        se: ['mushroom_pastel_cluster', null, 30, 1, [0, 0]],
        ne: ['frost_snow_mound', null, 0, 1, [0, 0]],
      }),
      T('luna_crater_rim', 'meadow', 1, 1, 0, {
        c: ['frost_snow_mound', null, 0, 1.2, [0, 0]],
        nw: ['frost_snow_mound', null, 60, 0.9, [0, 0]],
        se: ['frost_crystal_cluster', null, 0, 0.9, [0, 0]],
      }),
      T('luna_mint_reef', 'meadow', 2, 1, 0, {
        c: ['hybrid_tree_mushroom', null, 200, 0.9, [0.05, 0]],
        sw: ['flower_patch', 'lilac', 0, 1, [0, 0]],
      }),
      T('luna_gravity_well', 'pond', 0, 2, 0, {
        ne: ['frost_crystal_cluster', null, 0, 0.8, [0.2, -0.2]],
        sw: ['mushroom_pastel_cluster', null, 0, 1, [-0.2, 0.2]],
      }),
      T('luna_moon_pod', 'meadow', 1, 2, 0, {
        c: ['cozy_nest', null, -45, 1, [0, 0]],
        ne: ['frost_crystal_cluster', null, 0, 0.8, [0, 0]],
      }),
      T('luna_prism_field', 'meadow', 2, 2, 0, {
        nw: ['frost_crystal_cluster', null, 0, 1, [0, 0]],
        c: ['frost_snow_mound', null, 0, 1, [0, 0]],
        se: ['frost_crystal_cluster', null, 40, 0.9, [0, 0]],
        sw: ['lagoon_coral_fan', null, 0, 1, [0, 0]],
      }),
    ],
  },

  // Mechanical ecosystem on a cross of brass walks: the gear tree and its cubic topiary at the back, glasshouse
  // and dome gazebo on the sides, the orrery dial in the central plaza, a patina pool at the left corner.
  'clockwork-botanical-garden': {
    dye: 0.06,
    trees: [
      ['hybrid_tree_streampunk', 'Clockmaker’s Tree', 'Owner Steampunk Gear Tree with Amber Cores (primary).'],
      ['hybrid_tree_tropiary', 'Gear Topiary', 'Owner Low-Poly Cubic Topiary as the concept’s cubic hedge tree.'],
    ],
    tiles: [
      T('brass_clockmakers_tree', 'meadow', 0, 0, 0, {
        c: ['hybrid_tree_streampunk', null, 0, 0.95, [-0.1, -0.1]],
      }),
      T('brass_watchmakers_gate', 'path_end', 1, 0, 2, {
        n: ['garland_arch', null, 0, 0.9, [0, 0.05]],
      }),
      T('brass_gear_topiary', 'meadow', 2, 0, 0, {
        c: ['hybrid_tree_tropiary', null, 0, 0.88, [0, 0]],
        sw: ['sun_sun_mosaic', null, 0, 0.8, [0, 0]],
      }),
      T('brass_glasshouse', 'meadow', 0, 1, 0, {
        c: ['palm_house', null, 90, 1, [0, 0]],
      }),
      T('brass_brass_sundial', 'path_tee', 1, 1, 0, {
        w: ['orbit_dial', null, 0, 0.85, [0.12, 0]],
      }),
      T('brass_gear_lawn', 'path_end', 2, 1, 3, {
        e: ['frost_bench', null, -90, 1, [0, 0]],
        ne: ['flower_patch', 'yellow', 0, 1, [0, 0]],
        se: ['sun_desert_bloom', null, 0, 1, [0, 0]],
      }),
      T('brass_patina_pool', 'pond', 0, 2, 0, {
        c: ['lily_pads', null, 0, 0.8, [0, 0]],
        ne: ['sun_desert_bloom', null, 0, 1, [0.2, -0.2]],
      }),
      T('brass_sunflower_walk', 'path_end', 1, 2, 0, {
        sw: ['sun_desert_bloom', null, 0, 1, [0, 0]],
        se: ['dream_flower_cluster', null, 0, 1, [0, 0]],
        s: ['sun_desert_bloom', null, 0, 1, [0, 0]],
      }),
      T('brass_dome_gazebo', 'meadow', 2, 2, 0, {
        c: ['sakura_pavilion', null, 0, 1, [0, 0]],
      }),
    ],
  },

  // Underground cavern: crystal cliffs wall the back like a cave, the crystal tree glows at the right; a quartz
  // spring falls from the left into the central cyan pool; a lit grotto, prism arch and glowcaps at the front.
  'crystal-cavern': {
    dye: 0.1,
    trees: [['hybrid_tree_crystal', 'Amethyst Tree', 'Owner Glowing Crystal Tree in Indigo Bloom, authored crystal colour kept.']],
    tiles: [
      T('geode_geode_wall', 'meadow', 0, 0, 0, {
        c: ['frost_crystal_cliff', null, 45, 1, [-0.1, -0.1]],
        se: ['frost_crystal_cluster', null, 0, 1, [0, 0]],
      }),
      T('geode_tourmaline_shelf', 'meadow', 1, 0, 0, {
        n: ['frost_crystal_cliff', null, 0, 0.85, [0, 0]],
        sw: ['frost_crystal_cluster', null, 0, 0.9, [0, 0]],
        se: ['sakura_garden_rocks', null, 0, 1, [0, 0]],
      }),
      T('geode_amethyst_tree', 'meadow', 2, 0, 0, {
        c: ['hybrid_tree_crystal', null, 0, 0.92, [0, 0]],
      }),
      T('geode_quartz_falls', 'spring_source', 0, 1, 3, {
        c: ['woodland_waterfall', null, 0, 1, [0, 0.02]],
        nw: ['frost_crystal_cluster', null, 0, 1, [0, 0]],
      }),
      T('geode_cyan_pool', 'pond_inlet', 1, 1, 3, {
        s: ['frost_crystal_cluster', null, 0, 0.9, [0, 0.1]],
      }),
      T('geode_glowcaps', 'meadow', 2, 1, 0, {
        nw: ['mushroom_pastel_cluster', null, 0, 1, [0, 0]],
        se: ['mushroom_pastel_cluster', null, 30, 0.9, [0, 0]],
        ne: ['frost_crystal_cluster', null, 0, 1, [0, 0]],
      }),
      T('geode_prism_arch', 'meadow', 0, 2, 0, {
        w: ['frost_crystal_cliff', null, 90, 0.7, [-0.1, 0]],
        c: ['garland_arch', null, 45, 0.95, [0.25, 0.05]],
        ne: ['frost_crystal_cluster', null, 0, 0.9, [0, 0]],
      }),
      T('geode_ember_grotto', 'meadow', 1, 2, 0, {
        c: ['frost_crystal_cluster', null, 0, 1.25, [0, 0]],
        nw: ['mushroom_pastel_cluster', null, 0, 1, [0, 0]],
        se: ['frost_snowcap_rocks', null, 30, 0.8, [0, 0]],
      }),
      T('geode_echo_ring', 'meadow', 2, 2, 0, {
        sw: ['frost_bench', null, 0, 1, [0, 0]],
        nw: ['frost_crystal_cluster', null, 0, 1, [0, 0]],
        c: ['frost_snowcap_rocks', null, 0, 0.9, [0, 0]],
        se: ['flower_patch', 'lilac', 0, 1, [0, 0]],
      }),
    ],
  },
};
