// Native Electron A/B of Full 3D (`mesh`) vs Hybrid (`auto`, `layered`) on the hybrid-grove layout.
// Each run is a fresh Electron process on an isolated copy of the built app (run `vite build` first).
// Usage: node tools/production/hybrid-desktop-perf.mjs [seconds=24] [rounds=2]
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import electron from 'electron';
import { activateComposition } from '../../src/core/compositions.ts';
import { CONTENT_FILES, parseSection, toFileJSON } from '../../src/core/content.ts';

const seconds = Number(process.argv[2]) || 24;
const rounds = Number(process.argv[3]) || 2;
const out = resolve('reports/hybrid/refine');
const modes = ['mesh', 'auto', 'layered'];
const sandbox = await mkdtemp(join(tmpdir(), 'pb-hybrid-perf-'));
const runs = [];
try {
  await mkdir(out, { recursive: true });
  await Promise.all(['package.json', 'electron', 'dist', 'content'].map((p) => cp(p, join(sandbox, p), { recursive: true })));
  const read = async (key) => {
    const r = parseSection(key, JSON.parse(await readFile(join(sandbox, 'content', CONTENT_FILES[key]), 'utf8')));
    if (!r.ok) throw new Error(`invalid ${key}`);
    return r.value;
  };
  const scene = await read('scene');
  activateComposition(scene, 'hybrid-grove');
  await writeFile(join(sandbox, 'content', CONTENT_FILES.scene), toFileJSON(scene));
  const objects = await read('objects');
  for (let round = 0; round < rounds; round++) {
    for (const mode of modes) {
      for (const o of Object.values(objects.objects)) if (o.visual) o.visual.representation = mode;
      await writeFile(join(sandbox, 'content', CONTENT_FILES.objects), toFileJSON(objects));
      const report = join(out, `native-${mode}-${round}.json`);
      const child = spawn(electron, [sandbox, `--selftest=${seconds}`, '--tiers=medium', '--phases=active,idle', '--weather=clear', `--out=${report}`, `--shots=${out}`, `--user-data-dir=${join(sandbox, `profile-${mode}-${round}`)}`], { stdio: 'inherit' });
      const [code] = await once(child, 'exit');
      if (code !== 0) throw new Error(`${mode} run failed (${code})`);
      const r = JSON.parse(await readFile(report, 'utf8'));
      runs.push({ mode, round, firstFrameMs: r.firstFrameMs, gpu: r.gpu, machine: r.machine, results: r.results });
      await rm(report);
    }
  }
  await writeFile(join(out, 'native-measurements.json'), JSON.stringify({ at: new Date().toISOString(), seconds, rounds, runs }, null, 1));
} finally {
  await rm(sandbox, { recursive: true, force: true, maxRetries: 5 });
}
