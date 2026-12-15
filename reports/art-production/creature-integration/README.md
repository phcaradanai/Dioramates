# Creature integration · 44 human-approved native creatures

Nimbus joins Curlet, Pipkin, Puddlim and Cinderpuff. [Nimbus freeze](../nimbus-q4-approval-registry.json) · [Studio thumbnails](../../screenshots/creature-integration/studio-collection-44.png) · [Nebuloom playback](../../screenshots/creature-integration/studio-nebuloom-playing.png) · [200 seeded egg rolls](egg-hatch-sample.json)

Run node tools/evidence/check-cinderpuff.mjs --nimbus to verify eight ready cards, loaded GLBs and interactive playback. Nimbus takes the equal-weight slot previously occupied by provisional Noctule. The six eligible species keep equal odds. All 60 IDs remain valid for saves.

## Historical evidence through Cinderpuff
# Creature integration · 36 human-approved native creatures

Cinderpuff joins Curlet, Pipkin and Puddlim. The [Q4 freeze](../cinderpuff-q4-approval-registry.json) binds the human decision to the exact source and runtime SHA-256 hashes. [Eight Studio cards](../../screenshots/creature-integration/studio-collection-36.png) · [Solstice playback](../../screenshots/creature-integration/studio-solstice-playing.png) · [200 seeded egg rolls](egg-hatch-sample.json)

Run node tools/evidence/check-cinderpuff.mjs to check all eight loaded thumbnails and interactive playback. Both egg pools exclude Nimbus pending approval. Each eligible species now has a one-in-six chance. Existing saves retain all 60 variant bindings.

## Historical evidence through Puddlim

# Creature integration · 28 approved native creatures

Date: 2026-12-14. Scope: live runtime evidence for all **28 human-approved native variants** integrated in
`content/creatures/families.json` (Curlet `CUR-001…010`, Pipkin `PIP-001…009`, Puddlim `PUD-001…009`), the Studio
Collection Library, and the Creature Egg. Every frame comes from the actual runtime (`NativeVariantRig` runtime GLBs,
`puddlimOptics.ts` / `celestipOptics.ts` optical shaders, World/Library lighting). Nothing here alters approved `.blend`/`.glb`
sources or `approved/` snapshots.

## Evidence

| Gate | Evidence | Result |
|---|---|---|
| Runtime load: all 28 approved GLBs mount through `NativeVariantRig` on the Vite dev server (`0` page/console/HTTP errors) | `reports/tmp/creature-integration/capture.log`, `render-meta.json` (`approvedCount: 28`, `browserErrors: []`) | PASS |
| Contact sheet at desktop gameplay scale (`1.40 m` view, `≈0.5 cm/px`) and `2×` inspection (`0.70 m`), orthographic, grounded at `y = 0`, `0.25 m` grid | `reports/screenshots/creature-integration/contact-sheet-28.png` (`1900×5292`) | PASS |
| Celestip `PIP-009` + Puddlim Hero (`PUD-009` Pearlescent R03 & `PUD-007` Jellydrop R02) runtime material parity close-ups | `celestip-*.png`, `pearlescent-front-3q.png`, `pearlescent-side.png`, `jellydrop-front-3q.png`, `jellydrop-side.png` | PASS |
| Desktop runtime page (`desktop.html`) spawning Curlet (`CUR-003`), Pipkin (`PIP-005`), and both hero Puddlims (`PUD-009`, `PUD-007`), all confirmed `approval: "approved"` | `desktop-curlet-pipkin-puddlim.png` (`1400×1000`, `120 +69/min` dew HUD) | PASS |
| Studio Collection Library live view (`index.html`) showing `60` Creatures (`40` Ready inventory items including all `28` approved native creatures) with WebGL2 thumbnails | `studio-collection-28.png` | PASS |
| Creature Egg `200` seeded rolls (`meadow_egg`): `approvedSetSize: 28`, `approvalViolations: 0`; `curlet`, `pipkin`, and `puddlim` roll strictly approved IDs | `egg-hatch-sample.json` (`nativeHatchesAreApprovedWhereFamilyHasApprovals: true`, `approvedCurletPipkinPuddlim: true`) | PASS |
| Puddlim Q4 freeze & shader unit suite + collection/economy/native integration suites | `tests/puddlimOptics.test.ts`, `tests/nativeVariants.test.ts`, `tests/collection-library.test.ts`, `tests/economy.test.ts`, `tests/player.test.ts` (`66 / 66` tests pass) | PASS |

Commands run:
- `python tools/assets/stage_60_runtime_variants.py` (`Staged 60 runtime GLBs (28 approved, 32 provisional).`)
- `npx tsx tools/evidence/egg-hatch-sample.ts`
- `node tools/evidence/capture-creatures.mjs --base http://127.0.0.1:5175`

## Honest Observed Limits

- On dark neutral inspection backdrops (`#272a31`), `PUD-007` Jellydrop's refractive outer water halo (`transmission: 0.80`) picks up dark transmitted edge tint (`jellydrop-front-3q.png` / `jellydrop-side.png`), whereas light sky/grass/cream backgrounds keep it bright and airy.
- In `desktop-curlet-pipkin-puddlim.png` (`1400×1000`), `PUD-007` grazes behind grass near the cherry tree trunk while `CUR-003` and `PUD-009` sit partially near the pond-side bushes; all four `approval: "approved"` states were verified directly from `window.pb.world.agents`.
- Previously noted `PIP-009` profile ink silhouette and `PIP-003` metric scale observations remain unchanged.

### Noctule Q4

The human-approved R01 sources at ef2b530 are frozen with matching runtime hashes. Studio loaded all eight cards and played Nyxora in the interactive inspector. Both eggs contain the six approved families at equal family weights and retain their original rarity weights. Noctule occupies the prior Grubbin slot. Existing Grubbin saves and R2 lookup IDs are preserved. The 200-roll sample yielded 52 eligible IDs and zero provisional hatches.

- [Noctule freeze and Final Polish](../noctule-q4-approval-registry.json)
- [Studio cards](../../screenshots/creature-integration/studio-collection-52.png) and [Nyxora preview](../../screenshots/creature-integration/studio-nyxora-playing.png)
