/**
 * Dioramates release notes — curated human copy + renderer.
 *
 * The facts (artifact name, size, SHA-256, build time, validation state, signing status) always come from the
 * release manifest. Curated product copy lives per version below; it must only describe behaviour that the
 * automated gates and the real installed E2E actually exercised. Update this file when cutting a version.
 */
export const RELEASES = {
  '0.2.0': {
    title: 'Dioramates 0.2.0 — Persistence, Recovery & Windows Installer',
    codename: 'Persistence release',
    summary: [
      'Dioramates 0.2.0 makes your garden durable. Player data now lives in one canonical profile folder, saves are written through a versioned schema with ordered migrations from older saves, and automatic backups protect your progress when a write is interrupted or a save file is damaged.',
      'It also ships as a real Windows installer: a per-user assisted setup that lets you choose where Dioramates is installed, adds Start Menu and Desktop shortcuts, registers an uninstaller, upgrades an older installation in place, and never deletes your garden when you upgrade or uninstall.',
    ],
    highlights: [
      { area: 'Persistence', items: [
        'Canonical player profile at %APPDATA%\\Dioramates (save.json, save.backup.json, settings.json, backups, snapshots, logs) kept separate from the application files under the install directory.',
        'Versioned save schema with deterministic, ordered migrations: a legacy bare save is upgraded once into the current save format without changing your progress; re-launching does not migrate or reward twice.',
        'Safe writes with automatic backup rotation and a recoverable prior checkpoint.',
      ] },
      { area: 'Recovery', items: [
        'If the primary save is damaged or an interrupted write leaves it unreadable, the previous good backup is restored and the damaged bytes are preserved byte-for-byte as a quarantine copy.',
        'If no usable backup exists, Dioramates shows an explicit recovery dialog instead of silently starting over; it never overwrites the damaged primary while waiting for your choice.',
      ] },
      { area: 'Version & About', items: [
      'One authoritative application version (root package.json, 0.2.0) feeds Settings → Window → About & Updates, the tray version line, the packaged app metadata and installer names.',
      'Settings → Window → About & Updates shows the installed app version, channel and content catalog version separately, so you can tell an app update from a content change.',
        'Update status is shown honestly in About; this build is a local unsigned candidate with no publishing or signing credentials configured.',
      ] },
      { area: 'Installer & upgrade', items: [
        'Assisted per-user Windows installer (x64) with a selectable install folder, Start Menu and Desktop shortcuts, a standard Uninstall entry, and finish-page launch.',
        'Installing 0.2.0 over an older Dioramates install upgrades in place; your profile is not part of the install directory and is left untouched.',
        'Uninstalling removes application files, shortcuts and the registry entry only. Reinstalling finds your garden again.',
      ] },
      { area: 'Languages & content', items: [
        'English and ภาษาไทย remain first-class: UI, tray, native dialogs and content metadata ship in both catalogs.',
        'The game remains fully playable while offline; nothing in this release requires an account or a network connection.',
      ] },
    ],
    upgradeNotes: [
      'Install Dioramates-Setup-0.2.0-x64.exe over your existing Dioramates installation (or choose a new folder). Player data is never stored inside the install folder, so it is not moved or removed by the installer.',
      'Saves written by earlier 0.1.x builds are migrated on first launch of 0.2.0. A byte-verified copy of the pre-migration save is kept before the first write; the migration is idempotent on subsequent launches.',
      'If you previously ran an unpacked/local development build, its profile at %APPDATA%\\Dioramates is reused; a legacy %APPDATA%\\pocket-biomes profile is discovered and copied once without deleting the original.',
    ],
    limitations: [
      'Unsigned local candidate: the installer and application executable are NotSigned and carry no publisher identity. Windows SmartScreen or your organisation policy may warn before running an unsigned installer. Do not treat it as a public, signed, or store release.',
      'No automatic self-update is shipped or exercised in this release; the About panel reports update-check state honestly and never downloads or installs code. Publishing, signing, notarising and public distribution are owner decisions outside this workstream.',
      'Verified on Windows 11 x64 in an isolated per-user test profile with the English and Thai resources. macOS/Linux installers, ARM64, MSI/MSIX, per-machine (all-users) installs and app-store channels are out of scope.',
      'Installer UI text follows the operating system language (English / Thai installer languages are bundled); the game UI follows its own persisted Language setting.',
    ],
  },
};

export function releaseTitle(version) {
  return RELEASES[version]?.title ?? `Dioramates ${version}`;
}

function fmtBytes(n) {
  if (!Number.isFinite(n)) return 'n/a';
  return `${n.toLocaleString('en-US')} bytes (${(n / (1024 * 1024)).toFixed(1)} MiB)`;
}

function validationLine(validation) {
  if (!validation || validation.status === 'pending') return 'Pending — run `npm run release:check` against this exact artifact.';
  if (validation.status === 'failed') return `FAILED — ${validation.summary?.failed ?? '?'} check(s) failed; see release-check.json.`;
  if (validation.status === 'static-only') {
    const s = validation.summary ?? {};
    return `Static-only pass — ${s.passed ?? '?'}/${s.total ?? '?'} release checks passed; the full automated test suite (\`npm run check\`) was SKIPPED for this invocation, so this is not a full release gate. Run \`npm run release:check\` without \`--skip-tests\` before a release claim.`;
  }
  const s = validation.summary ?? {};
  const tests = validation.tests?.status === 'passed' ? `automated tests passed (${validation.tests.tests?.passed ?? '?'} tests / ${validation.tests.testFiles?.passed ?? '?'} files)` : validation.tests?.status === 'skipped' ? 'automated tests skipped in this invocation' : 'automated tests not recorded';
  return `Passed ${s.passed ?? '?'}/${s.total ?? '?'} release checks — ${tests}; checked ${validation.checkedAt ?? 'n/a'}.`;
}

/** Render the complete human-readable release notes from the manifest (plain Markdown, no external links required). */
export function renderReleaseNotes(manifest) {
  const n = RELEASES[manifest.version] ?? { title: `Dioramates ${manifest.version}`, summary: [], highlights: [], upgradeNotes: [], limitations: [] };
  const inst = manifest.installer ?? {};
  const val = manifest.validation ?? {};
  const L = [];
  L.push(`# ${n.title}`, '');
  L.push(`_Generated ${manifest.generatedAt ?? manifest.manifestUpdatedAt ?? 'n/a'} from the release manifest — do not edit by hand; rebuild with \`npm run dist\` / \`npm run release:check\`._`, '');
  L.push(`**Status:** local unsigned release candidate · **Signing:** ${manifest.signing?.status ?? 'unsigned'} (Authenticode: ${manifest.signing?.authenticode ?? 'NotSigned'}) · **Published:** no`, '');
  L.push('## Release facts', '');
  L.push('| Field | Value |', '|---|---|');
  L.push(`| Product | ${manifest.product} |`);
  L.push(`| Application version | ${manifest.version} |`);
  L.push(`| App ID | ${manifest.appId} |`);
  L.push(`| Installer artifact | \`${inst.artifact ?? 'n/a'}\` |`);
  L.push(`| Size | ${fmtBytes(inst.bytes)} |`);
  L.push(`| SHA-256 | \`${inst.sha256 ?? 'n/a'}\` |`);
  L.push(`| Built | ${inst.buildTime ?? manifest.build?.finishedAt ?? 'n/a'} (builder ${manifest.build?.builder?.version ?? 'n/a'}, ${manifest.build?.elapsedSeconds ?? '?'} s) |`);
  L.push(`| Save schema | ${manifest.runtime?.schema?.schemaVersion ?? 'n/a'} |`);
  L.push(`| Content version | \`${manifest.runtime?.content?.version ?? manifest.runtime?.content?.identifier ?? 'n/a'}\` |`);
  L.push(`| Source revision | ${manifest.source?.commit ?? 'n/a'} on \`${manifest.source?.branch ?? 'n/a'}\`${manifest.source?.worktreeDirty ? ' (uncommitted worktree changes; shipped runtime identified by dist digest + artifact SHA-256)' : ''} |`);
  L.push(`| Runtime | Electron ${manifest.source?.runtime?.electron ?? 'n/a'} · electron-builder ${manifest.build?.builder?.version ?? 'n/a'} |`);
  L.push('');
  L.push('## Verification status', '');
  L.push(`- Release gate: ${validationLine(val)}`);
  L.push(`- Machine-readable manifest: \`${manifest.releaseNotes?.manifestPath ?? 'reports/production/release/release-manifest.json'}\` · gate report: \`${val.report ?? 'reports/production/release/release-check.json'}\``);
  L.push('- Installation, upgrade, uninstall/reinstall and recovery evidence on the installed executables: `reports/production/release/installation-verification.json`, `docs/release/RELEASE_QA.md`.');
  L.push('');
  if (n.summary?.length) { L.push(...n.summary, ''); }
  if (n.highlights?.length) {
    L.push('## What’s in this release', '');
    for (const h of n.highlights) { L.push(`### ${h.area}`, ''); for (const it of h.items) L.push(`- ${it}`); L.push(''); }
  }
  L.push('## Install, upgrade and uninstall', '');
  L.push('1. **Install:** run the Setup executable. It is an assisted, per-user installer (no administrator rights required for the default per-user mode); pick the folder if you want a different location. It creates a Start Menu shortcut (`Dioramates`), a Desktop shortcut, and an uninstall entry under Settings → Apps. The finish page offers to launch Dioramates.');
  L.push('2. **Silent/scripted install:** `Dioramates-Setup-0.2.0-x64.exe /S /currentuser /D=<absolute-folder>` — `/D=` must be last and contain no quotes. The folder name must include `Dioramates` or the installer appends it.');
  L.push('3. **Upgrade:** run the new Setup over the installed version (same folder). Application files are replaced; your profile under `%APPDATA%\\Dioramates` is not touched by the installer. The first launch of 0.2.0 migrates older saves.');
  L.push('4. **Uninstall:** Settings → Apps → Dioramates → Uninstall, or run `Uninstall Dioramates.exe` from the install folder (silent: `/currentuser /S`). Only application files, shortcuts and registry entries are removed. `%APPDATA%\\Dioramates` is left in place so a reinstall recovers your garden. Deleting that folder is a separate, manual, destructive choice that the uninstaller never makes for you.');
  L.push('');
  if (n.upgradeNotes?.length) { L.push('### Upgrade notes', ''); for (const it of n.upgradeNotes) L.push(`- ${it}`); L.push(''); }
  L.push('## Version policy', '');
    L.push('- The application version is SemVer and has exactly one authoritative source: root `package.json` `version`. Installer/app metadata, artifact names, Settings → Window → About & Updates and the tray version derive from it.');
  L.push('- MAJOR = incompatible product/platform changes; MINOR = user-facing features or durability guarantees; PATCH = backwards-compatible fixes and rebuilds. A released version is never reused with different content.');
  L.push('- Save schema version, content version, installer GUID and release-package revision are independent identifiers. A content-only change (new content digest) or a patch rebuild can ship under the same app version only when durability and migration guarantees are unchanged; a save-schema bump requires at least a MINOR release and a tested migration path.');
  L.push('- Full policy and release checklist: `docs/release/RELEASE_WORKFLOW.md`.');
  L.push('');
  L.push('## Known limitations & honesty notes', '');
  for (const it of [...(n.limitations ?? []), ...(manifest.limitations ?? [])]) L.push(`- ${it}`);
  L.push('');
  L.push('---', '');
  L.push(`Copyright © 2026 Dioramates. Artifact built locally from source; no signing, publishing or uploading was performed by the release tooling.`);
  L.push('');
  return L.join('\n');
}
