/**
 * Keep the Master Bible's generated blocks in sync with content/*.json and the schema.
 *   node tools/bible-sync.ts           rewrite stale generated blocks in bible/*.md
 *   node tools/bible-sync.ts --check   exit 1 if any block is stale or any marker/chapter is wrong (CI / pre-commit)
 *
 * Prose in the chapters is hand-written and never touched; only text between
 * `<!-- bible:begin ID -->` and `<!-- bible:end ID -->` is generated. See tools/bible-gen.ts.
 */
import { syncBible } from './bible-gen.ts';

const check = process.argv.includes('--check');
const r = syncBible({ check });

if (r.problems.length) {
  console.error('✖ Bible sync refused to run:');
  for (const p of r.problems) console.error(`  - ${p}`);
  process.exit(1);
}
if (check) {
  if (r.stale.length) {
    console.error(`✖ ${r.stale.length} generated Bible block(s) are stale (content changed since the last sync):`);
    for (const s of r.stale) console.error(`  - bible/${s}`);
    console.error('run: npm run bible:sync');
    process.exit(1);
  }
  console.log(`✔ Bible up to date (${r.blocks} generated blocks in ${r.chapters} chapters)`);
} else {
  console.log(r.written.length ? `✔ Bible synced: ${r.stale.length} block(s) rewritten in ${r.written.map((f) => `bible/${f}`).join(', ')}` : `✔ Bible already up to date (${r.blocks} generated blocks in ${r.chapters} chapters)`);
}
