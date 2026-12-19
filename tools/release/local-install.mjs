#!/usr/bin/env node
/** npm run install:local - ensure the normal user-local Programs runtime matches the current content-hashed sources.
 * If the installed copy is missing/stale it builds vite + electron-builder --win dir, verifies packaged electron/dist/content
 * against the repo by SHA-256, installs the verified copy, restores the standard Medium integrity label on release/ output
 * and creates the Start Menu shortcut. If the installed copy is already current it does not rebuild. */
import { ROOT, ensureInstalledRuntime, fixReleaseIntegrity, installedExe } from '../local-runtime.mjs';
try {
  const r = ensureInstalledRuntime({ root: ROOT, log: (line) => console.log(line) });
  if (!r.built) { const integrity = fixReleaseIntegrity(ROOT); console.log(`[install] the user-local runtime is already current: ${installedExe()}`); console.log(`[install] release output integrity: ${integrity.ok ? 'Medium (standard desktop label)' : 'not changed - use the installed Programs copy'}`); }
  else console.log(`[install] ready: ${r.state.exe}`);
} catch (err) { console.error('[install] ' + (err && err.message ? err.message : String(err))); process.exitCode = err && err.exitCode ? err.exitCode : 1; }
