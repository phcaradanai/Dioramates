# Dioramates 0.2.0 — Release QA (real installed upgrade, migration, recovery & uninstall)

**Status: local unsigned release candidate — verified by real Windows installs; NOT signed, NOT published, NOT merged.**
This is the human-readable record of the final installed tests. The machine-readable evidence is
[`reports/production/release/installation-verification.json`](../../reports/production/release/installation-verification.json)
(+ [`install-e2e/`](../../reports/production/release/install-e2e/) screenshots/artifact copies and
[`release-check.json`](../../reports/production/release/release-check.json)). A copy of this QA record lives at
`reports/production/release/RELEASE_QA.md`; the workflow/policy is in [RELEASE_WORKFLOW.md](RELEASE_WORKFLOW.md).

> **Bottom line:** the final `0.2.0` Setup was built from the frozen source, the full release gate passed
> (`185/185` checks; `npm run check` green — `120` test files / `1,456` tests), and the **real installed** A–G + P run
> passed **140/140** checks with **0 product failures** and clean teardown. The older
> `0.1.0-qa` installer was built from the real prior code at `e978a72b` and was really installed, really upgraded in
> place by the final Setup, and its old-app-written bare-v4 save was really migrated by the installed `0.2.0` app.
> No real player profile was written (`%APPDATA%\pocket-biomes` unchanged; `%APPDATA%\Dioramates` absent before and after).

## 1. Artifacts under test (exact facts)

| | Final release installer | Legacy QA installer |
|---|---|---|
| File | [`release/Dioramates-Setup-0.2.0-x64.exe`](../../release/Dioramates-Setup-0.2.0-x64.exe) | [`release/qa/Dioramates-Setup-0.1.0-qa-x64.exe`](../../release/qa/Dioramates-Setup-0.1.0-qa-x64.exe) |
| Role | new `0.2.0` build: real NSIS install, in-place upgrade, migration target, recovery, uninstall/reinstall | older `0.2.0`-predecessor QA build: clean-install old app + writes the legacy bare-v4 save that is upgraded |
| Version | **0.2.0** (stable SemVer; root `package.json` is the only source) | **0.1.0-qa** (QA prerelease) |
| Bytes | **466,727,798** | **466,507,058** |
| SHA-256 | **`3af176f3470d3abdad2a9fb5a99dc21223637bc99329708da8113c5b3caa4151`** | **`9833cd670cc376205a787d846b8c1fdfd677dcdbfa4ab0363af0682d3a894c4b`** |
| Built (local +07) | 2026-12-18 19:20:22; pipeline 254 s (Vite 2.1 s, electron-builder 243.3 s) | 2026-12-18 18:58:03; Vite 1.4 s, electron-builder 255.3 s |
| PE ProductName / FileDescription | `Dioramates` / product description (`Dioramates: a cozy living diorama for the desktop.`) | `Dioramates` / product description |
| PE ProductVersion / FileVersion | `0.2.0` / `0.2.0` | `0.1.0-qa` / `0.1.0-qa` |
| PE CompanyName / copyright | `Dioramates` / `Copyright © 2026 Dioramates` | `Dioramates` / `Copyright © 2026 Dioramates` |
| Authenticode | **`NotSigned`** | **`NotSigned`** |
| Packaged app exe | `release/win-unpacked/Dioramates.exe` 250,818,048 B; ProductVersion `0.2.0.0`, FileVersion `0.2.0`, NotSigned | old app exe: ProductVersion `0.1.0.0`, FileVersion `0.1.0-qa`, NotSigned |
| Source | current `feat/persistence-release` worktree at build start: commit `b1c6b6cc7acfa615a0e9ae081b33e135c12749cc`, dirty (uncommitted feature work — see manifest `source.changedEntries`); dist aggregate **`159f8359209d140bd0e519cffb3d0f68466f0ce7d8630f62e45f4cc443bfa5f6`** (226 files / 536,809,586 B) | real prior code at base commit **`e978a72babb22448b1d1c2feae5b7a8935bcc29c`** (`chore: refresh asset manifest for the Living World evidence frames`) via `git archive` staging, not a branch switch; old dist 224 files / 536,209,591 B, aggregate `36e1be6567044a3af1a847fcd81f2c900dd127bae54eb4956a1397339568e6d4` |
| Packaging config | `package.json` `build` object (sha256 of JSON: `c7f7bbbdd31adfb93f160a4ca0652329ea15ebf4d364d26a9438553dd7376f29`) | **same `build` object copied verbatim** into the QA staging package; only `version` overridden to `0.1.0-qa` |
| Provenance | `release-manifest.json` + copy next to artifact, `build-evidence.json`, `RELEASE_NOTES.md` | [`qa-legacy-build.json`](../../reports/production/release/qa-legacy-build.json) |

Bundled runtime facts (both verified in the manifest and in the running installed app): save schema **5**
(`dioramates.save`, payload v4), content version **`sha256:44afaa1a5502de04`** (23 content JSON files), 54 locale files
(`en-US` 26 + `th-TH` 26 + config), Electron `45.7.0`, electron-builder `26.18.0`, Node `v26.13.1`, built-in Noto Sans Thai
font + OFL license. Build was performed offline from the already-installed toolchain/caches (`--publish never`, no
`npm install`/`npx`, no signing/publishing/uploading/committing; no branch switch or worktree registration for the QA build).

**Build/source freeze:** source inputs were frozen by the team at `src/desktop/player/index.ts` 19:09:40 + dist rebuilt
19:10:19. A first final build at 19:10:02 was detected as stale (its embedded dist `872407d9…` predated the 19:10:19
dist) and was discarded. The reported final artifact was rebuilt starting **19:16:15**; after it completed the build-input
mtimes under `electron/ src/ locales/ content/ public/ build/` + root `package.json`/`index.html`/`desktop.html`/`vite.config.ts`
were re-checked: **no build input changed after the build started** (only generated `dist/` and `release/win-unpacked` outputs
are newer). Current repo `dist/` aggregate equals the embedded aggregate `159f8359…`; the gate re-verified this binding.

## 2. Environment, isolation and safety guards

- **OS/host:** Windows 11 x64 test account (`10.0.26300`), non-admin user (`isAdmin=false`); standard Medium-integrity
  `%LOCALAPPDATA%\Programs` install location (the workspace has low/restricted integrity — real installs must not run
  from the repo). Local time zone +07; timestamps below local unless suffixed Z.
- **Installed test root (custom `/D`, isolated):** `%LOCALAPPDATA%\Programs\Dioramates-QA-e2e-final-20261218-1952`
  (created/removed by the run; it never installs to the default `%LOCALAPPDATA%\Programs\Dioramates`, where the
  pre-existing local-runtime build and its Start Menu shortcut remain untouched).
- **Installer invocation (real silent NSIS):** `Dioramates-Setup-…exe /S /currentuser /D=<isolated dir>` — old QA
  install, new in-place upgrade over the old install in the same dir, reinstall after uninstall.
- **Uninstall invocation (real silent NSIS uninstaller):** `"…\Uninstall Dioramates.exe" /currentuser /S`; the uninstall
  entry's `QuietUninstallString` is `"<install dir>\Uninstall Dioramates.exe" /currentuser /S`.
- **Profiles:** every launched old/new installed executable ran with `PB_USER_DATA=%LOCALAPPDATA%\Dioramates-QA-e2e-data-final-20261218-1952\profiles\<name>`
  and without `ELECTRON_RUN_AS_NODE`. The throw-away QA data root is removed after durable artifact copies are made.
- **Real-profile guard:** `%APPDATA%\Dioramates` (canonical default) was absent before and remains absent after;
  `%APPDATA%\pocket-biomes` (pre-existing dev data) was digested before/after and is byte-identical (the E2E fails if
  either changes). No real-default-profile app launch was performed; default-path identity was proven read-only via the
  installed exe's `--profile-info` (scenario P).
- **Shortcut/registry guards:** pre-existing Start Menu `Programs\Dioramates.lnk` (→ local runtime
  `%LOCALAPPDATA%\Programs\Dioramates\Dioramates.exe`) is hashed/target-checked before and after and remained unchanged;
  the script refuses to start if a Dioramates NSIS uninstall/install registry key, the isolated install dir, a
  `Programs\Dioramates` category folder or a Desktop `Dioramates.lnk` already exists, so an existing real installation is
  never overwritten. Cleanup uninstalls the QA install, kills only tracked/QA-install-dir processes, removes the QA data
  root, and re-verifies the profile after the final uninstall.
- **Screenshots** were captured by Playwright from the real installed app windows (not mock-ups): packaged renderer
  screenshots are genuine pixels; OS-drawn surfaces (native tray menu/dialog chrome, SmartScreen) are **not** captured —
  see §7.
- **Tooling incident (honesty note):** a *debug* E2E attempt on a copied mid-build artifact at 19:16:47 hit an
  in-place-upgrade exit `2` at the old-uninstaller hand-off while the final rebuild's NSIS compile was saturating the
  machine; the old app remained installed and no product fault was found. Three independent real old→new upgrades then
  succeeded: manual no-app-launch upgrade exit `0`/62.8 s; Playwright old-app → graceful quit → immediate new installer
  exit `0`/43 s (old helper processes: none); and the final E2E upgrade exit `0` in **42.8 s**. The E2E now
  also waits for/quiesces any process whose executable is inside our QA install dir before every install/uninstall. The
  debug artifacts under `reports/tmp` were discarded; `reports/production/release/install-e2e/` was cleared at the start
  of the final run so it contains **final-run evidence only**.

## 3. Automated release gate — `npm run release:check`

| Check | Result |
|---|---|
| Command / mode | `node tools/release/release-check.mjs` (full: static + schema/migration dry-run + assets + artifact binding + `npm run check`) |
| Result | **PASS — 185/185 checks, 0 failed** (33.3 s) on the final artifact `3af176f3…` |
| Automated tests | `npm run check` exit 0 — **120 test files / 1,456 tests passed**; Vitest zero failed; includes migration (81), persistence store (16), backup vault (5), update service (7), app info (5), plus existing suites; typecheck/validate/format/schemas/bible/skills/i18n all green |
| Manifest binding | `validation.status = passed`, `checkedAt` 2026-12-18T12:25:16Z, `artifactSha256 = 3af176f3…`, `dist.aggregateSha256 = 159f8359…`; artifact hash/size/mtime equal manifest; embedded `win-unpacked` app exe PE 0.2.0 NotSigned; embedded app package version 0.2.0; embedded dist == repo dist; embedded content 23 files & locales 54 files == repo sources; every `electron/*.cjs` embedded byte-identically (14 modules) |
| Save schema / migrations dry-run | `SAVE_SCHEMA_VERSION=5`, format `dioramates.save`, legacy max 4, envelope steps `v001-v002 → v002-v003 → v003-v004 → v004-v005`; `getMigrationPlan(1)` covers 1→5, `(4)` is 4→5, `(5)` pass-through; real bare-v4 `newSave()` migrates to envelope v5 (playerId `pl_…`, revision 1, gameVersion 0.2.0, contentVersion `sha256:44afaa1a5502de04`), payload deep-equals legacy, input not mutated; second pass `migrated:false` with deep-equal envelope; future `saveSchemaVersion: 99` → `newer-schema`; malformed v4 → `invalid` |
| Content/localization/fonts | 11 top-level sections + 6 nested creatures + 6 scenes; 26 en-US + 26 th-TH catalogs, complete pairs; content digest `sha256:44afaa1a5502de04`; Noto Sans Thai + OFL in `public/fonts` and byte-identical `dist/fonts` |
| Icon | `make-icon --check` exact-match PNG/ICO to `build/icon.svg`; ICO 6 frames 256/128/64/48/32/16 valid PNGs with matching dimensions; master 1024×1024 |
| Signing | manifest `signing.status=unsigned`, `signed=false`, `authenticode=NotSigned`; live PE Authenticode on Setup and app exe `NotSigned`; gate explicitly *requires* `NotSigned` for this local candidate |
| Notes | `reports/production/release/RELEASE_NOTES.md` generated from manifest (copies in `release/`), names version/artifact/unsigned status; `reports/production/release/qa-legacy-build.json` records the old QA build's prior-code provenance + identical config hash |

A first `release:check` at 19:22 failed only the `tests` group because the integrator's manual ADR 0070 row in
`bible/decisions/README.md` made `bible:check` stale (7 s, no tests ran); the integrator ran `npm run bible:sync`
(docs-only) and the full gate was rerun at 19:25 → PASS above. `npm run release:verify` independently reports the same
artifact facts. **No source/build input changed between the final build start and the gate.** After the integrator commits,
`npm run release:check -- --refresh-source --skip-tests` refreshes manifest `source.commit`/dirty state without rebuilding;
if the artifact hash and prior `passed` validation match, the pass is preserved with `refreshedAt` + an explicit
"tests not rerun" note (see RELEASE_WORKFLOW §4). A commit that only touches docs/tooling does not change the Setup bytes.
After the full gate, the integrator made one docs/tooling-only wording edit to `tools/release/notes.mjs` ("Settings → About"
→ "Settings → Window → About & Updates"); it is not packaged in the installer, so the artifact/dist binding is unchanged.
The manifest/notes on the committed tree are regenerated with that same `--refresh-source` command (the manifest's
`validation.checkedAt` still records this full gate run; `refreshedAt`/`source` record the refresh, and the installer
SHA-256 stays `3af176f3…`).

## 4. Real installed E2E — `npm run release:install-e2e`

Command: `node tools/release/install-upgrade-e2e.mjs --run-id=final-20261218-1952` → **exit 0**, **140/140
checks passed, 0 failed**, wall time 432.8 s. Evidence: `reports/production/release/installation-verification.json`.
Checks by group: `setup` 6, `A` 27, `B` 59, `P` 5, `C` 7,
`D` 6, `F` 6, `G` 4, `E` 14, `cleanup` 6 — all passed.
Every launch of an installed executable log is in `processLaunches` with **0 renderer console/page errors** recorded for
each launch. Test-only fixtures are generated by `tools/release/qa-fixtures.mjs`; saved artifacts are under
`reports/production/release/install-e2e/artifacts/` and screenshots under `…/screens/` (SHA-256 recorded in the JSON).

### Scenario A — clean install of the legacy `0.1.0-qa` app; real UI persistence (27 checks)

- Real silent install of the old QA Setup to the isolated custom dir: **exit 0 in 33.4 s**. Installed files
  present (`Dioramates.exe`, `Uninstall Dioramates.exe`, `resources/app/electron/main.cjs`, `resources/content/economy.json`).
- Installed exe facts: `ProductName=Dioramates`, `ProductVersion=0.1.0.0`, `FileVersion=0.1.0-qa`, `FileDescription=Dioramates`,
  `NotSigned`, 250,818,048 B. Registry: HKCU uninstall entry `DisplayName=Dioramates`, `DisplayVersion=0.1.0-qa`,
  `QuietUninstallString="…\Uninstall Dioramates.exe" /currentuser /S`; HKCU `Software\<guid>` `InstallLocation=<isolated dir>`,
  `KeepShortcuts=true`, `ShortcutName=Dioramates`, `MenuDirectory=Dioramates`. Shortcuts: Start Menu
  `Programs\Dioramates\Dioramates.lnk` and Desktop (OneDrive-known-folder) `Dioramates.lnk` both target the isolated installed
  exe; pre-existing `Programs\Dioramates.lnk` still targets the local runtime.
- Launched the **installed old exe** on a fresh isolated profile: onboarding welcome card `"A tiny world in your corner…"`,
  points 0, no creatures/eggs (`saveVersion` 4). Real UI clicks: **Start with a free egg** → step 2 `"Your first egg…"` →
  **Take the egg** → onboarding `hatching`, one `meadow_egg` incubating. Real Settings → Graphics chip click changed quality
  from `medium` to `low` (chips low/medium/high observed; world quality followed).
- Graceful quit → `save.json` is a **bare v4 payload** (`version: 4`, no `format`, no `saveSchemaVersion`, no `payload`
  wrapper; onboarding `hatching`, one egg), `save.backup.json` is a bare v4 backup, `settings.json.performance.graphicsQuality`
  = clicked target. Durable copy: `install-e2e/artifacts/A-old-ui-save-bare-v4.json`.
- Relaunch old exe on the same profile → onboarding/egg/points restored and world graphics quality = clicked target;
  settings persisted. Screenshots: `A-01-old-fresh-onboarding`, `A-02-old-onboarding-step2`, `A-03-old-after-onboarding`,
  `A-04-old-settings-graphics`, `A-05-old-relaunch-persisted`.

### Scenario B — rich legacy progression written by the old app → real in-place NSIS upgrade → migration, About, language & graphics (59 checks)

**Old app (installed `0.1.0-qa`, on a fresh isolated profile seeded with the test-only legacy v4 seed: 50,000 QA dew,
onboarding done):**
- Loaded seed: points 50,000, 9 starter placed tiles, 0 creatures. Real **Shop UI click** bought `egg:meadow_egg`:
  points 50,000 → 49,960 (cost 40), one incubating egg. Real old-runtime Player commands all `ok:true`:
  `incubator:slot` (→ 2 slots), `tile:expand_meadow` (→ owned shop tile), `object:tree_round:autumn` (→ owned look),
  `capacity:1` (→ capacity tiles 18), then `placeTile('expand_meadow', col 0,row −1)` → **layout changed** (10 placed tiles,
  0 unplaced; `placedTiles` includes `expand_meadow`).
- The purchased Meadow Egg incubated in **real time for 148.4 s** until `view.eggs[0].ready`; `player.hatch(slot)`
→ `{ok:true}` produced a real creature **`nimbus-1` / `NIM-005`** (uncommon), then `player.rename(id,'QA Sprout')`
  applied (`QA Sprout`). Points 49,020; lifetime 50,000; 10 placed tiles; 2 incubator slots; owned
  `tile:expand_meadow` + `object:tree_round:autumn`.
- Graceful quit → copied durable **`install-e2e/artifacts/B-legacy-v4-written-by-old-0.1.0-qa.json`** (8,548 B, SHA-256
  `01b0c0643836…`; bare v4: `version:4`, `format:undefined`, `saveSchemaVersion:undefined`, creature `QA Sprout`, points 49,020).
  This is the real old-app-written legacy save used for the upgrade and for C/F/G.

**Real NSIS upgrade (new `0.2.0` Setup over the existing old install, same dir):**
- `/S /currentuser /D=<same isolated dir>` → **exit 0 in 42.8 s**. Installed exe replaced: hash
  `85d8de66…` → `ab2d2e95…`, size 250,818,048 B, `ProductName=Dioramates`, `ProductVersion=0.2.0.0`,
  `FileVersion=0.2.0`, `NotSigned`; registry `DisplayVersion=0.2.0`; HKCU `InstallLocation` still the custom dir;
  Start Menu category + Desktop shortcuts retargeted to the installed exe; pre-existing local-runtime shortcut untouched.

**New installed `0.2.0` app launched on the same profile (migration):**
- `window.pbDesktop.getAppInfo()` from the installed renderer: `version=0.2.0`, `packaged=true`, `saveSchemaVersion=5`,
  `channel=local`, `savePath=<isolated profile>` (true), `playerId=pl_b411fd…` (pattern `pl_<24hex>`),
  `contentVersion=sha256:44afaa1a5502de04`.
- `save.json` after upgrade: envelope `format=dioramates.save`, `saveSchemaVersion=5`, `payload.version=4`,
  `gameVersion=0.2.0`, `contentVersion=sha256:44afaa1a5502de04`, `playerId=pl_b411fd…`, `revision=2` (load wrapped rev1,
  renderer's first commit rev 2; see evidence for exact revisions). Migrated payload: points 49,026, lifetime 50,006,
  creatures `[nimbus-1 / QA Sprout]`, `incubator.slots=2`, `expand_meadow` placed.
- `backups/pre-migration/`: **1** file `pre-migration-2026-12-18T12-57-01-068Z-v4-to-v5.json`, bare v4, SHA-256
  `01b0c0643836…` = **exact raw old primary**. `backups/pre-update/`: **1** file, same exact raw bytes/SHA. `metadata/migrations.json`:
  1 entry `{ok:true, fromVersion:4, toVersion:5, steps:["v004-v005"]}`. `metadata/updates.json`: `["pre-update-backup"]`.
  `metadata/install-state.json`: `lastRunAppVersion=0.2.0`, `lastSaveSchemaVersion=5`.
- UI state after migration: points 49,020 → 49,026 (passive accrual only), lifetime 50,006, onboarding `done`,
  creature **`nimbus-1` `NIM-005` `QA Sprout`** (same id/species/variant/name), 10 placed tiles at identical ids/positions
  (incl. new tile), 2 incubator slots, owned look/tile kept. Screenshot `B-04-new-upgraded-main`.

**About & Updates inside the installed app:**
- Settings → Window → About (`[data-control="about"]` at the bottom of the Window tab): `[data-about-app]` `DIORAMATES`,
  `[data-about-version]` **`Version 0.2.0`**, channel `Local build`, update status `Not checked yet — check whenever you like.`,
  only `check-updates` update action present (no `install-update`), and `export-save` / `import-save` / `open-save-folder`
  actions present. The version element was scrolled into the visible window viewport before capture.
  Screenshots: `B-05-new-settings-about-en.png` (English About/Updates captured from the installed app) and
  `B-06-new-settings-about-th.png` (the same About & Updates block after the live Thai switch, version still 0.2.0).
- Machine/Electron initial locale was `en-US`; live switch to **ภาษาไทย**: `document.documentElement.lang` → `th-TH`,
  `aria-checked=true`, `settings.json.language=th-TH`; About copy changed to Thai while version still showed `0.2.0`.
- Real Settings → Graphics chip click changed quality from the persisted `medium` to the chosen target (`low` or `high`,
  whichever was unselected — exact value in evidence); world `graphicsQuality` and `settings.json.performance.graphicsQuality`
  followed; screenshot `B-07-new-settings-graphics.png`.
- New acquisition in the new runtime: `player.buy('tile:expand_path')` → `{ok:true}`; points −120; `unplacedTiles` includes
  `expand_path` (price 120 is debited exactly; a background passive-dew tick may add a few dew between the two reads — the check allows ≤10 passive accrual); state persisted to the envelope.

**Graceful quit & relaunch of the installed `0.2.0` exe (no flags, no seeding):**
- Post-quit `save.json`: envelope v5, revision advanced beyond the first read, same `playerId`/`createdAt`, payload includes
  `QA Sprout`, placed `expand_meadow`, purchased `expand_path`, updated points. `save.backup.json` is a valid envelope with
  `QA Sprout`; `backups/checkpoints/` ≥1 and `backups/daily/` ≥1 valid envelopes; `backups/pre-migration/` and
  `backups/pre-update/` still exactly 1 each; migration log still has exactly one successful v4→v5 (no second migration on
  save/quit). Durable copies: `B-after-upgrade-envelope-v5.json`, `B-pre-migration-backup-raw-legacy-v4.json`.
- Relaunch: `appInfo.version=0.2.0`, `packaged=true`, `saveSchemaVersion=5`; **`documentElement.lang=th-TH`**; world quality =
  chosen target & `settings.json` matches; `QA Sprout`, placed tiles, `expand_path` unplaced, points, 2 slots all restored;
  pre-migration/pre-update counts still 1, playerId/createdAt stable. Screenshot `B-08-new-relaunch-persisted-th.png`.

### Scenario P — default-profile proof from the installed `0.2.0` exe, read-only (5 checks)

- Running the installed exe with **`--profile-info` and no `PB_USER_DATA`** exited 0 in ~125 ms, printed **one JSON line**,
  and reported: `userData = C:\Users\phcar\AppData\Roaming\Dioramates`, `canonicalProfileDir` same canonical path,
  `profileIsolated=false`, `packaged=true`, `appVersion=0.2.0`, `saveSchemaVersion=5`, `saveFormat=dioramates.save`,
  `contentVersion=sha256:44afaa1a5502de04`, `contentFiles=23`, `channel=local`, `appId=com.dioramates.pocketbiomes`,
  `legacyProfileDiscovery=skipped-for-diagnostic`, `exitAfterDiagnostic=true`, `appPath=<installed>\resources\app`.
- With `PB_USER_DATA=<probe under reports/tmp>`: exit 0, `userData=<probe>`, `profileIsolated=true`,
  `legacyProfileCopied=false`; the explicit PB_USER_DATA directory is created empty by design and **no files/logs/saves/
  metadata are written** (0 entries) — read-only diagnostic confirmed.
- Real-profile guard at this point and at final cleanup: `%APPDATA%\Dioramates` absent before/after;
  `%APPDATA%\pocket-biomes` digest byte-identical before/after (all app launches used isolated `PB_USER_DATA`; real default
  profiles were never launched or written).

### Scenario C — the real old-app legacy save migrates exactly once; second launch is pass-through (7 checks)

- Fresh profile with the durable old-app-written bare v4 save (`B-legacy…` SHA `01b0c0643836…`) → launch installed `0.2.0`:
  envelope `format=dioramates.save`, `saveSchemaVersion=5`, payload v4, `gameVersion=0.2.0`, `revision=2` (load wrapped
  rev1, then the renderer's first commit; see evidence), `playerId`
  matching `getAppInfo`. Progression intact: `QA Sprout`, same 10 placed tiles, points within passive tolerance of 49,020,
  lifetime ≥ 50,000, onboarding `done`, 2 slots. `backups/pre-migration/` 1 file & `backups/pre-update/` 1 file, both exact
  legacy bytes `01b0c0643836…`. Screenshot `C-01-new-opened-legacy-save.png`.
- Graceful quit → relaunch installed `0.2.0` again: still **1** pre-migration + **1** pre-update backup; migration log entries
  unchanged (1 success); `playerId`/`createdAt` stable; revision monotonic across launches; creature/placed/slot state
  identical; transaction receipts count unchanged; no duplicated reward (points show passive accrual only, lifetime =
  legacy 50,000 + passive, ≤ +600 bound; legacy seed was 50,000). Screenshot `C-02-second-launch-no-remigration.png`.
  Durable `C-second-launch-envelope-v5.json`.

### Scenario D — damaged primary save → automatic recovery from last-known-good backup + byte-exact quarantine (6 checks)

- On the upgraded `upgrade` profile (after B), `save.json` was overwritten with garbage invalid-JSON/invalid-UTF-8 bytes
  (`corruptPrimaryBytes(…,'garbage')`, 107 B) while `save.backup.json` (valid envelope v5, last-known-good with `QA Sprout`)
  remained.
- Launched installed `0.2.0`: **no recovery gate** (`gate=null`, UI not inert). The game resumed the backup's progression:
  onboarding `done`, creature `QA Sprout` (not a fresh profile — the legacy seed was 50,000 dew, current points are ~49k),
  placed tiles equal to the backup payload, points within passive tolerance of the backup payload. Primary `save.json` was
  replaced by a valid envelope v5 continuing the same `playerId`, revision ≥ backup revision; `save.backup.json` remains a
  valid envelope with `QA Sprout`. New quarantine `save.corrupt-*.json`: **exactly 1**, bytes equal to the garbage payload
  byte-for-byte; durable copy `D-quarantined-damaged-primary.bin`. The localized recovery toast was shown by the installed
  renderer (this run, with the persisted Thai locale: `ยินดีต้อนรับกลับมา — เรากู้คืนสวนล่าสุดที่สมบูรณ์ให้คุณแล้ว`; toast text
  recorded in evidence). Screenshot `D-01-recovered-from-backup.png`.
- Evidence JSON records corruption bytes/SHA, before/after primary/last-good revisions & points, recovered state, quarantine
  name and final envelope.

### Scenario F — interrupted write (truncated envelope prefix + orphan atomic-write `.tmp`) → backup recovery + quarantine (6 checks)

- Fresh `interrupted` profile seeded with a valid captured envelope v5 (`C-second-launch-envelope-v5.json`); installed
  `0.2.0` launched, a real `player.buy('object:bush_round:berry')` (cost 80) committed, graceful quit, and a baseline verify
  launch/quit produced valid last-good `save.backup.json` + `backups/checkpoints/` + `backups/daily/` (all envelopes).
- Simulated crash mid-write: `save.json` replaced by only a **truncated prefix** (~37% of the real envelope bytes; valid UTF-8
  prefix, incomplete JSON) and an orphan temp file `save.json.<pid>.<ts>.deadbeef.tmp` containing partial JSON was left in the
  profile. The genuine last-good backup was untouched.
- Launched installed `0.2.0`: **no gate**; game resumed from the valid backup — onboarding `done`, creature `QA Sprout`, same
  placed tiles as baseline, points within passive tolerance of backup payload (not a fresh start; baseline state had the
  purchased object). Primary became a valid envelope v5 with the same `playerId`, payload v4, revision ≥ backup revision.
  Quarantine `save.corrupt-*.json`: exactly 1, bytes equal to the exact truncated prefix; durable
  `F-quarantined-truncated-primary-prefix.bin`. The orphan `.tmp` was never read as primary/backup (either removed by the
  store or left bytes-identical; recorded in evidence) and the recovered payload equals the backup, never the partial temp.
  The localized recovery toast was shown (English on the fresh default-locale profile: `Welcome back — we restored your last
  good garden.`; toast text recorded in evidence). Screenshot `F-01-recovered-interrupted-write.png`.

### Scenario G (extra) — newer-schema primary → explicit gate, primary untouched, no quarantine/overwrite (4 checks)

- Fresh `newer-schema` profile containing only an envelope derived from the captured v5 envelope with `saveSchemaVersion: 6`
  (payload kept; **future** schema). Launched installed `0.2.0`: explicit recovery gate shown with
  `data-recovery-status="newer-schema"`, `#pb-ui` inert, localized title/body non-empty; **exactly one action** (retry-style
  button, class `pb-recovery-start`; no "Start a fresh garden"/fresh overwrite offered).
- Primary bytes **unchanged** after launch and after an additional wait (no periodic overwrite): SHA-256 equals the written
  newer-schema bytes; no `save.corrupt-*` quarantine created; no `save.backup*` created. Screenshot
  `G-01-newer-schema-gate.png`.

### Scenario E — real uninstall preserves the profile → real reinstall recovers the garden (14 checks)

- On the upgraded profile (after D), recorded player-owned profile digest (save.json, save.backup.json, settings.json,
  backups/, metadata/, logs/, snapshots/, quarantine files) and the primary envelope; ran the real uninstaller
  `Uninstall Dioramates.exe /currentuser /S` → **exit 0 in 6.4 s**; install dir removed (exe/resources gone);
  HKCU uninstall key + `Software\<guid>` key gone; installer-owned Start Menu category + Desktop shortcut gone; pre-existing
  `Programs\Dioramates.lnk` → local runtime unchanged; **profile player-owned files byte-identical** (same file count/bytes/
  aggregate SHA-256; save envelope still `QA Sprout`) and vault/metadata untouched.
- Real reinstall of the final `0.2.0` Setup to the same isolated dir → **exit 0 in 37.5 s**; reinstalled exe
  PE `ProductName=Dioramates`, `ProductVersion=0.2.0.0`, `FileVersion=0.2.0`, `NotSigned`; registry `DisplayVersion=0.2.0`,
  `InstallLocation=<isolated dir>`; Start Menu category + Desktop shortcuts recreated and target the installed exe.
- Launched the reinstalled exe on the untouched profile: `version=0.2.0`, `packaged=true`; **garden recovered** — `QA Sprout`,
  same placed tiles, onboarding `done`, points ≥ pre-uninstall primary payload, purchased `expand_path` still unplaced;
  **preferences persisted** — `documentElement.lang=th-TH`, world graphics quality = previously chosen target, `playerId`
  identical. `save.json` envelope healthy (same `playerId`/`createdAt`, revision ≥ pre-uninstall). Screenshot
  `E-01-reinstalled-garden-preserved.png`.
- Cleanup then uninstalled the QA install again (exit 0) and re-checked the profile after that final uninstall: still
  byte-identical; registry keys, install dir, Start Menu category and Desktop shortcut all absent; pre-existing local-runtime
  shortcut unchanged; QA data root removed; launched-app PIDs none. Full cleanup facts in `evidence.cleanup`.

### Cleanup & final state (6 checks)

`cleanup.installRemoved`, `cleanup.preexistingShortcutIntact`, `cleanup.realProfilesUnchanged`, `cleanup.noLeftoverProcesses`,
`cleanup.qaDataRootCleaned`, `cleanup.uninstallNeverTouchesProfile` all passed. After the run: no
`Dioramates-QA-e2e-*` install dir, no Dioramates NSIS registry keys, no installer-owned shortcuts; `%LOCALAPPDATA%\Programs\Dioramates`
(local runtime) and `Programs\Dioramates.lnk` untouched; `%APPDATA%\Dioramates` absent and `%APPDATA%\pocket-biomes`
byte-identical; the QA data root and profiles were deleted after durable copies. Durable evidence:
`installation-verification.json` (checks, artifact copies, screenshots, installer/uninstaller runs, process launches,
process-quiescence records, cleanup), `install-e2e/artifacts/*` (7 files incl. old-app bare-v4 save, after-upgrade envelope,
pre-migration backup, quarantine bytes), `install-e2e/screens/*.png` (**19 real installed-app screenshots**).

## 5. About & Updates / language / graphics — visual evidence

- **Installed-app captures (this run, real installed `0.2.0` exe, isolated profile):** `B-05-new-settings-about-en.png`
  (English About & Updates at the bottom of Settings → Window: DIORAMATES, Version 0.2.0, Local build, honest unconfigured
  update state, export/import/open-folder actions), `B-06-new-settings-about-th.png` (Thai copy after live switch, version
  still 0.2.0; the live switch is evidenced by B-06 and the persisted Thai relaunch B-08), `B-07-new-settings-graphics.png`
  (Graphics tab after the real chip change), plus main/relaunch/recovery/gate screenshots listed above. All are raw
  Playwright screenshots of the packaged window, none edited.
- **Dedicated About & Updates UI evidence (about-ui-engineer, tracked separately):**
  [`reports/production/about-updates/evidence.json`](../../reports/production/about-updates/evidence.json) — **51/51 checks,
  16 screenshots, 0 console/page errors** in its own runtime (see `reports/production/about-updates/about-updates-e2e.mjs` and
  `reports/production/about-updates/screenshots/`: `en-mini-about-idle`, `en-mini-update-unconfigured`,
  `en-mini-update-available`, `en-mini-update-downloading-42`, `en-mini-update-installed`, `en-mini-technical-details`,
  `en-standard-about-idle`, `en-mini-export-inline-toast`, `en-mini-import-confirm-dialog`, `en-mini-import-applying-busy`,
  `en-mini-import-failed-notice`, `en-mini-import-incompatible`, `th-mini-about-unconfigured`, `th-mini-import-confirm-dialog`,
  `th-mini-technical-details`, `th-mini-import-confirm-dialog` variants). The available/downloading-42%/installed/up-to-date
  and import/export state matrix there is driven by a deterministic fixture feed/dialog harness to exercise UI states; it is
  **not** a real hosted update feed or real end-to-end online self-update. This installed E2E independently proves the real
  installed `0.2.0` app's unconfigured About state, version/channel text, action presence and live language switching.
- **Tray / native shell:** the installed E2E asserts packaged-renderer surfaces (About version, `pb:app-info`), PE metadata
  and registry. The OS-drawn **tray icon context menu / tooltip / native version dialog chrome were not screen-captured** by
  this run — no reliable headless capture of the Windows notification-area overflow was available in the environment. Tray
  behaviour rests on the runtime/shell code assertions + unit tests (versioned tooltip/menu entry opening the native About
  dialog, Settings, Check for Updates, localized strings via `app.getVersion()`), and the same version value is proven in the
  installed app's About, `pb:app-info`, PE resources and startup/`--profile-info` facts. Treat OS-drawn tray screenshots as a
  human-review evidence gap (BL-0059), not as captured evidence here.

## 6. Signing / SmartScreen / publishing honesty

- Both executables are **`NotSigned`** (no Authenticode signature, no timestamp, no publisher identity, no certificate
  configured). Running an unsigned installer downloaded from the internet will typically show Windows SmartScreen /
  "unknown publisher" warnings; the release notes and manifest state this. Do not bypass security policy; a signed,
  timestamped, reputation-bearing build is an owner/infrastructure decision (BL-0056) and is required before public
  distribution.
- **No signing, publishing, uploading, tagging, committing or pushing** was performed by any release tooling. `--publish never`
  is passed unconditionally. `release/` is gitignored and local-only; the GitHub lightweight snapshot is not a distribution
  channel. The electron-builder-generated `resources/app-update.yml` is **inert** and not used by the runtime updater.
- **Online updates are unconfigured by default** (`DIORAMATES_UPDATE_FEED_URL`; no endpoint/credentials/certs/releases
  invented; no auto-apply/background check). The verified update path is the manual real NSIS in-place upgrade in scenario B.
  A real hosted, signed feed + hosted end-to-end update test remains open (BL-0057); nothing here claims automatic online
  self-updates.

## 7. Limitations, non-claims and open items

- **Unsigned local candidate** — not a public/signed/store release; no SmartScreen reputation; BL-0056 open.
- **Online self-service updater / hosted feed / online install-and-relaunch completion**: not exercised against a real hosted
  feed. About's unconfigured state, manual in-place update, pre-update backup and updater unit tests are what was verified.
  Update-available/downloading/installed UI states are fixture-driven UI evidence only.
- **OS tray surface:** no tray icon/menu/tooltip screenshot captured; see §5. Native About version dialog shown from the tray
  was not captured either. Code assertions + unit tests + installed About/`pb:app-info` version evidence only.
- **Installer UI language:** en_US + th_TH installer resources are bundled and the Setup built/installed successfully on this
  machine; per-language installer wizard chrome screenshots were not captured (silent installs used throughout; game UI
  Thai/English was exercised in the installed app). `installerLanguages` fallback to English for other OS languages is
  builder behaviour, not screenshot-verified here.
- **Platform scope:** Windows 11 x64 only; per-user assisted install tested. Not tested: per-machine/all-users install,
  ARM64, MSI/MSIX/store channels, macOS/Linux installers, signed-installer behaviour.
- **Interrupted write (F)** is a faithful simulated crash (truncated primary prefix + orphan atomic-write `.tmp`, valid
  last-good backup intact), not a physical power-loss/fault-injection of the kernel/disk stack. Recovery candidates were
  exercised via real `save.backup.json` last-good; the ordered fallback through checkpoints/daily/pre-* and the explicit
  fresh-start path are covered by the persistence unit tests and real-Electron dev persistence smoke
  (`reports/production/persistence/runtime-smoke.json`), not each by a separate installed scenario here.
- **Legacy dev-profile discovery** (`%APPDATA%\pocket-biomes` → canonical `%APPDATA%\Dioramates`) was not run destructively
  against the real profile; it is covered by `appInfo` unit tests + source review + the `--profile-info` read-only proof
  (`legacyProfileDiscovery=skipped-for-diagnostic`, `legacyProfileCopied=false`). Destructive tests all used `PB_USER_DATA`.
- **Export/import, open-save-folder, update check/install buttons**: this installed E2E verifies presence/enabled state of the
  About actions and the unconfigured update state on the installed app; native dialog flows (file pickers) are not automated
  in this installed harness. Detailed export/import/update-state UI/interaction evidence is in the about-updates track (fixture
  dialog harness) and persistence tests; a real hosted feed/online install remains open.
- **Uninstall while the app is actively running / downgrade by installing an older Setup over a newer profile**: not exercised
  by installed scenarios (the harness gracefully quits our tracked apps; newer-schema protection is covered by G + unit tests).
  Uninstall prompt UX (non-silent) not screenshot-captured; silent real uninstaller behaviour, registry, shortcuts and data
  preservation are what was verified.
- **Real player profile / production data:** never used. QA currency/creatures are test-only fixture data in isolated profiles
  and were deleted after copying evidence.
- **Performance/soak, human Thai linguistic/visual review, art/PO acceptance, signing, hosted feed:** separate tracks, not
  implied by this release QA. Automated i18n parity is not human Thai approval.
- **Manifest/source metadata vs commit:** the manifest records the build-time tree (`b1c6b6cc…`, dirty, 64 changed entries, no
  `reports/tmp*` scratch entries). After the integrator commits, `release:check --refresh-source --skip-tests` records the new
  commit/clean state while preserving the prior full pass evidence on the identical artifact hash; the installer SHA-256 does
  not change.

## 8. Reproduce

```powershell
# from the frozen worktree, with already-installed toolchain/caches (never npm install/npx here)
npm run release:icon                         # only if build/icon.svg changed -> regenerates icon.png/icon-256.png/icon.ico
npm run release:build-legacy-qa              # old 0.1.0-qa Setup from prior code e978a72b + identical config -> release/qa/
npm run dist                                 # final 0.2.0 NSIS Setup + manifest + notes + build evidence (~4.3 min)
npm run release:check                        # full gate: 185 checks incl. npm run check; updates manifest validation + notes
npm run release:verify                       # standalone PE/hash/signature inspection of the final Setup
npm run release:install-e2e                  # real installed A–G/P run (~8 min; needs old + new artifacts; uses isolated dirs)
# after committing docs/source only (artifact unchanged):
npm run release:check -- --refresh-source --skip-tests
```

Expected: exit 0 for each; `release:check` PASS 185/185 with manifest `validation.status=passed`; E2E PASS with
`evidence.summary.failed=0` and cleanup checks green. Do not rerun `npm run dist` merely to refresh commit metadata — it
changes the artifact hash and invalidates the gate/E2E evidence binding.

## 9. Evidence index

| Evidence | Path |
|---|---|
| Machine-readable installed E2E result (all checks, measured detail, copies, screenshots, cleanup) | [`reports/production/release/installation-verification.json`](../../reports/production/release/installation-verification.json); copy in `release/installation-verification.json` |
| Durable installed-run artifacts (test-only saves/envelopes/quarantine) | [`reports/production/release/install-e2e/artifacts/`](../../reports/production/release/install-e2e/artifacts/) |
| Real installed-app screenshots | [`reports/production/release/install-e2e/screens/`](../../reports/production/release/install-e2e/screens/) |
| Release manifest (+ copy next to artifact) | [`reports/production/release/release-manifest.json`](../../reports/production/release/release-manifest.json), `release/Dioramates-Setup-0.2.0-x64.exe.manifest.json` |
| Generated release notes (+ copy) | [`reports/production/release/RELEASE_NOTES.md`](../../reports/production/release/RELEASE_NOTES.md), `release/RELEASE_NOTES.md` |
| Release gate report | [`reports/production/release/release-check.json`](../../reports/production/release/release-check.json) |
| Build evidence | [`reports/production/release/build-evidence.json`](../../reports/production/release/build-evidence.json) |
| Legacy QA build provenance | [`reports/production/release/qa-legacy-build.json`](../../reports/production/release/qa-legacy-build.json) |
| Workflow / version policy / installer config / refresh-source | [RELEASE_WORKFLOW.md](RELEASE_WORKFLOW.md) |
| Persistence contract & implementation | [`docs/persistence/`](../persistence/README.md), [`reports/production/persistence/`](../../reports/production/persistence/) |
| About & Updates UI track evidence | [`reports/production/about-updates/evidence.json`](../../reports/production/about-updates/evidence.json), `reports/production/about-updates/screenshots/` |
| This record (copy) | `reports/production/release/RELEASE_QA.md` |

---

_Dioramates 0.2.0 — local unsigned release candidate. Prepared by release-engineer from the actual run evidence; every
number above is measured or recorded in the linked JSON. No approval, signature, publication, merge or push is implied._
