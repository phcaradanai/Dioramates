/**
 * Central desktop runtime activity policy — pure, Node-testable (Bible 16 Pillars 5–6, ADR 0039).
 *
 * Modes: active (player interacting) → ambient (window visible, idle; an unfocused window is NOT hidden) → eco (long
 * idle) → hidden (minimised/tray/screen locked: no rendering, bounded simulation reconciliation). Initial tuning
 * targets are provisional; the measured results live in reports/world-scalability and are never claimed here.
 */

export type PowerMode = 'active' | 'ambient' | 'eco' | 'hidden';
export type LegacyPhase = 'active' | 'idle' | 'background';

export interface PowerConfig {
  activeFps: number;
  ambientFps: number;
  ecoFps: number;
  ambientAfterSeconds: number;
  ecoAfterSeconds: number;
  hiddenSimHz: number;
  maxCatchUpSeconds: number;
}

export interface TierFpsCaps {
  fpsActive: number;
  fpsIdle: number;
  fpsBackground: number;
}

export interface PowerDecision {
  mode: PowerMode;
  fps: number;
  /** Minimum frame interval in milliseconds; 0 = rendering suspended (hidden). */
  intervalMs: number;
  simulating: boolean;
}

/** Seconds since last interaction → power mode. Hidden always wins; an unfocused but visible window stays ambient/eco. */
export function classifyPowerMode(hidden: boolean, sinceInteractionSeconds: number, config: Pick<PowerConfig, 'ambientAfterSeconds' | 'ecoAfterSeconds'>): PowerMode {
  if (hidden) return 'hidden';
  if (sinceInteractionSeconds < config.ambientAfterSeconds) return 'active';
  if (sinceInteractionSeconds < config.ecoAfterSeconds) return 'ambient';
  return 'eco';
}

/** Legacy selftest phases (active/idle/background) map onto the new policy's active/ambient/eco. */
export function powerModeForPhase(phase: LegacyPhase | PowerMode): PowerMode {
  if (phase === 'active' || phase === 'ambient' || phase === 'eco' || phase === 'hidden') return phase;
  if (phase === 'idle') return 'ambient';
  return 'eco';
}

/** Resolve a user frame cap choice ('auto'/'60'/'30'/'15' or a positive number) to a numeric cap or null. */
export function parseFrameCap(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 1) return raw;
  if (typeof raw === 'string' && raw !== 'auto' && raw.trim() !== '') {
    const n = Number(raw);
    if (Number.isFinite(n) && n >= 1) return n;
  }
  return null;
}

/**
 * Effective target frame rate: the power-mode target, capped by the active quality tier's own target for that mode
 * (so the low/eco tier keeps its lower caps) and by an optional user frame cap. Never above the mode target.
 */
export function effectivePower(mode: PowerMode, config: PowerConfig, tier: TierFpsCaps, frameCap?: unknown): PowerDecision {
  if (mode === 'hidden') {
    return { mode, fps: 0, intervalMs: 0, simulating: true };
  }
  const modeFps = mode === 'active' ? config.activeFps : mode === 'ambient' ? config.ambientFps : config.ecoFps;
  const tierFps = mode === 'active' ? tier.fpsActive : mode === 'ambient' ? tier.fpsIdle : tier.fpsBackground;
  let fps = Math.min(modeFps, tierFps);
  const cap = parseFrameCap(frameCap);
  if (cap !== null) fps = Math.min(fps, cap);
  fps = Math.max(1, fps);
  return { mode, fps, intervalMs: 1000 / fps, simulating: true };
}

/** Should the render loop produce a frame at `now`? Same tolerance as the existing desktop limiter. */
export function frameDue(now: number, lastFrame: number, intervalMs: number, toleranceMs = 1.5): boolean {
  if (intervalMs <= 0) return false;
  return now - lastFrame >= intervalMs - toleranceMs;
}

export interface HiddenReconcilePlan {
  /** Seconds actually simulated while hidden at the hidden tick rate. */
  simulatedSeconds: number;
  /** Missed wall-clock seconds not simulated (timer throttled, sleep, …). */
  missedSeconds: number;
  /** Seconds that will be replayed in bounded batches on restoration. */
  reconcileSeconds: number;
  /** Missed seconds deliberately not replayed (documented bound, no unbounded catch-up spike). */
  droppedSeconds: number;
  /** Suggested batch size in seconds, at most one hidden tick. */
  batchSeconds: number;
  steps: number;
}

/**
 * On restoration, the hidden tick has already simulated `simulatedSeconds`. Any additional missed wall time is
 * replayed up to `maxCatchUpSeconds` in fixed batches; older missed time is dropped from the simulation clock (the
 * economy's offline accrual covers away-time rewards separately, exactly once).
 */
export function planHiddenReconcile(gapSeconds: number, simulatedSeconds: number, config: Pick<PowerConfig, 'hiddenSimHz' | 'maxCatchUpSeconds'>): HiddenReconcilePlan {
  const hz = Math.max(0.5, config.hiddenSimHz);
  const batchSeconds = 1 / hz;
  const gap = Math.max(0, gapSeconds);
  const simulated = Math.min(gap, Math.max(0, simulatedSeconds));
  const missed = Math.max(0, gap - simulated);
  const cap = Math.max(0, config.maxCatchUpSeconds);
  const reconcile = Math.min(missed, cap);
  const steps = reconcile > 0 ? Math.max(1, Math.ceil(reconcile / batchSeconds - 1e-9)) : 0;
  return { simulatedSeconds: simulated, missedSeconds: missed, reconcileSeconds: reconcile, droppedSeconds: missed - reconcile, batchSeconds, steps };
}

/** Maximum particle budget for a view profile (overview scales the tier's particleScale; authoritative state is unchanged). */
export function effectiveParticleScale(tierScale: number, profile: 'close' | 'habitat' | 'world', overviewScale: number): number {
  return Math.max(0.05, tierScale * (profile === 'world' ? overviewScale : 1));
}
