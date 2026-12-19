# Persistence, Versioning, Installation and Update — Implementation Report

Date: 2026-12-18 (+07) · Branch: `feat/persistence-release` (from `feat/localization` HEAD `b1c6b6cc`; local `main` remains
`e978a72b`, untouched) · Status: **engineering implementation complete on the task branch; final installer/install-QA
facts below are the release-engineer's recorded run on the frozen tree. NOT merged to `main`, NOT pushed, NOT signed, NOT
published, NOT a public release approval.** Human Thai/visual review, signing, hosted feed and full FPS soak remain open
(§9).

Normative rules: [Save and Release Standard](SAVE_AND_RELEASE_STANDARD.md) · [Architecture](ARCHITECTURE.md) · [ADR 0070](../../bible/decisions/0070-persistence-release-architecture.md).
Release procedure/QA: [RELEASE_WORKFLOW.md](../release/RELEASE_WORKFLOW.md) · [RELEASE_QA.md](../../reports/production/release/RELEASE_QA.md).

## 1. Status at a glance

| Item | Value |
| --- | --- |
| Application version | **0.2.0** — root `package.json`, Electron `app.getVersion()`, PE ProductVersion/FileVersion, installer artifact, tray/About, release manifest/notes checked for consistency |
| Save schema version | **5** (`format: "dioramates.save"`; `electron/save-schema.cjs`) |
| Persisted payload contract | PlayerSaveData **v4** wrapped in the v5 envelope; renderer `parseSave` remains the in-game normalizer |
| Content catalog version | **`sha256:44afaa1a5502de04`** (deterministic digest of 23 canonical `content/**/*.json`; independent of app/save versions) |
| Release channel | `local` (engineering/QA build; no stable/beta public channel has been approved, signed or published) |
| Installer (final, rebuilt on frozen tree at 19:20:22 +07) | `release/Dioramates-Setup-0.2.0-x64.exe` — **466,727,798 B**; SHA-256 **`3af176f3470d3abdad2a9fb5a99dc21223637bc99329708da8113c5b3caa4151`**; PE ProductName Dioramates, ProductVersion/FileVersion 0.2.0, **NotSigned**; embedded dist 226 files / 536,809,586 B matching current source dist aggregate `159f8359209d140bd0e519cffb3d0f68466f0ce7d8630f62e45f4cc443bfa5f6` |
| Legacy QA installer (prior code `e978a72b`, same NSIS pipeline, version `0.1.0-qa`) | `release/qa/Dioramates-Setup-0.1.0-qa-x64.exe` — 466,507,058 B; SHA-256 `9833cd670cc376205a787d846b8c1fdfd677dcdbfa4ab0363af0682d3a894c4b`; NotSigned |
| Actual player save location | `%APPDATA%\Dioramates\save.json` (Electron `app.getPath('appData')/Dioramates`), never install/repo directory; isolated tests use explicit `PB_USER_DATA` |
| Install location | User-chosen per-user folder; default `%LOCALAPPDATA%\Programs\Dioramates`, in-place upgrade same identity; uninstall preserves `%APPDATA%\Dioramates` |
| Automated gate | `npm run check` exit 0 — **120 test files / 1,456 tests** (includes 114 new persistence/update/version tests); details §4 |
| Real installed QA | **PASS — 140/140 checks, exit 0**, installed A–G + P run `final-20261218-1952` on the frozen final artifact (real NSIS install/upgrade/uninstall/reinstall, isolated profiles, real profiles untouched); see §6, [RELEASE_QA.md](../../reports/production/release/RELEASE_QA.md) and `reports/production/release/installation-verification.json` |
| Blockers / human decisions | BL-0056 signing; BL-0057 hosted/signed online feed + baked URL (manual update path complete); BL-0058 full candidate FPS/soak matrix; BL-0059 Thai/visual review; BL-0060 channel/public distribution; owner review/merge/push |

No `approved/` file was edited, no approval status set, no real developer/player profile was used for destructive tests,
and no pre-existing untracked tree GLBs/reference PNG were staged or committed.

## 2. What was delivered (requirement traceability)

| # | Requirement | Implementation / evidence |
| --- | --- | --- |
| 1 | Separate app files and player data; OS Electron paths; install/upgrade/rebuild/uninstall/move/reinstall never reset data; dev/test isolated; stable identity | `electron/app-info.cjs` + `main.cjs` canonical `%APPDATA%\Dioramates`; `PB_USER_DATA` fail-closed isolation; read-only `--profile-info`; one-time copy of legacy `%APPDATA%\pocket-biomes` into empty canonical profile leaving originals; NSIS per-user/chosen dir with `deleteAppDataOnUninstall:false`; installed E/P flows prove app files≠profile; no saves under repo/install |
| 2 | Persist all actual player-owned state; no transient runtime objects; no invented gameplay | Envelope payload v4 preserves points/lifetime/unlocks/onboarding/watermark, receipts, gacha wallet/history/counters, roster (species/variant/rarity/name/tile/active/skin), owned tiles/objects/skins + placements, collection tier/slots, object variants, journal/biography/milestones/snapshots, celebrations/trial optional state, gameplay settings; shell settings remain shell settings. Audit + round-trip/legacy/progression tests (`persistenceRelease`, `saveSchemaMigration`, existing economy/gacha/journal/snapshot suites); installed B/C carry rich progression across upgrade |
| 3 | Central versioned schema with independent app/save/content versions, stable IDs, no translated names/positions as identity | `save-schema.cjs`: `{format,saveSchemaVersion,gameVersion,contentVersion,playerId,createdAt,updatedAt,revision,payload}`; playerId `pl_<24hex>` once; createdAt preserved; revision increments only on write; content digest deterministic; IDs untouched by labels; `tests/appInfo.test.ts` + migration suite |
| 4 | Reliable saves: autosave/debounce/periodic/critical/settings/exit/update; atomic; no partial/concurrent corruption; single-writer; no per-frame serialization; not shutdown-only | Renderer: value/offline/capacity commit via `pb:save-sync` receipt boundary; non-critical 450 ms trailing debounce; 20 s periodic autosave; forced graceful-exit save; hide flush; main quit/update/export/import `flush-request/ack` handshake; import-reload + update-launch write fences. Store: unique temp+fsync+atomic rename; rotating previous good primary; single-instance lock + sole main writer + trusted-sender IPC; import/update busy guards + one-time token. Tests: `persistenceRelease` interrupted write/import, `saveStore` (18 existing), real Electron flow + installed F/D/E |
| 5 | Rotating backups + recovery; bounded retention; load primary→valid backups→older compatible; inform player; preserve corrupt; never silently reset; explicit fresh confirmation; Thai/English | `save-backup.cjs` (`BackupVault`) + `persistent-save-store.cjs`; last-good `save.backup.json`; bounded checkpoints 8 / daily 7 / pre-migration 5 / pre-update 5 / pre-import 3; order last-good→checkpoints→daily→pre-*; byte-verified `save.corrupt-*.json`; `recovery` statuses drive localized gates/toasts; fresh only for `unreadable` + verified quarantine click. Tests `saveBackupVault` 5 + `persistenceRelease` recovery cases; real Electron recovery smoke + installed D/F; Thai/English `shell.recovery.*` + toasts in both catalogs |
| 6 | Permanent migration framework: detect, validate original, pre-migration backup, sequential, validate migrated, commit only after success, record, recover on failure, multi-version, deterministic/interruption-safe, no duplicate rewards, newer-schema protection | `save-migrations.cjs` frozen registry v1→v2→v3→v4→v5 + future envelope steps; Zod-equivalent legacy validation; pure defensive transforms; pre-migration exact copy then one atomic write; failure leaves original + `migration-failed` retry gate; audit `metadata/migrations.json`; 81 tests include legacy payload equality, v5→v6→v7 future chain, injected failures, newer v6/v99 no-mutation, retry/idempotence, no-grant; real installed B/C; localized newer/migration screens |
| 7 | Future content compatibility: additive defaults, ownership preserved across renames/removals, aliases/mappings, safe placeholders, no silent deletion/rarity change, definitions vs ownership | Stable IDs in payload; content digest alone never rewrites ownership; rules in Standard §10 + Bible 08, DoD; additive defaults/normalization tested by existing content/economy/gacha suites; unknown definitions handled by existing localized safe fallbacks; explicit mapping/migration required for removals (no implicit conversion); release check validates content IDs/i18n |
| 8 | Economy/progression updates preserve progression; conversions/compensation explicit/audited/non-duplicating; offline rules preserved; clock/invalid timestamps; install time never createdAt | Migrations pure/grant-free; existing offline/clock tests (clock rollback, offline grant, receipts/idempotency) remain green; envelope createdAt from first save/migration of legacy, never install metadata; content digest doesn't mutate; no currency/compensation logic added; installed B checks Dew/creatures/tiles/slots/receipts after upgrade |
| 9 | Central SemVer app version; consistent across Electron/installer/exe/Settings/tray/manifests/notes; secure preload/bridge | package.json `0.2.0` single source; Electron `app.getVersion`; builder/PE/artifact names derive; `save-schema`/`app-info` drive schema/content; About via real `pb:app-info`; release-check validates PE/product/version/icon/resources/manifest; `appInfo` test checks NSIS config/version/artifact template; installed About shows 0.2.0 |
| 10 | Tray tooltip includes installed version; version info entry; language updates; no duplicate actions; only real update actions | `buildMenu()` top clickable version entry `DIORAMATES v{version}` → native localized About/version dialog; tooltip `DIORAMATES v{version}` refreshed in `rebuildMenu` on language/settings changes; existing show/hide action relabelled Open Game when hidden; new Settings + Check for Updates use tray→renderer `pb:ui-command`; existing actions preserved; no fake auto-update/downgrade action. Tooltip/menu labels verified by code + UI command evidence; OS-drawn tray pixels capture limitation recorded §7/§9 |
| 11 | Settings About & Updates cozy UI: name/version/channel/update state/available version+notes; check/install/export/import/open folder; advanced schema/content diagnostics in fold; Thai+English; existing UI preserved | Settings→Window bottom section built by UI agent (`index.ts`/`viewModel.ts`, 78 `ui.settings.about.*` keys per locale): real `getAppInfo`, real unconfigured Check, available/downloading 42%/installing/ready/up-to-date/error matrix, user-controlled Install, Export/Import/Open folder, accessible inline confirm, localized notices, collapsible Technical details; 4 tabs/Graphics default/40px targets/mini fit verified. UI runtime **51/51 checks, 16 captures, 0 errors** (`reports/production/about-updates/evidence.json`) |
| 12 | Real Windows installer (NSIS), stable id/product/icon, Start Menu/optional desktop shortcut, uninstall, clean install & in-place upgrade, stable data, naming, extensible | electron-builder NSIS x64 + original icon (`build/icon.svg`, png/ico, `make-icon.mjs`), stable `appId`/productName/publisher, assisted per-user install, changeable directory, Start Menu + desktop shortcut, HKCU uninstall entry, `Dioramates-Setup-${version}-${arch}.exe`, English/Thai installer resources, `deleteAppDataOnUninstall:false`; portable target retained; `npm run dist`; real silent install/uninstall probe + installed A/B/E evidence |
| 13 | Manual in-place updates mandatory/offline; online only if real infrastructure, no fabricated endpoints; verify manual update, document remaining online setup | Manual NSIS upgrade from prior-code 0.1.0-qa → final 0.2.0 verified in installed B; data preserved/migrated; `update-service.cjs` real bounded SemVer/feed/download/progress/SHA-256 client but **unconfigured by default**; no endpoint/credentials/certs/releases fabricated; About/tray honest unconfigured/manual guidance; exact online remaining setup in Standard §9 + BL-0057; electron-builder app-update.yml/electron-updater unused |
| 14 | Safe update lifecycle: flush/validate/pre-update backup/validate package/graceful close/install/launch/schema check/migrate/validate/resume; no critical transaction interruption; player-controlled; failure preserves data; no unsafe downgrade | `installAvailableUpdate()`: verified download (SHA-256/size) → renderer flush → current save validation → `prepareForUpdate` exact pre-update backup + pending marker → spawn verified installer interactively → quit; next launch install-state/update log, migration/validation/resume; refuses newer-schema primary; failure before launch leaves app/save; update writes fenced. Unit tests cover prepare/complete; manual installed upgrade verifies relaunch/migration; online installer-launch path tested only against deterministic IPC/main-process fixtures, not a real hosted feed/exe (honest gap, BL-0057) |
| 15 | Export/import backups: complete portable, metadata/schema, validate imports, incompatibility, pre-replace backup, explicit overwrite confirm, preserve on failure, size/malformed limits, secure IPC, no logs/secrets/machine paths, cross-computer, no cloud | Strict five-field `dioramates-backup` v1 with embedded verified snapshot data URLs; 48 MiB limits; atomic chunks; main-owned native dialogs; validate container/envelope/schema/migrations; one-time 5-min token; inline confirmed summary + Cancel/Escape/discard; pre-import backup/quarantine; offload sides; atomic write; identity/revision continuation; import fence+reload; no logs/shell settings/feed/paths; tests `saveSchemaMigration` portable suite, `persistenceRelease` export/import & failure; UI confirms real unconfigured/apply flow through main stubs (native dialogs/real file not driven in UI harness); not cloud/tamper-proof |
| 16 | Security/reliability: secure IPC, validate saves/imports/paths/payloads/update metadata/integrity; no false tamper-proof claim; unsigned warning docs | Trusted-sender checks for save/settings/backup/update/folder/new IPC; no renderer paths; dialog-owned paths; one-time capability tokens; bounded manifest/installer/backup sizes; HTTPS feed (loopback QA only), mandatory SHA-256; update never auto-applied; unsigned `NotSigned`/SmartScreen documented in Standard/backlog/QA; local saves explicitly not tamper-proof (Standard §12) |
| 17 | Performance: no FPS drops/stutter/excess writes/main-thread blocking/unbounded backups/memory leaks/per-frame serialization; compare baseline; compatible quality/fps/power/long idle | No render-loop changes/serialization; 450 ms debounce + 20 s periodic + forced exit; sync only value/exit/update/export/import; legacy vs envelope microbench saved (`reports/production/persistence/performance.json`): save p50 2.47→2.77 ms, p95 3.68→4.18 ms, load p50 0.08→1.72 ms once/launch, serialization p50 0.019 ms for 9,542 B, 80 writes keep 1 last-good+3 checkpoints+1 daily, continuous burst 200 events→1 write; backup retention bounded/tested; full packaged FPS/soak matrix not rerun (BL-0058), no new FPS claim |
| 18 | Automated tests: creation/load/round-trip/autosave/atomic/concurrency/backups/corruption/multi-version migrations/failure/future/deprecated content/currency/creature/habitat/world layout/settings/export-import/unsupported newer/duplicate rewards/version consistency; all existing tests pass | 120 files / 1,456 tests pass (`npm run check` exit 0); new: `saveSchemaMigration` 81, `persistenceRelease` 16, `saveBackupVault` 5, `updateService` 7, `appInfo` 5 = 114; existing 1,342 incl economy/gacha/journal/capacity/snapshot/settings/localization/saveStore all green. Future/deprecated content: additive design + existing content/fallback tests + migration unknown-field tests; no content deletion was performed. Details §4 |
| 19 | Mandatory real installation verification A–F (clean/relaunch, in-place upgrade, legacy migration, corrupt-primary recovery, uninstall/reinstall, interrupted save), never real dev save; blocker if unavailable | Old prior-code QA installer + final installer through same production NSIS pipeline; real installed A–G/P run with isolated PB_USER_DATA — **PASS 140/140 checks, exit 0** on final artifact, recorded in §6/[RELEASE_QA](../../reports/production/release/RELEASE_QA.md). Real Windows host present; installs executed; unsigned only |
| 20 | Release automation commands (`build`, `test`, `dist`, `release:check`), validate version/schema/migration/content IDs/localization/tests/installer/assets/integrity, manifest/release notes, no publish | `npm run build`/`test`/`check` preserved; `npm run dist` production wrapper; `npm run release:check` full release gate (version/NSIS/icon/schema+migration plan/content/localization/full tests/artifact PE/signing/resources/dist binding/manifest/notes/evidence); `release:verify`; old portable helpers retained; no sign/tag/push/upload; manifest/release notes under `release/` + reports |
| 21 | Docs/permanent rules: Bible, AGENTS, architecture, ADR, DoD, release workflow, content standards; permanent Save and Release Standard; PLAYER PROGRESSION IS SACRED; final report | New [Standard](SAVE_AND_RELEASE_STANDARD.md), [Architecture](ARCHITECTURE.md), this report, ADR 0070, [RELEASE_WORKFLOW](../release/RELEASE_WORKFLOW.md), [RELEASE_QA](../../reports/production/release/RELEASE_QA.md); AGENTS permanent rules + commands + map + status; Bible 08/09/10 + README + ADR index; BACKLOG BL-0055–0060; NEXT_ACTION; INTEGRATION-STATUS; publishing policy/manifest sync for locales/public fonts/build/evidence |

## 3. Key implementation decisions and honest limits

* The existing `SaveStore` atomic/quarantine foundation and the in-renderer PlayerSaveData v4 contract were **extended, not
  replaced**. `PersistentSaveStore` is the single production repository used by main; the old class remains for focused
  legacy tests. `parseSave` still normalizes optional v4 gameplay state at boot; shell migrations are structural,
  grant-free and validated against the same payload guard.
* Main owns schema detection, migration, backups, dialog paths, import tokens and update download/launch. Renderer never
  receives an arbitrary filesystem path; new IPC checks the sender is our own window document. The export/import/update
  flows remain player-controlled and offline-safe; there is no cloud sync, account, telemetry or background check.
* Save identity is independent of install location and of npm package `name` (`pocket-biomes`). The NSIS product/app
  identity remains `Dioramates` / `com.dioramates.pocketbiomes`; version 0.2.0 is centralized only in package.json/Electron.
* Online self-service remains **deliberately unconfigured**; the feed client is implemented and unit-tested against
  loopback HTTP fixtures, but no hosted release exists. The honest user-facing state is the manual-installer guidance.
* UI runtime evidence uses real built renderer, preload and real `getAppInfo`/unconfigured check/tray UI commands; for
  deterministic available/downloading/export/import/apply-failure states, main-process IPC handlers were stubbed at the
  Electron `ipcMain` seam while renderer→preload→IPC stayed real (boundary recorded in `evidence.json`). Native OS
  Save/Open dialogs and a real downloaded installer launched from the online path were not driven in that harness; store,
  update-service and installed manual-upgrade tests cover those lower-level behaviours. No claim is made beyond this.
* Full packaged FPS/soak matrix was not rerun; no new FPS claim. Existing baseline 59.96 vs 59.95 FPS belongs to the prior
  localization commit. Persistence microbenchmark + design/no-render-loop-change are the performance evidence here.
* The 0.2.0 installer is **NotSigned**. SmartScreen/"unknown publisher" warnings are expected; code signing is an open
  release blocker (BL-0056), not silently worked around. No public push/tag/sign/publish was done.
* `publishing/policy.json` was updated to include `locales/`, `public/fonts` and `build/` as project files, and the excluded
  asset manifest was regenerated because committing localization catalogs/fonts/evidence exposed a pre-existing
  integration gap in the full check (tracked locales were not classified). The lightweight `repo:publish` snapshot path
  was not run; it is not the installer/update distribution channel.

## 4. Automated verification

Final full gate on frozen source (release engineer's `npm run release:check` invokes `npm run check`; see `reports/production/release/release-check.json`):

* `npm run check` — **exit 0; 120 files / 1,456 tests passed** (typecheck, content validate, format check, schemas check,
  Bible check, skills verify, i18n check, Vitest).
* New automated coverage:
  * `tests/saveSchemaMigration.test.ts` — **81 tests**: envelope build/validate, metadata/revision/playerId, legacy
    v1/v2/v3/v4 fixture migrations with TS `parseSave` payload equality, differential fuzz (5,642 single-field mutations,
    zero schema acceptance/payload mismatches for v1–v3; v4 payload-neutral wrap), future v5→v6→v7 chain, newer-schema
    v6/v99 no-mutation, malformed/tampered/truncated inputs, injected step failures, identity-change rejection, idempotent
    reruns, portable backup container build/parse (paths/logs/settings excluded, oversized/extra-field/tampered rejected,
    data-URL snapshot payload accepted only through injected validator), summaries/sanitized metadata.
  * `tests/persistenceRelease.test.ts` — **16 tests**: fresh envelope/identity/revision/app/content version independence,
    last-good rotation, legacy v4/v1 migration + exact backups + idempotent reopen, newer-schema write/import/export/
    reject/update refusal with bytes untouched, injected migration failure + retry/no duplicate reward, corrupt primary
    recovery last-good→checkpoint/daily, unreadable+verified quarantine→explicit fresh only, renderer-rejected fallback
    without replaying same bytes, bounded checkpoint/daily retention, update prepare/complete lifecycle, confirmed import
    with pre-import backup + failed write preserving old primary, interrupted primary save, export payload with embedded
    snapshot/no paths/settings, snapshot GC protecting pictures referenced only by envelope backup vaults.
  * `tests/saveBackupVault.test.ts` — **5 tests**: atomic category writes, last-good/checkpoint/daily/pre-* ordering,
    retention 8/7/5/5/3, first-of-day semantics, unknown/quarantine/foreign files never pruned, write-failure cleanup.
  * `tests/updateService.test.ts` — **7 tests**: SemVer precedence, HTTPS-only feed (loopback QA exception), no invented
    endpoint/unconfigured state, strict manifest/release selection, real loopback HTTP check/available/up-to-date,
    download progress/.part/SHA-256/size verification/ready-to-install idempotence, checksum/size/HTTP failures cleanup,
    bounded error states.
  * `tests/appInfo.test.ts` — **5 tests**: package SemVer 0.2.0 + appId/productName/NSIS/icon/scripts consistency,
    schema/migration plan completeness, deterministic content-only digest independence, canonical profile resolution +
    PB_USER_DATA override, one-time legacy copy leaving originals/nonce-canonical state untouched.
* Existing suites: **1,342 baseline tests remain green**, including `saveStore` (18), `snapshotMediaStore` (11),
  `shellLocalization` (6), economy/gacha/journal/capacity/offline-clock/transactions/player UI tests and content/Bible/
  skills tests. UI agent targeted 64/64 player UI + shell tests; migration/persistence related suites 157/157 together.
* Localization: `i18n:check` PASS — **1,626 English keys / 1,626 Thai keys across 26 catalogs each**, 100% both, 0 unused,
  0 hardcoded UI hits; 78 new `ui.settings.about.*` keys per locale + new shell tray/version/recovery/dialog keys;
  canonical brand+version tray template `shell.tray.tooltip` is explicitly allowlisted as identical (`DIORAMATES v{version}`)
  with rationale in `locales/i18n.config.json`. Human Thai review remains pending (BL-0059/BL-0052).
* `npm run build` ✓ (Vite; pre-existing large-chunk warning only). `npm run release:check` and installed QA results are in
  §6 and `release-check.json`/`RELEASE_QA.md`.

## 5. Real Electron runtime evidence (before install)

Lead persistence smoke on real Electron 45.7.0 dev runtime + built dist, isolated Low-integrity staged `PB_USER_DATA`,
`--no-sandbox` harness workaround (shipped app/installed QA keeps sandbox; see release QA):

1. Fresh profile → real onboarding buttons (`Start with a free egg` → `Take the egg`) → primary is `dioramates.save`
   schema 5 revision 2, `onboarding: hatching`, 1 egg, payload version 4; `save.backup.json` exists; `backups/checkpoints`,
   `backups/daily`, `metadata/install-state.json`; **0 renderer/page errors**.
2. Graceful quit → revision 3; backup onboarding hatching (forced exit save/rotation).
3. Relaunch → onboarding hatching, 1 egg persisted. Corrupt/truncate primary → relaunch recovers last-good: onboarding
   hatching, 1 egg, toast "Welcome back — we restored your last good garden.", exactly one `save.corrupt-*.json`, primary
   equals last-good; 0 errors.
4. Newer-schema primary (`saveSchemaVersion: 6`, bytes untouched) → relaunch gate `data-recovery-status="newer-schema"`,
   `#pb-ui` inert, text includes "newer version", primary byte-identical; 0 errors.
5. `getAppInfo` via real bridge returns `{appName:'DIORAMATES', version:'0.2.0', channel:'local', packaged:false,
   saveSchemaVersion:5, contentVersion:'sha256:44afaa1a5502de04', ...}`; `--profile-info` prints one JSON line and exits 0
with no profile side effects (no files/logs/metadata written; an explicitly supplied absent PB_USER_DATA directory is created empty; no PB_USER_DATA prints canonical `%APPDATA%\Dioramates`).

About & Updates / save-backup UI runtime (UI agent, real Electron dev runtime on final built dist, isolated staged profiles):
**51/51 checks passed, 0 console errors, 0 page errors**, 16 screenshots. Covers Graphics default intact (4 tabs, 4 presets +
Adaptive On/Off, About absent), tray `open-settings` → Window/About at top of sheet, real `getAppInfo`, real
`Check for updates` unconfigured guidance and re-enabled Check, deterministic available/downloading 42%/ready/up-to-date/
error/install-approval/failure states, Export success/cancel/failure + Open folder notices, Import cancel/incompatible/
unreadable/confirm dialog/Escape token discard/Cancel/apply busy/apply failure/apply success→real reload, Thai/English
reactive localization, 40px buttons/no horizontal overflow beyond pre-existing 1px Window header, safe technical detail in
diagnostics only. Evidence: `reports/production/about-updates/evidence.json`, screenshots §7. Native dialogs and real
downloaded online installer were **not** driven in this harness (stub boundary documented in `evidence.json`).

## 6. Real Windows installation, upgrade, migration, recovery, uninstall and reinstall verification

**Final installed run:** `node tools/release/install-upgrade-e2e.mjs --run-id=final-20261218-1952` against the real NSIS
artifacts on this Windows 10/11 host — **exit 0, 140/140 checks passed, 0 failed**, ~430 s wall. Both apps were launched
from their real installed executables via Playwright, with fresh isolated `PB_USER_DATA` profiles under the QA data root;
installs used real silent NSIS flags and an isolated custom install directory under `%LOCALAPPDATA%\Programs`, never the
pre-existing local runtime install. `signed:false`, `published:false`; no real player profile was written
(`%APPDATA%\Dioramates` absent and `%APPDATA%\pocket-biomes` byte-identical before/after the whole run). Machine evidence:
`reports/production/release/installation-verification.json`; human-readable record: [RELEASE_QA.md](../../reports/production/release/RELEASE_QA.md);
19 real installed screenshots: `reports/production/release/install-e2e/screens/`; artifact copies and logs under
`install-e2e/artifacts/` and `reports/tmp/release/install-e2e/`.

| Group / scenario | Checks | Verified on the real installed apps |
| --- | --- | --- |
| setup | 6 | Artifact identities/PE/hashes, isolated paths, pre-existing local runtime state recorded, real processes quiet before installs |
| A — clean old-version install, launch, persist, relaunch | 27 | Real old QA Setup installed to isolated dir (exit 0); old installed exe launched; real UI onboarding (`Start with a free egg` → `Take the egg`) and real Settings Graphics selection; graceful quit + relaunch restored egg/onboarding/settings; old app wrote a **bare v4** save (no envelope) |
| B — rich old progression → real in-place upgrade → migration/About/language/graphics/relaunch | 59 | Seeded 50,000 QA Dew profile driven through the old installed app: real purchases (incubator slot, habitat tile, look, capacity), tile placement, a real **148.6 s** egg incubation/hatch (`noctule-1` named **QA Sprout**), and rename. Final 0.2.0 Setup then installed **over the old install in place** (exit 0, ~42.6 s). New installed exe opened the same profile: bare v4 → **envelope v5 rev2**, original old bytes preserved exactly in one `pre-migration` and one `pre-update` copy, migration log exactly 1× v4→v5, payload ownership/Dew/tiles/creature/capacity/receipts intact. About rendered `DIORAMATES / Version 0.2.0 / Local build` with only real actions; live EN→TH switch + Thai About persisted in `settings.json.language`; graphics chip changed and persisted. Graceful quit advanced revision and refreshed backup/checkpoint/daily with still exactly one migration; relaunch restored Thai, graphics, QA Sprout and the new tile. A new purchase in the new runtime succeeded (`Player.buy('tile:expand_path')`, 120 Dew debit; test tolerance accounts for one passive Dew tick) |
| P — default-profile proof (installed exe, read-only) | 5 | Installed `0.2.0` exe `--profile-info` with no PB_USER_DATA reported canonical `%APPDATA%\Dioramates`, `packaged:true`, 0.2.0, schema 5/content digest and exited without launching/writing real profiles; with explicit PB_USER_DATA it reported the isolated root and created **zero files**; `%APPDATA%\Dioramates` stayed absent and `%APPDATA%\pocket-biomes` stayed byte-identical through the entire run |
| C — legacy-save migration idempotence | 7 | Real old-app legacy save opened by installed 0.2.0 in a fresh profile: migrated exactly once; second launch pass-through with stable `playerId`/`createdAt`, monotonic revision, unchanged migration log/backups and no duplicated reward |
| D — damaged primary → last-good recovery + quarantine | 6 | Truncated/damaged primary recovered from `save.backup.json`; damaged bytes preserved byte-exactly as `save.corrupt-*.json`; progression resumed with player notice — not a silent fresh start |
| F — interrupted save write | 6 | Truncated envelope prefix plus an orphan atomic-write `.tmp` file: installed app ignored the orphan, quarantined exact damaged bytes, restored the valid last-good backup and resumed; no silent reset |
| G — newer-schema protection (extra) | 4 | Installed 0.2.0 opened an envelope marked schema v6: explicit recovery gate with retry only, `#pb-ui` inert, primary byte-identical, **no** quarantine/backup/overwrite and no fresh-start action |
| E — uninstall preserve → reinstall recover | 14 | Real silent uninstall removed installed app files/shortcuts/registry entries only; the QA player profile was **byte-identical** before/after and a pre-existing local-runtime shortcut was unchanged. Real reinstall of final Setup + relaunch recovered QA Sprout's garden, identity, Thai language and graphics settings |
| cleanup & safety | 6 | Final uninstall exit 0; QA install dir removed; QA registry keys absent; pre-existing local-runtime shortcut unchanged; QA data root removed; 0 errors across installed launches; real profiles untouched |

Read the full per-check detail and artifact copies in [RELEASE_QA.md](../../reports/production/release/RELEASE_QA.md) and
`installation-verification.json`. **Product behaviour was green in all 140 checks. Two preceding intermediate runs (both 139/140) each had one harness-only strict Dew-equality failure while passive income ticked during a read/save window: run `final-20261218-1936` demanded exact `before−120` after a purchase, and run `final-20261218-1945` compared the renderer view at quit with the post-quit file after one passive tick. The final harness allows ≤10 passive Dew accrual on those two assertions while keeping purchase debit, revision/identity, creature/tile ownership and unplaced state strict.** Earlier debug-run harness issues (active-tab toggle, path
normalization, empty-isolated-dir assertion, file-vs-dir walk, cleanup before exit) were likewise test-script defects, not
product defects; fixes are in `tools/release/install-upgrade-e2e.mjs`.

## 7. Tray and Settings evidence

**Settings screenshots (real Electron rendered final built dist, 480×460 Mini unless noted)** — `reports/production/about-updates/screenshots/`:

* English: [About idle](../../reports/production/about-updates/screenshots/en-mini-about-idle.png) · [update unconfigured/manual guidance](../../reports/production/about-updates/screenshots/en-mini-update-unconfigured.png) · [available update + notes](../../reports/production/about-updates/screenshots/en-mini-update-available.png) · [downloading 42%](../../reports/production/about-updates/screenshots/en-mini-update-downloading-42.png) · [technical details](../../reports/production/about-updates/screenshots/en-mini-technical-details.png) · [Export inline toast](../../reports/production/about-updates/screenshots/en-mini-export-inline-toast.png) · [Import confirm dialog](../../reports/production/about-updates/screenshots/en-mini-import-confirm-dialog.png) · [Import incompatible alert](../../reports/production/about-updates/screenshots/en-mini-import-incompatible.png) · [Import applying busy](../../reports/production/about-updates/screenshots/en-mini-import-applying-busy.png) · [Import failed notice](../../reports/production/about-updates/screenshots/en-mini-import-failed-notice.png) · [Graphics default unchanged](../../reports/production/about-updates/screenshots/en-mini-graphics-default.png) · [Standard About](../../reports/production/about-updates/screenshots/en-standard-about-idle.png).
* Thai: [About + unconfigured guidance](../../reports/production/about-updates/screenshots/th-mini-about-unconfigured.png) · [technical details](../../reports/production/about-updates/screenshots/th-mini-technical-details.png) · [Import confirm dialog](../../reports/production/about-updates/screenshots/th-mini-import-confirm-dialog.png).
* Installed final 0.2.0 app, real upgraded profile — Settings→Window→About & Updates in English and Thai, and Graphics after language switch: [installed About EN (B-05)](../../reports/production/release/install-e2e/screens/B-05-new-settings-about-en.png) · [installed About TH (B-06)](../../reports/production/release/install-e2e/screens/B-06-new-settings-about-th.png) · [upgraded main after migration (B-04)](../../reports/production/release/install-e2e/screens/B-04-new-upgraded-main.png) · [reinstalled garden preserved after uninstall (E-01)](../../reports/production/release/install-e2e/screens/E-01-reinstalled-garden-preserved.png). The full 19-capture installed set is in `reports/production/release/install-e2e/screens/`: A-01…A-05 (old app clean install/onboarding/relaunch), B-01…B-08 (old rich garden/hatch → upgraded main/About EN+TH/graphics/relaunch TH), C-01/C-02 (migration/pass-through), D-01 (last-good recovery), F-01 (interrupted write recovery), G-01 (newer-schema gate), E-01 (reinstall preserved). Installed About EN (640×600) shows `DIORAMATES — Version 0.2.0 · Local build`, Check for updates, Save backups and Technical details; Thai shows `เวอร์ชัน 0.2.0 · บิลด์ในเครื่อง` with localized actions.

**Tray:** the tray context menu is native OS-owned UI; this environment does not expose a reliable screenshot/click
automation for the notification-area icon, so no fabricated tray image is embedded here. The version tooltip/menu template
is implemented in `electron/main.cjs` (`tray.setToolTip(i18n.t('shell.tray.tooltip',{version:app.getVersion()}))`, refreshed
in `rebuildMenu`, top clickable `DIORAMATES v{version}` entry opening the localized native version dialog, Settings and
Check for Updates entries via `pb:ui-command`, no duplicate old actions). The UI runtime exercised real `pb:ui-command`
delivery for `open-settings`/`check-updates`, and installed QA verifies installed version/About; **OS-drawn tray pixels
(tooltip/menu artwork) remain an evidence gap until a manual/OS-capture pass** — recorded BL-0059/BL-0053, not claimed
as visually reviewed. In the installed QA, the real Settings/About screens were captured from the upgraded app; tray
entries were not opened with an OS-level notification-area automation, so the OS-drawn tray tooltip/menu itself was not
photographed. This is an explicit evidence gap (BL-0059/BL-0053), not a claim of visual tray acceptance; the tray template,
version source and renderer UI-command handling are covered by code review, UI runtime checks and installed About showing
the same single-source version.

## 8. Performance comparison (persistence microbenchmark)

`reports/production/persistence/performance.json` — Node v26 on this Windows machine, production fsync-on writes,
representative **9,542-byte** payload (4 creatures, 9 tiles, 7 objects, 2 skins, 16 gacha history entries, 14 journal
entries, 12 receipts), fresh temp profiles, 80 saves / 40 loads per implementation; **not** an FPS measurement and no real
profile touched:

| Measure | Legacy SaveStore (bare raw v4, single rotating backup) | New PersistentSaveStore (envelope v5, bounded backup vault) |
| --- | --- | --- |
| Save wall time p50 / p95 | 2.47 ms / 3.68 ms | 2.77 ms / 4.18 ms |
| Load wall time p50 (once per launch; idempotent envelope) | 0.08 ms | 1.72 ms (includes envelope validation/bookkeeping; no backup writes) |
| JSON serialization of full payload p50 (9.5 KB) | — | **0.019 ms**; never performed per frame |
| Writes per save | 2 (primary + rotated backup) | 2 typical (primary + rotated backup); plus bounded checkpoint at cadence and first-of-day daily only |
| Disk after 80 timed saves (1 s apart) | 2 files / 31,418 B; 1 backup | 7 files / 104,420 B; 1 last-good + 3 checkpoints + 1 daily (8/7/5/5/3 caps) |
| Legacy v4 → v5 one-time migration incl. backups/validation/write | — | p50 ≈ 9.8 ms, p95 ≈ 11.5 ms (one time per legacy profile) |
| Renderer non-critical event scheduling model (450 ms trailing debounce) | immediate persist on every event: 200 writes for 200-event 2 s burst; 20 for 20 spaced changes | **1 trailing write** for the 2 s burst; 20 for 20 spaced changes (each deliberate change persists); value commands/offline grants always synchronous |

Persistence adds ≈ +0.3 ms p50 / +0.5 ms p95 to a synchronous value-commit write (dominated by fsync) and a one-time
~1.7 ms validated load; non-critical burst writes are coalesced from 200 to 1, and backup disk-use is bounded by category
retention (unknown/quarantine files never pruned). No render path, frame loop, GPU work or per-frame serialization was
changed. Existing localization A/B baseline (59.96 vs 59.95 FPS median) is unchanged prior evidence; **a full Low/Medium/
High × 30/60 FPS × background/power-saving/long-idle memory soak on the final 0.2.0 installed candidate was not rerun**
(BL-0058). Microbenchmark is not presented as an FPS/memory-leak sign-off.

## 9. Blockers, human decisions and honest gaps

* **BL-0056 — Code signing (P1, release blocker for public distribution):** no certificate/credentials; installer and app
  are `NotSigned`. Windows shows SmartScreen/"unknown publisher" warnings. Do not bypass enterprise policy or claim signed.
* **BL-0057 — Hosted online update infrastructure (unconfigured):** manual in-place installer update is verified and is the
  supported path. Online client is real and bounded but has no hosted feed/URL baked/credentials; exact remaining setup is
  in Standard §9. `app-update.yml`/`electron-updater` unused. No automatic background update exists.
* **BL-0058 — Performance matrix/soak:** microbenchmark + no-render-loop-change evidence only; full candidate FPS matrix,
  low-power/long-idle memory and multi-friend soak remain open. No new FPS claim.
* **BL-0059 / BL-0052 — Human Thai linguistic + visual review:** new shell/tray/recovery/About/updates/import copy and
  Thai/English screenshots are automated-parity green; native Thai human review and visual acceptance remain pending.
  OS-drawn tray tooltip/menu screenshot gap noted §7. The pre-existing 1px Window-header horizontal overflow at Mini is
  unchanged from localization baseline, not introduced by About (about content right-aligns; Thai 384/384); recorded for UI
  polish.
* **BL-0060 — Channel/public distribution:** build is channel `local`, unsigned, not approved/published/merged/pushed. The
  lightweight snapshot publisher is not used; owner decides channel naming/approval/distribution.
* **Local save trust model:** structural validation/integrity/backups protect against corruption and accidental damage;
  local saves/exports are not tamper-proof, encrypted or cloud-synced. A determined local user can edit JSON.
* **UI harness boundary:** native Save/Open dialogs and a real online feed download→installer-launch→quit were not driven
  end-to-end; real manual installer install/upgrade/migration/uninstall is verified separately in §6. Update-service unit
  tests + UI deterministic IPC fixtures cover the client/progress/error/approval path; no claim of real hosted self-service.
* **Full check during release:** the frozen-tree result is the release engineer's `release:check` run (which invokes
  `npm run check`); re-run it on the committed tree if any source/doc-affecting input changes. Docs-only edits do not
  change installer bytes.

## 10. Documentation and rules updated

* New permanent [PLAYER PROGRESSION IS SACRED rules](SAVE_AND_RELEASE_STANDARD.md) (13 sections) and [Architecture](ARCHITECTURE.md).
* `AGENTS.md`: permanent section **PLAYER PROGRESSION IS SACRED — persistence, versioning, installation and release**,
  commands, map rows and status bullet (this report/handoff).
* `bible/08-economy-rarity-gacha.md`: permanent progression/persistence/economy-update rules; `bible/09-ux-ui-desktop.md`:
  player data, version display, About & Updates/tray/update UX; `bible/10-performance-production-standards.md`: persistence/
  release Definition-of-Done checklist; `bible/README.md`: glossary/links; `bible/decisions/0070-persistence-release-architecture.md`
  + decisions index.
* [RELEASE_WORKFLOW.md](../release/RELEASE_WORKFLOW.md), [RELEASE_QA.md](../../reports/production/release/RELEASE_QA.md),
  [reports/production/release/release-manifest.json](../../reports/production/release/release-manifest.json),
  `RELEASE_NOTES.md`, `release-check.json`, `build-evidence.json`, `qa-legacy-build.json`, `installation-verification.json`.
* Backlog BL-0055–0060; NEXT_ACTION handoff; INTEGRATION-STATUS task row.
* Publishing policy includes locales/public fonts/build; asset manifest refreshed for committed localization evidence and
  new release tooling/evidence (no secrets/real saves).

## 11. Changed files and commits

Branch **`feat/persistence-release`** was created from `feat/localization` HEAD `b1c6b6cc7acfa615a0e9ae081b33e135c12749cc`;
local `main` remains `e978a72babb22448b1d1c2feae5b7a8935bcc29c`, untouched. **Implementation/evidence/docs commit:
`23d59a74916aa98cc1b33923753c21715e2af6ec`** (112 files, +26,831/−117): core persistence and UI/localization changes, NSIS
packaging/release tooling and icon, 114 new tests, permanent docs, publishing manifest, release gate/QA evidence and
16 UI + 19 installed screenshots. **Follow-up publishing commit `077459f894cee880bfff93144db4ea2a47b97c42`**
(`chore(publishing): cover committed release evidence in asset manifest`) regenerates the excluded-asset manifest from the
index after evidence was committed, adding the 31 new generated-evidence entries; this fixes the `repoPublishing` manifest
coverage check that failed only after the evidence became tracked (the test was green again immediately after regeneration).
The **handoff follow-up commit containing these final commit references, the refreshed post-commit release metadata and
matching manifest hashes is the branch `HEAD`** (see `git log --oneline b1c6b6cc..feat/persistence-release`). Recoverable
source is the branch itself in the primary worktree; no stash or extra worktree was created, and `release/` artifacts are
gitignored (kept on disk for QA, not committed).

**Gate provenance after commit:** the full `npm run release:check` (185/185 checks, full `npm run check`: 120 files / 1,456
tests) ran on the frozen, pre-commit tree bound to artifact `3af176f3…`. After the implementation and manifest commits, the
release engineer's `--refresh-source` mode re-ran the static/artifact-binding checks (184/184) and preserved the prior full
`validation=passed` result, recording `source.commit=077459f894cee880bfff93144db4ea2a47b97c42`,
`checkedAt=2026-12-18T12:25:16.413Z` and `refreshedAt=2026-12-18T13:34:55.869Z`, with the explicit note that tests were not
re-run during that metadata refresh. A separate **final full `npm run check` on the completed tree exited 0 — 120 files /
1,456 tests passed**, including `tests/repoPublishing.test.ts` 10/10 against the regenerated manifest; `release:verify`
reported PASS 9/9 and the artifact SHA-256/bytes were re-read unchanged. `source.worktreeDirty=true` is truthful and comes
only from the eight pre-existing untracked asset files listed in `source.changedEntries` (four tree GLBs, three
concept-grid PNGs, one reference PNG) — none were created, modified, staged or committed by this task.

**Changed/added file groups:**

* Core persistence: `electron/app-info.cjs`, `save-schema.cjs`, `save-migrations.cjs`, `save-backup.cjs`,
  `persistent-save-store.cjs`, `update-service.cjs`, patched `save-store.cjs` usage/`snapshot-store.cjs`, `main.cjs`,
  `preload.cjs`; `src/desktop/main.ts` (debounce/flush/recovery gates/toasts/UI bridge types).
* UI/localization: `src/desktop/player/{index,viewModel}.ts`; `locales/{en-US,th-TH}/{shell,ui-settings}.json`;
  `locales/i18n.config.json` (brand+version tray template allowlist); regenerated `src/i18n/keys.generated.ts` and
  `reports/production/localization/extracted-keys.json`.
* Packaging/release: `package.json` (0.2.0, build config/NSIS/scripts), `package-lock.json`, `build/{icon.svg,icon.png,
  icon-256.png,icon.ico}`, `tools/release/{lib,make-icon,notes,release,release-check,verify-installer,build-legacy-qa,
  qa-fixtures,install-upgrade-e2e}.mjs`, `.gitignore` (`!/docs/release/`), `docs/release/{RELEASE_WORKFLOW,RELEASE_QA}.md`.
* Tests/benchmark: `tests/{saveSchemaMigration,persistenceRelease,saveBackupVault,updateService,appInfo}.test.ts`,
  `tools/evidence/persistence-bench.mjs`.
* Permanent docs: `docs/persistence/{README,SAVE_AND_RELEASE_STANDARD,ARCHITECTURE,IMPLEMENTATION_REPORT}.md`, ADR 0070 +
  decisions index, AGENTS permanent section/status, Bible 08/09/10/README/decisions README, backlog BL-0055–0060,
  NEXT_ACTION, INTEGRATION-STATUS, publishing policy/manifest sync.
* Evidence (committed local-only evidence under existing policy; not published): `reports/production/about-updates/`
  (script, `evidence.json`, 16 screenshots), `reports/production/persistence/{performance,runtime-smoke}.json`,
  `reports/production/release/{release-manifest,release-check,build-evidence,qa-legacy-build,installation-verification,
  RELEASE_NOTES}.md/json` + `install-e2e/{screens,artifacts}/`.

Pre-existing untracked asset files were never modified, staged or committed: `assets/models_mesh/trees/tree_{acacia,
banyan,ginkgo,joshua}_v1.glb`, `assets/references/trees/Golden Ginkgo Tree in Miniature.png`, and the older Dec-15/16
concept grids `assets/references/tiles/concepts-ingame/{Desert Fantasy Diorama Grid,Tropical Coastal Toy Diorama,
Whimsical Nine-Tile Alpine Village}.png` (the latter three were already present with Dec-15/16 mtimes; they are untracked working assets not created by this task). `release/` old artifacts and the new NSIS
installers remain gitignored local build outputs; no real player profile or save was committed.

## 12. Skills/tooling usage record

* No third-party specialist skill was applicable or installed. Project rendering/technique workflow was not used because
  no rendering, material, lighting, vegetation, VFX or behaviour system was changed (persistence/docs/release only).
* `computer-use` skill was loaded before considering native-surface observation; OS-drawn tray screenshots were not
  obtainable through the window-only harness without additional desktop automation, so no CUA action/screenshot was faked
  or claimed. Real Electron page screenshots were captured through Playwright; installed NSIS runs are real OS processes.
* Agent Teams used: lead + `migration-engineer` (schema/migrations/81 tests), `release-engineer` (NSIS/icon/release scripts/
  installed QA), `about-ui-engineer` (About & Updates UI + 78×2 keys + 51-check runtime evidence); task IDs task-4/5/6.
