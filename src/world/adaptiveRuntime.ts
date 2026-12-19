/**
 * Adaptive Runtime — the single place that turns the central policy (src/core/adaptivePolicy.ts) into per-frame
 * rendering and simulation decisions (Bible 16 Pillar 5, ADR 0039). Rendering only: visibility, LOD tier, shadow
 * casters, post-processing, particle/vegetation budgets and AI decision cadence. Logical world state — nav, physics,
 * surface/weather fields, ledger rewards, creature paths and saves — is never changed by this class.
 */
import * as THREE from 'three';
import type { Content } from '../core/schema.ts';
import {
  choosePropLod, desiredSimulationActivity, aiDecisionsPerSecond, propImportance,
  type AdaptiveConfig, type LodLevel, type SimulationActivity,
} from '../core/adaptivePolicy.ts';
import { effectiveParticleScale } from '../core/runtimePolicy.ts';
import type { WorldViewProfile } from '../core/worldCameraMath.ts';
import type { PropView } from '../render/props.ts';
import type { TileView } from '../render/terrain.ts';
import type { PocketWorld } from './world.ts';

export interface AgentActivityReport {
  id: string;
  name: string;
  level: SimulationActivity;
  visible: boolean;
  distance: number;
  pending: boolean;
  aiInterval: number;
}

export interface AdaptiveReport {
  profile: WorldViewProfile;
  visibleChunks: number;
  totalChunks: number;
  visibleHabitats: number;
  totalHabitats: number;
  lod0: number;
  lod1: number;
  lod2: number;
  culledChunks: number;
  shadowCasters: number;
  shadowsAllowed: boolean;
  postEnabled: boolean;
  particleScale: number;
  vegetationScale: number;
  activeHabitatId: string | null;
  simulation: { high: number; reduced: number; dormant: number };
  agents: AgentActivityReport[];
  /** True when overview LOD budgets are applied: world profile OR visible coverage reached the world-view tile threshold. */
  overviewActive: boolean;
  overviewReason: 'world-profile' | 'visible-coverage' | 'none';
}

const DEFAULT_CONFIG: AdaptiveConfig = {
  overview: { cullMargin: 0.8, lod1BelowPx: 24, hideBelowPx: 14, hysteresisPx: 3, minDwellSeconds: 0.8, particleScale: 0.3, vegetationScale: 0.18, shadows: false, post: false },
  simulation: { activeRadius: 5.5, reducedDecisionHz: 6, dormantDecisionHz: 1, keepPhysicsEveryTick: true },
};

export function adaptiveConfigFromContent(content: Pick<Content, 'environment'>): AdaptiveConfig {
  const cfg = (content.environment as unknown as { adaptive?: Partial<AdaptiveConfig> }).adaptive;
  return {
    overview: { ...DEFAULT_CONFIG.overview, ...(cfg?.overview ?? {}) },
    simulation: { ...DEFAULT_CONFIG.simulation, ...(cfg?.simulation ?? {}) },
  };
}

interface PropState {
  lod: LodLevel;
  changedAt: number;
  importance: number;
  height: number;
  meshes: { mesh: THREE.Mesh; cast: boolean }[];
}

interface SimState {
  level: SimulationActivity;
  since: number;
}

export class AdaptiveRuntime {
  readonly config: AdaptiveConfig;
  /** Effective rendered particle/precipitation budget multiplier (authoritative weather/surfaces keep their state). */
  particleScale = 1;
  vegetationScale = 1;
  /** Environmental effect scalar (vegetation sway / ambience) and water ripple quality scalar from the active graphics budget. */
  effectScale = 1;
  waterScale = 1;
  postEnabled = true;
  report!: AdaptiveReport;

  private props = new Map<PropView, PropState>();
  /** Prop order for the finite dynamic shadow-caster budget: important / tall props first, deterministic. */
  private casterOrder: PropView[] = [];
  private tiles = new Map<TileView, { mesh: THREE.Mesh; cast: boolean }[]>();
  private sim = new Map<string, SimState>();
  private scatterSignature = '';
  private densitySignature = '';
  private shadowMode: boolean | null = null;
  private lastShadowFocus = { x: NaN, z: NaN, radius: NaN };
  private tmpVec = new THREE.Vector3();
  private tmpBox = new THREE.Box3();
  private attached = false;
  private simPending: { counts: { high: number; reduced: number; dormant: number }; agents: AgentActivityReport[] } = { counts: { high: 0, reduced: 0, dormant: 0 }, agents: [] };
  private readonly host: PocketWorld;
  /** Visible-tile threshold from environment.camera.world.worldMinVisible: reaching it applies the overview LOD budget. */
  private readonly overviewTileThreshold: number;

  constructor(host: PocketWorld, content: Pick<Content, 'environment'>) {
    this.host = host;
    this.config = adaptiveConfigFromContent(content);
    this.overviewTileThreshold = (content.environment.camera as unknown as { world?: { worldMinVisible?: number } }).world?.worldMinVisible ?? 22;
    this.report = this.emptyReport('habitat');
  }

  private emptyReport(profile: WorldViewProfile): AdaptiveReport {
    return {
      profile, visibleChunks: 0, totalChunks: 0, visibleHabitats: 0, totalHabitats: 0, lod0: 0, lod1: 0, lod2: 0, culledChunks: 0,
      shadowCasters: 0, shadowsAllowed: false, postEnabled: true, particleScale: 1, vegetationScale: 1, activeHabitatId: null,
      simulation: { high: 0, reduced: 0, dormant: 0 }, agents: [], overviewActive: false, overviewReason: 'none',
    };
  }

  /** (Re)attach after a world/chunk/scatter rebuild. Caches original castShadow flags and prop heights once. */
  attach(): void {
    this.props.clear();
    this.tiles.clear();
    this.casterOrder = [];
    this.scatterSignature = '';
    this.densitySignature = '';
    this.shadowMode = null;
    this.lastShadowFocus = { x: NaN, z: NaN, radius: NaN };
    for (const p of this.host.props) {
      const meshes: { mesh: THREE.Mesh; cast: boolean }[] = [];
      p.group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) meshes.push({ mesh, cast: !!mesh.castShadow });
      });
      p.group.updateWorldMatrix(true, true);
      const box = this.tmpBox.setFromObject(p.group, true);
      const height = Math.max(0.05, box.max.y - box.min.y);
      this.props.set(p, { lod: 0, changedAt: 0, importance: propImportance(p.def as never), height, meshes });
    }
    this.casterOrder = [...this.props.keys()].sort((a, b) => {
      const sa = this.props.get(a)!, sb = this.props.get(b)!;
      return sb.importance - sa.importance || sb.height - sa.height || a.tileId.localeCompare(b.tileId) || a.slotId.localeCompare(b.slotId);
    });
    for (const tile of this.host.tiles) {
      const meshes: { mesh: THREE.Mesh; cast: boolean }[] = [];
      tile.group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) meshes.push({ mesh, cast: !!mesh.castShadow });
      });
      this.tiles.set(tile, meshes);
    }
    this.sim.clear();
    this.attached = true;
    this.report = this.emptyReport('habitat');
  }

  /** Quality changes rebuild scatter without replacing the prop or tile meshes.
   * Keep the original caster flags even if Low or overview has suppressed every live caster.
   */
  refreshScatter(): void {
    this.scatterSignature = '';
    this.densitySignature = '';
  }

  /** Called once per frame before agents update: sets AI activity and effective particle/vegetation budgets. */
  beforeUpdate(_dt: number): void {
    if (!this.attached) return;
    const w = this.host;
    const cam = w.camera;
    const profile = w.worldCamera.profile;
    const ov = this.config.overview;
    this.particleScale = effectiveParticleScale(w.graphics.particleDensity, profile, w.graphics.overviewParticleScale);
    this.effectScale = w.graphics.effectComplexity;
    this.waterScale = w.graphics.waterComplexity;
    w.particles.scale = this.particleScale;
    const simCfg = this.config.simulation;
    const target = w.worldCamera.target;
    const now = performance.now();
    const counts = { high: 0, reduced: 0, dormant: 0 };
    const agents: AgentActivityReport[] = [];
    for (const a of w.agents) {
      this.tmpVec.set(a.pos.x, a.pos.y + 0.5, a.pos.z).project(cam);
      const visible = this.tmpVec.z > -1 && this.tmpVec.z < 1 && Math.abs(this.tmpVec.x) <= 1.08 && Math.abs(this.tmpVec.y) <= 1.08;
      const distance = Math.hypot(a.pos.x - target.x, a.pos.z - target.z);
      const pending = (w.playerTarget !== null && a === w.agents[0]) || w.worldCamera.followId === a.id || a.jumpPhase !== 'grounded';
      const desired = desiredSimulationActivity({ visible, distance, pending, moving: false, activeRadius: simCfg.activeRadius });
      let st = this.sim.get(a.id);
      if (!st) { st = { level: desired, since: now }; this.sim.set(a.id, st); }
      if (desired !== st.level) {
        const urgent = desired === 'high' || pending;
        // promote immediately; demote only after a short dwell so pans/zoom do not flap the AI cadence.
        if (urgent || now - st.since >= 1500) { st.level = desired; st.since = now; }
      }
      a.simLevel = st.level;
      a.aiInterval = st.level === 'high' ? 0 : 1 / Math.max(0.1, aiDecisionsPerSecond(st.level, simCfg));
      counts[st.level]++;
      agents.push({ id: a.id, name: a.name, level: st.level, visible, distance: +distance.toFixed(2), pending, aiInterval: +a.aiInterval.toFixed(3) });
    }
    this.simPending = { counts, agents };
  }

  private setOverviewShadows(allowed: boolean): void {
    if (this.shadowMode === allowed) return;
    this.shadowMode = allowed;
    for (const [, list] of this.tiles) for (const m of list) m.mesh.castShadow = allowed && m.cast;
    // Prop casters are assigned separately under the finite per-quality shadowCasterBudget.
    for (const [, st] of this.props) for (const m of st.meshes) m.mesh.castShadow = false;
  }

  /** Called at the start of PocketWorld.render(): culls chunk groups, chooses prop LOD, budgets scatter/particles/shadows. */
  beforeRender(): void {
    if (!this.attached) return;
    const w = this.host;
    const cam = w.camera;
    cam.updateMatrixWorld(true);
    const now = performance.now();
    const ov = this.config.overview;
    const profile = w.worldCamera.profile;
    this.vegetationScale = profile === 'world' ? w.graphics.overviewVegetationScale : 1;

    // Tile-chunk visibility: one oriented orthographic frustum test against chunk bounds expanded by cullMargin.
    const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    let visibleChunks = 0;
    let tightVisibleChunks = 0;
    const visibleHabitats = new Set<string>();
    let lod0 = 0, lod1 = 0, lod2 = 0, culledChunks = 0;
    for (const ch of w.chunks) {
      this.tmpBox.copy(ch.bounds).expandByScalar(ov.cullMargin);
      const visible = frustum.intersectsBox(this.tmpBox);
      if (frustum.intersectsBox(ch.bounds)) tightVisibleChunks++;
      ch.visible = visible;
      ch.tile.group.visible = visible;
      if (visible) { visibleChunks++; visibleHabitats.add(ch.habitatId); } else culledChunks++;
    }
    // Effective overview is decided by coverage, not only by the profile label: a connected 2×2 world's habitat-fit
    // framing can see most of the 36 tiles (and in a portrait-like viewport nearly all of them). Applying the overview
    // prop/scatter/shadows budget whenever the visible coverage reaches the world-view tile threshold prevents a
    // "habitat" label from rendering 35 chunks of full-quality props plus their shadow pass (measured Studio high:
    // 1,946 calls / 6.30M tris vs 1,254 / 3.39M for the explicit world overview on the same world).
    // Count without the culling margin for the budget decision: the margin exists to avoid popping chunks at the edge,
    // not to classify a close-up as an overview. This keeps the adaptive decision aligned with camera.visibleTiles.
    const overviewActive = profile === 'world' || tightVisibleChunks >= this.overviewTileThreshold;
    this.particleScale = effectiveParticleScale(w.graphics.particleDensity, overviewActive ? 'world' : profile, w.graphics.overviewParticleScale);
    this.effectScale = w.graphics.effectComplexity * (overviewActive ? w.graphics.overviewParticleScale : 1);
    this.waterScale = w.graphics.waterComplexity * (overviewActive ? w.graphics.overviewParticleScale : 1);
    w.particles.scale = this.particleScale;
    this.vegetationScale = overviewActive ? w.graphics.overviewVegetationScale : 1;
    this.postEnabled = !overviewActive || w.graphics.postProcessing;
    const shadowsAllowed = w.graphics.shadows && (!overviewActive || w.graphics.overviewShadows);
    for (const [h, st] of this.props) {
      const ch = w.chunks.find((c) => c.tileId === h.tileId);
      const visible = !ch || ch.visible;
      if (!visible) {
        if (h.group.visible) h.group.visible = false;
        st.lod = 2;
        for (const m of st.meshes) m.mesh.castShadow = false;
        lod2++;
        continue;
      }
      if (!overviewActive) {
        // Habitat / close-up preserve every visible prop at LOD0 and the tier's shadow flags.
        if (!h.group.visible) h.group.visible = true;
        if (st.lod !== 0) { st.lod = 0; st.changedAt = now; }
        lod0++;
        continue;
      }
      const px = w.worldCamera.pixelHeight(st.height);
      const next = choosePropLod({
        projectedPx: px, importance: st.importance, profile: 'world', prev: st.changedAt ? st.lod : undefined, prevAt: st.changedAt, now,
        lod1BelowPx: w.graphics.lod1BelowPx, hideBelowPx: w.graphics.hideBelowPx, hysteresisPx: w.graphics.hysteresisPx, minDwellSeconds: ov.minDwellSeconds,
      });
      if (next !== st.lod || !st.changedAt) { st.lod = next; st.changedAt = now; }
      const draw = next < 2;
      if (h.group.visible !== draw) h.group.visible = draw;
      if (next === 0) lod0++; else if (next === 1) lod1++; else lod2++;
    }
    if (!overviewActive) {
      // restore props hidden by a previous world overview and normal-tier shadow flags
      for (const [h, st] of this.props) {
        const ch = w.chunks.find((c) => c.tileId === h.tileId);
        if ((!ch || ch.visible) && !h.group.visible) h.group.visible = true;
        if (ch && !ch.visible && h.group.visible) h.group.visible = false;
      }
    }
    this.setOverviewShadows(shadowsAllowed);
    // Finite dynamic shadow-caster budget: assign prop casters in importance order up to the active budget.
    // Tiles keep their own cast flags via setOverviewShadows; LOD1/LOD2, culled groups and everything when shadows
    // are disabled cast nothing. In Low (shadows off) budget is 0; High's 4096 effectively includes every prop.
    let budgetLeft = shadowsAllowed ? Math.max(0, w.graphics.shadowCasterBudget) : 0;
    for (const p of this.casterOrder) {
      const st = this.props.get(p)!;
      for (const m of st.meshes) {
        if (m.cast && st.lod === 0 && p.group.visible && budgetLeft > 0) {
          m.mesh.castShadow = true;
          budgetLeft--;
        } else m.mesh.castShadow = false;
      }
    }

    // Scatter clusters: cull by habitat visibility; overview draws an even subset per cluster.
    const sig = [...visibleHabitats].sort().join(',');
    if (sig !== this.scatterSignature) {
      this.scatterSignature = sig;
      w.scatter.setVisibility((id) => visibleHabitats.has(id));
    }
    const dsig = `${this.vegetationScale}`;
    if (dsig !== this.densitySignature) {
      this.densitySignature = dsig;
      w.scatter.setDensity(this.vegetationScale);
    }

    // Adaptive local shadow focus: centre the sun's orthographic shadow camera on the viewed area (close/habitat).
    if (shadowsAllowed && !overviewActive) {
      const t = w.worldCamera.target;
      const radius = Math.min(15, Math.max(4.5, w.worldCamera.viewHeight * 0.62));
      const last = this.lastShadowFocus;
      if (!Number.isFinite(last.x) || Math.hypot(t.x - last.x, t.z - last.z) > 0.35 || Math.abs(radius - last.radius) > 0.4) {
        this.lastShadowFocus = { x: t.x, z: t.z, radius };
        w.lights.setShadowFocus(this.tmpVec.set(t.x, 0, t.z), radius);
      }
    }

    const pending = this.simPending;
    const at = w.worldCamera.activeHabitatId;
    let shadowCasters = 0;
    if (shadowsAllowed) {
      for (const [, st] of this.props) for (const m of st.meshes) if (m.mesh.castShadow) shadowCasters++;
      for (const [, list] of this.tiles) for (const m of list) if (m.mesh.castShadow) shadowCasters++;
    }
    this.report = {
      profile, visibleChunks, totalChunks: w.chunks.length, visibleHabitats: visibleHabitats.size, totalHabitats: w.habitats.length,
      lod0, lod1, lod2, culledChunks, shadowCasters, shadowsAllowed: shadowsAllowed && !overviewActive, postEnabled: this.postEnabled,
      particleScale: +this.particleScale.toFixed(3), vegetationScale: +this.vegetationScale.toFixed(3), activeHabitatId: at,
      simulation: pending?.counts ?? { high: 0, reduced: 0, dormant: 0 }, agents: pending?.agents ?? [],
      overviewActive, overviewReason: profile === 'world' ? 'world-profile' : overviewActive ? 'visible-coverage' : 'none',
    };
  }

  /** Read-only snapshot for the World Scalability Lab, HUD and exported benchmarks. */
  probe(): AdaptiveReport {
    return this.report;
  }

  /** Per-prop LOD snapshot for the Lab overlay (LOD0 full, LOD1 cheaper tier, LOD2 culled). Read-only. */
  snapshotProps(): { key: string; tileId: string; slotId: string; objectId: string; category: string; lod: LodLevel; visible: boolean; projectedPx: number; importance: number; x: number; y: number; z: number }[] {
    const w = this.host;
    const out: { key: string; tileId: string; slotId: string; objectId: string; category: string; lod: LodLevel; visible: boolean; projectedPx: number; importance: number; x: number; y: number; z: number }[] = [];
    for (const [p, st] of this.props) {
      out.push({ key: `${p.tileId}.${p.slotId}`, tileId: p.tileId, slotId: p.slotId, objectId: p.objectId, category: p.def.category, lod: p.group.visible ? st.lod : 2, visible: p.group.visible, projectedPx: +w.worldCamera.pixelHeight(st.height).toFixed(1), importance: st.importance, x: p.slot.pos[0], y: p.slot.pos[1], z: p.slot.pos[2] });
    }
    return out;
  }

}
