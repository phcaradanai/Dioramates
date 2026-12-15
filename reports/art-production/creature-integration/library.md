# Creature integration · Collection Library

Date: 2026-12-14
Scope: Studio Collection Library native-creature consolidation (Curlet + Pipkin approved set plus the
remaining native variants). No GLB, material, `approved/` or `assets/creature/` source was modified.
Approval remains a human action; nothing here is an approval.

## Commands and exit codes

| Command | Exit | Result |
|---|---:|---|
| `npx vitest run tests/collection-library.test.ts` | 0 | 11 tests passed |
| `npx tsc --noEmit` | 0 | no diagnostics |
| `npx vite --port 5175 --strictPort` | — | Studio served at `http://127.0.0.1:5175/` for browser evidence |

## Browser evidence (Studio, real runtime GLBs)

Library opened from the workspace rail, category `Creatures`, Family `curlet`, Production status
`Approved (Ready)`.

- `reports/screenshots/creature-integration/library-approved-curlet.png` — family filter and
  `Approved (Ready)` selected; **10 Curlet cards** (CUR-001…CUR-010).
- `reports/screenshots/creature-integration/library-thumbnails.png` — card grid after scrolling; six
  visible thumbnails finished loading from the actual runtime GLBs. Remaining cards stay
  `Waiting for view` until they enter the viewport; this is the existing lazy `IntersectionObserver`
  thumbnail queue, not a fallback image.
- `reports/screenshots/creature-integration/library-inspector.png` — Amberhorn (CUR-008) inspector:
  runtime GLB `assets/creature/variants/curlet/CUR-008.runtime.glb`, parametric orbit/zoom, variant and
  clip selectors (`idle / turn`), native palette, anatomical features, material definition, reference
  image, revision `q4 · 3a9a6bc` and approval registry path.
- `reports/screenshots/creature-integration/library-compare.png` — `Compare Curlet variants` opened a
  four-pane comparison containing Original Curlet, Beanlet, Berrybud and Cloverkin, all loaded from
  their runtime GLBs.

All four files are real PNGs (1706 × 960, device scale 1.25).

## Catalog contract

- `buildCatalog` now derives one `creatures` entry per `content.families.families.<family>.variants.<ID>`
  directly from `content/creatures/families.json`: 60 variants, 19 `Ready` (approved) and 41
  `Provisional`.
- Each entry carries stable key/id (`creature:<ID>`), registry label, family and body form, rarity,
  palette and anatomical features from the matching appearance recipe (source enrichment only; it does
  not add rows), approval status, registry commit revision, approval-registry path for approved Curlet
  and Pipkin variants, runtime GLB path, material preset definition, reference image, animation clips
  from the family preview map, and `preview: { kind: 'variant', family, variant }`.
- Legacy base-Curlet and `creature:curlet:<coat>` bindings are removed from the catalog binding; their
  files and skins remain untouched. Skins and Style Capsule stay separate.
- Coverage now reports `Creature variants 60/60` with `19 human-approved · 41 provisional`.

## Acceptance

| Criterion | Result |
|---|---|
| Curlet approved count is exactly 10 | PASS — browser filter showed 10 cards; test asserts 10 |
| Pipkin approved count is exactly 9 | PASS — test asserts 9 |
| 19 approved overall | PASS — test asserts 19 Ready / 41 Provisional |
| Zero duplicate creature IDs | PASS — test asserts unique `id` and `key` sets |
| Every runtime GLB exists | PASS — test stats `public/<registry glb>` for all 60 |
| Material references resolve | PASS — every `materials` entry resolves in `a02-material-library.json`; preset definition is attached |
| Family filter, thumbnails, inspector, compare | PASS — screenshots listed above |
| `npx vitest run tests/collection-library.test.ts` | PASS — exit 0, 11 tests |
| `npx tsc --noEmit` | PASS — exit 0, no diagnostics |

Thumbnail queues are intentionally lazy: only cards in view request a render, and rendered data URLs
are cached by `preview.ts`. Scrolling the 10-card approved Curlet grid loaded six thumbnails in the
capture above.
