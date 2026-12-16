# ADR 0044: Spatial integrity: one placement path, one validator, derived ground anchors

Status: implemented technical candidate; corrected layouts are provisional review candidates awaiting owner approval
Date: 2026-12-16
Branch: feat/spatial-integrity; approved/ and assets/golden/ untouched.

## Context

Props were placed with the model origin on the slot point. Models whose trunk is not on the origin (the skinned
coconut palm: trunk root 0.80 m / 0.84 m off the bounds centre) therefore stood off their slot, hovered over a tile
edge or went into a neighbour. Nothing measured ground contact, overlap between objects, cross-tile collisions or
the metric size of a placement, so the Studio, the desktop and the connected 36-tile world each showed the failure
differently and none of them reported it. A separate scale review found creature-use buildings and shelters too
small for their users and several habitat vegetation clusters too dense or oversized.

## Decisions

1. **Optional `placement` block on `ObjectDef`** (src/core/spatialSchema.ts): `category`, `groundAnchor`, `support`,
   `footprint2d`, `bounds`, `canopy`, `clearance`, `navClearance`, `surfaces`, `scaleRange`, `overlap`, `floating`,
   `attached`, `entrance`, `interior`, `walkableDeck`. Every field has a derived default; an object without the
   block is still validated from its geometry. No second registry: it extends `content/objects.json`; 97 of 106
   objects carry measured or authored placement metadata (95 measured by `derive-bounds.mjs`, plus manual
   `rock_cluster` and `placeholder_moonbell_tree`).
2. **Thresholds live in `standards.spatial`** (content/standards.json): ground tolerances, per-category policy,
   overlap shares, fix step and reach, scale targets, time budget. `enforce` is true: spatial errors fail
   `npm run validate`; setting it false is an explicit legacy mode that demotes them to warnings.
3. **One anchor path.** `resolveSlots` (src/core/tiles.ts) shifts the model origin so the ground anchor lands on the
   slot point. The renderer, Rapier colliders, navigation and the validator all read that result; src/render is
   unchanged. 3D and hybrid 2.5D share it. Owner-tree motion anchor records stay synchronized with the registry
   (`tests/hybrid.test.ts`); the coconut palm's `creature-shelter_0` anchor moved to a walkable side and is synced in
   `tree_coconut.motion.json`.
4. **Pure module `src/core/placement.ts`** (no three): `deriveSpatialProfile`, `resolvePlacementInstances`
   (cached by scene fingerprint), `SpatialIndex` (uniform hash, incremental revalidation), `validateLayout`,
   `validatePlacement` (drag preview), `planAutoFix` / `applyFixPlan` / `invertFixPlan`, `scaleReport`.
   Authoring-time only: nothing is checked per frame.
5. **Auto-fix is deterministic and reversible**: smallest move first on a fixed ring order, then scale within the
   allowed range, patches carry before and after, approved scenes are never written.
6. **Measured anchors.** `tools/spatial/derive-bounds.mjs` reads the runtime GLBs read-only and splits rigid from
   wind-animated vertices by the `_WIND` attribute; it writes the `placement` block only for models it measured.
7. **Provisional size ranges were reconciled, not copied** (`standards.spatial.scaleTargets`, each with a basis):
   decoration 0.15-0.4 m, shrub 0.5-0.8 m, creature shelter 1.5-2.0 m (hard), building 2.5-3.5 m and landmark
   3.5-5.0 m (new `standards.scale.categories`), medium tree 3.0-3.5 m (hard), large tree 3.5-5.0 m. The small tree
   1.5-2.5 m range conflicts with `standards.scale.categories.tree` [3, 7] and `treeToCreatureMin` 3 and is
   rejected pending a decision.
8. **Habitats corrected as candidates, not approvals.** All seven registered scenes were audited. Layouts were
   corrected at the root cause (anchor handling, shared object metadata, selected scale and placement changes) without
   regenerating owner trees; `coral_lagoon` pier geometry was rebuilt from `tools/assets/build_coral_lagoon_props.py`
   to widen its walkable deck. Every corrected layout is stored as a review candidate pending owner approval: seven
   `20261216-092034-spatial-integrity-and-world-scale-*` records under `candidates/` (listed in
   `reports/spatial-integrity/candidates-created.json`). The working copies are provisional and no file under
   `approved/` or `assets/golden/` was touched.

## Consequences

- The palm now stands on its slot; the legacy 2.13 m footprint radius and the 1.49 m collider are unchanged.
- A pre-correction baseline (`reports/spatial-integrity/summary-baseline.*`) recorded 51 errors and 48 warnings
  across the seven habitats and 16 errors / 23 warnings in the 36-tile world (water props off their surface, trunks
  inside rocks, oversized/overlapping canopies, structures intersecting, shelters too low for a creature). The
  current `summary-final.*` reports 0 errors and 0 warnings for all seven habitats and the 36-tile world; remaining
  informational scale-target notes are listed for owner review.
 - Full validation of the 36-tile world costs 13.63 ms cold including navigation and 1.56 ms warm without navigation
  (`summary-final.json`), against the 50 ms authoring budget. Per-habitat cold validation is 1.95-4.60 ms.
- Nothing runs per frame at runtime.
- Models without measurable GLB geometry keep the origin anchor until measured or authored; manual placement
  overrides are kept in `content/objects.json`. The skills and techniques actually loaded and applied for this
  work are reported honestly in `reports/spatial-integrity/REPORT.md`; the new shared path is recorded as trial
  `spatial-integrity-placement-validation` and the `game-learning/technic` corpus was reviewed as study material
  only.
