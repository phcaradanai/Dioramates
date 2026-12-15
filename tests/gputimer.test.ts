/**
 * GpuTimer (src/render/gpuTimer.ts): the timer-query bookkeeping, against a fake WebGL2 context.
 * What matters: results are read a few frames late and never block, a "disjoint" frame gives no sample, the number of
 * queries in flight is capped, a driver without the extension makes every call a no-op, and it is off until enabled.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GpuTimer } from '../src/render/gpuTimer.ts';

const EXT = { TIME_ELAPSED_EXT: 0x88bf, GPU_DISJOINT_EXT: 0x8fbb };

let Base: new () => object;
const g = globalThis as unknown as { WebGL2RenderingContext?: unknown };
const had = 'WebGL2RenderingContext' in g;
beforeAll(() => {
  // the constructor tests `gl instanceof WebGL2RenderingContext`, which does not exist in Node
  if (!had) g.WebGL2RenderingContext = class {};
  Base = g.WebGL2RenderingContext as new () => object;
});
afterAll(() => {
  if (!had) delete g.WebGL2RenderingContext;
});

interface FakeQuery { id: number; done: boolean; ns: number }

function fakeGl(opts: { ext?: boolean } = {}) {
  class Fake extends Base {
    QUERY_RESULT_AVAILABLE = 0x8867;
    QUERY_RESULT = 0x8866;
    disjoint = false;
    created = 0;
    deleted = 0;
    active: FakeQuery | null = null;
    /** submitted to the GPU and not yet finished, oldest first: a GPU finishes its work in submission order */
    submitted: FakeQuery[] = [];
    getExtension(name: string) {
      return opts.ext === false || name !== 'EXT_disjoint_timer_query_webgl2' ? null : EXT;
    }
    createQuery(): FakeQuery {
      return { id: ++this.created, done: false, ns: 0 };
    }
    deleteQuery() { this.deleted++; }
    beginQuery(_t: number, q: FakeQuery) {
      if (this.active) throw new Error('queries cannot nest');
      q.done = false; // a query that is begun again has no result yet
      this.active = q;
    }
    endQuery() {
      if (this.active) this.submitted.push(this.active);
      this.active = null;
    }
    getParameter(p: number) {
      if (p !== EXT.GPU_DISJOINT_EXT) return 0;
      const d = this.disjoint;
      this.disjoint = false; // reading it clears it, like the real flag
      return d;
    }
    getQueryParameter(q: FakeQuery, what: number) {
      return what === this.QUERY_RESULT_AVAILABLE ? q.done : q.ns;
    }
    /** the GPU finishes the oldest query it was given */
    finish(ns: number) {
      const q = this.submitted.shift();
      if (q) { q.done = true; q.ns = ns; }
    }
  }
  return new Fake();
}

const frame = (t: GpuTimer) => { t.begin(); t.end(); };

describe('GpuTimer', () => {
  it('is a no-op without the extension and never reports a number', () => {
    const gl = fakeGl({ ext: false });
    const t = new GpuTimer(gl as unknown as WebGL2RenderingContext);
    expect(t.supported).toBe(false);
    t.enable(true);
    frame(t);
    expect(gl.created).toBe(0);
    expect(Number.isNaN(t.lastMs)).toBe(true);
  });

  it('does nothing until it is enabled', () => {
    const gl = fakeGl();
    const t = new GpuTimer(gl as unknown as WebGL2RenderingContext);
    expect(t.supported).toBe(true);
    frame(t);
    expect(gl.created).toBe(0);
    t.enable(true);
    frame(t);
    expect(gl.created).toBe(1);
  });

  it('reads a finished query on a later frame, converts ns to ms, and recycles the query object', () => {
    const gl = fakeGl();
    const t = new GpuTimer(gl as unknown as WebGL2RenderingContext);
    t.enable(true);
    frame(t);
    expect(Number.isNaN(t.lastMs)).toBe(true); // the GPU has not finished it yet: no blocking, no number
    gl.finish(3_500_000);
    frame(t);
    expect(t.lastMs).toBeCloseTo(3.5, 6);
    gl.finish(2_500_000);
    frame(t);
    expect(gl.created).toBe(2); // the first query came back to the pool, the third frame reused it
    const d = t.drain();
    expect(d.samples).toBe(2);
    expect(d.meanMs).toBeCloseTo(3.0, 6);
    expect(d.maxMs).toBeCloseTo(3.5, 6);
    expect(t.drain().samples).toBe(0); // draining starts a new window
  });

  it('gives no sample for a frame the driver marks disjoint', () => {
    const gl = fakeGl();
    const t = new GpuTimer(gl as unknown as WebGL2RenderingContext);
    t.enable(true);
    frame(t);
    gl.finish(9_000_000);
    gl.disjoint = true;
    frame(t);
    expect(t.drain().samples).toBe(0);
    frame(t);
    gl.finish(1_000_000);
    frame(t);
    expect(t.drain().samples).toBe(1);
  });

  it('caps the number of queries in flight when the GPU is far behind', () => {
    const gl = fakeGl();
    const t = new GpuTimer(gl as unknown as WebGL2RenderingContext);
    t.enable(true);
    for (let i = 0; i < 40; i++) frame(t);
    expect(gl.created).toBeLessThanOrEqual(6);
  });

  it('turning it off abandons what is in flight and forgets the last value', () => {
    const gl = fakeGl();
    const t = new GpuTimer(gl as unknown as WebGL2RenderingContext);
    t.enable(true);
    frame(t);
    gl.finish(1_000_000);
    frame(t);
    expect(Number.isFinite(t.lastMs)).toBe(true);
    t.enable(false);
    expect(Number.isNaN(t.lastMs)).toBe(true);
    const made = gl.created;
    frame(t);
    expect(gl.created).toBe(made);
  });

  it('dispose deletes the pooled queries', () => {
    const gl = fakeGl();
    const t = new GpuTimer(gl as unknown as WebGL2RenderingContext);
    t.enable(true);
    frame(t);
    gl.finish(1);
    frame(t);
    t.dispose();
    expect(gl.deleted).toBeGreaterThanOrEqual(1);
  });
});
