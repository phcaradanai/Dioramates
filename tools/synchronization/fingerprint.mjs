import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function walk(dir, accept, result) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.posix.join(dir, entry.name);
    if (entry.isDirectory()) walk(file, accept, result);
    else if (entry.isFile() && accept(file)) result.add(file);
  }
}

// Git's LF policy also applies to older checkouts that still contain CRLF files.
// Normalize source text only. Runtime assets and screenshots remain byte-exact.
function inputHash(file) {
  const bytes = fs.readFileSync(file);
  const input = /\.(ts|tsx|css|json|cjs|mjs|html)$/i.test(file)
    ? Buffer.from(bytes.toString('utf8').replace(/\r\n/g, '\n'))
    : bytes;
  return crypto.createHash('sha256').update(input).digest();
}

/** Fingerprint the inputs that determine the captured desktop scene. */
export function runtimeFingerprint() {
  const files = new Set();
  for (const dir of ['src/core', 'src/render', 'src/world', 'src/desktop', 'src/i18n', 'electron', 'locales'])
    walk(dir, (file) => /\.(ts|tsx|css|json|cjs|mjs|html|woff2?)$/i.test(file), files);
  walk('content', (file) => file.endsWith('.json') && !['content/skills.json', 'content/techniques.json'].includes(file), files);
  files.add('package.json');
  const inventory = JSON.parse(fs.readFileSync('reports/production/project-sync/inventory.json', 'utf8'));
  for (const { file } of inventory.dependencies) {
    if (fs.existsSync(file)) files.add(file);
    if (fs.existsSync(path.join('public', file))) files.add('public/' + file);
  }
  const hash = crypto.createHash('sha256');
  for (const file of [...files].sort()) {
    hash.update(file + '\0');
    hash.update(inputHash(file));
  }
  return hash.digest('hex');
}

export function fileHash(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

/** Include the Studio implementation and the runtime inputs it previews. */
export function studioFingerprint(runtime = runtimeFingerprint()) {
  const files = new Set(['src/studio/panels/collectionLibrary.ts', 'src/studio/panels/library.css', 'vite.config.ts',
    'content/skills.json', 'content/techniques.json']);
  walk('src/studio/collection', (file) => /\.(ts|tsx|css|json)$/i.test(file), files);
  const hash = crypto.createHash('sha256').update(runtime);
  for (const file of [...files].sort()) hash.update(file + '\0').update(inputHash(file).toString('hex'));
  return hash.digest('hex');
}
