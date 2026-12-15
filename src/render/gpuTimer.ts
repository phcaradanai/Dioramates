/**
 * GPU time per frame, from EXT_disjoint_timer_query_webgl2 (Chrome and Electron on desktop).
 *
 * Why it exists: `frameMs` is the time the page spent *submitting* a frame. It cannot tell a frame that is cheap for the
 * GPU from one that is expensive for it, so a change that removes triangles shows no gain there (measured: the same
 * 4 ms CPU at 540 k and at 1 M triangles). The query measures what the GPU actually spent.
 *
 * Results arrive a few frames late, so a finished query is read on a later frame and recycled; at most `MAX_PENDING`
 * are in flight. A frame that the driver marks "disjoint" (power state change, context loss) gives no sample.
 * Without the extension (`supported === false`) every call is a no-op and `lastMs` stays NaN.
 *
 * Off by default: the production window only times the GPU when a self-test or the Studio asks for it (`enable`).
 */
const MAX_PENDING = 6;

interface TimerExt {
  TIME_ELAPSED_EXT: number;
  GPU_DISJOINT_EXT: number;
}

export class GpuTimer {
  readonly supported: boolean;
  /** The most recent finished frame, in ms (NaN until the first result or when unsupported) */
  lastMs = NaN;
  /** Frames measured and the sum of their times, since the last `drain()` */
  samples = 0;
  sumMs = 0;
  maxMs = 0;
  private readonly gl: WebGL2RenderingContext | null;
  private readonly ext: TimerExt | null;
  private on = false;
  private open: WebGLQuery | null = null;
  private pending: WebGLQuery[] = [];
  private free: WebGLQuery[] = [];

  constructor(gl: WebGLRenderingContext | WebGL2RenderingContext) {
    const g2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext ? gl : null;
    const ext = g2 ? (g2.getExtension('EXT_disjoint_timer_query_webgl2') as TimerExt | null) : null;
    this.gl = g2;
    this.ext = ext;
    this.supported = !!(g2 && ext);
  }

  get enabled(): boolean {
    return this.on && this.supported;
  }

  enable(on: boolean): void {
    if (this.on === on) return;
    this.on = on;
    if (!on) this.reset();
  }

  /** Call right before the frame's first GPU work. */
  begin(): void {
    if (!this.enabled || this.open || this.pending.length >= MAX_PENDING) return;
    const gl = this.gl!;
    const q = this.free.pop() ?? gl.createQuery();
    gl.beginQuery(this.ext!.TIME_ELAPSED_EXT, q);
    this.open = q;
  }

  /** Call after the frame's last draw; also collects any finished earlier frames. */
  end(): void {
    const gl = this.gl;
    if (!gl || !this.ext) return;
    if (!this.on && !this.open && !this.pending.length) return; // off and nothing in flight: not even a flag read per frame
    if (this.open) {
      gl.endQuery(this.ext.TIME_ELAPSED_EXT);
      this.pending.push(this.open);
      this.open = null;
    }
    this.collect();
  }

  /** Mean and worst GPU ms of the frames measured since the last call, then start a new window. */
  drain(): { meanMs: number; maxMs: number; samples: number } {
    const out = { meanMs: this.samples ? this.sumMs / this.samples : NaN, maxMs: this.samples ? this.maxMs : NaN, samples: this.samples };
    this.samples = 0;
    this.sumMs = 0;
    this.maxMs = 0;
    return out;
  }

  private collect(): void {
    const gl = this.gl!;
    const ext = this.ext!;
    // the disjoint flag covers every query since it was last read: if set, the samples that finished meanwhile are not trustworthy
    const disjoint = !!gl.getParameter(ext.GPU_DISJOINT_EXT);
    while (this.pending.length) {
      const q = this.pending[0];
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
      this.pending.shift();
      if (!disjoint) {
        const ms = (gl.getQueryParameter(q, gl.QUERY_RESULT) as number) / 1e6;
        this.lastMs = ms;
        this.samples++;
        this.sumMs += ms;
        if (ms > this.maxMs) this.maxMs = ms;
      }
      this.free.push(q);
    }
  }

  private reset(): void {
    const gl = this.gl;
    if (!gl) return;
    if (this.open) {
      gl.endQuery(this.ext!.TIME_ELAPSED_EXT);
      this.free.push(this.open);
      this.open = null;
    }
    for (const q of this.pending) this.free.push(q);
    this.pending = [];
    this.lastMs = NaN;
    this.drain();
  }

  dispose(): void {
    this.reset();
    const gl = this.gl;
    if (gl) for (const q of this.free) gl.deleteQuery(q);
    this.free = [];
  }
}
