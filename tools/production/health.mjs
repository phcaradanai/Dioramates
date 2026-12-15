import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { blenderExecutable } from './blender.mjs';

const out = 'reports/tmp/toolchain';
const manifest = JSON.parse(readFileSync('tools/production/manifest.json', 'utf8'));
const commands = {};
function call(label, command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, windowsHide: true, ...options });
  commands[label] = { command, args, status: result.status, error: result.error?.message };
  return result;
}
const node = process.versions.node;
const blender = call('blender', blenderExecutable(), ['--version']).stdout?.split(/\r?\n/)[0];
const omp = call('omp', 'omp', ['--version']).stdout?.trim();
const ego = call('browser', 'ego-browser', ['--version']);
const browser = (ego.stdout || ego.stderr)?.trim();
const presetResult = call('presets', 'omp', ['config', 'get', 'modelPresets', '--json']);
const presets = presetResult.status === 0 ? Object.keys(JSON.parse(presetResult.stdout).value ?? {}) : [];
const locked = JSON.parse(readFileSync('package-lock.json', 'utf8')).packages;
const packages = Object.fromEntries(Object.entries(manifest.packages).map(([name, expected]) => {
  const installed = JSON.parse(readFileSync(`node_modules/${name}/package.json`, 'utf8')).version;
  assert.equal(installed, locked[`node_modules/${name}`].version, `${name}: npm ci required`);
  assert.equal(installed, expected, `${name}: update manifest after validating a new version`);
  return [name, installed];
}));
const registry = call('skillIntegrity', process.execPath, ['tools/skills.ts', 'verify']);
const roster = call('roster', 'omp', ['render-system', '--tool', 'task']).stdout ?? '';
const prompt = call('skills', 'omp', ['render-system']).stdout ?? '';
const visibleSkills = new Set(Array.from(prompt.matchAll(/^- ([\w-]+): /gm), ([, name]) => name));
const agents = manifest.agents.map((name) => {
  const file = `${name}.md`;
  const md = readFileSync(`.omp/agents/${file}`, 'utf8');
  const match = md.match(/^skills: \[([^\]]+)\]/m);
  const expectedSkills = match?.[1].split(', ') ?? [];
  // Specialists may autoload one or more of their allowed skills (the quality-first profile uses two for several
  // roles): every autoload entry must be in the agent's declared allowlist, and at least one must be requested.
  const autoload = (md.match(/^autoloadSkills: \[([^\]]+)\]/m)?.[1] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  // `model` may be an OMP role alias (@render) or an explicit provider/model:effort id (the VFX specialist uses the
  // latter for a strong high-effort model); both are valid declarations and must resolve to a discovered agent.
  const model = md.match(/^model: "([^"]+)"/m)?.[1];
  return { name, role: model, discoverable: roster.includes(`\`${name}\``),
    missingSkills: expectedSkills.filter((skill) => !visibleSkills.has(skill)), autoload: autoload.join(', '),
    validAutoload: autoload.length > 0 && autoload.every((skill) => expectedSkills.includes(skill)) };
});
const result = { native: `${process.platform} ${process.arch}`, hardware: { cpu: os.cpus()[0]?.model, logical: os.cpus().length, memoryGiB: Math.round(os.totalmem() / 2 ** 30) },
  node, blender, omp, browser, presets, packages, agents, skillIntegrity: registry.status === 0, commands };
mkdirSync(out, { recursive: true });
writeFileSync(`${out}/health.json`, JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ ...result, commands: undefined }, null, 2));
if (registry.status !== 0) console.error(registry.stderr || registry.stdout);
assert.ok(Number(node.split('.')[0]) >= manifest.nodeMajor, `Node ${manifest.nodeMajor} or later required`);
assert.ok(blender?.startsWith(`Blender ${manifest.blenderMinor}.`), `Blender ${manifest.blenderMinor}.x not found; set BLENDER_EXE to its full executable path`);
assert.ok(omp && ego.status === 0 && browser, 'OMP and ego-browser must be callable from PATH');
assert.ok(presets.includes('balanced'), 'Existing OMP balanced preset is required; health never changes model settings');
assert.ok(registry.status === 0, 'Pinned specialist skill integrity failed');
assert.ok(agents.every((a) => a.role && a.discoverable && a.validAutoload && !a.missingSkills.length), 'An OMP agent or assigned skill was not discovered; see health.json');
