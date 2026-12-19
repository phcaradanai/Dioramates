# Living gardens — recovery handoff (finalized 2026-12-18)

**Status:** Technical recovery and integration complete on local `main`. **Candidate pending Human Art and native Thai review — provisional, unreleased, not pushed.** Astra 6.3's unfinished work was preserved, validated and finalized without redesigning its creative direction.

| Handoff fact | Value |
|---|---|
| Local `main` baseline before task | `00fe8af9` |
| Recovery checkpoint | **`2f652b55a17604f56ffd47e0e77a126536719890`** on `codex/living-gardens`; pinned by **`refs/recovery/20261218/astra-living-gardens-recovery`**; external pre-mutation record at `C:\Users\phcar\Dioramates-recovery\20261218-2200-pre-astra-recovery\` |
| Astra task commits preserved | `1eb2eecd`, `4304bfda`, `97f0bb96`, `64fab0cb` (then checkpoint `2f652b55`) |
| Recovery validation/evidence/tools/docs commit | **`f66f61c8bbbaca7287cbc1db95d4768f0f46c4b0`** — tests, tools, 19 recovery captures, 3 machine-readable reports, manifest, skill-use record, catalog/progress/known-issues/changelog/backlog |
| Independent read-only review follow-up | **`b0567b54f0a89a22f0bcef96c2034b5795e1e9d4`** — no blocker; fixed companion agent attribution, tightened discovery stack-order predicate, regenerated connected JSON/captures, corrected evidence figures; refreshed generated manifest SHA-256 `f7e53d4a379a2f2401dd89506220d4729c12aaa2af2d539cc82a8cdafa9fb238` is committed with docs follow-up |
| Docs follow-up | The local `main` tip after `b0567b54` — updates canonical registers/AGENTS/handoff and adds [Recovery and handoff](docs/production/living-gardens/RECOVERY_AND_HANDOFF.md); its hash is recorded in the final report |
| Final branch / integration | Local `main`, fast-forward from the verified task branch; temporary `codex/living-gardens` branch retired after ancestry confirmation. No merge/force-push/rebase of public history. |
| Habitats | **20 registered scene files = 7 pre-existing +13 new provisional Living gardens** (117 named tile placements). Separate economy/collection theme catalogue:18 themes, not the scene count. |
| Actual test count | **1,489 passed /1,489 in121 files** (`npm run check` exit0) = recovered1,472 tests after generated manifest fix +17 recovery integration tests. |
| Build / physics / catalogs | Build **exit0**; physics **16/16 PASS**; en-US and th-TH each **1,766/1,766 keys 100% ×27 catalogs**,0 unused/hardcoded. |
| Combined 36-tile validation | **4/4 groups pass**: each36 tiles (4×9), one nav component,0 composition issues,24/24 static +4/4 runtime cross-habitat routes, 60 seams/group elevation matched (0 height mismatches over4,480 non-water samples), built Electron0 renderer errors. |
| Runtime | 13 solo +4 connected Electron scenarios, errors[]; camera8/8; rotors2/2; discoveries16/16; cross-seam companion play4/4. Short bounded evidence on AMD Radeon860M, not soak/release sign-off. |
| Publishing manifest | 9,221 excluded files /4.60 GiB; SHA-256 `f7e53d4a379a2f2401dd89506220d4729c12aaa2af2d539cc82a8cdafa9fb238`; generated evidence7,109 files. |
| Remote push | **None.** No push/tag/publish/installer build/sign in this recovery. |
| Human visual approval | **Required and still pending** for all13 provisional designs, palettes/tree glazes, ornaments, gestures and Thai copy; `approved/` untouched. |

## Remaining warnings and backlog

- **BL-0061** — provisional per-tile density/open-space warnings in Ember Valley, Alien Lunar Garden, Clockwork Botanical Garden and Crystal Cavern (large focal hybrid trees on2 m tiles), two optional Ember anchor notices (`leaf-fall_0`, `snow-cap_0`), plus staged 36-tile cross-boundary crown/clearance warnings (G1 structure, G2 canopy overlap +structure). G3/G4 inherit solo warnings only. No nav disconnect; zero-direct-crossing seams are water banks or solid landmark footprints; legitimate collision boundaries retained. Human art decides whether to refine, not silent redesign.
- **BL-0062** — optional behavior POI tag gaps: `flower` missing in8 new +5 pre-existing habitats; `rest` missing in Clockwork/Crystal. Local `observe` discoveries and navigation still pass; current CLI does not print these behavior messages for extra scenes, recorded in static evidence.
- **BL-0063** — new gardens are standalone registered scenes; production `content/environment.json` world roster still lists only the four existing habitats. 36-tile runtime validation used disposable staged copies overriding only `world.slots`/`world.atmosphereFrom`; players cannot select these groups in a connected production world yet. Product decision deferred.
- **BL-0064** — human art/Thai review and full Low/Medium/High ×30/60 soak/matrix pending; evidence is short high-tier960×720 focused samples with occasional missed frames (G1 p95 33.3 ms; G4 p99 33.2 ms). Not release performance sign-off. Existing BL-0056..BL-0060 remain.

## Where to read / inspect

Start at [docs/production/living-gardens/README.md](docs/production/living-gardens/README.md) → [Implementation progress](docs/production/living-gardens/IMPLEMENTATION_PROGRESS.md), [Test evidence](docs/production/living-gardens/TEST_EVIDENCE.md), [Known issues](docs/production/living-gardens/KNOWN_ISSUES.md), [Recovery and handoff](docs/production/living-gardens/RECOVERY_AND_HANDOFF.md), [Changelog](docs/production/living-gardens/CHANGELOG.md), [Habitat catalog](docs/production/HABITAT_CATALOG.md), [Backlog](docs/production/BACKLOG.md), [Integration status](docs/consolidation/INTEGRATION-STATUS.md).

Preserved Astra previews: [gardens.jpg](reports/production/living-gardens/gardens.jpg) · [weather.jpg](reports/production/living-gardens/weather.jpg) · [companions.jpg](reports/production/living-gardens/companions.jpg) · [connected.jpg](reports/production/living-gardens/connected.jpg) · [runtime.json](reports/production/living-gardens/runtime.json). Fresh recovery previews/evidence: [reports/production/living-gardens/recovery/](reports/production/living-gardens/recovery/).

Reproduce: `npm run check` · `npm run build` · `npm run production:physics` · `npm run i18n:check` · `node tools/living-gardens/validate-static.ts` · `node tools/living-gardens/validate-runtime.mjs --phase=solo` · `node tools/living-gardens/validate-runtime.mjs --phase=connected` (runtime phases after build, using disposable staged profiles).

Pre-existing untracked tree GLBs/third-party reference PNGs were never modified, staged or committed; they remain untracked as before. No real player save/profile was used.

## Astra 6.3 original handoff (preserved verbatim)

> # Living gardens
>
> - **Completed** — 13 bilingual gardens, with an invitation bow and a slow nod. The shared renderer now applies tile-local flower, grass, tree and prop colors before weather and lighting.
> - **Reuse** — `src/render/props.ts`, `src/render/scatter.ts`, `src/render/terrainFinish.ts`, `src/render/visual.ts`, `src/world/world.ts`.
> - **Construction** — 13 of 13 scene files authored, including 117 named placements and five new landmarks. Corrected blocked routes, turned the windmill toward the player and varied planting after Electron previews. See `content/scenes/` and `content/materials.json`.
> - **Interactions** — Use two awake friends. Edit `content/creatures/curlet.behavior.json` under `living.company` and `living.discoveries`. Clips live in `content/creatures/curlet.anim.json`. Only a returned greeting can become play or shared rest.
> - **Engineering** — Controlled Electron timing and 16 garden tests pass. The full suite is being rerun after updating inventory counts and opt-in assertions.
> - **Acceptance** — distinct thumbnails, clear crossings, grounded props, readable expressions and restrained weather. Human art and Thai review pending.

*The original bullets above describe Astra's pre-recovery viewpoint (e.g., "full suite being rerun"); the finalized status and actual test count are recorded in the recovery sections above and linked evidence.*
