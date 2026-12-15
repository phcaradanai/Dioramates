/**
 * Generate schemas/<section>.schema.json from the canonical zod schemas (src/core/schema.ts).
 * Editors use them through each content file's "$schema"; the Studio inspector reads the same zod source.
 *   node tools/gen-schemas.ts           write
 *   node tools/gen-schemas.ts --check   exit 1 if any generated schema is stale
 */
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { SECTION_SCHEMAS } from '../src/core/schema.ts';
import { ROOT } from './content-io.ts';

const dir = path.join(ROOT, 'schemas');
const check = process.argv.includes('--check');
fs.mkdirSync(dir, { recursive: true });
let stale = 0;
for (const [key, schema] of Object.entries(SECTION_SCHEMAS)) {
  const json = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) as Record<string, unknown>;
  const doc = {
    $schema: json.$schema,
    $id: `pocket-biomes/${key}.schema.json`,
    title: `Pocket Biomes · ${key}`,
    description: `GENERATED from src/core/schema.ts by tools/gen-schemas.ts. Do not edit by hand.`,
    ...json,
  };
  const text = JSON.stringify(doc, null, 2) + '\n';
  const file = path.join(dir, `${key}.schema.json`);
  const cur = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  if (cur === text) continue;
  stale++;
  if (check) console.log(`stale: schemas/${key}.schema.json`);
  else fs.writeFileSync(file, text);
}
if (check && stale) {
  console.log('run: npm run schemas');
  process.exit(1);
}
console.log(check ? 'schemas up to date' : `schemas written (${stale} changed)`);
