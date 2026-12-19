/**
 * Dioramates desktop snapshot media store (separate from save.json).
 *
 * save.json keeps only small snapshot metadata + a media reference {version,file,sha256,bytes}. Actual rendered image
 * bytes live as individual files under <userData>/snapshots/snap-<digest>.<jpg|png|webp>, content-addressed by snapshot id.
 * This keeps the main save and its rotated backup small and makes media integrity independently verifiable. Selected
 * legacy saves with embedded data URLs keep working: they are hydrated untouched and transparently offloaded on their
 * next successful save. The renderer continues to receive ordinary in-memory Snapshots with data URLs.
 *
 * Budgets (hard engineering limits): single image <= 192,000 decoded bytes (the 256,000-char data-URL hard ceiling);
 * at most 48 referenced snapshots per saved state (journal hard limit); media directory <= 192 files / 40 MiB including
 * live save, previous backup and quarantined references. Normal candidate album limits (18 manual + 16 auto) keep far
 * below this. Unreferenced store files are collected only after a successful save, so the previous backup never loses
 * a picture it still references. Unknown files in the directory are never touched.
 */
'use strict';
const fs = require('node:fs'); const path = require('node:path'); const crypto = require('node:crypto');
const { writeFileAtomic } = require('./save-store.cjs');
const DEFAULTS = Object.freeze({ maxSnapshots: 48, maxImageChars: 256000, maxSingleBytes: 192000, maxMediaFiles: 192, maxMediaBytes: 40 * 1024 * 1024 });
const DATA_URL = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+=*)$/;
const MEDIA_NAME = /^snap-[0-9a-f]{24}\.(jpg|png|webp)$/;
const MIME = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const safeId = (id) => typeof id === 'string' && id.length >= 1 && id.length <= 120 && id !== '__proto__' && id !== 'constructor' && id !== 'prototype';
function canonicalMedia(raw) {
  if (!raw || typeof raw !== 'object' || raw.version !== 1) return null;
  if (typeof raw.file !== 'string' || !MEDIA_NAME.test(raw.file)) return null;
  if (typeof raw.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(raw.sha256)) return null;
  if (!Number.isSafeInteger(raw.bytes) || raw.bytes <= 0 || raw.bytes > DEFAULTS.maxSingleBytes) return null;
  return { version: 1, file: raw.file, sha256: raw.sha256, bytes: raw.bytes };
}
function canonicalMeta(rec) {
  const m = { id: rec.id, at: rec.at, caption: typeof rec.caption === 'string' ? rec.caption.replace(/\s+/g, ' ').trim().slice(0, 120) || 'A moment in the garden' : 'A moment in the garden', auto: rec.auto === true, favorite: rec.favorite === true };
  if (typeof rec.width === 'number' && Number.isFinite(rec.width) && rec.width > 0) m.width = Math.min(8192, Math.round(rec.width));
  if (typeof rec.height === 'number' && Number.isFinite(rec.height) && rec.height > 0) m.height = Math.min(8192, Math.round(rec.height));
  return m;
}
class SnapshotMediaStore {
  constructor(profileDir, opts = {}) {
    this.dir = path.resolve(profileDir); this.mediaDir = path.join(this.dir, 'snapshots');
    this.limits = { ...DEFAULTS, ...(opts.limits || {}) };
    this.fsync = opts.fsync !== false; this.writeMedia = opts.writeMedia || ((file, buf) => writeFileAtomic(file, buf, { fsync: this.fsync })); this.renameSync = opts.renameSync || fs.renameSync.bind(fs);
  }
  /** Stable content-addressed name derived only from the snapshot id (never from untrusted caption/text). */
  fileNameFor(id, ext) { return `snap-${sha256(Buffer.from(String(id), 'utf8')).slice(0, 24)}.${ext}`; }
  _readSidecar(media) {
    const m = canonicalMedia(media); if (!m) return null;
    try { const buf = fs.readFileSync(path.join(this.mediaDir, m.file)); if (buf.length !== m.bytes || buf.length > this.limits.maxSingleBytes || sha256(buf) !== m.sha256) return null; return { media: m, bytes: buf }; } catch { return null; }
  }
  /**
   * Strip image data URLs out of a state copy about to be saved, writing/verifying one sidecar file per snapshot.
   * Throws (without mutating renderer state) if media cannot be written or hard media storage budgets would be exceeded.
   */
  offloadForSave(state) {
    if (!state || typeof state !== 'object' || !state.journal || !Array.isArray(state.journal.snapshots)) return { state, offloaded: 0, reused: 0, dropped: 0, mediaFiles: 0 };
    const outSnaps = []; const keep = new Set(); const written = []; let offloaded = 0, reused = 0, dropped = 0;
    try {
    for (const rec of state.journal.snapshots) {
      if (!rec || typeof rec !== 'object' || !safeId(rec.id) || typeof rec.at !== 'number' || !Number.isFinite(rec.at)) { dropped++; continue; }
      let media = null; let wrote = false;
      if (typeof rec.image === 'string') {
        const m = DATA_URL.exec(rec.image);
        if (m && rec.image.length <= Math.min(this.limits.maxImageChars, DEFAULTS.maxImageChars)) {
          const mime = 'image/' + m[1]; const ext = EXT[mime]; const bytes = Buffer.from(m[2], 'base64');
          if (bytes.length > 0 && bytes.length <= Math.min(this.limits.maxSingleBytes, DEFAULTS.maxSingleBytes)) {
            const file = this.fileNameFor(rec.id, ext); const target = path.join(this.mediaDir, file); const hash = sha256(bytes);
            let existing = null; try { existing = fs.readFileSync(target); } catch { existing = null; }
            if (!existing || existing.length !== bytes.length || sha256(existing) !== hash) { fs.mkdirSync(this.mediaDir, { recursive: true }); this.writeMedia(target, bytes); written.push(target); wrote = true; offloaded++; } else reused++;
            media = { version: 1, file, sha256: hash, bytes: bytes.length };
          }
        }
      }
      if (!media && rec.media) { const existing = this._readSidecar(rec.media); if (existing) { media = existing.media; reused++; } }
      if (!media) { dropped++; continue; }
      outSnaps.push({ ...canonicalMeta(rec), media }); keep.add(media.file);
      void wrote;
    }
    if (outSnaps.length > Math.min(this.limits.maxSnapshots, DEFAULTS.maxSnapshots)) throw new Error('snapshot media budget exceeded: too many snapshots');
    this._enforceBudget(keep);
    return { state: { ...state, journal: { ...state.journal, snapshots: outSnaps } }, offloaded, reused, dropped, mediaFiles: outSnaps.length };
    } catch (err) {
      // A refused save must not leave its freshly written media behind as accumulating orphans. Existing sidecars that
      // were merely reused are never in `written` and are untouched; the main save has not been committed here.
      for (const file of written.reverse()) { try { fs.rmSync(file, { force: true }); } catch {} }
      throw err;
    }
  }
  /** Rehydrate sidecar references into ordinary data-URL SnapshotRecords. Missing/corrupt sidecars are skipped with IDs reported; text memories are never touched. */
  hydrateSave(state) {
    if (!state || typeof state !== 'object' || !state.journal || !Array.isArray(state.journal.snapshots)) return { state, hydrated: 0, embedded: 0, missing: [] };
    const outSnaps = []; const missing = []; let hydrated = 0, embedded = 0;
    for (const rec of state.journal.snapshots) {
      if (!rec || typeof rec !== 'object') { missing.push('invalid'); continue; }
      if (typeof rec.image === 'string') { outSnaps.push(rec); embedded++; continue; } // legacy save: still embedded untouched until next save
      const got = this._readSidecar(rec.media);
      if (!got) { missing.push(typeof rec.id === 'string' ? rec.id.slice(0, 120) : 'invalid'); continue; }
      const ext = got.media.file.slice(-3) === 'jpg' ? 'jpg' : got.media.file.slice(-4); const url = `data:${MIME[ext]};base64,${got.bytes.toString('base64')}`;
      if (url.length > this.limits.maxImageChars) { missing.push(rec.id.slice(0, 120)); continue; }
      outSnaps.push({ ...rec, image: url }); hydrated++;
    }
    return { state: { ...state, journal: { ...state.journal, snapshots: outSnaps } }, hydrated, embedded, missing };
  }
  _diskFiles() { try { return fs.readdirSync(this.mediaDir).filter((n) => MEDIA_NAME.test(n)); } catch (err) { if (err && err.code === 'ENOENT') return []; throw err; } }
  /**
   * Every media filename still referenced by any save*.json in the profile (live, previous backup, quarantined evidence).
   * Returns null when completeness cannot be proven: profile listing failure, an unreadable save, damaged JSON or a
   * malformed media reference. Callers must then fail closed — never treat the unknown reference set as empty.
   */
  _referencedOnDisk() {
    // Inspect the live primary, legacy backup, quarantine copies AND every bounded backup-vault file. A current
    // envelope keeps the journal inside payload.journal; legacy raw saves keep it at journal. Missing/unreadable
    // files in the backup vault are ignored (they are not live references); a live/quarantine/backup JSON that IS
    // readable but damaged or malformed makes GC fail closed (return null) so no possibly-referenced image is lost.
    const refs = new Set(); const files = [];
    const collect = (dir, rel, onlySavePrefix) => {
      let entries = [];
      try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (err) { if (err && err.code === 'ENOENT') return; throw err; }
      for (const e of entries) {
        const abs = path.join(dir, e.name);
        const r = rel ? `${rel}/${e.name}` : e.name;
        if (e.isDirectory()) { if (!rel && e.name === 'backups') collect(abs, e.name, false); else if (rel === 'backups') collect(abs, r, false); }
        else if (e.isFile() && e.name.endsWith('.json') && (onlySavePrefix ? /^save.*\.json$/.test(e.name) : /^[A-Za-z0-9._-]+\.json$/.test(e.name))) files.push({ abs, rel: r });
      }
    };
    try { collect(this.dir, '', true); } catch { return null; }
    files.sort((a, b) => a.rel.localeCompare(b.rel));
    for (const f of files) {
      let raw = null;
      try { raw = JSON.parse(fs.readFileSync(f.abs, 'utf8')); } catch {
        if (f.rel.startsWith('backups/')) continue; // unreadable backup copy cannot be a live reference; never let it block GC forever
        return null; // unreadable OR damaged primary/legacy backup/quarantine: unknown references
      }
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) { if (f.rel.startsWith('backups/')) continue; return null; }
      let state = raw;
      if (raw.format === 'dioramates.save' || (typeof raw.saveSchemaVersion === 'number' && 'payload' in raw)) {
        if (!raw.payload || typeof raw.payload !== 'object' || Array.isArray(raw.payload)) return null;
        state = raw.payload;
      }
      const snaps = state.journal && Array.isArray(state.journal.snapshots) ? state.journal.snapshots : [];
      for (const s of snaps) {
        if (!s || typeof s !== 'object' || s.media === undefined) continue;
        const m = canonicalMedia(s.media); if (!m) return null; // malformed reference: cannot prove which generated file is meant
        refs.add(m.file);
      }
    }
    return refs;
  }
  stats() { let files = 0, bytes = 0; for (const n of this._diskFiles()) { try { const st = fs.statSync(path.join(this.mediaDir, n)); if (st.isFile()) { files++; bytes += st.size; } } catch {} } return { files, bytes }; }
  /** Enforce hard directory budgets before committing a save. Only unreferenced orphan store files may be removed. */
  _enforceBudget(keep = new Set()) {
    const refs = this._referencedOnDisk();
    const list = []; for (const n of this._diskFiles()) { try { const st = fs.statSync(path.join(this.mediaDir, n)); if (st.isFile()) list.push({ name: n, bytes: st.size, mtime: st.mtimeMs }); } catch {} }
    let totalFiles = list.length, totalBytes = list.reduce((s, f) => s + f.bytes, 0);
    if (!refs) {
      // Unknown references: delete nothing. Report the real total so an over-budget save fails explicitly; the offload
      // rollback removes only files written by this refused attempt.
      if (totalFiles > this.limits.maxMediaFiles || totalBytes > this.limits.maxMediaBytes) throw new Error(`snapshot media storage budget exceeded (${totalFiles} files, ${totalBytes} bytes; limits ${this.limits.maxMediaFiles} files / ${this.limits.maxMediaBytes} bytes; saved-state references unreadable, no files removed)`);
      return;
    }
    for (const n of keep) if (MEDIA_NAME.test(n)) refs.add(n);
    if (totalFiles > this.limits.maxMediaFiles || totalBytes > this.limits.maxMediaBytes) {
      for (const f of list.filter((f) => !refs.has(f.name)).sort((a, b) => a.mtime - b.mtime)) { if (totalFiles <= this.limits.maxMediaFiles && totalBytes <= this.limits.maxMediaBytes) break; try { fs.rmSync(path.join(this.mediaDir, f.name), { force: true }); totalFiles--; totalBytes -= f.bytes; } catch {} }
      if (totalFiles > this.limits.maxMediaFiles || totalBytes > this.limits.maxMediaBytes) throw new Error(`snapshot media storage budget exceeded (${totalFiles} files, ${totalBytes} bytes; limits ${this.limits.maxMediaFiles} files / ${this.limits.maxMediaBytes} bytes)`);
    }
  }
  /** After a successful save: delete orphan store files no longer referenced by live, backup or quarantine saves. */
  collectOrphans() {
    // If even one save reference source cannot be enumerated/read/parsed, abort before deleting anything: an unknown
    // reference set is not an empty set. This intentionally keeps orphans while damaged/quarantined evidence is unresolved.
    const refs = this._referencedOnDisk(); if (!refs) return { removed: 0, referenced: null, aborted: true, stats: this.stats() };
    let removed = 0;
    for (const n of this._diskFiles()) { if (refs.has(n)) continue; try { fs.rmSync(path.join(this.mediaDir, n), { force: true }); removed++; } catch {} }
    return { removed, referenced: refs.size, aborted: false, stats: this.stats() };
  }
}
module.exports = { SnapshotMediaStore, SNAPSHOT_MEDIA_DEFAULTS: DEFAULTS, canonicalMedia };
