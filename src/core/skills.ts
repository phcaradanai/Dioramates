/**
 * Specialist skill registry rules (ADR 0021). Pure: no file system, so the Studio, the validator and the tests share it.
 * The file side (copying, hashing, verifying .claude/skills) is tools/skills.ts.
 *
 * A skill is third-party text that an agent loads as instructions, so installing one is a decision with a record:
 * where it came from (repository, pinned commit, licence), what was inspected, what was left out, and what it was
 * actually used for. Nothing is "validated" because it installed or because its documentation was read.
 */
import type { SkillsT, SkillT, TechniquesT } from './schema.ts';

export const PERMISSIVE_LICENSES = ['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', '0BSD'] as const;

/** Folders that are never copied out of a skill: demos with vendored libraries, agent-specific manifests, tests */
export const NEVER_COPY_DIRS = ['demo', 'demos', 'agents', 'node_modules', '.git', '__pycache__', 'tests', 'test', 'example-gallery'];
/** Text only: a skill folder is instructions plus small scripts, never binaries, images or archives */
export const COPY_EXTENSIONS = ['.md', '.py', '.js', '.mjs', '.cjs', '.json', '.txt', '.yaml', '.yml', '.toml'];
/** Files that install dependencies or write outside the project when run */
export const NEVER_COPY_FILES = ['package.json', 'package-lock.json', 'pnpm-lock.yaml', 'requirements.txt', 'install.sh', 'install.ps1', 'openai.yaml'];
export const MAX_COPY_BYTES = 200_000;

export interface CopyDecision {
  copy: boolean;
  why: string;
}

/** Whether a file inside a skill folder (path relative to it, forward slashes) is copied into .claude/skills/<id>/ */
export function copyDecision(rel: string, bytes: number, exclude: readonly string[] = []): CopyDecision {
  const parts = rel.split('/');
  const base = parts[parts.length - 1];
  const dir = parts.slice(0, -1).find((p) => NEVER_COPY_DIRS.includes(p));
  if (dir) return { copy: false, why: `inside ${dir}/` };
  const ex = exclude.find((e) => rel === e || rel.startsWith(e.endsWith('/') ? e : e + '/'));
  if (ex) return { copy: false, why: `excluded by the registry (${ex})` };
  if (NEVER_COPY_FILES.includes(base)) return { copy: false, why: `${base} installs or configures things` };
  if (/\.min\.[a-z]+$/.test(base)) return { copy: false, why: 'minified/vendored file' };
  const ext = base.includes('.') ? base.slice(base.lastIndexOf('.')).toLowerCase() : '';
  if (!COPY_EXTENSIONS.includes(ext)) return { copy: false, why: `${ext || 'no extension'} is not text` };
  if (bytes > MAX_COPY_BYTES) return { copy: false, why: `${bytes} bytes is over the ${MAX_COPY_BYTES} limit` };
  return { copy: true, why: 'text' };
}

export interface SkillIssue {
  severity: 'error' | 'warning';
  area: string;
  message: string;
}

/** Registry rules that need no disk access (the disk side is `npm run skills:verify`). */
export function skillIssues(s: SkillsT, techniques?: TechniquesT): SkillIssue[] {
  const out: SkillIssue[] = [];
  const err = (area: string, message: string) => out.push({ severity: 'error', area, message });
  const warn = (area: string, message: string) => out.push({ severity: 'warning', area, message });
  for (const [id, src] of Object.entries(s.sources)) {
    const area = `skills.sources.${id}`;
    if (!(PERMISSIVE_LICENSES as readonly string[]).includes(src.license)) err(area, `licence "${src.license}" is not on the permissive list (${PERMISSIVE_LICENSES.join(', ')}): its text may not be copied into the project`);
    if (!src.licenseFiles.length) err(area, 'the licence text must travel with the copied skills (licenseFiles is empty)');
    if (src.license === 'Apache-2.0' && !src.licenseFiles.includes('LICENSE')) err(area, 'Apache-2.0 needs its LICENSE file kept (and the NOTICE file when the source has one)');
    if (src.license === 'MIT' && !src.licenseFiles.includes('LICENSE')) err(area, 'MIT needs its notice kept: LICENSE must be in licenseFiles');
    if (!Object.values(s.skills).some((k) => k.source === id)) warn(area, 'no skill of this source is registered');
  }
  const names = new Set<string>();
  for (const [id, k] of Object.entries(s.skills)) {
    const area = `skills.${id}`;
    if (names.has(id)) err(area, 'duplicate skill name');
    names.add(id);
    if (!s.sources[k.source]) err(area, `unknown source "${k.source}"`);
    if (k.status !== 'rejected' && !k.install) err(area, `${k.status} needs an install record: run npm run skills:vendor`);
    if (k.status === 'used' || k.status === 'validated') {
      if (!k.uses.length) err(area, `${k.status} needs at least one recorded use (the task, the files that came out of it, the evidence)`);
      for (const u of k.uses) if (!u.evidence.length) err(area, `use "${u.task}" has no evidence: a use that cannot be shown is not a use`);
      if (k.loadedVia === 'not-yet') err(area, `${k.status} but loadedVia is "not-yet": say how an agent actually loaded it`);
      if (k.inspection.bodyRead === 'not-yet') err(area, `${k.status} but its body was never read: read it before you follow it`);
    }
    if (k.status === 'validated') {
      if (!k.benchmark) err(area, 'validated needs a benchmark: what the same task gave without the skill, what it gave with it');
      else {
        if (k.benchmark.verdict !== 'improved') err(area, `validated but the benchmark verdict is "${k.benchmark.verdict}"`);
        if (!k.benchmark.evidence.length) err(area, 'validated needs benchmark evidence (a report or screenshots)');
      }
      if (!k.limitations.length) err(area, 'validated needs stated limitations');
    }
    if (k.status === 'rejected' && !k.limitations.length) err(area, 'rejected needs the reason in limitations');
    if (k.benchmark?.verdict === 'worse' && k.status !== 'rejected') warn(area, 'its benchmark says it made the result worse: reject it or explain why it stays');
    for (const o of k.overlaps) if (!s.skills[o]) warn(area, `overlaps names "${o}", which is not registered`);
    if (k.install && !k.inspection.scriptsRead.length && k.status !== 'installed') warn(area, 'used without any script read in full: say so in limitations if it ships scripts that were not run');
  }
  if (techniques) {
    for (const [id, r] of Object.entries(techniques.research)) {
      if (!r.installed) continue;
      const area = `techniques.research.${id}`;
      if (!r.skillSource) err(area, `"${r.name}" is marked installed but names no skillSource (ADR 0021: an installed source has a registry entry)`);
      else if (!s.sources[r.skillSource]) err(area, `skillSource "${r.skillSource}" is not in skills.sources`);
    }
    for (const [id, r] of Object.entries(techniques.research)) if (r.skillSource && !r.installed) err(`techniques.research.${id}`, 'skillSource set but installed is false');
  }
  return out;
}

/** Counts for the Bible and the progress record */
export function skillStats(s: SkillsT): { sources: number; skills: number; byStatus: Record<SkillT['status'], number>; used: number; bytes: number; files: number } {
  const byStatus: Record<SkillT['status'], number> = { installed: 0, used: 0, validated: 0, rejected: 0 };
  let bytes = 0;
  let files = 0;
  for (const k of Object.values(s.skills)) {
    byStatus[k.status]++;
    bytes += k.install?.bytes ?? 0;
    files += k.install?.files ?? 0;
  }
  return { sources: Object.keys(s.sources).length, skills: Object.keys(s.skills).length, byStatus, used: byStatus.used + byStatus.validated, bytes, files };
}
