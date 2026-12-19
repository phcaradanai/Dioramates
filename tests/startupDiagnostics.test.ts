import { describe, it, expect, afterEach } from 'vitest';
import { createRequire } from 'node:module';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const require = createRequire(import.meta.url);
const { createStartupLog, errorSummary } = require('../electron/startup-log.cjs');
const { normalizeWindowBounds } = require('../electron/window-bounds.cjs');
const dirs: string[] = [];
function tempDir() { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-startup-log-')); dirs.push(d); return d; }
afterEach(() => { for (const d of dirs.splice(0)) { try { fs.rmSync(d, { recursive: true, force: true }); } catch {} } });
const limits = { minWidth: 260, minHeight: 240, maxWidth: 1400, maxHeight: 1200 };
const primary = [{ workArea: { x: 0, y: 0, width: 1920, height: 1152 } }];
const fallback = { x: 1442, y: 704, width: 460, height: 430 };
describe('startup diagnostics log', () => {
  it('writes version/lifecycle metadata under <profile>/logs and reports its path', () => {
    const dir = tempDir(); const log = createStartupLog({ dir: path.join(dir, 'logs') });
    log.info('boot', 'shell starting', { version: '0.1.0-mvp2', electron: '45.7.0', packaged: true });
    expect(log.available).toBe(true); expect(log.path).toBe(path.join(dir, 'logs', 'startup.log'));
    const text = fs.readFileSync(log.path!, 'utf8'); expect(text).toContain('INFO boot shell starting'); expect(text).toContain('"version":"0.1.0-mvp2"'); expect(text).toContain('"electron":"45.7.0"');
  });
  it('filters secret/save/creature metadata, strips control characters and bounds message length', () => {
    const dir = tempDir(); const log = createStartupLog({ dir });
    log.warn('profile', 'line one\r\nline two\u0007 ' + 'x'.repeat(800), { token: 'abc', password: 'p', saveData: 'secret-save', creatureName: 'Pip', bounds: { x: 1, y: 2 }, reason: 'off-screen', count: 3, ok: true });
    const text = fs.readFileSync(log.path!, 'utf8');
    expect(text).not.toContain('abc'); expect(text).not.toContain('secret-save'); expect(text).not.toContain('Pip'); expect(text).not.toContain('"token"'); expect(text).not.toContain('"saveData"'); expect(text).not.toContain('\u0007');
    const lines = text.trimEnd().split('\n'); expect(lines).toHaveLength(1); expect(lines[0]).toContain('WARN profile line one line two'); expect(lines[0]).toContain('"bounds":"{\\"x\\":1,\\"y\\":2}"'); expect(lines[0]).toContain('"reason":"off-screen"'); expect(lines[0]).toContain('"count":3'); expect(lines[0]).toContain('"ok":true'); expect(lines[0].length).toBeLessThan(900);
  });
  it('rotates a bounded set of files and keeps newest entries', () => {
    const dir = tempDir(); const log = createStartupLog({ dir, maxBytes: 520, keep: 2 });
    for (let i = 0; i < 40; i++) log.info('tick', `entry-${i} ` + 'z'.repeat(24));
    const files = fs.readdirSync(dir).filter((n) => n.startsWith('startup')).sort();
    expect(files).toEqual(['startup.1.log', 'startup.2.log', 'startup.log']);
    for (const f of files) expect(fs.statSync(path.join(dir, f)).size).toBeLessThanOrEqual(520);
    expect(fs.readFileSync(log.path!, 'utf8')).toContain('entry-39');
    const all = files.map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join(''); expect(all).not.toContain(' entry-0 ');
  });
  it('is inert and never throws when no log directory is usable', () => {
    expect(() => createStartupLog({}).info('boot', 'x', { a: 1 })).not.toThrow(); const none = createStartupLog({}); expect(none.path).toBeNull(); expect(none.available).toBe(false);
    const dir = tempDir(); const bogus = path.join(dir, 'not-a-dir'); fs.writeFileSync(bogus, 'file'); const log = createStartupLog({ dir: bogus }); expect(() => log.fatal('fatal', new Error('boom'))).not.toThrow(); expect(log.path).toBeNull();
  });
  it('formats errors as single-line bounded summaries including stack context', () => {
    const text = errorSummary(new TypeError('bad config')); expect(text).toContain('bad config'); expect(text).not.toMatch(/[\r\n]/); expect(text.length).toBeLessThanOrEqual(1600);
  });
});
describe('window bounds recovery', () => {
  it('keeps valid on-display bounds exactly', () => { const r = normalizeWindowBounds({ x: 1442, y: 704, width: 460, height: 430 }, primary, limits, fallback); expect(r).toEqual({ bounds: { x: 1442, y: 704, width: 460, height: 430 }, recovered: false, reason: null }); });
  it('falls back for missing or non-finite saved bounds', () => { expect(normalizeWindowBounds(undefined, primary, limits, fallback)).toMatchObject({ recovered: true, reason: 'missing', bounds: fallback }); expect(normalizeWindowBounds({ x: NaN, y: 4, width: 400, height: 300 }, primary, limits, fallback)).toMatchObject({ recovered: true, reason: 'invalid', bounds: fallback }); expect(normalizeWindowBounds({ x: 4, y: 4, width: -1, height: 300 }, primary, limits, fallback)).toMatchObject({ recovered: true, reason: 'invalid' }); });
  it('recovers a fully off-screen position onto a visible fallback', () => { const r = normalizeWindowBounds({ x: 5000, y: 4000, width: 460, height: 430 }, primary, limits, fallback); expect(r.recovered).toBe(true); expect(r.bounds).toEqual(fallback); expect(r.bounds.x).toBeGreaterThanOrEqual(0); expect(r.bounds.x + r.bounds.width).toBeLessThanOrEqual(1920); });
  it('clamps a partly off-screen window fully into its display', () => { const r = normalizeWindowBounds({ x: 1900, y: 1140, width: 460, height: 430 }, primary, limits, fallback); expect(r).toEqual({ bounds: { x: 1460, y: 722, width: 460, height: 430 }, recovered: true, reason: 'partly-off-screen' }); });
  it('discards positions from a disconnected secondary display', () => { const r = normalizeWindowBounds({ x: 2300, y: 100, width: 460, height: 430 }, primary, limits, fallback); expect(r.recovered).toBe(true); expect(r.bounds).toEqual(fallback); });
  it('preserves a valid position on a connected left-hand display with negative coordinates', () => { const displays = [...primary, { workArea: { x: -1920, y: 0, width: 1920, height: 1152 } }]; const r = normalizeWindowBounds({ x: -1000, y: 100, width: 640, height: 600 }, displays, limits, fallback); expect(r.recovered).toBe(false); expect(r.bounds).toEqual({ x: -1000, y: 100, width: 640, height: 600 }); });
  it('clamps saved size to configured min/max limits', () => { const small = normalizeWindowBounds({ x: 100, y: 100, width: 20, height: 20 }, primary, limits, fallback); expect(small.bounds).toEqual({ x: 100, y: 100, width: 260, height: 240 }); expect(small.reason).toBe('resized'); const huge = normalizeWindowBounds({ x: 100, y: 100, width: 9999, height: 9999 }, primary, limits, fallback); expect(huge.bounds).toEqual({ x: 100, y: 0, width: 1400, height: 1200 }); });
});
