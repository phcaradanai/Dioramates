import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { SECTION_BIBLE, SECTION_KEYS } from '../src/core/content.ts';
import { BLOCKS, CHAPTERS, syncBible } from '../tools/bible-gen.ts';
import { DIRS } from '../tools/content-io.ts';
import { fresh, loadContent } from './helpers.ts';

/**
 * The Bible is half prose (hand-written) and half tables generated from content/ between marker comments.
 * Everything here that writes does so in a throw-away COPY of bible/ under the OS temp directory.
 */
const made: string[] = [];
afterAll(() => {
  for (const dir of made) if (path.basename(dir).startsWith('pb-bible-') && dir.startsWith(os.tmpdir())) fs.rmSync(dir, { recursive: true, force: true });
});

function copyOfBible(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-bible-'));
  made.push(dir);
  fs.cpSync(DIRS.bible, dir, { recursive: true });
  return dir;
}
const read = (dir: string, file: string) => fs.readFileSync(path.join(dir, file), 'utf8');
const write = (dir: string, file: string, text: string) => fs.writeFileSync(path.join(dir, file), text);

const WIND = '07-lighting-camera-environment.md';
const TILES = '04-tiles-objects.md';

describe('the real Bible', () => {
  it('is in sync with the content: no stale block, no marker problem', () => {
    const r = syncBible({ check: true });
    expect(r.problems).toEqual([]);
    expect(r.stale).toEqual([]);
    expect(r.written).toEqual([]);
    expect(r.blocks).toBe(BLOCKS.length);
    expect(r.chapters).toBe(CHAPTERS.length);
  });

  it('has a chapter on disk for every section, and every chapter is registered', () => {
    const registered = new Set(CHAPTERS.map((c) => c.file));
    for (const key of SECTION_KEYS) {
      expect(registered.has(SECTION_BIBLE[key]), `${key} -> ${SECTION_BIBLE[key]}`).toBe(true);
      expect(fs.existsSync(path.join(DIRS.bible, SECTION_BIBLE[key]))).toBe(true);
    }
    for (const ch of CHAPTERS) expect(fs.existsSync(path.join(DIRS.bible, ch.file)), ch.file).toBe(true);
  });

  it('registers each generated block once, in a registered chapter', () => {
    expect(new Set(BLOCKS.map((b) => b.id)).size).toBe(BLOCKS.length);
    const registered = new Set(CHAPTERS.map((c) => c.file));
    for (const b of BLOCKS) expect(registered.has(b.file), `${b.id} -> ${b.file}`).toBe(true);
  });

  it('generates text that is deterministic and carries no timestamps or machine paths', () => {
    const c = loadContent();
    for (const b of BLOCKS) {
      const text = b.build(c);
      expect(b.build(c), b.id).toBe(text);
      expect(text, `${b.id} has no absolute path`).not.toMatch(/[A-Za-z]:\\|\/Users\/|\/home\//);
      expect(text, `${b.id} has no timestamp`).not.toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:/);
      expect(text, `${b.id} is not empty`).not.toBe('');
    }
  });

  it('keeps ADR files discoverable: every NNNN-*.md appears in the generated index', () => {
    const adrs = fs.readdirSync(path.join(DIRS.bible, 'decisions')).filter((f) => /^\d{4}-.+\.md$/.test(f));
    expect(adrs.length).toBeGreaterThanOrEqual(12);
    const index = read(DIRS.bible, 'decisions/README.md');
    for (const f of adrs) {
      expect(index, f).toContain(`(${f})`);
      const text = read(path.join(DIRS.bible, 'decisions'), f);
      expect(text, `${f} title`).toMatch(/^# ADR \d{4}: .+/m);
      expect(text, `${f} status`).toMatch(/^Status: .+/m);
    }
  });
});

describe('regenerating from content', () => {
  it('rewrites exactly the blocks a content change touches, and only when asked to write', () => {
    const dir = copyOfBible();
    const c = fresh();
    c.environment.wind.strength = 0.9;
    const before = read(dir, WIND);

    const checked = syncBible({ check: true, dir, content: c });
    expect(checked.problems).toEqual([]);
    expect(checked.stale).toContain(`${WIND}#wind-grass-shadows`);
    expect(checked.written).toEqual([]);
    expect(read(dir, WIND), 'check mode must not write').toBe(before);

    const written = syncBible({ check: false, dir, content: c });
    expect(written.written).toContain(WIND);
    expect(read(dir, WIND)).toContain('| `wind.strength` | 0.9 |');
    expect(read(dir, WIND)).not.toBe(before);
  });

  it('leaves the prose around a block untouched', () => {
    const dir = copyOfBible();
    const c = fresh();
    c.environment.wind.strength = 0.9;
    const prose = (t: string) => t.replace(/<!-- bible:begin ([a-z0-9-]+) -->[\s\S]*?<!-- bible:end \1 -->/g, '<block $1>');
    const before = prose(read(dir, WIND));
    syncBible({ check: false, dir, content: c });
    expect(prose(read(dir, WIND))).toBe(before);
  });

  it('is idempotent: a second run finds nothing to do', () => {
    const dir = copyOfBible();
    const c = fresh();
    c.environment.wind.strength = 0.9;
    syncBible({ check: false, dir, content: c });
    const again = syncBible({ check: false, dir, content: c });
    expect(again).toMatchObject({ problems: [], stale: [], written: [] });
  });

  it('puts the original text back when the content change is undone', () => {
    const dir = copyOfBible();
    const original = read(dir, WIND);
    const c = fresh();
    c.environment.wind.strength = 0.9;
    syncBible({ check: false, dir, content: c });
    syncBible({ check: false, dir, content: loadContent() });
    expect(read(dir, WIND)).toBe(original);
  });

  it('does not mistake Windows line endings for a content change', () => {
    const dir = copyOfBible();
    for (const ch of CHAPTERS) write(dir, ch.file, read(dir, ch.file).replace(/\r?\n/g, '\r\n'));
    expect(syncBible({ check: true, dir })).toMatchObject({ problems: [], stale: [] });
  });

  it('survives a "$" in generated text (it is not a regex replacement pattern)', () => {
    const dir = copyOfBible();
    const c = fresh();
    c.environment.wind.strength = 0.9;
    const label = c.environment.camera.presets[c.environment.camera.default].label;
    c.environment.camera.presets[c.environment.camera.default].label = `${label} $1 $& $$`;
    syncBible({ check: false, dir, content: c });
    expect(read(dir, WIND)).toContain(`${label} $1 $& $$`);
  });
});

describe('strictness', () => {
  const problems = (dir: string) => syncBible({ check: true, dir }).problems.join('\n');

  it('reports a missing chapter', () => {
    const dir = copyOfBible();
    fs.rmSync(path.join(dir, '10-performance-production-standards.md'));
    expect(problems(dir)).toMatch(/missing chapter bible\/10-performance-production-standards\.md/);
  });

  it('reports a block whose marker was deleted', () => {
    const dir = copyOfBible();
    write(dir, TILES, read(dir, TILES).replace('<!-- bible:begin tile-standard -->', ''));
    const p = problems(dir);
    expect(p).toMatch(/missing the marker for "tile-standard"/);
    expect(p).toMatch(/end of "tile-standard" without a matching begin/);
  });

  it('reports a block that is never closed', () => {
    const dir = copyOfBible();
    write(dir, TILES, read(dir, TILES).replace('<!-- bible:end surfaces -->', ''));
    expect(problems(dir)).toMatch(/surfaces/);
  });

  it('reports a block the generator does not know', () => {
    const dir = copyOfBible();
    write(dir, TILES, read(dir, TILES) + '\n<!-- bible:begin bogus -->\n<!-- bible:end bogus -->\n');
    expect(problems(dir)).toMatch(/unknown generated block "bogus"/);
  });

  it('reports a block that appears twice', () => {
    const dir = copyOfBible();
    write(dir, TILES, read(dir, TILES) + '\n<!-- bible:begin tile-standard -->\n<!-- bible:end tile-standard -->\n');
    expect(problems(dir)).toMatch(/"tile-standard" appears 2 times/);
  });

  it('writes nothing at all when there is a problem', () => {
    const dir = copyOfBible();
    write(dir, TILES, read(dir, TILES) + '\n<!-- bible:begin bogus -->\n<!-- bible:end bogus -->\n');
    const c = fresh();
    c.environment.wind.strength = 0.9;
    const before = CHAPTERS.map((ch) => read(dir, ch.file));
    const r = syncBible({ check: false, dir, content: c });
    expect(r.problems.length).toBeGreaterThan(0);
    expect(r.written).toEqual([]);
    expect(CHAPTERS.map((ch) => read(dir, ch.file))).toEqual(before);
  });
});
