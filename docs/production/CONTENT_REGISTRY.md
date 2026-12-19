# Shared content registry

`content/registry.json` is the authoritative map of section files, the default habitat and all registered
scene IDs. It is read by `src/core/content.ts` and the Electron shell. Section definitions stay in their
registered files and are parsed by `src/core/schema.ts`. The game and Lab use the same definitions and
`PocketWorld`. The registry maps identities to files and does not grant ownership.

## Runtime boundaries

| System | Runtime owner | Configuration |
| --- | --- | --- |
| Scene selection and compositions | `src/core/content.ts`, `src/core/compositions.ts`, Electron tray | `content/registry.json`, `content/scenes/` |
| Tiles, slots and navigation | `src/core/tiles.ts`, `src/core/nav.ts`, `src/core/fluidBodies.ts` | `content/tiles.json`, `content/objects.json`, scene placements |
| Creature families and behavior | `src/core/families.ts`, `src/core/brain.ts`, `src/core/anim.ts`, `src/world/` | `content/creatures/` |
| Creature body and facial standards | `src/core/creatureDesign.ts`, `src/render/creatureFaceDesign.ts`, shared creature rigs | `content/creatures/families.json` → `design` and each family’s `design` |
| Rendering and environment | `src/world/world.ts`, `src/render/` | `content/environment.json`, `content/materials.json`, `content/palette.json`, scene atmosphere |
| Economy and progression | `src/core/economy.ts`, `src/core/land.ts`, `src/core/capacity.ts`, `src/world/player.ts` | `content/economy.json`, `content/collection.json` |
| Desktop and player interface | `electron/main.cjs`, `src/desktop/` | `content/desktop.json`, `locales/` |
| Lab scene and asset inspection | `src/studio/collection/`, `src/studio/panels/collectionLibrary.ts` | Shared registry, scene documents and asset bindings |
| Persistence | `electron/persistent-save-store.cjs`, `electron/save-migrations.cjs` | Stable IDs and the versioned player envelope |

The connected-world fixture uses the scene IDs in `content/environment.json`. Registration makes a
scene available for individual desktop selection. It does not add it to the connected-world fixture.
Collection themes describe reward and design taxonomy. The authored scene roster is available in Lab;
the playable desktop uses the player's saved roster.

## Status vocabulary

| Term | Meaning |
| --- | --- |
| Active | Placed in a registered scene's current composition |
| Parked | Placed only in an alternate composition |
| Unused | No placement in any registered composition |
| Approved | Human decision recorded through Studio, with exact approved snapshot or variant review provenance |
| Provisional / candidate | Authored work awaiting the applicable human decision |
| Deprecated | Explicitly retired in the defining content; preserve ownership and historical references |
| Without direct binding | No direct reference found in the audited dependency fields; indirect use and source-art value remain possible |

The current native variant approval fields are listed in the inventory. These fields alone do not establish
an approved section snapshot. No content or asset is promoted, removed or restored by the inventory tools.

## Synchronization

After editing content or bindings, run `npm run sync:inventory` and `npm run sync:docs`. Run
`npm run sync:capture` when runtime inputs change. It builds the game and captures each registered scene
with an isolated QA profile and its authored roster. Run `npm run sync:studio` to exercise Lab previews
in an isolated Electron window. Run both capture and Studio proof after runtime input changes.
`npm run sync:check` verifies the generated inventory, documents, image hashes and input fingerprints.
The full `npm run check` includes this gate.

Registry changes require rebuilding the desktop and restarting the Electron shell. Studio reloads the
registry on change and refreshes scene data after content edits. The capture workflow can take several
minutes. The [synchronization record](PROJECT-SYNCHRONIZATION.md) links the evidence and open decisions.
