# Persistence, Update and Release Architecture

This page maps the implemented system to its modules and IPC boundaries. The normative rules are in
[SAVE_AND_RELEASE_STANDARD.md](SAVE_AND_RELEASE_STANDARD.md); decision record: [ADR 0070](../../bible/decisions/0070-persistence-release-architecture.md).

The [shared content registry](../production/CONTENT_REGISTRY.md) maps stable scene and section IDs to
definitions. The content digest includes the registry and changes independently of the save schema.
Registry synchronization preserves saved IDs, player ownership and the existing persistence boundary.

## Process and storage boundary

```
┌──────────────────────────── packaged application files (read-only player data boundary) ─────────────────────────┐
│ Dioramates.exe · resources/app.asar? (asar:false → resources/app) · resources/content · resources/locales · build icon │
│ installed under user-chosen per-user dir (%LOCALAPPDATA%\\Programs\\Dioramates by default); replaced in place by NSIS    │
└──────────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
                                      │ never stores player saves
┌──────────────────────────────────── player-data root: %APPDATA%\\Dioramates (or PB_USER_DATA for QA) ─────────────────┐
│ save.json (envelope v5) · save.backup.json (last good) · save.corrupt-*.json (quarantine) · save.pre-*.json              │
│ backups/{checkpoints,daily,pre-migration,pre-update,pre-import}/ · metadata/{install-state,migrations,updates,pending-update}.json │
│ snapshots/snap-<digest>.<ext> (verified sidecars) · settings.json (shell prefs) · logs/ (bounded diagnostics) · updates/ (verified installer) │
└──────────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

`app.setPath('userData', appData/Dioramates)` happens before ready unless `PB_USER_DATA` explicitly selects an isolated
root. `--profile-info` prints identity/paths/versions and exits without touching profile files (an explicitly supplied, absent `PB_USER_DATA` folder may be created empty). Legacy dev discovery
copies `%APPDATA%/pocket-biomes` player entries once only when the canonical root has none; the originals stay.

## Modules

| Module | Responsibility |
| --- | --- |
| `electron/app-info.cjs` | Canonical app id/name/publisher/profile dirname; deterministic content catalog digest; profile identity resolution; one-time legacy dev profile copy. No version constants duplicated. |
| `electron/save-schema.cjs` | Save schema v5 constants, classification, envelope build/validate, revision/identity rules, portable backup v1 build/parse, payload summaries and display-safe metadata. Pure, no I/O/time/randomness unless injected. |
| `electron/save-migrations.cjs` | Frozen sequential registry (`v001-v002` … `v004-v005` + future envelope steps), legacy validation, pure migration runner returning structured success/failure; defensive clones; no rewards. |
| `electron/save-backup.cjs` (`BackupVault`) | Categorised bounded backup directory, atomic copies, per-category retention, ordered recovery candidates. Never touches primary/quarantine/foreign files. |
| `electron/persistent-save-store.cjs` | Production save repository used by main. Envelope load/save, pre-update/pre-migration/pre-import backups, recovery/quarantine, migration invocation/audit, install-state, graceful pre-update marker, export read, confirmed import. Extends the proven `SaveStore` atomic/quarantine helpers. |
| `electron/save-store.cjs` | Unchanged legacy-guard foundation for atomic write, byte-verified quarantine, `snapshot`, and existing focused unit tests. Also exports `isPlausibleSave` used as payload structural guard. |
| `electron/snapshot-store.cjs` | Separate content-addressed snapshot media sidecars; hydration/offload; orphan GC now scans envelope primary, envelope last-good/quarantine and bounded `backups/**` so pictures referenced only by backups are never collected. |
| `electron/update-service.cjs` | Optional feed-configured SemVer check, strict manifest validation, bounded HTTPS/loopback download with progress, `.part` → SHA-256/size verification, ready-to-install state. Unconfigured without an explicit feed URL. No auto-apply, no fabricated endpoint. |
| `electron/preload.cjs` | Narrow contextBridge API: existing window/save/settings calls plus About/update/backup/import/folder/flush/UI-command methods. No filesystem, shell, paths or raw tokens beyond one-time import token. |
| `electron/main.cjs` | Canonical profile selection, single-instance lock, trusted-sender IPC checks, native dialogs, export/import orchestration, update lifecycle (flush → validate → pre-update backup → launch installer → quit), renderer flush handshake, import-reload/update write fences, tray version/Settings/Check for Updates, what's-new/version dialog, graceful-quit flush. |
| `electron/preload.cjs` + `src/desktop/main.ts` | Renderer save lifecycle: synchronous commit hook for value; 450 ms debounce for other meaningful events; 20 s periodic autosave; forced final save on graceful reload/exit; flush-request listener; localized migration/newer/migration-failure recovery gates; toast notices. |
| `src/desktop/player/index.ts`, `viewModel.ts` | Settings → Window bottom "About & Updates" section: game/version/channel/update state/release notes, Check for Updates, install available update (user-controlled), Export backup, Import backup with accessible summary + explicit confirmation, Open save folder, collapsed advanced diagnostics. Four Settings tabs, Mini/Standard/Max layout preserved. |
| `package.json`, `build/`, `tools/release/` | SemVer source (`0.2.0`), electron-builder NSIS + portable config, original icon assets, production `dist` wrapper, `release:check` gate, manifest/release notes, installer/PE verification, QA build staging and installed lifecycle E2E. |
| `locales/{en-US,th-TH}/shell.json`, `ui-settings.json`, `keys.generated.ts` | All new tray/version/recovery/About/update/backup copy in both languages; `npm run i18n:check` parity. |
| `tools/evidence/persistence-bench.mjs` | Legacy-vs-envelope I/O microbenchmark, serialization cost, bounded backup counts, burst write coalescing evidence. |

## Save write data flow

1. Value command (purchase/hatch/place/rename/tile/skin/receipt-bearing op): renderer `runCommand` computes new state +
   receipt in memory, calls commit hook → `writeStateSync` → `pb:save-sync` → main validates sender → snapshot media
   offload (if journal pictures changed) → `PersistentSaveStore.save(payload)` → validates payload, rotates previous
   healthy primary into `save.backup.json`, builds next envelope (same playerId/createdAt, revision+1, new
   game/content versions/updatedAt), atomically writes primary → best-effort daily/checkpoint copies → returns; only then
   does the command acknowledge/emit. Failure rolls the command back in the existing ledger contract.
2. Non-critical meaningful event: `schedulePersist()` marks dirty and (re)starts a 450 ms timer; trailing call uses
   `pb:save` (async) with the same shell save path. Point ticks do not schedule per-tick writes; they ride the 20 s
   periodic autosave, which also drives checkpoint cadence. Graceful reload/exit forces a final save.
3. Quit/update/export/import: main sends `pb:flush-request`; renderer `flushSaveNow(force?)` confirms or performs a
   synchronous commit and replies `pb:flush-ack`; main continues only on success (quit is best-effort bounded, then
   closes). After an import success or update launch, main ignores old-renderer saves until `pb:init` on the next page.
4. Periodic 20 s autosave calls the async path; the store's policy may add a bounded checkpoint copy; daily copy is
   written only for the first good save of a local day. No render path calls persistence per frame.

Snapshot media: `offloadForSave` writes verified sidecars *before* the envelope commit; GC runs only after a successful
commit and fails closed if any live/quarantine/backup reference cannot be verified. Exports hydrate sidecars into data
URLs inside the payload; imports offload them into sidecars before replacing the primary. Backups/checkpoints remain
small metadata-only envelopes.

## Load, recovery and migration data flow

```
pb:init → PersistentSaveStore.load()
  ├─ read raw primary (I/O error → io-error, no writes)
  ├─ classifySave
  │    ├─ future envelope → newer-schema (no write/quarantine/backup/restore) → renderer gate (retry only)
  │    ├─ current valid envelope → optional pre-update backup → install-state → payload
  │    ├─ legacy v1–v4 → exact pre-migration (+ pre-update) backups → migrateRawSave → validate
  │    │       success → atomic envelope write → audit → payload + migrated info (toast)
  │    │       step failure → migration-failed (original untouched, retry-only gate)
  │    │       invalid shape → quarantine → candidate recovery
  │    └─ malformed / invalid → byte-verified quarantine → candidate scan
  │            last-good → checkpoints newest→oldest → daily newest→oldest → pre-migration/pre-update/pre-import
  │            first valid/migratable candidate restored atomically → recovered-from-backup + player notice
  │            none → missing (no primary) or unreadable (quarantine evidence) → renderer gate; fresh only when unreadable + verified quarantine
  └─ payload → SnapshotMediaStore.hydrateSave → init.save + recovery info
```

Renderer rejection path: `world.saveCorrupt` from schema/parse failure → `pb:save-rejected` →
`PersistentSaveStore.rejectPrimary()` quarantines byte-exactly, remembers the rejected hash, scans older candidates,
restores and reloads; if none validates, the explicit gate appears. Every gate blocks async/sync/interval saves by
`saveReady=false` and renderer-side guards.

## Export / import flow

```
Settings Export → pb:save-export → flush renderer → currentForExport → hydrate snapshots → buildPortableBackup (5 fields)
 → native Save dialog (main-owned path) → writeFileAtomic chosen path (≤48 MiB) → {ok,fileName,bytes}

Settings Import → pb:save-import-pick → native Open dialog → size/read/JSON → parsePortableBackup (structural + schema)
 → migrate embedded envelope in memory (never on disk) → summary → one-time token (5 min, max 4 pending)
 → UI accessible confirmation showing backup version/schema/date/points/creatures/etc.
     Cancel/Escape/close → pb:save-import-discard(token)
     Confirm → pb:save-import-apply(token) [token consumed] → flush renderer → offload embedded snapshots to sidecars
       → importPayload: validate imported identity, pre-import backup (or quarantine) of current primary, atomic envelope write
       → import-reload write fence → old page reloads → new page pb:init reads imported garden → inline feedback/toast
```

Failure at pick/confirm/offload/backup/write never replaces the current primary; the UI shows a localized persistent
notice that the current garden is unchanged. Incompatible newer backups return found/supported versions and no token.

## Update lifecycle

Manual: user downloads a newer `Dioramates-Setup-<version>-x64.exe` and runs it; NSIS replaces app files in place,
shortcuts/uninstall entry update; `%APPDATA%\Dioramates` is untouched; first newer-app launch creates pre-update backup,
migrates the legacy/old envelope sequentially, validates, records completion, resumes. Uninstall removes app files only;
reinstall reads the same profile. Downgrade over a newer save surfaces the protected newer-schema gate.

Optional online:

```
Settings/tray Check for Updates → updateService.check() [only if DIORAMATES_UPDATE_FEED_URL configured; default unconfigured]
  → manifest schemaVersion 1 validation → SemVer compare against app.getVersion() → up-to-date | available | error
User clicks Install → updateService.prepareInstall() → download to updates/<name>.part with progress
  → enforce size, SHA-256 match → atomic rename → ready-to-install
  → flush renderer save (abort on failure) → PersistentSaveStore.prepareForUpdate(target): validate current primary,
     exact pre-update backup + metadata/pending-update.json → spawn verified installer interactively, detached
  → block normal writes → quit; next launch records update-completed and consumes pending marker
```

No online endpoint/credential/certificate is shipped or invented; the feed URL is an explicit operator/QA hook.
See the standard §9 for the remaining external release-infrastructure setup (hosting, baked feed URL, signing,
hosted end-to-end verification).

## Release pipeline

```
npm run dist → tools/release/release.mjs:
  npm run build (dist/ aggregate digest) → electron-builder --win nsis --x64 --publish never
  → release/Dioramates-Setup-<version>-x64.exe (PE metadata NotSigned until signed)
  → manifest/notes/evidence (artifact size/SHA-256, version, schema/content, source, checks)
npm run release:check → version/NSIS/icon/identity checks, schema/migration constants and plan, content/localization,
  full `npm run check` (or explicit --skip-tests fast pass), artifact PE version/name/signing/size/hash, packaged
  resources (content/locales/icon), manifest validation → reports/production/release/release-check.json + release manifest/notes
real QA: old QA installer + final installer via identical production pipeline; installed A–F lifecycle in isolated PB_USER_DATA;
  reports/production/release/{installation-verification.json,RELEASE_QA.md,artifact facts}; see docs/release/RELEASE_WORKFLOW.md
```

No build step publishes, tags, uploads or signs. Old `release/*.exe` artifacts and real player profiles are never
deleted by QA; temporary installs/profiles use QA-specific locations and are cleaned up explicitly.
