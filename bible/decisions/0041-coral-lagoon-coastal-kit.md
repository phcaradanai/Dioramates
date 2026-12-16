# ADR 0041: H04 Coral Lagoon — sand-basin coastal kit and optional shared shallow-water/sand/marine extensions

Status: provisional technical candidate (art/content not approved)
Date: 2026-12-16
- **Context:** Owner directive “DIORAMATES — H04 Coral Lagoon Production” asks for a playable modular3×3 tropical-coastal habitat on existing Dioramates systems, with original IP, reuse of existing owner trees and shared water/weather/camera/quality policy. All existing habitats remain in the same runtime.

## Decision

1. **Compose H04 from nine new content tile blueprints using existing rounded pond/basin geometry** with a new walkable ground surface code `a` and warm sand cap/body materials. B2/B3 use opposite quarter-turns of the existing one-inlet basin, so their necks join water across the seam; the B3 pier is a normal authored prop with existing `walkableDeck` support/rails. Reject a new polygon/SDF coast primitive for this cycle because it would require replacing rectangular water containment in render, physical sampling, navigation, water FX and scatter at once, while the content-led rounded-basin kit already gives a distinct coastal geography at lower regression risk. Closed tide pools therefore share the same rounded basin silhouette; this is a documented limitation/follow-up, not hidden as arbitrary coastline geometry.
2. **Keep every new 3D coastal prop procedural and first-party for this provisional candidate.** `tools/assets/build_coral_lagoon_props.py` authors11 original soft matte ceramic/toy GLBs under a new asset directory; none replaces owner trees or existing approved assets. Owner `hybrid_tree_coconut` and `hybrid_tree_grape` are reused unchanged through their existing runtime meshes and recorded in `treeSelection[]`. Production status remains provisional; this does not lift ADR0027 human-approval requirements for any future promotion.
3. **Extend shared runtime only through opt-in, backward-compatible capabilities.** New scene water fields drive a bounded quality-scaled procedural caustic term in the existing one-program water shader (pb-water-v5), default0 for old scenes. A sand surface profile reuses reactive-surface marks/fading with warm display tints and avoids save-enum migration. An optional pooled instanced fish silhouette school is ambient-only and hides at overview. Placement-level submerged flag seats same coral art on existing pond bed without ground-land artifacts. No per-habitat renderer, fork, weather engine or separate ocean pass.
4. **Keep world capacity/default fixtures unchanged.** Register Coral Lagoon as fifth selectable habitat; do not rewrite the four existing scene records or the historical four-habitat World Lab fixture. A H04-inclusive36-tile live world tour is a follow-up; solo H04 and comparative H03 Desktop evidence are the direct runtime claims.

## Consequences

- H04 can be selected, built, navigated, weathered, inspected and played like existing habitats; owner-tree policies and existing saves/tests remain compatible.
- Shared shallow water stays physically shallow (.085 m bed column); submerged props are small. Sand is warm and interactive, but tropical weather exclusion does not exist. Art is provisional and procedural forms are simpler than a bespoke sculpted kit.
- New trials are recorded in the Technique Library without a new validated status; no human approval or push follows from technical integration.
