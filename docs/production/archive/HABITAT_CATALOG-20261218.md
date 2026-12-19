# Historical habitat catalog

This 2026-12-18 recovery record is superseded by the [current catalog](../HABITAT_CATALOG.md). Its measurements describe that historical run.

# Dioramates — Habitat catalog

Status date: 2026-12-18 (Asia/Bangkok). Technical recovery catalogue; **not a human art or Thai approval record**.

This catalogue is the readable inventory of the scenes registered in `src/core/content.ts` → `HABITAT_SCENES`. The machine sources of truth remain `content/scenes/*.json`, `content/objects.json`, `content/materials.json` and the locale catalogs. The generated Bible tables remain authoritative for their own sections.

## What the counts mean

- **Registered habitat scene files: 20** — the 7 pre-existing scenes plus the 13 new Living gardens. Each is a 3×3 nine-tile scene.
- **New Living gardens: 13**, all `meta.status: "provisional"` (candidate pending Human Art and native Thai review).
- **Named tile placements in the new gardens: 117** (13 × 9), with bilingual names for every tile.
- **`content/collection.json` habitat themes: 18** — this is the collection/economy theme catalogue, a separate list from registered playable scene files. Do not report it as the habitat scene count.
- The 7 pre-existing scene files were preserved; their saved/approved state was not changed by this recovery.

## Registered scenes overview

| # | Scene ID | English display name | ไทย (catalogue copy, unreviewed) | Status in scene file | Tiles |
|---|---|---|---|---|---|
| 1 | `forest-glade` | Curlet's Secret Garden | สวนลับของ Curlet | provisional | 9 |
| 2 | `moonbell-springs` | Moonbell Springs | บ่อน้ำกระดิ่งจันทร์ | provisional | 9 |
| 3 | `sakura-retreat` | Sakura Retreat | เรือนพักซากุระ | provisional | 9 |
| 4 | `autumn-hollow` | Autumn Hollow | หุบเหวใบไม้ร่วง | provisional | 9 |
| 5 | `coral-lagoon` | Coral Lagoon | ทะเลสาบปะการัง | provisional | 9 |
| 6 | `frostveil-village` | Frostveil Village | หมู่บ้านหมอกเหมันต์ | provisional | 9 |
| 7 | `sunbloom-desert` | Sunbloom Desert | ทะเลทรายดอกตะวัน | provisional | 9 |
| 8 | `forgotten-hollow` | Forgotten Hollow | โพรงไม้ที่ถูกลืม | provisional | 9 |
| 9 | `oasis-ruins-sanctuary` | Oasis Ruins Sanctuary | วิหารโบราณกลางโอเอซิส | provisional | 9 |
| 10 | `countryside-waterfall-village` | Countryside Waterfall Village | หมู่บ้านริมน้ำตก | provisional | 9 |
| 11 | `fantasy-tea-garden` | Fantasy Tea Garden | สวนชามหัศจรรย์ | provisional | 9 |
| 12 | `frostland-kingdom` | Frostland Kingdom | อาณาจักรหิมะ | provisional | 9 |
| 13 | `pastel-french-garden` | Pastel French Garden | สวนฝรั่งเศสสีพาสเทล | provisional | 9 |
| 14 | `golden-oasis` | Golden Oasis | โอเอซิสสีทอง | provisional | 9 |
| 15 | `enchanted-twilight-forest` | Enchanted Twilight Forest | ป่าสนธยาต้องมนตร์ | provisional | 9 |
| 16 | `mossy-sanctuary` | Mossy Sanctuary | ศาลเจ้ากลางมอส | provisional | 9 |
| 17 | `ember-valley` | Ember Valley | หุบเขาเถ้าถ่าน | provisional | 9 |
| 18 | `alien-lunar-garden` | Alien Lunar Garden | สวนจันทราต่างดาว | provisional | 9 |
| 19 | `clockwork-botanical-garden` | Clockwork Botanical Garden | สวนพฤกษาแห่งกลไก | provisional | 9 |
| 20 | `crystal-cavern` | Crystal Cavern | ถ้ำผลึก | provisional | 9 |

## The 13 Living gardens (provisional candidates)

Each garden has its own three themed terrain remaps, flower/grass scatter palette, tree glaze/breeze motion, water profile and local discovery gesture. All thirteen opt into local light, night pools, dawn/rain mist, storm/rainbow moments and drifting water cells. Sun shafts are enabled only where listed. Counts below are from the static integration run (empty roster, authored content).

| Garden | ไทย | Seed | Placed objects | Walkable nav cells | Focal tree runtime mesh | Local discovery tags | Extra note |
|---|---|---:|---:|---:|---|---|---|
| Forgotten Hollow (`forgotten-hollow`) | โพรงไม้ที่ถูกลืม | 301 | 32 | 352 | `assets/environment/tree-lab/tree_hollow.runtime.glb` (object `hybrid_tree_hollow`) | `hearth`, `mushroom` | luminous water radiance 0.1; water drift 0.56 |
| Oasis Ruins Sanctuary (`oasis-ruins-sanctuary`) | วิหารโบราณกลางโอเอซิส | 320 | 22 | 304 | `assets/environment/tree-lab/tree_coconut.runtime.glb` (object `hybrid_tree_coconut`) | `temple`, `ruin` | water drift 0.32 |
| Countryside Waterfall Village (`countryside-waterfall-village`) | หมู่บ้านริมน้ำตก | 339 | 21 | 335 | `assets/environment/tree-lab/tree_birch.runtime.glb` (object `hybrid_tree_birch`) | `barley_mill` | sun shafts; water drift 0.32 |
| Fantasy Tea Garden (`fantasy-tea-garden`) | สวนชามหัศจรรย์ | 358 | 20 | 328 | `assets/environment/tree-lab/tree_ginkgo.runtime.glb` (object `hybrid_tree_ginkgo`) | `spring`, `pavilion` | sun shafts; water drift 0.32 |
| Frostland Kingdom (`frostland-kingdom`) | อาณาจักรหิมะ | 377 | 21 | 334 | `assets/environment/tree-lab/tree_frozen.runtime.glb` (object `hybrid_tree_frozen`) | `aurora_keep`, `ice` | water drift 0.32 |
| Pastel French Garden (`pastel-french-garden`) | สวนฝรั่งเศสสีพาสเทล | 396 | 31 | 301 | `assets/environment/tree-lab/tree_tropiary.runtime.glb` (object `hybrid_tree_tropiary`) | `garland_arch`, `flower` | sun shafts; water drift 0.32 |
| Golden Oasis (`golden-oasis`) | โอเอซิสสีทอง | 415 | 18 | 435 | `assets/environment/tree-lab/tree_joshua.runtime.glb` (object `hybrid_tree_joshua`) | `canyon` | water drift 0.32 |
| Enchanted Twilight Forest (`enchanted-twilight-forest`) | ป่าสนธยาต้องมนตร์ | 434 | 19 | 318 | `assets/environment/tree-lab/tree_dungeon.runtime.glb` (object `hybrid_tree_dungeon`) | `mushroom`, `lantern` | luminous water radiance 0.21; water drift 0.56 |
| Mossy Sanctuary (`mossy-sanctuary`) | ศาลเจ้ากลางมอส | 453 | 18 | 333 | `assets/environment/tree-lab/tree_banyan.runtime.glb` (object `hybrid_tree_banyan`) | `temple`, `lantern` | sun shafts; water drift 0.32 |
| Ember Valley (`ember-valley`) | หุบเขาเถ้าถ่าน | 472 | 15 | 239 | `assets/environment/tree-lab/tree_molten.runtime.glb` (object `hybrid_tree_molten`) | `hearth`, `crystal` | luminous water radiance 0.85; water drift 0.56 |
| Alien Lunar Garden (`alien-lunar-garden`) | สวนจันทราต่างดาว | 491 | 21 | 354 | `assets/environment/tree-lab/tree_mushroom.runtime.glb` (object `hybrid_tree_mushroom`) | `orbit_dial` | luminous water radiance 0.18; water drift 0.32 |
| Clockwork Botanical Garden (`clockwork-botanical-garden`) | สวนพฤกษาแห่งกลไก | 510 | 15 | 359 | `assets/environment/tree-lab/tree_streampunk.runtime.glb` (object `hybrid_tree_streampunk`) | `palm_house`, `orbit_dial` | water drift 0.32 |
| Crystal Cavern (`crystal-cavern`) | ถ้ำผลึก | 529 | 18 | 303 | `assets/environment/tree-lab/tree_crystal.runtime.glb` (object `hybrid_tree_crystal`) | `crystal` | luminous water radiance 0.42; water drift 0.56 |

## Themed tile placements (117 named tiles)

Every tile carries a stable `nameKey` (`place.<tile-id>.name`) with English and Thai copy. The nine English display names per garden are listed below. Tile types follow the shared modular standard. Since the 2026-12-18 art correction ([ADR 0072](../../bible/decisions/0072-habitat-art-correction.md)) each garden has its own water topology (a column, a row, a corner, separate pools, one well or one basin) instead of the shared spring → bridged stream → pond column; see the [composition matrix](habitat-art-correction/README.md#4-habitat-composition-matrix).

| Garden | Nine themed tiles (English catalogue names) |
|---|---|
| Forgotten Hollow | Ruined Gate (`hush_ruined_gate`) · Ember Circle (`hush_ember_circle`) · Glowcap Bend (`hush_glowcap_bend`) · Witch’s Cottage (`hush_witchs_cottage`) · Old Watch Tree (`hush_old_watch_tree`) · Mirror Pool (`hush_mirror_pool`) · Sunken Ruins (`hush_sunken_ruins`) · Lamplighter’s Walk (`hush_lamplighters_walk`) · Black Pool (`hush_black_pool`) |
| Oasis Ruins Sanctuary | Jade Spring (`jade_jade_spring`) · Palm Court (`jade_palm_court`) · Acacia Rise (`jade_acacia_rise`) · Processional Bridge (`jade_processional_bridge`) · Broken Colonnade (`jade_broken_colonnade`) · Sun Archive (`jade_sun_archive`) · Votive Pool (`jade_votive_pool`) · Water Garden (`jade_water_garden`) · Sandstone Door (`jade_sandstone_door`) |
| Countryside Waterfall Village | Flour Mill (`mill_flour_mill`) · Birch Pasture (`mill_birch_pasture`) · Millrace Falls (`mill_millrace_falls`) · Baker’s Cottage (`mill_bakers_cottage`) · Daisy Lane (`mill_daisy_lane`) · Barley Bridge (`mill_barley_bridge`) · Pine Corner (`mill_pine_corner`) · Pumpkin Stall (`mill_pumpkin_stall`) · Duck Pond (`mill_duck_pond`) |
| Fantasy Tea Garden | Golden Tea Tree (`matcha_golden_tea_tree`) · Tasting Pavilion (`matcha_tasting_pavilion`) · Bamboo Walk (`matcha_bamboo_walk`) · Raked Sand (`matcha_raked_sand`) · Stone Basin (`matcha_stone_basin`) · Tea Kitchen (`matcha_tea_kitchen`) · Bamboo Spout (`matcha_bamboo_spout`) · Honey Bridge (`matcha_honey_bridge`) · Koi Pool (`matcha_koi_pool`) |
| Frostland Kingdom | Silver Bough (`rime_silver_bough`) · Ice Palace (`rime_ice_palace`) · Frozen Cascade (`rime_frozen_cascade`) · Sled Run (`rime_sled_run`) · Snow Gate (`rime_snow_gate`) · Thaw Pool (`rime_thaw_pool`) · Lavender Snow (`rime_lavender_snow`) · Mirror Lake (`rime_mirror_lake`) · Aurora Igloo (`rime_aurora_igloo`) |
| Pastel French Garden | Ivory Gazebo (`rose_ivory_gazebo`) · Topiary Terrace (`rose_topiary_terrace`) · Topiary Walk (`rose_topiary_walk`) · Lily Basin (`rose_lily_basin`) · Rose Parterre (`rose_rose_parterre`) · Lilac Parterre (`rose_lilac_parterre`) · Lovers’ Bench (`rose_lovers_bench`) · Sculpture Lawn (`rose_sculpture_lawn`) · Lavender Arch (`rose_lavender_arch`) |
| Golden Oasis | Acacia Shade (`dune_acacia_shade`) · Split Mesa (`dune_split_mesa`) · Saguaro Ridge (`dune_saguaro_ridge`) · Singing Dunes (`dune_singing_dunes`) · Sun Dial (`dune_sun_dial`) · Joshua Grove (`dune_joshua_grove`) · Deep Well (`dune_deep_well`) · Prickly Pear (`dune_prickly_pear`) · Nomad Camp (`dune_nomad_camp`) |
| Enchanted Twilight Forest | Starry Pond (`dusk_starry_pond`) · Evening Veil (`dusk_evening_veil`) · Violet Crown (`dusk_violet_crown`) · Fairy Rings (`dusk_fairy_rings`) · Star Arch (`dusk_star_arch`) · Firefly Hill (`dusk_firefly_hill`) · Amethyst Crown (`dusk_amethyst_crown`) · Blush Ferns (`dusk_blush_ferns`) · Sleeping Log (`dusk_sleeping_log`) |
| Mossy Sanctuary | Sacred Grove (`fern_sacred_grove`) · Guardian Stones (`fern_guardian_stones`) · Prayer Steps (`fern_prayer_steps`) · Ivy Ruin (`fern_ivy_ruin`) · Sun Shrine (`fern_sun_shrine`) · Moss Lantern (`fern_moss_lantern`) · Fern Falls (`fern_fern_falls`) · Lotus Pool (`fern_lotus_pool`) · Pilgrim Path (`fern_pilgrim_path`) |
| Ember Valley | Molten Falls (`forge_molten_falls`) · Anvil Bridge (`forge_anvil_bridge`) · Fire Pool (`forge_fire_pool`) · Basalt Spires (`forge_basalt_spires`) · Cinder Tree (`forge_cinder_tree`) · Coal Bed (`forge_coal_bed`) · Hot Spring (`forge_hot_spring`) · Copper Forge (`forge_copper_forge`) · Ember Crystal Hollow (`forge_kiln_hollow`) |
| Alien Lunar Garden | Spore Tree (`luna_spore_tree`) · Observatory (`luna_observatory`) · Tidal Mirror (`luna_tidal_mirror`) · Spore Ring (`luna_spore_ring`) · Crater Rim (`luna_crater_rim`) · Mint Reef (`luna_mint_reef`) · Gravity Well (`luna_gravity_well`) · Moon Pod (`luna_moon_pod`) · Prism Field (`luna_prism_field`) |
| Clockwork Botanical Garden | Clockmaker’s Tree (`brass_clockmakers_tree`) · Watchmaker’s Gate (`brass_watchmakers_gate`) · Gear Topiary (`brass_gear_topiary`) · Glasshouse (`brass_glasshouse`) · Brass Sundial (`brass_brass_sundial`) · Gear Lawn (`brass_gear_lawn`) · Patina Pool (`brass_patina_pool`) · Sunflower Walk (`brass_sunflower_walk`) · Dome Gazebo (`brass_dome_gazebo`) |
| Crystal Cavern | Geode Wall (`geode_geode_wall`) · Tourmaline Shelf (`geode_tourmaline_shelf`) · Amethyst Tree (`geode_amethyst_tree`) · Quartz Falls (`geode_quartz_falls`) · Cyan Pool (`geode_cyan_pool`) · Glowcaps (`geode_glowcaps`) · Prism Arch (`geode_prism_arch`) · Crystal Grotto (`geode_ember_grotto`) · Echo Ring (`geode_echo_ring`) |

## New landmark object definitions used by the gardens

| Object ID | English name | ไทย (catalogue copy, unreviewed) | Category | Height (m) | Footprint blocks? | Placements in new gardens | Notes |
|---|---|---|---|---:|---|---:|---|
| `barley_mill` | Barley Windmill | กังหันลมข้าวบาร์เลย์ | decor | 1.8 | yes | 1 | rotor on 16 named wheel parts about `z`, rate 0 rad/s, wind gain -2.65, response 1.3 s |
| `orbit_dial` | Celestial Dial | วงแหวนดารา | decor | 1.43 | yes | 3 | rotor on 6 named wheel parts about `y`, rate 0.19 rad/s, wind gain 0.24, response 2.7 s |
| `aurora_keep` | Aurora Palace | ปราสาทแสงเหนือ | decor | 2 | yes | 1 |  |
| `garland_arch` | Wishing Arch | ซุ้มอธิษฐาน | decor | 1.56 | yes | 7 |  |
| `palm_house` | Copper Conservatory | เรือนกระจกทองแดง | decor | 1.67 | yes | 1 |  |

The two animated ornament definitions are `barley_mill` (Barley Windmill, 16 wheel parts, z axis, still-air rate 0, wind gain −2.65, response 1.3 s) and `orbit_dial` (Celestial Dial, 6 wheel parts, y axis, still-air rate 0.19 rad/s, wind gain 0.24, response 2.7 s). Their rotations are transient, visual-only and inside the fixed authored collision envelope; no save field was added.

## Provenance

- Catalog generated during the 2026-12-18 recovery from `reports/production/living-gardens/recovery/static-validation.json`; garden rows, tile names and landmark counts refreshed by the 2026-12-18 habitat art correction from `reports/production/habitat-art-correction/static-validation.json` and the current content/locale files; no counts are hand-typed.
- Companion records: [Living gardens README](living-gardens/README.md) · [Implementation progress](living-gardens/IMPLEMENTATION_PROGRESS.md) · [Test evidence](living-gardens/TEST_EVIDENCE.md) · [Known issues](living-gardens/KNOWN_ISSUES.md) · [Master Bible](../../bible/README.md).
