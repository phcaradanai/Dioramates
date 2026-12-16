# H06 Sunbloom Desert — production record and evidence

**Status: provisional technical candidate for local integration only. Art/content is not human-approved; no public push was performed.** Evidence collected 2026-12-16 around08:20–08:40 +07. Raw measurements and actual PNGs live in reports/sunbloom/.

## 1. What the player receives

Sunbloom is the seventh registered PocketWorld habitat: nine independently reusable 2 m sand tiles forming a3×3 fantasy desert. Its silhouette is deliberately different from alpine Frostveil, coastal Coral Lagoon and green woodlands: **a raised terracotta/sandstone canyon-and-temple ridge above the back-right, a separate raised golden-dune crest at left-middle, and low open archaeological/oasis life below.** No rivers, bridges or waterfalls were added. The only water is one small rounded turquoise oasis.

| Tile | Role | Actual final content |
|---|---|---|
| A1 Sunbloom Grove | desert signature grove | Two unchanged owner Flowering Saguaro Cacti form tall ribbed golden-flowered sentinels at left/right rear; original low barrel cactus, little two-armed columnar cactus and three golden/peach/ivory sage bloom tufts bring vegetation down to creature scale. |
| A2 Sandstone Canyon | hero geology, level+1 | Original asymmetric formation of three rounded towers, each stacked from individually coloured matte strata (sandstone brown, pale golden, peach, terracotta); carved ledges, eroded seams, fallen rounded slabs and tiny sage tufts in crevices. |
| A3 Sun Temple | hero ancient architecture, level+1 | Original stepped warm-sandstone sanctuary with rounded pilasters/offering urns, ivory halo, eleven beveled gold rays around a rolled golden medallion, warm amber doorway, geometric frieze and two terracotta/ivory sun banners on gold rods. Bloom and tiny agave at its foot. |
| B1 Golden Dunes | wind-sculpted raised landscape, level+1 | Two overlapping passable golden sand overlays: main large dune made by analytically deforming a dense subdivided sphere into an asymmetric crest with leeward shift, wind-carved paired ripples and soft apron/tails; smaller secondary lobe at back-left. Warm peach/light sandstone reads against gold cap. |
| B2 Sun Plaza | open sandy gathering area | Circular original sun mosaic centre: rolled outer rim, ivory/gold inlay, twelve terracotta rays, gold beads and central dome. Two solid carved sandstone columns with gold inlay and fallen chips, rounded path stones leading south/west, sage blooms and open walkable sand. Saffron the resident Curlet(id curlet-1, native butter variant) spawns here. |
| B3 Hidden Oasis | small secondary landmark | Shared rounded pond footprint with opaque-clear turquoise water, shallow-to-deep palette, animated warm caustic filaments, reflection sheen and two tiny ambient fish. Original rounded peach/terracotta boulders at one bank, two swaying turquoise reed clumps and warm path stones at the entrance. No palm stands here after art review; reported gap below. |
| C1 Succulent Garden | sculptural botanical tile | Original teal/sage agave rosette centre plus offset rotated companion, rose-and-lilac flower hearts and two gold/ivory bloom stalks; two ribbed flowering barrel cacti, little two-armed columnar cactus, layered warm boulders, multiple sage/gold desert-bloom tufts. |
| C2 Fossil Excavation | archaeological discovery | Original ivory Sunback fossil nested in low peach sand drifts: segmented spine and vertebral beads, five rounded ribs arching out of the ground, friendly elongated skull with deep dark eye/nostril hollows, small teeth and jaw, plus nearby webbed artifacts including a fluted sandstone drum, painted pot sherd with teal/gold decoration, sun coin, loose bone and tiles. |
| C3 Nomad Retreat | cozy warm shelter | Original rounded terracotta/peach adobe hut with trowelled dome bands and buttress blocks, glowing amber arched doorway with warm cushion/lamp, timber posts/gold finials holding gently swaying patterned ivory-and-coral cloth canopy/valance/scallops, coral patterned rug, painted terracotta water jar, smaller gourd and rolled blanket. Boulders, succulent, barrel cactus and blooms flank it. |

### Art direction and honest visual review

Matte warm designer-toy pastel palette: golden sand, soft sandstone brown, muted terracotta/dusty peach, warm ivory, sage/cactus green, dusty rose/lilac accents, muted turquoise. **+30 OKLCH-checked palette colours (218→248)** and **+27 materials (137→164)** including two H06-specific non-sway rug/amber glow additions beyond the initial WIP palette map. Colours all validated in limits. Sunburst and architecture use emissive warm amber only at shelter/temple, not neon.

Real Studio inspection drove two major corrections. First render had broadleaf + saguaros + tropical palm: massive unchanged owner crowns completely hid the canyon, most of the temple and oasis/plaza. First removal still had an oversized legacy cactus collider that split nav. Final uses **only two owner Flowering Saguaros through H06 clean display registration**, compact fitted trunk collision, and no broadleaf/palm placements. Final day overview and close-ups show all nine tiles and distinct landmarks. Final canyon detail reads as **three striped rounded sandstone spires/towers with eroded ledges and sage**, a fantasy hoodoo-like canyon rather than a broad deep realistic mesa. Sun Temple is recognizable via golden sunburst and stairs. Oasis is visually turquoise/clear with ripples/caustics and fish now visible in actual capture. Retreat reads as a small warm adobe shelter with cream canopy, coral patterned trim and pottery. Geometry is chunkier/more spherical than the polished painted concept, building proportions more compact; these are provisional art limits, not human approval.

### Owner tree reuse — appropriate asset kept, unsuitable trials withdrawn honestly

- **Used:** existing registered **hybrid_tree_cactus Flowering Saguaro** visuals via display-only **sun_saguaro** pointing at unchanged **public/assets/environment/tree-lab/tree_cactus.runtime.glb**, raw source assets/models_mesh/trees/tree_cactus_v1.glb. Two placements A1.w rot−12 scale.92 and A1.ne rot8 scale.94 → placed heights3.128 m/3.196 m inside3.1–4.0 m tree standard. Raw, runtime mesh, materials, flower geometry untouched. Display registration supplies clean rest_front anchor and compact trunk-fitted cylinder offset[0,.6,0],radius.20 m,height1.2 m rather than inherited broad shell that disconnected sandy grove. This is collision adaptation to actual trunk, not tree redesign.
- **Trialled then removed:** owner Whimsical Broadleaf Tree(tree_broadleaf _v1.glb/tree_v1.runtime.glb) and owner Tropical Palm(tree_coconut_v1.glb/tree_coconut.runtime.glb). Both were initially registered and placed; actual Studio day/canyon images showed their unchanged3.2–3.27 m crowns overwhelming miniatures and hiding canyon/temple/plaza/oasis. Both placements and wrappers were withdrawn. **No generated tree or palm geometry replaced them.** A scale-appropriate owner oasis palm and shade-canopy tree remain asset-fit gaps for owner review; original low cacti/succulents/blooms are ground vegetation, not substitutes for trees. This choice prioritizes habitat readability as directed.

## 2. Shared-runtime additions — opt-in, bounded, backward compatible

| System | Implemented change | Cost / isolation |
|---|---|---|
| Wind-driven sand | Optional SceneAtmosphere.windSand {density int0..160,speed.2..3,size.4..2,color?,accent?}. New src/render/windSand.ts WindSand pool. | Absent/0 allocates nothing. One opaque InstancedMesh, tiny rounded grain20tri max3200tri. H06 density36. Hidden in overview, active=round(authored×effectScale×particleScale). One draw call. |
| Sand lanes/motion | Deterministic lanes seeded scene.seed/density radius.26.. .62m capped/inset to bounds; dry-land samples only; grains follow live ground height. Shared normalized wind vector including gust sets direction, pace, lift. Pose is pure deterministic function of lane/time/env, no accumulated state. | Grains drift .03.. .20 m above terrain, fade at ends+gentle breathing, never volumetric heavy fog. Scaled adaptive budget. No collision, nav, save or gameplay. |
| Wind erosion of footprints | src/core/surfaces.ts adds dry sand multiplier. | Still air/non-sand exact prior behaviour. Existing bounded ring/geometry used; no new footprint architecture. |
| Movement dust | Existing Particles burst('dust',response.dust) already fires on dry-sand foot contacts; H06 verified it live (dust alive16) and reused. | No duplicate animal dust emitter. |
| Fabric sway | Existing authored-GLB vertex sway used on ONLY cloth source materials via object.sway+model.swayMaterials. | No cloth physics. Retreat cloth amount.12 speed.48, temple banners.085 speed.46, reeds/blooms gentler. Shared wind shader. No independent adaptive cloth damping was found; reported limit. |
| Oasis water | Reuses shared pb-water-v5 with atmosphere.water palette/reflection and opt-in caustic filaments; atmosphere.marine fish2. | No new water renderer/pass. Oasis remains blocked water. H06 floating petals/leaves seeds limited cap24. Rain wetness shows smooth response. |

Key runtime files: src/render/windSand.ts, src/core/schema.ts, src/core/surfaces.ts, src/world/world.ts. Fabric uses existing src/render/props.ts/geometry.ts/materials.ts. Oasis uses existing terrain/water. Decision record ADR0043.

### Exact wind-erodable sand constants

Exported from surfaces.ts: SAND_WIND_SATURATION.2,SAND_WIND_BOOST.6,SAND_DRY_WET_MAX.15,SAND_DRY_SNOW_MAX.12. For finite wind speed w=hypot(windX,windZ), e=min(1,w/.2)×.6 → factor1+e∈[1,1.6]. Dry sand means profile.kind==='sand' and current wet<.15 and packed snow<.12. Deform recovery amount becomes cfg.recovery×(1−pack×.75)×(drySand?1+e:1)+snowInput×snowfall. Only existing dry-sand soil-glyph fade is multiplied by1+e under same dryness. Wet/mud/snow marks and other ground types unchanged. Alpha/deformation stay nonnegative through existing recovery. Tests:9 in tests/sunbloomRuntime.test.ts including wind faster than still air, halts when wet, non-sand unchanged, allocation/quality/lifecycle.

## 3. Original desert prop inventory — measured, reproducible

**15 runtime GLBs:203,692 triangles,102,858 vertices,6,339,948 bytes (6.046 MiB)**;15 editable .blend sources; builder tools/assets/build_sunbloom_props.py; measured report reports/sunbloom/blender-qa/blender-build-report.props.json. Every mesh: ground-centred, authored front runtime+Z, POSITION/NORMAL/TEXCOORD_0/COLOR_0, only registered material names. Clean-process **interchange15/15 PASS,0errors**, bounds consistent/triangle exact.

| Asset | Tris | Bytes | Bounds X×Y×Z m | Placement / role |
|---|---:|---:|---|---|
| sun_sun_mosaic | 10,080 | 326,508 | .868×.868×.105 | passable plaza centre |
| sun_sun_pavers | 1,760 | 56,948 | .639×.353×.058 | passable trails plaza/oasis |
| sun_sandstone_column | 2,224 | 87,516 | .401×.289×.606 | two solid plaza ruins |
| sun_desert_bloom | 6,432 | 216,976 | .236×.216×.286 | passable swaying bloom tufts many |
| sun_succulent_rosette | 14,256 | 482,184 | .442×.476×.288 | passable agave garden accents |
| sun_cactus_round | 12,800 | 402,904 | .299×.289×.340 | passable barrel cacti |
| sun_saguaro_small | 7,736 | 259,204 | .398×.162×.461 | passable low non-tree cactus |
| sun_oasis_reeds | 4,076 | 142,676 | .331×.247×.397 | passable swaying reeds |
| sun_sandstone_rocks | 3,456 | 108,596 | .619×.442×.309 | solid small warm boulder cluster reused5 sites |
| sun_archaeology_fragments | 7,396 | 263,832 | .672×.480×.300 | passable artifacts near fossil |
| sun_dune_large | 3,172 | 98,988 | .907×.669×.323 | passable sculpted sand overlay used twice |
| sun_sandstone_canyon | 36,448 | 956,200 | .959×.641×.938 | solid hero A2 |
| sun_fossil_skeleton | 25,064 | 752,092 | .859×.602×.374 | solid hero C2 |
| sun_sun_temple | 27,240 | 865,824 | 1.060×.941×.997 | solid hero A3 with cloth banners |
| sun_nomad_retreat | 41,552 | 1,317,636 | 1.039×.993×.970 | solid hero C3 with cloth canopy |

All substantive assets authored directly with bpy primitives/bevels/curve-to-mesh tubes in self-contained builder adapted from proven H04/H05 helper template. Render inspection corrected typo-class issues during authoring (fossil socket loop, pavers registered material). Final total runtime scene:36 tile types,surfacesg,p,s,w,a,n,d;106 registered objects (15new authored+1owner display registration); palette248,materials164,7 habitats. No new third-party assets/plugins/services installed.

## 4. Verification

### Tests / validation / gates

- tests/sunbloom.test.ts6 tests plus tests/sunbloomRuntime.test.ts9 = **15 passed**, covering registration,owner direct runtime,9 tiles rotations,solids/passables, raised route/temple approach,atmosphere,GLBs/material attrs/pool lifecycle. H04 coral,H05 frostveil runtime/water/marine/surface regression subsets also passed during integration. Final full repository gate count recorded in integration record below.
- Validator final H06 **0 errors,40 warnings total, none introduced by H06** (remaining warnings belong to earlier frozen heritage). Initially oversized inherited cactus collider produced2-island nav and unreachable anchors; compact fitted H06 collider and clean anchors fixed all. No validator or tests weakened.
- Final builder output all material slots resolve; tests assert total GLBs<7MB each<1.5MB.

### Physical/navigation behavior actually tested

- Levels[0,1,1,1,0,0,0,0,0] for A1..C3: raised canyon/temple ridge A2+A3 and separate dune crest B1(+.25 m).12/12 tile joins valid,diffs≤1,one nav component.
- Real tick-driven Curlet(Saffron fixture)walk from Sun Plaza lower y0 to raised Golden Dunes goal y.25: peak>.23m, final error<.2m,zero water samples,zero static intersection. Proves accessible elevation change across sand terraces. Dune overlays remain pass-through decorative relief (not physical heightfield).
- Temple approach: nearest nav point at raised Sun Temple observer anchor world y.25 lies on walkable land outside solid sanctuary; A* path exists from raised dune via plaza-side route to visitor point. Solid colliders cover canyon,temple,columns,rocks,fossil,retreat and saguaros; passables checked for dune,mosaic,pavers,plants,artifacts,reeds.
- Oasis centre layout.sample blocked water/walkable false ybelow; adjacent shore dry walkable. Rain does not turn sand into navigable water. No water entry in route.

### Real Studio evidence — installed Chromium, same PocketWorld

Final clean run tools/evidence/sunbloom-studio.mjs on isolated port5197, **ok:true,27 PNG captures,0 browser/WebGL errors,0 failed requests**, content/assets stable throughout final run. Report reports/sunbloom/studio-shots/studio-report.json. Opening clear warm summer at actual16.385h,night0,weather rain0 snow0,weather preview clear0. World info around final capture:43 placed props,9 tiles,419 walkable nav cells,2 fish2 authored,36/36 wind sand grains. Sampled Studio info.stats at final report: fps62.72,frame9.55ms,calls641,triangles1,323,642,GPU timer unavailable. HUD screenshots around60–63fps. Host-dependent, not Desktop benchmark.

Captured day/front/side/top/overlays/scale/pan; close-ups ALL nine tile ids: sunbloom_grove,sandstone_canyon,sun_temple,golden_dunes,sun_plaza,hidden_oasis,succulent_garden,fossil_excavation,nomad_retreat. Paired frame captures for temple cloth,retreat cloth,wind-driven sand; evening,dusk,dusk temple/dusk retreat,summer rain preview. Actual inspection: final day/day all9 readable; temple gold sunburst/terracotta banners legible; retreat warm glowing door/pots/cream cloth/coral valance visible; oasis turquoise animated caustics; fossil ivory skull/ribs clearly read; dunes golden smooth lobes with ripples; wind grains sparse tiny warm specks not clouds; no browser errors.

**Wind-driven sand:** actual runtimeProbe windSand {grains36,authored36} at opening and both stationary golden_dunes frames. Report windSand interval nominal1000ms/actual perfNow delta1618.9ms; whole-frame diff changed **163,650 pixels >4/255 =5.92%**,mean abs diff2.2019,max210; both frames weather clear warm,windSand36. Independent Pillow whole-frame check threshold>4 counted163? Report authoritative. Note whole-frame includes live ambient/caustics/other animation,not isolated optical flow. Sparse dust particles alive16 during scene walk from existing dry-sand footfall burst. Wind-grain pool quality/hidden overview covered runtime tests and code. 

**Fabric sway:** both cloth props configured only cloth materials in swayMaterials; actual paired PNGs show slightly different rendered frames due shared wind vertex deformation and other live animation. Independent Pillow whole-frame count absdiff>4/255: temple banners pair219,025 pixels≈7.92%; retreat canopy pair213,373≈7.72%; Studio report authoritative whole-frame counts are temple239,309px=8.66%,mean abs2.4853 over1.469s; retreat258,111px=9.34%,mean abs2.5587 over1.623s; wind sand163,650px=5.92%,mean abs2.2019 over1.007s. Independent Pillow checks also found substantial differences but use another metric/threshold and are not directly comparable. These whole-frame figures are NOT cloth-only isolation; screenshots visibly show canopy/valances and banners present, no cloth physics or per-vertex displacement export claimed. Runtime code audit confirms sway applied only to authored path named material parts; shared wind amplitude weighted by vertex height. Known limit: cloth lacks independent adaptive damping.

**Supported weather:** opening clear summer. UI Weather&Surfaces rain preview mode rain,summer,intensity.7 actual effective rain.698,weather rain0→.698,snow0,phase rain,temp25.73, wetness0→.1534; no standing pooled water recorded, sand absorbs while dampening. Oasis water healthy and caustic animation active. Sunset evening18.6h night.041,dusk19.4h night.509 captured full and close. H06 did not add snow accumulation seeds or claim cold-weather identity; shared seasonal cycle still exists globally and can be debug-previewed.

**Footprints and fading — focused final-asset real walk:** main full run's optional footprint telemetry result='not-captured' because Saffron's live nav path landed on neighbouring cells rather than the sampled target; it is not represented as captured. A separate focused run on same final assets produced footprint-focused.json ok:true,0 browser/WebGL errors and sunbloom-footprints.png. Real Weather&Surfaces Contact test→Walk Curlet here with deformation map on dry sun_plaza sand: footfall marks **0→3 at capture (all kind soil) and peaked at10**, alpha sum2.5313 at capture→peak6.9893. Whole-field sand deformation mean **0→.00478 at capture→peak.010644** (sum1.49021,max cell.66574). After **15,515ms of clear calm weather** with weather.snow0, deformation mean,sum,max had fully recovered to **0/0/0**; the10 soil prints remained but faded from peak alpha sum **6.9893→4.1386** (-2.8507), weakest print alpha **.4181→.1331**. observedDeformRecovery=true,observedMarkFade=true. This is actual shared bounded painted footprints/scalar deformation with natural fade at dry-sand recovery rate, not displaced sand geometry; runtime tests additionally isolate up-to1.6× wind boost vs still air.

### Actual Desktop Runtime — real Electron45.7 dev runtime on built dist

Harness tools/evidence/sunbloom-desktop.mjs, isolated staged profile,--no-sandbox workaround as prior milestones,460×430CSS px DPR1, solo H06 wind/desert opening, not packaged exe. Final summary/raw under reports/sunbloom/desktop/. **Only runs after final content freeze and rebuilt desktop bundle are accepted below.** An earlier exploratory batch overlapped lead art edits (source stability false) is superseded and not used for claims.

**Final accepted Desktop run:** rebuilt dist after content freeze, dist/desktop.html mtime2026-12-16T01:27:40.680Z; raw reports written01:28:11Z–01:32:57Z, all12 scenarios exit0 with0 reported page problems/errors. Scene/objects hashes identical before/during/after. Source-stability snapshot changedFiles lists only content/skills.json and content/techniques.json, which are non-runtime metadata edited by lead during measurement; no rendering input or bundle changed. Renderer is Electron dev runtime on dist,not packaged portable exe.

| Scenario / phase | Target | FPS | CPU frame ms | p95 ms | GPU ms | Calls | Triangles | Working set MB |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| High active | 60 | 59.95 | 5.31 | 7.92 | 4.896 | 496 | 1,179,198 | 1107.1 |
| Medium active | 60 | 59.96 | 5.70 | 8.44 | 4.348 | 496 | 1,178,878 | 1067.9 |
| Low active | 30 | 29.98 | 4.74 | 6.42 | 2.868 | 309 | 651,666 | 1066.3 |
| High user cap30 | 30 | 29.94 | 6.07 | 8.47 | 5.198 | 496 | 1,179,198 | 1109.0 |
| Medium user cap15 | 15 | 14.94 | 5.18 | 7.77 | 4.235 | 496 | 1,178,878 | 1067.1 |
| High focus-cycle first active | 60 | 59.60 | 5.35 | 7.77 | 4.886 | 496 | 1,179,198 | 1107.4 |
| Same cycle real unfocused | 22 | 21.63 | 6.03 | 8.43 | 6.860 | 496 | 1,179,198 | 1204.0 |
| Same cycle returned active | 60 | 59.63 | 4.90 | 6.87 | 4.378 | 496 | 1,179,198 | 1165.4 |
| High dusk | 60 | 59.96 | 5.45 | 7.80 | 4.328 | 497 | 1,179,198 | 1094.8 |
| High night | 60 | 59.96 | 5.20 | 7.24 | 4.755 | 481.13 | 1,174,622 | 1094.0 |
| High explicit rain | 60 | 59.98 | 5.77 | 9.16 | 4.344 | 479 | 1,183,582 | 1128.2 |
| World Lab High36 tiles/four habitats clear | 60 | 59.36 | 15.05 | 18.61 | 10.511 | 1206.5 | 3,418,014 | 2568.3 |
| World Lab Medium36/four clear | 60 | 59.97 | 11.86 | 14.88 | 10.941 | 1203.75 | 3,393,982 | 2528.3 |
| World Lab Low36/four clear | 30 | 29.69 | 15.99 | 21.69 | 12.159 | 1140.63 | 3,296,296 | 2543.3 |

All solo active targets substantially met; Low29.98 vs30 is within normal measurement noise. Real unfocused power-saving21.63 approaches22 target and returns59.63. First active sample59.60 already near target. Raw reports include CPU%=Electron processes sum, heaps and detailed series. Low hides shadows,particleScale.5; Medium .75; High1; actual rendered triangles scale651,666→1,178,878. 

**Honest comparison (different runs, not isolated A/B):** Prior H04 High reference59.95fps/frame2.87ms/GPU2.687ms/416 calls/968,478tris/1365.6MB. H06 High59.95fps/frame5.31ms/GPU4.896ms/496calls/1,179,198tris/1107.1MB. H06 is faster than immediate prior H05 High(59.98fps/frame6.80ms/GPU7.331ms/383calls/1,154,082tris/1351.4MB) on CPU frame(-22%),GPU(-33%) and working set(-244MB), despite+113 calls/+2.2%tris, but still costs more per frame than H04 and ~19% more calls than H04. H06 Medium59.96/5.70/4.348 vs H05 Medium59.99/6.74/6.619 and H04 Medium59.96/2.84/2.11. H06 Low29.98/4.74/2.868 vs H05 Low30/3.11/2.161 vs H04 Low30/2.66/1.241. Therefore cannot claim overall budget parity with H04 or sub-60 regressions absent; frames/tier targets healthy here, causal attribution not measured. Wind grains one draw call, fewer owner meshes than H05 likely contribute, not proven.

**Maximum supported world context refreshed, excludes H06:** existing built-in --world=lab four-habitat fixture forest-glade,moonbell-springs,sakura-retreat,autumn-hollow,clear weather. High59.36,Medium59.97,Low29.69 fps all near targets; working set2.53–2.57GB, triangles3.30–3.42M as prior architecture evidence. H06 is not in the hard-wired36-tile fixture; this is actual context measurement, not a claim of H06-inclusive four-habitat world. No per-habitat rendering policy hardcoded.

**Desktop screenshots inspected:** h06-high-active/medium/low actual black widget show golden desert diorama with two saguaros, dunes, temple, oasis,warm retreat; some carry pre-existing first-run onboarding card because isolated profile. h06-dusk and h06-night clean captures without card show cool violet-blue night with warm amber temple and adobe doorways, turquoise darkened oasis and cacti silhouettes. Rain capture exists. Actual GPU/CPU results above are from final rebuilt bundle.

## 5. Technique Library, skills, trace

- New trial techniques: **sunbloom-desert-geology-kit**, **wind-driven-sand-field**, **wind-scoured-dry-sand-footprints**. Library42→45, validated remains5. No with/without benchmark upgraded, no new validated claim.
- Reused: existing tile/slab/levels, reactive-surface-memory and H04 sand footprints, shared PB wind/vertex sway, shared water IBL/caustics/marine. New windSand is an opt-in bounded field, not a replacement weather engine.
- Registered blender-interchange-qa actual fourth use appended to content/skills.json for final15 clean-process imports. No fabricated skill invocations/installs. Direct bpy authoring is not represented as registered blender-asset-qa render-sheet execution. No video learning rerun. All skills counts/validated unchanged except uses entry; report actual trace file.

## 6. Known limitations / follow-ups

1. Art provisional. Canyon reads as striped rounded sandstone spires/towers rather than expansive mesa; retreat compact, cloth is stylized soft canopy slabs/sag not simulated drape; temple mosaic/columns simpler than concept. Needs human art review.
2. Owner broadleaf and palm trialled but removed for occlusion; scale-appropriate owner oasis palm/canopy tree missing. Only saguaros remain tree-scale owner reuse; no generated replacement trees. This is disclosed asset-fit gap.
3. Dunes/slopes: integer raised sand slab plus low passable sculpted overlays. Real climb test passes; dunes do not physically deform terrain or slide, nor is there a continuous heightfield for arbitrary dune height. Footprints are shared bounded painted/scalar marks not displaced sand.
4. Wind sand subtle sparse grains, lanes constrained by bounds/dry land not deposit wake; no isolated sand-only optical-flow attribution. Fabric sway lacks independent adaptive attenuation; whole-frame PNG difference not cloth-only measurement.
5. H06-inclusive36-tile world not measured if world fixture excludes H06; existing four-habitat context only. Desktop performance/caps actual rows below; candid shortfalls listed. Not a packaged installer.
6. No new gameplay/loot/archaeology progression/extra creatures. Only existing native Curlet butter resident plus two visual ambient fish already supported, no approvals.

## 7. Reproduce

npm run check; npm run build; npm run production:smoke. Headless builder blender.exe -b --factory-startup --python tools/assets/build_sunbloom_props.py. Interchange node tools/evidence/sunbloom-interchange-qa.mjs. Studio node tools/evidence/sunbloom-studio.mjs isolated port5197. Desktop helper on built dist+installed Electron. No push performed; manifest/dry-run in integration record.
