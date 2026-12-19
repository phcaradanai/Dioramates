#!/usr/bin/env node
/** Convenient, sandbox-preserving launch entry points for Dioramates.
 *   node tools/play.mjs normal                 real player profile, installed local runtime
 *   node tools/play.mjs trial [--fresh|--rich] isolated trial profile only (npm run desktop:trial)
 * Direct spawn with separated args - never shell:true, so Node never emits DEP0190. */
import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { ROOT, installRoot, installedExe, ensureInstalledRuntime, isIsolatedTrialProfile, realUserDataDir } from './local-runtime.mjs';
const HELP = ['Dioramates launchers:', '  npm run play                  open the normal game (real player profile)', '  npm run install:local         build the installed local runtime entry points', '  npm run desktop:trial         open the game on the isolated trial profile; rebuilds only when the installed copy is stale', '  npm run desktop:trial -- --fresh   start the isolated trial profile from an empty garden', '  npm run desktop:trial -- --rich    seed 5,000 test dew in an empty isolated trial profile', 'Or double-click one of the files in launchers/ (Normal, Trial, Fresh trial, Rich trial).'].join('\n');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function runPlay(mode, args = [], { log = console.log } = {}) {
  if (args.includes('--help') || args.includes('-h')) { log(HELP); return { help: true }; }
  const isTrial = mode === 'trial' || mode === 'trial-fresh' || mode === 'trial-rich';
  const fresh = args.includes('--fresh') || mode === 'trial-fresh';
  const rich = args.includes('--rich') || mode === 'trial-rich';
  const unknown = args.filter((a) => !['--fresh', '--rich'].includes(a));
  if (unknown.length) { log(`[play] unsupported option(s): ${unknown.join(' ')}. Use --help for the launch options.`); process.exitCode = 2; return { error: 'unknown-option' }; }
  if (!isTrial && (fresh || rich)) { log('[play] --fresh/--rich are trial-only options.'); process.exitCode = 2; return { error: 'trial-only-option' }; }
  let profile = null;
  if (isTrial) {
    const chosen = process.env.PB_TRIAL_PROFILE || process.env.PB_USER_DATA || path.join(ROOT, '.trial-profile');
    profile = path.resolve(ROOT, chosen);
    if (!isIsolatedTrialProfile(profile, ROOT)) { log(`[play] refusing to use ${profile}: trial runs only accept an explicitly isolated trial profile (a .trial-profile folder or the managed trial-profiles directory). The real player profile is never used or cleared by the trial launcher.`); process.exitCode = 2; return { error: 'unsafe-trial-profile' }; }
    if (fresh) { log('[trial] fresh start: clearing the isolated trial profile only:', profile); fs.rmSync(profile, { recursive: true, force: true }); }
    fs.mkdirSync(profile, { recursive: true });
    if (rich) {
      const save = path.join(profile, 'save.json');
      if (!fs.existsSync(save)) { const { newSave } = await import('../src/core/economy.ts'); const s = newSave(Date.now()); s.points = 5000; s.lifetime = 5000; s.lastSeen = Date.now(); fs.writeFileSync(save, JSON.stringify(s, null, 2)); log('[trial] seeded 5,000 dew test top-up in', profile); }
      else log('[trial] existing trial profile kept; rich top-up only seeds an empty garden (use --fresh --rich to restart rich)');
    }
  }
  let installed;
  try { installed = ensureInstalledRuntime({ root: ROOT, log }); }
  catch (err) { log(`[play] could not prepare the local runtime: ${err.message}`); process.exitCode = err.exitCode || 1; return { error: 'ensure-failed', message: err.message }; }
  const exe = installedExe(); if (!fs.existsSync(exe)) { throw new Error(`installed runtime missing at ${exe}`); }
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE; delete env.NODE_OPTIONS; delete env.ELECTRON_ENABLE_LOGGING; delete env.ELECTRON_NO_ATTACH_CONSOLE; delete env.PB_TRIAL_PROFILE;
  let appArgs = [];
  if (isTrial) { env.PB_USER_DATA = profile; appArgs = ['--trial=gacha']; }
  else { delete env.PB_USER_DATA; }
  if (installed.built) log('[play] runtime was rebuilt/installed for current sources; next launch will not rebuild.');
  const child = spawn(exe, appArgs, { cwd: installRoot(), env, detached: true, stdio: 'ignore', windowsHide: false, shell: false });
  await new Promise((resolve, reject) => { child.once('error', reject); child.once('spawn', resolve); });
  child.unref();
  log(`[play] launched Dioramates pid=${child.pid}`);
  log(`[play] runtime: ${exe}`);
  if (isTrial) log(`[trial] isolated profile: ${profile} (real save untouched)`); else log(`[play] normal player profile: ${realUserDataDir()}`);
  log(`[play] startup diagnostics: ${path.join(isTrial ? profile : realUserDataDir(), 'logs', 'startup.log')}`);
  await sleep(1100);
  if (child.exitCode !== null) { if (child.exitCode === 0) log('[play] the launched process exited 0 immediately - if a game window was not already visible, another instance owning this profile should have come to the front.'); else { log(`[play] Dioramates exited early with code ${child.exitCode}. See the diagnostic log above.`); process.exitCode = child.exitCode; } }
  return { exe, pid: child.pid, profile, built: installed.built };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const mode = process.argv[2] || 'normal';
  if (!['normal', 'trial', 'trial-fresh', 'trial-rich'].includes(mode)) { console.error(HELP); process.exitCode = 2; }
  else { try { await runPlay(mode, process.argv.slice(3)); } catch (err) { console.error('[play] ' + (err && err.stack ? err.stack : String(err))); process.exitCode = 1; } }
}
