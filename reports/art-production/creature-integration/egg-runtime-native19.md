# Creature Egg → native variant runtime (19 approved)

Slice: `EggRuntimeNative19`. Scope: `src/core/{economy,families,validate}.ts`, `tools/validate.ts`,
`src/world/{player,world,agent}.ts`, `tests/{economy,nativeVariants,player}.test.ts`. No GLB, material or content
probability was changed; `content/economy.json` was not edited.

## Decision recorded (conservative reading)

- Variant pool = `variantPool(c, species)` → `content/creatures/families.json` `families.<species>.variants` when the
  family has native variants; legacy `creature.variants` only for a species without a registry entry
  (`src/core/families.ts:60`). This is the single source: 10 Curlet + 9 Pipkin approved entries are exactly the
  registry entries.
- Eligibility for eggs and colour rolls = `approval === 'approved'`
  (`approvedVariantFilter`, `src/core/families.ts:76`), passed into the existing `rollColor` same-rarity uniform pick
  (`src/core/economy.ts:466`). Rarity weights, costs and duplicate rules untouched.
- Species with no approved variant (puddlim, cinderpuff, nimbus, noctule, grubbin): `approvedVariantFilter` returns
  `undefined`, so the whole pool keeps rolling exactly as before; no save shape or roster behaviour changed.
- Provisional variants therefore never hatch from a Creature Egg, but remain registered, validatable and renderable
  for the Studio collection and for any save that already owns one.

## Egg → variant → agent trace

1. `src/world/player.ts:415` `rollEgg(c.economy, egg.eggId, rng)` → `{species, rarity}` from the species-level egg pool
   (`src/core/economy.ts:453`).
2. `src/world/player.ts:420` `variantPool(c, rolled.species)` reads `families.json` (single source);
   `src/world/player.ts:421` `rollColor(variants, rolled.rarity, rng, approvedVariantFilter(variants))` picks an
   approved variant of that rarity (`src/core/economy.ts:466`).
3. Hatched `SavedCreature.variant` is the native id (e.g. `CUR-010`, `PIP-009`); rarity is stored from the registry
   entry (`src/world/player.ts:428`). Save → `parseSave` preserves the variant string
   (`src/core/economy.ts:307`), and `variantRarity` resolves native first, legacy colour second, else `common`
   (`src/core/families.ts:66`).
4. Desktop spawn: `PocketWorld.rebuildCreatures` (`src/world/world.ts:689`) uses the saved roster and calls
   `createCreatureRig(..., cr.variant)` (`src/world/world.ts:734`); `NativeVariantRig` is chosen when the registry
   has that id (`src/render/creatureFactory.ts:23`). The live variant swap `setCreatureVariant` does the same
   (`src/world/world.ts:803`).
5. Collision capsule: the `CreatureAgent` constructor builds `motion = familyMotion(content, species)`
   (`src/world/agent.ts:193`) whose `radius`/`height` are the family collider (`src/core/families.ts:42-43`), and
   passes it to `physical.createCharacter` at `src/world/agent.ts:200` (covered by the test's
   `agent.physical.config.radius/height` assertions).

## Validation added

- Pure (`src/core/validate.ts:238-270`): unique variant ids across all families; `id === key`; rarity in
  `economy.rarities`; runtime/source paths under the family directory; approved counts curlet=10, pipkin=9; PIP-009
  `materialPreset === 'aurora_opal_gem'`; egg pools must have a hatchable variant per weighted rarity after the
  approved filter.
- CLI (`tools/validate.ts:52-131`): `public/<glb>` and `sourceGlb` existence; `materialPreset` resolves through
  `assets/creature/materials/a02-material-library.json` to a `content/materials.json` finish or a renderer recipe
  (`MeshPhysicalMaterial` hand-off); PIP-009 is the frozen human-approved sha256 from the Pipkin approval registry
  and its crystal meshes carry `COLOR_1` for `applyOpal`.

## Commands run

| Command | Exit | Result |
|---|---|---|
| `npm run typecheck` | 0 | clean (`/tmp/tc3.log`) |
| `node tools/validate.ts` | 0 | `0 errors, 34 warnings`; `nativeVariants=60 nativeApproved=19 variantAssets=60 variantPresets=60` |
| `npx vitest run tests/economy.test.ts tests/nativeVariants.test.ts tests/player.test.ts tests/player.flow.test.ts tests/content.test.ts` | 0 | 5 files, 64 tests passed |

## Test names

`tests/economy.test.ts`
- `Creature Egg native variant pool > single-sources the registry and filters it to the human-approved set`
- `... > reaches every approved variant at its registry rarity under the shipped weights`
- `... > keeps a family with no approved variant on its existing provisional pool`
- `... > resolves native and legacy variant rarities, and falls back for an unknown id`
- `save compatibility > migrates a v2 save with legacy colour, native and unknown variant ids without losing anything`

`tests/nativeVariants.test.ts`
- `approved native variants in the Creature Egg -> desktop spawn path > is exactly the 10 Curlet + 9 Pipkin human-approved set`
- `... > spawns each of the 19 through CreatureAgent with the family clips, height cap and collider radius`
- `... > keeps each variant id through a save round trip and falls back for legacy/unknown ids`
- `... > binds PIP-009 to the celestip opal optics (preset + COLOR_1 pigment)`
- existing 60-GLB load/pose and legacy-v3-save tests still pass; `tests/player.test.ts` hatch loop now also asserts a
  hatched variant is `approved` wherever its family has approvals.

## Acceptance criteria

- PASS — egg pool single-sourced from `families.json`; approved-only eligibility; 19 rollable at registry rarity under
  unchanged weights (deterministic seed sweep in the two economy tests).
- PASS — old v2 save (legacy `peach`/`sprout`, native `CUR-001`, `PIP-009`, incubator, tiles, object variants,
  settings) migrates with every creature and inventory item intact; unknown/legacy ids fall back safely in the rig.
- PASS — registry + asset + preset + approved-count + PIP-009 celestip validation (CLI `0 errors`).
- PASS — all 19 spawn as `CreatureAgent` with family idle/walk/turn/hop clips, height ≤ 1.0 m, capsule radius/height
  from the family collider, and save/load keeps the variant id.
- NOT VERIFIED — browser-rendered visual capture of the 19 on the desktop canvas: not run in this slice (run budget);
  no screenshot artifact exists under this path. The headless GLB loads pose/bounds-check all 60; visual review
  should go to `visual-qa-reviewer` against the desktop Studio/DEV window.
