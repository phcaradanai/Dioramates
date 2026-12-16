# Decisions (ADRs)

Short records of the decisions that shaped the foundation: what the situation was, what was decided and what follows
from it. Technical decisions are *accepted*. Artistic decisions stay *provisional* until a human approves the
candidates they produced (see [the rules](../README.md)).

To record a decision, add `NNNN-short-title.md` here with a first-line title (`# ADR NNNN: …`), a `Status:` line,
a `Date:` line and the sections Context, Decision, Consequences. The index below regenerates itself.

<!-- bible:begin adr-index -->
| ADR | Decision | Status |
|---|---|---|
| [0001](0001-one-runtime.md) | One runtime for the Studio and the desktop | accepted |
| [0002](0002-canonical-json-and-generated-docs.md) | Canonical JSON, validated by zod, with generated schemas and Bible tables | accepted |
| [0003](0003-working-and-approved-channels.md) | Working and approved channels; approval is a human action | accepted |
| [0004](0004-tile-standard-and-edges.md) | Tile standard, edge compatibility and rotation | accepted |
| [0005](0005-variants-are-cosmetic.md) | Variants are cosmetic, and the validator proves it | accepted |
| [0006](0006-procedural-creature-no-skeleton.md) | A procedural creature without a skeleton | accepted (technical); the creature's look is provisional (artistic) |
| [0007](0007-utility-ai-with-step-scripts.md) | Needs-driven utility AI with step scripts | accepted (technical); personality tuning is provisional (artistic) |
| [0008](0008-soft-matte-rendering.md) | Soft matte rendering with one world shader | provisional (artistic direction awaiting human review); the technical choices are accepted |
| [0009](0009-desktop-shell.md) | Electron desktop shell with live content and adaptive quality | accepted |
| [0010](0010-economy-architecture.md) | Economy as data seams, only passive generation live | accepted |
| [0011](0011-schema-driven-studio.md) | A schema-driven Studio with a validating, undoable store | accepted |
| [0012](0012-original-ip-and-references.md) | Original IP; references are mood only | accepted |
| [0013](0013-research-sources-and-technique-library.md) | Research is study material; techniques live in a validated library | accepted |
| [0014](0014-ao-gbuffer-filter.md) | Ambient occlusion sees solid occluders only | accepted |
| [0015](0015-composed-scene-clumps-ground-light-seams.md) | The scene is composed by data: clumps, one baked ground light, closed seams | accepted |
| [0016](0016-motion-has-weight-pure-gait-and-inertia.md) | Motion has weight, as pure functions driven by content | accepted |
| [0017](0017-stimuli-causal-reactions.md) | Causes lead to effects through stimuli and triggered reactions | accepted |
| [0018](0018-no-first-use-hitches.md) | Nothing may cost its first frame at the hour it first appears | accepted |
| [0019](0019-measure-gpu-time-and-alternate-builds.md) | Measure GPU time, and compare builds by alternating them | accepted |
| [0020](0020-polygon-density-follows-size.md) | Polygon density follows on-screen size | accepted (the numbers are measured; whether the result looks right is still a human review, nothing here is approved) |
| [0021](0021-specialist-skills-project-scope.md) | Specialist skills are installed at project scope, inspected, pinned and registered | accepted (supersedes point 1 of ADR 0013 for the seven repositories named below; every other outside source stays study material) |
| [0022](0022-metric-world-scale.md) | The world is metric, and no creature stands taller than 100 cm | accepted |
| [0023](0023-bounded-reactive-surfaces.md) | Bounded reactive surfaces | provisional |
| [0024](0024-isolated-production-toolchain.md) | Verify production tools without changing the game runtime | accepted |
| [0025](0025-shared-physical-world.md) | Navigation and contact share the physical world | accepted (technical) |
| [0026](0026-forest-composition-bank.md) | Compare forest compositions without forking the scene | accepted (technical); all three art proposals remain provisional |
| [0027](0027-user-supplied-production-models.md) | Production 3D models are supplied and approved by the user | accepted |
| [0028](0028-hybrid-2-5d-presentation.md) | Create in 3D, present in 2.5D, simulate in 3D | provisional (technical choice measured on one tree family; the look awaits human review, nothing is approved) |
| [0029](0029-hybrid-auto-lod.md) | Hybrid auto LOD, ledge stepping and native measurement | provisional (builds on ADR 0028; nothing is approved, the forest layout stays `original`, `hybrid-grove` stays parked) |
| [0030](0030-source-fidelity-before-impostor-lod.md) | Source fidelity before impostor LOD | provisional. Supersedes the rendering portion of [ADR 0029](0029-hybrid-auto-lod.md); the layout and physics are unchanged. |
| [0031](0031-creature-base-capabilities.md) | Keep creature motion, anatomy, and presentation separate | provisional (C01 only) |
| [0032](0032-collection-ownership-and-placement.md) | Catalog designs, owned copies, and active placements are separate | provisional (playtest rules; no production artwork approval) |
| [0033](0033-egg-rolls-approved-native-variants.md) | Creature Egg rolls approved native variants only; the registry is the single source | accepted (technical; no artwork approval is implied by this decision) |
| [0034](0034-sakura-retreat-habitat-02.md) | Sakura Retreat (Habitat 02) — modular pastel Japanese garden on the shared runtime | accepted (technical); artistic direction provisional pending owner review. |
| [0035](0035-owner-tree-library-mandatory-reuse.md) | Owner tree library is primary; inspect, reuse and optimize before creating vegetation | accepted (owner directive, 2026-12-15). |
| [0036](0036-continuous-video-learning-and-admission-gate.md) | Incremental video learning, evidence-based skill/tool admission, and the first admitted additions | accepted (workflow and technical controls); art/prototypes remain provisional. |
| [0037](0037-autumn-hollow-atmosphere-and-reflection.md) | Autumn Hollow (H03) — per-habitat atmosphere profile and efficient water sheen | proposed / provisional implementation evidence (no human approval implied) |
| [0038](0038-orthographic-world-camera-and-chunked-world.md) | Orthographic fixed-perspective world camera and chunked 4-habitat world | proposed / implemented provisionally (no human art approval implied) |
| [0039](0039-adaptive-runtime-and-desktop-power.md) | Centralised adaptive rendering/simulation policy and desktop power modes | proposed / implemented provisionally (no human art approval implied) |
| [0040](0040-user-controlled-quality-frame-rate-and-desktop-power.md) | User-controlled graphics quality, frame-rate limits and desktop power management | proposed / implemented provisionally with evidence recorded (2026-12-15) — functional/policy acceptance evidenced for the tested scope; art, framing and numerical budgets remain provisional (no human art approval implied) |
| [0041](0041-coral-lagoon-coastal-kit.md) | H04 Coral Lagoon — sand-basin coastal kit and optional shared shallow-water/sand/marine extensions | provisional technical candidate (art/content not approved) |
| [0042](0042-frostveil-village-winter-runtime.md) | Frostveil Village opt-in winter atmosphere, ceramic ice and one bounded hearth field | provisional technical candidate (art/content not approved) |
| [0043](0043-sunbloom-desert-wind-sand.md) | Sunbloom Desert wind-shaped sand, bounded wind grains and shared warm-cloth sway | provisional technical candidate (art/content not approved) |
| [0044](0044-spatial-integrity.md) | Spatial integrity: one placement path, one validator, derived ground anchors | implemented technical candidate; corrected layouts are provisional review candidates awaiting owner approval |
<!-- bible:end adr-index -->
