import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const artifacts = resolve('reports/tmp/toolchain/browser').replaceAll('\\', '/');
mkdirSync(artifacts, { recursive: true });
const options = { artifacts, base: process.env.PRODUCTION_STUDIO_URL ?? 'http://127.0.0.1:5173',
  spaceId: process.env.PRODUCTION_EGO_SPACE ? Number(process.env.PRODUCTION_EGO_SPACE) : null,
  part: process.argv[2] ?? 'all' };
if (!['all', 'assets', 'effects', 'composition', 'runtime'].includes(options.part)) {
  throw new Error('Expected one of: all, assets, effects, composition, runtime');
}
const runner = readFileSync(new URL('./browser-proof.mjs', import.meta.url), 'utf8');
const result = spawnSync('ego-browser', ['nodejs'], {
  input: `const options = ${JSON.stringify(options)};\n${runner}`,
  stdio: ['pipe', 'inherit', 'inherit'], timeout: 100_000, windowsHide: true,
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
