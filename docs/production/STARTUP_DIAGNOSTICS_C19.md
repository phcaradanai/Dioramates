# Continuation 19 — Real Windows startup failure: diagnosis, fix and launch acceptance

Date: 2026-12-17 (+07) · Branch `feat/continuation-19` from `main` `12df6dd6` · ADR 0050
Status: **startup failure root-caused and fixed in the local candidate; real normal launches verified visibly with the Electron sandbox enabled.** Candidate is still unsigned, not release-qualified; art/economy/activation/release approvals remain human decisions.

## 1. Reported failure and reproduction

The Product Owner manually launched `release/win-unpacked/Dioramates.exe`, accepted the Windows warning, and saw no game window. `npm run desktop:trial -- --fresh` built but emitted Node DEP0190 from the launcher's `shell: true` spawn.

Real manual-equivalent launches reproduced the silent exit on the pre-fix build:

- `tools/diagnostics/startup-probe.ps1` starts the exe with a normal `Start-Process` (no selftest, no `--no-sandbox`). The pre-fix unpacked exe exited by itself in ~2.3 s with no stdout/stderr, no `Dioramates` process and no window. A desktop capture after the attempt showed only the desktop. The real profile `save.json`/`settings.json` were unchanged (old mtime 12/13/2026), so the failure happened before app code could write anything.
- Launching the pre-fix packaged exe through Windows Explorer or through WMI `Win32_Process.Create` (a fresh process outside the agent's job object) also produced no persistent Dioramates process.
- A stock Electron binary launched from inside this workspace also failed. Raw `node_modules/electron/dist/electron.exe` with a minimal probe app returned Windows status `2147483651` = `0x80000003` (`STATUS_BREAKPOINT`) in ~70–100 ms before the probe's JavaScript wrote its boot file. The same binary with `--no-sandbox` stayed alive (>7 s) — the first concrete evidence that Chromium sandbox initialization, not game code, was crashing.
- This is an environment/workspace-file condition, not a regression in one Electron patch: plain launches of stock Electron 45.7.0, 45.8.1, 44.13.2 and 46.0.0-beta.5 downloaded into ignored probe prefixes all crashed the same early way from the workspace; none wrote app startup evidence. The app's packaged exe is Electron 45.7.0; the installed runtime was not changed to a different Electron version.

Note for future probes: this harness exports `ELECTRON_RUN_AS_NODE=1` to tool processes. Any normal-launch probe must remove that inherited variable (and `NODE_OPTIONS`); otherwise Electron intentionally runs as Node, prints `bad option` for Electron switches, or exits silently. The probe script and launcher do this. Explorer/WMI launches do not inherit the harness environment and still reproduced the real failure, so the root cause below does not depend on that variable.

## 2. Root cause with ACL evidence

`icacls` on the pre-fix workspace output showed inherited labels and restricted ACLs:

```
release\win-unpacked\Dioramates.exe
    S-1-4-883820478-439350822:(I)(W,D,DC)
    NT AUTHORITY\SYSTEM:(I)(F)
    BUILTIN\Administrators:(I)(F)
    PHATCHARADANAI\phcar:(I)(F)
    Mandatory Label\Low Mandatory Level:(I)(NW)

repository root: Everyone:(CI)(DENY)(DC) + inherited sandbox SID + Low Mandatory Level (OI)(CI)(NW)
```

The workspace tree therefore carries a Low integrity label/restricted inherited ACL. Electron launched directly from it crashes in native sandbox initialization before JavaScript, with no window, stdout or stderr. A normal user-local copy had only the ordinary SYSTEM/Administrators/user full-control entries and no Low label.

**Discriminating test:** copying the same `release/win-unpacked` folder unchanged to `%LOCALAPPDATA%\DioramatesLaunchProbe` and launching it normally (clean harness env, no `--no-sandbox`, no selftest) stayed running: main pid 33816, visible window handle 7474248 titled `Dioramates`, 161.5 MB working set, four Electron processes. A real desktop screenshot showed the garden window responding. No source code or Electron version differed between the failing workspace copy and the working local copy.

**Second discriminating test:** running `icacls release /setintegritylevel "(OI)(CI)Medium"` restored the ordinary desktop-user Medium label on the release output. A normal probe of `release/win-unpacked/Dioramates.exe` then stayed running: pid 53540, visible window handle 595558 titled `Dioramates`, 162.4 MB, four processes. The ACL was not weakened and no Windows security/antivirus/sandbox setting was disabled.

**Portable pre-fix artifact sanity check:** launching the prior unsigned portable exe through WMI like a desktop double-click showed its NSIS stub extracting to `%TEMP%` (~45 s first run) and then a visible `Dioramates` window (pid 58848, handle 6687786). Its child runs from the normal `%TEMP%` ACL, which agrees with the root cause. The real profile migrated additively from v3 to v4 during this normal launch; the original bytes had been backed up externally first and a `save.backup.json` was written by SaveStore. No real save was deleted or reset.

## 3. Implemented fix

- **Local installed runtime with standard ACL** — `tools/local-runtime.mjs` copies the packaged `release/win-unpacked` runtime to `%LOCALAPPDATA%\Programs\Dioramates\`, writes `install.json` with a SHA-256 fingerprint of build inputs + `dist` stats, restores the standard Medium integrity label on our `release/` output, and creates a Start Menu `Dioramates` shortcut pointing at the installed copy. It never passes `--no-sandbox`, never modifies Windows security policy or Electron sandbox configuration.
- **Convenient entry points** — `npm run play` (normal real player profile), `npm run desktop:trial` (existing isolated trial profile), `npm run desktop:trial -- --fresh`, `npm run desktop:trial -- --rich`, `npm run install:local`; double-clickable `launchers/Play Dioramates.cmd`, `Play Trial.cmd`, `Play Trial - Fresh.cmd`, `Play Trial - Rich.cmd`. `tools/trial-launch.mjs` is now a thin compatibility wrapper around `tools/play.mjs`.
- **No unnecessary rebuilds, no DEP0190** — when the installed fingerprint is current, launch is immediate and does not run Vite/electron-builder. Only missing/stale runtimes trigger a direct Node CLI build (`vite`, then `electron-builder --win dir`) and install. All process spawning uses `spawn`/`spawnSync` with an executable and separated args (`shell: false`); the old `npx ... shell: true` and combined Node options are gone.
- **Isolation guard** — trial runs accept only an explicitly isolated profile folder (`.trial-profile*`, managed `%LOCALAPPDATA%\Dioramates\trial-profiles`, or the ignored test temp tree). `--fresh`/`--rich` are trial-only. Passing the real `%APPDATA%\pocket-biomes` path is refused with exit 2 before any removal or launch.
- **Bounded startup diagnostics** — new `electron/startup-log.cjs` writes `<userData>/logs/startup.log` with 256 KiB × 3 rotation, single-line truncated messages and sensitive-key filtering. Logs are local-only and never include save contents, creature names, receipts or settings. Missing/unwritable directories are inert; logging never crashes the game.
- **Instrumented lifecycle and failure feedback** — `electron/main.cjs` logs boot versions/platform/packaged flag, profile path, flags, single-instance lock/handover, app-ready timings, settings/content channel, protocol/IPC, GPU feature status, window creation bounds/geometry, renderer dom-ready/did-finish-load, did-fail-load, preload-error, render-process-gone, shown/startup-complete, watchdog health and quit/exit. Fatal startup exceptions show a native error dialog naming the log path and exit 1. Renderer load/preload/crash failures show an explanatory native error dialog (selftest/e2e flags skip blocking dialogs but still log). A `ready-to-show` or `did-finish-load` fallback shows the window; a 15 s watchdog reports/diagnoses a never-visible window.
- **Predictable second-instance behavior** — a second normal launch for the same profile logs the handover and exits 0; the first instance restores (if minimized), shows and focuses its window, including when it was hidden; a request arriving before window creation is queued and presented as soon as it exists.
- **Saved bounds recovery** — new pure `electron/window-bounds.cjs` validates finite x/y/width/height, clamps size to desktop min/max, clamps off-screen/partly off-screen bounds fully into the best connected display work area, falls back to the primary-display corner when no display overlaps, and preserves negative coordinates on valid left-hand displays. `initialBounds()` logs the reason, uses the healed bounds and persists them for the next launch.
- **Tests** — new `tests/startupDiagnostics.test.ts`: 12 tests covering log content/version metadata, sensitive-key/length/control-character filtering, bounded rotation, inert unwritable logging, error summaries; valid bounds, missing/invalid input, fully/partly off-screen recovery, disconnected display, negative multi-display coordinates and min/max clamp/alignment.

## 4. Real launch acceptance evidence (new build, sandbox enabled)

### 4.1 Normal launches outside automated test drivers

| Path | How launched | Observed result |
|---|---|---|
| `release/win-unpacked/Dioramates.exe` | Normal `Start-Process` probe, clean env, original legacy-save clone as isolated profile | Stayed running; main pid 54484, visible window handle 2036110 titled `Dioramates`, responding, 161.8 MB, 4 processes; desktop screenshot showed the garden window. |
| `%LOCALAPPDATA%\Programs\Dioramates\Dioramates.exe` | WMI `Win32_Process.Create` from outside the harness job, no args, no test env → real player profile | Stayed running; pid 27488, visible hwnd 6948510 titled `Dioramates`, responding, 163.5 MB, 4 processes. Real profile diagnostics log contained the complete boot→shown→startup-complete→renderer load sequence; desktop screenshot showed the garden, dew pill and welcome-back card. |
| `npm run desktop:trial` (default existing `.trial-profile`) | Direct launcher, installed runtime | Exit 0, no rebuild and no DEP0190; visible pid 30320, hwnd 1577358; desktop screenshot showed the trial window with Wishes/onboarding copy. |
| `npm run desktop:trial -- --fresh` on `reports/tmp/.../.trial-profile` | Direct isolated fresh profile | Exit 0 in 1.4 s; no rebuild/DEP0190; visible pid 22308, hwnd 2167182; new isolated startup log had trial gacha flags. |
| `npm run desktop:trial -- --rich` on a new ignored isolated profile | Direct isolated rich profile | Exit 0 in 1.5 s; seeded 5,000 test dew; `save.json` showed version 4, points 5000, lifetime 5000; visible pid 33212, hwnd 4394686; startup log `startup-complete` visible true. |
| Refusal check: `PB_USER_DATA=%APPDATA%\pocket-biomes node tools/trial-launch.mjs --fresh` | Safety path | Exit 2, explanatory refusal, no launch; SHA-256 of real `save.json` unchanged and file still present. |

Desktop screenshots/raw probe outputs contain the host desktop and are kept in ignored `reports/tmp/startup-c19/raw/`, not committed. Tracked evidence includes sanitized machine-independent JSON and renderer-only captures.

### 4.2 Installed-runtime automated acceptance — `tools/evidence/r14-startup-e2e.mjs`

`reports/production/startup-c19/e2e-startup.json`: **passed=true, 40/40 checks, 0 failed**, seven scenarios, all zero renderer console/page errors (final re-run after review fixes and canon changes). Playwright `_electron.launch` drove the installed exe at `%LOCALAPPDATA%\Programs\Dioramates\Dioramates.exe`; it adds only its debug transport (`--inspect=0`, `--remote-debugging-port=0`). **No `--no-sandbox`; `app.commandLine.hasSwitch('no-sandbox') === false`; `webPreferences.sandbox === true`; context isolation retained.** Test profiles were under the normal managed user-local `%LOCALAPPDATA%\Dioramates\trial-profiles` tree and cleaned after the run; no Low-integrity staging.

- **Fresh normal profile:** visible, unminimized, titled `Dioramates`, bounds `{x:1442,y:704,width:460,height:430}` fully inside primary work area `{0,0,1920,1152}`, desktop UI rendered. Startup log contained all expected stages (boot versions, profile, flags, single-instance lock, app-ready, settings/content, GPU status, BrowserWindow creation, renderer dom-ready/did-finish-load, shown, startup-complete), 2,714 bytes for the first boot; normal quit logged `will-quit`/`exit {code:0}`.
- **Close then reopen:** second visible window on same profile, second appended boot record in the same log.
- **Existing compatible save:** copied the original pre-fix v3 backup (points 5673, one creature) as isolated test input. It started visibly; after launch `save.json` parsed as version 4 with 1 creature, backup present and gacha migration additive; points became 8073 through normal offline earnings. No live/user profile was used for this automated migration test.
- **Second-instance handover:** after hiding the first window through Electron, a direct second launch of the installed exe exited code 0 in 97 ms; first instance logged `second-instance received`/`presented`, became visible and focused again. No extra primary instance.
- **Off-screen bounds recovery:** profile with saved `{x:-9000,y:-9000,width:460,height:430}` still opened visibly at `{x:1442,y:704,width:460,height:430}` inside the work area; log recorded the `off-screen` recovery warning; `settings.json` was rewritten with healed bounds.
- **Installed trial runtime:** fresh isolated profile launched with `--trial=gacha`; visible, sandboxed, `wishes:true`, first machine tickets `1`, retired legacy shop entries `0`, log records `trial:gacha` and `isolatedProfile:true`. A real Creature Egg draw through the installed runtime was immediately hatch-ready (`ready:true`, `progress:1`, `secondsLeft:0`, no mandatory waiting); both live blueprints reported nine authored tiles, `owned:0`, `discovered:false` (no premature completion). Renderer capture: `reports/production/startup-c19/captures/r14-trial-installed-first-launch.png` (460×430).
- **Unusable isolated profile fails closed:** starting the installed exe with `PB_USER_DATA` pointing at a regular file plus `--trial=gacha` exited code 1 in 83 ms (non-interactive `--e2e=` probe skips the native dialog) instead of falling back to the real default profile. Real `save.json`/`settings.json` SHA-256 and presence were byte-for-byte unchanged. This is the regression test for the independent reviewer's blocker.

### 4.3 Targeted unit tests

`npx vitest run tests/startupDiagnostics.test.ts` → **12/12 passed**. (The first run caught an incorrect test expectation for a window whose clamped height exceeds the work area; the implementation aligns such a window to the work-area top and the assertion was corrected, not implementation weakened.)

## 5. Independent review and resolution

The separate read-only reviewer `c19-reviewer` inspected the startup diff and evidence without editing files. It reported one blocker and four should-fix items; all were fixed before final packaging:

| Finding | Resolution |
|---|---|
| **Blocker:** unusable `PB_USER_DATA` was caught and startup continued on the default real profile while trial mode was still enabled by env presence. | `electron/main.cjs` now fails closed in the top-level profile setup: native error dialog (skipped for selftest/e2e automation), stderr, exit code 1 before any settings/save/protocol access. E2E `invalidProfile` regression confirms code 1 in 83 ms and unchanged real save/settings; launcher also refuses non-isolated profiles. |
| **Should-fix:** `install:local` stamped a current fingerprint onto an existing stale `release/win-unpacked`; fingerprint omitted `public/` and content hashes; `PB_INSTALL_DIR` could redirect destructive rename. | `tools/local-runtime.mjs` rewritten: content-hashed SHA-256 fingerprint of `electron/src/content/public` + root build inputs (~478 ms for 397 files; schema 2); `installLocalRuntime` verifies packaged `electron/dist/content` trees against repo by relative path + SHA-256 and refuses stale artifacts; `local-install.mjs` now calls `ensureInstalledRuntime`, so it builds a fresh unpacked runtime when missing/stale and skips rebuild only when the installed content hash is current; `PB_INSTALL_DIR` override removed; target is fixed to `%LOCALAPPDATA%\Programs\Dioramates`; replacing an existing folder requires our `install.json` app marker; old backup deletion only for our generated sibling name. Actual run detected stale packaged `electron/main.cjs`, rebuilt via Vite + electron-builder dir and installed fresh (`runtimeIsCurrent().current=true`, `packagedFreshness().ok=true`). |
| **Should-fix:** second launch arriving after window creation but before first show could present the window without marking startup shown, causing a false 15 s watchdog error. | `presentMainWindow` now marks `startupShown=true`, logs `startup-complete` when first made visible; `showMainWindow` marks already-visible windows shown; watchdog treats any visible window as healthy and only fails when startup was never shown. |
| **Should-fix:** post-ready unhandled rejections were only logged; unawaited e2e harness promises could hang/swallow errors. | `unhandledRejection` now routes through fatal failure handling with honest post-ready dialog wording and non-zero exit; `e2eHotReload()`/`e2eClickThrough()` promises explicitly catch into `reportFatal`. |
| **Should-fix:** error copy claimed saves were unchanged even for a mid-run renderer crash. | Startup-failure dialog now says the garden was not reset or restored and to restart to try again; fatal dialog title/intro distinguishes startup (`could not start`) from post-ready (`had to stop`) and does not assert save history. |
| **Nice-to-know:** vacuous e2e pill assertion, profile path not asserted, overly broad privacy wording. | E2E now requires numeric pill + world + title, asserts exact escaped profile/log path, asserts no ERROR/FATAL in successful startup logs; evidence writer sanitizes machine paths. Logger/report wording is best-effort scrub of shell metadata and error strings, not a formal guarantee against arbitrary error text containing data. |

## 6. Limits and remaining gates

- A native Electron failure before app JavaScript executes (for example deliberately running Electron from a Low-integrity/restricted tree) cannot be written to our own log by definition. The supported normal/trial launch paths now execute from a standard-ACL user-local runtime; the README/launchers direct users there. The startup error dialog/watchdog covers JavaScript-era startup failures; its blocking native dialog is code-reviewed but not clicked through by automated tests.
- The final portable artifact rebuilt from this reviewed source is `release/Dioramates-0.1.0-mvp2-x64.exe`: **500,455,683 bytes**, SHA-256 **`2a58e47a541f559ffa2cc4a4cacab384cea715f4e2e8e7993a97312b314d9924`**, **NotSigned**, ProductName `Dioramates`, version `0.1.0-mvp2`. A normal WMI launch outside the harness (no args/transport flags/sandbox switches, real player profile) extracted in ~41.4 s and showed visible responding pid 52168, window handle 2430202 titled `Dioramates`, 165.4 MB, four processes; desktop capture observed the garden window bottom-right with dew pill and welcome-back card. Embedded/repo dist match: 253 files / 574,057,681 bytes digest `4f0d833b…0d70`.
- Real-save migration/gifts observed during acceptance are normal game behaviour on the backed-up player profile; the recovery backup from before any continuation-19 launch is retained outside the workspace. No human art, economy, activation, public-push or release approval is inferred from this engineering work.
