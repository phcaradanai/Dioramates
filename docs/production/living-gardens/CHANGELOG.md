# Living gardens — changelog and recovery ledger

Repository: Dioramates · Recovery date: 2026-12-18 (Asia/Bangkok) · Baseline local `main`: `00fe8af9` · Task branch: `codex/living-gardens` · Unreleased local candidate integration; **no approval, no release signing, no installer rebuild, no public push**.

No canonical repository-wide changelog file existed before this record. This is the changelog for the Living gardens implementation recovered from Astra 6.3's unfinished task branch, from its first ownership commit `1eb2eecd` through the recovery finalization on local `main`. Details and evidence: [README](README.md), [Implementation progress](IMPLEMENTATION_PROGRESS.md), [Test evidence](TEST_EVIDENCE.md), [Recovery and handoff](RECOVERY_AND_HANDOFF.md), [Known issues](KNOWN_ISSUES.md).

## Added — Astra's recovered implementation

- **13 new provisional bilingual garden scenes**, registered in `HABITAT_SCENES`: Forgotten Hollow, Oasis Ruins Sanctuary, Countryside Waterfall Village, Fantasy Tea Garden, Frostland Kingdom, Pastel French Garden, Golden Oasis, Enchanted Twilight Forest, Mossy Sanctuary, Ember Valley, Alien Lunar Garden, Clockwork Botanical Garden and Crystal Cavern. Each is an authored 3×3 nine-tile layout: 117 named placements, each with an explicit `nameKey`, Thai and English content metadata. Registered scene files total **20** (7 pre-existing + 13 new); the separate collection theme catalogue still has 18 themes and was not expanded or approved.
- **Garden materials**: `materials.gardens` local scatter grass/flower palettes, crown/bark glaze and dye, optional per-garden tree bend motion, prop material swaps, three themed terrain remaps per garden; fixed palette 455 colours with 0 outside limits; 5 new object definitions used by the gardens (Barley Windmill, Celestial Dial, Aurora Palace, garland arch, palm house) and new materials/variants.
- **Shared luminous/differentiated water**: optional `atmosphere.water.radiance`, local water deep/shallow/foam, caustics, drift, sheen and wave recipes per garden; `scene.waterByHabitat` carries member recipes into composed worlds while sky/weather remains shared.
- **Animated landmark ornaments**: optional `objects.objects[id].rotor` with named part IDs, pivot, axis, still-air rate, wind gain and response; validated parts, grouped under a pivot in `PropFactory`, stepped by the local wind field in `PocketWorld`. Barley Windmill turns about z with 16 wheel parts; Celestial Dial turns about y with 6 parts. Transient and visual-only — no save schema/economy change.
- **Companion gestures and local discoveries**: optional `behavior.living.company` (reply delay, chance, tired threshold, distance, play/settle call-and-response, playful/quiet touch follow-through) and `behavior.living.discoveries[habitat]` (tags, chance, steps). Clips `play_bow`, `soft_nod` added; `curl_wiggle`, `sit_rest` and existing clips reused. Brain `prefersRest`, `continueWith`, pet follow-through; world duets/gesture sequencing and higher-priority touch interrupts.
- **Catalog copy**: complete English and Thai names for all 13 gardens, 117 tiles and new objects; `locales/{en-US,th-TH}/gardens.json`, `shell.json`, updated typed key union and extraction snapshot. Both catalogs pass parity/ICU/content-reference checks; native Thai and visual review remain human work.
- **Evidence and decisions**: `bible/decisions/0071-living-gardens.md` (Proposed, pending Human Art and Thai review), updated technique records (`world-space-terrain-finishes` v2, `shared-wind-field` v3, `friend-greeting-exchange` v2, `moving-lake-cells` v2), ADR index, skill use entry, and Astra's original Electron previews/measurements in `reports/production/living-gardens/` (`gardens.jpg`, `weather.jpg`, `companions.jpg`, `connected.jpg`, `runtime.json`).

## Changed — shared renderer and runtime

- Tile-local ownership is resolved by one pure `owningHabitat(content, tileId)` in `src/core/worldLayout.ts` (also used by terrain finish, scatter, props, water, agents and lab loop tiles); player reward looks still take priority for terrain.
- Tree glaze and prop palette remaps apply through the existing shared `VisualFactory`/`PropFactory`/`Scatter` paths for real tree meshes and impostors, before snow/wetness/cloud/lighting; the palette update invalidates/recreates local tree materials; source owner tree meshes are not replaced or exported.
- `composeWorldContent` records `waterByHabitat` from member scenes; `waterParams(content, lib, tileId?)` prefers the owning garden recipe; world/Studio re-apply water parameters per water tile.
- `CreatureAgent.goto` local discovery selection uses the occupied habitat from the agent's current tile, restricts favourite matching POIs to that same habitat, and queues the local steps only for a local favourite; `greet_friend` near-approach walks to an open spot beside the inviter instead of through them.
- `validateContent` checks garden colour/material refs, rotor part names (exactly one named part), reply interval order and clip refs in new behavior steps; schemas regenerated for objects, scenes, materials, behavior.

## Fixed or refined during Astra's pass (reported, preserved)

Astra's handoff reports that Electron previews drove these refinements: distinct stream directions and tree placement across the 13 gardens; windmill rotated to face the player; a blocked path in Mossy Sanctuary corrected; a landmark clipping a tree in Crystal Cavern corrected; and companion play/rest/touch sequencing checked in controlled runs. The recovery preserved those changes, inspected the resulting previews and did not redesign any habitat. The 36-tile combined views that were still being checked became the main recovery validation target.

## Recovery additions — 2026-12-18

- **Recovery checkpoint** `2f652b55a17604f56ffd47e0e77a126536719890` on `codex/living-gardens` captures all staged shared-source/content/schema/test changes plus previously untracked ADR 0071 and Electron evidence, without touching pre-existing untracked tree GLBs/third-party reference PNGs. Pinned by `refs/recovery/20261218/astra-living-gardens-recovery`; initial patches/status saved outside Git under `C:\Users\phcar\Dioramates-recovery\20261218-2200-pre-astra-recovery`.
- **Publishing manifest refresh**: regenerated `publishing/asset-manifest.json` so the newly tracked generated evidence (the five recovered living-gardens evidence files and then the recovery evidence set) is classified and recorded; the baseline `tests/repoPublishing.test.ts` failure was caused only by the stale manifest and is fixed by the generated manifest, not by weakening the assertion.
- **Tests**: `tests/livingGardens.test.ts` expanded from 16 to 33 tests with explicit per-garden/group warning snapshots, 36-tile composition/water/atmosphere checks, nav single-component and POI reachability, all 60 seams per group (level/origin/1,120 non-water physical samples), explicit zero-crossing seam reasons, six cross-habitat A* pairs per group and known spatial warning codes. No existing assertion was weakened, skipped or re-baselined to obtain green.
- **Validation tools**: new `tools/living-gardens/validate-static.ts` and `tools/living-gardens/validate-runtime.mjs`; new ignored-able evidence under `reports/production/living-gardens/recovery/` (13 solo 960×720 high captures, 2 rain rotor captures, 4 fitted 36-tile captures, machine-readable static/runtime JSON). No production content was changed to make these pass.
- **Documentation**: new `docs/production/HABITAT_CATALOG.md`, `docs/production/living-gardens/*`, appended BL-0061..BL-0064 to `docs/production/BACKLOG.md`, and updated the existing handoff/integration/progress/Game Bible/AGENTS records on the docs follow-up commit.

## Not changed / explicitly out of scope

- No save-envelope/schema/migration change: `electron/save-schema.cjs` stays v5 / payload v4; new schema fields and behavior are optional and visual/transient. Existing saves are not reset or silently converted. Economy, gacha, purchases, approvals and `approved/` were untouched.
- No new installer/release artifact was built or signed and no remote push/tag/publish was performed; existing release gates BL-0056..BL-0060 remain as recorded.
- Four 36-tile validations use disposable staged copies of the built app with only fixture `world.slots`/`world.atmosphereFrom` overrides. The production connected roster still lists the four pre-existing habitats (BL-0063); new gardens remain solo provisional scenes.
- Known provisional spatial/anchor warnings (BL-0061), missing optional flower/rest POI tags (BL-0062), human art/Thai review and full soak/matrix evidence gaps (BL-0064) remain open; none is marked approved.

## Rollback

The recovery checkpoint remains reachable by the recovery ref independent of later integration. To inspect the recovered pre-recovery branch state: `git show refs/recovery/20261218/astra-living-gardens-recovery`. Before publication a normal revert of the finalization/docs commits or restoring the checkpoint branch is sufficient; no published history was rewritten, no force-push and no destructive checkout/reset/clean was used.
