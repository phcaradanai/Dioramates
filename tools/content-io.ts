/**
 * Node-side content I/O shared by the Studio API (Vite plugin), CLI tools and tests.
 * Every write is validated against the canonical schema first and written atomically,
 * so a watcher (Electron runtime, Studio) never reads a half-written file.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { CONTENT_FILES, HABITAT_SCENES, SECTION_KEYS, parseSection, sceneFileFor, toFileJSON } from '../src/core/content.ts';
import type { SectionKey } from '../src/core/schema.ts';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DIRS = {
  working: path.join(ROOT, 'content'),
  approved: path.join(ROOT, 'approved'),
  candidates: path.join(ROOT, 'candidates'),
  rejected: path.join(ROOT, 'rejected'),
  reports: path.join(ROOT, 'reports'),
  screenshots: path.join(ROOT, 'reports', 'screenshots'),
  golden: path.join(ROOT, 'assets', 'golden'),
  references: path.join(ROOT, 'assets', 'references'),
  bible: path.join(ROOT, 'bible'),
};
export type Channel = 'working' | 'approved';

export function sectionPath(key: SectionKey, channel: Channel = 'working', sceneId?: string): string {
  const rel = key === 'scene' && sceneId ? sceneFileFor(sceneId) : CONTENT_FILES[key];
  return path.join(DIRS[channel], rel);
}

export function sectionForFile(absPath: string): { key: SectionKey; channel: Channel } | null {
  for (const channel of ['working', 'approved'] as Channel[]) {
    const rel = path.relative(DIRS[channel], absPath).split(path.sep).join('/');
    if (rel.startsWith('..')) continue;
    const key = SECTION_KEYS.find((k) => CONTENT_FILES[k] === rel);
    if (key) return { key, channel };
    if (Object.values(HABITAT_SCENES).some((h) => h.file === rel)) return { key: 'scene', channel };
  }
  return null;
}

export function readRaw(key: SectionKey, channel: Channel = 'working', sceneId?: string): unknown {
  const p = sectionPath(key, channel, sceneId);
  if (!fs.existsSync(p)) return undefined;
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

export function readAllRaw(channel: Channel = 'working', sceneId?: string): Partial<Record<SectionKey, unknown>> {
  const out: Partial<Record<SectionKey, unknown>> = {};
  for (const k of SECTION_KEYS) {
    const v = readRaw(k, channel, k === 'scene' ? sceneId : undefined);
    if (v !== undefined) out[k] = v;
  }
  return out;
}

/** Hash of the content body, ignoring the meta block (status/approval bookkeeping). */
export function contentHash(value: unknown): string {
  const { meta: _meta, $schema: _s, ...body } = (value ?? {}) as Record<string, unknown>;
  return crypto.createHash('sha256').update(JSON.stringify(body)).digest('hex').slice(0, 12);
}

export function atomicWrite(file: string, data: string | Buffer): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, data);
  try {
    fs.renameSync(tmp, file);
  } catch {
    // Windows can refuse a rename over a file another process holds open: fall back to a direct write.
    fs.writeFileSync(file, data);
    fs.rmSync(tmp, { force: true });
  }
}

export function writeSection(key: SectionKey, value: unknown, channel: Channel = 'working', sceneId?: string): { ok: true; file: string; hash: string } | { ok: false; error: string } {
  const parsed = parseSection(key, value);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  const resolvedScene = key === 'scene' ? (sceneId ?? (parsed.value.meta.id in HABITAT_SCENES ? parsed.value.meta.id : undefined)) : undefined;
  // Approval guard (AGENTS.md rule 2): only approveSection() may mark content approved. A plain write may keep
  // status "approved" only if the body is byte-identical (by hash) to the human-approved snapshot.
  if (channel === 'working' && parsed.value.meta.status === 'approved') {
    const approved = readRaw(key, 'approved', resolvedScene);
    if (!approved || contentHash(approved) !== contentHash(value))
      return { ok: false, error: `meta.status "approved" can only be set by the human approval workflow (Studio Review). Save as "candidate".` };
  }
  const file = sectionPath(key, channel, resolvedScene);
  atomicWrite(file, toFileJSON(value));
  return { ok: true, file: path.relative(ROOT, file), hash: contentHash(value) };
}

export interface SectionStatus {
  key: SectionKey;
  file: string;
  status: string;
  version: number;
  workingHash: string;
  approvedHash: string | null;
  approvedAt: string | null;
  approvedVersion: number | null;
  drift: boolean;
}

export function statusReport(): SectionStatus[] {
  return SECTION_KEYS.map((key) => {
    const w = readRaw(key, 'working') as { meta?: { status?: string; version?: number } } | undefined;
    const a = readRaw(key, 'approved') as { meta?: { version?: number; approvedAt?: string } } | undefined;
    const workingHash = contentHash(w);
    const approvedHash = a ? contentHash(a) : null;
    return {
      key,
      file: CONTENT_FILES[key],
      status: w?.meta?.status ?? 'missing',
      version: w?.meta?.version ?? 0,
      workingHash,
      approvedHash,
      approvedAt: (a?.meta as { approvedAt?: string } | undefined)?.approvedAt ?? null,
      approvedVersion: a?.meta?.version ?? null,
      drift: approvedHash !== null && approvedHash !== workingHash,
    };
  });
}

export interface ApprovalRecord {
  at: string;
  section: SectionKey;
  version: number;
  hash: string;
  by: string;
  note: string;
  candidate?: string;
  /** Registered habitat scene id when section is "scene" */
  sceneId?: string;
}

/**
 * Approve the current working copy of a section: snapshot it into approved/ and log the decision.
 * Only ever triggered by a human from the Studio Review panel (agents must not call this).
 */
export function approveSection(key: SectionKey, note: string, by = 'human (Studio)', candidate?: string, sceneId?: string): ApprovalRecord | { error: string } {
  const resolvedScene = key === 'scene' ? (sceneId ?? ((readRaw('scene', 'working') as { meta?: { id?: string } } | undefined)?.meta?.id)) : undefined;
  if (key === 'scene' && (!resolvedScene || !Object.hasOwn(HABITAT_SCENES, resolvedScene))) {
    return { error: `scene: unknown registered habitat scene "${resolvedScene ?? ''}"` };
  }
  const w = readRaw(key, 'working', resolvedScene) as { meta: { version: number; status: string } } | undefined;
  if (!w) return { error: `missing working file for ${key}${resolvedScene ? ` (${resolvedScene})` : ''}` };
  const parsed = parseSection(key, w);
  if (!parsed.ok) return { error: parsed.error };
  const at = new Date().toISOString();
  const snapshot = structuredClone(w) as { meta: Record<string, unknown> };
  snapshot.meta.status = 'approved';
  snapshot.meta.approvedAt = at;
  snapshot.meta.approvalNote = note;
  // meta is a strict-ish object in the schema; extra keys are stripped on parse but preserved on disk.
  atomicWrite(sectionPath(key, 'approved', resolvedScene), toFileJSON(snapshot));
  // Mark the working copy approved too (it is identical right now).
  w.meta.status = 'approved';
  atomicWrite(sectionPath(key, 'working', resolvedScene), toFileJSON(w));
  const rec: ApprovalRecord = { at, section: key, version: w.meta.version, hash: contentHash(w), by, note, candidate, ...(resolvedScene ? { sceneId: resolvedScene } : {}) };
  fs.mkdirSync(DIRS.approved, { recursive: true });
  fs.appendFileSync(path.join(DIRS.approved, 'approvals.jsonl'), JSON.stringify(rec) + '\n');
  return rec;
}

export function approvalLog(): ApprovalRecord[] {
  const f = path.join(DIRS.approved, 'approvals.jsonl');
  if (!fs.existsSync(f)) return [];
  return fs
    .readFileSync(f, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as ApprovalRecord);
}

// ───────────────────────────────────────────────────────────── candidates

export interface CandidateRecord {
  id: string;
  title: string;
  kind: string;
  notes: string;
  createdAt: string;
  createdBy: string;
  status: 'candidate' | 'approved' | 'rejected';
  sections: Partial<Record<SectionKey, unknown>>;
  screenshots: string[];
  reason?: string;
  decidedAt?: string;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'candidate';

function decodeDataUrl(dataUrl: string): Buffer {
  const i = dataUrl.indexOf(',');
  return Buffer.from(dataUrl.slice(i + 1), 'base64');
}

const sceneIdOf = (body: unknown): string | undefined => {
  const id = (body as { meta?: { id?: unknown } } | null | undefined)?.meta?.id;
  return typeof id === 'string' ? id : undefined;
};

export function createCandidate(input: {
  title: string;
  kind: string;
  notes?: string;
  createdBy?: string;
  sections?: Partial<Record<SectionKey, unknown>>;
  screenshots?: Record<string, string>;
}): CandidateRecord | { error: string } {
  for (const [k, v] of Object.entries(input.sections ?? {})) {
    const r = parseSection(k as SectionKey, v);
    if (!r.ok) return { error: `${k}: ${r.error}` };
    if (k === 'scene') {
      const sceneId = sceneIdOf(v);
      if (!sceneId || !Object.hasOwn(HABITAT_SCENES, sceneId)) return { error: `scene: unknown registered habitat scene "${sceneId ?? ''}"` };
    }
  }
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '-');
  const id = `${stamp}-${slug(input.title)}`;
  const dir = path.join(DIRS.candidates, id);
  fs.mkdirSync(dir, { recursive: true });
  const shots: string[] = [];
  for (const [name, data] of Object.entries(input.screenshots ?? {})) {
    const file = `${slug(name)}.png`;
    fs.writeFileSync(path.join(dir, file), decodeDataUrl(data));
    shots.push(file);
  }
  const rec: CandidateRecord = {
    id,
    title: input.title,
    kind: input.kind,
    notes: input.notes ?? '',
    createdAt: new Date().toISOString(),
    createdBy: input.createdBy ?? 'Studio',
    status: 'candidate',
    sections: input.sections ?? {},
    screenshots: shots,
  };
  atomicWrite(path.join(dir, 'candidate.json'), toFileJSON(rec));
  return rec;
}

export function listCandidates(): { candidates: CandidateRecord[]; rejected: CandidateRecord[]; approved: CandidateRecord[] } {
  const read = (base: string) =>
    fs.existsSync(base)
      ? fs
          .readdirSync(base, { withFileTypes: true })
          .filter((d) => d.isDirectory() && fs.existsSync(path.join(base, d.name, 'candidate.json')))
          .map((d) => JSON.parse(fs.readFileSync(path.join(base, d.name, 'candidate.json'), 'utf8')) as CandidateRecord)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      : [];
  return {
    candidates: read(DIRS.candidates),
    rejected: read(DIRS.rejected),
    approved: read(path.join(DIRS.approved, 'candidates')),
  };
}

function moveCandidate(id: string, toBase: string, patch: Partial<CandidateRecord>): CandidateRecord | { error: string } {
  const from = path.join(DIRS.candidates, id);
  if (!fs.existsSync(from)) return { error: `no candidate ${id}` };
  const rec = { ...(JSON.parse(fs.readFileSync(path.join(from, 'candidate.json'), 'utf8')) as CandidateRecord), ...patch };
  atomicWrite(path.join(from, 'candidate.json'), toFileJSON(rec));
  fs.mkdirSync(toBase, { recursive: true });
  fs.renameSync(from, path.join(toBase, id));
  return rec;
}

export function rejectCandidate(id: string, reason: string): CandidateRecord | { error: string } {
  return moveCandidate(id, DIRS.rejected, { status: 'rejected', reason, decidedAt: new Date().toISOString() });
}

/** Human approval of a candidate: its sections become the working + approved standard, screenshots become Golden References. */
export function approveCandidate(id: string, note: string): { record: CandidateRecord; approvals: ApprovalRecord[] } | { error: string } {
  const dir = path.join(DIRS.candidates, id);
  if (!fs.existsSync(dir)) return { error: `no candidate ${id}` };
  const rec = JSON.parse(fs.readFileSync(path.join(dir, 'candidate.json'), 'utf8')) as CandidateRecord;
  const approvals: ApprovalRecord[] = [];
  for (const [k, v] of Object.entries(rec.sections)) {
    // written as a candidate first; approveSection() below is the only place that marks it approved
    const body = v as { meta?: Record<string, unknown> };
    const sceneId = k === 'scene' ? sceneIdOf(v) : undefined;
    if (k === 'scene' && (!sceneId || !Object.hasOwn(HABITAT_SCENES, sceneId))) return { error: `scene: unknown registered habitat scene "${sceneId ?? ''}"` };
    const w = writeSection(k as SectionKey, { ...body, meta: { ...body.meta, status: 'candidate' } }, 'working', sceneId);
    if (!w.ok) return { error: `${k}: ${w.error}` };
    const a = approveSection(k as SectionKey, note, 'human (Studio)', id, sceneId);
    if ('error' in a) return a;
    approvals.push(a);
  }
  fs.mkdirSync(DIRS.golden, { recursive: true });
  for (const shot of rec.screenshots) fs.copyFileSync(path.join(dir, shot), path.join(DIRS.golden, `${id}--${shot}`));
  const moved = moveCandidate(id, path.join(DIRS.approved, 'candidates'), { status: 'approved', reason: note, decidedAt: new Date().toISOString() });
  if ('error' in moved) return moved;
  return { record: moved, approvals };
}

// ───────────────────────────────────────────────────────────── reports

export function writeReport(name: string, data: unknown): string {
  const file = path.join(DIRS.reports, `${slug(name)}.json`);
  atomicWrite(file, toFileJSON(data));
  return path.relative(ROOT, file);
}

export function writeScreenshot(name: string, dataUrl: string): string {
  const file = path.join(DIRS.screenshots, `${slug(name)}.png`);
  atomicWrite(file, decodeDataUrl(dataUrl));
  return path.relative(ROOT, file);
}

export function listFiles(dir: string, exts: string[]): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => exts.some((e) => f.toLowerCase().endsWith(e)))
    .sort();
}
