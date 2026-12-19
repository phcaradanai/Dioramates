import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { UpdateService, compareSemver, isValidSemver, selectRelease, selectNotes, safeFeedUrl, downloadInstallerFile } = require('../electron/update-service.cjs') as any;

const dirs: string[] = [];
const servers: http.Server[] = [];
function tmpDir() { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-update-')); dirs.push(d); return d; }
afterEach(async () => {
  for (const s of servers.splice(0)) await new Promise<void>((r) => s.close(() => r()));
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});
const sha = (b: Buffer) => crypto.createHash('sha256').update(b).digest('hex');

async function serve(routes: Record<string, { body: Buffer; status?: number; headers?: Record<string, string> }>) {
  const server = http.createServer((req, res) => {
    const route = routes[req.url ?? ''];
    if (!route) { res.writeHead(404); res.end('missing'); return; }
    res.writeHead(route.status ?? 200, { 'content-length': String(route.body.length), ...(route.headers ?? {}) });
    res.end(route.body);
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const port = (server.address() as any).port;
  return `http://127.0.0.1:${port}`;
}

describe('semantic version ordering and feed configuration', () => {
  it('orders release versions, prereleases and build metadata by SemVer precedence', () => {
    expect(compareSemver('0.2.0', '0.1.0')).toBe(1);
    expect(compareSemver('0.2.0', '0.2.0')).toBe(0);
    expect(compareSemver('0.2.0', '0.10.0')).toBe(-1);
    expect(compareSemver('1.0.0', '1.0.0-rc.1')).toBe(1);
    expect(compareSemver('0.2.0-beta.2', '0.2.0-beta.10')).toBe(-1);
    expect(compareSemver('0.2.0-alpha', '0.2.0-beta')).toBe(-1);
    expect(compareSemver('0.2.0+abc', '0.2.0+xyz')).toBe(0);
    expect(isValidSemver('0.2.0')).toBe(true);
    expect(isValidSemver('0.1.0-mvp2')).toBe(true);
    expect(isValidSemver('1.2')).toBe(false);
    expect(() => compareSemver('bad', '0.2.0')).toThrow();
  });

  it('requires an explicit HTTPS feed (loopback HTTP only for QA) and never invents an endpoint', () => {
    expect(safeFeedUrl('')).toEqual({ ok: false, reason: 'unconfigured' });
    expect(safeFeedUrl('http://example.com/feed.json').ok).toBe(false);
    expect(safeFeedUrl('http://127.0.0.1:9999/feed.json').ok).toBe(true);
    expect(safeFeedUrl('https://releases.example.org/dioramates/feed.json').ok).toBe(true);
    const off = new UpdateService({ currentVersion: '0.2.0', feedUrl: '', updatesDir: tmpDir() });
    expect(off.getStatus()).toMatchObject({ state: 'unconfigured', currentVersion: '0.2.0' });
    expect(off.getStatus().latestVersion).toBeUndefined();
  });

  it('selects the newest compatible release within the manifest size/shape limits', () => {
    const base = { schemaVersion: 1, channel: 'stable', releases: [] as any[] };
    const inst = { url: 'https://releases.example.org/Dioramates-Setup-0.3.0-x64.exe', sha256: 'a'.repeat(64), size: 1024 };
    const picked = selectRelease({ ...base, releases: [{ version: '0.2.0', installer: inst }, { version: '0.3.0', notes: { 'en-US': 'New!', 'th-TH': 'ใหม่!' }, installer: inst }, { version: '0.2.5', installer: inst, channel: 'beta' }] }, { channel: 'stable', locale: 'th-TH' });
    expect(picked.ok).toBe(true);
    expect(picked.release.version).toBe('0.3.0');
    expect(picked.release.notes).toBe('ใหม่!');
    expect(selectNotes({ 'en-US': 'hello' }, 'th-TH')).toBe('hello');
    expect(selectNotes('plain', 'en-US')).toBe('plain');
    expect(selectRelease({ ...base, releases: [{ version: '0.3.0', installer: { ...inst, sha256: 'nope' } }] }, {}).ok).toBe(false);
    expect(selectRelease({ ...base, releases: [{ version: 'not-semver', installer: inst }] }, {}).ok).toBe(false);
    expect(selectRelease({ ...base, releases: [{ version: '0.3.0', installer: { ...inst, url: 'http://example.com/x.exe' } }] }, {}).ok).toBe(false);
    expect(selectRelease({ ...base, releases: [] }, {}).ok).toBe(false);
    expect(selectRelease({ schemaVersion: 2, releases: [{ version: '0.3.0', installer: inst }] }, {}).ok).toBe(false);
  });
});

describe('UpdateService check and download/verify flow', () => {
  it('reports up-to-date and available states from a real local loopback feed without fabricating releases', async () => {
    const feed = { schemaVersion: 1, releases: [{ version: '0.3.0', notes: 'Safer backups', publishedAt: '2026-12-18T00:00:00Z', installer: { url: 'https://releases.example.org/Dioramates-Setup-0.3.0-x64.exe', sha256: 'b'.repeat(64), size: 12345 } }] };
    const origin = await serve({ '/feed.json': { body: Buffer.from(JSON.stringify(feed)) } });
    const svc = new UpdateService({ currentVersion: '0.2.0', feedUrl: `${origin}/feed.json`, updatesDir: tmpDir() });
    const statuses: any[] = [];
    svc.on((s: any) => statuses.push(s));
    const avail = await svc.check();
    expect(avail).toMatchObject({ state: 'available', currentVersion: '0.2.0', latestVersion: '0.3.0', releaseNotes: 'Safer backups' });
    expect(statuses.map((s) => s.state)).toContain('checking');
    const same = new UpdateService({ currentVersion: '0.3.0', feedUrl: `${origin}/feed.json`, updatesDir: tmpDir() });
    expect(await same.check()).toMatchObject({ state: 'up-to-date', currentVersion: '0.3.0', latestVersion: '0.3.0' });
    expect(same.getStatus().state).toBe('up-to-date');
  });

  it('downloads through a .part file with progress, verifies SHA-256/size and only then reports ready-to-install', async () => {
    const payload = crypto.randomBytes(96 * 1024);
    const origin = await serve({ '/installer.exe': { body: payload } });
    const feed = { schemaVersion: 1, releases: [{ version: '0.3.0', notes: 'Notes', installer: { url: `${origin}/installer.exe`, sha256: sha(payload), size: payload.length } }] };
    const routes = { '/feed.json': { body: Buffer.from(JSON.stringify(feed)) } };
    // Add the feed route on the same server by using a second route table is not possible after start; serve both via one server:
    const server = http.createServer((req, res) => { if (req.url === '/feed.json') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(feed)); } else if (req.url === '/installer.exe') { res.writeHead(200, { 'content-length': String(payload.length) }); res.end(payload); } else { res.writeHead(404); res.end(); } });
    servers.push(server);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    const origin2 = `http://127.0.0.1:${(server.address() as any).port}`;
    const svc = new UpdateService({ currentVersion: '0.2.0', feedUrl: `${origin2}/feed.json`, updatesDir: tmpDir() });
    svc.feedUrlRaw = `${origin2}/feed.json`;
    svc._release = null;
    // Replace URL host in the manifest for this server.
    svc.request = async () => JSON.parse(JSON.stringify(feed).replaceAll(origin, origin2));
    const avail = await svc.check();
    expect(avail.state).toBe('available');
    const events: any[] = [];
    svc.on((s: any) => { if (s.state === 'downloading') events.push(s.progress); });
    const res = await svc.prepareInstall();
    expect(res.ok).toBe(true);
    expect(fs.readFileSync(res.file)).toEqual(payload);
    expect(svc.getStatus()).toMatchObject({ state: 'ready-to-install', progress: 100 });
    expect(events[0]).toBe(0);
    expect(events.at(-1)).toBe(100);
    const again = await svc.prepareInstall();
    expect(again.ok).toBe(true);
    expect(fs.existsSync(`${res.file}.part`)).toBe(false);
    void routes;
  });

  it('rejects a checksum mismatch, oversized body and non-200 download, deleting partial files', async () => {
    const payload = Buffer.from('this is not the installer');
    const origin = await serve({ '/bad.exe': { body: payload }, '/missing.exe': { body: Buffer.from('x'), status: 404 } });
    const dir = tmpDir();
    await expect(downloadInstallerFile({ url: `${origin}/bad.exe`, file: path.join(dir, 'Setup.exe'), sha256: 'c'.repeat(64), size: payload.length, maxBytes: 1024 * 1024 })).rejects.toThrow('checksum-mismatch');
    expect(fs.existsSync(path.join(dir, 'Setup.exe'))).toBe(false);
    expect(fs.existsSync(path.join(dir, 'Setup.exe.part'))).toBe(false);
    await expect(downloadInstallerFile({ url: `${origin}/bad.exe`, file: path.join(dir, 'Setup.exe'), sha256: sha(payload), size: 5, maxBytes: 1024 * 1024 })).rejects.toThrow('installer-size-mismatch');
    await expect(downloadInstallerFile({ url: `${origin}/missing.exe`, file: path.join(dir, 'Setup.exe'), sha256: sha(payload), size: 1, maxBytes: 1024 * 1024 })).rejects.toThrow('http-404');
    expect(fs.existsSync(path.join(dir, 'Setup.exe'))).toBe(false);
  });

  it('maps failed checks to a bounded friendly error state without throwing or leaking raw content', async () => {
    const origin = await serve({ '/feed.json': { body: Buffer.from(JSON.stringify({ schemaVersion: 1, releases: [{ version: '0.3.0', installer: { url: 'https://releases.example.org/x.exe', sha256: 'd'.repeat(64), size: 10 } }] })) } });
    const svc = new UpdateService({ currentVersion: '0.2.0', feedUrl: `${origin}/feed.json`, updatesDir: tmpDir(), request: async () => { throw new Error('network-error'); } });
    const res = await svc.check();
    expect(res.state).toBe('error');
    expect(res.error).toBe('network-error');
    expect(await svc.prepareInstall()).toEqual({ ok: false, error: 'no-update-available' });
    const insecure = new UpdateService({ currentVersion: '0.2.0', feedUrl: 'http://example.com/feed.json' });
    expect(insecure.getStatus().state).toBe('error');
    expect((await insecure.check()).error).toBe('insecure-feed-url');
  });
});
