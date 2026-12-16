# Root cause: spatial placement defects and the floating palm

## Symptoms

- The Coral Lagoon coconut palm (`palm_cape.nw`) hovered over and extended past the north edge of its tile; its
  trunk did not meet the ground.
- Across the seven habitats, trees and props floated, sank or overhung tile edges; water props sat above the pond
  bed; trunks penetrated rocks and structures; oversized canopies collided across tile and habitat seams; several
  shelters were shorter than their creature users; and the Coral Lagoon pier deck was too narrow to walk.
- The Studio Scene & Tiles editor and the shared validator had no placement metadata, no spatial index and no
  validation messages, so these defects were invisible until rendered.

## Code-level causes

1. **Model origin was used as the ground anchor.** `resolveSlots` (`src/core/tiles.ts`) put the GLB origin on the
   slot point. Imported models are not authored around their ground contact: `tree_coconut.runtime.glb` is skinned
   and carries a `_WIND` attribute; its bounds centre is (0, 0) in XZ but its trunk root bone is at
   (-0.797, 0, 0.840) m, because the crown is lopsided. `tools/trees/prep.mjs` centred the model on its bounds
   centre, not its trunk axis. At `palm_cape.nw` (instance scale 0.94, yaw 174 degrees) the trunk landed about
   (+0.83, -0.71) m from the slot, roughly 0.26 m beyond the north tile edge where there is no ground. The same
   origin assumption affected other imported trees and props with offset roots, nested transforms or non-zero
   model origins.
2. **No shared spatial metadata or placement validator.** There was no measured `groundAnchor`, support point,
   footprint, physical collider envelope, canopy envelope, minimum clearance, allowed surface list, scale target
   or overlap policy. Nothing checked tile-edge support, slope/raised/frozen/water support, trunk penetration,
   canopy overlap, structure clearance, shelter interiors, entrance and bridge widths, navigation connectivity,
   habitat density or visual dominance. Studio could move an object without any placement feedback.
3. **Surfaces were assumed flat at `Y = 0`.** Pond and underwater props rested at slot height above the actual pond
   bed (for example water props sat at y = 0, about 16 cm above the pond bed, producing `GROUND_FLOATING` /
   `UNSUPPORTED`). Frozen Frostveil lake tiles had no ice surface for support or navigation.
4. **Scale was tracked separately from placement category.** Buildings and shelters were stored as `decor`
   (5-200 cm range) and had no functional target range. Eight of nine baseline shelters measured 89-117 cm tall (only Sakura Pavilion was 166 cm; all eight were below the adopted 150 cm creature-shelter floor), roughly
   0.9-1.3x the 90 cm walking Curlet, and none had entrance/interior clearance metadata; the Coral Lagoon `coastal_pier` walkable deck strip was
   64 cm wide (60 cm planks) against the 72 cm creature-plus-margin requirement. The lopsided palm also penetrated
   `palm_cape.w lagoon_coastal_rocks` by 29 cm once its anchor was corrected.
5. **Interaction anchors and hybrid motion records drifted from placement.** The coconut palm carried a
   `creature-shelter_0` POI at `[0.9, 0, 0.2]` with no walkable cell nearby, inherited from the old off-centre
   trunk placement; the hybrid 2.5D motion record duplicates anchor coordinates and must match the registry.
   The corrected anchor is `[-1.308, 0, 0.354]` in both `content/objects.json` and
   `public/assets/environment/tree-lab/tree_coconut.motion.json`; the existing `tests/hybrid.test.ts` locks
   every owner-tree motion record to its registry anchors.

## Fix

- **Measured placement metadata** (`src/core/spatialSchema.ts`, `tools/spatial/derive-bounds.mjs`,
  `content/objects.json`): 97 of 106 registered objects carry measured or authored `placement` metadata (95
  measured from read-only runtime GLBs, splitting rigid ground-support vertices from `_WIND`-animated foliage, plus
  manual `rock_cluster` and `placeholder_moonbell_tree` overrides). Global thresholds live in
  `content/standards.json` under `standards.spatial`, with `enforce: true`.
- **One anchor path** (`src/core/tiles.ts` `objectGroundAnchor` / `resolveSlots`): the measured ground anchor, not
  the raw model origin, lands on the slot. Render, Rapier colliders, navigation and the validator all read the
  same resolved transform. For the coconut palm, `derive-bounds.mjs` measured ground anchor (-0.858, 0, 0.904),
  within 7 cm of the root bone; after anchor compensation and the Coral Lagoon correction (`palm_cape.nw` scale
  0.94 -> 0.82, coastal rocks moved from west to south), the palm stands on its tile and its trunk no longer
  penetrates the rocks. The palm collider and legacy crown footprint radius were preserved. The palm's
  `creature-shelter_0` interaction anchor was moved to a walkable side (`[-1.308, 0, 0.354]`) and synchronized in
  `public/assets/environment/tree-lab/tree_coconut.motion.json`, clearing Coral Lagoon's two inherited unreachable
  shelter-anchor warnings while keeping 3D/hybrid metadata consistent (`tests/hybrid.test.ts`).
- **Surface and collider handling** (`src/core/tiles.ts`, `src/core/physical.ts`): raised, sloped, frozen-lake ice
  and water-allowed placements resolve against actual tile surfaces; frozen-lake tiles expose an ice support
  surface for navigation and collider checks.
- **Shared spatial validation and repair** (`src/core/placement.ts`): broad-phase uniform-grid `SpatialIndex`,
  narrow-phase footprint/canopy/trunk/clearance/nav checks, category-specific overlap policies, cached resolved
  instances, incremental `revalidate`, deterministic `planAutoFix`/`applyFixPlan`/`invertFixPlan`, and `scaleReport`.
  Authoring-time only; no per-frame all-pairs checks.
- **Scale/proportion integration** (`src/core/scale.ts`, `content/standards.json`): placement category selects the
  target range; creature-use shelters enlarged to 1.51-1.98 m, standard entrances/interiors/bridge widths checked
  against the Curlet (72 cm walkable entrance/bridge with clearance; 1.5x interior height). Coral Lagoon pier was
  rebuilt wider (74 cm walkable deck, 76 cm plank deck, posts/rails moved out to +/-0.40 m) in
  `tools/assets/build_coral_lagoon_props.py` and its GLB.
- **Studio** (`src/studio/spatialInspector.ts`, `src/studio/panels/scene.ts`, `src/studio/panels/scale.ts`,
  `src/studio/scaleRef.ts`, `src/studio/viewport.ts`): Spatial Inspector overlays, live placement preview during
  drag, object and scene validation, Validate Scene, Validate All Habitats, Preview Auto-Fix, Apply selected fixes
  with undo/redo, plus the Scale Inspector (actual/canonical W x H x D, multiplier, target range, creature
  reference, entrance clearance, before/after preview, reset to canonical, optional reference lineup). 3D and
  hybrid 2.5D share the resolved placement transforms.
- **Corrected habitats** (all seven registered scenes; provisional working copies, candidates stored by
  `POST /api/candidates`): Sakura Retreat (removed two ornamental tree accents and a rock, reduced crowding,
  widened pavilion/tea-hut proportions, preserved open meadow); Autumn Hollow (moved and scaled hero maple and
  reduced golden grove from three trees to one, removed extra rocks/stump, separated canopies); Coral Lagoon (palm
  scale and anchoring, moved coastal rocks and grape tree, enlarged shell retreat, widened pier deck); Frostveil
  Village (reduced pines and moved frozen tree, enlarged cottage and igloo, cleared smaller props); Sunbloom Desert
  (adjusted saguaro offset and removed extra sandstone rocks, enlarged sun temple and nomad retreat); Moonbell
  Springs (moved rocks, removed one pine, adjusted offsets); Forest Glade (moved/scaled bush to clear rock).

## Validation result

Pre-correction baseline (`reports/spatial-integrity/summary-baseline.*`, captured before scene/object fixes with
the prototype validator and `enforce: false`):

| habitat | errors | warnings | info |
|---|---|---|---|
| forest-glade | 1 | 0 | 0 |
| moonbell-springs | 1 | 8 | 6 |
| sakura-retreat | 4 | 5 | 9 |
| autumn-hollow | 10 | 9 | 21 |
| coral-lagoon | 20 | 11 | 7 |
| frostveil-village | 11 | 8 | 4 |
| sunbloom-desert | 4 | 7 | 5 |
| world-36 | 16 | 23 | 36 |

Final (`reports/spatial-integrity/summary-final.*`, `standards.spatial.enforce = true`, all seven habitats plus the
connected 36-tile world): **0 errors and 0 warnings** for every habitat and for `world-36`; remaining
informational scale-target notes are 0/6/8/21/7/4/4 and 35 for world-36, listed for owner review.

## Performance

Authoring-time validation only (`summary-final.json`; 50 ms budget for 36 tiles): scene build 11.88 ms,
`resolvePlacementInstances` 1.27 ms, cold validation with navigation 13.63 ms, warm validation without
navigation 1.56 ms for `world-36`; per-habitat cold validation is 1.95-4.60 ms. Nothing runs per frame at
runtime. Measured render comparison and Studio runtime evidence are in `REPORT.md`.
