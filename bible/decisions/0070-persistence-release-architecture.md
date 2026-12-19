# ADR 0070: Persistence, save versioning, installer and update boundary

Status: Accepted (engineering implementation) 2026-12-18. Not a release approval, signature approval or publication
authorisation. Human art/copy review, signing credentials, hosted release infrastructure and any future online
self-service update remain separate decisions.

## Context

The desktop game had a durable save guardian (`save-store.cjs`) but still stored a bare v4 `save.json` in a flat
Electron profile, with one rotating backup, no explicit save schema envelope, no retention policy beyond the previous
primary, no pre-update migration record, no portable player-controlled export/import, no in-game About/version surface,
and only a locally built portable executable. Electron's default `userData` could differ between an unpackaged dev
checkout (`pocket-biomes`) and the packaged product (`Dioramates`). The product now needs production persistence,
versioning, installation, upgrade and release rules that future content and feature work cannot bypass.

## Decision

1. **Player data identity is explicit and separate from application files.** Canonical root is
   `app.getPath('appData')/Dioramates` (Windows `%APPDATA%\Dioramates`), set before ready; `PB_USER_DATA` is the only
   isolated override. Packaged builds use the NSIS per-user/chosen install directory and never store saves there. A
   legacy dev `%APPDATA%\pocket-biomes` profile is copied once into an empty canonical profile (originals untouched).
   `--profile-info` is a read-only diagnostic. This also adds the previously missing rule **PLAYER PROGRESSION IS
   SACRED** to the permanent standard (see [SAVE_AND_RELEASE_STANDARD](../../docs/persistence/SAVE_AND_RELEASE_STANDARD.md)).
2. **One versioned envelope wraps the existing v4 payload.** `saveSchemaVersion: 5` adds format/version/playerId/
   createdAt/updatedAt/revision/payload metadata while the in-memory `PlayerSaveData` v4 contract and existing
   `parseSave` normalization remain authoritative. App version (`package.json` SemVer via `app.getVersion()`), save
   schema version (schema module constant) and content version (deterministic digest of canonical content JSON) are
   independent and recorded per saved revision.
3. **Sequential pure CJS migration registry in the main-process boundary.** `electron/save-schema.cjs` +
   `electron/save-migrations.cjs` implement legacy v1→v2→v3→v4→v5 and a future envelope step registry. Migrations are
   deterministic, defensive-copied, ordered, validated before/after, and grants-free. The renderer's TypeScript
   `parseSave` remains the in-memory legacy/optional-state normalizer; CJS legacy migrations match its payload semantics
   for v1–v3 and wrap v4 payload-neutrally (see the 81 migration tests and differential checks in the implementation
   report). Main owns schema detection so a newer save is protected before any renderer work.
4. **Atomic repository + bounded backup vault + migration/update audit.** `PersistentSaveStore` extends the proven
   `SaveStore` atomic/quarantine helpers. Previous healthy primaries rotate into `save.backup.json`; `BackupVault` keeps
   bounded checkpoints (8), daily (7), pre-migration (5), pre-update (5), pre-import (3); metadata keeps install state,
   migration outcomes and update/import records. Exact raw bytes are copied before migration/update/import. Recovery
   tries last-good, checkpoints, daily and explicit pre-* copies in order after byte-verified quarantine; a newer or
   failed-migration primary is never quarantined/overwritten and never offers a fresh start. Only an unreadable primary
   with verified quarantine may be replaced through the player's explicit fresh-garden action.
5. **Durability boundaries stay synchronous where value is involved.** Value commands/offline grants/capacity repair
   retain commit-before-acknowledgement via `pb:save-sync`. Other meaningful events use a 450 ms trailing debounce;
   periodic 20 s autosave remains; graceful exit forces a final save and backup rotation; quit/update/export/import use
   a bounded `pb:flush-request`/`pb:flush-ack` handshake. The render loop never serializes per frame. Import success
   fences the old renderer until reload; update launch fences normal writes until quit.
6. **Player-controlled portable backups.** A strict five-field `dioramates-backup` v1 container embeds the envelope and
   verified snapshot pictures as data URLs; export excludes logs/shell settings/secrets/machine paths. Import uses a
   main-owned native dialog, strict size/schema/migration validation, a summary + accessible explicit confirmation,
   one-time token, pre-import backup (or quarantine evidence), atomic replacement, old-primary preservation on failure
   and import identity/revision continuation. Not cloud sync and not tamper-proof.
7. **Real NSIS installer + single version source + release automation.** electron-builder targets NSIS x64 plus the
   existing portable target; assisted per-user install with changeable folder, Start Menu/desktop shortcuts, uninstall
   entry, icon built from original art, `Dioramates-Setup-<semver>-x64.exe`, uninstall preserves app data. App version
   becomes `0.2.0`; Electron/PE/tray/About/manifest/notes derive from package.json. `npm run dist` builds via a
   production wrapper; `npm run release:check` validates config/versions/schema plan/content/localization/tests/artifact
   integrity and writes manifest/notes; no step publishes. Unsigned builds report `NotSigned` honestly.
8. **Manual updates are first-class; online checking is implemented but unconfigured by default.** A feed-configured
   SemVer client (`update-service.cjs`) performs strict manifest validation, bounded HTTPS download with progress,
   mandatory SHA-256/size verification, `.part` cleanup and user-controlled installer launch after flush + pre-update
   backup. No endpoint/credential/certificate/release is fabricated; absent `DIORAMATES_UPDATE_FEED_URL`, the localized
   About/tray state explains the manual installer path. Electron-builder's generated `app-update.yml` and
   `electron-updater` are not used. Hosted feed, baked-in URL, signing and an online end-to-end test remain explicit
   blockers/follow-ups.
9. **Tray and About & Updates expose the installed version and real capabilities only.** Tray tooltip/menu version
   entry/version dialog read `app.getVersion()` and update with language; tray adds Settings and Check for Updates
   commands via the existing renderer. Settings keeps exactly four tabs and adds the About & Updates section at the
   bottom of Window (version, channel, localized update state/release notes, Check/Install when configured, Export,
   Import with confirmation, Open save folder, collapsed technical diagnostics). All strings are in en-US + th-TH.
10. **Future content is additive and ID-based.** Shipped IDs are permanent; definitions are separate from ownership;
    renames/removals use explicit mapping/placeholder policy or a new audited migration, never silent deletion or rarity
    change. Content digest changes alone never mutate saves. DoD, AGENTS, Bible and release workflow are updated so
    persistence/versioning/install checks are permanent prerequisites, not one-off task notes.

## Alternatives considered

* **Keep flat bare saves and rely on renderer-only migrations.** Rejected: shell could not detect/protect future data
  before hydration; no revision/identity/backups/audit; no portable metadata.
* **Rewrite the whole save store or move all payload parsing into CJS.** Rejected: high regression risk to 1,342
  existing tests and normalized optional gameplay state. Extending `SaveStore` with a separate production repository
  preserves proven atomic/quarantine helpers and the existing payload contract while adding envelope ownership in main.
* **electron-updater / background auto-update.** Rejected for this release: no real release host, signing certificate or
  published feed exists; installing an auto-updater dependency and claiming self-update would be unverified and unsafe.
  A small bounded client with explicit feed configuration and manual installer path is honest and testable now.
* **Move saves under app directory or zip the whole profile in place.** Rejected: violates OS user-data separation,
  creates admin/upgrade/uninstall data-loss risk, and would include private logs/settings in portable exports.
* **One backup slot only.** Rejected: cannot survive a corrupt/missing last-good, schema migration problems, or allow a
  bounded rollback chain; retention and categories are explicit and tested.
* **Automatic version/content conversions or compensation on upgrade.** Rejected: any future conversion must be an
  explicit audited migration/rule; silent currency/rarity manipulation would violate progression and economy rules.

## Consequences

* Production on-disk format changes from bare v4 to envelope v5; old builds cannot read newer envelope as v4, and must
  refuse it. The first 0.2.0 launch upgrades legacy v1–v4 profiles with backups/audit; reopening is pass-through.
* Electron main gains the schema/migration/backup/update/transfer responsibilities and a trusted-sender boundary; native
  file dialogs and installer launch stay in main, renderer only receives summaries/tokens.
* Tests/evidence that previously read raw `save.json` fields must read `payload.*` or use the exported helpers; legacy
  SaveStore tests remain unchanged and green. Snapshot media GC now scans backup vaults so pictures referenced only by
  backups survive.
* The local publishing policy now classifies `locales/`, `public/fonts` and `build/` as included project files and the
  manifest was refreshed for generated localization evidence; the lightweight repository publisher remains a separate,
  explicit, human-authorised path and is not the installer/update channel.
* Release readiness still depends on real install/upgrade QA results, signing credentials, a real hosted feed if online
  self-service updates are desired, human Thai/visual review and performance soak on the final candidate. This ADR does
  not waive any of them and does not approve art, copy, pricing, release or public distribution.

## References

* [Save and Release Standard](../../docs/persistence/SAVE_AND_RELEASE_STANDARD.md) · [Architecture](../../docs/persistence/ARCHITECTURE.md) · [Implementation report](../../docs/persistence/IMPLEMENTATION_REPORT.md)
* [ADR 0069 localization](0069-localization-architecture.md) · [ADR 0050 startup diagnostics](0050-desktop-startup-diagnostics-and-local-runtime.md) · BL-0001/0011/0034 durable saves/receipts/snapshot store
* `electron/{app-info,save-schema,save-migrations,save-backup,persistent-save-store,update-service,save-store,snapshot-store}.cjs`
* `tests/{saveSchemaMigration,persistenceRelease,saveBackupVault,saveStore,snapshotMediaStore,updateService,appInfo,shellLocalization}.test.ts`
