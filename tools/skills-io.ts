/**
 * Disk side of the specialist skill registry (ADR 0021): hashing an installed skill folder and checking that
 * `.claude/skills/` still holds exactly what `content/skills.json` says was installed. No git, no network: the
 * Studio, `npm run skills:verify` and the tests all use this.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { SkillsT } from '../src/core/schema.ts';
import { copyDecision } from '../src/core/skills.ts';
import { ROOT } from './content-io.ts';

export const SKILLS_DIR = path.join(ROOT, '.claude', 'skills');
export const THIRD_PARTY_DIR = path.join(SKILLS_DIR, '_third_party');
/** Folders in .claude/skills that are not registry skills */
export const OWN_SKILLS = ['pocket-biomes-techniques', '_third_party'];

export const sha256 = (data: string | Buffer): string => crypto.createHash('sha256').update(data).digest('hex');
/** Text is hashed and stored with LF line endings, so a Windows checkout and a Linux one agree */
export const normalizeText = (s: string): string => s.replace(/\r\n?/g, '\n');

export interface TreeEntry {
  rel: string;
  bytes: number;
  sha: string;
}
export interface TreeInfo {
  files: number;
  bytes: number;
  treeHash: string;
  entries: TreeEntry[];
}

export function hashEntries(entries: TreeEntry[]): TreeInfo {
  const sorted = [...entries].sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));
  const treeHash = sha256(sorted.map((e) => `${e.rel}\0${e.sha}`).join('\n'));
  return { files: sorted.length, bytes: sorted.reduce((n, e) => n + e.bytes, 0), treeHash, entries: sorted };
}

function walkFiles(dir: string, base = dir): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? walkFiles(p, base) : [path.relative(base, p).split(path.sep).join('/')];
  });
}

/** Hash what is on disk for one skill folder */
export function hashSkillDir(dir: string): TreeInfo {
  const entries: TreeEntry[] = walkFiles(dir).map((rel) => {
    const buf = fs.readFileSync(path.join(dir, rel));
    const text = normalizeText(buf.toString('utf8'));
    return { rel, bytes: Buffer.byteLength(text), sha: sha256(text) };
  });
  return hashEntries(entries);
}

/** Frontmatter of a SKILL.md: only the two keys the harness reads */
export function frontmatter(skillMd: string): { name?: string; description?: string } {
  const m = /^---\s*\n([\s\S]*?)\n---/.exec(normalizeText(skillMd));
  if (!m) return {};
  const name = /^name:\s*(.+)$/m.exec(m[1])?.[1]?.trim().replace(/^["']|["']$/g, '');
  const dIdx = m[1].search(/^description:/m);
  let description: string | undefined;
  if (dIdx >= 0) {
    const rest = m[1].slice(dIdx + 'description:'.length).split('\n');
    const first = rest[0].trim();
    const cont: string[] = [];
    for (const line of rest.slice(1)) {
      if (/^[A-Za-z_][\w-]*:/.test(line)) break;
      cont.push(line.trim());
    }
    description = /^[>|][-+]?$/.test(first) ? cont.join(' ').trim() : [first.replace(/^["']|["']$/g, ''), ...cont].join(' ').trim();
  }
  return { name, description };
}

const SCRIPT_EXT = /\.(py|mjs|cjs|js|sh|ps1|bat|cmd)$/i;
/** Scripts that ship inside an installed skill folder (relative to it) */
export function scriptsOn(dir: string): string[] {
  return walkFiles(dir).filter((r) => SCRIPT_EXT.test(r));
}

export interface VerifyProblem {
  area: string;
  message: string;
}

/** Everything the registry promises about the disk. Empty list = the install is exactly what the registry records. */
export function verifyInstalled(s: SkillsT, skillsDir = SKILLS_DIR): VerifyProblem[] {
  const out: VerifyProblem[] = [];
  const bad = (area: string, message: string) => out.push({ area, message });
  const thirdParty = path.join(skillsDir, '_third_party');
  for (const [id, src] of Object.entries(s.sources)) {
    for (const f of src.licenseFiles) {
      const p = path.join(thirdParty, id, f);
      if (!fs.existsSync(p) || fs.statSync(p).size < 20) bad(`skills.sources.${id}`, `licence file _third_party/${id}/${f} is missing or empty`);
    }
  }
  for (const [id, k] of Object.entries(s.skills)) {
    const area = `skills.${id}`;
    const dir = path.join(skillsDir, id);
    if (k.status === 'rejected' && !k.install) {
      if (fs.existsSync(dir)) bad(area, 'rejected but a folder is still installed');
      continue;
    }
    if (!fs.existsSync(dir)) {
      bad(area, `registered as ${k.status} but .claude/skills/${id}/ does not exist`);
      continue;
    }
    const skillMd = path.join(dir, 'SKILL.md');
    if (!fs.existsSync(skillMd)) {
      bad(area, 'no SKILL.md');
      continue;
    }
    const fm = frontmatter(fs.readFileSync(skillMd, 'utf8'));
    if (fm.name !== id) bad(area, `SKILL.md name "${fm.name}" must equal the folder name "${id}"`);
    if (!fm.description) bad(area, 'SKILL.md has no description');
    const info = hashSkillDir(dir);
    if (k.install) {
      if (k.install.scripts !== scriptsOn(dir).length) bad(area, `registry says ${k.install.scripts} scripts, ${scriptsOn(dir).length} are on disk`);
      if (info.treeHash !== k.install.treeHash) bad(area, `installed files differ from the recorded hash (${info.files} files / ${info.bytes} bytes on disk, ${k.install.files} / ${k.install.bytes} recorded): re-run npm run skills:vendor or revert the edit`);
    }
    for (const e of info.entries) {
      const d = copyDecision(e.rel, e.bytes, []);
      if (!d.copy) bad(area, `${e.rel} must not be installed (${d.why})`);
    }
    for (const r of k.inspection.scriptsRead) if (!fs.existsSync(path.join(dir, r))) bad(area, `scriptsRead names ${r}, which is not in the folder`);
  }
  if (fs.existsSync(skillsDir)) {
    for (const d of fs.readdirSync(skillsDir, { withFileTypes: true })) {
      if (!d.isDirectory() || OWN_SKILLS.includes(d.name)) continue;
      const k = s.skills[d.name];
      if (!k) bad(`skills.${d.name}`, `.claude/skills/${d.name}/ is not in the registry: a skill is registered, with its source and inspection, or it is not installed`);
    }
  }
  return out;
}
