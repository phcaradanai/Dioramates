/**
 * Normalise every content JSON file (working + approved channels) to the canonical format (toFileJSON).
 *   node tools/format-content.ts          rewrite files that differ
 *   node tools/format-content.ts --check  exit 1 if any file is not canonical (CI / pre-commit)
 */
import fs from 'node:fs';
import path from 'node:path';
import { toFileJSON } from '../src/core/content.ts';
import { DIRS } from './content-io.ts';

function walk(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? walk(p) : d.name.endsWith('.json') ? [p] : [];
  });
}

const check = process.argv.includes('--check');
let bad = 0;
for (const dir of [DIRS.working, DIRS.approved]) {
  for (const file of walk(dir)) {
    const raw = fs.readFileSync(file, 'utf8');
    const out = toFileJSON(JSON.parse(raw));
    if (out === raw) continue;
    bad++;
    if (check) console.log(`not canonical: ${path.relative(process.cwd(), file)}`);
    else {
      fs.writeFileSync(file, out);
      console.log(`formatted: ${path.relative(process.cwd(), file)}`);
    }
  }
}
if (check && bad) process.exit(1);
console.log(check ? 'content format ok' : `done (${bad} file(s) rewritten)`);
