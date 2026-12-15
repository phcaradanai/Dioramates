/**
 * Shared performance runtime (ADR 0040): the one place that turns user PerformanceSettings + real window activity
 * into (1) the effective frame policy, (2) the effective graphics budget applied to PocketWorld and (3) the optional
 * adaptive-graphics state. Used by the desktop page (real frame scheduler + Electron activity signals) and by the
 * Studio World Lab (same schema/presets/budget resolver/adaptive controller for diagnostics).
 *
 * It owns no persistent store: the desktop page stores one validated `PerformanceSettings` in the shell settings
 * (`settings.performance`) or localStorage in browser preview. It never reads or writes gameplay/reward state.
 */
import type { Content, GraphicsBudgetT } from '../core/schema.ts';
import {
  FALLBACK_PERFORMANCE_DEFS, normalisePerformanceSettings, matchPerformancePreset, performanceSettingsEqual,
  presetSettings, type AdaptiveGraphicsConfig, type BuiltInPresetId, type PerformanceDefs, type PerformancePresetId,
  type PerformanceSettings, type GraphicsQuality,
} from '../core/performanceSettings.ts';
import {
  createAdaptiveGraphicsState, FrameScheduler, observeAdaptiveGraphics, resetAdaptiveGraphics, resolveFramePolicy,
  type AdaptiveGraphicsState, type FramePolicy, type FrameTick, type WindowActivity,
} from '../core/performancePolicy.ts';
import type { PocketWorld } from './world.ts';

export interface PerformanceBudgetView extends GraphicsBudgetT {
  requestedQuality: GraphicsQuality;
  effectiveQuality: GraphicsQuality;
  adaptiveApplied: boolean;
  adaptiveLevel: number;
  /** devicePixelRatio × renderScale, capped at 2 — what the renderer actually uses. */
  effectivePixelRatio: number;
  renderPixels: { width: number; height: number };
  /** Explicitly unsupported/fixed systems, never presented as working toggles. */
  unavailable: { ambientOcclusion: string; textureResolution: string; antialias: string; contactShadows: string };
}

export interface PerformanceDiagnostics {
  at: number;
  settings: PerformanceSettings;
  defaults: PerformanceSettings;
  presetId: PerformancePresetId;
  presetLabel: string;
  backgroundPolicy: PerformanceSettings['backgroundPolicy'];
  activity: WindowActivity & { mode: FramePolicy['mode'] };
  policy: FramePolicy;
  requestedFpsCap: number;
  effectiveFpsCap: number;
  measuredFps: number | null;
  renderedFrames: number;
  frameIntervalMs: { p50: number | null; p95: number | null; p99: number | null; max: number | null; mean: number | null };
  cpuFrameMs: { last: number | null; mean: number | null; p95: number | null; max: number | null };
  gpu: { lastMs: number | null; meanMs: number | null; available: boolean; note: string };
  memory: { jsHeapMB: number | null; processWorkingSetMB: number | null; gpuResourceEstimateMB: number | null; note: string };
  renderer: { calls: number; triangles: number; pixelRatio: number; canvasPx: [number, number]; dpr: number };
  graphics: { requestedBudget: GraphicsQuality; effectiveBudget: PerformanceBudgetView; adaptive: AdaptiveGraphicsState };
  adaptiveChanges: AdaptiveGraphicsState['changes'];
  simulation: { worldTime: number; points: number; ratePerMinute: number; work: PocketWorld['work']; ai: unknown; agents: unknown[] };
  presetSummaries: { id: BuiltInPresetId; label: string; summary: string }[];
  note: string;
}

const percentile = (sorted: number[], p: number): number | null => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : null);

export class PerformanceRuntime {
  readonly world: PocketWorld;
  readonly defs: PerformanceDefs;
  settings: PerformanceSettings;
  activity: WindowActivity = { hidden: false, focused: true };
  policy: FramePolicy;
  adaptive: AdaptiveGraphicsState;
  readonly scheduler = new FrameScheduler();
  private readonly ring: { at: number; cpuMs: number; intervalMs: number; gpuMs: number | null }[] = [];
  private lastSampleAt: number | null = null;
  private lastGpuMs: number | null = null;
  private gpuSamples = 0;
  private gpuSum = 0;
  private lastDiagnostics: PerformanceDiagnostics | null = null;
  private appliedBudgetKey = '';
  private listeners = new Set<(d: PerformanceDiagnostics) => void>();
  private lastTargetFps: number | null = null;
  private hiddenSimHz: number;
  private readonly ringLimit = 240;
  processWorkingSetMB: number | null = null;

  constructor(world: PocketWorld, content: Pick<Content, 'desktop'>, settings: PerformanceSettings, opts: { hiddenSimHz?: number } = {}) {
    this.world = world;
    this.defs = content.desktop.performance as unknown as PerformanceDefs;
    this.settings = normalisePerformanceSettings(settings, this.defs);
    this.hiddenSimHz = opts.hiddenSimHz ?? content.desktop.power?.hiddenSimHz ?? 2;
    this.policy = resolveFramePolicy(this.settings, this.activity, this.hiddenSimHz);
    this.adaptive = createAdaptiveGraphicsState(this.settings, this.now());
    this.applyBudget(true);
  }

  private now(): number {
    return typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  /** Resolve the effective graphics budget (requested ceiling → adaptive step-down) and apply it to the world. */
  applyBudget(force = false): PerformanceBudgetView {
    const effective = this.adaptive.effective;
    const requested = this.settings.graphicsQuality;
    const base = this.world.content.desktop.graphics.presets[effective] as GraphicsBudgetT;
    const key = `${effective}|${requested}|${this.adaptive.level}|${this.adaptive.enabled}`;
    if (!force && key === this.appliedBudgetKey) return this.budgetView();
    this.appliedBudgetKey = key;
    this.world.applyGraphicsBudget({ ...base }, effective, { source: 'user', rebuild: true, emitEvent: true });
    return this.budgetView();
  }

  budgetView(): PerformanceBudgetView {
    const requested = this.settings.graphicsQuality;
    const effective = this.adaptive.effective;
    const base = this.world.content.desktop.graphics.presets[effective] as GraphicsBudgetT;
    const ratio = this.world.renderer.getPixelRatio();
    return {
      ...base,
      requestedQuality: requested,
      effectiveQuality: effective,
      adaptiveApplied: effective !== requested,
      adaptiveLevel: this.adaptive.level,
      effectivePixelRatio: +ratio.toFixed(3),
      renderPixels: { width: Math.round(this.world.width * ratio), height: Math.round(this.world.height * ratio) },
      unavailable: {
        ambientOcclusion: 'Unavailable: GTAO is perspective-only; skipped under the orthographic World Camera (ADR 0038)',
        textureResolution: 'Fixed: shared native texture set; no runtime downscale lever in this renderer',
        antialias: 'Fixed: MSAA enabled at renderer creation; renderScale changes effective sampling',
        contactShadows: 'Baked: ground/prop contact shading is not independently downgraded at runtime',
      },
    };
  }

  get presetId(): PerformancePresetId {
    return matchPerformancePreset(this.settings, this.defs);
  }

  /** Merge a partial (or full) user change, validate, reset adaptation to the new ceiling and apply immediately. */
  updateSettings(patch: Partial<PerformanceSettings>, at: number = this.now()): PerformanceDiagnostics {
    const next = normalisePerformanceSettings({ ...this.settings, ...patch }, this.defs);
    return this.setSettings(next, at);
  }

  setSettings(next: PerformanceSettings, at: number = this.now()): PerformanceDiagnostics {
    const prev = this.settings;
    const clean = normalisePerformanceSettings(next, this.defs);
    const same = performanceSettingsEqual(prev, clean);
    this.settings = clean;
    if (!same) {
      // A manual change is a new user policy ceiling: discard any previous adaptive step-down immediately.
      this.adaptive = resetAdaptiveGraphics(this.adaptive, clean, at);
      this.appliedBudgetKey = '';
      if (clean.adaptiveGraphics) this.world.gpu.enable(true);
    }
    this.syncPolicy();
    this.applyBudget(!same || this.adaptive.level === 0);
    const d = this.diagnostics(at);
    if (!same) this.listeners.forEach((cb) => { try { cb(d); } catch { /* listener errors never break the loop */ } });
    return d;
  }

  resetDefaults(at: number = this.now()): PerformanceDiagnostics {
    return this.setSettings(presetSettings(this.defs, this.defs.defaultPreset), at);
  }

  setActivity(patch: Partial<WindowActivity>): FramePolicy {
    const next = { ...this.activity, ...patch };
    if (next.hidden === this.activity.hidden && next.focused === this.activity.focused) return this.policy;
    this.activity = next;
    return this.syncPolicy();
  }

  private syncPolicy(): FramePolicy {
    this.policy = resolveFramePolicy(this.settings, this.activity, this.hiddenSimHz);
    const target = this.policy.effectiveFps || null;
    if (target !== this.lastTargetFps) {
      this.lastTargetFps = target;
      // A new visible cap starts a fresh adaptive pressure window; hidden (null) never feeds adaptive samples.
      if (target !== null) {
        this.adaptive = { ...this.adaptive, windowSamples: 0, windowCpuMs: 0, windowGpuMs: 0, windowGpuSamples: 0, windowIntervalMs: 0, windowIntervalSamples: 0, windowStartAt: this.now(), badWindows: 0, goodWindows: 0, targetFps: target };
      }
      this.samplesReset();
    }
    return this.policy;
  }

  /** Called once per rAF by the desktop loop. Returns the scheduler decision (render or skip). */
  tick(now: number, targetOverride?: number | null): FrameTick {
    const policy = this.policy;
    if (policy.renderSuspended || policy.effectiveFps <= 0) return { render: false, simDtMs: 0, targetFps: 0, skippedIntervals: 0 };
    return this.scheduler.tick(now, targetOverride ?? policy.effectiveFps);
  }

  /** Called by the desktop report once per second with the world's GPU timer mean (when measurable). */
  setGpuSample(gpuMs: number | null | undefined): void {
    if (typeof gpuMs === 'number' && Number.isFinite(gpuMs) && gpuMs > 0) {
      this.lastGpuMs = gpuMs;
      this.gpuSum += gpuMs;
      this.gpuSamples++;
    } else this.lastGpuMs = null;
  }

  /**
   * Feed one rendered frame to measured statistics and the adaptive controller. `targetFps` defaults to the current
   * effective policy cap; a selftest-only forced target can be passed for legacy phase measurements. Returns true
   * when Adaptive Graphics changed the effective budget on this sample.
   */
  observeFrame(input: { at?: number; cpuMs: number; targetFps?: number; gpuMs?: number | null }): boolean {
    const at = input.at ?? this.now();
    const intervalMs = this.lastSampleAt === null ? 0 : Math.max(0, at - this.lastSampleAt);
    this.lastSampleAt = at;
    const cpuMs = Math.max(0, input.cpuMs);
    const gpuMs = typeof input.gpuMs === 'number' ? input.gpuMs : this.lastGpuMs;
    this.ring.push({ at, cpuMs, intervalMs, gpuMs: typeof input.gpuMs === 'number' ? input.gpuMs : null });
    if (this.ring.length > this.ringLimit) this.ring.shift();
    const target = input.targetFps ?? (this.policy.effectiveFps || 0);
    if (!this.activity.hidden && target > 0 && this.settings.adaptiveGraphics) {
      const prev = this.adaptive.effective;
      const next = observeAdaptiveGraphics(this.adaptive, { at, cpuMs, gpuMs: typeof gpuMs === 'number' ? gpuMs : null, intervalMs: intervalMs > 0 ? intervalMs : undefined, targetFps: target }, this.defs.adaptive as AdaptiveGraphicsConfig);
      this.adaptive = next;
      if (next.effective !== prev) {
        this.applyBudget(true);
        this.listeners.forEach((cb) => { try { cb(this.diagnostics(at)); } catch { /* ignore */ } });
        return true;
      }
    }
    return false;
  }

  private samplesReset(): void {
    this.ring.length = 0;
    this.lastSampleAt = null;
  }

  subscribe(cb: (d: PerformanceDiagnostics) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  /** Forget per-window statistics after a hidden/visible transition without touching the user settings. */
  resumeAfterHidden(now: number): FramePolicy {
    this.scheduler.resume(now);
    this.samplesReset();
    this.adaptive = { ...this.adaptive, windowSamples: 0, windowCpuMs: 0, windowGpuMs: 0, windowGpuSamples: 0, windowIntervalMs: 0, windowIntervalSamples: 0, windowStartAt: now, badWindows: 0, goodWindows: 0 };
    return this.policy;
  }

  /** Selftest hook: start measurement from a clean slate after scenario setup (no stale warm-up frames or GPU samples). */
  restartMeasurement(now: number = this.now()): void {
    this.samplesReset();
    this.gpuSamples = 0;
    this.gpuSum = 0;
    this.lastGpuMs = null;
    try { this.world.gpu.drain(); } catch { /* timer may be unsupported */ }
    this.adaptive = { ...this.adaptive, windowSamples: 0, windowCpuMs: 0, windowGpuMs: 0, windowGpuSamples: 0, windowIntervalMs: 0, windowIntervalSamples: 0, windowStartAt: now, badWindows: 0, goodWindows: 0 };
    this.scheduler.resume(now);
  }

  diagnostics(at: number = this.now()): PerformanceDiagnostics {
    const ring = this.ring;
    const intervals = ring.slice(1).map((s) => s.intervalMs).filter((v) => v > 0).sort((a, b) => a - b);
    const cpus = ring.map((s) => s.cpuMs).sort((a, b) => a - b);
    const measuredFps = intervals.length ? +((intervals.length * 1000) / intervals.reduce((s, v) => s + v, 0)).toFixed(2) : null;
    const gpuMean = this.gpuSamples ? +(this.gpuSum / this.gpuSamples).toFixed(3) : null;
    const heap = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    const processMem = this.processWorkingSetMB ?? (typeof window !== 'undefined' ? ((window as unknown as { pbStats?: { memMB?: number } }).pbStats?.memMB ?? null) : null);
    const probe = this.world.runtimeProbe();
    const gpuEst = probe.gpuEstimate as { estimatedMB?: number } | undefined;
    const logical = this.world.logicalProbe() as { worldTime: number; points: number; ratePerMinute: number; work: PocketWorld['work']; agents: unknown[] };
    const ad = this.world.adaptive.probe();
    const presetId = this.presetId;
    const presetLabel = presetId === 'custom' ? 'Custom' : this.defs.presets[presetId]?.label ?? presetId;
    const budget = this.budgetView();
    const d: PerformanceDiagnostics = {
      at,
      settings: { ...this.settings },
      defaults: presetSettings(this.defs, this.defs.defaultPreset),
      presetId,
      presetLabel,
      backgroundPolicy: this.settings.backgroundPolicy,
      activity: { hidden: this.activity.hidden, focused: this.activity.focused, mode: this.policy.mode },
      policy: { ...this.policy },
      requestedFpsCap: this.settings.focusedFps,
      effectiveFpsCap: this.policy.effectiveFps,
      measuredFps,
      renderedFrames: ring.length,
      frameIntervalMs: {
        p50: percentile(intervals, 0.5) === null ? null : +percentile(intervals, 0.5)!.toFixed(3),
        p95: percentile(intervals, 0.95) === null ? null : +percentile(intervals, 0.95)!.toFixed(3),
        p99: percentile(intervals, 0.99) === null ? null : +percentile(intervals, 0.99)!.toFixed(3),
        max: intervals.length ? +intervals[intervals.length - 1].toFixed(3) : null,
        mean: intervals.length ? +(intervals.reduce((s, v) => s + v, 0) / intervals.length).toFixed(3) : null,
      },
      cpuFrameMs: {
        last: ring.length ? +ring[ring.length - 1].cpuMs.toFixed(3) : null,
        mean: cpus.length ? +(cpus.reduce((s, v) => s + v, 0) / cpus.length).toFixed(3) : null,
        p95: percentile(cpus, 0.95) === null ? null : +percentile(cpus, 0.95)!.toFixed(3),
        max: cpus.length ? +cpus[cpus.length - 1].toFixed(3) : null,
      },
      gpu: { lastMs: this.lastGpuMs, meanMs: gpuMean, available: this.gpuSamples > 0, note: 'GPU timer query mean where measurable; null when driver/timer unavailable. Never inferred from CPU time.' },
      memory: {
        jsHeapMB: heap ? +(heap.usedJSHeapSize / 2 ** 20).toFixed(1) : null,
        processWorkingSetMB: typeof processMem === 'number' ? +processMem.toFixed(1) : null,
        gpuResourceEstimateMB: gpuEst?.estimatedMB ?? null,
        note: 'processWorkingSetMB is Electron working set from the 1 Hz shell report; gpuResourceEstimateMB is a JS-side estimate, NOT measured GPU memory.',
      },
      renderer: {
        calls: this.world.stats.calls, triangles: this.world.stats.triangles,
        pixelRatio: +this.world.renderer.getPixelRatio().toFixed(3),
        canvasPx: [Math.round(this.world.width * this.world.renderer.getPixelRatio()), Math.round(this.world.height * this.world.renderer.getPixelRatio())],
        dpr: (typeof window !== 'undefined' && window.devicePixelRatio) || 1,
      },
      graphics: { requestedBudget: this.settings.graphicsQuality, effectiveBudget: budget, adaptive: this.adaptive },
      adaptiveChanges: this.adaptive.changes,
      simulation: {
        worldTime: logical.worldTime, points: logical.points, ratePerMinute: logical.ratePerMinute, work: { ...logical.work },
        ai: ad.simulation, agents: ad.agents,
      },
      presetSummaries: (['eco', 'balanced', 'beautiful', 'performance'] as const).map((id) => ({ id, label: this.defs.presets[id].label, summary: this.defs.presets[id].summary })),
      note: 'Requested FPS cap is the user cap for the active activity mode; effective cap is what the frame scheduler uses. FPS limits are targets, not guarantees. Actual measured FPS comes from rendered-frame timestamps.',
    };
    this.lastDiagnostics = d;
    return d;
  }

  last(): PerformanceDiagnostics {
    return this.lastDiagnostics && this.now() - this.lastDiagnostics.at < 250 ? this.lastDiagnostics : this.diagnostics();
  }

  /** Player UI bridge snapshot (no game state). */
  playerSnapshot(): Record<string, unknown> {
    const d = this.diagnostics();
    return {
      settings: d.settings,
      defaults: d.defaults,
      presetId: d.presetId,
      presetLabel: d.presetLabel,
      presets: d.presetSummaries,
      presetSettings: {
        eco: presetSettings(this.defs, 'eco'),
        balanced: presetSettings(this.defs, 'balanced'),
        beautiful: presetSettings(this.defs, 'beautiful'),
        performance: presetSettings(this.defs, 'performance'),
      },
      graphics: {
        low: this.world.content.desktop.graphics.presets.low,
        medium: this.world.content.desktop.graphics.presets.medium,
        high: this.world.content.desktop.graphics.presets.high,
      },
      policy: d.policy,
      budget: d.graphics.effectiveBudget,
      effectiveQuality: d.graphics.effectiveBudget.effectiveQuality,
      adaptiveChanges: d.graphics.adaptive.changes.length,
      adaptiveDowngrades: d.graphics.adaptive.downgrades,
      adaptiveUpgrades: d.graphics.adaptive.upgrades,
    };
  }
}
