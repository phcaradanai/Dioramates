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
| [0045](0045-save-v4-transaction-receipts.md) | Durable save receipts and commit-before-success acknowledgement | accepted (technical) |
| [0046](0046-fail-closed-paid-reward-approval.md) | Fail-closed human-approval gates for paid random rewards | accepted (technical safety policy) |
| [0047](0047-shadow-only-lighter-caster.md) | Shadow-only lighter caster for the heavy fidelity trees | provisional (technical; no art change) |
| [0048](0048-lighter-display-candidate.md) | Reversible lighter display mesh for the heavy fidelity trees (candidate, off by default) | provisional candidate. Not enabled; the source-faithful mesh stays the default (ADR 0030). Enabling is an art-fidelity decision for the owner. |
| [0049](0049-trial-reconciliation-c18.md) | Trial-profile Bible reconciliation — earning cap, memories, companion preset, legacy retirement | provisional, isolated trial profile only (`--trial=gacha` + isolated user profile). Not approved balance, art or release. Human decisions on wording, prices, blueprint rewards and final policy remain open. |
| [0050](0050-desktop-startup-diagnostics-and-local-runtime.md) | Desktop startup diagnostics, normal-ACL local runtime and safe trial launcher | Accepted (engineering implementation; candidate unsigned, no release or art/economy approval implied) |
| [0051](0051-separate-snapshot-media-store.md) | Separate bounded snapshot media store for desktop memories | Accepted (engineering implementation for the real desktop runtime; candidate still unsigned, no release/art approval implied) |
| [0052](0052-fail-closed-rolled-rarity.md) | Fail closed on unavailable rolled rarity — no silent color substitution | Accepted (engineering correctness fix; shipping/trial behavior when data is complete is unchanged; candidate unsigned, no balance approval implied) |
| [0053](0053-runtime-reference-board-separation.md) | Keep Studio reference-board images out of the desktop runtime build | Accepted (engineering bundle separation; no art/wording/balance approval implied; candidate unsigned) |
| [0054](0054-v01-visual-recovery.md) | V01 visual & experience recovery (soft day grade, creature portraits, parked Secret Garden) | provisional (artistic: awaiting Human review); the technical choices are accepted |
| [0055](0055-living-glade.md) | Living Glade | Proposed 2026-12-18 · Pending Human Art Approval |
| [0056](0056-glade-light-arc.md) | Forest Glade light arc (Art & Feeling First) | Proposed 2026-12-18 · Pending Human Art Approval |
| [0057](0057-friend-greeting-readable-emotes.md) | Friend greeting and readable emotes (Art & Feeling First, slice 2) | Proposed 2026-12-18 · Pending Human Art Approval |
| [0058](0058-glade-trodden-meadow.md) | Forest Glade trodden meadow (Art & Feeling First, slice 3) | Proposed 2026-12-18 · Pending Human Art Approval |
| [0059](0059-glade-firefly-light-pools.md) | Forest Glade firefly light pools and visible fireflies (Art & Feeling First, slice 4) | Proposed 2026-12-18 · Pending Human Art Approval |
| [0060](0060-body-form-signatures.md) | Body-form signatures (Art & Feeling First, slice 5) | Proposed 2026-12-18 · Pending Human Art Approval |
| [0061](0061-forest-glade-sun-shafts.md) | Forest Glade sun shafts | Proposed 2026-12-18 · Pending human art approval. |
| [0062](0062-silken-sun-rays.md) | Silken sun rays refinement | Proposed 2026-12-18 · Pending human art approval. Trial only; extends and supersedes the rendering details of [ADR 0061](0061-forest-glade-sun-shafts.md). No approved standard changes. |
| [0063](0063-glade-dawn-mist.md) | Forest Glade dawn ground mist (Art & Feeling First, slice 6) | Proposed 2026-12-18 · Pending Human Art Approval |
| [0064](0064-video-techniques-weather-water.md) | Techniques from three learning videos: storm, rainbow, moving lake (and why not the fluffy trees) | Proposed 2026-12-18 · Pending Human Art Approval |
| [0065](0065-wind-you-can-feel.md) | Wind you can feel in the Forest Glade | Proposed 2026-12-18 · Pending Human Art Approval |
| [0066](0066-capsule-reveal.md) | Capsule reveal timing | Proposed 2026-12-18 · Pending human art approval. |
| [0067](0067-natural-terrain-finishes.md) | Natural terrain finishes across the habitats | Proposed 2026-12-18 · Pending human art approval. |
| [0068](0068-living-world-samples.md) | Living World golden samples | Proposed 2026-12-18 · Pending Human Art Approval |
| [0069](0069-localization-architecture.md) | Localization architecture — catalogs, typed engine, content keys and Thai typography | Accepted (engineering implementation) 2026-12-18. Thai linguistic polish and rendered visual quality |
| [0070](0070-persistence-release-architecture.md) | Persistence, save versioning, installer and update boundary | Accepted (engineering implementation) 2026-12-18. Not a release approval, signature approval or publication |
| [0071](0071-living-gardens.md) | Garden palettes and companion encounters | Proposed 2026-12-18 · Human art and Thai review pending |
| [0072](0072-habitat-art-correction.md) | Each garden is built around its own owner tree and its own nine-tile layout | Proposed 2026-12-18 · candidate pending human art approval and native Thai review |
| [0073](0073-shadow-map-atmospheric-sunlight.md) | Orbital sunlight and shadow-map scattering | Proposed. Technical trial and human review pending. |
| [0074](0074-three-dimensional-solar-arc.md) | The artistic sun travels a three-dimensional arc over the habitat | Proposed 2026-12-19. Candidate pending human visual approval; supersedes the artistic-orbit part of ADR 0073. |
| [0075](0075-dual-celestial-orbit.md) | The moon travels the sun's orbit, opposite it, through the same light and scattering pass | Proposed 2026-12-19. Candidate pending human visual approval; extends ADR 0074. |
| [0076](0076-authoritative-world-expansion-tile-placement-and-monster-capacity.md) | Authoritative world expansion, tile ownership/placement and dynamic monster capacity | Accepted as binding Product Owner correction, 2026-12-19. Supersedes conflicting earlier interpretations of E01/E04 and the R05 trial plot/slot/edition model. Technical implementation on `fix/authoritative-world-capacity`; human Thai/visual acceptance remains a separate pending review (not an approval claim). |
| [0077](0077-living-collectible-visual-direction.md) | Living Collectible Diorama visual direction (proposed standard, Sakura Retreat as benchmark) | Proposed 2026-12-19. Candidate pending human art direction approval. Nothing is approved; `approved/` and `assets/golden/` are unchanged. Supersedes nothing; extends chapters 02, 04, 05, 06, 07 and 16 with a visual-direction layer. |
| [0078](0078-connected-fluid-bodies.md) | Connected fluid bodies, waterfalls and lava pools | Proposed trial (implementation in the `main` working tree, not yet committed). Not approved: human visual and art review, and native Thai review of the lava copy, are pending. Nothing in `approved/` or `assets/golden/` changed. ADR 0077 belongs to the parallel visual-direction work and is not affected. |
| [0079](0079-shared-content-registry.md) | Shared content registry and synchronized Studio | Implemented for technical synchronization. Art and language approval remain human decisions. |
| [0080](0080-creature-body-and-face-standards.md) | Creature body scale and facial standards | Proposed. Runtime implementation is available for human art review. |
| [0081](0081-gameplay-camera-habitat-composition.md) | Habitat composition for the gameplay camera | Proposed art direction. Human visual review remains pending. |
| [0082](0082-functional-habitat-orientation.md) | Functional habitat orientation | Proposed art direction. Human visual review remains pending. |
| [0083](0083-targeted-camera-orientation.md) | Targeted fixed-camera orientation corrections | Proposed art direction. Human visual review remains pending. |
| [0084](0084-tile-ownership-and-functional-orientation.md) | Tile ownership and functional orientation | Proposed. Runtime and visual evidence recorded, human review pending. |
| [0085](0085-habitat-wildlife.md) | Habitat wildlife (dragonflies, frogs, bees) on the shared runtime | Proposed. Technical implementation and runtime evidence recorded for the Sakura Retreat benchmark. Human art review and any wildlife approval are pending. No art approval is implied. |
<!-- bible:end adr-index -->
