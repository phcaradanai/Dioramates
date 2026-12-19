# QA — Continuation 04 (2026-12-17)

Verdict: **V4 comfort/accessibility polish landed and verified in real Electron; a fresh local unsigned Dioramates portable now embeds byte-identical final repo dist and passed bounded real launch.** Still unsigned/local and **NOT release-qualified**; complete gacha/progression, performance and Human approvals remain open.

## Changes measured

- Settings Graphics at460×430: default view now keeps the actual **Adaptive Graphics On/Off** buttons in view; previously only the Adaptive heading appeared before the fold. Measured buttons bottom365.8px inside sheet bottom370px within viewport430. Preset prose hidden only on short windows;640×600 still shows it. Frame rate/Window/Why folds intact.
- Settings at260×240: minimum-window-only density rules keep all four Performance presets (Eco/Balanced/Beautiful/Performance) on a visible row beside status and tabs; rightmost button220.4px inside sheet right252px, bottom≤180px viewport. At340×320 all four also fit; no layout regression found in Shop260/340/Habitat/Collection.
- Larger primary controls at desktop widths≥380px: measured Settings tabs34px high, all presets34px, five dock targets34px; Shop purchase/primary pill buttons34px CSS minimum, Habitat group summaries42px. These are improvements over the prior compact ~27–32px targets with unchanged first-view content. **Not yet the aspirational40–44px target**; below380px compact targets remain25–32px by design.
- Window tab uses friendly product signature `Dioramates · cozy desktop garden` instead of exposing internal save-schema number4. Build/package version metadata unchanged.
- Prior reward cue remains live: real Shop purchase verified class `is-spend`/`data-balance-cue=spend`; sparkle CSS hooks are reduced-motion safe and inert on currently locked paid capsule rewards.

## Final gates on committed candidate

- `npm run check` exit0 **75 test files / 887 tests passed**; typecheck exit0; validation0 errors/37 pre-existing warnings; format/schemas/Bible/skills gates unchanged. No test weakened; only runtime evidence assertions expanded.
- `npm run build` refresh by release tool exit0; final `dist/` aggregate SHA-256 **`bb46392404afbf64c2b1b786a2795394337ebe3ff134c0c655e7faef9755dccd`** (253 files,573,928,348 bytes) per release tool digest method.
- Real Electron final built runtime `node tools/evidence/r07b-experience.mjs`: **exit0, 27/27 checks,22 captures,0 console/page errors**. Refreshed experience-evidence.json and all22 captures under reports/production/r07b-experience/. See VISUAL_REVIEW/2026-12-17_acceptance_comfort_candidate.md.
- `npm run production:smoke` **exit0, physics16/16**. `npm run assets:verify` **exit0, required1764/1764 valid, optional5345/5345 present**. Refreshed [publishing/asset-manifest.json](../../publishing/asset-manifest.json): **7,109 excluded files/4.08GiB**, generated-evidence5,036, SHA-256 `fea1d2e754324c980d90eb1a881fdfc9d2b366d9fe2ff70491c65954264b7dc0`.

## Exact final local portable — supersedes earlier provenance-caveat candidate

- **Artifact:** release/Dioramates-0.1.0-mvp2-x64.exe — **500,392,394 bytes**, mtime2026-12-17 01:02:05 +07, **SHA-256 `ca9a87ea413a592716b71ce0047f9c6df7258cafa05a23a828c66052c5d29acf`**. Local gitignored output. Earlier e3ffc1b8…63d8 candidate was replaced by this final-source build.
- Built by `node tools/release/local-portable.mjs`, exit0; installed electron-builder26.18.0 portablex64 publish-never; builder280.93s; fresh dist hash recorded before packaging, distUnchanged=true. Tool output: `fresh=true`.
- Independent post-package content comparison [final-repackage-match.json](../../reports/production/release/final-repackage-match.json): final repo dist and embedded `release/win-unpacked/resources/app/dist` both **253 files,573,928,348 bytes**, same aggregate **bb463924…dccd**, **0 mismatches, exactMatch=true**. This artifact embeds the final continuation04 code incl Settings comfort polish, dew-pill cue and BL-0015/BL-0013 fixes.
- Real packaged verification `node tools/release/verify-portable.mjs --seconds=2 --timeout-ms=300000 --raw-copy=reports/production/release/selftest-portable-raw.json`: **exit0, pass=true,21/21 assertions true**. Launch through NSIS extraction exit0, no timeout, elapsed64.49s. Raw report packaged=true, runtime packagedElectron45.7.0, isolated Low-integrity temp profile; medium active **60 fps**, frame mean3.21ms,p50 3.1ms,**p95 4.55ms**,p99 5ms,max5ms, GPU timer5.214ms, calls180, triangles3,292,978, heap104.4MB, worldTime48.9549s, real screenshot captured. Reports/production/release/{portable-verification.json,selftest-portable-raw.json,portable-desktop-medium-clear.png} refreshed for final artifact.
- PE: portable ProductName Dioramates, version0.1.0-mvp2, NotSigned. Unpacked exe ProductName/FileDescription Dioramates, FileVersion0.1.0-mvp2, LegalCopyright©2026 Dioramates, **NotSigned**, unpacked CompanyName still electron-builder defaultGitHub,Inc. Embedded app package name still pocket-biomes/version0.1.0-mvp2/productNamenull; BL-0019 partial. Default Electron icon/company/author remain open.
- Real player profile hashes after verification still save.json2d00d9d7…84a6f and settings.json98148d87…07369 matching known pre-round values; no stray packaged/electron processes. Evidence supports one fresh-profile bounded launch only: not soak/full progression/art approval/signing/update qualification. No public publish.

## Agents / scope

Root alone implemented CSS/index version/r07b evidence/docs and ran packaging/verification; no subagents spawned this round. Reused installed release tools, existing local assets/test harness only. No art/assets/content/economy values/approvals/saves touched. No new skills registered/executed; no third-party install.
