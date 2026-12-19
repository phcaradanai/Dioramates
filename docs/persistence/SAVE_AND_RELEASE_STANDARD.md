# DIORAMATES Save and Release Standard

**Permanent engineering and product rule — effective 2026-12-18.** This standard applies to every feature, content
release, installer, update and future developer. It does not approve any art, copy, price, release or distribution;
those remain human decisions. ADR [0070](../../bible/decisions/0070-persistence-release-architecture.md) records the
architecture chosen for save schema v5, the NSIS installer and the update boundary.

## 1. PLAYER PROGRESSION IS SACRED

The player's garden is real time and real attachment. Persistence, packaging, migration and update code is therefore
held to the same standard as a financial ledger.

1. **Never reset, erase, replace or quietly restart progression.** A missing, unreadable, malformed, incompatible or
   newer save is never a reason to boot a writable fresh garden. A new profile is created only by an explicit player
   choice, only after the shell has made a byte-verified quarantine copy, and never over a save from a newer schema.
2. **Know what is player-owned.** Everything a player has earned, chosen, collected, arranged, written, named, unlocked,
   hatched, bonded with or spent is persisted from its actual implemented state. Never persist transient Three.js,
   Rapier, DOM, audio or timer objects, and never invent gameplay state to fill a schema.
3. **Preserve the old before writing the new.** Keep a byte-exact `save.backup.json` (last known good), bounded recent
   checkpoints, first-of-day daily copies and exact pre-migration / pre-update / pre-import copies before any operation
   that can change meaning or format. Recovery copies are evidence: never delete corrupt primaries, quarantine files or
   backups automatically when rotating.
4. **Migrate once, deterministically, additively, without rewards.** Migrations are pure, ordered, validated and
   idempotent. They never roll RNG, grant currency, creatures, items, achievements or receipts, or convert ownership
   into a different rarity. A retry after interruption must produce the same result. Duplicate migration rewards are a
   P0 defect.
5. **Never use installation or migration time as creation time.** `playerId`, `createdAt` and the revision lineage belong
   to the save. Reinstalling, moving the install directory, changing app/content versions, importing a backup or opening
   an old profile must not reset identity or offline provenance.
6. **Offline progression stays under the existing Bible 08 rules.** Clock rollback never re-opens offline income; future
   watermarks are preserved; existing 15% efficient closed-form offline accrual, caps and no-double-grant semantics are
   not rewritten by packaging, update or import work. Installation does not create back-pay, and migration does not
   recompute or grant history.
7. **An update is a player-controlled transaction.** Flush pending state synchronously, validate the current save,
   create a pre-update backup, verify the installer package, then quit and launch. Never interrupt a value-bearing
   command; never apply a downgrade over a newer schema without an explicit, separately designed and confirmed path;
   never auto-apply an update in the background.
8. **Backups are portable; machine state is not.** Export only save data, save metadata, embedded snapshot pictures and
   the container fields. No logs, credentials, tokens, feed URLs, shell-only performance settings, other profile files
   or machine paths may enter an export. Local saves are not tamper-proof and must never be described as such.
9. **The installed app and player data are separate for life.** Install, upgrade, rebuild, move, uninstall, reinstall or
   switch between an installed and a portable build using the same player identity must never write over
   `%APPDATA%\Dioramates`. Production saves never live in the app/repository/release directory.
10. **Evidence over claims.** Every release candidate needs the real NSIS install/upgrade/recovery/uninstall matrix in
    [RELEASE_QA.md](../../reports/production/release/RELEASE_QA.md) (or the current release evidence), plus automated
    tests, version consistency, checksums and honest blockers. An unsigned or online-unconfigured build is labelled as
    such. A failed or unrun check is a blocker or an open item, never a pass.

## 2. Player data identity and layout

* **Application identity:** `appId = com.dioramates.pocketbiomes`, product name **Dioramates**, display name **DIORAMATES**,
  publisher **Dioramates**. `electron/app-info.cjs` owns the canonical constants; the installer, tray and About read the
  same app version from `package.json` / `app.getVersion()`.
* **Canonical player-data root:** `app.getPath('appData')/Dioramates` — on Windows, `%APPDATA%\Dioramates`. Main sets
  `app.setPath('userData', …)` explicitly before ready so the path never derives from the install location or npm
  package `name`. `PB_USER_DATA` is an explicit, fail-closed isolated override for development, tests and QA only.
* **Legacy dev profile discovery:** packaged builds from the prior productName used `%APPDATA%\Dioramates`; an old dev
  checkout may have written `%APPDATA%\pocket-biomes`. On first normal launch, if the canonical profile has no player
  entries, player-owned entries from the legacy dev directory are copied once and the originals are left untouched.
  Once the canonical profile has any player entry, discovery never runs again. `--profile-info` is a diagnostic with no
  profile side effects: it performs no legacy discovery, creates no logs/saves/settings/metadata, acquires no lock and
  writes no files. The only filesystem effect is that an explicitly supplied, not-yet-existing `PB_USER_DATA` directory
  is created as an empty folder (the normal isolated-profile override contract); its contents remain empty.
* **Installed application files** live under the installer's chosen directory (default per-user
  `%LOCALAPPDATA%\Programs\Dioramates`), with Start Menu and desktop shortcuts and a standard Windows uninstall entry.
  The NSIS uninstaller removes application files and shortcuts only; `deleteAppDataOnUninstall` is `false`.

| Path under the player-data root | Purpose |
| --- | --- |
| `save.json` | Live save: one JSON envelope, schema v5 |
| `save.backup.json` | Last known good primary, replaced only by a healthy previous primary |
| `save.corrupt-*.json` | Byte-exact quarantine evidence for a rejected/unreadable primary; never deleted by rotation |
| `save.pre-<tag>-*.json` | Existing byte-verified pre-repair snapshots (e.g. capacity repair) |
| `backups/checkpoints/` | Recent automatic rollback points (default: at most 8; cadence 5 min or 30 successful saves) |
| `backups/daily/` | First good save of each local calendar day (default: at most 7) |
| `backups/pre-migration/` | Exact raw primary before any schema migration (default: at most 5) |
| `backups/pre-update/` | Exact raw primary when a different app version first opens the profile or before an update installs (default: at most 5) |
| `backups/pre-import/` | Exact raw primary before an explicitly confirmed import replaces it (default: at most 3) |
| `metadata/install-state.json` | Last app/content/schema version that successfully opened the profile |
| `metadata/migrations.json` | Bounded audit log of migration attempts/results and their backup names |
| `metadata/updates.json` | Bounded audit log of pre-update backups, update completion and imports |
| `metadata/pending-update.json` | Short-lived marker written before an optional online update launches the installer |
| `snapshots/snap-<digest>.<ext>` | Verified, content-addressed snapshot sidecars referenced by save metadata |
| `settings.json` | Shell-only settings (language, window/camera/presentation preferences, performance policy; no progression) |
| `logs/` | Bounded local diagnostics; never part of a save or export |
| `updates/` | Downloaded, checksum-verified installer waiting for the player to install; never part of a save or export |

Subdirectories are implementation details of this repository; only the envelope/backup contract, safety semantics and
identity stability are permanent. `%APPDATA%\Dioramates` is the account's user-data location in normal operation; this
standard never instructs tests to use a real developer/player profile.

## 3. Player-owned state that must persist

Persistence follows the *actual implemented* save contract in `src/core/economy.ts` and the runtime normalizers. The
current payload v4 carries:

* **Progression and economy:** Dew points, lifetime earned, unlocks, onboarding step, last-seen/offline watermark,
  transactions next sequence and bounded receipts, gacha wallet/tickets/counters/history/sequence, recolored tracking.
  Trials and journal only persist when their runtime is enabled; shipping defaults are not fabricated.
* **Creatures and habitat/world:** owned roster including species/variant/rarity/name/spawn tile/awake flag/skin, owned
  tile/object/skin instances with stable IDs and placements/origins, collection tier and purchased slots, object variant
  render map, active presented habitat scene id in shell settings, surface snapshots and presentation choice, active
  celebration where supported, opt-in auto-snapshot preference, journal bonds/biography/milestones/snapshots,
  trial-only blueprint/album choices where present in their profile.
* **Settings:** shell language, window preset/bounds, camera state, performance settings, quality/frame settings,
  backdrop, clock, scene, click-through/topmost; gameplay preferences (sound, click-through, always-on-top) remain in
  the save where the runtime already reads them. Language is shell state and is never stored as translated strings in
  gameplay data.
* **Memories and relationships:** journal entries, structured message references and stable IDs, caption text, favourite
  flags, and verified snapshot media separate from the small primary save.

Transient renderer/world objects, Three.js scenes/materials, Rapier bodies, audio nodes, timers and DOM/UI state are
never serialized. Any new player-owned field must be added to the save contract with additive defaults, a migration if
needed, runtime normalization, a round-trip test and this document updated.

## 4. Versioning and the envelope

Three versions are independent and are never conflated:

| Version | Authority | Current | Bump rule |
| --- | --- | --- | --- |
| Application | root `package.json` `version`, read through `app.getVersion()` | `0.2.0` SemVer | Every shipped build. MAJOR incompatible player/API expectations, MINOR backward-compatible features/content, PATCH fixes. Installer/exe/tray/About/manifest/release notes derive from it; no other file hardcodes an app version. |
| Save schema | `SAVE_SCHEMA_VERSION` in `electron/save-schema.cjs` | `5` | Any change to envelope shape or persisted payload contract needs an explicit sequential migration registered in `electron/save-migrations.cjs` and legacy-compatibility tests. |
| Content catalog | deterministic digest `sha256:<16 hex>` of the sorted canonical `content/**/*.json` tree, computed by `electron/app-info.cjs` | `sha256:44afaa1a5502de04` at this build | Automatically changes when content changes. App version and content version are stored as metadata on save and must never trigger a reset or by themselves rewrite ownership. |

Every live `save.json` is one envelope (`format: "dioramates.save"`):

```json
{
  "format": "dioramates.save",
  "saveSchemaVersion": 5,
  "gameVersion": "0.2.0",
  "contentVersion": "sha256:44afaa1a5502de04",
  "playerId": "pl_<24 lowercase hex>",
  "createdAt": "2026-12-18T11:45:43.269Z",
  "updatedAt": "2026-12-18T11:45:43.269Z",
  "revision": 3,
  "payload": { "version": 4, "…": "existing PlayerSaveData contract" }
}
```

* `playerId` is generated once (12 random bytes → `pl_` + 24 hex) and preserved forever through saves, migrations,
  recovery, import continuation and app/content upgrades. It is not a machine fingerprint or account ID.
* `createdAt` is the first successful save creation time; it is never install time, launch time, migration time or
  backup-restore time. `updatedAt` changes only when a new envelope is written. `revision` starts at 1 and increments by
  one per successful envelope write; loading without saving never advances it.
* `payload.version` remains 4 because envelope schema v5 wraps the already-shipped PlayerSaveData v4 contract; the
  in-memory `parseSave` remains the source of truth for normalizing optional v4 game state (gacha/journal defaults).
  Migrations never reward or normalize gameplay values beyond the existing additive legacy rules.
* `gameVersion`/`contentVersion` record the build/content that *wrote* that revision. Loading under a new app or content
  version does not silently rewrite the envelope; the next real save records the new versions while identity and
  progression continue.
* A structurally newer envelope (`saveSchemaVersion` numerically greater than this build supports) is **incompatible**
  until a newer build migrates it. Older builds must show the localized newer-schema recovery screen, keep the file and
  all backups untouched, refuse saves/exports/updates that would overwrite it, and offer retry/update — never a fresh
  overwrite.

## 5. Migration framework

`electron/save-migrations.cjs` owns a frozen ordered registry; each step is `{from, to, name, migrate(value, ctx)}` and
advances exactly one version. `migrateRawSave(raw, ctx)` returns a defensive, structured result and never mutates its
input, even when a step throws.

| From | To | Step | Meaning |
| --- | --- | --- | --- |
| bare legacy v1 | v2 | `v001-v002` | Passive-only milestone → onboarding, roster, incubator, scene tiles, settings; seeds authored starter creature if empty; no currency change |
| legacy v2 | v3 | `v002-v003` | Placed/unplaced tiles → owned starter/shop instances; creature awake/skin defaults; capacity tier |
| legacy v3 | v4 | `v003-v004` | Adds empty durable transaction ledger and additive gacha state; ownership preserved |
| legacy v4 / old build | envelope v5 | `v004-v005` | Wraps validated payload in the versioned envelope with identity/revision |
| envelope v5 | v6+ | registered future steps | Each future schema change adds a deterministic, idempotent step and multi-version tests; no production v6 exists in this build |

Load-time protocol in `PersistentSaveStore.load()`:

1. Read the raw primary. A read I/O error returns `io-error` without overwriting or attempting recovery blindly.
2. Detect/validate the schema before changing anything. A newer envelope is protected immediately (`newer-schema`).
3. Write exact pre-migration raw bytes (`backups/pre-migration/`) and, when the prior app version differs or is a
   legacy profile, pre-update raw bytes (`backups/pre-update/`). These backups are themselves bounded; a failed backup
   aborts the migration before any rewrite.
4. Run all missing steps sequentially in memory, validate the final envelope/payload, then write **one** new primary
   atomically. Nothing is partially committed. Failure leaves the primary untouched and returns `migration-failed`
   with the original bytes, backup name, failed step and a localized retry screen; retrying the same build re-runs from
   the intact original, while retrying a fixed build consumes the original once. There are no grants, so retries cannot
   duplicate rewards.
5. Record the outcome in `metadata/migrations.json` and update `metadata/install-state.json` only after a healthy load.
   Reopening the migrated primary is a validated pass-through with no rewrite, no extra backup and the same revision.

Adding a schema version requires: bumping the constant, adding the step with explicit identity/format guards,
registering it, adding fixtures for every older supported version through the new target, testing failure/interruption/
idempotence/no new rewards, updating this table and defining how the build refuses newer schemas. Deleting or rewriting
historical migrations is forbidden while any supported save may use them.

## 6. Reliable writes and single-writer protection

* **Value before acknowledgement.** Value-bearing player commands, offline welcome-back grants and the capacity-repair
  commit continue to use the synchronous receipt-bearing commit boundary: the renderer blocks on `pb:save-sync`; the
  shell validates and atomically commits the envelope before acknowledging. A denied/failed action never costs value.
* **Coalesced non-critical changes.** Other meaningful player events set a dirty flag and restart a 450 ms debounce;
  the trailing state is written once as a full envelope. The renderer never serializes per frame. Periodic autosave
  runs every 20 s (also driving recent checkpoint cadence). Settings writes keep their existing immediate shell
  behavior and include no progression.
* **Flush before exit, update, export, import and hide.** Graceful quit triggers a bounded main↔renderer
  `pb:flush-request` → `pb:flush-ack` handshake; the quit flush forces a final write/backup rotation even if value
  commands already committed, preserving the established "graceful exit checkpoints" behavior. Hiding flushes pending
  dirty state. Export and import flush and wait for the shell acknowledgement; a failed/timed-out flush aborts the
  operation instead of producing a stale backup. Update installation flushes before the pre-update backup.
* **Import/update write guards.** After a confirmed import writes the archive, the old renderer's memory is fenced from
  `pb:save`/`pb:save-sync` until the reloaded page initializes from disk; only then is the guard released. After an
  update installer is launched, normal save writes are blocked until the app quits.
* **Atomic primary.** Every save/metadata/backup file is written as a unique temp file in the destination directory,
  flushed with fsync, atomically renamed (bounded transient retries) and directory-fsynced on a best-effort basis. A
  failure removes the temp file and leaves the previous primary bytes exactly intact. A truncated/interrupted primary
  plus a valid backup recovers as below.
* **Concurrency.** Electron's single-instance lock remains the primary gate for normal runs; a second launch hands focus
  to the existing instance. The shell is the sole writer of `save.json`; the renderer holds no filesystem API and can
  only submit state over validated IPC. Export/import/update flows are serialized by a busy guard and one-time random
  import tokens (5-minute expiry, consumed on apply/discard). `SaveStore` itself has no cross-process file lock; custom
  probes or tools must never write a live profile's files. (A future multi-process exporter/editor needs an explicit
  OS lock before using this repository.) Isolated benchmark/selftest processes use separate `PB_USER_DATA` directories.

## 7. Backup, recovery and quarantine

Write-time behaviour: after a validated primary is committed, the first good save of a local day is copied into
`backups/daily/`; a checkpoint is copied when there is none yet or the cadence (5 min or 30 saves) is due; the previous
healthy primary bytes rotate into `save.backup.json` **before** replacement. All copies are raw envelope bytes. Retention
is enforced per category on every category write and is bounded to 8 checkpoints / 7 daily / 5 pre-migration / 5
pre-update / 3 pre-import by default; unknown files, quarantine evidence, `save.backup.json` and `save.json` are never
pruned. Backup failures never turn an already committed primary save into a reported failure; they are logged as
warnings.

Load-time recovery:

| Primary condition | Behaviour |
| --- | --- |
| Valid current envelope | Healthy; optional pre-update backup if the app version changed; update install-state/migration bookkeeping only |
| Valid legacy v1–v4 | Pre-migration + pre-update copies → ordered validated migration → one atomic envelope write; returns `ok` with `migrated` details (renderer shows localized upgrade toast) |
| Newer envelope | `newer-schema`: no write, quarantine, backup, restore or overwrite; renderer gate shows found/supported versions, explains update/return-to-older-version path, offers retry only |
| Structurally valid old save whose migration step fails | `migration-failed`: original untouched, pre-migration copy retained, retry-only gate, no fresh option |
| Unreadable/malformed/rejected primary | First make a byte-exact verified quarantine copy (`save.corrupt-<stamp>.json`); if that fails, stop (`quarantine-failed`) and never overwrite. Then try candidates in order: last known good (`save.backup.json`), checkpoints newest→oldest, daily newest→oldest, then pre-migration/pre-update/pre-import newest→oldest. Each candidate must parse, validate and (if legacy) migrate in memory; a candidate from the future is skipped, never loaded as older data. Restore the first valid candidate atomically, record `recovered-from-backup` with its relative category/name, and tell the player in their language |
| Missing primary with backups | Same candidate scan; restore newest valid backup and inform the player |
| No valid backup | `unreadable` with verified quarantine evidence (or `quarantine-failed`); renderer shows modal gate, marks UI inert and blocks every save/autosave. Only when a verified quarantine exists does the player get the explicit **Start a fresh garden** action; clicking it starts a new identity/revision and leaves every corrupt/backup file in place |

Renderer-rejected semantic failures call `pb:save-rejected`: the primary is quarantined byte-exactly, the rejected raw
hash is remembered so the scan does not restore the same bad bytes again, and older backups are tried in order until
one validates or the player receives the explicit gate. Recovery never deletes corrupt or backup files.

Recovery copy is localized in `locales/{en-US,th-TH}/shell.json` (`shell.recovery.*`, `shell.host.toast.restored_backup`,
`shell.host.toast.save_migrated`, …). Thai copy follows the glossary and requires the same human linguistic review as all
other copy; automated parity is not approval.

## 8. Portable export and import

Portable backup container v1 (`electron/save-schema.cjs`):

```json
{ "format": "dioramates-backup", "backupVersion": 1, "exportedAt": "ISO-8601", "appVersion": "0.2.0",
  "envelope": { "format": "dioramates.save", "saveSchemaVersion": 5, "payload": { "journal": { "snapshots": [ { "image": "data:image/jpeg;base64,…", "…": "…" } ] } } } }
```

* **Export:** only after a successful renderer flush. The shell hydrates verified snapshot sidecars into embedded data
  URLs inside the payload, validates the envelope and builds the strict five-field container. No logs, shell settings,
  tokens, feed URLs, last-update markers, file paths or other profile files are included. The player chooses the path
  through the native Save dialog; the file is written atomically (48 MiB cap, uses the same `.json` filter). A missing/
  corrupt sidecar is reported as a warning and its text memory is kept; a backup is never silently truncated without
  evidence.
* **Import pick:** only via the native Open dialog. The shell enforces positive size ≤ 48 MiB, valid JSON, strict
  five-key container, version checks, envelope validation and payload structural validation. A newer backup container
  or newer embedded save is reported as incompatible (with found/supported versions); older embedded envelopes migrate
  in memory only. It never touches the current save during pick, and shows a safe summary to the player.
* **Confirm and apply:** the UI displays the backup summary in an accessible confirmation dialog; Cancel/Escape/dock
  close discards the token. Only Confirm calls apply with the one-time token. Apply flushes pending state, offloads
  embedded pictures into verified sidecars first, backs up the current healthy primary to `backups/pre-import/` (or
  makes verified quarantine evidence if the current primary is corrupt), then atomically writes the imported payload
  as a new envelope revision. Imported `playerId`/`createdAt` and revision lineage continue; game/content versions are
  the running app's. The current save and all backups remain untouched on any failure. After success the shell fences
  old-renderer writes until the UI reloads; the new page reads the imported garden and the player is told.
* Import is a full-profile restore, not a merge. It is never cloud sync, never an account transfer guarantee and never
  proof against tampering. A locally modified but structurally valid backup can be imported only by explicit player
  action; it is not cryptographically authenticated. Newer-schema or failed-migration primaries cannot be silently
  overwritten by an import; the recovery gate owns that state.

## 9. Installer, update and release automation

**Windows installer (electron-builder NSIS, x64):** assisted installer (`oneClick:false`, `perMachine:false`), user can
choose/change the install directory, Start Menu shortcut and optional desktop shortcut, standard HKCU uninstall entry,
`Dioramates-Setup-<semver>-x64.exe` artifact name, stable appId/productName/icon, `deleteAppDataOnUninstall:false`,
`runAfterFinish:true`, English/Thai installer language resources, `--publish never`. The `Dioramates-Setup-*` executable
is the installable release artifact; the separately named portable executable remains available for the established
local portable workflow. Install/upgrade/uninstall touch only application files, shortcuts and uninstall registration —
never `%APPDATA%\Dioramates`.

**Version consistency:** package.json SemVer is the single app-version source. Electron `app.getVersion()`, PE
ProductVersion/FileVersion, NSIS artifact name, tray tooltip/version dialog, About/Updates, release notes/manifest and
`npm run release:check` must agree. The release manifest records app version, save schema version, content version,
artifact name/size/SHA-256, build/source identity, signing status and validation results. Release notes and manifest are
generated locally; nothing is published automatically.

**Manual in-place updates are mandatory and work offline.** A player runs a newer `Dioramates-Setup-<version>-x64.exe`;
NSIS upgrades the installed app in place over the old version (same appId/identity); the first launch of the newer app
creates a pre-update backup when it sees the older profile, validates the legacy save, migrates it through the sequential
registry with a pre-migration backup, records the result and resumes the garden; app/content versions advance on the
next real save. The player can also uninstall and reinstall without losing the profile. Downgrading the application over
a newer save is not offered by the app; the older build shows the protected newer-schema screen and leaves the save
untouched.

**Optional online checking — implemented client, unconfigured by default.** `electron/update-service.cjs` is a real
bounded SemVer/manifest client with optional download + SHA-256 verification + user-controlled installer launch, wired
to About & Updates. It only activates for an explicitly configured HTTPS feed (`DIORAMATES_UPDATE_FEED_URL`; loopback
HTTP is allowed only for QA). No endpoint, credential, certificate, GitHub release or feed is fabricated or enabled in
the shipped build. Without a configured feed, Check for Updates reports the localized "online update checking is not
configured / use the manual installer" state; the manual installation path above remains fully functional. The
electron-builder-generated `resources/app-update.yml` is not used by this client; the application does not install
`electron-updater` or auto-apply anything.

Feed contract v1 (`schemaVersion:1`, `releases:[{version, notes|{locale:…}, publishedAt, installer:{url,sha256,size}}]`,
optional `channel` match) is documented in `electron/update-service.cjs` and tested against loopback HTTP fixtures
(available/up-to-date/unconfigured/insecure/error/checksum mismatch/size mismatch/progress/atomic part cleanup). A real
online self-service update still requires external release infrastructure that does not exist in this repository:
1. a durable HTTPS release host for the manifest and installers;
2. a release process that publishes each signed installer + matching SHA-256/size/manifest atomically after release
   approval;
3. a build-time, human-approved feed URL baked into the shipped app (the current env hook is for QA/operator use);
4. publisher code signing/notarisation credentials and SmartScreen reputation (unsigned builds warn on Windows);
5. a real hosted end-to-end check (check → download → verify → backup → install → relaunch/migrate) before removing the
   online-unconfigured blocker.
Installing `electron-updater`/auto-update or a code-signing certificate is a separate human-approved supply-chain
decision, not silently implied by this standard.

**Unsigned builds:** without a configured code-signing certificate, `AuthenticodeStatus = NotSigned` is reported
truthfully; Windows SmartScreen/"unknown publisher" warnings are expected and must be documented. Local builds are not
release-qualified for public distribution; do not disable SmartScreen or instruct players to bypass enterprise policy.

**Commands:**

| Command | Purpose |
| --- | --- |
| `npm run build` | Renderer production build (`dist/`) |
| `npm run test` | Full vitest suite |
| `npm run check` | typecheck, validate, format, schemas, Bible, skills, i18n, tests |
| `npm run dist` | Production wrapper: build + NSIS installer + manifest/evidence (no publish) |
| `npm run release:check` | Release gate: version/config/icon/schema/migration/content/localization/tests/artifact integrity/PE/signing status → release manifest/notes |
| `npm run release:verify` | Verify an installer artifact (PE metadata, hash, size, signing status, packaged resources) |
| `node tools/evidence/persistence-bench.mjs` | Legacy-vs-envelope microbenchmark + bounded-backup/write-coalescing evidence |
| `node tools/release/verify-installer.mjs` / release E2E | Real installed QA lifecycle; see [RELEASE_QA.md](../../reports/production/release/RELEASE_QA.md) |

See [RELEASE_WORKFLOW.md](../release/RELEASE_WORKFLOW.md) for the current step-by-step release and QA procedure.

## 10. Content additions, removals and future compatibility

Definitions and ownership are separate: content JSON defines what a creature, variant, tile, object, skin, egg, reward,
event, achievement, dialogue line or habitat *is*; a save records only stable IDs and player-owned quantities/state.

* Stable IDs are permanent once shipped (creature instance id, species/family key, variant id, tile/object/skin
  definition id, unlock/reward id, achievement/event/dialogue/rule ids, snapshot id). Never use translated names, display
  labels, positions, timestamps or array indices as identity. `nameKey`/localized labels are presentation only.
* New definitions are additive. Existing saves do not need the new definition to load: unknown/missing definitions must
  be shown as a localized safe placeholder or kept dormant, never silently deleted, converted to another rarity/variant
  or allowed to crash hydration. New fields on owned records get additive defaults in normalization/migration.
* Renaming content updates labels/catalog keys while stable IDs and saved ownership continue. Removing/retiring a
  definition requires a human-approved, explicitly versioned mapping or placeholder policy; owned instances remain in
  the save (or are converted only by an explicit audited migration/compensation rule in a new schema version) with no
  rarity downgrade/upgrade and no silent deletion. A content digest change alone never mutates a save.
* Content IDs, localization keys and ownership compatibility are validated by `npm run validate`, `npm run i18n:check`
  and save tests. A content change that requires rewriting saved state must bump the save schema and add a migration;
  otherwise it must remain read-compatible.
* Definition removals/aliases, economy/progression rebalances, currency conversions or compensation are explicit,
  versioned, deterministic, auditable and non-duplicating. They never run implicitly on app update or content digest
  change. Trial/candidate content is not inserted into shipping saves as though approved.

## 11. Save compatibility test matrix

Every release candidate must keep automated coverage for:

| Area | Required automated evidence |
| --- | --- |
| Envelope | Creation/round-trip/reopen; identity + createdAt stable; revision/updatedAt increment; independent app/content/schema metadata; malformed/tampered envelope rejection; legacy upgrade chain; no partial writes/temp leftovers |
| Migrations | Legacy v1→v5, v2→v5, v3→v5, v4→v5 via the real registry; custom future envelope chain v5→v6→v7; newer v6/v99 refusal with no mutation; deterministic/idempotent second run; injected mid-step failure leaves raw untouched; retry consumes once/no duplicate rewards; migration audit entries |
| Recovery/backups | Rotation of previous healthy primary; checkpoint/daily creation and retention limits; corrupt primary → last-good restoration; corrupt last-good → checkpoint/daily; no valid backup → `unreadable` with byte-exact quarantine, no writes until explicit fresh; quarantine failure; renderer-rejected primary skip-own-bytes and older fallback; unknown/quarantine files never pruned; newer-schema protected |
| Player state | Currency/receipts, gacha wallet/history, creatures/roster, owned tiles/objects/skins and habitats/world layout, journal/memories, settings/gameplay preferences survive envelope save/load and exports; payload v4 normalization tests remain green |
| Updates/install | Pre-update backup + pending marker; new app version completion log; graceful exit flush/backup; real NSIS clean install/relaunch, in-place upgrade old→new, legacy-save migration, corrupt-primary recovery, uninstall-preserve + reinstall-recover, interrupted save (see [RELEASE_QA.md](../../reports/production/release/RELEASE_QA.md)) |
| Export/import | Portable builder emits only five fields and embedded pictures; parser rejects malformed/extra fields/oversized/tampered/newer; one-time token + explicit confirm + pre-import backup + failure leaves old primary; old profile data/text/snapshot pictures survive; no paths/secrets/logs |
| Versions/content | package SemVer == PE == installer/tray/About/manifest; schema/migration constants; content digest deterministic and independent; content IDs/content localization gates; installer present; unsigned status truthful |
| Performance | No per-frame persistence/serialization; async/debounced non-critical writes, sync only value/exit boundaries; save/load microbench vs legacy; bounded backup files/bytes; real installed launch/renderer errors clean. Full FPS soak remains a separate release-readiness evidence item until run on the candidate |

Existing tests must continue passing; where an evidence script legitimately reads the on-disk format, update it to the
envelope contract and keep the old behaviour covered at the payload/migration layer rather than weakening assertions.

## 12. Security and honest limits

* Electron renderer runs with `contextIsolation` + sandbox + narrow preload. New persistence/update/backup IPC validates the
  sender is this app's main window document (`pb://app`; loopback dev server only in unpackaged dev), accepts no arbitrary
  filesystem paths, and owns all dialogs and file I/O in the main process. Tokens are random one-time capabilities with
  bounded lifetime; update URLs require HTTPS (loopback QA exception), bounded manifest/installer sizes and mandatory
  SHA-256 from the manifest. Local backups/migrations are validated for structure and integrity, not signed.
* **Local saves are not tamper-proof.** A player with filesystem access can edit them. Validation prevents accidental
  corruption and malformed data, not a determined local attacker; online feeds need HTTPS and publisher signing before
  production use. Exports intentionally contain only player-owned data and embedded pictures, which are private but not
  encrypted — players should store them privately.
* No cloud sync, account system, telemetry or background network check exists. Update checking and downloads happen only
  after explicit player action when a feed is configured. No analytics or personal data is exported/uploaded.
* Never claim signed, online-updatable, cloud-synced, uninstall-wipes-data or tamper-proof behaviour beyond what the
  current evidence proves. Report blockers in the backlog and release QA, not only in chat.

## 13. Changing this standard

This standard is permanent and lives in the repository, not in a session note. Changes require explicit Product Owner
authorisation, an ADR if architectural, updated automated tests and evidence, and corresponding updates to `AGENTS.md`,
the Master Bible (chs. 08–10 and decisions), release workflow, DoD and backlog. Never weaken a guarantee to make a test
pass; mark a real blocker instead. `approved/` is never edited by agents and automated tests never constitute approval.
