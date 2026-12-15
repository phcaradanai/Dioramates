// Run the shipped desktop entry point once per layout, against an isolated copy of the built app.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import electron from 'electron';
import { activateComposition } from '../../src/core/compositions.ts';
import { CONTENT_FILES, parseSection, toFileJSON } from '../../src/core/content.ts';

const sandbox = await mkdtemp(join(tmpdir(), 'pb-forest-desktop-'));
const artifacts = resolve('reports/tmp/m05/native');
try {
  await Promise.all(['package.json', 'electron', 'dist', 'content'].map((path) => cp(path, join(sandbox, path), { recursive: true })));
  const scenePath = join(sandbox, 'content', CONTENT_FILES.scene);
  const scene = parseSection('scene', JSON.parse(await readFile(scenePath, 'utf8')));
  assert.ok(scene.ok && scene.value.compositions, 'No canonical forest compositions');
  const desktop = parseSection('desktop', JSON.parse(await readFile(join(sandbox, 'content', CONTENT_FILES.desktop), 'utf8')));
  assert.ok(desktop.ok, 'Canonical desktop settings invalid');
  for (const id of Object.keys(scene.value.compositions.layouts)) {
    activateComposition(scene.value, id);
    await writeFile(scenePath, toFileJSON(scene.value));
    const dir = join(artifacts, id);
    await mkdir(dir, { recursive: true });
    const report = join(dir, 'desktop.json');
    const child = spawn(electron, [sandbox, '--selftest=1', '--tiers=medium', '--phases=active', '--weather=clear', `--out=${report}`, `--shots=${dir}`, `--user-data-dir=${join(sandbox, 'profile')}`], { stdio: 'inherit', timeout: 35_000 });
    const [exit] = await once(child, 'exit');
    assert.equal(exit, 0, `Native desktop failed on ${id}`);
    const { window, results } = JSON.parse(await readFile(report, 'utf8'));
    assert.deepEqual([window.width, window.height], [desktop.value.window.width, desktop.value.window.height]);
    assert.ok(results[0]?.fps > 0 && results[0]?.calls > 0, `No rendered frames on ${id}`);
    assert.ok((await readFile(join(dir, 'desktop-medium-clear.png'))).length > 1024, `No capture on ${id}`);
  }
} finally {
  await rm(sandbox, { recursive: true, force: true, maxRetries: 5 });
}
