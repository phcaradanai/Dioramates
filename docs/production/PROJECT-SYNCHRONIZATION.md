# Project synchronization

## Scope and evidence

The technical audit began from local main `b331e748` on branch `codex/project-synchronization` in
`../Dioramates-sync`. The original checkout's untracked visual-direction files were left untouched.
The [generated inventory](../../reports/production/project-sync/inventory.json) resolves registered scenes
and all stored compositions with the shared tile and slot resolvers. The [desktop capture record](../../reports/production/project-sync/runtime/capture.json)
contains the scene counts, image hashes and runtime fingerprint. Captures use the built Electron game,
clear weather, fitted camera and isolated QA profiles seeded with the authored roster.
The [Studio proof](../../reports/production/project-sync/studio/proof.json) exercises Lab thumbnails,
live previews, composition selection and representative asset inspectors in Electron.

## Confirmed discrepancies and corrections

| Confirmed discrepancy | Correction |
| --- | --- |
| The Electron shell and shared content loader maintained separate habitat lists. | `content/registry.json` now maps sections, default scene and habitat IDs for both consumers. |
| Lab mixed 18 collection themes with the 20 registered playable scenes. | Separate categories and counts use the shared registry and collection definitions. |
| Lab scene previews were limited to the original terrain path and did not expose the saved compositions. | Every registered scene uses `PocketWorld` in Lab, with the selected layout and its tile and object assignments. |
| Tree groups and model-backed object previews used incomplete or incorrect bindings. | Tree groups derive from registered tree objects and object previews use the runtime prop factory. |
| Moonbell Springs described a placeholder tree while its placed landmark used the silver birch. | The scene's tree-selection metadata now names the placed birch and its runtime and source files. Geometry and placement were unchanged. |
| The roadmap and Bible contained outdated habitat, approval, UI and content-digest statements. | Current catalogs and architecture links were refreshed, and historical recovery data was preserved in the archive. |
| Existing screenshots came from different builds. | The current game generated scene captures and thumbnails, with input and image hashes checked by the project gate. |
| The publication policy left four tracked launcher scripts unclassified. | The policy now includes the lightweight launcher source directory. No publication was performed. |

## Inventory and boundaries

The registry contains 20 scenes, 180 active tile placements and 580 active object placements. The scene
layouts include six parked alternatives. The definitions contain 37 tile types and 115 objects, including
28 tree objects. Thirty-five tile types and 110 objects occur in active compositions. `path_corner`,
`hybrid_tree_v1`, `hybrid_tree_v2`, `tree_pine` and `tree_round` occur only in parked layouts.
`lava_pool` and `hybrid_tree_cactus` have no scene placement. Their definitions and assets remain intact.

Seven creature families contain 60 native variants. Their authored fields mark 52 approved and eight
provisional. All 20 scene documents remain provisional. No `approved/approvals.jsonl` was present in the
checkout, so the variant fields are reported as metadata and do not establish section approval.
The connected-world fixture has four configured scene slots. The remaining registered scenes are
individually selectable. The audit found 169 directly registered runtime dependencies, 160 referenced
source files and 2,052 asset paths without direct bindings. The inventory combines the disk scan with
the local asset manifest. The last group includes possible source,
historical or indirectly used files and requires owner review before any removal.

## Open decisions

Human art acceptance and native Thai linguistic review remain pending. The existing visual-direction
proposal and release blockers remain open. No source art, approved snapshots, player saves, gameplay
rules or scene placement were changed. The registry affects the content digest independently of the
save schema. No publishing or approval action was performed.

## Validation

The built Electron game captured all 20 scenes with zero renderer errors. Lab Electron proof passed for
20 thumbnails, 20 live scene previews, all six parked alternatives and four representative asset
inspectors. The synchronization gate verifies the generated catalogs, input fingerprints and image
hashes. Production smoke passed all 16 physics checks. The full repository gate passed 123 test files
and 1,510 tests. Content validation reported zero errors and 72 warnings, including existing spatial,
navigation, collider and skill-use warnings. Localization passed with 1,764 keys in each language.

The primary checkout contained 141 tracked text files with CRLF bytes that differed from the canonical
Git LF content. Their original bytes were backed up, and the checkout was restored to the verified Git
bytes. Source fingerprints now normalize line endings while keeping binary assets and screenshots byte-exact.
The asset manifest and required asset verification passed in the synchronized worktree.

The publication dry run remains blocked. The baseline already exceeded the 200 MiB target at 212.53 MiB,
contained a manifest above the 10 MiB review threshold, and had 18 paths flagged by the publisher’s
generated-output rule under release documentation and tools. Two pre-existing untracked report paths in
the primary checkout also prevent a clean-tree publication. No push was attempted. These publication
constraints remain open for a separate policy review.

## Reproduction

Run `npm run sync:inventory`, then `npm run sync:docs` after changing definitions. Run
`npm run sync:capture` after runtime input changes and `npm run sync:studio` to repeat the Lab proof.
`npm run sync:check` is included in `npm run check`. The [registry architecture](CONTENT_REGISTRY.md)
describes the status vocabulary and runtime boundaries.
