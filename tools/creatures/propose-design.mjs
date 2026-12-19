/** Submit the captured comparison to the local Studio review queue. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createServer } from 'vite';

if (!process.argv.includes('--propose')) {
  throw new Error('Pass --propose to create a Studio review candidate.');
}

const dir = 'reports/production/creature-standards';
const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
const families = JSON.parse(fs.readFileSync('content/creatures/families.json', 'utf8'));
if (manifest.errors.length || manifest.count !== Object.values(families.families).flatMap((f) => Object.values(f.variants ?? {})).length) {
  throw new Error('The runtime comparison is incomplete. Capture it again before proposing.');
}
const screenshots = {};
for (const capture of manifest.captures) {
  const bytes = fs.readFileSync(path.join(dir, capture.file));
  if (crypto.createHash('sha256').update(bytes).digest('hex') !== capture.sha256) throw new Error(`Invalid capture: ${capture.file}`);
  screenshots[path.basename(capture.file, '.png')] = `data:image/png;base64,${bytes.toString('base64')}`;
}
const server = await createServer({ server: { host: '127.0.0.1', port: 5189, strictPort: true } });
await server.listen();
try {
  const url = 'http://127.0.0.1:5189/api/candidates';
  const title = 'Creature body and facial standards';
  const queue = await fetch(url).then((r) => r.json());
  if (queue.candidates.some((c) => c.title === title)) throw new Error('A candidate with this title is already in the review queue.');
  families.meta.status = 'candidate';
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
    title, kind: 'creature', createdBy: 'Codex', sections: { families }, screenshots,
    notes: 'Review the fixed-camera authored and standardized front and three-quarter views for every native variant. Source artwork and existing approvals remain unchanged. Check facial contact, expression and perceived body mass.',
  }) });
  const result = await response.json();
  if (!response.ok) throw new Error(JSON.stringify(result));
  console.log(`Created ${result.id} with ${result.screenshots.length} runtime comparisons.`);
} finally {
  await server.close();
}
