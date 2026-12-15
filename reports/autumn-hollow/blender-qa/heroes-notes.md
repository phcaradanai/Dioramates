# Autumn Hollow (H03) — hero props build notes

Built by `tools/assets/build_autumn_heroes.py` in Blender 5.3.0 (headless, `--factory-startup`), reusing
`tools/assets/build_moonbell_props.py` helpers (H01 base) with the H02 builder pattern copied locally into
the new script (no shared file was modified; `content/*.json`, `src/`, docs and `main` untouched).
All figures below are from the **final full 4-asset run** (`blender-build-report.heroes.json`, 50,489 bytes,
`heroes-build.log`); the SHA-256 values in the report match the GLBs on disk.

Reproduce from scratch:

```
$env:PYTHONDONTWRITEBYTECODE='1'
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' -b --factory-startup `
  -P tools/assets/build_autumn_heroes.py -- --root "C:\Users\phcar\Dioramates-worktrees\autumn-h03"
```

Optional dev flags: `--only woodland_bridge,lantern_post` (writes `.heroes.dev.json`), `--skip-review`.

## 1. Result — all four heroes pass

QA = registered `blender-asset-qa/scripts/qa_check.py`, `profile='game'`, `eps=0.001`, `tol=0.04`, run on
every mesh object of each asset together. **4/4 pass, 0 errors, 0 warnings**, `ground_z = 0.0` for all.
Per-object UV overlap reported by QA: **0.0 %** on every object of every asset.

| asset | triangles | GLB bytes | dimensions X × Y × Z (Blender m) | target | Δ vs target | QA |
|---|---:|---:|---|---|---|---|
| `woodland_waterfall` | 31,796 | 1,058,260 | 1.1249 × 0.8899 × 1.3009 | 1.10 × 0.90 × 1.30 | +0.0249 / −0.0101 / +0.0009 | 0 e / 0 w |
| `woodland_bridge` | 15,436 | 577,808 | 1.3050 × 1.0650 × 0.4346 | 1.31 × 1.065 × 0.435 | −0.0050 / 0 / −0.0004 | 0 e / 0 w |
| `hollow_log_retreat` | 25,636 | 877,712 | 1.3399 × 0.9686 × 0.9839 | 1.32 × 0.95 × 0.98 | +0.0199 / +0.0186 / +0.0039 | 0 e / 0 w |
| `lantern_post` | 10,888 | 379,680 | 0.4475 × 0.3995 × 1.1013 | 0.44 × 0.40 × 1.10 | +0.0075 / −0.0005 / +0.0013 | 0 e / 0 w |

(Δ within tolerance 0.065 / 0.020 / 0.065 / 0.040 respectively. All four are inside the 8k–45k triangle
budget and the 2.5 MB GLB budget; 87,756 triangles and 2.89 MB total.)

### Artifact paths and SHA-256 (final run)

| asset | delivery GLB (`public/assets/environment/autumn/`) | source (`assets/environment/autumn/`) | GLB SHA-256 |
|---|---|---|---|
| `woodland_waterfall` | `woodland_waterfall.glb` | `woodland_waterfall.blend` | `ba7f275056f717354000e8b6ded7a1fa856b953b1aeed983a26691ad1c1db200` |
| `woodland_bridge` | `woodland_bridge.glb` | `woodland_bridge.blend` | `cb061076e32ad38d05020c72c3713a74d5fda4a68ed11113579a54961075b7aa` |
| `hollow_log_retreat` | `hollow_log_retreat.glb` | `hollow_log_retreat.blend` | `3e2663e42c330d09b1c779811d25e8e6d8fcecb33332dedb1447d2bed8de9525` |
| `lantern_post` | `lantern_post.glb` | `lantern_post.blend` | `31d8a2874604e71d85bc6cacdb0bee2420aac52fe9659a4a0d1b075ef967c1d7` |

Review sheets: `reports/autumn-hollow/blender-qa/<id>-angles.png` plus the six single views
(`_front`, `_right`, `_back`, `_left`, `_top`, `_three_quarter`), 3×2 contact sheet at 512 px per view.
Build report: `reports/autumn-hollow/blender-qa/blender-build-report.heroes.json` (H02 key shape plus
`sha256`, `blendSha256`, `comparison`, `perObject`, `qaProfile`, `glbInspection`).

### GLB inspection (parsed from the exported binary in the builder)

Every primitive of every asset has `POSITION`, `NORMAL`, `TEXCOORD_0` and `COLOR_0` (baked vertex AO),
exactly one material per mesh node; number of nodes/meshes/primitives:
waterfall 12, bridge 7, hollow log 17, lantern post 11. Materials are the `content/materials.json` keys
verbatim, one per object.

## 2. Per-asset authoring summary

### woodland_waterfall — 12 objects
Stacked lavender-grey boulders: tall left pillar (`stone`, 0.45 × 0.63 × 1.035 m), medium right pillar
(`stone`, 0.44 × 0.60 × 0.995 m), dark back notch slab (`stone_dark`), light overhanging top cap
(`stone_light`, 0.66 × 0.54 × 0.365 m, z 0.935–1.300), pale left-front low rock, dark right-front low
rock, light right-rear shoulder and dark left-rear foot rock. Thick waterfall sheet
(`autumn_waterfall_sheet`, 2,036 tris) wells out from under the top cap at z ≈ 1.05, curls over the lip and
plunges down the front (−Y) into a small pale-stone-rimmed still pool (`autumn_basin_water`, ring inner
rx/ry ≈ 0.29/0.09 m, water top z ≈ 0.080) with 8 foam puffs + one elliptical ripple ring
(`waterfall_foam`). Four foliage tufts tucked into rock crevices (orange `leaf_autumn_a`, gold
`leaf_autumn_b`, coral `leaf_autumn_c`; 22 sculpted leaves + 4 rounded core clumps), 6 moss cushions,
3 tiny yellow blossoms (`petal_yellow` petals + `flower_center` beads). No bamboo.

Per-object triangles: Pillars 3,312 · LightStone 6,364 · DarkStone 3,076 · Sheet 2,036 · Pool 1,496 ·
Foam 4,000 · LeavesOrange 1,652 · LeavesGold 2,584 · LeavesCoral 1,292 · Moss 2,708 ·
BlossomPetals 2,520 · BlossomCenters 756.

### woodland_bridge — 7 objects
Walkable deck copied station-for-station from H02 `build_vermilion_bridge` (see §3). 9 bevelled planks
alternate `bridge_wood` (5: indices 0,2,4,6,8) and `bridge_wood_dark` (4: indices 1,3,5,7); two rounded
`bark` side stringers on the original stations; four chunky rounded corner posts (`bridge_wood_dark`,
section 0.090 m, bevel 0.031, segs 4) at (±0.59, ±0.47) with soft `bark` sphere caps and `bark_dark`
collars; `rope_tan` upper rope rail (r 0.028, catenary swag: centreline z 0.318 at mid-span → 0.378 at the
posts; top surface 0.346 → 0.406; sag 0.060) and lower slack rope (r 0.019, centreline 0.208 → 0.258;
sag 0.050), each tied with two fat rope wraps around every post (20 rope islands, `rope_tan`). No
balusters, no central post: rails sit at y = ±0.47 m, outside the 0.84 m lane (y ±0.42); no water mesh.

Per-object triangles: Planks_Light 940 · Planks_Dark 752 · Stringers 952 · Posts 1,200 · PostCaps 1,760 ·
PostCollars 1,536 · Ropes 8,296.

### hollow_log_retreat — 17 objects
Rounded lying-log loaf (superellipse cross-section, full width 1.32 m, crown 0.945 m, rounded back to
y = +0.483) built as a closed solid whose front cut face is an annulus around an arch mouth; the thick
rounded `bark` arch rim (tube r 0.105, half-width 0.43, apex centreline 0.875, outer top 0.980 m)
covers the annulus inner edge. A closed dark `hollow_bark_shadow` tunnel bowl lines the opening
(inner lip 0.72 m wide × ~0.725 m high, apex z 0.80, floor sill 0.075; tunnel apex stays ≈0.78–0.80 at
the front and closes at y ≈ +0.20). **A hidden flat barrel wall would have occluded the dark liner, so the
barrel front was rebuilt as an annulus + closed socket behind the dark bowl** (single watertight island,
QA inside-out checked). `bark_dark` ridges: one concentric arch ring on the cut face + three dome hoops
+ one back hoop (ends tucked inside the 1.32 m width).

Inside: plump `nest_cushion` mattress (0.56 × 0.46 × 0.17 m, top z 0.240); ivory `nest_dome` folded
blanket (0.40 × 0.25 × 0.036 m, top z 0.266) with a rolled front hem; 8 rounded `roof_coral` checker
squares (0.060 × 0.060 × 0.012 m, proud 8 mm, checker pattern on the flat top) — clean, non-overlapping,
each embedded 4 mm; rounded `nest_dome` bolster (swept capsule, r 0.066–0.082, top z ≈ 0.398) resting
along the back of the mattress. Hanging lantern: `lantern_globe` paper lantern enlarged for readability
(0.20 m diameter × 0.227 m tall, centre at Blender (−0.035, −0.285, 0.545), z 0.432–0.659, about 15 cm in
front of the rim lip plane); `bridge_wood_dark` top cap, neck/rosette, bottom cap and finial bead;
`wood_ring` hanging loop (XZ plane) + two pale binding rings around the paper shoulders; `rope_tan`
hanger (r 0.008) from the dark ceiling at z 0.802 through the loop to the neck, with a knot at z 0.750.

Top/outside: 3-blob `moss` patch on the crown, 2 small gold (`leaf_autumn_b`) + 1 coral (`leaf_autumn_c`)
leaves lying on the top; two chunky red-capped spotted mushrooms at the right/front: big
(stem 0.125, stem r 0.044, cap r 0.085, dome h 0.078, top z 0.201, 7 spots) at Blender (0.565, −0.385),
small (stem 0.082, stem r 0.027, cap r 0.052, dome h 0.048, top z 0.130, 5 spots) at (0.625, −0.434)
snuggled under/right of the big cap; both grounded on z = 0, stems `mush_stem`, caps `mush_cap`, spots
`mush_spot` (proud ellipsoid dots on the dome normals).

Per-object triangles: Hollow_Log 5,332 · BarkRidges 4,100 · Interior 1,480 · Bed_Cushion 428 ·
Blanket_Cream 588 · Blanket_CoralChecks 864 · Bed_Bolster 484 · Lantern_Globe 748 · Lantern_Frame 1,616 ·
Lantern_Rings 1,392 · Lantern_Rope 528 · Log_Moss 1,504 · Log_LeavesGold 360 · Log_LeavesCoral 180 ·
Mushroom_Caps 1,904 · Mushroom_Spots 3,456 · Mushroom_Stems 672.

### lantern_post — 11 objects
Upright, vertical: rounded `stone` foot boulder (0.33 × 0.275 × 0.158 m, grounded z = 0) + two
`stone_light` pebbles; slightly tapered `bridge_wood_dark` post (swept tube, radius 0.076 → 0.052,
axis at Blender x 0, y +0.035, z 0.070–1.064); `bark` root collar, diagonal brace and finial (finial top
z ≈ 1.10); `bridge_wood` top arm projecting forward (−Y) from y +0.11 to −0.205 at z 0.955 (0.082 × 0.315 ×
0.070 m, bevel 0.029) with rounded tip knob; `rope_tan` hanger from inside the arm at z 0.975 through the
loop with a knot + one rope wrap around the arm; chunky `lantern_globe` paper lantern (max radius 0.100 m,
height 0.227 m, centre Blender (0, −0.160, 0.688), z 0.584–0.795); `bridge_wood_dark` top/bottom caps,
neck and finial bead; `wood_ring` hanging loop (XZ plane) + two pale binding rings around the paper
shoulders; small `moss` cushion + two gold `leaf_autumn_b` leaves at the front-left foot.

Per-object triangles: StoneFoot 1,140 · Pebbles 880 · Shaft 528 · BarkTrim 1,500 · Arm 924 ·
LanternGlobe 864 · LanternCaps 1,616 · LanternRings 1,392 · Rope 920 · Moss 764 · Leaves 360.

## 3. Bridge geometry contract vs H02 `vermilion_bridge`

H02 reference (`reports/sakura-retreat/blender-qa/blender-build-report.json` → `vermilion_bridge`):
7,500 tris, 282,592 bytes, bounds min (−0.6525, −0.5325, 0.0) max (0.6525, 0.5325, 0.4346), dimensions
**1.305 × 1.065 × 0.4346 m**. This build: bounds min (−0.6525, −0.5325, 0.0), max (0.6525, 0.5325, 0.4346),
dimensions **1.305 × 1.065 × 0.4346 m** — identical envelope to 0.1 mm.

Copied exactly from `build_vermilion_bridge`: `span=1.36`, `half_span=0.68`, `deck_w=0.84`,
`arch_h=0.10`, `base_y=0.025`, `arch_z(x)=0.025+0.10*(1−(x/0.68)²)`; 9 planks, `plank_w=(1.36−0.08)/9`,
`x=t*(1.36−0.10)`, `z=arch_z(x)−0.022`, size `(plank_w*0.885, 0.84, 0.044)`, bevel 0.016 / segs 3,
`rot_euler=(0,−slope,0)` with `slope=atan2(arch_z(x+0.01)−arch_z(x−0.01), 0.02)` → identical flat-top arch
walk surface, base 0.025 → peak 0.125 m over 1.36 m span. Stringers: `y=±(0.42+0.02)`, 13 stations
`x=u*(0.59)`, `z=max(0.032, arch_z(x)−0.028)`, r 0.034, `cross_scale=(0.85, 0.92)`. Posts at the same
stations `x=±0.59`, `y=±0.47`, section 0.090 m, grounded at z = 0.

Deliberate differences (materials/rail language only): posts are 0.041 m taller (`ph=0.3906`) so the
`bark` caps top out at the same 0.4346 m that H02's handrail reached; the two handrail/lower-rail tubes
and the four mid balusters are replaced by tan sagging rope rails + 8 rope wraps; materials are warm
wood / bark / rope. Runtime `walkableDeck` can keep the H02 values unchanged: `offset [0,0.025,0]`,
`size [1.32,0.08,0.84]`, `arch 0.10`, `railHeight 0.36`, `railThickness 0.07`, `surface "wood"`.
The physical rail collider derived from that contract sits at |glTF z| ≈ 0.42–0.49, inside the visual
posts/ropes at |glTF z| 0.41–0.53; the 0.84 m lane is clear of posts, balusters and ropes.

## 4. Waterfall sheet UV evidence and runtime caveat

`Waterfall_Sheet` is a closed thick ribbon (30 × 17 grid, 2,036 tris) with **authored UVs laid out in
non-overlapping regions** (QA UV overlap 0.0 %): front face U 0.010→0.440 left→right across the fall,
back face U 0.460→0.890, side walls U 0.905–0.915 / 0.930–0.940, top/bottom lip strips U 0.905–0.940 with
V 0.994–0.998 / 0.002–0.006; V runs along the fall from the top lip to the impact end. The builder parses
the exported GLB and reports the stored `TEXCOORD_0` (see `glbInspection.waterfallUv` in the report):

- `uRange [0.01, 0.94]`, `vRange [0.002, 0.998]`
- `vNearTopGlb [0.002, 0.044]`, `vNearBottomGlb [0.990, 0.998]`, `corrHeightVsV = −0.9885`

i.e. in **Blender UV space** V is 0.99 at the top and 0.01 at the bottom; the glTF exporter flips V, so
the stored **glTF `TEXCOORD_0.y` runs ≈0.00 at the top lip → ≈0.99 at the bottom impact** (increases
downward along the fall). A UV-scrolling flow shader reading the glTF/`uv` attribute directly should
therefore advance V over time (or scroll a flipY-appropriate texture downward); the asset-side
requirement "U across, V along the fall" is met and encoded in the GLB.

Caveat for the lead: in this worktree `src/render/propModels.ts` (`registerPropModel`) only copies
`position`, `normal`, `color` into the runtime geometry — `TEXCOORD_0` is **not** uploaded to Three.js, and
the current `PB_WATERFLOW` patch in `src/render/materials.ts` computes streaks from **world position**
(`vPbWorld.x + vPbWorld.z`, `vPbWorld.y * 5.2 − uTime * uWaterFlow.y`), not from UVs. So the sheet will
animate downward correctly today through the world-space shader, and the authored UVs are present and
verified in every GLB for any future UV-based flow path (which would also need `propModels.ts` to keep the
`uv` attribute). `autumn_waterfall_sheet` inherits `waterFlow: [0, −1.6]` from `waterfall_sheet`.

## 5. Collider / anchor / FX suggestions (not authored in content by this task)

Coordinates below are **local glTF** (X right, Y up, Z toward the front; glTF z = −Blender y, glTF y = Blender z).

- **woodland_bridge**: reuse H02's walkable deck exactly (`offset [0,0.025,0]`, `size [1.32,0.08,0.84]`,
  `arch 0.1`, `railHeight 0.36`, `railThickness 0.07`); envelope 1.305 × 1.065 × 0.4346 m matches
  `vermilion_bridge`. Visual rails/posts at |z| 0.41–0.53, caps top y 0.4346.
- **hollow_log_retreat**: visual footprint x −0.663…+0.677, z −0.483…+0.486 (glTF), height 0.984.
  Opening (dark arch mouth): x ≈ −0.33…+0.33, y from sill 0.075 to apex ≈0.80 at the front (visible clear
  width ≈0.66–0.70 m, height ≈0.70 m); the floor sill at the lip plane (Blender y −0.435 → glTF z +0.435)
  is 0.075 m above ground and the cushion top is at y 0.24 (the cushion spans glTF z +0.35 at its front to
  −0.11 at its back). Interior headroom above the mattress is only ≈0.46–0.48 m (ceiling ≈0.71 at glTF
  z +0.10, ≈0.72 at the cushion centre), so a
  90 cm creature cannot stand fully inside; it can sit/sleep at the threshold with its head in the opening.
  Suggested: rest anchor at about glTF local (0.0, 0.0, +0.30) (just in front of the cushion, inside the
  arch mouth), optionally a second sit anchor at (0.0, 0.0, +0.16); for collision, block the log body
  behind/around the opening (e.g. solid hull x |0.60|, z −0.48…+0.10 plus the two rim legs at x ≈ ±0.43,
  z ≈ +0.365, r ≈ 0.115) and leave a doorway gap of ≈0.62 m between the rim legs so the creature can reach
  the threshold; the two mushrooms (x 0.48…0.68, z +0.30…+0.49) are non-blocking decor. Lantern glow point
  ≈ glTF local (−0.035, 0.545, +0.285); globe radius ≈0.10 m.
- **lantern_post**: footprint x −0.223…+0.225, z −0.143…+0.257 (glTF), height 1.1013. Post axis at
  glTF z ≈ −0.035; stone foot r ≈ 0.16; lantern hangs at glTF (0, 0.45–0.74, +0.16), radius ≈0.10, front
  face z ≈ +0.257. Suggested blocking footprint radius ≈0.20–0.22 at ground (or a small box around the
  foot/post); lantern glow point ≈ local glTF (0.0, 0.688, +0.160); if the collider should include the
  hanging lantern use a Z-offset footprint reaching z +0.26.
- **woodland_waterfall**: footprint x −0.557…+0.568, z −0.445…+0.445 (glTF), height 1.30. Suggested
  blocking footprint ≈ ellipse rx 0.55, rz 0.44 centred at origin (or box 1.08 × 0.86); pool rim front at
  z ≈ +0.425, pool still-water top at y ≈ 0.08; foam impact around glTF (0.01, 0.08, +0.22); sheet front
  surface flows from y ≈ 1.02 down to 0.066 and from z ≈ +0.20 to +0.245. Optional mist/foam FX point at
  local glTF (0.01, 0.10, +0.22). The pool is decorative still water inside the prop (not a water tile).

## 6. Materials and palette verification

`AUTUMN_MAT_HEX` is a local table in `build_autumn_heroes.py` that overrides/extends `base.MAT_COLORS`
with the **exact `content/palette.json` hexes** for every material the heroes use (and the new autumn
keys `pumpkin_orange`, `pumpkin_orange_dark`, `pumpkin_stem`, `acorn_nut`, `acorn_cap`,
`hollow_bark_shadow` for completeness). On every run `validate_materials()` reads
`content/materials.json` + `content/palette.json`, resolves each material's `extends` chain, and raises if a
key is missing, a hex differs, or an object uses an undeclared material. Materials actually used:

- woodland_waterfall: `stone`, `stone_light`, `stone_dark`, `autumn_waterfall_sheet`, `autumn_basin_water`,
  `waterfall_foam`, `leaf_autumn_a`, `leaf_autumn_b`, `leaf_autumn_c`, `moss`, `petal_yellow`, `flower_center`.
- woodland_bridge: `bridge_wood`, `bridge_wood_dark`, `bark`, `bark_dark`, `rope_tan`.
- hollow_log_retreat: `bark`, `bark_dark`, `hollow_bark_shadow`, `nest_cushion`, `nest_dome`, `roof_coral`,
  `lantern_globe`, `bridge_wood_dark`, `wood_ring`, `rope_tan`, `moss`, `leaf_autumn_b`, `leaf_autumn_c`,
  `mush_cap`, `mush_spot`, `mush_stem`.
- lantern_post: `stone`, `stone_light`, `bridge_wood_dark`, `bark`, `bridge_wood`, `lantern_globe`,
  `wood_ring`, `rope_tan`, `moss`, `leaf_autumn_b`.

Notes / caveats:

- **Workbench review colours**: Moonbell's `get_material()` writes sRGB channels into
  `mat.diffuse_color`, which Workbench treats as linear and renders washed-out (visible in H02 sheets).
  For the review render only, this script linearises `diffuse_color` from `AUTUMN_MAT_HEX` so the sheets
  show the true palette hues; the `.blend` and `.glb` are already saved before that and still use the
  standard `get_material()` pipeline. Workbench "material" mode does not display emission, so the
  `lantern_globe` reads as pale olive-gold in the sheets; in the runtime it uses `lantern_glow` #FFF0B8
  with emissive `bud_glow` #FFE48C (emissiveIntensity 0.45, nightEmissive 2.1) and will read warm/glowing.
- **Foam colour**: the only foam material key available is `waterfall_foam`, which resolves to palette
  `water_foam` #EAF8FA (cool white). Palette `autumn_water_foam` #FFF4DD is **not referenced by any
  material** in `content/materials.json`, so the autumn waterfall foam puffs use cool white
  `waterfall_foam`. If warm cream foam is wanted, either add a material key mapped to `autumn_water_foam`
  (e.g. `extends: waterfall_foam`, color `autumn_water_foam`) or accept `waterfall_foam`; this needs a
  content/materials decision by the lead (out of scope here).
- `nest_cushion`: Moonbell's `base.MAT_COLORS` stored #F7D59C while the palette value is #F7D79E; the local
  `AUTUMN_MAT_HEX` override corrects this for the review sheets (the runtime always used the palette).
- `leaf_autumn_*` are material keys whose palette colours are orange/gold/coral; `petal_yellow` (#FFD96F)
  and `flower_center` (#FFC75A) are existing material keys used for the tiny blossoms. `leaf_green_a` is a
  palette colour (material key `leaf_a`), not a material key, so no green leaf material was used besides
  `moss`.

## 7. Approximations, visual gaps and honest caveats

- **Dimensions** are within tolerance but not exact to the millimetre: the waterfall is +2.5 cm wider
  (foliage tips / right pillar), the hollow log is +2.0 cm wider (right-front mushroom cluster) and
  +1.9 cm deeper (cap front), lantern post +0.75 cm wide (pebbles) and +0.13 cm tall. Origin is the
  visual footprint centre in X/Y for all four (bridge symmetric; waterfall −0.557…+0.568;
  hollow −0.663…+0.677; lantern post −0.223…+0.225 in X, Y centred on the foot+lantern extent).
- **woodland_waterfall** is a stylised designer-toy rock stack (gumdrop boulders, tube arch of foliage)
  rather than a pictorial cliff: the sheet is a broad fluted ribbon pouring from under the overhanging
  cap, the top cap + two pillars read a little like a figure/arch from the front, and foliage tufts are
  sculpted leaf fans rather than clustered maple canopies. The dark back slab is mostly hidden behind the
  sheet/pillars. Pool is intentionally small ("small foam pool at the base"). The 3 tiny yellow blossoms
  sit at the front pool edge and on the left rock moss.
- **woodland_bridge**: upper rope chains are tighter/droop less than the concept's deep U-shaped swags
  (sag 0.060 m) so that the overall height stays at H02's 0.4346 m; posts are 4 cm taller than H02's to
  carry the caps at that height. Mid balusters are omitted by design. Planks alternate light/dark honey
  oak as requested; there is no separate water mesh.
- **hollow_log_retreat** reads as a rounded bark "log oven"/barrel with hoops rather than a naturalistic
  hollow trunk; the bark rim is a thick rounded arch tube, the cut face carries one concentric ring + the
  dome has four hoops. The log's crown is 0.945 m; the rim reaches 0.980 m; moss/leaf tips reach 0.984 m.
  The opening is ≈0.70 m high, so a 90 cm creature rests at the threshold rather than standing upright
  inside (see §5). The lantern is deliberately hung near the front lip at y −0.285, because the interior
  ceiling at the cushion centre is lower; it is clearly visible from front, 3/4 and top-ish views. The
  bolster is partly behind the blanket; the coral checks cover the blanket top and are clearest from
  above/front-3/4 (they are subtle dusty coral on ivory as requested, and very washed in Workbench).
- **lantern_post** is intentionally simple/vertical: a single post with a horizontal arm (no upward tilt),
  a short visible rope hanger (~4–5 cm of rope between the dark ceiling/arm and the loop, plus knot) and
  the paper lantern about 20 cm across. The foot moss/leaves are small accents on the front-left.
- Per-object UVs use Blender Smart UV Project for everything except the waterfall sheet (authored UVs).
  QA reports 0.0 % UV overlap on all objects, so the raster estimate found no overlap >5 % anywhere.
- GLB SHA-256 values in the report are for the exact artifacts written by the final run (verified equal to
  the files on disk). `.blend` files were saved with `save_version = 0`; no hero `.blend1` remains. Other
  `.blend1` backups left in `assets/environment/autumn/` by the parallel props build were removed during
  cleanup; their `.blend`/`.glb` files were not touched. Temporary debug scripts/images created during
  this task (`_debug_*` from the hero work) were removed; `_debug_zf.py` in the QA folder is not from this
  task and was left untouched.
- No git commit was made. Only the four hero GLBs, four hero `.blend` sources, this script, and the hero QA
  files listed above were written by this task.
