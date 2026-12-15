/**
 * Central adaptive quality policy — pure decision functions (Bible 16 Pillar 5, ADR 0039).
 *
 * Rendering cost and simulation cost are decided here from projected screen size, importance, visibility and
 * activity — not by scattering ad-hoc checks across renderers. The runtime (AdaptiveRuntime) only executes these
 * decisions. Camera zoom/view never feeds rewards or progression; only presentation/AI cadence do.
 */
import type { WorldViewProfile } from './worldCameraMath.ts';

export type LodLevel = 0 | 1 | 2;
export type SimulationActivity = 'high' | 'reduced' | 'dormant';

export interface AdaptiveOverviewConfig {
  cullMargin: number;
  lod1BelowPx: number;
  hideBelowPx: number;
  hysteresisPx: number;
  minDwellSeconds: number;
  particleScale: number;
  vegetationScale: number;
  shadows: boolean;
  post: boolean;
}

export interface AdaptiveSimulationConfig {
  activeRadius: number;
  reducedDecisionHz: number;
  dormantDecisionHz: number;
  keepPhysicsEveryTick: boolean;
}

export interface AdaptiveConfig {
  overview: AdaptiveOverviewConfig;
  simulation: AdaptiveSimulationConfig;
}

/** Object importance: 4 = tree / hero landmark silhouette (never hidden), 3 = interactive/emitter identity prop, 2 = flora, 1 = low decor. */
export function propImportance(def: {
  category: string;
  height: number;
  observe?: unknown;
  interact?: { shake?: boolean } | unknown;
  particles?: unknown;
  walkableDeck?: unknown;
}): number {
  if (def.category === 'tree') return 4;
  if (def.observe || def.interact || def.particles || def.walkableDeck) return 3;
  if (def.category === 'bush' || def.category === 'flower') return 2;
  return 1;
}

export interface LodDecisionInput {
  /** Projected world height in CSS pixels at the current orthographic view height. */
  projectedPx: number;
  importance: number;
  profile: WorldViewProfile;
  prev: LodLevel | undefined;
  /** Timestamp (ms) of the last committed LOD change. */
  prevAt: number;
  /** Monotonic timestamp (ms) of this evaluation. */
  now: number;
  lod1BelowPx: number;
  hideBelowPx: number;
  hysteresisPx: number;
  minDwellSeconds: number;
}

/**
 * Screen-space LOD with hysteresis + minimum dwell.
 *
 * In close-up/habitat views everything visible stays LOD0, so a creature walking past a leaf pile or landmark never
 * sees props vanish. In world overview, ordinary props drop to LOD1 (cheaper tier: shadows already off globally there)
 * below `lod1BelowPx`, and low-importance decor drops to LOD2 (culled) below `hideBelowPx`. Trees/landmarks (4) and
 * identity props (3) are never hidden by this rule; they stay visible as real 3D meshes. Hysteresis widens the
 * current band and `minDwellSeconds` stops rapid oscillation while zooming.
 */
export function choosePropLod(i: LodDecisionInput): LodLevel {
  // Close-up / habitat: no visibility LOD. This is also what keeps "camera zoom must not change gameplay" true.
  if (i.profile !== 'world') return 0;
  if (i.importance >= 4) return 0;
  const { lod1BelowPx: l1, hideBelowPx: hide, hysteresisPx: h } = i;
  const prev = i.prev;
  if (prev === undefined) {
    if (i.importance >= 3) return i.projectedPx >= l1 ? 0 : 1;
    return i.projectedPx >= l1 ? 0 : i.projectedPx >= hide ? 1 : 2;
  }
  const raw = (): LodLevel => {
    if (i.importance >= 3) {
      if (prev === 0) return i.projectedPx >= l1 - h ? 0 : 1;
      return i.projectedPx >= l1 + h ? 0 : 1;
    }
    if (prev === 0) return i.projectedPx >= l1 - h ? 0 : i.projectedPx >= hide - h ? 1 : 2;
    if (prev === 1) return i.projectedPx >= l1 + h ? 0 : i.projectedPx >= hide - h ? 1 : 2;
    return i.projectedPx >= l1 + h ? 0 : i.projectedPx >= hide + h ? 1 : 2;
  };
  const want = raw();
  if (prev === undefined) return want;
  if (want === prev) return prev;
  if (i.now - i.prevAt < i.minDwellSeconds * 1000) return prev;
  return want;
}

export interface SimActivityInput {
  /** Agent is inside the camera view (with a small margin). */
  visible: boolean;
  /** Ground distance from the current camera target / followed creature. */
  distance: number;
  /** Pending player call, forced interaction, or followed focus. */
  pending: boolean;
  /** Currently walking a path (cross-tile/cross-habitat movement stays active). */
  moving: boolean;
  activeRadius: number;
}

/**
 * High = visible + near (or followed/pending interaction); Reduced = visible but far from the focal point;
 * Dormant = off-screen and not interacting. Motion/physics always continue every tick; the level only gates the
 * brain/AI decision cadence (see CreatureAgent), so a creature cannot be teleported or lose its path when a level
 * changes, and off-screen creatures still live, move and earn passively.
 */
export function desiredSimulationActivity(i: SimActivityInput): SimulationActivity {
  if (i.pending) return 'high';
  if (i.visible && i.distance <= i.activeRadius) return 'high';
  if (i.visible) return 'reduced';
  return 'dormant';
}

export function aiDecisionsPerSecond(level: SimulationActivity, cfg: Pick<AdaptiveSimulationConfig, 'reducedDecisionHz' | 'dormantDecisionHz'>): number {
  if (level === 'high') return Infinity;
  if (level === 'reduced') return cfg.reducedDecisionHz;
  return cfg.dormantDecisionHz;
}
