# Dioramates — local portable Windows candidate (continuation 03, 2026-12-16 UTC / 2026-12-17 +07)

**Bottom line:** a fresh, playable, **unsigned local** portable executable was produced at
`release/Dioramates-0.1.0-mvp2-x64.exe` and passed one bounded real packaged selftest. It is **not signed, not published,
not committed and not release-qualified**. One provenance caveat is material: the executable embeds the `dist/`
snapshot built at **17:31:58 UTC**, while a concurrent rebuild replaced repository `dist/` at **17:33:31 UTC** during
portable compression. The artifact matches snapshot A, not the newer repository `dist/` (see §5).

| Item | Observed result |
|---|---|
| Local artifact | `C:\Users\phcar\Projects\performance-idle\Dioramates\release\Dioramates-0.1.0-mvp2-x64.exe` (gitignored) |
| Size / mtime (UTC) | **500,392,139 bytes**, `2026-12-16T17:35:55.895Z` |
| SHA-256 | **`e3ffc1b80362d518eccc6716560e79075672e0ace00a376de5e8753b047163d8`** |
| Packaging | `node node_modules/electron-builder/out/cli/cli.js --win portable --x64 --publish never`, exit **0**, 227.83 s |
| PE identity | portable stub ProductName `Dioramates`, ProductVersion/FileVersion `0.1.0-mvp2`; unpacked exe ProductName/FileDescription `Dioramates`, NotSigned |
| Bounded real launch | packaged exe exit **0**, 54.13 s incl. NSIS extraction, no timeout; raw report `machine.packaged=true`, `runtime='packaged Electron'`, Electron 45.7.0 |
| Selftest row | `medium` / `active` / `clear`, 2 s: **59.95 fps**, frameMs 2.26, P95 3.4 ms, GPU timer 5.624 ms, calls 180, triangles 3,293,044, heap 107.3 MB |
| Profile safety | fresh Low-integrity temp `PB_USER_DATA`; real `%APPDATA%\pocket-biomes\{save,settings}.json` SHA-256/mtime unchanged |
| Gates run by this workstream | `npm run typecheck` exit 0; `tests/repoPublishing.test.ts` **10/10** pass; release tool syntax checks exit 0 |

## 1. Changes made (disjoint write scope)

Only packaging metadata in [`package.json`](../../../package.json) was edited, plus a minimal [`.gitignore`](../../../.gitignore)
exception and new files under [`tools/release/`](../../../tools/release/) and `reports/production/release/`. The existing
unanchored `release/` ignore rule also matched the new `tools/release/` and `reports/production/release/` directories
(confirmed with `git check-ignore`). Two negation lines (`!/tools/release/`, `!/reports/production/release/`) were added so
the requested tooling/evidence are trackable; the root generated `release/` output and the exe remain ignored. No direct edits were made to `src/`,
`content/`, `electron/*.cjs`, `dist/`, existing tests, registers, schema or publisher policy. No commit, stage, push,
publish, tag or `npm install` was performed. `npm run build` wrote `dist/` as requested; the later 17:33:31 UTC rebuild
of `dist/` was concurrent work outside this workstream.

| `package.json` field | Before | After |
|---|---|---|
| `description` | Pocket Biomes long preview description | `Dioramates: a cozy living diorama for the desktop.` |
| `build.productName` | `Pocket Biomes` | `Dioramates` |
| `build.win.artifactName` | `PocketBiomes-${version}-${arch}.exe` | `Dioramates-${version}-${arch}.exe` |

Deliberately unchanged: npm `name: pocket-biomes` (legacy package identity used by scripts/policy), `version: 0.1.0-mvp2`,
`build.appId: com.dioramates.pocketbiomes`, `build.win.target: [portable]`, output `release`, `asar: false`, files and
extraResources. The artifact still carries `mvp2` in its filename and version metadata by design.

New tooling:
- [`tools/release/local-portable.mjs`](../../../tools/release/local-portable.mjs) — reproducible one-command local build/package
  with dist-invariance and freshness checks. **Added and syntax-checked (`node --check` exit 0); not executed end-to-end in
  this run**, because the builder was already running when it was authored. The actual run used the equivalent direct
  commands below. Future runs should use it.
- [`tools/release/verify-portable.mjs`](../../../tools/release/verify-portable.mjs) — actually executed for inspection and
  full bounded packaged launch; wrote `portable-verification.json` (pass=true, all 21 assertions true) and copied the raw
  packaged report.
- [`tools/release/README.md`](../../../tools/release/README.md) — usage, exit criteria, safety limits.

## 2. Fresh build and packaging evidence

### 2.1 `npm run build` immediately before packaging

- Started `2026-12-16T17:31:57.430Z`, finished `17:31:58.854Z`, **exit 0**, 1.41 s wall (Vite reported built in 747 ms).
  Only the pre-existing large-chunk advisory (>1500 kB after minification) was emitted. Log: `reports/tmp/release/build.log`.
- `dist/` after this build: **253 files, 573,922,551 bytes**, canonical aggregate SHA-256
  **`57c79e3544ed9eddfecd2dc55c7f5d3ea7e296ba3743b3be4d5e9ce1a0e81e67`**.
  Method: SHA-256 over sorted lines `rel\0bytes\0sha256\n` for every file under `dist/` (same method as the verification
  tool). Per-file rows are preserved in `reports/tmp/release/dist-after-build.json` (ignored).
- Key emitted bundles included `assets/desktop-C-DMtyIT.js` (69,512 B), `assets/performanceRuntime-BwENMIGk.js`
  (5,767,922 B), `assets/studio-WY02TJJD.js` (597,445 B), `assets/worldLayout-CXMoy60H.js`, `desktop.html`, `index.html`.

### 2.2 electron-builder (installed local toolchain)

- Command: `node node_modules/electron-builder/out/cli/cli.js --win portable --x64 --publish never`, run from the repo root
  with `ELECTRON_RUN_AS_NODE` removed from the environment. Started `17:32:08.170Z`, finished `17:35:56.008Z`, **exit 0**,
  **227.83 s**. Builder version 26.18.0, Electron 45.7.0, arch x64. Log: `reports/tmp/release/electron-builder.log`.
- No install or download command was issued by this workstream and no new package/tool was added. The builder log
  includes its progress line `downloaded label=electron progress=100%` followed by extraction into `release/win-unpacked`;
  the pre-existing `%LOCALAPPDATA%\electron\Cache\...\electron-v45.7.0-win32-x64.zip` (158,514,720 B, mtime 2026-12-11)
  was present and unchanged. Its `@electron/rebuild` native-dependency step reported completed; no network failure occurred.
- Builder notices preserved honestly: `author is missed in package.json`; asar disabled (existing config, flagged as not
  recommended); **default Electron icon is used (no application icon set)**; **no code-signing certificate configured, signing
  skipped** for `release/win-unpacked/Dioramates.exe`, the staging `elevate.exe`, and the portable exe.
- Outputs: new `release/Dioramates-0.1.0-mvp2-x64.exe` (500,392,139 B) and refreshed `release/win-unpacked/` containing
  `Dioramates.exe` (250,777,088 B) plus resources. Older `release/PocketBiomes-0.1.0-mvp1-x64.exe` and
  `release/PocketBiomes-0.1.0-mvp2-x64.exe` were left in place; `win-unpacked/Pocket Biomes.exe` from the old tree is gone.

### 2.3 Artifact hash

Independently computed by `verify-portable.mjs` from the portable exe and confirmed by the lead:

```
release/Dioramates-0.1.0-mvp2-x64.exe
bytes   500392139
sha256  e3ffc1b80362d518eccc6716560e79075672e0ace00a376de5e8753b047163d8
```

The executable is gitignored under `release/` and is not a commit/publish artifact.

## 3. PE version/product metadata and embedded package

Read with Windows `Get-Item.VersionInfo` / `Get-AuthenticodeSignature`; full JSON in `portable-verification.json`.

| Field | Portable exe (NSIS stub) | `release/win-unpacked/Dioramates.exe` |
|---|---|---|
| FileDescription | `Dioramates: a cozy living diorama for the desktop.` | `Dioramates` |
| ProductName | `Dioramates` | `Dioramates` |
| ProductVersion | `0.1.0-mvp2` | `0.1.0.0` |
| FileVersion | `0.1.0-mvp2` | `0.1.0-mvp2` |
| InternalName | *(empty)* | `Dioramates` |
| CompanyName | *(empty)* | `GitHub, Inc.` (builder/Electron default, not a configured publisher) |
| LegalCopyright | `Copyright © 2026 Dioramates` | `Copyright © 2026 Dioramates` |
| OriginalFilename | *(empty)* | *(empty)* |
| Authenticode | **NotSigned**, signer null | **NotSigned**, signer null |

Embedded `release/win-unpacked/resources/app/package.json`: `name: pocket-biomes`, `version: 0.1.0-mvp2`,
`description: Dioramates: a cozy living diorama for the desktop.`, `productName: null`, `main: electron/main.cjs`.
Resources present: `resources/app/` 1,756 files / 606,592,953 B (electron main/preload/save-store, dist desktop/index and
assets, production node_modules); extraResources `resources/content/` 23 files / 887,781 B. These facts prove the portable
payload is complete enough to start as a packaged app; the launch below proves it actually did.

## 4. Bounded real packaged launch — what was actually executed

Command (normal-integrity Node harness, foreground, ~54 s):

```powershell
node tools/release/verify-portable.mjs --seconds=2 --timeout-ms=300000 `
  --raw-copy=reports/production/release/selftest-portable-raw.json
# exit 0; evidence pass=true; 21/21 assertions true
```

- The **portable exe itself** was spawned with `--no-sandbox --selftest=2 --tiers=medium --phases=active --weather=clear
  --out=<temp-stage>\raw\selftest.json --shots=<temp-stage>\shots`. NSIS extracted the payload and ran it. `--no-sandbox` is
  the documented workaround for this Windows session; it is not a player recommendation.
- Fresh stage `%TEMP%\pb-release-verify-pzWozO` was created and labeled Low integrity (`icacls ... (OI)(CI)Low /T /Q`);
  `PB_USER_DATA` pointed to its `profile` subfolder; `ELECTRON_RUN_AS_NODE` and `PB_IPC_DEBUG` were removed from the child
  environment. Write targets (profile, raw report, screenshot) stayed in that temp stage; nothing used the real save.
- Result: **exitCode 0**, signal null, **not timed out**, elapsed **54.13 s** including extraction. Process stdout/stderr were
  empty (GUI subsystem); the real app's raw report file is the evidence. Copy:
  [`selftest-portable-raw.json`](selftest-portable-raw.json) (17,034 B); log `reports/tmp/release/verify-portable.log`.
- Raw report `kind=perf-desktop`, `at=2026-12-16T17:38:53.038Z`, `secondsPerTier=2`, `weather=clear`;
  `machine = { platform: win32, arch: x64, release: 10.0.26300, cpus: 16, cpuModel: 'AMD Ryzen AI 7 350 w/ Radeon 860M',
  totalMemGB: 31.1, electron: 45.7.0, chrome: 156.0.8078.129, node: 24.23.0, packaged: true,
  runtime: 'packaged Electron', userData: <the temp stage profile> }`; window 460×430; firstFrameMs 4232.
- Single row (`results[0]`): tier `medium`, phase `active`, **fps 59.95**, frameMs 2.26, frameP50 2.2 ms, P95 3.4 ms,
  P99 3.7 ms, frameMax 3.9 ms, gpuMs 5.624, calls 180, triangles 3,293,044, heapMB 107.3, graphicsQuality `medium`,
  frameCap 60, powerMode `focused`, effectiveFpsCap 60, 2 frame samples, points 0, worldTime 48.905, activity focused.
- Screenshot `desktop-medium-clear.png` 136,937 B captured from the packaged window and visually inspected: it shows the
  rendered forest/pond diorama, dew HUD `0`, onboarding card “A tiny world in your corner” / explanation /
  “Start with a free egg” button, and bottom dock Eggs · Collection · Shop · Habitat · Settings. Persisted copy:
  [`portable-desktop-medium-clear.png`](portable-desktop-medium-clear.png) (SHA-256 `3fef65807a738679fd2258889e2a7fa7bfa32011a8c5c8cdab0bf06aff8b3618`).
  It is a fresh-profile first-run screen, not evidence of completed onboarding/progression or art approval.
- This is one short bounded selftest on this machine. FPS is an observation only: it is **not** a G09 performance sign-off,
  budget waiver, soak or packaged full-matrix result.

### 4.1 Real player profile untouched

`%APPDATA%\pocket-biomes` was the only matching profile directory before and after; no `Dioramates` or `Pocket Biomes`
profile directory appeared. SHA-256, bytes and mtime were identical before and after the launch:

| File | Bytes | mtime (UTC) | SHA-256 |
|---|---|---|---|
| `save.json` | 6,592 | `2026-12-13T04:21:07.5588817Z` | `2d00d9d7dfc00dbbe4650548992558a863df28222806bcf74d6eb7df93784a6f` |
| `settings.json` | 78 | `2026-12-13T04:20:15.5989847Z` | `98148d87338245d7c65c805987c81a3c092ec67c23f364b3d2e12291bdc07369` |

These files were read for hashing only; no real save data is copied into evidence. Default-profile migration was not run.

## 5. Provenance caveat — executable embeds the 17:31:58 UTC snapshot, not current repository `dist/`

A concurrent process rebuilt repository `dist/` at **17:33:31 UTC**, while electron-builder was still producing the portable
payload. The facts, from full per-file SHA-256 comparison (`reports/tmp/release/dist-comparison.txt`, ignored):

| Tree | Files | Bytes | Aggregate SHA-256 (canonical method) |
|---|---|---|---|
| A — `dist/` immediately after **our** `npm run build` (17:31:58 UTC) | 253 | 573,922,551 | `57c79e3544ed9eddfecd2dc55c7f5d3ea7e296ba3743b3be4d5e9ce1a0e81e67` |
| Packaged payload — `release/win-unpacked/resources/app/dist/` | 253 | 573,922,551 | `57c79e3544ed9eddfecd2dc55c7f5d3ea7e296ba3743b3be4d5e9ce1a0e81e67` — **exact match to A, zero differing rows** |
| B — repository `dist/` at verification (captured 17:37:59 UTC) and still current at report time | 253 | 573,922,839 | `f921e942b7b875461291b7183eeeccbd09308a6888871f68c8d165e995ec67c9` |

Differences A → B: old-only `assets/desktop-C-DMtyIT.js`, `assets/performanceRuntime-BwENMIGk.js`, `assets/studio-WY02TJJD.js`;
new-only `assets/desktop-D9Yqc-7H.js`, `assets/performanceRuntime-1D37gcSl.js`, `assets/studio-BIc-nnXp.js`; changed
`desktop.html` and `index.html` (same sizes, different hashes). Packaged bundles carry mtimes 17:31:58 UTC; repository
bundles carry mtimes 17:33:31 UTC.

What this means:
- The portable exe is genuinely packaged from the fresh build recorded in §2.1 (snapshot A); its payload is byte-identical to A.
- The bounded real launch and reported 59.95 fps were executed by that portable exe on embedded snapshot A at 17:38:53 UTC.
- The artifact does **not** contain repository `dist/` snapshot B. `portable-verification.json`'s `dist.aggregateSha256`
  (`f921e942…`) is the current repository dist sampled at 17:37:59 and found unchanged only during the 54 s verification
  window; it is not the packaged payload hash. The packaged payload hash is the embedded-tree match above.
- Whether B is merely a concurrent rebuild of the same source or includes newer changes was not adjudicated here. If the
  candidate must correspond to current repository `dist/`/source, **repackage from a fresh uncontended `npm run build`**
  (e.g. `node tools/release/local-portable.mjs`, then `verify-portable.mjs`) and record the new artifact hash. This report
  makes no claim that the existing hash covers snapshot B.

## 6. Checks run on final tooling/metadata

| Check | Actual result |
|---|---|
| `npm run typecheck` | exit **0** (`tsc --noEmit -p tsconfig.json`) |
| `npx --no-install vitest run tests/repoPublishing.test.ts` | exit **0**, 1 file / **10 tests passed**, 1.45 s |
| `node --check tools/release/local-portable.mjs` | exit **0** |
| `node --check tools/release/verify-portable.mjs` | exit **0** |
| `verify-portable.mjs --inspect-only` (pre-full-run sanity) | exit **0**, pass true; metadata matched |
| `verify-portable.mjs --seconds=2 ...` | exit **0**, **21/21 assertions**, recorded in `portable-verification.json` |
| Full `npm run check`, `npm run production:smoke`, full packaged matrix/soak | **not run by this workstream** — lead runs final gates |

`portable-verification.json` records the real metadata, embedded tree, packaged launch summary, raw report fields and
assertions; `selftest-portable-raw.json` is the unedited report written by the portable app. Ignored `reports/tmp/release/`
holds logs, per-file dist hashes after build, `dist-comparison.txt`, profile guard hashes and the copied screenshot original.

## 7. Honest limitations and remaining work

1. **Not a release.** No code-signing certificate, Authenticode status `NotSigned` on both executables, no publisher identity,
   no timestamping, no installer/uninstaller design review. Only one local bounded selftest row was run; signing, update/rollback,
   save continuity across versions, full G01–G14 qualification and product-owner release authorization remain open (BL-0025).
   Do not present this artifact as publicly distributable or approved.
2. **BL-0019 only partially resolved.** Visible builder productName/artifact/description now say Dioramates, but: npm package
   `name` stays `pocket-biomes`; version/app/file versions still `0.1.0-mvp2`; appId remains `com.dioramates.pocketbiomes`;
   embedded app package retains `name: pocket-biomes` and no `productName`; unpacked CompanyName is builder/Electron default
   `GitHub, Inc.` and author is missing; no branded application icon (default Electron icon);
   [`tools/e2e-playtest.mjs`](../../../tools/e2e-playtest.mjs) still targets `release/win-unpacked/Pocket Biomes.exe`, which no
   longer exists in the refreshed unpacked tree — that existing harness was outside this write scope and was **not** run or
   updated; legacy comments/focus-probe title/schema titles listed in BL-0019 were not touched.
3. **Profile/save migration not tested.** Root `productName` changed to Dioramates; the packaged embedded package omits
   `productName` but keeps legacy npm name, while development `electron .` may resolve the root product name differently.
   Packaging validation always used an isolated temp `PB_USER_DATA`; default dev/packaged userData paths and real-save
   continuity/migration were deliberately not exercised. Do not change appId/name further without an R09 migration plan.
4. **Performance/gameplay scope.** 59.95 fps / 180 calls / 3.29 M tris for one 2 s medium active clear row on fresh profile
   (onboarding screenshot) is not a budget pass, low/eco evidence, max-world result, soak or full player journey. Existing
   fail/open gates (eligibility under integration elsewhere, balance, accessibility, art approval, progression) are unchanged by
   packaging. The screenshot is a technical capture, not art/framing approval.
5. **Provenance race in §5.** Current artifact hash covers snapshot A only. Repackage if current `dist/` B is required; then
   update recorded hash/size and rerun verification. The new orchestrator enforces dist invariance for future runs.

## 8. Suggested register updates for the lead (not edited here)

- `docs/production/BACKLOG.md` BL-0019: note partial packaging rebrand (productName/artifactName/description/PE metadata) and
  list residuals in §7.2; keep open pending naming/version/icon/company/e2e-path/save-impact decision.
- BL-0025 and `RELEASE_READINESS.md` G10: record that a fresh unsigned local portable exe now exists and passed one bounded
  packaged selftest, replacing the earlier “no new packaged exe” observation; keep G10/BL-0025 open (no signing, update/rollback
  matrix or full qualification) and attach the §5 snapshot caveat.
- Optional follow-up: align `tools/e2e-playtest.mjs` exe path or migrate it to `verify-portable.mjs`; decide author/company/icon
  metadata and final version after owner naming decision; repackage once the build tree is quiescent.
