/**
 * Studio content store: the working copy of every section, validated with the canonical zod schemas,
 * applied live to the shared PocketWorld, with undo/redo, dirty tracking, save (PUT → content/*.json)
 * and reconciliation with edits made on disk by humans or agents.
 */
import { parseSection, toFileJSON, SECTION_KEYS } from '../core/content.ts';
import type { Content, SectionKey } from '../core/schema.ts';
import { api } from './api.ts';

export type Path = (string | number)[];
/** Selections refer to content ids (tile placement id, slot id, creature id), never to runtime objects. */
export type Selection =
  | { kind: 'tile'; tile: string }
  | { kind: 'slot'; tile: string; slot: string }
  | { kind: 'creature'; id: string }
  | null;

export interface StoreEvent {
  type: 'change' | 'saved' | 'conflict' | 'selection' | 'history';
  key?: SectionKey;
  source?: 'edit' | 'undo' | 'redo' | 'disk';
  path?: Path;
  /** who made the edit (e.g. 'inspector'): views skip re-rendering for their own edits */
  origin?: string;
}

interface HistoryEntry {
  key: SectionKey;
  before: unknown;
  after: unknown;
  label: string;
  coalesce?: string;
  at: number;
}

const STRUCTURAL = new Set<SectionKey>(['standards', 'tiles', 'objects', 'scene', 'palette', 'materials']);

export function getPath(obj: unknown, path: Path): unknown {
  let cur = obj as Record<string | number, unknown> | undefined;
  for (const p of path) {
    if (cur === undefined || cur === null) return undefined;
    cur = cur[p] as Record<string | number, unknown> | undefined;
  }
  return cur;
}

export function setPath(obj: unknown, path: Path, value: unknown): void {
  let cur = obj as Record<string | number, unknown>;
  for (let i = 0; i < path.length - 1; i++) {
    const p = path[i];
    if (cur[p] === undefined || cur[p] === null) cur[p] = typeof path[i + 1] === 'number' ? [] : {};
    cur = cur[p] as Record<string | number, unknown>;
  }
  const last = path[path.length - 1];
  if (value === undefined) {
    if (Array.isArray(cur) && typeof last === 'number') cur.splice(last, 1);
    else delete cur[last];
  } else cur[last] = value;
}

export class Store {
  content: Content;
  selection: Selection = null;
  conflicts = new Set<SectionKey>();
  private saved = new Map<SectionKey, string>();
  private undoStack: HistoryEntry[] = [];
  private redoStack: HistoryEntry[] = [];
  private listeners = new Set<(e: StoreEvent) => void>();
  private applyFn: (c: Content, keys: SectionKey[]) => void;
  private pendingApply = new Set<SectionKey>();
  private applyTimer = 0;

  constructor(content: Content, apply: (c: Content, keys: SectionKey[]) => void) {
    this.content = content;
    this.applyFn = apply;
    for (const k of SECTION_KEYS) this.saved.set(k, toFileJSON(content[k]));
  }

  on(fn: (e: StoreEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(e: StoreEvent): void {
    for (const fn of this.listeners) fn(e);
  }

  isDirty(key: SectionKey): boolean {
    return toFileJSON(this.content[key]) !== this.saved.get(key);
  }

  dirtyKeys(): SectionKey[] {
    return SECTION_KEYS.filter((k) => this.isDirty(k));
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }
  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }
  get lastLabel(): string {
    return this.undoStack[this.undoStack.length - 1]?.label ?? '';
  }

  select(sel: Selection): void {
    this.selection = sel;
    this.emit({ type: 'selection' });
  }

  get<K extends SectionKey>(key: K): Content[K] {
    return this.content[key];
  }

  /** Edit one value inside a section. Validates before applying; invalid edits are rejected with the zod message. */
  set(key: SectionKey, path: Path, value: unknown, opts: { label?: string; coalesce?: string; origin?: string } = {}): { ok: true } | { ok: false; error: string } {
    const draft = structuredClone(this.content[key]);
    setPath(draft, path, value);
    return this.replace(key, draft, { label: opts.label ?? `${key}.${path.join('.')}`, coalesce: opts.coalesce ?? `${key}:${path.join('.')}`, origin: opts.origin, path });
  }

  /** Mutate a section through a function on a draft (several values at once, one undo step). */
  update(key: SectionKey, label: string, fn: (draft: Content[SectionKey]) => void): { ok: true } | { ok: false; error: string } {
    const draft = structuredClone(this.content[key]);
    fn(draft);
    return this.replace(key, draft, { label });
  }

  replace(key: SectionKey, value: unknown, opts: { label: string; coalesce?: string; origin?: string; path?: Path }): { ok: true } | { ok: false; error: string } {
    const parsed = parseSection(key, value);
    if (!parsed.ok) return { ok: false, error: parsed.error };
    const before = this.content[key];
    const now = performance.now();
    const top = this.undoStack[this.undoStack.length - 1];
    if (opts.coalesce && top && top.coalesce === opts.coalesce && now - top.at < 900) {
      top.after = parsed.value;
      top.at = now;
    } else {
      this.undoStack.push({ key, before, after: parsed.value, label: opts.label, coalesce: opts.coalesce, at: now });
      if (this.undoStack.length > 300) this.undoStack.shift();
    }
    this.redoStack = [];
    this.setSection(key, parsed.value, 'edit', opts.origin, opts.path);
    return { ok: true };
  }

  private setSection(key: SectionKey, value: unknown, source: StoreEvent['source'], origin?: string, path?: Path): void {
    this.content = { ...this.content, [key]: value } as Content;
    this.scheduleApply(key);
    this.emit({ type: 'change', key, source, origin, path });
    this.emit({ type: 'history' });
  }

  /** Live-apply to the world. Structural sections rebuild geometry, so slider drags are debounced. */
  private scheduleApply(key: SectionKey): void {
    this.pendingApply.add(key);
    const delay = [...this.pendingApply].some((k) => STRUCTURAL.has(k)) ? 90 : 0;
    clearTimeout(this.applyTimer);
    const run = () => {
      const keys = [...this.pendingApply];
      this.pendingApply.clear();
      this.applyFn(this.content, keys);
    };
    if (delay === 0) run();
    else this.applyTimer = window.setTimeout(run, delay);
  }

  undo(): void {
    const e = this.undoStack.pop();
    if (!e) return;
    this.redoStack.push(e);
    this.setSection(e.key, e.before, 'undo');
  }

  redo(): void {
    const e = this.redoStack.pop();
    if (!e) return;
    this.undoStack.push({ ...e, coalesce: undefined, at: 0 });
    this.setSection(e.key, e.after, 'redo');
  }

  /** Save dirty sections to content/ (validated again server-side). */
  async save(keys: SectionKey[] = this.dirtyKeys()): Promise<{ saved: SectionKey[]; errors: string[] }> {
    const saved: SectionKey[] = [];
    const errors: string[] = [];
    for (const k of keys) {
      try {
        // Editing an approved section turns the working copy back into a candidate (Bible: approval workflow).
        // The approved snapshot in approved/ stays the standard until a human approves the new version.
        const meta = this.content[k].meta;
        if (meta.status === 'approved') {
          const next = { ...this.content[k], meta: { ...meta, status: 'candidate' as const, version: meta.version + 1 } };
          this.content = { ...this.content, [k]: next } as Content;
        }
        const r = await api.putSection(k, this.content[k]);
        if (r.ok) {
          this.saved.set(k, toFileJSON(this.content[k]));
          this.conflicts.delete(k);
          saved.push(k);
        } else errors.push(`${k}: ${r.error}`);
      } catch (e) {
        errors.push(`${k}: ${(e as Error).message}`);
      }
    }
    this.emit({ type: 'saved' });
    return { saved, errors };
  }

  /** Discard local edits of a section (back to the last saved/disk version). */
  revert(key: SectionKey): void {
    const raw = JSON.parse(this.saved.get(key)!);
    const parsed = parseSection(key, raw);
    if (parsed.ok) this.setSection(key, parsed.value, 'disk');
  }

  /**
   * A file changed on disk (another editor, an agent, git). Adopt it if we have no unsaved edits;
   * otherwise keep ours and flag a conflict for the user to resolve.
   */
  diskChanged(key: SectionKey, raw: unknown): void {
    const parsed = parseSection(key, raw);
    if (!parsed.ok) {
      this.conflicts.add(key);
      this.emit({ type: 'conflict', key });
      return;
    }
    const text = toFileJSON(parsed.value);
    if (text === this.saved.get(key)) return; // echo of our own save
    if (this.isDirty(key)) {
      this.conflicts.add(key);
      this.emit({ type: 'conflict', key });
      return;
    }
    this.saved.set(key, text);
    this.setSection(key, parsed.value, 'disk');
  }

  /** Resolve a conflict by taking the disk version. */
  async takeDisk(key: SectionKey): Promise<void> {
    const { sections } = await api.content('working');
    const parsed = parseSection(key, sections[key]);
    if (!parsed.ok) throw new Error(parsed.error);
    this.saved.set(key, toFileJSON(sections[key]));
    this.conflicts.delete(key);
    this.setSection(key, parsed.value, 'disk');
  }
}
