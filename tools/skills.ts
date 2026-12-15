/**
 * CLI for the specialist skill registry (ADR 0021): content/skills.json <-> .claude/skills/.
 *
 *   node tools/skills.ts vendor --clones <dir> [--only id,id]   copy the registered skills from their pinned commits
 *   node tools/skills.ts verify                                 every installed folder still equals its recorded hash
 *   node tools/skills.ts list                                   one line per skill
 *
 * `vendor` reads git OBJECTS with `git ls-tree` / `git cat-file` (never a checked-out working tree, never an
 * interpreter), copies text files only (src/core/skills.ts copyDecision), normalises line endings to LF and records
 * what it wrote. Nothing from a source repository is executed here. The clones live outside the project, one empty
 * directory each, named by source id: <dir>/<source id>/.git
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseSection, toFileJSON } from '../src/core/content.ts';
import type { SkillsT } from '../src/core/schema.ts';
import { copyDecision } from '../src/core/skills.ts';
import { atomicWrite, readRaw, sectionPath } from './content-io.ts';
import { SKILLS_DIR, THIRD_PARTY_DIR, OWN_SKILLS, hashEntries, normalizeText, scriptsOn, sha256, verifyInstalled, type TreeEntry } from './skills-io.ts';

const arg = (name: string): string | undefined => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=');

function loadSkills(): SkillsT {
  const r = parseSection('skills', readRaw('skills'));
  if (!r.ok) {
    console.error('content/skills.json does not parse:\n' + r.error);
    process.exit(1);
  }
  return r.value;
}

function git(repo: string, args: string[]): Buffer {
  return execFileSync('git', ['-C', repo, ...args], { maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}

const SAFE_PATH = /^[A-Za-z0-9._@+ -]+(\/[A-Za-z0-9._@+ -]+)*$/;
function safeRel(rel: string): boolean {
  return SAFE_PATH.test(rel) && !rel.split('/').some((p) => p === '..' || p === '.' || p === '');
}

interface Listed {
  rel: string;
  sha: string;
  size: number;
}

function listSkillFiles(repo: string, commit: string, folder: string): Listed[] {
  const raw = git(repo, ['ls-tree', '-r', '-l', '-z', commit, '--', folder]).toString('utf8');
  const out: Listed[] = [];
  for (const rec of raw.split('\0').filter(Boolean)) {
    const tab = rec.indexOf('\t');
    const [mode, type, sha, size] = rec.slice(0, tab).split(/\s+/);
    const full = rec.slice(tab + 1);
    if (type !== 'blob' || (mode !== '100644' && mode !== '100755')) continue; // symlinks and submodules are never followed
    const rel = full.slice(folder.length + 1);
    if (!safeRel(rel)) {
      console.warn(`  skipped unsafe path: ${full}`);
      continue;
    }
    out.push({ rel, sha, size: Number(size) });
  }
  return out;
}

function vendor(): void {
  const clones = arg('clones');
  if (!clones) {
    console.error('usage: node tools/skills.ts vendor --clones=<dir with one folder per source id> [--only=id,id]');
    process.exit(1);
  }
  const only = arg('only')?.split(',').filter(Boolean);
  const reg = loadSkills();
  fs.mkdirSync(THIRD_PARTY_DIR, { recursive: true });

  const sources = new Set(Object.entries(reg.skills).filter(([id]) => !only || only.includes(id)).map(([, k]) => k.source));
  for (const sid of sources) {
    const src = reg.sources[sid];
    const repo = path.resolve(clones, sid);
    if (!fs.existsSync(path.join(repo, '.git'))) {
      console.error(`no clone for source "${sid}" at ${repo}`);
      process.exit(1);
    }
    git(repo, ['cat-file', '-e', `${src.commit}^{commit}`]);
    fs.mkdirSync(path.join(THIRD_PARTY_DIR, sid), { recursive: true });
    for (const f of src.licenseFiles) {
      const text = normalizeText(git(repo, ['cat-file', 'blob', `${src.commit}:${f}`]).toString('utf8'));
      atomicWrite(path.join(THIRD_PARTY_DIR, sid, f), text);
    }
    const note = `Skills in this folder's siblings that came from ${src.repo} at commit ${src.commit} (${src.license}).\nSee content/skills.json (sources.${sid}) for what was inspected, copied and left out.\n`;
    atomicWrite(path.join(THIRD_PARTY_DIR, sid, 'SOURCE.txt'), note);
  }

  let total = 0;
  for (const [id, k] of Object.entries(reg.skills)) {
    if (only && !only.includes(id)) continue;
    if (k.status === 'rejected') continue;
    if (OWN_SKILLS.includes(id)) throw new Error(`"${id}" is a project skill name`);
    const src = reg.sources[k.source];
    const repo = path.resolve(clones, k.source);
    if (!safeRel(k.path)) throw new Error(`${id}: unsafe source path ${k.path}`);
    const listed = listSkillFiles(repo, src.commit, k.path);
    if (!listed.some((l) => l.rel === 'SKILL.md')) throw new Error(`${id}: ${k.path}/SKILL.md is not in ${src.commit}`);
    const entries: TreeEntry[] = [];
    const skipped: string[] = [];
    const dest = path.join(SKILLS_DIR, id);
    fs.rmSync(dest, { recursive: true, force: true });
    for (const l of listed) {
      const d = copyDecision(l.rel, l.size, k.exclude);
      if (!d.copy) {
        skipped.push(`${l.rel} (${d.why})`);
        continue;
      }
      const buf = git(repo, ['cat-file', 'blob', l.sha]);
      if (buf.includes(0)) {
        skipped.push(`${l.rel} (binary content)`);
        continue;
      }
      const text = normalizeText(buf.toString('utf8'));
      const file = path.join(dest, ...l.rel.split('/'));
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, text);
      entries.push({ rel: l.rel, bytes: Buffer.byteLength(text), sha: sha256(text) });
    }
    const info = hashEntries(entries);
    const scripts = scriptsOn(dest);
    k.install = { files: info.files, bytes: info.bytes, scripts: scripts.length, treeHash: info.treeHash };
    total += info.files;
    console.log(`${id.padEnd(40)} ${String(info.files).padStart(3)} files ${String(info.bytes).padStart(7)} B  scripts:${scripts.length}  skipped:${skipped.length}`);
    for (const s of skipped) console.log(`     - ${s}`);
  }
  atomicWrite(sectionPath('skills'), toFileJSON(reg));
  console.log(`\nvendored ${total} files; content/skills.json updated (install records)`);
}

function verify(): void {
  const reg = loadSkills();
  const problems = verifyInstalled(reg);
  for (const p of problems) console.log(`✖ ${p.area}: ${p.message}`);
  const n = Object.keys(reg.skills).length;
  console.log(problems.length ? `\n✖ ${problems.length} problem(s) in ${n} registered skills` : `✔ ${n} registered skills match .claude/skills/ (hashes, names, licences, nothing unregistered)`);
  process.exit(problems.length ? 1 : 0);
}

function list(): void {
  const reg = loadSkills();
  for (const [id, k] of Object.entries(reg.skills)) {
    const scripts = k.install ? scriptsOn(path.join(SKILLS_DIR, id)).length : 0;
    console.log(`${k.status.padEnd(9)} ${id.padEnd(40)} ${k.source.padEnd(17)} ${k.role.padEnd(28)} scripts:${scripts} read:${k.inspection.scriptsRead.length} loadedVia:${k.loadedVia}`);
  }
}

const cmd = process.argv[2];
if (cmd === 'vendor') vendor();
else if (cmd === 'verify') verify();
else if (cmd === 'list') list();
else {
  console.error('usage: node tools/skills.ts <vendor|verify|list>');
  process.exit(1);
}
