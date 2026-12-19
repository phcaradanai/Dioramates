# Dioramates 0.2.0 — Persistence, Recovery & Windows Installer

_Generated 2026-12-18T12:16:15.475Z from the release manifest — do not edit by hand; rebuild with `npm run dist` / `npm run release:check`._

**Status:** local unsigned release candidate · **Signing:** unsigned (Authenticode: NotSigned) · **Published:** no

## Release facts

| Field | Value |
|---|---|
| Product | Dioramates |
| Application version | 0.2.0 |
| App ID | com.dioramates.pocketbiomes |
| Installer artifact | `release/Dioramates-Setup-0.2.0-x64.exe` |
| Size | 466,727,798 bytes (445.1 MiB) |
| SHA-256 | `3af176f3470d3abdad2a9fb5a99dc21223637bc99329708da8113c5b3caa4151` |
| Built | 2026-12-18T12:20:22.221Z (builder 26.18.0, 254 s) |
| Save schema | 5 |
| Content version | `sha256:44afaa1a5502de04` |
| Source revision | 077459f894cee880bfff93144db4ea2a47b97c42 on `feat/persistence-release` (uncommitted worktree changes; shipped runtime identified by dist digest + artifact SHA-256) |
| Runtime | Electron 45.7.0 · electron-builder 26.18.0 |

## Verification status

- Release gate: Passed 184/184 release checks — automated tests passed (1456 tests / 120 files); checked 2026-12-18T12:25:16.413Z.
- Machine-readable manifest: `reports/production/release/release-manifest.json` · gate report: `reports/production/release/release-check.json`
- Installation, upgrade, uninstall/reinstall and recovery evidence on the installed executables: `reports/production/release/installation-verification.json`, `docs/release/RELEASE_QA.md`.

Dioramates 0.2.0 makes your garden durable. Player data now lives in one canonical profile folder, saves are written through a versioned schema with ordered migrations from older saves, and automatic backups protect your progress when a write is interrupted or a save file is damaged.
It also ships as a real Windows installer: a per-user assisted setup that lets you choose where Dioramates is installed, adds Start Menu and Desktop shortcuts, registers an uninstaller, upgrades an older installation in place, and never deletes your garden when you upgrade or uninstall.

## What’s in this release

### Persistence

- Canonical player profile at %APPDATA%\Dioramates (save.json, save.backup.json, settings.json, backups, snapshots, logs) kept separate from the application files under the install directory.
- Versioned save schema with deterministic, ordered migrations: a legacy bare save is upgraded once into the current save format without changing your progress; re-launching does not migrate or reward twice.
- Safe writes with automatic backup rotation and a recoverable prior checkpoint.

### Recovery

- If the primary save is damaged or an interrupted write leaves it unreadable, the previous good backup is restored and the damaged bytes are preserved byte-for-byte as a quarantine copy.
- If no usable backup exists, Dioramates shows an explicit recovery dialog instead of silently starting over; it never overwrites the damaged primary while waiting for your choice.

### Version & About

- One authoritative application version (root package.json, 0.2.0) feeds Settings → Window → About & Updates, the tray version line, the packaged app metadata and installer names.
- Settings → Window → About & Updates shows the installed app version, channel and content catalog version separately, so you can tell an app update from a content change.
- Update status is shown honestly in About; this build is a local unsigned candidate with no publishing or signing credentials configured.

### Installer & upgrade

- Assisted per-user Windows installer (x64) with a selectable install folder, Start Menu and Desktop shortcuts, a standard Uninstall entry, and finish-page launch.
- Installing 0.2.0 over an older Dioramates install upgrades in place; your profile is not part of the install directory and is left untouched.
- Uninstalling removes application files, shortcuts and the registry entry only. Reinstalling finds your garden again.

### Languages & content

- English and ภาษาไทย remain first-class: UI, tray, native dialogs and content metadata ship in both catalogs.
- The game remains fully playable while offline; nothing in this release requires an account or a network connection.

## Install, upgrade and uninstall

1. **Install:** run the Setup executable. It is an assisted, per-user installer (no administrator rights required for the default per-user mode); pick the folder if you want a different location. It creates a Start Menu shortcut (`Dioramates`), a Desktop shortcut, and an uninstall entry under Settings → Apps. The finish page offers to launch Dioramates.
2. **Silent/scripted install:** `Dioramates-Setup-0.2.0-x64.exe /S /currentuser /D=<absolute-folder>` — `/D=` must be last and contain no quotes. The folder name must include `Dioramates` or the installer appends it.
3. **Upgrade:** run the new Setup over the installed version (same folder). Application files are replaced; your profile under `%APPDATA%\Dioramates` is not touched by the installer. The first launch of 0.2.0 migrates older saves.
4. **Uninstall:** Settings → Apps → Dioramates → Uninstall, or run `Uninstall Dioramates.exe` from the install folder (silent: `/currentuser /S`). Only application files, shortcuts and registry entries are removed. `%APPDATA%\Dioramates` is left in place so a reinstall recovers your garden. Deleting that folder is a separate, manual, destructive choice that the uninstaller never makes for you.

### Upgrade notes

- Install Dioramates-Setup-0.2.0-x64.exe over your existing Dioramates installation (or choose a new folder). Player data is never stored inside the install folder, so it is not moved or removed by the installer.
- Saves written by earlier 0.1.x builds are migrated on first launch of 0.2.0. A byte-verified copy of the pre-migration save is kept before the first write; the migration is idempotent on subsequent launches.
- If you previously ran an unpacked/local development build, its profile at %APPDATA%\Dioramates is reused; a legacy %APPDATA%\pocket-biomes profile is discovered and copied once without deleting the original.

## Version policy

- The application version is SemVer and has exactly one authoritative source: root `package.json` `version`. Installer/app metadata, artifact names, Settings → Window → About & Updates and the tray version derive from it.
- MAJOR = incompatible product/platform changes; MINOR = user-facing features or durability guarantees; PATCH = backwards-compatible fixes and rebuilds. A released version is never reused with different content.
- Save schema version, content version, installer GUID and release-package revision are independent identifiers. A content-only change (new content digest) or a patch rebuild can ship under the same app version only when durability and migration guarantees are unchanged; a save-schema bump requires at least a MINOR release and a tested migration path.
- Full policy and release checklist: `docs/release/RELEASE_WORKFLOW.md`.

## Known limitations & honesty notes

- Unsigned local candidate: the installer and application executable are NotSigned and carry no publisher identity. Windows SmartScreen or your organisation policy may warn before running an unsigned installer. Do not treat it as a public, signed, or store release.
- No automatic self-update is shipped or exercised in this release; the About panel reports update-check state honestly and never downloads or installs code. Publishing, signing, notarising and public distribution are owner decisions outside this workstream.
- Verified on Windows 11 x64 in an isolated per-user test profile with the English and Thai resources. macOS/Linux installers, ARM64, MSI/MSIX, per-machine (all-users) installs and app-store channels are out of scope.
- Installer UI text follows the operating system language (English / Thai installer languages are bundled); the game UI follows its own persisted Language setting.
- Unsigned local candidate (NotSigned): no Authenticode signature, timestamp or publisher validation; Windows SmartScreen may warn. Not a public/signed/store release.
- No automatic update feed is configured or used by the release tooling; the runtime updater is explicit-feed only and does not use the auto-generated app-update.yml / electron-updater. Publishing and signing are owner decisions and were not performed.
- Release gate evidence is bound to this artifact SHA-256: rebuilding changes the hash and requires re-running `npm run release:check` (and the installed E2E for a release claim).

---

Copyright © 2026 Dioramates. Artifact built locally from source; no signing, publishing or uploading was performed by the release tooling.
