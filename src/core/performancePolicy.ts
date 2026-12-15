/**
 * Pure performance policy: window activity → frame policy; rAF-accumulator frame scheduling; adaptive-graphics
 * controller with hysteresis, cooldown and gradual recovery (ADR 0040, Bible 16).
 *
 * Rendering cadence never changes simulation time: the desktop loop advances the world by the elapsed time since the
 * last rendered frame (clamped), hidden windows advance logical-only fixed steps, and rewards come from the ledger's
 * elapsed-time ticks — never from a frame count.
 */
import type { GraphicsQuality } from './performanceSettings.ts';
import type { BackgroundPolicy, PerformanceSettings } from './performanceSettings.ts';
import type { AdaptiveGraphicsConfig } from './performanceSettings.ts';

export interface WindowActivity {
  /** hidden or minimized: rendering suspended, logical-only progression continues */
  hidden: boolean;
  /** focused: window has focus (and is visible). Unfocused-but-visible is a distinct state. */
  focused: boolean;
}

export type ActivityMode = 'focused' | 'unfocused' | 'hidden';

export interface FramePolicy {
  mode: ActivityMode;
  visible: boolean;
  focused: boolean;
  hidden: boolean;
  backgroundPolicy: BackgroundPolicy;
  configuredFocusedFps: number;
  configuredUnfocusedFps: number;
  /** Effective visible render limit in FPS; 0 while hidden (render suspended). */
  effectiveFps: number;
  /** What the background limit resolves to while visible+unfocused: focused limit for Constant, min(unfocused, focused) for Adaptive. */
  effectiveBackgroundFps: number;
  /** True when Adaptive would use a larger unfocused value than focused and is clamped to the focused limit. */
  clampedToForeground: boolean;
  renderSuspended: boolean;
  hiddenSimHz: number;
  simulationIntervalMs: number;
  reason: string;
}

export const DEFAULT_HIDDEN_SIM_HZ = 2;

/**
 * Resolve the active frame policy from user settings + actual window activity. Unfocused is NOT hidden:
 * DIORAMATES stays alive and renders at the background limit. Constant always uses the focused limit.
 */
export function resolveFramePolicy(settings: PerformanceSettings, activity: WindowActivity, hiddenSimHz: number = DEFAULT_HIDDEN_SIM_HZ): FramePolicy {
  const hz = Number.isFinite(hiddenSimHz) && hiddenSimHz > 0 ? hiddenSimHz : DEFAULT_HIDDEN_SIM_HZ;
  const focused = Math.max(1, Math.round(settings.focusedFps));
  const unfocused = Math.max(1, Math.round(settings.unfocusedFps));
  const backgroundPolicy = settings.backgroundPolicy;
  const effectiveBackgroundFps = backgroundPolicy === 'constant' ? focused : Math.min(unfocused, focused);
  const clampedToForeground = backgroundPolicy === 'adaptive' && unfocused > focused;
  if (activity.hidden) {
    return {
      mode: 'hidden', visible: false, focused: false, hidden: true, backgroundPolicy,
      configuredFocusedFps: focused, configuredUnfocusedFps: unfocused, effectiveFps: 0, effectiveBackgroundFps,
      clampedToForeground, renderSuspended: true, hiddenSimHz: hz, simulationIntervalMs: 1000 / hz,
      reason: `Hidden/minimized: rendering suspended, logical progression continues at ${hz} Hz`,
    };
  }
  if (activity.focused) {
    return {
      mode: 'focused', visible: true, focused: true, hidden: false, backgroundPolicy,
      configuredFocusedFps: focused, configuredUnfocusedFps: unfocused, effectiveFps: focused, effectiveBackgroundFps,
      clampedToForeground, renderSuspended: false, hiddenSimHz: hz, simulationIntervalMs: 1000 / focused,
      reason: `Focused: ${focused} FPS limit`,
    };
  }
  return {
    mode: 'unfocused', visible: true, focused: false, hidden: false, backgroundPolicy,
    configuredFocusedFps: focused, configuredUnfocusedFps: unfocused, effectiveFps: effectiveBackgroundFps, effectiveBackgroundFps,
    clampedToForeground, renderSuspended: false, hiddenSimHz: hz, simulationIntervalMs: 1000 / effectiveBackgroundFps,
    reason: backgroundPolicy === 'constant'
      ? `Unfocused, Constant policy: keeps the focused ${focused} FPS limit`
      : clampedToForeground
        ? `Unfocused, Adaptive policy: configured ${unfocused} FPS is clamped to the focused limit ${focused} FPS`
        : `Unfocused, Adaptive policy: ${effectiveBackgroundFps} FPS background limit`,
  };
}

export interface FrameTick {
  render: boolean;
  /** Elapsed ms since the previous rendered frame; pass to world.update as seconds (clamped by the world). */
  simDtMs: number;
  targetFps: number;
  /** Frames skipped by the cap before this tick (intervals that elapsed without rendering). */
  skippedIntervals: number;
}

/**
 * rAF-friendly accumulator frame scheduler. No busy-wait, no timers: called once per animation frame; renders when
 * the accumulated actual rAF delta reaches the target interval. The remainder carries over, so a 22 FPS target on a
 * 60 Hz display alternates 3- and 2-vsync intervals and averages ~22 FPS instead of quantising to 20. Changing the
 * target restarts accumulation; a long stall renders at most one frame and clamps the simulation delta.
 */
export class FrameScheduler {
  private lastRaf: number | null = null;
  private lastRender: number | null = null;
  private accMs = 0;
  private target: number | null = null;
  /** small guard for timer/rAF jitter so a 60 FPS target on a 60 Hz display renders every rAF */
  toleranceMs = 1.0;

  /** Drop timing state (e.g. when entering hidden mode or changing activity). */
  reset(): void {
    this.lastRaf = null;
    this.lastRender = null;
    this.accMs = 0;
    this.target = null;
  }

  /** Resume after suspension: no catch-up burst; first rAF establishes the baseline only. */
  resume(now: number): void {
    this.lastRaf = now;
    this.lastRender = now;
    this.accMs = 0;
    this.target = null;
  }

  tick(now: number, targetFps: number | null): FrameTick {
    if (targetFps === null || !Number.isFinite(targetFps) || targetFps <= 0) {
      this.lastRaf = now;
      this.lastRender = now;
      this.accMs = 0;
      this.target = null;
      return { render: false, simDtMs: 0, targetFps: 0, skippedIntervals: 0 };
    }
    if (this.lastRaf === null || this.lastRender === null) {
      this.lastRaf = now;
      this.lastRender = now;
      this.target = targetFps;
      this.accMs = 0;
      return { render: false, simDtMs: 0, targetFps, skippedIntervals: 0 };
    }
    let delta = now - this.lastRaf;
    this.lastRaf = now;
    if (!(delta > 0)) delta = 0;
    if (delta > 250) delta = 250; // window dragged, GC pause, device sleep: never burst
    if (this.target !== targetFps) {
      this.target = targetFps;
      this.accMs = 0; // clean cadence at the new cap; logical time still measured from last render below
    }
    const interval = 1000 / targetFps;
    this.accMs += delta;
    if (this.accMs + this.toleranceMs < interval) {
      return { render: false, simDtMs: 0, targetFps, skippedIntervals: 0 };
    }
    // One render at most per rAF; carry the remainder to spread a non-divisor target (22 FPS on 60 Hz) evenly.
    const skipped = Math.max(0, Math.floor((this.accMs + this.toleranceMs) / interval) - 1);
    this.accMs = Math.max(0, Math.min(this.accMs - interval, interval));
    const rawDt = now - this.lastRender;
    this.lastRender = now;
    return { render: true, simDtMs: Math.max(0, Math.min(rawDt, 100)), targetFps, skippedIntervals: skipped };
  }
}

// ───────────────────────────────────────────────── adaptive graphics ─────────────────────────────────────────────

export type AdaptiveChangeDirection = 'down' | 'up';
export interface AdaptiveGraphicsChange {
  at: number;
  from: GraphicsQuality;
  to: GraphicsQuality;
  direction: AdaptiveChangeDirection;
  reason: string;
  avgCpuMs: number;
  avgGpuMs: number | null;
  windowMs: number;
}

export interface AdaptiveGraphicsState {
  enabled: boolean;
  requested: GraphicsQuality;
  /** steps below the requested ceiling: 0 = requested, 1 = one lower, 2 = low */
  level: number;
  effective: GraphicsQuality;
  targetFps: number;
  windowStartAt: number;
  windowSamples: number;
  windowCpuMs: number;
  windowGpuMs: number;
  windowGpuSamples: number;
  windowIntervalMs: number;
  windowIntervalSamples: number;
  badWindows: number;
  goodWindows: number;
  lastWindowCpuMs: number | null;
  lastWindowGpuMs: number | null;
  lastPressure: boolean | null;
  lastChangeAt: number | null;
  cooldownUntil: number;
  downgrades: number;
  upgrades: number;
  changes: AdaptiveGraphicsChange[];
}

export const QUALITY_STEPS: readonly GraphicsQuality[] = ['low', 'medium', 'high'];

/** Effective quality after a number of downgrade steps below the requested ceiling. Never exceeds the ceiling. */
export function adaptiveEffectiveQuality(requested: GraphicsQuality, level: number): GraphicsQuality {
  const idx = QUALITY_STEPS.indexOf(requested);
  const lvl = Math.max(0, Math.min(idx, Math.floor(level)));
  return QUALITY_STEPS[idx - lvl];
}

export function createAdaptiveGraphicsState(settings: PerformanceSettings, now: number): AdaptiveGraphicsState {
  return {
    enabled: !!(settings.adaptiveGraphics && settings.adaptiveGraphics !== undefined) && settings.adaptiveGraphics,
    requested: settings.graphicsQuality,
    level: 0,
    effective: settings.graphicsQuality,
    targetFps: 0,
    windowStartAt: now,
    windowSamples: 0,
    windowCpuMs: 0,
    windowGpuMs: 0,
    windowGpuSamples: 0,
    windowIntervalMs: 0,
    windowIntervalSamples: 0,
    badWindows: 0,
    goodWindows: 0,
    lastWindowCpuMs: null,
    lastWindowGpuMs: null,
    lastPressure: null,
    lastChangeAt: null,
    cooldownUntil: 0,
    downgrades: 0,
    upgrades: 0,
    changes: [],
  };
}

/** Reset adaptation after a user setting change: the new user ceiling takes effect immediately, no stale downgrade. */
export function resetAdaptiveGraphics(state: AdaptiveGraphicsState, settings: PerformanceSettings, now: number): AdaptiveGraphicsState {
  const fresh = createAdaptiveGraphicsState(settings, now);
  // Keep the cumulative change log for diagnostics across manual changes? A new user selection starts a new adaptation
  // history so "adaptive quality changes" unambiguously refers to the current ceiling; keep totals cumulative only in
  // the caller's diagnostics if ever needed.
  fresh.changes = state.changes.slice(-4);
  return fresh;
}

export interface AdaptiveFrameSample {
  /** performance.now() timestamp (ms) */
  at: number;
  /** CPU work of this rendered frame (update + render submission), ms */
  cpuMs: number;
  /** GPU timer mean for the last second when measurable; null/undefined when unavailable */
  gpuMs?: number | null;
  /** Measured interval since the previous rendered frame (ms); 0/undefined on the first frame of a window */
  intervalMs?: number | null;
  /** Effective render target for this sample (FPS); hidden samples must not be fed here. */
  targetFps: number;
}

/**
 * Feed one rendered-frame sample to the adaptive controller. Pure: returns a new state. It finalises a window when
 * `windowSeconds` has elapsed, then decides at most one step change:
 *  - pressure: consecutive windows where the measured frame cadence misses the target budget
 *    (avgInterval > intervalDownshiftRatio × targetInterval), or CPU work > downshiftLoadRatio × interval,
 *    or measurable GPU timer time > gpuDownshiftRatio × interval
 *  - hysteresis: `downshiftWindows` consecutive pressured windows required before one step down
 *  - cooldown: no change sooner than `cooldownSeconds` after the previous change
 *  - recovery: `upshiftWindows` consecutive calm windows after cooldown (cadence within intervalCalmRatio of target AND
 *    CPU/GPU work below upshiftLoadRatio × interval), one step up only
 *  - never above the user's requested quality ceiling; disabled or Low → no downgrade
 */
export function observeAdaptiveGraphics(state: AdaptiveGraphicsState, sample: AdaptiveFrameSample, cfg: AdaptiveGraphicsConfig): AdaptiveGraphicsState {
  if (!state.enabled) return state;
  if (!Number.isFinite(sample.at) || !Number.isFinite(sample.cpuMs)) return state;
  const target = sample.targetFps > 0 ? sample.targetFps : state.targetFps;
  const intervalMs = target > 0 ? 1000 / target : 1000 / 60;
  const at = sample.at;
  let s: AdaptiveGraphicsState = { ...state, changes: state.changes };
  if (s.windowSamples === 0) {
    s.windowStartAt = at;
    s.targetFps = target;
  } else if (target !== s.targetFps) {
    // The render cap changed: start a fresh pressure window at the new budget.
    s.windowStartAt = at;
    s.windowSamples = 0;
    s.windowCpuMs = 0;
    s.windowGpuMs = 0;
    s.windowGpuSamples = 0;
    s.windowIntervalMs = 0;
    s.windowIntervalSamples = 0;
    s.targetFps = target;
    s.badWindows = 0;
    s.goodWindows = 0;
  }
  s.windowSamples += 1;
  s.windowCpuMs += Math.max(0, sample.cpuMs);
  if (typeof sample.gpuMs === 'number' && Number.isFinite(sample.gpuMs) && sample.gpuMs > 0) {
    s.windowGpuMs += sample.gpuMs;
    s.windowGpuSamples += 1;
  }
  if (typeof sample.intervalMs === 'number' && Number.isFinite(sample.intervalMs) && sample.intervalMs > 0) {
    s.windowIntervalMs += sample.intervalMs;
    s.windowIntervalSamples += 1;
  }
  const windowMs = cfg.windowSeconds * 1000;
  if (at - s.windowStartAt + 0.001 < windowMs) return s;

  const avgCpu = s.windowCpuMs / Math.max(1, s.windowSamples);
  const avgGpu = s.windowGpuSamples > 0 ? s.windowGpuMs / s.windowGpuSamples : null;
  const avgInterval = s.windowIntervalSamples > 0 ? s.windowIntervalMs / s.windowIntervalSamples : null;
  const targetInterval = 1000 / Math.max(1, target);
  s.lastWindowCpuMs = +avgCpu.toFixed(3);
  s.lastWindowGpuMs = avgGpu === null ? null : +avgGpu.toFixed(3);
  const intervalPressure = avgInterval !== null && avgInterval > targetInterval * (cfg.intervalDownshiftRatio ?? 1.12);
  const cpuPressure = avgCpu > cfg.downshiftLoadRatio * intervalMs;
  const gpuPressure = avgGpu !== null && avgGpu > cfg.gpuDownshiftRatio * intervalMs;
  const pressure = intervalPressure || cpuPressure || gpuPressure;
  const intervalCalm = avgInterval === null || avgInterval <= targetInterval * (cfg.intervalCalmRatio ?? 1.05);
  const calm = intervalCalm && avgCpu < cfg.upshiftLoadRatio * intervalMs && (avgGpu === null || avgGpu < cfg.upshiftLoadRatio * intervalMs);
  s.lastPressure = pressure;
  const idx = QUALITY_STEPS.indexOf(s.requested);
  const canDown = s.level < idx;
  const canUp = s.level > 0;
  const gpuNote = avgGpu !== null ? ` + ${avgGpu.toFixed(1)} ms GPU` : ' CPU-only (GPU timer unavailable)';
  const intervalNote = avgInterval !== null ? `, frame interval ${avgInterval.toFixed(1)} ms vs ${targetInterval.toFixed(1)} ms target` : '';

  if (pressure) {
    s.goodWindows = 0;
    s.badWindows += 1;
    if (s.badWindows >= cfg.downshiftWindows && canDown && at >= s.cooldownUntil) {
      const from = s.effective;
      s.level += 1;
      s.effective = adaptiveEffectiveQuality(s.requested, s.level);
      const change: AdaptiveGraphicsChange = {
        at, from, to: s.effective, direction: 'down',
        reason: `sustained pressure over ${windowMs} ms window: ${avgCpu.toFixed(1)} ms CPU${gpuNote}${intervalNote} at ${target} FPS${intervalPressure ? ' (cadence target missed)' : ''}`,
        avgCpuMs: +avgCpu.toFixed(3), avgGpuMs: avgGpu === null ? null : +avgGpu.toFixed(3), windowMs,
      };
      s.changes = [...s.changes, change].slice(-cfg.historyLimit);
      s.downgrades += 1;
      s.lastChangeAt = at;
      s.cooldownUntil = at + cfg.cooldownSeconds * 1000;
      s.badWindows = 0;
      s.goodWindows = 0;
    }
  } else if (calm) {
    s.badWindows = 0;
    s.goodWindows += 1;
    if (s.goodWindows >= cfg.upshiftWindows && canUp && at >= s.cooldownUntil) {
      const from = s.effective;
      s.level -= 1;
      s.effective = adaptiveEffectiveQuality(s.requested, s.level);
      const change: AdaptiveGraphicsChange = {
        at, from, to: s.effective, direction: 'up',
        reason: `resources recovered: ${avgCpu.toFixed(1)} ms CPU${gpuNote}${intervalNote} stayed calm for ${cfg.upshiftWindows} windows`,
        avgCpuMs: +avgCpu.toFixed(3), avgGpuMs: avgGpu === null ? null : +avgGpu.toFixed(3), windowMs,
      };
      s.changes = [...s.changes, change].slice(-cfg.historyLimit);
      s.upgrades += 1;
      s.lastChangeAt = at;
      s.cooldownUntil = at + cfg.cooldownSeconds * 1000;
      s.goodWindows = 0;
      s.badWindows = 0;
    }
  } else {
    s.badWindows = 0;
    s.goodWindows = 0;
  }
  // start a new window
  s.windowStartAt = at;
  s.windowSamples = 0;
  s.windowCpuMs = 0;
  s.windowGpuMs = 0;
  s.windowGpuSamples = 0;
  s.windowIntervalMs = 0;
  s.windowIntervalSamples = 0;
  return s;
}
