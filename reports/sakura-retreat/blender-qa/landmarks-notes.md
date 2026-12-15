# Sakura Retreat — landmark builds (`zen_sand_garden`, `cozy_tea_hut`)

Status: **provisional, uncommitted**. Built by `tools/assets/build_sakura_landmarks.py` (new, standalone;
reuses the read-in-full `build_moonbell_props.py` helpers and extends `base.MAT_COLORS` with the new
palette sRGB values). No existing asset, content, test, doc, src or `build_sakura_retreat_props.py` file
was edited. Machine-readable evidence: `blender-build-report.landmarks.json` (same folder).

## Reproduce

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b --factory-startup `
  -P tools/assets/build_sakura_landmarks.py -- --root "C:\Users\phcar\Dioramates-worktrees\sakura-h02"
```

Optional: `--only zen_sand_garden,cozy_tea_hut` (writes `*.landmarks.dev.json`), `--skip-review`.
Build log: `landmarks-build.log`. Final run: exit 0, both assets built, exported, QA'd and rendered.

## Delivery summary

| Asset | Bounds X × Y × Z (m) | Min / max (m) | Tris | GLB | `.blend` | QA (`profile=game`, eps 0.001, tol 0.04) |
|---|---|---|---|---|---|---|
| `zen_sand_garden` | **1.740 × 1.740 × 0.620** | (−0.870, −0.870, 0.000) → (0.870, 0.870, 0.620) | 34,736 | 1,305,708 B (1.25 MiB) | 785,726 B | **PASS** — 0 errors, 0 warnings |
| `cozy_tea_hut` | **1.5629 × 1.400 × 1.1971** | (−0.7805, −0.7000, 0.000) → (0.7824, 0.7000, 1.1971) | 20,016 | 726,684 B (0.69 MiB) | 480,265 B | **PASS** — 0 errors, 0 warnings |

Both are well under the 3 MiB GLB limit and rest on z = 0 (QA `ground_z` = 0.0). Front is Blender −Y
(glTF +Z). One material slot per object, names exactly matching `content/materials.json`.

Files:
- `assets/environment/sakura/zen_sand_garden.blend`, `assets/environment/sakura/cozy_tea_hut.blend`
- `public/assets/environment/sakura/zen_sand_garden.glb`, `public/assets/environment/sakura/cozy_tea_hut.glb`
- `reports/sakura-retreat/blender-qa/zen_sand_garden-angles.png`, `cozy_tea_hut-angles.png`
  (6-view Workbench **material** sheets: top row front / right / back, bottom row left / top / three_quarter)
- `reports/sakura-retreat/blender-qa/blender-build-report.landmarks.json`, `landmarks-build.log`, this file.

GLB re-parse (glTF 2.0): 6 meshes/6 primitives for the garden, 15/15 for the hut; **every** primitive
carries `COLOR_0` (baked vertex AO) and `TEXCOORD_0`; material names as listed below; only
`lantern_globe` carries `emissiveFactor` (0.8, 0.697, 0.384) for the warm paper glow.

## Materials

New `base.MAT_COLORS` entries (sRGB hex, identical to `content/palette.json`):
`roof_coral #DC9A84`, `roof_coral_dark #C57D6B`, `plaster_cream #F4E7CE`, `basin_stone #CFC6B5`,
`basin_stone_dark #B0A796`, `zen_sand #EFE0BF`, `zen_sand_dark #DCC9A5`.
Reused existing entries: `bridge_wood`, `bridge_wood_dark`, `lantern_globe`, `nest_cushion`, `moss`, `leaf_a`.

`zen_sand_garden` (6 objects):
- `Zen_SandPad` → `zen_sand` · 956 tris — 1.74 × 1.74 m rounded pad, 0.06 m thick, 0.22 m plan corner
  radius, puffy filleted top/bottom lips (0.038 / 0.018 m), bottom flat at z = 0.
- `Zen_RakeRings` → `zen_sand_dark` · 23,776 tris — **7 closed raised ridge loops**, crest z = 0.075 m
  (15 mm above the 0.060 m sand; visible ridge width ≈ 47 mm, lower half embedded in the pad).
  Two inner loops hug the large/medium rock; five outer peanut-shaped loops wrap both boulders.
- `Zen_Boulder_Large` → `basin_stone` · 952 tris — bbox x −0.490…−0.030, y −0.195…0.235,
  z 0.045…0.545: **0.460 wide × 0.430 deep × 0.500 tall**, centre (−0.260, +0.020).
  (0.485 m above the sand top; washer-smooth gumdrop fitted from the Moonbell boulder recipe, taper 0.36.)
- `Zen_Boulder_Medium` → `basin_stone_dark` · 952 tris — bbox x 0.180…0.460, y −0.2525…0.0125,
  z 0.045…0.360: **0.280 wide × 0.265 deep × 0.315 tall**, centre (+0.320, −0.120)
  (0.300 m above the sand top; taper 0.33).
- `Zen_MossTufts` → `moss` · 5,940 tris — 15 plump moss puffs in four corner clusters.
- `Zen_LeafSprigs` → `leaf_a` · 2,160 tris — 12 sculpted blades: tall 5-blade fan on the back-left
  mossy hillock (defines z = 0.620), small accents on the other three corners.

`cozy_tea_hut` (15 objects, all one slot each):
- `Hut_Roof_Planks` → `roof_coral` · 2,776 tris — 4 chunky rounded boards per slope (8 total,
  0.332 m wide, 0.068 m thick, 22° pitch, ridge along Y, eaves at x ≈ ±0.764, front/back at
  y ≈ ±0.6955) **plus 2 continuous underlay beds** under the planks: the 21 mm board grooves are
  now shadowed coral, not see-through; the gable also has a clean ceiling from below.
- `Hut_Roof_Ribs` → `roof_coral_dark` · 624 tris — fat rounded ridge roll (r 0.058, crest z = 1.1971,
  y ±0.700) and two rounded eave lip rolls under the plank noses (r 0.030, x ±0.778).
- `Hut_Posts` → `bridge_wood` · 1,712 tris — four chunky rounded posts 0.155 × 0.155 m, outer faces
  x ±0.6225, front y −0.4675, back y +0.5525, rising into the roof underside.
- `Hut_Beams` → `bridge_wood_dark` · 1,188 tris — two side top plates, back wall plate, and the round
  ridge purlin whose log end peeks out under the front gable (y −0.6917).
- `Hut_BackWall_Slats` → `bridge_wood_dark` · 2,256 tris — 12 plump vertical slats (0.086 m wide,
  8 mm grooves) spanning x ±0.560, y 0.525…0.571, following the gable underside up to z ≈ 1.10.
- `Hut_Deck_Plinth` → `bridge_wood_dark` · 300 tris — grounded dark plinth under the deck (z 0…0.147).
- `Hut_Deck_Planks` → `bridge_wood` · 940 tris — 5 rounded deck boards along Y, top z = 0.207.
- `Hut_Deck_Fascia` → `bridge_wood` · 300 tris — thick rounded front apron beam bridging the posts.
- `Hut_Daybed_Base` → `bridge_wood_dark` · 300 tris — low rounded tray, top z = 0.2785.
- `Hut_Daybed_Cushion` → `nest_cushion` · 588 tris — big plump mattress pillow 0.82 × 0.64 × 0.17 m
  (0.07 m edge radius), top z = 0.4405.
- `Hut_Daybed_Bolster` → `plaster_cream` · 288 tris — rolled headrest bolster across the back of the
  mattress, z 0.407…0.568, x ±0.32.
- `Hut_Lantern_Globe` → `lantern_globe` · 600 tris — lathe-turned plump paper bell, 0.224 m max
  diameter × 0.215 m tall, centre (−0.325, −0.525, 0.735), bbox z 0.632…0.845 (no AO so it stays bright).
- `Hut_Lantern_Fittings` → `bridge_wood_dark` · 1,268 tris — dark wood cap + neck collar, roof rosette,
  S-curved hook reaching the roof underside, and underside finial bead.
- `Hut_MossTufts` → `moss` · 4,356 tris — 11 puffs hugging the four post feet on the ground.
- `Hut_LeafTufts` → `leaf_a` · 2,520 tris — 14 small plump leaves fanning from those moss clusters.

## QA history (honest log)

1. First final-format run: `cozy_tea_hut` PASS (0/0); `zen_sand_garden` **FAIL** —
   `z-fighting: Zen_MossTufts (4 overlapping coplanar tri pairs)`. Cause: adjacent moss puffs were all
   embedded exactly 8 mm into the sand, so their flat undersides shared one hidden plane inside the pad.
   Self-review of the sheets also showed pale slivers through the hut's roof-board grooves (sky through
   the 21 mm gaps).
2. Fix A: per-puff embed depth derived from the puff seed; Fix B: added the two coral roof underlay
   beds. Re-run: hut PASS; garden still **FAIL** with `3 overlapping coplanar tri pairs` — the first
   embed spacing (1.4 mm) let neighbouring blobs land within QA's 1 mm coplanar epsilon.
3. Final fix: 3 mm embed steps (0.010 + 0.003·(seed mod 9)) so every overlapping neighbour in a cluster
   sits on a distinct plane ≥ 3 mm apart at the foot, and each cluster's seeds are unique mod 9.
   Also refined rake contours (grid step 0.010 m, 220 resampled stations per loop) for smoother rings.
   Final run: **both PASS, 0 errors, 0 warnings**, ground_z = 0.0.

No warning was waived or suppressed; `qa_check.run(objects=names, profile="game", eps=0.001, tol=0.04)`
is called unmodified via the shared helper. Honest hard checks: no modifiers, every island closed
manifold (boundary/non-manifold = 0 per QA metrics); z-fight, floating, inversion, consistency, scale,
UV map / zero-area UV, material slot checks all green. `review_shots.py` was run unmodified; the only
scene tweaks for the sheets are the same review-only Standard view / warm backdrop used by the existing
Sakura builder, applied after the `.blend` was saved (so they are not baked into the source file).

## Self-review of the 6-view sheets (read back with the image reader after the final run)

`zen_sand_garden-angles.png`
- Reads clearly as a raked zen sand garden: the muted `zen_sand` pad + slightly deeper `zen_sand_dark`
  ridges show as a topographic ripple pattern in top view; rows of rounded ridges wrap the tall and
  low boulder and are visibly raised (15 mm) in front/left/right/three-quarter views.
- Silhouettes: two smooth gumdrop boulders, large clearly dominant and medium lower-right; moss puffs
  in all four corners soften the pad; the back-left 5-blade sprig is the only element reaching 0.62 m
  and reads as a deliberate leafy accent behind the tall boulder (needed to reconcile "large boulder
  ~0.48 tall" with overall ~0.62 m). Front/left leave ~0.10 m bare rounded pad rim — intentional
  negative space so the pad reads as a standalone prop and the moss doesn't touch the rim.
- Fixed from review: none visual on the garden beyond smoother rings in the final run. The puffs keep
  a gentle lobed look from `lump_amp` (plus varied sink depth) — stylised moss, not geometric spheres.
- Limits: the concept has more separate ring lines hugging each rock; here the contour field gives one
  inner ring per boulder + five merged ripples so ridges never cross each other. Outer ripples run
  under the corner moss puffs (sand ends under moss) rather than being clipped, which reads naturally.
  Workbench material preview mutes the palette (cream looks taupe, moss olive); runtime PBR colours
  come from `content/materials.json` / `content/palette.json`, not from the sheet.

`cozy_tea_hut-angles.png`
- Matches the concept's read: open-front honey-wood gable nook with generous coral overhang, fat
  rounded ridge rib and rolled eave lips, round purlin end under the front gable, warm dark vertical
  slat back wall, raised planked deck with rounded front apron, plump daybed cushion + ivory bolster
  on a dark wood tray, bell-shaped paper lantern hanging front-left under the front eave with dark
  cap/hook/finial, moss + leaf tufts hugging all four post feet.
- All six views are closed/coherent: back view is a clean full slat gable; top view shows 4 planks per
  slope separated by dark grooves (no more see-through after the underlay), ridge roll running front
  to back; right/left views show the open sides with cushion, lantern and timber plates; front view
  shows the whole opening and both front posts. Nothing floats; posts meet the fascia, deck and roof.
- Limits: Workbench does not render emission, so the `lantern_globe` reads as pale cream in the sheet;
  the exported GLB does carry the warm emissive factor (0.8, 0.697, 0.384) and the runtime
  `lantern_globe` material supplies the glow. The concept's roof reads as slightly steeper/rounder;
  ours is a clean 22° gable to keep the 1.20 m height with a generous overhang. Moss/leaf at the post
  feet extend the overall X width to 1.5629 m (roof is 1.556 m wide; target was ~1.55 m).

## Accepted residual notes

- Overall hut width 1.563 m vs ~1.55 m target (+0.013 m, +0.8 %); depth exactly 1.400 m; height 1.197 m
  inside the 1.16–1.22 m band.
- Large boulder is 0.500 m tall from its embedded foot (0.485 m visible above the sand) vs "~0.48";
  its top is z = 0.545. Medium is 0.315 m tall (0.300 m visible), top z = 0.360.
- Sand pad alone is z 0…0.060; rake ridges crest at 0.075; overall 0.620 is set by the back-left
  leaf sprig tip (raw tip 0.6082, lifted +0.0118 m by the builder; roots remain buried in the moss).
- Vertex colours are neutral grey AO baked into `COLOR_0` (same convention as Moonbell/Sakura props);
  glTF exports them with `export_vertex_color="ACTIVE"` + `export_all_vertex_colors=True`.
- No commits made; files are untracked on `feat/habitat-02-sakura-retreat` worktree `sakura-h02`.
  `assets:manifest` / publishing manifest were not touched (lead's integration scope).
