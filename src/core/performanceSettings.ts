/**
 * User-controlled Graphics, Frame Rate & Desktop Power settings (ADR 0040, Bible 16).
 *
 * Pure schema helpers shared by Electron, the desktop page, Studio and tests. The content block
 * `desktop.performance` is the single source of truth for the initial preset values; the desktop page stores one
 * validated `PerformanceSettings` object in the shell's `settings.json` under `performance` (localStorage only in
 * the browser preview). Nothing here touches gameplay, saves or rewards.
 */
import type { GraphicsQualityT, RenderFPST, BackgroundPolicyT, PerformanceSettingsT } from './schema.ts';

export type GraphicsQuality = GraphicsQualityT;
export type RenderFPS = RenderFPST;
export type BackgroundPolicy = BackgroundPolicyT;
export type PerformanceSettings = PerformanceSettingsT;
export type PerformancePresetId = 'eco' | 'balanced' | 'beautiful' | 'performance' | 'custom';
export type BuiltInPresetId = Exclude<PerformancePresetId, 'custom'>;

export const GRAPHICS_QUALITY_ORDER: readonly GraphicsQuality[] = ['low', 'medium', 'high'];
export const PERFORMANCE_FPS_OPTIONS: readonly RenderFPS[] = [15, 22, 30, 60];
export const BACKGROUND_POLICIES: readonly BackgroundPolicy[] = ['adaptive', 'constant'];

export interface PerformancePresetDef {
  label: string;
  summary: string;
  graphicsQuality: GraphicsQuality;
  focusedFps: RenderFPS;
  unfocusedFps: RenderFPS;
  backgroundPolicy: BackgroundPolicy;
  adaptiveGraphics: boolean;
}

export interface PerformanceDefs {
  defaultPreset: BuiltInPresetId;
  presets: Record<BuiltInPresetId, PerformancePresetDef>;
  adaptive: AdaptiveGraphicsConfig;
}

export interface AdaptiveGraphicsConfig {
  windowSeconds: number;
  downshiftWindows: number;
  downshiftLoadRatio: number;
  gpuDownshiftRatio: number;
  intervalDownshiftRatio: number;
  intervalCalmRatio: number;
  upshiftLoadRatio: number;
  upshiftWindows: number;
  cooldownSeconds: number;
  historyLimit: number;
}

/** Safe fallback matching the owner-approved initial product tuning; content/desktop.json is authoritative at runtime. */
export const FALLBACK_PERFORMANCE_DEFS: PerformanceDefs = {
  defaultPreset: 'balanced',
  presets: {
    eco: {
      label: 'Eco', summary: 'Low graphics · 22 FPS focused · 15 FPS unfocused · adaptive background · adaptive graphics on',
      graphicsQuality: 'low', focusedFps: 22, unfocusedFps: 15, backgroundPolicy: 'adaptive', adaptiveGraphics: true,
    },
    balanced: {
      label: 'Balanced', summary: 'Medium graphics · 60 FPS focused · 22 FPS unfocused · adaptive background · adaptive graphics on',
      graphicsQuality: 'medium', focusedFps: 60, unfocusedFps: 22, backgroundPolicy: 'adaptive', adaptiveGraphics: true,
    },
    beautiful: {
      label: 'Beautiful', summary: 'High graphics · 30 FPS focused · 22 FPS unfocused · adaptive background · adaptive graphics on',
      graphicsQuality: 'high', focusedFps: 30, unfocusedFps: 22, backgroundPolicy: 'adaptive', adaptiveGraphics: true,
    },
    performance: {
      label: 'Performance', summary: 'High graphics · 60 FPS focused · constant frame rate · adaptive graphics on',
      graphicsQuality: 'high', focusedFps: 60, unfocusedFps: 60, backgroundPolicy: 'constant', adaptiveGraphics: true,
    },
  },
  adaptive: {
    windowSeconds: 2, downshiftWindows: 2, downshiftLoadRatio: 0.74, gpuDownshiftRatio: 0.9,
    intervalDownshiftRatio: 1.12, intervalCalmRatio: 1.05,
    upshiftLoadRatio: 0.72, upshiftWindows: 3, cooldownSeconds: 8, historyLimit: 24,
  },
};

export const isGraphicsQuality = (v: unknown): v is GraphicsQuality =>
  typeof v === 'string' && (GRAPHICS_QUALITY_ORDER as readonly string[]).includes(v);
export const isRenderFps = (v: unknown): v is RenderFPS =>
  typeof v === 'number' && (PERFORMANCE_FPS_OPTIONS as readonly number[]).includes(v);
export const isBackgroundPolicy = (v: unknown): v is BackgroundPolicy =>
  v === 'constant' || v === 'adaptive';

/** Copy a built-in preset into a complete settings object. */
export function presetSettings(defs: PerformanceDefs, id: BuiltInPresetId): PerformanceSettings {
  const p = defs.presets[id] ?? defs.presets[defs.defaultPreset];
  return {
    graphicsQuality: p.graphicsQuality,
    focusedFps: p.focusedFps,
    unfocusedFps: p.unfocusedFps,
    backgroundPolicy: p.backgroundPolicy,
    adaptiveGraphics: p.adaptiveGraphics,
  };
}

export function defaultPerformanceSettings(defs: PerformanceDefs = FALLBACK_PERFORMANCE_DEFS): PerformanceSettings {
  return presetSettings(defs, defs.defaultPreset);
}

/**
 * Validate + migrate partial/old persisted data. Unknown or invalid fields fall back to the Balanced default;
 * valid fields are kept. Never throws on arbitrary JSON. Returns a fresh complete object.
 */
export function normalisePerformanceSettings(raw: unknown, defs: PerformanceDefs = FALLBACK_PERFORMANCE_DEFS): PerformanceSettings {
  const base = defaultPerformanceSettings(defs);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const r = raw as Record<string, unknown>;
  const out: PerformanceSettings = {
    graphicsQuality: isGraphicsQuality(r.graphicsQuality) ? r.graphicsQuality : base.graphicsQuality,
    focusedFps: isRenderFps(r.focusedFps) ? r.focusedFps : base.focusedFps,
    unfocusedFps: isRenderFps(r.unfocusedFps) ? r.unfocusedFps : base.unfocusedFps,
    backgroundPolicy: isBackgroundPolicy(r.backgroundPolicy) ? r.backgroundPolicy : base.backgroundPolicy,
    adaptiveGraphics: typeof r.adaptiveGraphics === 'boolean' ? r.adaptiveGraphics : base.adaptiveGraphics,
  };
  return out;
}

/** Which built-in preset is selected? Any manual deviation in a setting that matters is `custom`. */
export function matchPerformancePreset(settings: PerformanceSettings, defs: PerformanceDefs): PerformancePresetId {
  for (const id of ['eco', 'balanced', 'beautiful', 'performance'] as const) {
    const p = defs.presets[id];
    if (
      settings.graphicsQuality === p.graphicsQuality &&
      settings.focusedFps === p.focusedFps &&
      settings.backgroundPolicy === p.backgroundPolicy &&
      settings.adaptiveGraphics === p.adaptiveGraphics &&
      (p.backgroundPolicy === 'constant' || settings.unfocusedFps === p.unfocusedFps)
    ) return id;
  }
  return 'custom';
}

export function performanceSettingsEqual(a: PerformanceSettings, b: PerformanceSettings): boolean {
  return a.graphicsQuality === b.graphicsQuality && a.focusedFps === b.focusedFps &&
    a.unfocusedFps === b.unfocusedFps && a.backgroundPolicy === b.backgroundPolicy &&
    a.adaptiveGraphics === b.adaptiveGraphics;
}

export interface LegacyPerformanceHints {
  /** Old per-save player setting: eco | balanced | high. */
  playerQuality?: string | null;
  /** Old shell/tray quality: auto | eco | low | medium | high. */
  shellQuality?: string | null;
  /** Old frame cap: auto | 15 | 30 | 60 | '15' ... */
  frameCap?: string | number | null;
}

/**
 * One-time migration for players who already had the legacy quality/frame-cap preferences. A stored
 * `performance` object always wins. Legacy choices are mapped to the nearest new preset:
 * eco/low quality → Eco, balanced/auto → Balanced, high → Performance (the old High tier also targeted 60 FPS),
 * and an explicit old frame cap overrides focusedFps (the result becomes Custom unless it equals a preset).
 */
export function migratePerformanceSettings(stored: unknown, legacy: LegacyPerformanceHints = {}, defs: PerformanceDefs = FALLBACK_PERFORMANCE_DEFS): PerformanceSettings {
  if (stored && typeof stored === 'object' && !Array.isArray(stored)) {
    const r = stored as Record<string, unknown>;
    // A stored performance object (even partially valid) wins over legacy hints; invalid/missing fields fall back
    // safely to the Balanced default inside normalisePerformanceSettings.
    if (
      isGraphicsQuality(r.graphicsQuality) || isRenderFps(r.focusedFps) || isRenderFps(r.unfocusedFps) ||
      isBackgroundPolicy(r.backgroundPolicy) || typeof r.adaptiveGraphics === 'boolean'
    ) return normalisePerformanceSettings(stored, defs);
  }
  const q = legacy.shellQuality && legacy.shellQuality !== 'auto' ? legacy.shellQuality : legacy.playerQuality;
  let id: BuiltInPresetId = defs.defaultPreset;
  if (q === 'eco' || q === 'low') id = 'eco';
  else if (q === 'high') id = 'performance';
  else if (q === 'balanced' || q === 'medium') id = 'balanced';
  const out = presetSettings(defs, id);
  const capRaw = legacy.frameCap;
  const cap = typeof capRaw === 'string' && capRaw !== 'auto' ? Number(capRaw) : typeof capRaw === 'number' ? capRaw : NaN;
  if (isRenderFps(cap)) {
    out.focusedFps = cap;
    // A constant background keeps the chosen foreground limit; keep an adaptive preset's unfocused target when possible.
    if (out.backgroundPolicy === 'adaptive' && out.unfocusedFps > cap) out.unfocusedFps = cap;
  }
  return out;
}

/** Render-cap value as the last-resort fallback for adapters; returns 60 only for invalid input. */
export function safeFps(v: unknown, fallback: RenderFPS = 60): RenderFPS {
  return isRenderFps(v) ? v : fallback;
}
