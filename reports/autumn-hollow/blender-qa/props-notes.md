# Autumn Hollow (H03) — small / medium props: build + QA notes

- **Task:** author 10 reusable designer-toy small / medium props for Habitat 03 — Autumn Hollow.
- **Worktree / branch:** `C:\Users\phcar\Dioramates-worktrees\autumn-h03` · `feat/habitat-03-autumn-hollow`
- **Builder:** [`tools/assets/build_autumn_props.py`](../../../tools/assets/build_autumn_props.py) (new file, 1,368 lines; no existing file edited, no commit made).
- **Blender:** 5.3.0 (`C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`), `-b --factory-startup`, `PYTHONDONTWRITEBYTECODE=1`.
- **Status:** all 10 assets **QA PASS — 0 errors / 0 warnings** (`blender-asset-qa` `qa_check`, `profile="game"`, `eps=0.001`, `tol=0.04`, same as H02).
- **Art status:** provisional / technical QA only — not human art approval. Nothing in `approved/`, `content/`, `src/`, `docs/`, `bible/` or `main` was touched by this work.

## Reproduce

```powershell
$env:PYTHONDONTWRITEBYTECODE='1'
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' -b --factory-startup `
  -P tools/assets/build_autumn_props.py -- --root "C:\Users\phcar\Dioramates-worktrees\autumn-h03"
# optional subset / faster QA-only pass:
#   ... -- --root <worktree> --only pumpkin_patch,tree_stump
#   ... -- --root <worktree> --only autumn_bush --skip-review
```

The builder rebuilds everything from scratch (deterministic, no external inputs beyond `content/materials.json` + `content/palette.json` verification). A full run takes ≈ 15 s (10 builds + QA + 60 Workbench renders). `--only` writes a `*.dev.json` report; the full run writes `blender-build-report.props.json` (the authoritative report).

## Method

- **Helper reuse (import only):** [`build_sakura_retreat_props.py`](../../../tools/assets/build_sakura_retreat_props.py) is imported as `h02`, which imports `build_moonbell_props.py` (H01). Proven helpers reused unchanged: `finalize_mesh` (smooth normals, Smart UV, corner-colour AO baked into `COLOR_0` named `Color`), `get_material`, `make_bmesh_sphere`/`make_blob`, `make_swept_tube`, `make_sculpted_leaf`, `make_mushroom_cap`, `make_boulder`, `make_lathe`, `make_ring_tube`, `make_rounded_box`, `make_rounded_slab`, `frame_from_normal`, `make_flower`, `ground_objects`, `run_qa` (`qa_check.run(objects=names, profile="game", eps=0.001, tol=0.04)`).
- **New helpers in `build_autumn_props.py`:**
  - `add_ribbed_pumpkin` — parametric squat pumpkin shell with deep lobes + dark-orange flute tubes seated in every valley; auto-grounds the pumpkin and returns its stem-crater height.
  - `add_tendril` — Bézier approach + shrinking Archimedean coil in a vertical plane.
  - `add_acorn` — local-frame ovoid nut + knobbed beret cap (rim scallops, crown knobs) + dark rim torus + curved stem, posed along any axis.
  - `add_plump_leaf` — plump oval or soft-pointed cup leaf with `base_frac` attachment control and `ground_clear` (rests the leaf's lowest vertex exactly on a chosen z so leaves never sink below or hover above ground).
  - `make_lobed_leaf` — watertight plump 3-lobed oak/maple-style blade with rounded lobes and sinuses.
  - `add_cut_lens` / `add_cut_ring` / `sweep_frames` / `end_frames` — cream cut-end lenses + darker growth-ring tori fitted to `make_swept_tube` parallel-transport end frames.
  - `_normalise` — grounds all vertices to `z=0.000` and centres the combined bounding footprint on the origin.
- **Materials:** local `AUTUMN_MAT_HEX` (30 entries copied from `content/palette.json`; aliases `leaf_a→leaf_green_a`, `leaf_b→leaf_green_b`, `petal_white→flower_white`, `petal_yellow→flower_yellow`, `stem→grass_shade`) feeds `base.MAT_COLORS.update(...)` for Workbench. At run start `verify_content_materials(root)` fails loudly if any mapped key is missing from `content/materials.json` or if any hex has drifted from `content/palette.json`. All 24 material keys actually used in the GLBs are existing keys in `content/materials.json` (verified again by parsing every GLB). `rope_tan`, `leaf_b`, `petal_white`, `petal_yellow`, `flower_center`, `stem` remain defined in the map but are not used by the final meshes.
  - **Important:** `leaf_green_a`, `leaf_green_b`, `flower_white`, `flower_yellow` are palette colours, **not** material keys in this worktree's `content/materials.json`; the material keys used are `leaf_a`, `leaf_b`, `petal_white`, `petal_yellow`, `flower_center`, `stem`, `reed`, `reed_head`.
- **One material per mesh object**; each GLB node has one primitive/material. GLB material order is exporter order, not scene order.
- **Review sheets:** `review_shots.run(mode="material", res=512, views=[front,right,back,left,top,three_quarter])` → `reports/autumn-hollow/blender-qa/<id>-angles.png` (1536×1024 contact sheet) + six `<id>-angles_<view>.png`. Review-only colour tuning: `mat.diffuse_color` is fed linear palette values and scene view transform is `Standard` with exposure 0.42 and a warm-paper viewport background; node trees, `COLOR_0` and exported GLB PBR factors are untouched. Workbench STUDIO lighting still attenuates/desaturates what you see in the sheets (see caveats).

## Final QA + measured stats

Geometry measured from final Blender mesh vertices (X = width, Y = depth, Z = height, metres; `1 unit = 1 m`), triangle count = exact sum of `len(poly)-2`, bytes = final GLB on disk. Every asset: `qaGroundZ = 0.0`, `qaPass = true`, `qaErrors = []`, `qaWarnings = []`.

| # | Asset | Tris | W × D × H (m) | GLB bytes | Objects | Materials (one per object) | QA |
|---|-------|-----:|---------------|----------:|--------:|----------------------------|----|
| 1 | `pumpkin_patch` | 11,628 | 0.817 × 0.612 × 0.439 | 465,172 | 7 | `pumpkin_orange`, `pumpkin_orange_dark`, `pumpkin_stem`, `leaf_autumn_a`, `leaf_autumn_b`, `leaf_autumn_c`, `leaf_a` | PASS 0e/0w |
| 2 | `rustic_fence` | 6,660 | 0.841 × 0.134 × 0.306 | 244,156 | 9 | `bark`, `bark_dark`, `bridge_wood`, `bridge_wood_dark` (×2 objects), `wood_ring`, `moss`, `leaf_autumn_a`, `leaf_autumn_b` | PASS 0e/0w |
| 3 | `tree_stump` | 9,188 | 0.455 × 0.414 × 0.372 | 338,232 | 8 | `bark`, `bark_dark`, `wood_ring`, `bridge_wood_dark`, `mush_cap`, `mush_spot`, `mush_stem`, `leaf_a` | PASS 0e/0w |
| 4 | `fallen_branch` | 6,298 | 0.830 × 0.300 × 0.234 | 241,392 | 8 | `bark`, `bark_dark`, `wood_ring`, `bridge_wood_dark`, `hollow_bark_shadow`, `leaf_autumn_a`, `leaf_autumn_b`, `leaf_autumn_c` | PASS 0e/0w |
| 5 | `woodland_mushrooms` | 8,720 | 0.377 × 0.341 × 0.299 | 317,240 | 6 | `mush_stem`, `mush_cap`, `mush_spot`, `reed_head`, `moss`, `leaf_a` | PASS 0e/0w |
| 6 | `acorn_forage` | 9,890 | 0.439 × 0.362 × 0.236 | 394,536 | 6 | `acorn_nut`, `acorn_cap`, `hollow_bark_shadow`, `bark_dark`, `leaf_autumn_b`, `leaf_autumn_c` | PASS 0e/0w |
| 7 | `autumn_rocks` | 4,080 | 0.649 × 0.502 × 0.277 | 138,740 | 7 | `stone`, `stone_light`, `stone_dark`, `moss`, `leaf_autumn_a`, `leaf_autumn_b`, `leaf_autumn_c` | PASS 0e/0w |
| 8 | `autumn_bush` | 10,824 | 0.596 × 0.515 × **0.583** | 389,512 | 5 | `leaf_autumn_a`, `leaf_autumn_b`, `leaf_autumn_c`, `leaf_a`, `bark_dark` | PASS 0e/0w |
| 9 | `autumn_leaf_pile` | 3,368 | 0.531 × 0.431 × 0.052 | 118,828 | 3 | `leaf_autumn_a`, `leaf_autumn_b`, `leaf_autumn_c` | PASS 0e/0w |
| 10 | `cattail_reeds` | 4,066 | 0.409 × 0.311 × 0.620 | 163,848 | 3 | `reed`, `leaf_a`, `reed_head` **only** | PASS 0e/0w |

Totals: **10/10 assets PASS, 0 errors, 0 warnings.** 69,836 triangles; 2,804,324 GLB bytes; largest GLB 465 KB (budget: ideally < 1.2 MB, max 1.5 MB); largest triangle counts are the two allowed hero-scale props (`pumpkin_patch` 11.6k, `autumn_bush` 10.8k, both within the ~14k allowance); all other eight are 3.4k–9.9k.

### GLB round-trip audit (binary JSON chunk parsed for every file)

- All 10 GLBs: `asset.version = 2.0`, generator `Khronos glTF Blender I/O v5.3.43`, **no images / textures / samplers / extensions** — pure geometry + vertex colours.
- Every primitive has `POSITION`, `NORMAL`, `TEXCOORD_0`, `COLOR_0`; one material per primitive; triangle counts parsed from index accessors match the table above exactly.
- `materials[].name` sets match the table; all are keys in `content/materials.json`; `pbrMetallicRoughness.baseColorFactor` = linearised palette hex (e.g. `pumpkin_orange` → `[0.8963, 0.3231, 0.0762, 1]`).
- **Caveat (inherited from H01 `get_material`):** `roughnessFactor` written into the GLB is the helper default `0.78` for every material (the palette's per-material roughness in `content/materials.json` is applied at runtime by the MaterialLibrary from the material name). `doubleSided: true` likewise comes from the shared helper. If a consumer reads GLB PBR values directly instead of remapping by material name, roughness would read 0.78 for all.

## Asset design notes, approximations and known gaps

1. **`pumpkin_patch`** — hero for B1. Three squat ribbed pumpkins with deep parametric lobes: large body ≈ 0.34 m wide × 0.25 m tall, medium ≈ 0.25 × 0.19, small ≈ 0.18 × 0.14; thick hooked `pumpkin_stem` stems rooted in each top crater (large reaches the asset top 0.439 m); 3 curly tendrils (two on the big pumpkin, one on the medium); 10 plump leaves — 3 fresh green (`leaf_a`), 2 gold, 2 orange, 1 coral + 2 small sculpted accents (one green, one gold). **Approximation:** darker grooves are `pumpkin_orange_dark` rounded flute tubes half-seated in every rib valley (9/9/7 grooves), not a second carved shell; from iso they read as dark rib lines between orange lobes. 7 draw objects, 11,628 tris. W is 0.817 (brief ≈0.78, +4.8 %); D 0.612 (≈0.64); H 0.439 (≈0.44).
2. **`rustic_fence`** — 3 `bark` posts with rounded `bark_dark` cap knobs + carved collar bands, standing on a line at x ≈ −0.33/0/+0.33; 2 gently bowed split rails tucked behind them (`bridge_wood` top, `bridge_wood_dark` lower) with cream `wood_ring` cut-end lenses and darker growth-ring tori; moss tuft at the left post foot + two small flat fallen leaves at the centre/right post feet. **Deviations:** D = 0.134 (brief ≈0.12; extra 8 mm is the front face of the flat leaves), H = 0.306 (≈0.30), W = 0.841 (≈0.84). 9 objects because `bridge_wood_dark` is used by both the lower rail and the rail rings; mergeable later if draw calls matter.
3. **`tree_stump`** — parametric bark trunk with 10 soft vertical ridges, 5 flared root-flare lobes plus 5 `bark_dark` root toes; domed `wood_ring` cut face inset in the bark lip; 3 concentric raised growth-ring ridges (outer `bark_dark` with pith, two inner `bridge_wood_dark`) + 9 short radial bark checks segmented into the gaps between rings; tiny 2-mushroom toadstool accent at the front foot and a 2-leaf green sprout at the back-left. H = 0.372 (brief ≈0.36), W 0.455, D 0.414. 9,188 tris.
4. **`fallen_branch`** — main log resting on its belly (`bark`, centre z = radius + 0.5 mm, 18 radial segments) with two `bark_dark` forks (right fork rises and ends in a cut stub, left fork ends in a rounded tip); 3 cream cut-end lenses (both main ends + fork A) with growth rings on the two main ends; a dark oval `hollow_bark_shadow` knot with a raised `bark_dark` bark lip and two small knot bumps; 3 leaf sprigs (9 leaves: orange/gold/coral on fork A, fork B and mid-log) + 3 flat fallen leaves in front. **Approximations:** the knot "hollow" is an additive dark lens + ring (no boolean cavity); H = 0.234 (≈0.24), D = 0.300 (≈0.32, sprigs tuck close to the log rather than flaring wide), W = 0.830 (≈0.82). Leaves on the forks read as compact plump leaf clusters rather than long branches of foliage.
5. **`woodland_mushrooms`** — 3 red-capped toadstools (`mush_cap` #F27D66) of hero/left/right sizes: caps 0.126/0.080/0.070 m radius, thick cream bulbous stems (`mush_stem`), 7/6/6 white `mush_spot` lens dots oriented to the dome normal (each with a top spot); 2 tiny brown-capped babies using `reed_head` (no dedicated brown-mushroom material exists; warm brown reads correctly); 5 overlapping `moss` cushions forming the base; 4 low `leaf_a` leaves peeking out. W = 0.377, D = 0.341, H = 0.299 — slightly narrower/deeper than the 0.38 × 0.36 target after trimming W to 0.377. 8,720 tris.
6. **`acorn_forage`** — 2 large + 1 small acorn: large upright hero (tilted ~9°, standing on its soft-pointed tip, left-back), large acorn lying on its side with cap raised (right), small acorn leaning on its tip (front-centre). Smooth ovoid `acorn_nut` bodies (26×13 grid, egg profile widest ~63 % toward the cap); `acorn_cap` beret caps with 17/17/13 knob bumps (scalloped rim ring + mid ring + two crown bumps + flattened crown centre), a dark `hollow_bark_shadow` rim band and tiny curved stem on each; 2 oak-leaf sprigs behind: 4 three-lobed leaves (2 `leaf_autumn_b` gold, 2 `leaf_autumn_c` coral) on 2 `bark_dark` twigs. 0.439 × 0.362 × 0.236 (targets 0.44 × 0.36 × 0.24). 9,890 tris.
7. **`autumn_rocks`** — 3 smooth `make_boulder` boulders (hero `stone` ≈ 0.36 m wide/0.26 m tall, lighter `stone_light` companion, low `stone_dark` boulder) + 2 pebbles folded into the `stone_light`/`stone_dark` objects and tucked against their parent boulders; one asymmetric `moss` patch draped over the hero boulder's left shoulder (2 blobs) + 3 flat `leaf_autumn_a/b/c` leaves fallen at the rock feet. **Deviation:** leaves are on the ground at the feet rather than on top (an on-top moss + leaf read as a "face/hat" in the first pass). 0.649 × 0.502 × 0.277 (targets 0.66 × 0.50 × 0.28). 4,080 tris.
8. **`autumn_bush`** — **H = 0.583 m**, satisfying the lead's validator constraint for category `bush` (50–160 cm; object declares 0.56 m and is placed at scale 0.90–1.00). Plump rounded autumn shrub: 19 overlapping lumpy canopy lobes — 5 `leaf_autumn_a` orange (central 0.285 m + right/left/front/front-low), 4 `leaf_autumn_b` gold (upper crown 0.405, top knob to 0.577 + right/back/front-left), 7 `leaf_autumn_c` coral (low skirt/base); 12 plump soft-pointed leaves arching over the canopy (4 orange, 4 gold, 4 coral); a short `bark_dark` trunk with 2 root toes and a side stub; 4 fresh `leaf_a` leaves fanning in front of the foot. W 0.596 × D 0.515 × H 0.583 (targets W 0.58–0.62, D 0.50–0.54, H 0.56–0.60). 10,824 tris, 5 objects. **Known visual limitation:** most plump leaves sit with their bases inside the outer lobes, so in the Workbench iso sheets they read as rounded leaf-lobes tucked into the canopy rather than long free blades; the shrub reads as a soft multi-lobed harvest bush, not a spiky plant.
9. **`autumn_leaf_pile`** — flat passable ground dressing: **11** overlapping rounded leaves (brief said 8–10; one extra top accent) — 6 plump ovals, 3 three-lobed oak/maple-style leaves, 2 soft-pointed cup leaves — in `leaf_autumn_a` (orange, 4), `leaf_autumn_b` (gold, 4) and `leaf_autumn_c` (coral, 3). Base layer rests on `z=0` (`ground_clear`), top accents stack to H = 0.052 m; no spikes, no upright stems. W 0.531 × D 0.431 × H 0.052 (targets 0.54 × 0.44 × 0.055). 3,368 tris, 3 objects.
10. **`cattail_reeds`** — **materials strictly `reed`, `leaf_a`, `reed_head` only** (per lead's `swayMaterials = ['reed','reed_head','leaf_a']` requirement; no moss, `stem`, or flower materials in this GLB, so the optional cream/yellow flower cluster and any `leaf_green_*` material were deliberately omitted). 6 tall slender curved blades fanning like a fountain (4 `reed`, 2 `leaf_a`), 5 short arching base-sheaf blades wrapping the foot (3 `reed`, 2 `leaf_a`) which also guarantee every island touches within QA tolerance; 3 plump brown `reed_head` capsule heads (lengths 0.125/0.114/0.098 m, radii 0.0255/0.0235/0.0205 m) on thin curved `reed` stalks, each with a small hooked `reed` spike tip continuing above it. 0.409 × 0.311 × 0.620 (targets 0.40 × 0.36 × 0.62): H matches; D is 0.311 vs ≈0.36 (−14 %), W is +2 %; blades were kept on a ring leaning radially so they fan apart and cannot share near-coplanar surfaces. 4,066 tris, 3 objects.

## QA highlights (what was found and fixed)

- `tree_stump`: first pass reported z-fighting between the dark cut-face details and the inner growth rings (10 pairs) and then between the radial checks and the cut face (14 pairs). Fix: growth-ring tori raised and the radial bark checks re-segmented into the gaps **between** rings (r 0.041–0.052 / 0.074–0.083 / 0.105–0.113 m, kept proud of the dome), so no two detail islands overlap; final 0e/0w.
- `autumn_rocks`: first pass reported the light pebble as a detached part (it sat 1–2 cm from the light boulder). Fix: pebbles moved to visibly overlap their parent boulders; final 0e/0w.
- `cattail_reeds`: first two passes reported 5 coplanar tri pairs inside the `reed` object between the tall left blade and the tall back blade (both bowed back through the same low region). Fix: tall blades stand on a ring (radius ≈ 0.034–0.038 m) and lean radially outward with low bend (0.14–0.18), plus the short sheaf blades use yaws between the tall-blade yaws; a diagnostic BVH pair dump confirmed 0 overlapping pairs after the change.
- `rustic_fence`: after replacing two upright "fin" leaves with flat fallen leaves, the orange leaf briefly overlapped the moss blob coplanarly (5 pairs); moved to the right post foot → 0e/0w.
- A plump-leaf base-offset bug (pointed leaves were centred on `base_pos` instead of growing from it) made leaves dip below `z=0`, which lifted the fence, stump and mushroom cluster off the ground; fixed (`y = (t − base_frac)·L`, plus `ground_clear` for ground-lying leaves). Final QA `ground_z = 0.0` for all ten assets.
- `pumpkin_patch`, `rustic_fence`, `tree_stump`, `fallen_branch`, `woodland_mushrooms`, `acorn_forage`, `autumn_rocks`, `autumn_bush`, `autumn_leaf_pile`, `cattail_reeds`: final pass 0 errors, 0 warnings (no back-to-back face warnings, no UV-overlap warnings, no enclosed/floating islands, no duplicate verts, no n-gons, no missing materials).

## Caveats / honest limits

- **Workbench review sheets are muted.** The sheets use the palette hues (linear diffuse) under Workbench STUDIO light with Standard view + 0.42 exposure. Orange/gold/coral and the red mushroom caps still look browner/darker in the PNGs than the palette hexes; the exported GLB `baseColorFactor` values are the exact linear palette colours, so the runtime (Studio / desktop) is the authoritative colour check. Treat sheets as geometry/material-separation evidence, not colour approval.
- **Sheets are QA renders, not marketing beauty shots.** No shadows/SSAO beyond Workbench studio lighting; background is review-only and not stored in the `.blend`.
- **PBR values in GLB** are placeholder roughness 0.78 / metallic 0 / doubleSided (shared H01 `get_material`); runtime maps materials by name from `content/materials.json`. Base colours are baked into the materials; vertex AO lives in `COLOR_0`.
- **Not tested in the runtime by me:** mesh/material name contract was checked against `content/materials.json` and the GLB JSON only; runtime registration, drawing, nav/collision or lighting behaviour belongs to the lead's integration pass.
- **No `blender-interchange-qa` clean-process round-trip was run** for these props (task asked for `blender-asset-qa` + GLB/byte audit only); the GLB audit above covers structure, attributes, material names and triangle counts.
- **Unused mapped materials:** `rope_tan`, `leaf_b`, `petal_white`, `petal_yellow`, `flower_center`, `stem` exist in `AUTUMN_MAT_HEX` for palette completeness but are not present in any final GLB.
- **File hygiene:** `.blend1` backups removed, `__pycache__` under `.claude/skills` and `tools/assets` removed after runs; temporary diagnostic `_debug_zf.py` and stale partial dev report removed. Other `blender-qa` files that are not prefixed with these asset ids or `props` (e.g. heroes/debug artefacts) belong to other agents and were not touched.
- `tools/assets/build_autumn_props.py` imports H02/H01 helpers at run time, so it needs `tools/assets/build_sakura_retreat_props.py` and `build_moonbell_props.py` present (they were not modified).

## Deliverables

- Builder: `tools/assets/build_autumn_props.py`
- GLBs (10): `public/assets/environment/autumn/{pumpkin_patch,rustic_fence,tree_stump,fallen_branch,woodland_mushrooms,acorn_forage,autumn_rocks,autumn_bush,autumn_leaf_pile,cattail_reeds}.glb`
- Blender sources (10): `assets/environment/autumn/<id>.blend`
- Full report: `reports/autumn-hollow/blender-qa/blender-build-report.props.json` (per-asset objects, materials, exact tris, bounds min/max/dims, GLB bytes, `qaPass`, `qaErrors`, `qaWarnings`, `qaGroundZ`, per-object bounds, QA per-object metrics)
- 6-view sheets: `reports/autumn-hollow/blender-qa/<id>-angles.png` (+ `<id>-angles_{front,right,back,left,top,three_quarter}.png`), 10 + 60 PNGs
- These notes: `reports/autumn-hollow/blender-qa/props-notes.md`
