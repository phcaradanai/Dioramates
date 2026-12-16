/** Client for the Studio API (vite.config.ts → pocketApi). The Studio's only write path to the repo. */
import type { SectionKey } from '../core/schema.ts';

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
export interface ApprovalRecord { at: string; section: SectionKey; version: number; hash: string; by: string; note: string; candidate?: string; sceneId?: string }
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
export interface Library { bible: string[]; decisions: string[]; references: string[]; golden: string[]; screenshots: string[]; reports: string[] }

async function json<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { error?: string }).error ?? `${res.status} ${res.statusText}`);
  return body as T;
}

const post = (url: string, body: unknown) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

export const api = {
  content: (channel: 'working' | 'approved' = 'working', scene?: string) =>
    fetch(`/api/content?channel=${channel}${scene ? `&scene=${encodeURIComponent(scene)}` : ''}`, { cache: 'no-store' }).then((r) =>
      json<{ channel: string; sections: Partial<Record<SectionKey, unknown>> }>(r),
    ),
  putSection: (key: SectionKey, value: unknown) => fetch(`/api/content/${key}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(value) }).then((r) => json<{ ok: boolean; file?: string; hash?: string; error?: string }>(r)),
  status: () => fetch('/api/status', { cache: 'no-store' }).then((r) => json<{ sections: SectionStatus[]; log: ApprovalRecord[] }>(r)),
  /** HUMAN ACTION ONLY: wired to the Review panel's approve buttons. */
  approveSection: (key: SectionKey, note: string) => post(`/api/approve/${key}`, { note }).then((r) => json<ApprovalRecord>(r)),
  candidates: () => fetch('/api/candidates', { cache: 'no-store' }).then((r) => json<{ candidates: CandidateRecord[]; rejected: CandidateRecord[]; approved: CandidateRecord[] }>(r)),
  createCandidate: (c: { title: string; kind: string; notes?: string; sections?: Partial<Record<SectionKey, unknown>>; screenshots?: Record<string, string> }) => post('/api/candidates', { createdBy: 'Studio', ...c }).then((r) => json<CandidateRecord>(r)),
  rejectCandidate: (id: string, reason: string) => post(`/api/candidates/${id}/reject`, { reason }).then((r) => json<CandidateRecord>(r)),
  /** HUMAN ACTION ONLY. */
  approveCandidate: (id: string, note: string) => post(`/api/candidates/${id}/approve`, { note }).then((r) => json<unknown>(r)),
  report: (name: string, data: unknown) => post('/api/reports', { name, data }).then((r) => json<{ file: string }>(r)),
  screenshot: (name: string, dataUrl: string) => post('/api/screenshots', { name, dataUrl }).then((r) => json<{ file: string }>(r)),
  library: () => fetch('/api/library', { cache: 'no-store' }).then((r) => json<Library>(r)),
  file: (path: string) => fetch(`/api/file?path=${encodeURIComponent(path)}`, { cache: 'no-store' }).then((r) => (r.ok ? r.text() : Promise.reject(new Error(`cannot read ${path}`)))),
};
