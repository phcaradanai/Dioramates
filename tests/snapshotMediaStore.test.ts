import { describe, it, expect, afterEach, vi } from 'vitest';
import { createRequire } from 'node:module';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
import { newSave } from '../src/core/economy.ts';
const require = createRequire(import.meta.url);
const { SnapshotMediaStore, SNAPSHOT_MEDIA_DEFAULTS } = require('../electron/snapshot-store.cjs');
const { SaveStore } = require('../electron/save-store.cjs');
const dirs: string[] = [];
function tempDir() { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-snapshot-media-')); dirs.push(d); return d; }
afterEach(() => { for (const d of dirs.splice(0)) { try { fs.rmSync(d, { recursive: true, force: true }); } catch {} } });
const dataUrl = (bytes: Uint8Array, mime = 'jpeg') => `data:image/${mime};base64,${Buffer.from(bytes).toString('base64')}`;
const bytesA = Buffer.from('fake-jpeg-rendered-frame-A'.repeat(20));
const bytesB = Buffer.from('second-real-rendered-png'.repeat(30));
function snap(id: string, bytes: Uint8Array = bytesA, extra: Record<string, unknown> = {}) { return { id, at: 1_000_000, caption: 'A lovely garden moment', image: dataUrl(bytes), auto: false, favorite: false, width: 560, height: 420, ...extra }; }
const stateWith = (snapshots: unknown[]) => ({ version: 4, points: 10, journal: { version: 1, snapshots } });
const withJournal = (...snapshots: unknown[]) => { const s = newSave(0); (s as any).journal = { ...(s as any).journal, snapshots }; return s; };
describe('separate desktop snapshot media store', () => {
  it('moves image bytes out of save state into a verified sidecar and rehydrates the identical picture', () => {
    const dir = tempDir(); const store = new SnapshotMediaStore(dir); const original: any = stateWith([snap('snap_1_abc'), snap('snap_2_def', bytesB, { auto: true, favorite: true, caption: 'Held close', width: 320, height: 240 })]);
    const off = store.offloadForSave(original);
    expect(off).toMatchObject({ offloaded: 2, reused: 0, dropped: 0, mediaFiles: 2 }); expect(original.journal.snapshots[0].image).toBe(dataUrl(bytesA));
    const stripped = off.state.journal.snapshots; expect(stripped).toHaveLength(2); expect(stripped[0].image).toBeUndefined(); expect(stripped[0].media).toMatchObject({ version: 1, bytes: bytesA.length }); expect(stripped[0].media.file).toMatch(/^snap-[0-9a-f]{24}\.jpg$/); expect(stripped[1]).toMatchObject({ auto: true, favorite: true, caption: 'Held close', width: 320, height: 240 }); expect(JSON.stringify(off.state).length).toBeLessThan(JSON.stringify(original).length / 3);
    const written = fs.readFileSync(path.join(dir, 'snapshots', stripped[0].media.file)); expect(written.equals(bytesA)).toBe(true); expect(crypto.createHash('sha256').update(written).digest('hex')).toBe(stripped[0].media.sha256);
    const hydrated = store.hydrateSave(JSON.parse(JSON.stringify(off.state))); expect(hydrated).toMatchObject({ hydrated: 2, embedded: 0, missing: [] }); expect(hydrated.state.journal.snapshots.map((s: any) => s.image)).toEqual([dataUrl(bytesA), dataUrl(bytesB)]); expect(hydrated.state.journal.snapshots[1].favorite).toBe(true);
  });
  it('leaves legacy embedded saves readable and offloads them transparently on the next save', () => {
    const dir = tempDir(); const store = new SnapshotMediaStore(dir); const legacy = stateWith([snap('snap_old', bytesA)]); const loaded = store.hydrateSave(legacy);
    expect(loaded).toMatchObject({ hydrated: 0, embedded: 1, missing: [] }); expect(loaded.state.journal.snapshots[0].image).toBe(dataUrl(bytesA)); expect(store.stats().files).toBe(0);
    const off = store.offloadForSave(loaded.state); expect(off.offloaded).toBe(1); expect(off.state.journal.snapshots[0].image).toBeUndefined(); expect(store.stats().files).toBe(1);
  });
  it('reuses an already written sidecar without rewriting it', () => {
    const dir = tempDir(); let writes = 0; const store = new SnapshotMediaStore(dir, { writeMedia: (file: string, buf: Buffer) => { writes++; fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, buf); } }); const state = stateWith([snap('snap_1_a')]);
    expect(store.offloadForSave(state).offloaded).toBe(1); expect(writes).toBe(1); const again = store.offloadForSave(state); expect(again).toMatchObject({ offloaded: 0, reused: 1 }); expect(writes).toBe(1); expect(store.stats()).toMatchObject({ files: 1, bytes: bytesA.length });
  });
  it('reports missing or corrupted sidecars and drops only those pictures, preserving journal text and other pictures', () => {
    const dir = tempDir(); const store = new SnapshotMediaStore(dir); const state = stateWith([snap('snap_1_a'), snap('snap_2_b', bytesB)]); const off = store.offloadForSave(state); off.state.journal.entries = [{ seq: 1, kind: 'snapshot', text: 'A lovely garden moment', snapshotId: 'snap_1_a' }];
    const f1 = path.join(dir, 'snapshots', off.state.journal.snapshots[0].media.file); const f2 = path.join(dir, 'snapshots', off.state.journal.snapshots[1].media.file); fs.rmSync(f1); const corrupt = Buffer.from(fs.readFileSync(f2)); corrupt[0] ^= 0xff; fs.writeFileSync(f2, corrupt);
    const hydrated = store.hydrateSave(off.state); expect(hydrated.hydrated).toBe(0); expect(hydrated.missing.sort()).toEqual(['snap_1_a', 'snap_2_b']); expect(hydrated.state.journal.snapshots).toHaveLength(0); expect(hydrated.state.journal.entries[0].text).toBe('A lovely garden moment');
    const one = stateWith([snap('snap_1_a'), snap('snap_2_b', bytesB)]); const off2 = store.offloadForSave(one); fs.rmSync(path.join(dir, 'snapshots', off2.state.journal.snapshots[1].media.file)); const h2 = store.hydrateSave(off2.state); expect(h2).toMatchObject({ hydrated: 1, missing: ['snap_2_b'] }); expect(h2.state.journal.snapshots[0].id).toBe('snap_1_a');
  });
  it('drops invalid or oversized records without writing them and never uses untrusted ids as filenames', () => {
    const dir = tempDir(); const store = new SnapshotMediaStore(dir, { limits: { maxSingleBytes: 100 } }); const small = Buffer.from('tiny');
    const state = stateWith([snap('snap_ok', small), snap('snap_big', bytesA), { ...snap('snap_bad', small), image: 'data:text/html;base64,PHNjcmlwdD4=' }, { ...snap('__proto__', small) }, snap('snap_traversal/../x', small)]);
    const off = store.offloadForSave(state); expect(off.offloaded).toBe(2); expect(off.dropped).toBe(3); expect(off.state.journal.snapshots).toHaveLength(2); const names = fs.readdirSync(path.join(dir, 'snapshots')); expect(names).toHaveLength(2); expect(names.every((n) => /^snap-[0-9a-f]{24}\.jpg$/.test(n))).toBe(true); expect(names.join()).not.toContain('traversal');
    fs.writeFileSync(path.join(dir, 'snapshots', 'snap-000000000000000000000000.jpg'), Buffer.from('x')); const tampered = stateWith([{ id: 'snap_x', at: 1, caption: 'x', image: undefined, auto: false, favorite: false, media: { version: 1, file: '../save.json', sha256: 'a'.repeat(64), bytes: 1 } }]); expect(store.hydrateSave(tampered).missing).toEqual(['snap_x']);
  });
  it('keeps sidecars referenced by live, previous-good backup and quarantine saves; removes only unreferenced generated orphans', () => {
    const dir = tempDir(); const store = new SnapshotMediaStore(dir); const saveStore = new SaveStore(dir);
    const withSnaps = (snaps: unknown[]) => { const s = newSave(0); (s as any).journal = { snapshots: snaps }; return s; };
    const make = (id: string, buf: Buffer) => { const off = store.offloadForSave(withSnaps([snap(id, buf)])); return { snap: off.state.journal.snapshots[0], state: off.state }; };
    const a = make('snap_a', Buffer.from('A'.repeat(50))); const b = make('snap_b', Buffer.from('B'.repeat(50))); const c = make('snap_c', Buffer.from('C'.repeat(50)));
    saveStore.save(a.state); saveStore.save(b.state); saveStore.save(c.state);
    fs.copyFileSync(path.join(dir, 'save.backup.json'), path.join(dir, 'save.corrupt-example.json'));
    const orphan = make('snap_orphan', Buffer.from('O'.repeat(50))); void orphan; fs.writeFileSync(path.join(dir, 'snapshots', 'my-own-notes.txt'), 'keep me');
    const gc = store.collectOrphans(); expect(gc.referenced).toBe(2); expect(gc.removed).toBe(2);
    expect(store.stats().files).toBe(2); expect(fs.existsSync(path.join(dir, 'snapshots', 'my-own-notes.txt'))).toBe(true); const h = store.hydrateSave(JSON.parse(fs.readFileSync(path.join(dir, 'save.json'), 'utf8'))); expect(h.hydrated).toBe(1); expect(h.state.journal.snapshots[0].id).toBe('snap_c'); const hb = store.hydrateSave(JSON.parse(fs.readFileSync(path.join(dir, 'save.corrupt-example.json'), 'utf8'))); expect(hb.hydrated).toBe(1); expect(hb.state.journal.snapshots[0].id).toBe('snap_b');
  });
  it('enforces media directory budgets, pruning unreferenced orphans first and rolling back sidecars freshly written by a refused save', () => {
    const dir = tempDir(); const store = new SnapshotMediaStore(dir); const s1 = snap('snap_1', bytesA, { favorite: true }); const s2 = snap('snap_2', bytesB); const first = store.offloadForSave(stateWith([s1])); expect(first.offloaded).toBe(1);
    const firstFile = path.join(dir, 'snapshots', first.state.journal.snapshots[0].media.file); const firstBytes = fs.readFileSync(firstFile);
    const tight = new SnapshotMediaStore(dir, { limits: { maxMediaFiles: 1, maxMediaBytes: 40 * 1024 * 1024 } });
    expect(() => tight.offloadForSave(stateWith([s1, s2]))).toThrow(/storage budget exceeded/);
    // Refusal must not accumulate the newly written second picture as an orphan; the pre-existing file is untouched.
    expect(tight.stats()).toMatchObject({ files: 1, bytes: bytesA.length }); expect(fs.readdirSync(path.join(dir, 'snapshots'))).toEqual([path.basename(firstFile)]); expect(fs.readFileSync(firstFile).equals(firstBytes)).toBe(true);
    const second = tight.offloadForSave(stateWith([s2])); expect(second.offloaded).toBe(1); expect(second.state.journal.snapshots[0].id).toBe('snap_2'); expect(tight.stats()).toMatchObject({ files: 1, bytes: bytesB.length }); expect(fs.existsSync(firstFile)).toBe(false);
  });
  it('never deletes or overwrites a referenced favourite sidecar when a tighter budget refuses another save', () => {
    const dir = tempDir(); const store = new SnapshotMediaStore(dir); const saveStore = new SaveStore(dir); const s1 = snap('snap_1', bytesA, { favorite: true }); const s2 = snap('snap_2', bytesB);
    const first = store.offloadForSave(withJournal(s1)); saveStore.save(first.state); const file1 = path.join(dir, 'snapshots', first.state.journal.snapshots[0].media.file); expect(fs.readFileSync(file1).equals(bytesA)).toBe(true);
    const tight = new SnapshotMediaStore(dir, { limits: { maxMediaFiles: 1 } }); expect(() => tight.offloadForSave(withJournal(s1, s2))).toThrow(/storage budget exceeded/);
    expect(fs.readFileSync(file1).equals(bytesA)).toBe(true); expect(fs.existsSync(path.join(dir, 'snapshots', tight.fileNameFor('snap_2', 'jpg')))).toBe(false); expect(tight.stats().files).toBe(1);
    const loaded = saveStore.load(); const h = tight.hydrateSave(loaded.data); expect(h).toMatchObject({ hydrated: 1, missing: [] }); expect(h.state.journal.snapshots[0]).toMatchObject({ id: 'snap_1', favorite: true, image: dataUrl(bytesA) });
  });
  it('GC fails closed when profile listing fails, a save cannot be read, or quarantined JSON is damaged — unknown references are never treated as empty', () => {
    const dir = tempDir(); const store = new SnapshotMediaStore(dir); const saveStore = new SaveStore(dir); const withSnaps = (snaps: unknown[]) => { const s = newSave(0); (s as any).journal = { snapshots: snaps }; return s; };
    const mk = (id: string, ch: string) => { const off = store.offloadForSave(withSnaps([snap(id, Buffer.from(ch.repeat(50)))])); return off.state; };
    saveStore.save(mk('snap_a', 'A')); saveStore.save(mk('snap_b', 'B')); mk('snap_orphan', 'O');
    const snapDir = path.join(dir, 'snapshots'); const before = fs.readdirSync(snapDir).sort(); expect(before).toHaveLength(3);
    const assertIntact = (gc: any) => { expect(gc).toMatchObject({ removed: 0, aborted: true, referenced: null }); expect(gc.stats.files).toBe(3); expect(fs.readdirSync(snapDir).sort()).toEqual(before); };
    const realReaddir = fs.readdirSync.bind(fs); const listSpy = vi.spyOn(fs, 'readdirSync').mockImplementation(((p: any, ...rest: any[]) => { if (String(p) === dir) { const e: any = new Error('injected EIO listing profile'); e.code = 'EIO'; throw e; } return (realReaddir as any)(p, ...rest); }) as any);
    let gc: any; try { gc = store.collectOrphans(); } finally { listSpy.mockRestore(); } assertIntact(gc);
    const realRead = fs.readFileSync.bind(fs); const readSpy = vi.spyOn(fs, 'readFileSync').mockImplementation(((p: any, ...rest: any[]) => { if (String(p) === path.join(dir, 'save.backup.json')) { const e: any = new Error('injected EIO reading backup'); e.code = 'EIO'; throw e; } return (realRead as any)(p, ...rest); }) as any);
    try { gc = store.collectOrphans(); } finally { readSpy.mockRestore(); } assertIntact(gc);
    const damaged = path.join(dir, 'save.corrupt-damaged.json'); fs.writeFileSync(damaged, '{"journal":{"snapshots":[{"media":{"file":"snap-'); gc = store.collectOrphans(); assertIntact(gc);
    // The still-readable live and previous-good saves remain fully hydrated after each aborted attempt.
    const hLive = store.hydrateSave(saveStore.load().data); const hBackup = store.hydrateSave(JSON.parse(fs.readFileSync(path.join(dir, 'save.backup.json'), 'utf8'))); expect(hLive).toMatchObject({ hydrated: 1, missing: [] }); expect(hBackup).toMatchObject({ hydrated: 1, missing: [] }); expect(hLive.state.journal.snapshots[0].id).toBe('snap_b'); expect(hBackup.state.journal.snapshots[0].id).toBe('snap_a');
    // Once damaged evidence is resolved, normal GC removes only the unreferenced generated orphan.
    fs.rmSync(damaged); gc = store.collectOrphans(); expect(gc).toMatchObject({ removed: 1, aborted: false, referenced: 2 }); expect(fs.readdirSync(snapDir).sort()).toHaveLength(2); expect(fs.existsSync(path.join(snapDir, store.fileNameFor('snap_orphan', 'jpg')))).toBe(false);
  });
  it('budget enforcement deletes nothing while saved-state references are unknown and refuses an over-budget save explicitly', () => {
    const dir = tempDir(); const store = new SnapshotMediaStore(dir); const saveStore = new SaveStore(dir); const s1 = snap('snap_1', bytesA, { favorite: true }); const s2 = snap('snap_2', bytesB); const first = store.offloadForSave(withJournal(s1)); saveStore.save(first.state);
    const tight = new SnapshotMediaStore(dir, { limits: { maxMediaFiles: 1 } }); const spy = vi.spyOn(tight, '_referencedOnDisk').mockReturnValue(null); let error = ''; try { try { tight.offloadForSave(stateWith([s2])); } catch (e) { error = String(e); } } finally { spy.mockRestore(); }
    expect(error).toMatch(/storage budget exceeded.*references unreadable, no files removed/); expect(tight.stats().files).toBe(1); expect(fs.existsSync(path.join(dir, 'snapshots', tight.fileNameFor('snap_2', 'jpg')))).toBe(false); expect(store.hydrateSave(saveStore.load().data).hydrated).toBe(1);
  });
  it('declares bounded engineering defaults compatible with journal hard ceilings and refuses more than 48 snapshots', () => { expect(SNAPSHOT_MEDIA_DEFAULTS).toEqual({ maxSnapshots: 48, maxImageChars: 256000, maxSingleBytes: 192000, maxMediaFiles: 192, maxMediaBytes: 40 * 1024 * 1024 }); const dir = tempDir(); const store = new SnapshotMediaStore(dir); expect(() => store.offloadForSave(stateWith(Array.from({ length: 49 }, (_, i) => snap('snap_' + i, Buffer.from('x')))))).toThrow(/too many snapshots/); });
});
