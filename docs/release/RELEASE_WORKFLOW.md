# Dioramates Release Workflow

Local release engineering for the Windows NSIS installer, centralized app version, release gate and real installed
upgrade verification. Companion documents: [RELEASE_QA.md](RELEASE_QA.md) (actual installed test results for 0.2.0),
[SAVE_AND_RELEASE_STANDARD.md](../persistence/SAVE_AND_RELEASE_STANDARD.md) (the persistence contract this workflow
ships), and the generated release manifest + notes under `reports/production/release/`.

> **Scope & non-goals.** Everything here is a **local unsigned release candidate**. `npm run dist`, `npm run release:check`,
> `npm run release:verify`, `npm run release:build-legacy-qa` and `npm run release:install-e2e` never commit, tag, push,
> sign, upload or publish. Nothing in this workflow installs npm packages or downloads new tooling: the already-installed
> `node_modules/electron-builder` and its NSIS cache are used as-is. Public GitHub is a separate lightweight snapshot
> (`npm run repo:publish`); it is **not** a distribution or update channel.

## 1. Version policy (one authoritative app version)

- **Authoritative source:** root [`package.json`](../../package.json) `version`, strict SemVer 2.0.0. For this release it is
  **`0.2.0`**. `package-lock.json` (`version` and `packages[""].version`) mirrors it and is checked.
- **How the version flows (derived, never hardcoded):** Electron reads the packaged `resources/app/package.json` version
  through `app.getVersion()` (`electron/main.cjs`). The same value feeds PE `ProductVersion`/`FileVersion` on the app
  executable and the Setup executable, the artifact names (`Dioramates-Setup-${version}-${arch}.exe`,
  `Dioramates-${version}-${arch}.exe`), `win-unpacked/resources/app/package.json`, Settings → Window → About, the tray
  tooltip/version dialog, startup logs and update-service comparisons. `electron/*.cjs` must not contain a literal app
  version; `release:check` asserts that and verifies the PE fields, embedded package version, artifact name and About UI
  against the root value.
- **Bump procedure:** edit root `package.json` `version` and the two `package-lock.json` version strings together; keep
  `build` free of duplicate version overrides (`extraMetadata.version`, `buildVersion`); update the curated copy in
  [`tools/release/notes.mjs`](../../tools/release/notes.mjs); rebuild (`npm run dist`), then run the full gate
  (`npm run release:check`) and the installed E2E. A new artifact hash always invalidates old gate evidence.
- **MAJOR / MINOR / PATCH:** **MAJOR** — incompatible product/platform changes, dropping a supported save migration path
  or OS/architecture; **MINOR** — new user-facing capabilities, durability/backup/migration guarantees or a new save
  schema; **PATCH** — backwards-compatible fixes and rebuilds with unchanged schema and migration guarantees. Never reuse a
  version for different shipped bits: the artifact SHA-256 and the embedded dist digest identify the runtime exactly.
- **Independent identifiers (do not conflate with the app version):**
  - **Save schema version** — `SAVE_SCHEMA_VERSION` in [`electron/save-schema.cjs`](../../electron/save-schema.cjs)
    (currently **5**, envelope `dioramates.save`; legacy bare payloads v1–v4 migrate through the sequential registry in
    `electron/save-migrations.cjs`, steps `v001-v002`, `v002-v003`, `v003-v004`, `v004-v005`). A schema bump requires at
    least a MINOR release, a tested migration from every still-supported version and updated migration dry-run checks.
  - **Content version** — deterministic digest of `content/**/*.json` from
    `electron/app-info.cjs: computeContentVersion()` (`sha256:<16 hex>`); independent of the app version, recorded in the
    envelope at each save and shown in About/profile-info. Content changes alone do not change the app version or migrate
    saves.
  - **Installer GUID** — `dc6cbcbc-ca12-56e3-a8a6-ebf9eda908e0` (explicit in `build.nsis.guid`; install registry/uninstall
    identity for in-place upgrades). Changing it breaks silent upgrades; treat it as stable forever.
  - **Release-package revision** — artifact SHA-256 + dist aggregate SHA-256 + manifest `generatedAt`; rebuilding any
    source/locale/content changes these even when the app version stays the same.
- **QA/prerelease versions:** a QA build may carry a SemVer prerelease such as `0.1.0-qa` for an older distinct build. The
  production `release:check` requires a stable version (no `-`/`+`) so a prerelease never receives a full release-gate
  pass. No source/package edits are made to stamp the legacy QA build: the older installer is compiled from the archived
  prior commit with its staging `package.json` version overridden only inside the gitignored staging folder (§6).

## 2. Packaging configuration (`package.json` → `build`)

| Setting | Value | Why |
|---|---|---|
| `appId` / `productName` | `com.dioramates.pocketbiomes` / `Dioramates` | stable identity for install/update/registry |
| `author` | `Dioramates` | publisher/company metadata on app exe + installer (no certificate implied) |
| `directories` | `output: release`, `buildResources: build` | gitignored artifacts; committed icon resources |
| `files` | `electron/**`, `dist/**`, `package.json` only | no tests/docs/tools/tools in the shipped app package |
| `asar` | `false` | explicit existing architecture: app code + external `resources/content` & `resources/locales` |
| `extraResources` | `content → content`, `locales → locales` | runtime content and both locale catalogs next to `app/` |
| `compression` | `normal` | ~467 MB Setup in ~4 min; avoids `maximum` build-time blow-up |
| `win.target` | `["nsis", "portable"]` | NSIS is the installable product artifact; portable remains buildable via `npm run dist:portable` and the legacy `tools/release/local-portable.mjs` |
| `win.icon` | `build/icon.ico` | original Dioramates icon (peach squircle + Curlet sprite with fern fiddlehead and lantern bud), generated from `build/icon.svg` by `tools/release/make-icon.mjs` (PNG 1024 + ICO frames 256/128/64/48/32/16) |
| `win.artifactName` | `Dioramates-${version}-${arch}.exe` | **portable** template (does not collide with Setup) |
| `nsis.artifactName` | `Dioramates-Setup-${version}-${arch}.exe` | final installer name, distinct from old `Dioramates-0.1.0-mvp2-x64.exe` / QA artifacts |
| `nsis.guid` | `dc6cbcbc-ca12-56e3-a8a6-ebf9eda908e0` | explicit stable upgrade/uninstall identity |
| `nsis.oneClick` / `perMachine` | `false` / `false` | assisted installer; per-user by default, no admin needed for the default mode (`allowElevation:true` only if the user picks all-users) |
| `nsis.allowToChangeInstallationDirectory` | `true` | directory page; `/D=<dir>` honored for scripted/QA installs |
| `nsis.createDesktopShortcut` / `createStartMenuShortcut` | `true` / `true` | Desktop `Dioramates.lnk` + Start Menu `Programs\Dioramates\Dioramates.lnk` |
| `nsis.menuCategory` / `shortcutName` / `uninstallDisplayName` | `Dioramates` | Start Menu folder avoids clobbering a pre-existing top-level `Programs\Dioramates.lnk`; Apps & Features name `Dioramates` |
| `nsis.runAfterFinish` | `true` | finish page offers to launch; silent installs do not auto-launch |
| `nsis.deleteAppDataOnUninstall` | `false` | uninstall removes app files/shortcuts/registry only; `%APPDATA%\Dioramates` is never touched |
| `nsis.installerIcon` / `uninstallerIcon` | `build/icon.ico` | branded Setup + uninstaller entries |
| `nsis.installerLanguages` / `multiLanguageInstaller` | `en_US`, `th_TH` / `true` | NSIS UI follows OS language; unsupported languages fall back to English |
| `nsis.differentialPackage` | `false` | no update-server blockmap in this local candidate |

`build.extraMetadata.version` / `buildVersion` are intentionally **not** set: the root `package.json` version is the only
source. `release:check` also rejects unknown `nsis`/`win` keys so a typo cannot silently fall back to a default.

The installer executable's `FileDescription` is the product description (electron-builder's NSIS resource); the app
executable's `FileDescription` is `Dioramates`. `release:check` pins `ProductName`, `ProductVersion`/`FileVersion`
(accepting Windows' `0.2.0.0` vs `0.2.0` normalization), size, hash and `NotSigned` status for both.

## 3. Production build: `npm run dist`

```
npm run dist
# = node tools/release/release.mjs
```

Steps (see [`tools/release/release.mjs`](../../tools/release/release.mjs), evidence in `build-evidence.json`):

1. **Preflight** — version/config/icon/tooling; `make-icon --check` confirms `icon.png`/`icon-256.png`/`icon.ico` still
   match `icon.svg`. Fails fast before a multi-minute build.
2. **Vite production build** — `npm run build` (log `reports/tmp/release/dist-nsis-build.log`); records the dist tree
   digest (`rel\0bytes\0sha256` aggregate over all 226 files, ~536.8 MB).
3. **electron-builder** — `node_modules/electron-builder/out/cli/cli.js --win nsis --x64 --publish never` with
   `ELECTRON_RUN_AS_NODE` removed. No npm/npx/install; cached NSIS 3.0.4.1 + nsis-resources 3.4.1; `--publish never` is
   unconditional. Log `reports/tmp/release/dist-nsis-electron-builder.log`.
4. **Artifact facts** — freshness (mtime ≥ build start), size, SHA-256, PE VersionInfo/Authenticode through Windows
   PowerShell, dist unchanged during packaging, and the sibling `release/win-unpacked/` tree: app exe PE, embedded
   `resources/app/package.json` version, embedded dist aggregate == repo dist aggregate, embedded `content` and
   `locales` == repo sources.
5. **Outputs** — `release/Dioramates-Setup-<version>-x64.exe` plus
   - `reports/production/release/release-manifest.json` (canonical; copied to `release/Dioramates-Setup-<version>-x64.exe.manifest.json`)
   - `reports/production/release/RELEASE_NOTES.md` (copied to `release/RELEASE_NOTES.md`)
   - `reports/production/release/build-evidence.json` (exit codes, timings, preflight/artifact checks, dist provenance)
   - `release/win-unpacked/` (electron-builder output; used for evidence, not the installable artifact)
   - `reports/tmp/release/dist-nsis-*.log`, `dist-provenance-nsis.json` (ignored scratch).
   Older `release/*.exe` files (including the legacy `0.1.0-mvp2` artifacts) are never deleted or overwritten by this
   pipeline; QA artifacts live under `release/qa/`.
   `npm run dist:portable` remains the legacy portable build (`vite build && electron-builder --win portable --x64 --publish never`);
   old `tools/release/local-portable.mjs` / `verify-portable.mjs` still work with the kept `win.artifactName`/`win.target`.

## 4. Release gate: `npm run release:check`

```
npm run release:check                    # full gate — runs `npm run check` (typecheck, validate, format, schemas, bible, skills, i18n, tests)
npm run release:check -- --skip-tests    # fast static-only pass (runs focused i18n:check + validate; manifest becomes `static-only`, never a full pass)
```

The gate is **bound to the artifact hash recorded in the manifest**; rebuilding without re-running it makes it fail
(the manifest's dist digest will no longer match current `dist/`). It is idempotent: re-running on the same artifact
refreshes `validation` and release notes. `--help` lists options. Logs go to `reports/tmp/release/release-check-*.log`.

Checks (all recorded with detail in `reports/production/release/release-check.json`; any failure exits non-zero and
writes `validation.status = "failed"`, and release notes state the failure):

| Group | What is verified |
|---|---|
| `version` | strict SemVer + stable release; lock sync; no conflicting `extraMetadata`/`buildVersion`; release scripts present; `build`/`test` kept; `check` chain includes typecheck/validate/format/schemas/bible/skills/i18n/tests; no literal app version in `electron/*.cjs`; `main.cjs` reads `app.getVersion()`; content version is a digest independent of app version |
| `packaging` | appId/productName/author/output/buildResources/files/extraResources/asar; NSIS flags, GUID, icons, languages, templates, compression; portable template kept distinct; no unknown nsis/win keys; installed toolchain versions; all release tools present; legacy portable scripts kept; no-delete policy recorded |
| `icon` | SVG/PNG/ICO/256 preview present; `make-icon --check` exact-match against `icon.svg`; ICO header/count/frames 256/128/64/48/32/16, each a valid PNG with matching dimensions; master PNG 1024×1024 |
| `schema` | runtime `save-schema.cjs` constants (`SAVE_SCHEMA_VERSION=5`, `dioramates.save`, first envelope 5, legacy max 4, portable backup container v1); `save-migrations.cjs` target matches schema; sequential legacy chain `v001-v002 → v002-v003 → v003-v004 → v004-v005`; `getMigrationPlan(1)` covers 1→5, `(4)` is 4→5, `(5)` is pass-through; **in-process dry run** on a real bare v4 payload from gameplay `newSave()`: migrates to envelope v5 (playerId/revision 1/gameVersion/contentVersion), payload deep-equals legacy, input not mutated, second pass is pass-through with deep-equal envelope (idempotent, no double migration), future envelope `saveSchemaVersion: 99` → `newer-schema`, malformed v4 → `invalid` |
| `persistence` | `SaveStore`/`isPlausibleSave`/`writeFileAtomic`, backup vault, `PersistentSaveStore`, `app-info`, update-service modules load and export expected surfaces; runtime `computeContentVersion(content/)` equals manifest content version; `resolveProfileRoot({appDataDir})` → `<appData>/Dioramates` with legacy `<appData>/pocket-biomes`; `PB_USER_DATA` isolated override never reads legacy |
| `content` | 11 required top-level content sections + nested `creatures/families.json`, `scenes/forest-glade.json`; every JSON parses; aggregate/content version/files counts; all `content/**/*.json` shipped |
| `localization` | `en-US` and `th-TH` catalogs present, valid JSON objects, equal set of catalogs (26 each at this release), complete pairs, configured locales include both; locales digest; `i18n:check` + `validate` are in the `check` chain (full gate executes them) |
| `fonts` | bundled Noto Sans Thai variable face + OFL license in `public/fonts` and byte-identical in `dist/fonts` |
| `tests` | default: `npm run check` exit 0, Vitest summary parsed (test files / tests passed counts, zero failed), non-trivial suite; `--skip-tests`: full suite **not** run (explicit check + `static-only` status), only focused `i18n:check` + `validate` executed and recorded under `gates` |
| `artifact` | manifest present and tied to this package/product/artifact path; fresh Setup hash/size/mtime equal manifest; PE ProductName/ProductVersion/FileVersion/description; Authenticode `NotSigned` and manifest signing `unsigned`; non-trivial size; builder `--publish never`; manifest recorded both build steps exit 0 + dist invariance |
| `runtimeAssets` | repo `dist/` present (226 files), `desktop.html`, `assets/`, Thai font + license; manifest dist digest == current dist; `release/win-unpacked` app exe PE + NotSigned; embedded `package.json` version; embedded dist == repo dist; embedded content/locales == repo sources; every `electron/*.cjs` embedded byte-identically incl. required runtime modules (save/persist/backup/update/app-info/i18n/…); manifest unpacked facts == fresh recomputation |
| `notes` | release notes exist, name the version/artifact, state unsigned/NotSigned, copies next to artifact present |

When the gate finishes it rewrites the manifest's `validation` block (status `passed` / `static-only` / `failed`,
`checkedAt`, mode, tests summary, counts, report path, artifact SHA-256 binding, note) and regenerates the release notes
with that status. Exit 0 requires every check to pass.

**Post-commit metadata refresh (`--refresh-source`).** `source.commit` / `source.worktreeDirty` / `source.changedEntries`
in the manifest describe the tree at build time. If the release is committed after the build (the usual case here:
the integrator commits only after the artifact has been verified), run
`npm run release:check -- --refresh-source` (optionally with `--skip-tests`) to record the new commit and clean/dirty
state without rebuilding. With `--skip-tests --refresh-source`, if the manifest already has `validation.status=passed`
for the **same artifact SHA-256**, that pass is preserved: `checkedAt` and the tests block keep the time the full suite
ran, `refreshedAt` records the metadata refresh, all static/artifact-binding checks rerun, and the note explicitly says
`npm run check` was not rerun and the installer bytes are unchanged. If the artifact hash differs or there was no prior
full pass, `--skip-tests` can only produce `static-only`. Rebuilding is never needed merely to update commit metadata —
and rebuilding always changes the artifact hash, so the full gate + installed E2E must then be rerun.

**What `release:check` does not do:** it does not install the Setup. Real clean install, old→new in-place upgrade,
migration of an old-app-written save, recovery, uninstall/reinstall and real shortcut/registry checks are covered by
`npm run release:install-e2e` and recorded in [RELEASE_QA.md](RELEASE_QA.md) /
`reports/production/release/installation-verification.json`.

### Standalone artifact inspection: `npm run release:verify`

```
npm run release:verify
node tools/release/verify-installer.mjs --artifact=release/qa/Dioramates-Setup-0.1.0-qa-x64.exe --version=0.1.0-qa --json-out=reports/tmp/release/qa-old-verify.json
```

Read-only: exists/non-trivial size, PE `MZ` header, VersionInfo fields, Authenticode `NotSigned`, SHA-256. Never installs,
launches, signs or publishes. (`--allow-signed` is only for inspecting a hypothetical signed build.)

## 5. Runtime data separation, default profile and `--profile-info`

- **Canonical player profile:** `%APPDATA%\Dioramates` (`app.getPath('appData')/Dioramates`), set explicitly before ready
  in `electron/main.cjs` via `electron/app-info.cjs`. It is never inside the install directory, the repo, `release/` or
  `resources/`. Save data: `save.json` (envelope v5), `save.backup.json` (last known good), backups under
  `backups/{checkpoints,daily,pre-migration,pre-update,pre-import}/`, quarantine `save.corrupt-*.json`, `metadata/{install-state,migrations,updates}.json`,
  `settings.json`, `snapshots/` and `logs/`.
- **Installer/uninstaller/reinstall/upgrade never touch that folder.** Upgrades replace application files in place;
  uninstall removes app files, shortcuts and registry entries only (`deleteAppDataOnUninstall:false`). First launch of a
  different app version records a pre-update backup; first launch of a legacy bare save records an exact pre-migration
  backup before writing the migrated envelope.
- **`PB_USER_DATA=<absolute dir>`** overrides the entire profile root for QA/isolated runs. All destructive testing in this
  workflow uses fresh profiles under it; real player data is never used.
- **Legacy dev profile discovery:** a legacy `%APPDATA%\pocket-biomes` directory is discovered and **copied once** into an
  empty canonical profile (original untouched); if canonical already has player entries nothing is copied. `PB_USER_DATA`
  never triggers this discovery. The old packaged 0.1.0-qa base may itself write to either Electron-default location; with
  `PB_USER_DATA` both old and new use the same isolated root, which is what the upgrade E2E exercises.
- **`<installed exe> --profile-info`** is a read-only diagnostic: prints one JSON line
  `{appName, appId, appVersion, packaged, channel, userData, canonicalProfileDir, profileIsolated, legacyProfileCopied, saveSchemaVersion, saveFormat, contentVersion, contentFiles, appPath, exitAfterDiagnostic}`
  and exits before startup logging, legacy copy, single-instance locks or window creation. With no `PB_USER_DATA` it reports
  the canonical `%APPDATA%\Dioramates`; with `PB_USER_DATA` it reports that isolated root and creates nothing. The E2E uses
  this read-only output as the installed-exe default-profile proof.
- **Do not isolate by overriding `APPDATA` for a launched Electron app on Windows** — Electron's `appData` path is not
  reliably changed by that environment variable. Use `PB_USER_DATA` for anything that could write, and `--profile-info`
  for default-path identity.

## 6. QA builds: two distinguishable installers through the same production packaging config

| Role | Artifact | Version | Source | Built by |
|---|---|---|---|---|
| Older **QA** build | `release/qa/Dioramates-Setup-0.1.0-qa-x64.exe` | `0.1.0-qa` | **real prior code at base commit `e978a72babb22448b1d1c2feae5b7a8935bcc29c`** (pre-persistence, pre-localization: old UI, old save store writing bare v4 `save.json`/`save.backup.json`) | `npm run release:build-legacy-qa` (`tools/release/build-legacy-qa.mjs`) |
| New **final** build | `release/Dioramates-Setup-0.2.0-x64.exe` | `0.2.0` | current final source (`feat/persistence-release`, uncommitted integration worktree at build time) | `npm run dist` (`tools/release/release.mjs`) |

`release:build-legacy-qa` does **not** switch branches, create worktrees, stash, commit or push. It:

1. `git archive`s the base commit into gitignored `reports/tmp/release/qa-legacy-src/` (base `src`, `public`, `content`,
   `electron`, `tools`, root config files + the specific Studio-build imports: `docs/production/candidates`,
   `assets/creature/materials`, `assets/creature/appearance-recipes`, `assets/creature/curlet-hero.glb`,
   `assets/references`).
2. Stages the QA `package.json`: `version: "0.1.0-qa"` only; the `build` object is **copied verbatim from the final root
   `package.json`** (same NSIS flags, GUID, icon, shortcuts, templates). `node_modules` is a junction to this checkout's
   installed dependencies; the current `build/` resources (icon) are copied so the identical icon config resolves; the
   current `locales/` catalogs are copied only so the identical `extraResources` entry resolves (the old app never reads
   them — base has no localization). Evidence records the config SHA-256 (`config.buildSha256`) and base commit/tree.
3. Runs the installed Vite against the base sources, then the installed electron-builder
   `--win nsis --x64 --publish never` against the staging project (`release/win-unpacked` there is the old app).
4. Verifies the staged artifact (PE `0.1.0-qa`, `NotSigned`, embedded old app version, old dist/ resources) and copies it
   to `release/qa/Dioramates-Setup-0.1.0-qa-x64.exe`; writes `reports/production/release/qa-legacy-build.json` (base
   commit/subject/tree, config hash/object, old dist aggregate, artifact bytes/sha256/PE, steps, toolchain). The final
   `release/Dioramates-Setup-<version>-x64.exe` and all older artifacts are never touched. Staging is removed unless
   `--keep-src` is passed. Old app exe PE: `ProductVersion 0.1.0.0`, `FileVersion 0.1.0-qa`; Setup PE: both `0.1.0-qa`.

A QA staging mode that merely renames the current source was **not** used: the old installer is genuine prior code, so
the upgrade test exercises the real old runtime writing a real legacy save. `release:check` applies to the final stable
artifact only; the QA artifact is inspected with `release:verify --version=0.1.0-qa` and driven by the installed E2E.

## 7. Real installation / upgrade E2E: `npm run release:install-e2e`

```
node tools/release/install-upgrade-e2e.mjs
# options: --old-artifact=<exe> --new-artifact=<exe> --run-id=<id> --evidence=<json> --keep-installed --keep-data
```

[`tools/release/install-upgrade-e2e.mjs`](../../tools/release/install-upgrade-e2e.mjs) performs **actual installs** with real
silent NSIS flags and drives the installed executables (Playwright `_electron.launch({ executablePath })`). Fixtures come
from [`tools/release/qa-fixtures.mjs`](../../tools/release/qa-fixtures.mjs): a bare legacy v4 seed built from gameplay
`newSave()` with QA currency, plus corruption helpers (garbage overwrite, truncated prefix, orphan temp name). No fixture
or scenario contains real player data.

Isolation and safety:

- Install dir: `%LOCALAPPDATA%\Programs\Dioramates-QA-e2e-<runId>` via `/S /currentuser /D=<dir>` — a custom directory
  containing `Dioramates`, never the default `%LOCALAPPDATA%\Programs\Dioramates` (the existing local-install runtime and
  its shortcut stay untouched). The script aborts before installing if a Dioramates NSIS uninstall/install registry key,
  the isolated dir, a `Programs\Dioramates` Start Menu category or a Desktop `Dioramates.lnk` already exists.
- Profiles: `%LOCALAPPDATA%\Dioramates-QA-e2e-data-<runId>\profiles\<name>` via `PB_USER_DATA` for every launch of the old
  and new installed apps. `%APPDATA%\Dioramates` and `%APPDATA%\pocket-biomes` are digested before/after the whole run and
  must be byte-identical (the E2E fails otherwise). `--profile-info` runs read-only against the installed new exe.
- Shortcuts/registry: the pre-existing `Programs\Dioramates.lnk` (local runtime) hash/target is recorded and asserted
  unchanged; the installer-owned Start Menu category + Desktop shortcut + HKCU keys must all disappear on uninstall.
- Cleanup runs in all cases: tracked app PIDs are killed, the QA install is uninstalled (unless `--keep-installed`), the
  throw-away QA data root is removed after key artifacts are copied to durable evidence (unless `--keep-data`), and final
  state is recorded. Durable evidence: `reports/production/release/installation-verification.json`,
  `reports/production/release/install-e2e/screens/*.png`, `reports/production/release/install-e2e/artifacts/*.json|bin`.

Scenarios (details, expected values and actual results in [RELEASE_QA.md](RELEASE_QA.md)):

- **A — clean install of old QA + real UI persistence:** install `0.1.0-qa` to the isolated dir; verify installed exe PE,
  registry (`DisplayVersion`, `QuietUninstallString`, `InstallLocation`, shortcut names), Start Menu/Desktop shortcut
  targets, custom install dir; launch old installed exe on a fresh profile; real UI clicks
  `Start with a free egg` → `Take the egg` (onboarding egg), real Settings → Graphics chip click; graceful quit; assert
  bare v4 `save.json` + `save.backup.json` + `settings.json`; relaunch old exe → onboarding/egg/points + graphics quality
  restored.
- **B — rich legacy progression → real NSIS in-place upgrade → migration + new features:** fresh profile seeded with the
  legacy v4 QA seed (50,000 dew); old installed exe loads it; real Shop UI click buys a Meadow Egg; real old Player
  commands buy incubator slot / `tile:expand_meadow` / look `object:tree_round:autumn` / `capacity:1`, then place the
  meadow tile (layout change); wait real incubation, hatch the egg and rename the creature `QA Sprout`; quit. Assert the
  old app wrote a **bare v4** save (no envelope) and copy it to durable artifacts. Run the **new Setup over the existing
  old install in place** (`/S /currentuser /D=<same dir>`): installed exe hash changes to 0.2.0 NotSigned, registry
  `DisplayVersion 0.2.0`, shortcuts retarget to the installed exe. Launch new installed exe on the same profile: assert
  envelope v5 (`format`, `saveSchemaVersion`, `gameVersion`, `contentVersion`, `playerId`, payload v4), exact
  `backups/pre-migration/` + `backups/pre-update/` raw legacy copies, `metadata/migrations.json` 4→5 ok,
  `metadata/install-state.json`/`updates.json`, progression intact in payload + UI (points/lifetime, creature id/name,
  placed tiles, slot, owned looks, onboarding), `--about` version 0.2.0 + honest unconfigured update state + export/import/
  open-folder actions; live language switch (→ Thai persisted, English About screenshot when machine default differs),
  real Graphics chip change persisted; a new `tile:expand_path` purchase in the new runtime; graceful quit → envelope
  revision advances, `save.backup.json` + checkpoints + daily are valid envelopes, still exactly one migration. Relaunch
  new exe with no flags/seeding → Thai language, chosen graphics quality, creature/placed/purchased state persisted, no
  re-migration (playerId/createdAt stable).
- **P — default-profile proof (read-only):** installed new exe `--profile-info` with no `PB_USER_DATA` → one JSON line
  reporting `userData = %APPDATA%\Dioramates`, `canonicalProfileDir Dioramates`, `profileIsolated false`,
  `appVersion 0.2.0`, `saveSchemaVersion 5`, `saveFormat dioramates.save`, digest contentVersion, `appId`, `channel local`;
  with `PB_USER_DATA=<probe>` the same diagnostic reports the isolated root and creates nothing. Real profile digests
  unchanged at this point and at cleanup.
- **C — idempotent migration of the real old-app legacy save:** fresh profile with the durable old-app-written bare v4
  save → launch new installed exe → envelope v5 + one pre-migration + one pre-update backup (both exact old bytes) +
  progression intact, points within passive-accrual tolerance; graceful quit; relaunch → still one migration backup/log
  entry, stable playerId/createdAt, monotonic revision, unchanged creature/placed/slot state, transaction receipt count
  unchanged, lifetime/points show no duplicated reward (passive only).
- **D — corrupt primary → last-known-good recovery:** on the upgraded profile, overwrite `save.json` with invalid-JSON/
  invalid-UTF-8 garbage while `save.backup.json` (envelope) is valid; launch new installed exe → no recovery gate, game
  resumes the backup's creature/placed/onboarding state (not fresh: legacy points were 50,000), primary replaced by a
  valid envelope continuing the same playerId/revision, damaged bytes preserved byte-for-byte in a new
  `save.corrupt-*.json`, `save.backup.json` remains valid. Screenshot captured.
- **F — interrupted write (truncated envelope prefix + orphan atomic-write `.tmp`):** fresh profile seeded with a valid
  envelope, baseline launch with a real purchase + graceful quit so checkpoints/daily/last-good exist; then truncate the
  primary to a prefix of the real envelope (~37%) and drop an orphan `save.json.<pid>.<ts>.<hex>.tmp` partial; launch new
  exe → recovers from the valid backup, no gate, progression resumes, primary valid envelope, quarantine equals the exact
  truncated bytes, orphan temp never consumed as primary/backup (removed or left untouched). Screenshot captured.
- **G — newer-schema protection (extra):** profile whose only file is an envelope with `saveSchemaVersion: 6`; launch new
  exe → recovery gate with `data-recovery-status="newer-schema"`, UI inert, primary byte-identical after launch and after a
  further wait (no periodic overwrite), no quarantine file, no backup created, single retry-style action (no fresh-start
  overwrite offered). Screenshot captured.
- **E — uninstall preserves data → reinstall recovers:** after D on the upgraded profile, snapshot player-owned profile
  digest + envelope; real silent uninstall (`Uninstall Dioramates.exe /currentuser /S`); assert exit 0, install dir gone,
  both HKCU keys gone, installer-owned Start Menu category + Desktop shortcut gone, pre-existing local-runtime shortcut
  unchanged, `save.json` + vault/metadata + profile player-owned files **byte-identical**; real reinstall to the same dir;
  assert new registry/shortcuts; relaunch re reinstalled exe on the untouched profile → version 0.2.0, garden recovered
  (QA Sprout, placed tiles, purchased `expand_path`, points), Thai language + chosen graphics + playerId persisted,
  envelope healthy. Cleanup's final uninstall repeats the byte-identical profile check.

The JSON report lists every check with its measured detail, artifact copies with SHA-256, screenshots with SHA-256,
installer/uninstaller runs, process launches, and cleanup state; `pass` is true only when every check passed and cleanup
succeeded. Any failing scenario is reported with its exact failure — never downgraded silently.

## 8. Updates, signing, publishing and `app-update.yml`

- **Manual in-place updates are the supported path:** run the newer `Dioramates-Setup-<semver>-x64.exe` over the installed
  version. It upgrades in place and preserves `%APPDATA%\Dioramates`; first run of the newer app records a pre-update
  backup and migrates older saves if needed. `prepareForUpdate()` + `metadata/pending-update.json` implement the guarded
  "flush → validate → pre-update backup → launch verified installer → quit" path used by the optional online updater.
- **Optional online checking is explicit-feed only and unconfigured by default:** `DIORAMATES_UPDATE_FEED_URL` selects a
  real feed (`electron/update-service.cjs`); with no feed the About panel reports the honest unconfigured/manual state and
  offers no install action. No endpoint, credentials, certificates or release assets are invented; nothing auto-downloads or
  auto-applies. **Do not claim online self-service updates until a real hosted, signed feed and hosted E2E exist** (BL-0057).
- **`app-update.yml` is not used.** electron-builder auto-generates `resources/app-update.yml` from the git remote
  (`provider: github`, owner/repo) during packaging even though this workflow always passes `--publish never`. The runtime
  updater deliberately does **not** read it and `electron-updater` is not wired; it is an inert electron-builder artifact.
  Do not treat it as a configured update channel. (If a future release disables auto-detection, keep this documented.)
- **Signing:** no code-signing certificate, timestamp authority or publisher identity is configured. Both the Setup
  executable and the packaged app exe are Authenticode **`NotSigned`**; the manifest and release notes state this and the
  installer gate requires `NotSigned` for the local candidate. Windows SmartScreen / "unknown publisher" warnings are
  expected for unsigned installers. Never instruct players to bypass security policy. Signing, timestamping and
  verification are owner/infrastructure decisions outside this local workflow; after signing, update `release:check`
  policy and evidence deliberately (do not silently drop the unsigned assertion).
- **Publishing/upload/commit:** never performed by these tools. `release/` is gitignored and is not a version-control
  deliverable; the manifest, notes, evidence and docs are the durable records. Public GitHub snapshot publication is a
  separate owner-authorised process (`docs/publishing/`).

## 9. Release checklist (next version)

1. Bump root `package.json` `version` + both `package-lock.json` version fields; update curated copy in
   `tools/release/notes.mjs`; bump `SAVE_SCHEMA_VERSION`/migrations only with at least a MINOR version and tests.
2. `npm run check` green (typecheck, validate, format, schemas, bible, skills, i18n, tests).
3. If the app icon changes: edit `build/icon.svg`, run `npm run release:icon`, review `build/icon-256.png` at 256 px.
4. `npm run dist` → new `release/Dioramates-Setup-<version>-x64.exe`; check build-evidence exit 0 and the printed
   artifact size/SHA-256/PE facts. Older artifacts remain.
5. `npm run release:check` (full, without `--skip-tests`) → passed; manifest `validation.status=passed`, notes updated,
   report saved. If any source/dist changed after the build, rebuild and rerun — never edit the manifest by hand.
6. `npm run release:install-e2e` with the old QA artifact + new final artifact → all checks pass; record artifact hashes,
   counts, scenarios and limitations in `docs/release/RELEASE_QA.md` and `installation-verification.json`.
7. Refresh evidence tables/hashes in `docs/release/RELEASE_WORKFLOW.md` / `RELEASE_QA.md`; commit manifest, notes,
   evidence, docs, icon/tooling and source in the release commit (never `release/` artifacts, never real profiles).
8. Human gates remain separate: Thai native/visual human review, art/PO acceptance, signing credentials, hosted feed and
   full performance soak are not implied by an automated release gate.

## 10. Evidence map

| Path | Content |
|---|---|
| `reports/production/release/release-manifest.json` (+ copy under `release/`) | canonical manifest: product/version/signing/source/build/dist/runtime (schema/content/locales)/installer facts/unpacked/validation/limitations |
| `reports/production/release/RELEASE_NOTES.md` (+ `release/RELEASE_NOTES.md`) | generated human release notes: facts, highlights, install/upgrade/uninstall, version policy, honesty notes, validation status |
| `reports/production/release/release-check.json` (+ `release/release-check.json`) | every gate check with detail, tests summary, schema dry-run, summary/pass |
| `reports/production/release/build-evidence.json` | preflight + build + builder + artifact/unpacked checks for the last `npm run dist` |
| `reports/production/release/qa-legacy-build.json` | provenance of the `0.1.0-qa` legacy installer (base commit, identical config hash, old dist, artifact facts) |
| `reports/production/release/installation-verification.json` | real installed A–G + P checks with measured details, artifact copies/screenshots SHA-256, installer/uninstaller runs, cleanup + real-profile guards |
| `reports/production/release/install-e2e/screens/` | real screenshots captured from installed executables (About/Updates, language, graphics, recovery, gate, installer/game states) |
| `reports/production/release/install-e2e/artifacts/` | durable copies of test-only save artifacts: bare legacy v4 written by old app, migrated envelope v5, pre-migration backup, quarantined damaged bytes, etc. |
| `reports/production/release/qa-fixtures/` (if generated) | sample legacy v4 seed, representative envelope v5, garbage/truncated corrupt-primary samples (test-only) |
| `reports/tmp/release/` (ignored) | build/builder/gate/E2E logs, full dist file hashes, QA staging source, pre-existing probe scratch |
| `docs/release/RELEASE_QA.md` | human QA record for the installed tests, exact hashes, observed results, limitations, residual open items |

## 11. Residual limitations / open items (0.2.0 local candidate)

- **Unsigned** (`NotSigned`) local candidate; no signing/Authenticode chain, no SmartScreen reputation. Not published.
- **No hosted update feed / online self-service update path** exercised; About's unconfigured/manual state and the manual
  installer are what was verified. `app-update.yml` is inert (see §8).
- **Windows 11 x64** only: NSIS x64 per-user assisted install tested. Not tested: macOS/Linux installers, ARM64, MSI/MSIX,
  per-machine/all-users installs, app-store channels, code-signed installer behavior.
- **Installer UI** language: en_US + th_TH bundled; on this test machine the installer UI is the OS-language default;
  per-language installer chrome screenshots were not captured (game UI Thai/English was exercised in the installed app).
- **Tray:** the installed E2E asserts the versioned About panel, `pb:app-info`, PE metadata and registry; OS-drawn tray
  tooltip/menu pixels are not captured by the installed E2E (shell/tray unit + dev-runtime evidence and code assertions
  cover the tray strings; treat OS-drawn tray screenshots as human-review evidence if required).
- **Real-profile legacy copy** (`%APPDATA%\pocket-biomes` → `%APPDATA%\Dioramates`) is covered by unit tests and
  `--profile-info`/read-only guards; the destructive E2E intentionally never launches against real default profiles.
- **Update-install lifecycle with a real hosted feed, rollback to a previous version, and online self-update** are not
  exercised here; the in-place *manual* upgrade (old→new) is. Downgrade protection is covered by the newer-schema gate (G)
  and unit tests, not by installing an older Setup over a newer profile.
- Performance budgets/soak, Thai native human review and art/PO approvals are separate tracks and are not implied by this
  release gate.
