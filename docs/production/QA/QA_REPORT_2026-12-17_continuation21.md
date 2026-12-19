# QA Report — Continuation 21 (2026-12-17): Runtime/Studio reference-board bundle separation

Local `main` from `01b0b37d`; ADR 0053; lead orchestrator. Candidate remains **NotSigned / not approved / not release-qualified**. This slice improves distribution size and the runtime bundle boundary only; it is **not** an FPS/B01–B07/soak qualification.

## Implemented

- New Studio-only [referenceAssets.ts](../../../src/studio/collection/referenceAssets.ts) contains the two original eager reference-board URL globs previously inside `catalog.ts`. [referenceAssets.runtime.ts](../../../src/studio/collection/referenceAssets.runtime.ts) is its exact-shape empty frozen runtime counterpart.
- [vite.config.ts](../../../vite.config.ts) now uses a mode-aware config with a pre-resolver. Dev server (`command==='serve'`) and explicit `vite build --mode studio` resolve the real boards module for `catalog.ts`; plain `npm run build` (desktop/runtime/package) resolves the empty module. No source reference boards were deleted, edited, approved, or moved out of `assets/references/`.
- `package.json`: `build` remains the production runtime build; new `build:studio` (`vite build --mode studio --outDir dist-studio`) builds the authoring bundle with boards; new `bundle:verify` runs read-only `tools/verify-runtime-bundle.mjs`. `dist-studio/` is ignored generated output.
- New [runtimeBundleSeparation.test.ts](../../../tests/runtimeBundleSeparation.test.ts) guards the contract: real module exposes both non-empty board sets (32 total), runtime module exports empty frozen maps. Existing collection-library tests still use the real catalog through Vitest transforms.

## Measured bundle evidence

Read-only verifier `node tools/verify-runtime-bundle.mjs` → `reports/production/continuation21/runtime-bundle.json`, **passed=true**. It walks `dist/desktop.html` scripts/preloads and recursively follows emitted static JS imports; no build is triggered by the verifier.

| Measurement | C20 reviewed runtime | C21 separated runtime | Change |
|---|---:|---:|---:|
| Runtime `dist/` files | 253 | **221** | −32 |
| Runtime `dist/` bytes | 574,058,080 | **525,680,694** | **−48,377,386 B (−8.427%)** |
| Emitted flat Studio reference PNGs | 32 / 48,372,325 B | **0 / 0 B** | all board PNGs excluded |
| Runtime portable exe bytes | 500,429,407 | **461,490,618** | **−38,938,789 B (−7.781%)** |

- Runtime remaining groups: environment public assets 139 files / 453,119,446 B; creature public assets 72 files / 65,748,136 B; flat emitted JS/CSS/hero 8 files / 6,811,519 B; HTML entries 2 files / 1,593 B. Runtime dist aggregate SHA-256 **`953ccbda04ea3fbd8cc681659ccb5a11aea5bb2acaf347d4e19f28887dc835e2`**.
- Desktop module graph: `assets/desktop-DWWde_cv.js` (120,332 B) + `assets/performanceRuntime--Tk7A-IF.js` (5,833,405 B) only; desktop HTML starts these two scripts plus `assets/desktop-uifDBzH_.css`; it does **not** import the Studio chunk. The runtime build still emits `studio-Cj7X-V6B.js` (592,399 B) for existing tooling/key-file checks, but it is outside the desktop graph. Other flat JS: curlet hero helper 84 B, worldLayout 2,795 B. Shared Three/game JS and ~518 MB runtime public assets are not reduced by this slice.
- Explicit `npm run build:studio` compiled successfully (`exit 0`) into `dist-studio`: **253 files / 574,058,081 B**, including **32 emitted reference board PNGs / 48,372,325 B**. Studio authoring keeps full board assets; dev server resolves real module. The default runtime still emits a Studio chunk whose catalog is board-free, but desktop never loads it; the explicit Studio build uses the real board-bearing module.
- Typecheck exit0. Targeted `runtimeBundleSeparation` + `collection-library` **12/12 tests passed** (2 files). Full final gate result below.

## Runtime regression (real installed sandboxed runtime)

- `npm run install:local` rebuilt installed Program runtime with board-free dist (release/win-unpacked resources/app/dist = repo dist byte-identical 221 files / 525,680,694 B, digest `953ccbda…35e2`).
- Archived C21 regression evidence: [r14 startup](../../../reports/production/continuation21/startup-regression/e2e-startup.json) **passed=true, 40/40 checks**, real installed runtime sandbox flags, normal/trial/legacy save/second instance/bounds/invalid-profile scenarios, zero renderer errors; [r15 snapshot/media regression](../../../reports/production/continuation21/r15-regression/evidence.json) **passed=true, 11/11 checks, zero renderer errors**: real UI snapshot renderer URL21,179 chars → metadata-only save6,052 B + verified sidecar15,866 B sha`cfdb5b33…f50d8`; favourite persisted, relaunch hydrated identical hash/naturalWidth345/text; removal kept text and backup-referenced sidecar still existed, then next save rotated the backup away and GC removed the orphan, ending at zero generated files. Earlier C21 run (before final metadata-only reinstall) also passed11/11 with different capture bytes; C20 archived run separately demonstrated the same retention/GC sequence. Tests assert the safety invariant, not a fixed timing. C20 historical evidence at `reports/production/r15-snapshot-media/` and `startup-c19/` was restored unchanged after the reruns.
- Final installed runtime after metadata/test additions: fingerprint `ca45ab7b86ee1fb7a2635907db95491f1d11401a386d9a8ce915045785ab1b11`, `runtimeIsCurrent().current=true`, `packagedFreshness().ok=true`. The archived r14 (`at 2026-12-17T10:38:40.656Z`, 40/40) and r15 (`at 2026-12-17T10:39:34.218Z`, 11/11, zero errors) were rerun on this final installed runtime. Final rebuilt packaged dist matches repo dist 221 files / 525,680,694 B.

## Final C21 artifact and full gate

`release/Dioramates-0.1.0-mvp2-x64.exe` **461,490,618 bytes**, SHA-256 **`0ffd0414526adc19cd5bd0015c42e723e09848fd4494771dd7ea92c0fcd28e31`**, PE ProductName `Dioramates` v`0.1.0-mvp2`, **NotSigned**. Repo `dist/` = embedded `release/win-unpacked/resources/app/dist`: **221 files / 525,680,694 bytes**, aggregate digest **`953ccbda04ea3fbd8cc681659ccb5a11aea5bb2acaf347d4e19f28887dc835e2`**. Portable exe is **38,938,789 bytes smaller** than C20's reviewed 500,429,407 B; runtime `dist/` is **48,377,386 bytes smaller**.

- **Final gate:** `npm run check` **exit 0 — 94 files / 1,112 tests passed** (typecheck, validate, format, schemas, Bible, skills included); targeted `runtimeBundleSeparation` + `collection-library` **12/12 passed**; final `publishing/asset-manifest.json`: **7,216 excluded files / 4.09 GiB**, SHA-256 **`be28b15261cd639a1b2149dd1f2ceb3cb9039b9def0b0ff0c634126894f08093`**.

## Limits / remaining

- This addresses the runtime/reference-board separation slice only. Remaining objective: tree A/B and B01–B07 measured performance matrix, long soak, broader R00–R11 accessibility/V4 polish, packaged update/rollback/migration matrix, activation candidate/registry without real money, offline-memory broader verification, approved capacity/duplicate rules, optional snapshot retention UX, final Human art/balance/signing/release approvals. Candidate remains unsigned NotSigned; no public push.
- No content/economy values, approvals, saves, art, reference boards, or release channel changed. No FPS gain is claimed from removing unloaded PNG assets; runtime JS bundle remains 5.83 MB.
