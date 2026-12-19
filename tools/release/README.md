# tools/release — local portable release engineering

Local-only helpers for packaging and inspecting a Windows portable candidate from this checkout. They are **not** a
publisher, updater, signer or release-approval path. Nothing here pushes, tags, commits or uploads, and the executable
under gitignored `release/` is never a version-control deliverable.

## Scripts

| Script | Purpose |
|---|---|
| `local-portable.mjs` | One-command local build: `npm run build`, then the already-installed `electron-builder --win portable --x64 --publish never`, artifact hash/size and dist-invariance checks. Logs go to gitignored `reports/tmp/release/`. |
| `verify-portable.mjs` | Inspect SHA-256/PE version-info/Authenticode status and the sibling `release/win-unpacked/` tree; optionally launch the portable executable for one bounded packaged selftest in a fresh Low-integrity temp profile and write compact evidence JSON. |

### local-portable.mjs

```powershell
node tools/release/local-portable.mjs
```

- Requires the already-installed `node_modules/electron-builder` and Electron cache. It never runs `npm install`, `npx`,
  or downloads a tool itself. If builder cache/tooling is missing, electron-builder fails and the logs are preserved in
  `reports/tmp/release/{build,electron-builder}.log`; treat that as a blocker rather than installing new dependencies.
- Metadata comes from the root `package.json`: `build.productName`, `build.win.artifactName`,
  `build.win.target: ["portable"]`, `build.directories.output` (default `release`). Architecture is fixed to `x64`.
- `last-run.json` records both exit codes, elapsed times, the dist aggregate SHA-256 and artifact facts. The script exits
  nonzero if the artifact is missing/empty/not fresh relative to the build start, or if `dist/` changes while packaging.
- It does not sign, publish or delete older release artifacts. Builder notices such as missing author/icon/signing
  certificate remain visible in its log and are recorded as limitations in the evidence report.
- **Run status (continuation 03):** added during this workstream and checked with `node --check`; the 2026-12-16 artifact
  was produced with the equivalent direct commands while the builder was already running. The next packaging run should
  use this script so dist invariance during packaging is asserted automatically. See the report below.

### verify-portable.mjs

```powershell
# Inspection only (no app launch)
node tools/release/verify-portable.mjs --inspect-only --evidence=reports/tmp/release/inspect-only.json

# Bounded real packaged launch + evidence JSON
node tools/release/verify-portable.mjs --seconds=2 --timeout-ms=300000 `
  --raw-copy=reports/production/release/selftest-portable-raw.json
```

- Defaults: artifact resolved from `build.win.artifactName` with the real `version` and `arch=x64`; evidence written to
  `reports/production/release/portable-verification.json`; raw log/process copy under `reports/tmp/release/`.
- The launch runs one `medium`/`active`/`clear` row (`--no-sandbox --selftest=N --tiers=medium --phases=active
  --weather=clear --out=<temp> --shots=<temp>`). It is a session workaround for this Windows environment, not a security
  recommendation for players. `PB_USER_DATA` points into a fresh `%TEMP%\pb-release-verify-*` directory labeled Low integrity
  with `icacls`; `ELECTRON_RUN_AS_NODE` is removed from the child environment. The real player profile is never used.
- Exit 0 requires every recorded assertion, including artifact/unpacked existence, matching PE product names,
  `NotSigned` status, packaged selftest report written by the real executable, `machine.packaged=true`,
  `runtime='packaged Electron'`, isolated temp `userData`, rendered frames, a captured screenshot, and dist unchanged
  during verification. The reported FPS is an observation, not a performance-budget waiver or release sign-off.
- `--seconds` is clamped to 1–30 and `--timeout-ms` to 30 s–15 min. Timeout kills the launched process tree with
  `taskkill /T /F`. Do not treat a green single row as G01–G14 qualification.
- Raw report copy is optional via `--raw-copy`; screenshots are copied best-effort to `--log-dir` (ignored). The
  persisted screenshot in `reports/production/release/` for the 2026-12-16 run was copied from that ignored output.

## Evidence and registers

- Durable evidence for the 2026-12-16 local build:
  [`reports/production/release/LOCAL_PORTABLE_BUILD_2026-12-16.md`](../../reports/production/release/LOCAL_PORTABLE_BUILD_2026-12-16.md),
  `portable-verification.json`, `selftest-portable-raw.json`, `portable-desktop-medium-clear.png`.
- `reports/tmp/release/` (gitignored) holds build/builder logs, full dist file hashes after build, verify logs and the
  before/after real-profile hashes. `release/` (gitignored) holds the large exe, `win-unpacked/` and older executables.
- Root `.gitignore` keeps `release/` ignored but explicitly re-includes `tools/release/` and `reports/production/release/`
  (`!/tools/release/`, `!/reports/production/release/`); without those negations the unanchored `release/` rule hid both.
- This work does not edit production registers. The lead should reconcile `docs/production/BACKLOG.md` (BL-0019 partial,
  BL-0025 remains open) and `docs/production/RELEASE_READINESS.md` (G10 local unsigned candidate evidence only).
