/**
 * Centralised orthographic World Camera Controller (Bible chapter 16, ADR 0038).
 *
 * One camera for Studio + Desktop gameplay. Fixed elevated front-biased three-quarter perspective (yaw/pitch from the
 * approved Hero 3/4 composition in content). Free, smoothly damped world-space pan + zoom, cursor-centred zoom,
 * dynamic zoom-dependent pan bounds, aspect-aware fitting, focus habitat / focus creature, reset, and save/restore.
 *
 * There is deliberately NO player rotation or tilt API. `setAuthoringAngles` exists only so Studio authoring tools and
 * legacy evidence captures can look from another side; the desktop runtime never calls it and no pointer/key gesture
 * is bound to it.
 */
import * as THREE from 'three';
import {
  CAMERA_EYE_DISTANCE, CAMERA_FAR, CAMERA_NEAR,
  cameraBasis, clampPanTarget, classifyViewProfile, fitViewHeight, panTargetForDrag, parseCameraState,
  projectedPixelHeight, roundCameraState, zoomTargetForCursor,
  type CameraBasis, type CameraState, type WorldViewProfile,
} from '../core/worldCameraMath.ts';

export interface WorldCameraConfig {
  yawDeg: number;
  pitchDeg: number;
  margin: number;
  panMargin: number;
  damping: number;
  panDamping: number;
  closeHeightFactor: number;
  worldHeightFactor: number;
  closeVisibleMax: number;
  worldMinVisible: number;
  hysteresisTiles: number;
  zoomOutMax: number;
  minZoomIn: number;
  eyeDistance?: number;
}

export interface WorldCameraHabitat {
  id: string;
  label: string;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  fitPoints: THREE.Vector3[];
}

export interface WorldCameraWorldInput {
  bounds: THREE.Box3;
  fitPoints: THREE.Vector3[];
  habitats: WorldCameraHabitat[];
  chunks: { id: string; bounds: THREE.Box3 }[];
  defaultHabitatId?: string;
}

export interface CameraPerfSample {
  visibleTiles: number;
  projectedPxPerMetre: number;
  followId: string | null;
}

export class WorldCameraController {
  readonly camera: THREE.OrthographicCamera;
  yawDeg: number;
  pitchDeg: number;
  readonly config: WorldCameraConfig;
  basis: CameraBasis;

  /** Current damped state (the camera renders from this). */
  readonly target = new THREE.Vector3();
  readonly desiredTarget = new THREE.Vector3();
  viewHeight = 10;
  desiredViewHeight = 10;
  profile: WorldViewProfile = 'habitat';
  activeHabitatId: string | null = null;
  followId: string | null = null;

  width = 1;
  height = 1;
  pixelRatio = 1;
  visibleTiles = 0;

  bounds = new THREE.Box3(new THREE.Vector3(-3, 0, -3), new THREE.Vector3(3, 1, 3));
  private fitPoints: THREE.Vector3[] = [];
  private habitats: WorldCameraHabitat[] = [];
  private chunks: { id: string; bounds: THREE.Box3 }[] = [];
  private defaultHabitatId: string | null = null;
  /** Last habitat the user explicitly focused (or the default): habitat profile returns here rather than the nearest box at a world-centre target. */
  private lastHabitatId: string | null = null;
  /** A one-habitat world has no distinct "whole world" overview: its default is the habitat view. */
  private overviewAvailable = false;
  /** First real viewport size wins: the initial fit is computed at the actual aspect instead of a placeholder 1×1. */
  private initialFitPending = false;

  habitatHeight = 10;
  worldHeight = 10;
  closeHeight = 5;
  minHeight = 3.5;
  maxHeight = 13.5;
  defaultHeight = 10;
  readonly defaultTarget = new THREE.Vector3();
  private followResolver: ((id: string) => THREE.Vector3 | null) | null = null;
  private readonly frustum = new THREE.Frustum();
  private readonly projScreen = new THREE.Matrix4();
  private readonly ray = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly tmp = new THREE.Vector3();
  private readonly box = new THREE.Box3();
  private worldReady = false;
  revision = 0;
  /** Last measured projected pixels per world metre (for the Lab / adaptive runtime). */
  pixelsPerMetre = 1;
  /** Screen pixels on the right covered by a side panel (Max layout). The view centre slides into the free area; the
   *  player's camera state (target, zoom, follow) is untouched and is not saved with it. Eased, never a jump. */
  /** Fraction of the viewport reserved below the fitted scene. No change to the saved target. */
  dockLift = 0;
  viewInsetRight = 0;
  desiredViewInsetRight = 0;
  setViewInsetRight(px: number): void {
    this.desiredViewInsetRight = Number.isFinite(px) ? Math.max(0, Math.min(this.width * 0.6, px)) : 0;
  }

  constructor(config: WorldCameraConfig) {
    this.config = { ...config };
    this.yawDeg = config.yawDeg;
    this.pitchDeg = config.pitchDeg;
    this.basis = cameraBasis(this.yawDeg, this.pitchDeg);
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, CAMERA_NEAR, CAMERA_FAR);
    this.camera.name = 'world-camera';
    this.camera.userData = { projection: 'orthographic', worldCamera: true };
    this.camera.position.set(0, 10, 10);
    this.camera.lookAt(0, 0, 0);
  }

  setFollowResolver(fn: (id: string) => THREE.Vector3 | null): void {
    this.followResolver = fn;
  }

  /** Register the world bounds, projected fit points and chunk bounds; computes close/habitat/world heights. */
  setWorld(input: WorldCameraWorldInput): void {
    this.bounds.copy(input.bounds);
    this.fitPoints = input.fitPoints;
    this.habitats = input.habitats;
    this.chunks = input.chunks;
    this.defaultHabitatId = input.defaultHabitatId ?? input.habitats[0]?.id ?? null;
    this.lastHabitatId = this.defaultHabitatId;
    this.overviewAvailable = input.habitats.length > 1 || input.chunks.length > 9;
    const aspect = this.aspect;
    this.worldHeight = fitViewHeight(this.fitPoints.map((p) => [p.x, p.y, p.z] as const), this.yawDeg, this.pitchDeg, aspect, this.config.margin).height;
    const defHab = this.habitat(this.defaultHabitatId);
    const defFit = defHab ? fitViewHeight(defHab.fitPoints.map((p) => [p.x, p.y, p.z] as const), this.yawDeg, this.pitchDeg, aspect, this.config.margin) : null;
    this.habitatHeight = defFit?.height ?? this.worldHeight;
    this.defaultHeight = this.habitatHeight;
    if (defFit) this.defaultTarget.set(defFit.target[0], 0, defFit.target[1]);
    else {
      const c = input.bounds.getCenter(new THREE.Vector3());
      this.defaultTarget.set(c.x, 0, c.z);
    }
    this.closeHeight = Math.max(1.6, this.habitatHeight * this.config.closeHeightFactor);
    this.minHeight = Math.max(1.1, this.closeHeight * this.config.minZoomIn);
    this.maxHeight = Math.max(this.habitatHeight * 1.6, this.worldHeight * this.config.zoomOutMax);
    if (!this.worldReady) {
      this.target.copy(this.defaultTarget);
      this.desiredTarget.copy(this.defaultTarget);
      this.viewHeight = this.desiredViewHeight = this.defaultHeight;
      this.worldReady = true;
      this.initialFitPending = true;
    } else {
      this.desiredViewHeight = Math.min(this.maxHeight, Math.max(this.minHeight, this.desiredViewHeight));
      this.desiredTarget.y = 0;
      this.clampDesired();
    }
    this.apply();
    this.revision++;
  }

  private get aspect(): number {
    return this.width / Math.max(1, this.height);
  }

  private habitat(id: string | null): WorldCameraHabitat | undefined {
    return id ? this.habitats.find((h) => h.id === id) : undefined;
  }

  setSize(w: number, h: number, dpr = 1): void {
    const nw = Math.max(1, Math.floor(w)), nh = Math.max(1, Math.floor(h));
    const changed = nw !== this.width || nh !== this.height || dpr !== this.pixelRatio;
    this.width = nw;
    this.height = nh;
    this.pixelRatio = Math.max(0.5, dpr);
    if (!changed) return;
    if (this.worldReady) {
      // aspect changed: recompute fits and clamp the existing framing; never teleport the target.
      this.recomputeFits();
      if (this.initialFitPending) {
        // The world was built before the viewport had its real CSS size (common in Studio mount). Adopt the default
        // framing fitted to the real aspect so the opening view is not cropped by a placeholder 1×1 fit; later aspect
        // changes keep the player's/designer's framing instead.
        this.target.copy(this.defaultTarget);
        this.desiredTarget.copy(this.defaultTarget);
        this.viewHeight = this.desiredViewHeight = this.defaultHeight;
        this.initialFitPending = false;
      }
      this.apply();
    }
  }

  private recomputeFits(): void {
    const aspect = this.aspect;
    this.worldHeight = fitViewHeight(this.fitPoints.map((p) => [p.x, p.y, p.z] as const), this.yawDeg, this.pitchDeg, aspect, this.config.margin).height;
    const defHab = this.habitat(this.defaultHabitatId);
    if (defHab) {
      const f = fitViewHeight(defHab.fitPoints.map((p) => [p.x, p.y, p.z] as const), this.yawDeg, this.pitchDeg, aspect, this.config.margin);
      this.habitatHeight = f.height;
      this.defaultHeight = f.height;
      this.defaultTarget.set(f.target[0], 0, f.target[1]);
    }
    this.closeHeight = Math.max(1.6, this.habitatHeight * this.config.closeHeightFactor);
    this.minHeight = Math.max(1.1, this.closeHeight * this.config.minZoomIn);
    this.maxHeight = Math.max(this.habitatHeight * 1.6, this.worldHeight * this.config.zoomOutMax);
    this.desiredViewHeight = Math.min(this.maxHeight, Math.max(this.minHeight, this.desiredViewHeight));
    this.clampDesired();
  }

  /** Fit a specific habitat (centres its projected fit points) and zoom to its habitat-view height. */
  private fitHabitat(id: string | null): { target: [number, number]; height: number } | null {
    const hab = this.habitat(id);
    if (!hab) return null;
    const f = fitViewHeight(hab.fitPoints.map((p) => [p.x, p.y, p.z] as const), this.yawDeg, this.pitchDeg, this.aspect, this.config.margin);
    return { target: f.target, height: f.height };
  }

  private clampDesired(): void {
    if (!this.worldReady) return;
    const [x, z] = clampPanTarget([this.desiredTarget.x, this.desiredTarget.z], { minX: this.bounds.min.x, maxX: this.bounds.max.x, minZ: this.bounds.min.z, maxZ: this.bounds.max.z }, this.desiredViewHeight, this.aspect, this.yawDeg, this.pitchDeg, this.config.panMargin);
    this.desiredTarget.set(x, 0, z);
  }

  /** True when the orthographic eye is inside the far plane for every corner of the world bounds. */
  private apply(): void {
    const cam = this.camera;
    const aspect = this.aspect;
    const halfH = this.viewHeight / 2, halfW = halfH * aspect;
    const shift = this.width > 0 ? (this.viewInsetRight * halfW) / this.width : 0;
    cam.left = -halfW + shift; cam.right = halfW + shift;
    const lift = this.dockLift * this.viewHeight * Math.min(1, this.viewHeight / this.habitatHeight);
    cam.top = halfH - lift; cam.bottom = -halfH - lift;
    cam.near = CAMERA_NEAR; cam.far = CAMERA_FAR; cam.zoom = 1;
    cam.position.set(
      this.target.x + this.basis.dir[0] * CAMERA_EYE_DISTANCE,
      this.target.y + this.basis.dir[1] * CAMERA_EYE_DISTANCE,
      this.target.z + this.basis.dir[2] * CAMERA_EYE_DISTANCE,
    );
    cam.lookAt(this.target);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    this.pixelsPerMetre = this.height / Math.max(1e-6, this.viewHeight);
  }

  private countVisibleChunks(): number {
    this.projScreen.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projScreen);
    let n = 0;
    for (const c of this.chunks) if (this.frustum.intersectsBox(c.bounds)) n++;
    return n;
  }

  private nearestHabitat(): string | null {
    if (!this.habitats.length) return null;
    let best: string | null = null, bd = Infinity;
    for (const h of this.habitats) {
      const b = h.bounds;
      const dx = this.target.x < b.minX ? b.minX - this.target.x : this.target.x > b.maxX ? this.target.x - b.maxX : 0;
      const dz = this.target.z < b.minZ ? b.minZ - this.target.z : this.target.z > b.maxZ ? this.target.z - b.maxZ : 0;
      const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = h.id; }
    }
    return best;
  }

  /** Advance damping by dt seconds and refresh derived camera state. Never rebuilds the world. */
  step(dt: number): void {
    if (!this.worldReady) return;
    if (this.followId) {
      const p = this.followResolver?.(this.followId);
      if (p) this.desiredTarget.set(p.x, 0, p.z);
      else this.followId = null;
    }
    const d = Math.max(0, Math.min(0.1, dt));
    const kt = 1 - Math.exp(-this.config.panDamping * d);
    const kh = 1 - Math.exp(-this.config.damping * d);
    if (kt >= 1) this.target.copy(this.desiredTarget); else this.target.lerp(this.desiredTarget, kt);
    this.target.y = 0;
    this.viewHeight += (this.desiredViewHeight - this.viewHeight) * kh;
    this.viewInsetRight += (this.desiredViewInsetRight - this.viewInsetRight) * kh;
    if (Math.abs(this.viewInsetRight - this.desiredViewInsetRight) < 0.5) this.viewInsetRight = this.desiredViewInsetRight;
    if (Math.abs(this.viewHeight - this.desiredViewHeight) < 1e-4) this.viewHeight = this.desiredViewHeight;
    this.apply();
    const visible = this.countVisibleChunks();
    this.visibleTiles = visible;
    this.activeHabitatId = this.nearestHabitat();
    this.profile = this.classify(visible);
  }

  private classify(visible: number): WorldViewProfile {
    return classifyViewProfile(visible, this.viewHeight, this.habitatHeight, this.worldHeight, this.profile, {
      closeVisibleMax: this.config.closeVisibleMax,
      worldMinVisible: this.config.worldMinVisible,
      closeHeightFactor: this.config.closeHeightFactor * 1.12,
      // In a single-habitat world, habitat view == whole world; never label the default view "world overview".
      worldHeightFactor: this.overviewAvailable ? this.config.worldHeightFactor : 2,
      hysteresisTiles: this.config.hysteresisTiles,
    });
  }

  /** Snap current state to desired (used on boot / preset / capture). */
  snap(): void {
    if (!this.worldReady) return;
    if (this.followId) {
      const p = this.followResolver?.(this.followId);
      if (p) this.desiredTarget.set(p.x, 0, p.z);
    }
    this.clampDesired();
    this.target.copy(this.desiredTarget);
    this.viewHeight = this.desiredViewHeight;
    this.apply();
    this.visibleTiles = this.countVisibleChunks();
    this.activeHabitatId = this.nearestHabitat();
    this.profile = this.classify(this.visibleTiles);
  }

  /** Free world-space pan from a screen drag in CSS pixels (screen y grows downward). */
  panByPixels(dxPx: number, dyPx: number): void {
    if (!this.worldReady) return;
    if (!this.followId) this.movedSinceRelease = true;
    this.followId = null;
    const [x, z] = panTargetForDrag([this.desiredTarget.x, this.desiredTarget.z], dxPx, dyPx, this.desiredViewHeight, this.height, this.yawDeg, this.pitchDeg);
    this.desiredTarget.set(x, 0, z);
    this.clampDesired();
    this.revision++;
  }

  /**
   * Move the desired ground target to a world point (clamped to the authored pan bounds) without changing yaw, pitch
   * or height. Used by scripted camera paths/acceptance tours and deterministic captures; player pan/focus use their
   * own pointer/keyboard paths and all clamp through the same bounds.
   */
  setDesiredTarget(x: number, z: number): void {
    if (!this.worldReady) return;
    this.followId = null;
    this.desiredTarget.set(x, 0, z);
    this.clampDesired();
    this.revision++;
  }

  /** NDC cursor position (-1..1, y up) → world point on the y = 0 plane. */
  screenToGround(ndcX: number, ndcY: number, out = new THREE.Vector3()): THREE.Vector3 {
    this.ray.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const hit = this.ray.ray.intersectPlane(this.groundPlane, out);
    if (hit) return out;
    return out.copy(this.target);
  }

  /** Zoom by a multiplicative factor (>1 zoom out, <1 zoom in), keeping the world under the cursor fixed when given. */
  zoomBy(factor: number, ndcX?: number, ndcY?: number): void {
    if (!this.worldReady || !Number.isFinite(factor) || factor <= 0) return;
    const oldH = this.desiredViewHeight;
    const newH = Math.min(this.maxHeight, Math.max(this.minHeight, oldH * factor));
    if (Math.abs(newH - oldH) < 1e-5) return;
    if (!this.followId) this.movedSinceRelease = true;
    if (!this.followId && ndcX !== undefined && ndcY !== undefined) {
      const anchor = this.screenToGround(ndcX, ndcY, new THREE.Vector3());
      // Use the *current* displayed camera for the anchor; the target adjustment below uses the desired step.
      const [x, z] = zoomTargetForCursor([this.desiredTarget.x, this.desiredTarget.z], [anchor.x, anchor.z], oldH, newH, this.yawDeg, this.pitchDeg);
      this.desiredTarget.set(x, 0, z);
    }
    this.desiredViewHeight = newH;
    this.clampDesired();
    this.revision++;
  }

  /** Zoom to an absolute orthographic view height (closeHeight / habitatHeight / worldHeight etc). */
  zoomTo(height: number, snap = false): void {
    if (!this.worldReady) return;
    this.desiredViewHeight = Math.min(this.maxHeight, Math.max(this.minHeight, height));
    this.clampDesired();
    if (snap) this.snap();
    this.revision++;
  }

  focusHabitat(id: string, snap = false): void {
    const fit = this.fitHabitat(id);
    if (!fit) return;
    this.lastHabitatId = id;
    this.followId = null;
    this.desiredTarget.set(fit.target[0], 0, fit.target[1]);
    this.desiredViewHeight = fit.height;
    this.clampDesired();
    if (snap) this.snap();
    this.revision++;
  }

  /** The player's last manual view, remembered when a follow starts so Companion/follow can hand it back. */
  private manualView: CameraState | null = null;
  /** The player moved the free camera after a follow was released: a later follow must remember the new view. */
  private movedSinceRelease = false;

  /** True while a remembered manual view exists to resume. */
  get canResumeManualView(): boolean {
    return this.manualView !== null;
  }

  /**
   * Leave follow and go back to exactly the view the player had before following (target + zoom), or the habitat
   * view if there is none. Never snaps by default: the same damped interpolation as every other camera move.
   */
  resumeManualView(snap = false): void {
    const m = this.manualView;
    this.manualView = null;
    if (m) this.restoreState(m, snap);
    else this.reset(snap);
  }

  /** Stop following without moving: the camera stays where it is and becomes freely pannable again. */
  stopFollow(): void {
    if (!this.followId) return;
    this.followId = null;
    this.revision++;
  }

  /** Centre on a creature; optionally follow it (panning cancels follow). */
  focusCreature(id: string, follow = true, snap = false): boolean {
    const p = this.followResolver?.(id);
    if (!p) return false;
    // Remember the manual view the first time follow starts (not on retargeting between followed creatures).
    // A stop-then-follow without moving the camera keeps the view from before the first follow; moving it makes the new view "mine".
    if (follow && !this.followId && this.worldReady && (!this.manualView || this.movedSinceRelease)) this.manualView = this.saveState();
    if (follow) this.movedSinceRelease = false;
    this.followId = follow ? id : null;
    this.desiredTarget.set(p.x, 0, p.z);
    this.desiredViewHeight = Math.min(this.closeHeight, Math.max(this.minHeight, this.closeHeight));
    this.clampDesired();
    if (snap) this.snap();
    this.revision++;
    return true;
  }

  /** World overview: all connected tiles simultaneously, centred. */
  focusWorld(snap = false): void {
    if (!this.worldReady) return;
    this.movedSinceRelease = true;
    this.followId = null;
    const f = fitViewHeight(this.fitPoints.map((p) => [p.x, p.y, p.z] as const), this.yawDeg, this.pitchDeg, this.aspect, this.config.margin);
    this.desiredTarget.set(f.target[0], 0, f.target[1]);
    this.desiredViewHeight = f.height;
    this.clampDesired();
    if (snap) this.snap();
    this.revision++;
  }

  /** One of the three quality/composition references; transitions continuously through the same camera. */
  setProfile(profile: WorldViewProfile, snap = false): void {
    if (profile === 'world') { this.focusWorld(snap); return; }
    if (profile === 'close') {
      this.followId = null;
      this.desiredViewHeight = this.closeHeight;
      this.clampDesired();
      if (snap) this.snap();
      this.revision++;
      return;
    }
    const id = this.lastHabitatId ?? this.activeHabitatId ?? this.defaultHabitatId;
    if (id) this.focusHabitat(id, snap);
    else this.focusWorld(snap);
  }

  /** Return to the default gameplay view (primary/default habitat at habitat-fit height). */
  reset(snap = false): void {
    this.movedSinceRelease = true;
    this.followId = null;
    this.lastHabitatId = this.defaultHabitatId;
    if (this.defaultHabitatId) {
      const fit = this.fitHabitat(this.defaultHabitatId);
      if (fit) {
        this.desiredTarget.set(fit.target[0], 0, fit.target[1]);
        this.desiredViewHeight = fit.height;
      }
    } else {
      this.desiredTarget.copy(this.defaultTarget);
      this.desiredViewHeight = this.defaultHeight;
    }
    this.clampDesired();
    if (snap) this.snap();
    this.revision++;
  }

  saveState(): CameraState {
    return roundCameraState({ version: 1, x: this.desiredTarget.x, z: this.desiredTarget.z, viewHeight: this.desiredViewHeight });
  }

  /** Restore a persisted state, clamped to the current world/zoom bounds. Returns false for malformed/old state. */
  restoreState(raw: unknown, snap = false): boolean {
    const s = parseCameraState(raw);
    if (!s) return false;
    this.followId = null;
    this.desiredViewHeight = Math.min(this.maxHeight, Math.max(this.minHeight, s.viewHeight));
    this.desiredTarget.set(s.x, 0, s.z);
    this.clampDesired();
    if (snap) this.snap();
    this.revision++;
    return true;
  }

  /** Current camera target (kept for Studio read-only tools). */
  get cameraTarget(): THREE.Vector3 {
    return this.target;
  }

  /** Normalised zoom relative to the habitat-fit height (1 = habitat view; >1 closer). */
  get zoom(): number {
    return this.habitatHeight / Math.max(1e-6, this.desiredViewHeight);
  }

  /** Screen-space projected height of a world-space vertical extent, in CSS pixels. */
  pixelHeight(worldMetres: number): number {
    return projectedPixelHeight(worldMetres, this.viewHeight, this.height);
  }

  /**
   * Studio authoring ONLY: look from another fixed orientation for inspection/captures. Not bound to any desktop
   * gesture and never called by the player runtime. The projection stays orthographic.
   */
  setAuthoringAngles(yawDeg: number, pitchDeg: number): void {
    this.yawDeg = yawDeg;
    this.pitchDeg = pitchDeg;
    this.basis = cameraBasis(yawDeg, pitchDeg);
    if (this.worldReady) { this.recomputeFits(); this.apply(); this.revision++; }
  }

  resetAuthoringAngles(): void {
    this.setAuthoringAngles(this.config.yawDeg, this.config.pitchDeg);
  }

  /** Read-only diagnostic snapshot for the World Scalability Lab and evidence tools. */
  probe(): {
    projection: string; yawDeg: number; pitchDeg: number; target: [number, number, number]; viewHeight: number;
    desiredViewHeight: number; profile: WorldViewProfile; visibleTiles: number; totalChunks: number; activeHabitatId: string | null;
    followId: string | null; zoom: number; pixelsPerMetre: number; habitatHeight: number; worldHeight: number; closeHeight: number;
    minHeight: number; maxHeight: number; viewport: [number, number]; state: CameraState;
  } {
    return {
      projection: 'orthographic', yawDeg: this.yawDeg, pitchDeg: this.pitchDeg,
      target: [this.target.x, this.target.y, this.target.z], viewHeight: this.viewHeight, desiredViewHeight: this.desiredViewHeight,
      profile: this.profile, visibleTiles: this.visibleTiles, totalChunks: this.chunks.length, activeHabitatId: this.activeHabitatId,
      followId: this.followId, zoom: +this.zoom.toFixed(3), pixelsPerMetre: +this.pixelsPerMetre.toFixed(3),
      habitatHeight: +this.habitatHeight.toFixed(3), worldHeight: +this.worldHeight.toFixed(3), closeHeight: +this.closeHeight.toFixed(3),
      minHeight: +this.minHeight.toFixed(3), maxHeight: +this.maxHeight.toFixed(3), viewport: [this.width, this.height], state: this.saveState(),
    };
  }
}

export function cameraConfigFromContent(world: {
  yaw: number; pitch: number; margin: number; panMargin: number; damping: number; panDamping: number;
  closeHeightFactor: number; worldHeightFactor: number; closeVisibleMax: number; worldMinVisible: number;
  hysteresisTiles: number; zoomOutMax: number; minZoomIn: number;
}): WorldCameraConfig {
  return {
    yawDeg: world.yaw, pitchDeg: world.pitch, margin: world.margin, panMargin: world.panMargin,
    damping: world.damping, panDamping: world.panDamping, closeHeightFactor: world.closeHeightFactor,
    worldHeightFactor: world.worldHeightFactor, closeVisibleMax: world.closeVisibleMax, worldMinVisible: world.worldMinVisible,
    hysteresisTiles: world.hysteresisTiles, zoomOutMax: world.zoomOutMax, minZoomIn: world.minZoomIn,
  };
}
