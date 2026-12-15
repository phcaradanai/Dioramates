import { describe, expect, it } from 'vitest';
import { loadContent } from './helpers.ts';
import {
  FALLBACK_PERFORMANCE_DEFS, GRAPHICS_QUALITY_ORDER, PERFORMANCE_FPS_OPTIONS, defaultPerformanceSettings,
  isBackgroundPolicy, isGraphicsQuality, isRenderFps, matchPerformancePreset, migratePerformanceSettings,
  normalisePerformanceSettings, performanceSettingsEqual, presetSettings, type PerformanceDefs, type PerformanceSettings,
} from '../src/core/performanceSettings.ts';
import {
  FrameScheduler, QUALITY_STEPS, adaptiveEffectiveQuality, createAdaptiveGraphicsState, observeAdaptiveGraphics,
  resetAdaptiveGraphics, resolveFramePolicy, type AdaptiveGraphicsState,
} from '../src/core/performancePolicy.ts';
import type { AdaptiveGraphicsConfig } from '../src/core/performanceSettings.ts';
import type { Content, GraphicsBudgetT } from '../src/core/schema.ts';

const content: Content = loadContent();
const defs = content.desktop.performance as unknown as PerformanceDefs;
const adaptiveCfg = defs.adaptive as AdaptiveGraphicsConfig;
const budgets = content.desktop.graphics.presets as unknown as Record<'low' | 'medium' | 'high', GraphicsBudgetT>;
const S = (over: Partial<PerformanceSettings> = {}): PerformanceSettings => ({ ...presetSettings(defs, 'balanced'), ...over });

describe('User-controlled graphics, frame rate & desktop power — settings and presets (ADR 0040)', () => {
  it('loads four content-backed presets with Balanced as the proposed default and exact owner-tuning values', () => {
    expect(defs.defaultPreset).toBe('balanced');
    expect(content.desktop.graphics.default).toBe('medium');
    expect(presetSettings(defs, 'eco')).toEqual({ graphicsQuality: 'low', focusedFps: 22, unfocusedFps: 15, backgroundPolicy: 'adaptive', adaptiveGraphics: true });
    expect(presetSettings(defs, 'balanced')).toEqual({ graphicsQuality: 'medium', focusedFps: 60, unfocusedFps: 22, backgroundPolicy: 'adaptive', adaptiveGraphics: true });
    expect(presetSettings(defs, 'beautiful')).toEqual({ graphicsQuality: 'high', focusedFps: 30, unfocusedFps: 22, backgroundPolicy: 'adaptive', adaptiveGraphics: true });
    expect(presetSettings(defs, 'performance')).toEqual({ graphicsQuality: 'high', focusedFps: 60, unfocusedFps: 60, backgroundPolicy: 'constant', adaptiveGraphics: true });
    expect(defaultPerformanceSettings(defs)).toEqual(presetSettings(defs, 'balanced'));
    // content is authoritative and mirrors the safe code fallback
    expect(presetSettings(FALLBACK_PERFORMANCE_DEFS, 'balanced')).toEqual(presetSettings(defs, 'balanced'));
  });

  it('supports only Low/Medium/High quality and 15/22/30/60 FPS limits; every preset stays inside those sets', () => {
    expect(GRAPHICS_QUALITY_ORDER).toEqual(['low', 'medium', 'high']);
    expect(PERFORMANCE_FPS_OPTIONS).toEqual([15, 22, 30, 60]);
    for (const id of ['eco', 'balanced', 'beautiful', 'performance'] as const) {
      expect(isGraphicsQuality(defs.presets[id].graphicsQuality)).toBe(true);
      expect(isRenderFps(defs.presets[id].focusedFps)).toBe(true);
      expect(isRenderFps(defs.presets[id].unfocusedFps)).toBe(true);
      expect(isBackgroundPolicy(defs.presets[id].backgroundPolicy)).toBe(true);
    }
    expect(isGraphicsQuality('ultra')).toBe(false);
    expect(isRenderFps(24)).toBe(false);
    expect(isRenderFps('60')).toBe(false);
    expect(isBackgroundPolicy('hidden')).toBe(false);
  });

  it('matches a built-in preset or reports Custom after any manual change, and Restore Defaults returns Balanced', () => {
    for (const id of ['eco', 'balanced', 'beautiful', 'performance'] as const) {
      expect(matchPerformancePreset(presetSettings(defs, id), defs)).toBe(id);
    }
    expect(matchPerformancePreset(S({ graphicsQuality: 'high' }), defs)).toBe('custom');
    expect(matchPerformancePreset(S({ focusedFps: 30 }), defs)).toBe('custom');
    expect(matchPerformancePreset(S({ unfocusedFps: 15 }), defs)).toBe('custom');
    expect(matchPerformancePreset(S({ backgroundPolicy: 'constant' }), defs)).toBe('custom');
    expect(matchPerformancePreset(S({ adaptiveGraphics: false }), defs)).toBe('custom');
    // Under Constant the unfocused value is irrelevant, so changing it cannot invent a difference in behaviour.
    expect(matchPerformancePreset({ ...presetSettings(defs, 'performance'), unfocusedFps: 15 }, defs)).toBe('performance');
    const custom = normalisePerformanceSettings({ ...presetSettings(defs, 'balanced'), graphicsQuality: 'high' }, defs);
    expect(matchPerformancePreset(resetAdaptiveSettings(custom), defs)).toBe('custom');
    expect(defaultPerformanceSettings(defs)).toEqual(presetSettings(defs, 'balanced'));
  });

  it('validates arbitrary persisted input and falls back safely per field to Balanced', () => {
    expect(normalisePerformanceSettings(null, defs)).toEqual(defaultPerformanceSettings(defs));
    expect(normalisePerformanceSettings('garbage', defs)).toEqual(defaultPerformanceSettings(defs));
    expect(normalisePerformanceSettings([1, 2], defs)).toEqual(defaultPerformanceSettings(defs));
    expect(normalisePerformanceSettings({ graphicsQuality: 'ultra', focusedFps: 144, unfocusedFps: '22', backgroundPolicy: 'turbo', adaptiveGraphics: 'yes' }, defs)).toEqual(defaultPerformanceSettings(defs));
    expect(normalisePerformanceSettings({ graphicsQuality: 'low', focusedFps: 30, unfocusedFps: 15, backgroundPolicy: 'constant', adaptiveGraphics: false, extra: 1 }, defs)).toEqual({
      graphicsQuality: 'low', focusedFps: 30, unfocusedFps: 15, backgroundPolicy: 'constant', adaptiveGraphics: false,
    });
    expect(normalisePerformanceSettings({ graphicsQuality: 'high', focusedFps: 22 }, defs)).toEqual({ ...defaultPerformanceSettings(defs), graphicsQuality: 'high', focusedFps: 22 });
  });

  it('migrates legacy quality/frameCap preferences once and always prefers a stored performance object', () => {
    expect(migratePerformanceSettings(undefined, {}, defs)).toEqual(presetSettings(defs, 'balanced'));
    expect(migratePerformanceSettings(undefined, { playerQuality: 'eco' }, defs)).toEqual(presetSettings(defs, 'eco'));
    expect(migratePerformanceSettings(undefined, { playerQuality: 'high' }, defs)).toEqual(presetSettings(defs, 'performance'));
    expect(migratePerformanceSettings(undefined, { shellQuality: 'auto', playerQuality: 'balanced' }, defs)).toEqual(presetSettings(defs, 'balanced'));
    expect(migratePerformanceSettings(undefined, { shellQuality: 'high', frameCap: '30' }, defs)).toEqual({ ...presetSettings(defs, 'performance'), focusedFps: 30 });
    expect(matchPerformancePreset(migratePerformanceSettings(undefined, { playerQuality: 'balanced', frameCap: 30 }, defs), defs)).toBe('custom');
    const stored = { graphicsQuality: 'high', focusedFps: 15, unfocusedFps: 22, backgroundPolicy: 'adaptive', adaptiveGraphics: false };
    expect(migratePerformanceSettings(stored, { playerQuality: 'eco', frameCap: 30 }, defs)).toEqual(stored);
    // malformed stored data is normalised, not discarded blindly; legacy hints fill only missing fields via defaults
    const partial = normalisePerformanceSettings({ graphicsQuality: 'high' }, defs);
    expect(partial.graphicsQuality).toBe('high');
    expect(migratePerformanceSettings({ graphicsQuality: 'high' }, { playerQuality: 'eco' }, defs)).toEqual({ ...defaultPerformanceSettings(defs), graphicsQuality: 'high' });
  });

  it('declares an explicit, inspectable budget for Low, Medium and High with honest unsupported systems', () => {
    for (const q of GRAPHICS_QUALITY_ORDER) {
      const b = budgets[q];
      expect(Object.keys(b)).toEqual(expect.arrayContaining([
        'label', 'summary', 'renderScale', 'shadows', 'shadowMapSize', 'shadowCasterBudget', 'overviewShadows', 'contactShadows',
        'ambientOcclusion', 'antialias', 'postProcessing', 'textureResolution', 'vegetationDensity', 'waterComplexity',
        'particleDensity', 'effectComplexity', 'lod1BelowPx', 'hideBelowPx', 'hysteresisPx', 'overviewVegetationScale', 'overviewParticleScale',
      ]));
      // Unsupported/fixed in the current orthographic renderer: declared, never faked as enabled.
      expect(b.ambientOcclusion).toBe(false);
      expect(b.postProcessing).toBe(false);
      expect(b.contactShadows).toBe('baked');
      expect(b.textureResolution).toBe('native');
      expect(b.antialias).toBe(true);
      expect(b.overviewShadows).toBe(false);
      expect(b.renderScale).toBeGreaterThanOrEqual(0.5);
      expect(b.renderScale).toBeLessThanOrEqual(1);
    }
    // Budgets are ordered: lighter rendering as quality decreases; every preset keeps the full world/gameplay objects.
    expect(budgets.low.renderScale).toBeLessThan(budgets.medium.renderScale);
    expect(budgets.medium.renderScale).toBeLessThan(budgets.high.renderScale);
    expect(budgets.low.shadows).toBe(false);
    expect(budgets.medium.shadows).toBe(true);
    expect(budgets.high.shadows).toBe(true);
    expect(budgets.low.shadowMapSize).toBeLessThan(budgets.medium.shadowMapSize);
    expect(budgets.medium.shadowMapSize).toBeLessThan(budgets.high.shadowMapSize);
    expect(budgets.low.shadowCasterBudget).toBe(0);
    expect(budgets.medium.shadowCasterBudget).toBeGreaterThan(0);
    expect(budgets.medium.shadowCasterBudget).toBeLessThan(4096);
    expect(budgets.high.shadowCasterBudget).toBeGreaterThanOrEqual(4096);
    expect(budgets.low.vegetationDensity).toBeLessThan(budgets.medium.vegetationDensity);
    expect(budgets.medium.vegetationDensity).toBeLessThan(budgets.high.vegetationDensity);
    expect(budgets.low.particleDensity).toBeLessThan(budgets.medium.particleDensity);
    expect(budgets.medium.particleDensity).toBeLessThan(budgets.high.particleDensity);
    expect(budgets.low.effectComplexity).toBeLessThan(budgets.medium.effectComplexity);
    expect(budgets.medium.effectComplexity).toBeLessThan(budgets.high.effectComplexity);
    expect(budgets.low.waterComplexity).toBeLessThan(budgets.medium.waterComplexity);
    expect(budgets.medium.waterComplexity).toBeLessThan(budgets.high.waterComplexity);
    expect(budgets.low.lod1BelowPx).toBeGreaterThan(budgets.medium.lod1BelowPx);
    expect(budgets.medium.lod1BelowPx).toBeGreaterThan(budgets.high.lod1BelowPx);
    expect(budgets.low.hideBelowPx).toBeGreaterThan(budgets.medium.hideBelowPx);
    expect(budgets.medium.hideBelowPx).toBeGreaterThan(budgets.high.hideBelowPx);
  });
});

function resetAdaptiveSettings(s: PerformanceSettings): PerformanceSettings {
  return normalisePerformanceSettings(s, defs);
}

describe('Independent frame-rate policy and rAF accumulator scheduling', () => {
  it('resolves focused, unfocused Adaptive, unfocused Constant, clamp and hidden states', () => {
    const base = presetSettings(defs, 'balanced');
    const focused = resolveFramePolicy(base, { hidden: false, focused: true });
    expect(focused).toMatchObject({ mode: 'focused', effectiveFps: 60, effectiveBackgroundFps: 22, renderSuspended: false, focused: true, hidden: false });
    const unfocused = resolveFramePolicy(base, { hidden: false, focused: false });
    expect(unfocused).toMatchObject({ mode: 'unfocused', effectiveFps: 22, effectiveBackgroundFps: 22, renderSuspended: false, focused: false, hidden: false });
    expect(unfocused.effectiveFps).toBeGreaterThan(0); // unfocused is visibly alive, not hidden

    const constant = presetSettings(defs, 'performance');
    expect(resolveFramePolicy(constant, { hidden: false, focused: true })).toMatchObject({ mode: 'focused', effectiveFps: 60 });
    expect(resolveFramePolicy(constant, { hidden: false, focused: false })).toMatchObject({ mode: 'unfocused', effectiveFps: 60, effectiveBackgroundFps: 60, renderSuspended: false });

    // Adaptive unfocused can never exceed focused: configured 60/60 becomes 60; configured 60 focused / 30 unfocused stays 30.
    const equal = resolveFramePolicy(S({ focusedFps: 30, unfocusedFps: 60, backgroundPolicy: 'adaptive' }), { hidden: false, focused: false });
    expect(equal.effectiveFps).toBe(30);
    expect(equal.clampedToForeground).toBe(true);
    expect(resolveFramePolicy(S({ focusedFps: 15, unfocusedFps: 60 }), { hidden: false, focused: false }).effectiveFps).toBe(15);
    // Constant ignores unfocused and uses focused even when the configured unfocused value is lower.
    expect(resolveFramePolicy(S({ focusedFps: 22, unfocusedFps: 15, backgroundPolicy: 'constant' }), { hidden: false, focused: false }).effectiveFps).toBe(22);

    // Hidden/minimized suspends rendering and keeps logical progression at 2 Hz; distinct from unfocused.
    for (const focusedFlag of [true, false]) {
      const hidden = resolveFramePolicy(base, { hidden: true, focused: focusedFlag });
      expect(hidden).toMatchObject({ mode: 'hidden', effectiveFps: 0, renderSuspended: true, hiddenSimHz: 2, simulationIntervalMs: 500 });
      expect(hidden.effectiveFps).not.toBe(unfocused.effectiveFps);
    }
  });

  it('is independent of graphics quality and legacy tier caps: every quality × FPS combination is valid', () => {
    for (const g of GRAPHICS_QUALITY_ORDER) for (const fps of PERFORMANCE_FPS_OPTIONS) {
      const s = S({ graphicsQuality: g, focusedFps: fps, unfocusedFps: 60, backgroundPolicy: 'adaptive', adaptiveGraphics: false });
      expect(resolveFramePolicy(s, { hidden: false, focused: true }).effectiveFps).toBe(fps);
      expect(resolveFramePolicy(s, { hidden: false, focused: false }).effectiveFps).toBe(Math.min(60, fps));
    }
  });

  /** Drive a FrameScheduler with perfectly periodic rAF ticks at `hz` for `seconds`; returns render timestamps. */
  function simulate(hz: number, targetFps: number, seconds: number): number[] {
    const sched = new FrameScheduler();
    const dt = 1000 / hz;
    const ticks = Math.round((seconds * 1000) / dt);
    const renders: number[] = [];
    for (let i = 0; i < ticks; i++) {
      const now = i * dt;
      const t = sched.tick(now, targetFps);
      if (t.render) renders.push(now);
    }
    return renders;
  }

  it.each([60, 120, 144])('paces every supported cap on a %i Hz display including 22 FPS', (hz) => {
    for (const fps of PERFORMANCE_FPS_OPTIONS) {
      const renders = simulate(hz, fps, 20);
      const measured = (renders.length - 1) * 1000 / (renders[renders.length - 1] - renders[0]);
      const tolerance = fps === 22 ? 0.8 : 1.2;
      expect(Math.abs(measured - fps), `${fps} FPS on ${hz} Hz measured ${measured.toFixed(3)}`).toBeLessThanOrEqual(tolerance);
      const gaps = renders.slice(1).map((t, i) => t - renders[i]);
      const vsync = 1000 / hz;
      const expectedMeanGap = 1000 / fps;
      // Accumulator quantisation on high-refresh displays leaves a sub-millisecond mean-gap error (well under 1 %).
      expect(Math.abs(gaps.reduce((a, b) => a + b, 0) / gaps.length - expectedMeanGap)).toBeLessThan(0.6);
      // No busy-wait and no bursts: every rendered gap spans at least the vsync interval, and the target is never exceeded.
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(vsync - 1e-6);
      expect(measured).toBeLessThanOrEqual(fps + 0.25);
    }
  });

  it('achieves 22 FPS on a 60 Hz display by alternating 3- and 2-vsync intervals through the accumulator remainder', () => {
    const renders = simulate(60, 22, 20);
    const gaps = renders.slice(1).map((t, i) => +(t - renders[i]).toFixed(3));
    const unique = [...new Set(gaps.map((g) => Math.round(g)))].sort((a, b) => a - b);
    expect(unique).toEqual([33, 50]); // 2 ticks = 33.33 ms, 3 ticks = 50 ms; both occur, not quantised to 20 FPS
    const over = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    expect(over).toBeGreaterThan(45.0);
    expect(over).toBeLessThan(45.9);
    expect(gaps.every((g) => g === 33.333 || g === 50)).toBe(true);
  });

  it('never busy-waits, renders at most once per rAF, handles target changes and suspension without catch-up bursts', () => {
    const sched = new FrameScheduler();
    expect(sched.tick(0, 60).render).toBe(false); // first call establishes baseline
    expect(sched.tick(16.67, 60).render).toBe(true);
    expect(sched.tick(20, 60).render).toBe(false); // a 3.3 ms rAF gap cannot render again at 60
    // A long stall (GC / sleep): at most one render, simulation delta clamped to 100 ms.
    const stalled = sched.tick(5000, 60);
    expect(stalled.render).toBe(true);
    expect(stalled.simDtMs).toBeLessThanOrEqual(100);
    // Changing target restarts cadence without changing simulation time semantics.
    expect(sched.tick(5016.67, 30).render).toBe(false);
    expect(sched.tick(5033.34, 30).render).toBe(true);
    // Suspended target: nothing renders and the scheduler state resets.
    expect(sched.tick(5050, null).render).toBe(false);
    sched.resume(6000);
    expect(sched.tick(6000, 15).render).toBe(false);
    expect(sched.tick(6016.67, 15).render).toBe(false);
    expect(sched.tick(6066.7, 15).render).toBe(true);
  });
});

describe('Optional Adaptive Graphics: ceiling, hysteresis, cooldown and gradual recovery', () => {
  const cfg: AdaptiveGraphicsConfig = { ...adaptiveCfg, windowSeconds: 1, downshiftWindows: 2, upshiftWindows: 3, cooldownSeconds: 4 };
  const targetFps = 60;
  const interval = 1000 / targetFps;

  /** Feed `seconds` of frames at 60 Hz with constant CPU/GPU work. Returns final state and mutated timestamps. */
  function feed(initial: AdaptiveGraphicsState, at: number, seconds: number, cpuMs: number, gpuMs: number | null = null, target = targetFps, intervalMs: number | null = null): { state: AdaptiveGraphicsState; at: number } {
    let s = initial;
    const step = 1000 / 60;
    const end = at + seconds * 1000;
    for (let t = at; t < end - 1e-6; t += step) s = observeAdaptiveGraphics(s, { at: t, cpuMs, gpuMs, targetFps: target, intervalMs: intervalMs ?? undefined }, cfg);
    return { state: s, at: end };
  }

  it('downgrades step by step only under sustained pressure, never below Low and never above the user ceiling', () => {
    let s = createAdaptiveGraphicsState(S({ graphicsQuality: 'high', focusedFps: 60, adaptiveGraphics: true }), 0);
    expect(s.effective).toBe('high');
    // One pressured window is not enough (hysteresis: downshiftWindows = 2).
    let r = feed(s, 0, 1.05, 18);
    s = r.state;
    expect(s.effective).toBe('high');
    expect(s.downgrades).toBe(0);
    expect(s.badWindows).toBe(1);
    // Sustained pressure through a second window → one step high → medium, then cooldown starts.
    r = feed(s, r.at, 1.05, 18);
    s = r.state;
    expect(s.effective).toBe('medium');
    expect(s.downgrades).toBe(1);
    expect(s.changes).toHaveLength(1);
    expect(s.changes[0]).toMatchObject({ from: 'high', to: 'medium', direction: 'down' });
    expect(s.lastChangeAt).toBeGreaterThan(1000);
    expect(s.cooldownUntil).toBeGreaterThanOrEqual(s.lastChangeAt! + cfg.cooldownSeconds * 1000 - 1e-6);
    // Continued pressure can never drop below Low, and cooldown spaces changes.
    r = feed(s, r.at, 12, 18);
    s = r.state;
    expect(s.effective).toBe('low');
    expect(s.downgrades).toBe(2);
    expect(s.changes.every((c) => c.direction === 'down')).toBe(true);
    const lastTwo = s.changes.slice(-2);
    expect(lastTwo[1].at - lastTwo[0].at).toBeGreaterThanOrEqual(cfg.cooldownSeconds * 1000 - 1e-6);
    r = feed(s, r.at, 6, 30); // extreme pressure at Low: cannot go lower
    s = r.state;
    expect(s.effective).toBe('low');
    expect(s.downgrades).toBe(2);
    expect(QUALITY_STEPS[0]).toBe('low');
    expect(adaptiveEffectiveQuality('low', 5)).toBe('low');
    expect(adaptiveEffectiveQuality('high', 9)).toBe('low');
    expect(adaptiveEffectiveQuality('medium', 1)).toBe('low');
  });

  it('recovers gradually one step per calm streak after cooldown, and returns to the requested ceiling', () => {
    let s = createAdaptiveGraphicsState(S({ graphicsQuality: 'high', adaptiveGraphics: true }), 0);
    let r = feed(s, 0, 2.1, 18); // high → medium at ~2 s
    s = r.state;
    expect(s.effective).toBe('medium');
    r = feed(s, r.at, 5.2, 18); // pressure through cooldown → low at ~6 s
    s = r.state;
    expect(s.effective).toBe('low');
    expect(s.upgrades).toBe(0);
    const calmStart = r.at;
    // Calm work (~6 ms CPU at 60 FPS) below upshiftLoadRatio .55 × 16.67 = 9.17 ms.
    r = feed(s, calmStart, 2.5, 6); // cooldown still active → no early upshift
    s = r.state;
    expect(s.upgrades).toBe(0);
    expect(s.effective).toBe('low');
    r = feed(s, r.at, 24, 6);
    s = r.state;
    // Recovery is gradual: low → medium → high requires cooldown + a fresh calm streak for each step.
    expect(s.upgrades).toBe(2);
    expect(s.effective).toBe('high');
    expect(s.changes.slice(-2).map((c) => `${c.from}->${c.to}`)).toEqual(['low->medium', 'medium->high']);
    const ups = s.changes.filter((c) => c.direction === 'up');
    for (let i = 1; i < ups.length; i++) expect(ups[i].at - ups[i - 1].at).toBeGreaterThanOrEqual(cfg.cooldownSeconds * 1000 - 1e-6);
    // Never above the user's selected quality ceiling.
    expect(QUALITY_STEPS.indexOf(s.effective)).toBeLessThanOrEqual(QUALITY_STEPS.indexOf('high'));
  });

  it('does not oscillate when load alternates every window: cooldown limits changes and one window never flips quality', () => {
    let s = createAdaptiveGraphicsState(S({ graphicsQuality: 'high', adaptiveGraphics: true }), 0);
    let at = 0;
    for (let i = 0; i < 24; i++) {
      const r = feed(s, at, 1.05, i % 2 === 0 ? 24 : 3); // alternating pressured/calm windows
      s = r.state; at = r.at;
    }
    // Each transition needs a fresh consecutive streak plus cooldown; far fewer than one change per window.
    expect(s.changes.length).toBeLessThanOrEqual(5);
    if (s.changes.length > 1) {
      for (let i = 1; i < s.changes.length; i++) expect(s.changes[i].at - s.changes[i - 1].at).toBeGreaterThanOrEqual(cfg.cooldownSeconds * 1000 - 1e-6);
    }
  });

  it('can use a measurable GPU timer as pressure, stays disabled when the toggle is Off, and resets on a user change', () => {
    // CPU is calm (8 ms < .82 × 16.67 = 13.67) but GPU 17 ms > .90 × 16.67 = 15 → pressure.
    let s = createAdaptiveGraphicsState(S({ graphicsQuality: 'high', adaptiveGraphics: true }), 0);
    let r = feed(s, 0, 2.2, 8, 17);
    s = r.state;
    expect(s.effective).toBe('medium');
    expect(s.changes[0].avgGpuMs).toBeGreaterThan(15);
    // CPU-only measurement (gpu unavailable) with the same calm CPU must not downgrade.
    let cpuOnly = createAdaptiveGraphicsState(S({ graphicsQuality: 'high', adaptiveGraphics: true }), 0);
    r = feed(cpuOnly, 0, 3, 8, null);
    cpuOnly = r.state;
    expect(cpuOnly.effective).toBe('high');
    expect(cpuOnly.downgrades).toBe(0);
    // Toggle Off: no dynamic downgrade regardless of sustained load.
    let disabled = createAdaptiveGraphicsState(S({ graphicsQuality: 'high', adaptiveGraphics: false }), 0);
    r = feed(disabled, 0, 10, 40, 40);
    disabled = r.state;
    expect(disabled.enabled).toBe(false);
    expect(disabled.effective).toBe('high');
    expect(disabled.downgrades).toBe(0);
    expect(disabled.changes).toEqual([]);
    // A manual user change resets the step-down immediately to the new ceiling.
    let pressed = createAdaptiveGraphicsState(S({ graphicsQuality: 'high', adaptiveGraphics: true }), 0);
    r = feed(pressed, 0, 2.2, 18);
    pressed = r.state;
    expect(pressed.effective).toBe('medium');
    const reset = resetAdaptiveGraphics(pressed, S({ graphicsQuality: 'high', adaptiveGraphics: true, focusedFps: 30 }), 3000);
    expect(reset.effective).toBe('high');
    expect(reset.level).toBe(0);
    expect(reset.downgrades).toBe(0);
    expect(reset.changes.length).toBeLessThanOrEqual(4); // recent history may be retained for diagnostics; the applied level is reset
    // Medium requested only steps down to Low; Low requested never changes.
    let med = createAdaptiveGraphicsState(S({ graphicsQuality: 'medium', adaptiveGraphics: true }), 0);
    r = feed(med, 0, 3, 18); med = r.state;
    expect(med.effective).toBe('low');
    r = feed(med, r.at, 8, 18); med = r.state;
    expect(med.effective).toBe('low');
    expect(med.downgrades).toBe(1);
    let low = createAdaptiveGraphicsState(S({ graphicsQuality: 'low', adaptiveGraphics: true }), 0);
    r = feed(low, 0, 8, 40); low = r.state;
    expect(low.effective).toBe('low');
    expect(low.downgrades).toBe(0);
    expect(low.changes).toEqual([]);
  });

  it('gives the same effective step-down for legacy-independent Low/Medium/High and keeps performance presets adaptive-on by default', () => {
    for (const id of ['eco', 'balanced', 'beautiful', 'performance'] as const) {
      expect(presetSettings(defs, id).adaptiveGraphics).toBe(true);
    }
    expect(adaptiveEffectiveQuality('high', 0)).toBe('high');
    expect(adaptiveEffectiveQuality('high', 1)).toBe('medium');
    expect(adaptiveEffectiveQuality('high', 2)).toBe('low');
    expect(adaptiveEffectiveQuality('medium', 0)).toBe('medium');
    expect(adaptiveEffectiveQuality('medium', 1)).toBe('low');
    expect(adaptiveEffectiveQuality('low', 0)).toBe('low');
    expect(performanceSettingsEqual(S(), presetSettings(defs, 'balanced'))).toBe(true);
  });

  it('treats a sustained missed frame cadence as pressure even when CPU/GPU work is low, and needs cadence recovery before upshifting', () => {
    // High requested @60: CPU 6 ms and GPU unavailable look cheap, but rendered intervals of 30 ms (≈33 FPS) miss the
    // 16.67 ms target by > 1.12× → sustained frame-time pressure.
    let s = createAdaptiveGraphicsState(S({ graphicsQuality: 'high', adaptiveGraphics: true }), 0);
    let r = feed(s, 0, 1.05, 6, null, 60, 30);
    s = r.state;
    expect(s.effective).toBe('high'); // first window only builds pressure
    expect(s.downgrades).toBe(0);
    r = feed(s, r.at, 1.05, 6, null, 60, 30);
    s = r.state;
    expect(s.effective).toBe('medium');
    expect(s.downgrades).toBe(1);
    expect(s.changes.at(-1)?.reason).toContain('frame interval');
    // Calm CPU but still missing cadence (24 ms > 1.12 × 16.67 ms): still pressure, not calm → no recovery and the
    // next cooldown-eligible pressured windows step further down to Low.
    r = feed(s, r.at, 10, 6, null, 60, 24);
    s = r.state;
    expect(s.effective).toBe('low');
    expect(s.upgrades).toBe(0);
    // Cadence recovered (16.7 ms intervals at 60 Hz) + calm work → gradual recovery to the requested ceiling.
    r = feed(s, r.at, 24, 6, null, 60, 16.7);
    s = r.state;
    expect(s.effective).toBe('high');
    expect(s.upgrades).toBe(2);
    expect(s.lastPressure).toBe(false);
  });
});
