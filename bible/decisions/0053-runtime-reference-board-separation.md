# ADR 0053: Keep Studio reference-board images out of the desktop runtime build

Status: Accepted (engineering bundle separation; no art/wording/balance approval implied; candidate unsigned)
Date: 2026-12-17

## Context

Studio's collection library displays many original third-party mood/reference PNGs (tree boards and creature catalog sheets) stored under `assets/references/`. `src/studio/collection/catalog.ts` imported them with two eager `import.meta.glob(..., { eager: true, query: '?url' })` maps. The default `vite build` used for the Electron runtime emitted those source-study boards into `dist/assets/` even though the desktop page never imported the Studio catalog or displayed a reference board. C20's reviewed runtime dist carried 253 files / 574,058,080 bytes, of which 32 flat Studio reference PNGs accounted for 48,372,325 bytes. They also bloated the unpacked/portable package and made the bundle harder to audit.

## Decision

- Extract the two globs into `src/studio/collection/referenceAssets.ts` (real Studio boards). Its exact-shape runtime counterpart `referenceAssets.runtime.ts` exports empty frozen maps. Both are Studio-only modules; the desktop runtime never imports `catalog.ts` or `referenceAssets.ts`.
- `vite.config.ts` is now a mode-aware `defineConfig(({command, mode}) => …)`. For `vite`/dev server (`command === 'serve'`) and explicit `vite build --mode studio`, a pre-resolver maps `./referenceAssets.ts` from `catalog.ts` to the real boards module. For the default plain `vite build`, it maps that import to the empty runtime module. TypeScript still checks the real source contract; no `any` or conditional glob at call sites.
- Default `npm run build`, desktop/install/packaging scripts and Electron Builder `files: [dist/**]` therefore build and ship a reference-board-free runtime. Source reference PNGs stay untouched under `assets/references/` and remain available to the dev Studio (`npm run dev` / `npm run studio`) and the explicit `npm run build:studio` authoring build (`dist-studio/`, ignored generated output). The built default `dist/` still contains the Studio JS chunk for existing tooling/key-file checks, but the desktop HTML module graph imports only `desktop-*.js` and the shared `performanceRuntime-*.js`; it does not load Studio code or any reference PNG.
- Add read-only `tools/verify-runtime-bundle.mjs` (`npm run bundle:verify`) to audit existing builds: desktop HTML → recursive JS module graph, flat emitted image count, file counts/bytes/groups/hashes. It fails if the runtime emits flat images, enters a Studio entry, or if the explicit Studio build loses its board set.

## Measured consequences (C21, same source generation)

- Runtime dist: **253 files / 574,058,080 B → 221 files / 525,680,694 B**, saving **32 files / 48,377,386 B (~8.427% of prior dist bytes including JS/hash changes)**. Flat emitted reference images: **32 / 48,372,325 B → 0**. Runtime public assets remain (139 environment files 453,119,446 B; 72 creature files 65,748,136 B; flat emitted JS/CSS/hero 8 files 6,811,519 B; 2 HTML entries 1,593 B). Runtime dist aggregate SHA-256 `953ccbda04ea3fbd8cc681659ccb5a11aea5bb2acaf347d4e19f28887dc835e2`.
- Desktop graph verified: `assets/desktop-DWWde_cv.js` (120,332 B) + `assets/performanceRuntime--Tk7A-IF.js` (5,833,405 B) only; studio chunk not imported. JS changes are incidental aliasing/import changes (~5 KiB smaller Studio chunk); Three.js/game runtime code is not reduced by this slice.
- Explicit `npm run build:studio` compiled successfully into `dist-studio`: **253 files / 574,058,081 B**, including **32 emitted board PNGs / 48,372,325 B**, so authoring boards remain buildable and were not deleted or approved. Dev Studio continues to use the real module.
- Final installed runtime rebuilt with source fingerprint `ca45ab7b86ee1fb7a2635907db95491f1d11401a386d9a8ce915045785ab1b11`; `runtimeIsCurrent().current=true`, `packagedFreshness().ok=true`; packaged/repo dist byte-identical. Real installed normal-ACL sandbox runtime regression evidence on that final runtime: r14 **40/40**, r15 **11/11**, zero renderer errors (archived under `reports/production/continuation21/`).

## Limits

- This is a distribution-size and bundle-boundary improvement, not an FPS/B01–B07/soak qualification or a reduction of the ~518 MB local runtime assets or 5.83 MB shared JS. No game content, prices, approvals, saves or art were modified. The explicit Studio build is a bundle-authoring convenience; canonical Studio authoring still uses the dev server and API. Physical Windows packaging/launch evidence is recorded in QA continuation21.
