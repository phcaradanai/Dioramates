#!/usr/bin/env node
/** npm run desktop:trial [-- --fresh | --rich]
 * Compatibility entry point kept from the original trial launcher. It now delegates to tools/play.mjs: no shell:true,
 * no DEP0190, isolated trial profiles only, and the existing installed runtime is launched directly when current. */
import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { runPlay } from './play.mjs';
try { await runPlay('trial', process.argv.slice(2)); }
catch (err) { console.error('[trial] ' + (err && err.stack ? err.stack : String(err))); process.exitCode = 1; }
