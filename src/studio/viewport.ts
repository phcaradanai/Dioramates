/**
 * Studio viewport: the shared PocketWorld (exactly the desktop runtime) plus editor-only tooling:
 * orbit camera, selection, a transform gizmo for slot objects, nav / edge / POI / path overlays,
 * an A* path test, a creature variant lineup and clean captures for review candidates.
 * Every edit goes through the Store (content), never into the world directly.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { PocketWorld, type PickResult } from '../world/world.ts';
import { checkConnections, objectGroundAnchor, rotateLocal, SIDE_DIR, slotAnchorOriginOffset, tileKey, type EdgeReport, type ResolvedTile } from '../core/tiles.ts';
import type { NavCell } from '../core/nav.ts';
import { restPose, sampleClip } from '../core/anim.ts';
import { CurletRig } from '../render/creature.ts';
import type { PropView } from '../render/props.ts';
import type { Store } from './store.ts';
import { patchSlot } from './sceneOps.ts';
import { h } from './ui.ts';
import { ScaleReference } from './scaleRef.ts';
import { PHYS_COLORS } from './panels/physical.ts';

export interface Overlays {
  nav: boolean;
  edges: boolean;
  pois: boolean;
  path: boolean;
  colliders: boolean;
  contacts: boolean;
}

export interface PathTestResult {
  from: NavCell;
  to: NavCell;
  cells: NavCell[] | null;
  length: number;
  tiles: string[];
}

// editor-only colours (not game content)
const COL = { walk: 0x74c98a, blocked: 0xf2a15c, water: 0x5fb2ea, solid: 0x9f978e, ok: 0x4fc77a, bad: 0xf04e6e, sel: 0xffc94d, anchor: 0xa98af0, pond: 0x55c6e6, path: 0xff6fbf, test: 0x6f55ff, slot: 0xffffff };

export class Viewport {
  readonly world: PocketWorld;
  readonly controls: OrbitControls;
  readonly gizmo: TransformControls;
  readonly canvas: HTMLCanvasElement;
  readonly host: HTMLElement;
  readonly labelLayer: HTMLElement;
  overlays: Overlays = { nav: false, edges: true, pois: false, path: false, colliders: false, contacts: false };
  paused = false;
  speed = 1;
  interact: 'edit' | 'play' = 'edit';
  gizmoMode: 'translate' | 'rotate' = 'translate';
  snap = true;
  edgeReport: EdgeReport[] = [];
  pathTestOn = false;
  pathResult: PathTestResult | null = null;
  lineupOn = false;
  /** Scale Reference Mode: metric ruler and grid, the calibration human, bounding dimensions (ADR 0022) */
  readonly scale: ScaleReference;
  /** Editor-only spatial validation overlays (footprints, colliders, canopy, nav clearance); owned by the Spatial Inspector */
  readonly spatialGroup = new THREE.Group();
  /** Live gizmo preview for the Spatial Inspector (null when the drag ends) */
  onGizmoDrag: ((info: { tile: string; slot: string; x: number; z: number; yaw: number; mode: 'translate' | 'rotate' } | null) => void) | null = null;
  readonly frameHooks = new Set<(dt: number) => void>();
  onPathTest: (r: PathTestResult | null) => void = () => {};
  onGroundAction: ((point: THREE.Vector3) => void) | null = null;
  onPick: (r: PickResult) => void = () => {};
  private store: Store;
  private tools = new THREE.Group();
  private overlayRoot = new THREE.Group();
  private selRoot = new THREE.Group();
  private slotMarkers: THREE.Mesh[] = [];
  private presenting = false;
  private proxy = new THREE.Object3D();
  private navMesh: THREE.InstancedMesh | null = null;
  private poiMesh: THREE.InstancedMesh | null = null;
  private edgeGroup = new THREE.Group();
  /** collider wireframes for the physical diagnostics overlay (built only while it is on) */
  private colliderGroup = new THREE.Group();
  private capsuleGroup = new THREE.Group();
  private contactGroup = new THREE.Group();
  private contactDot = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), new THREE.MeshBasicMaterial({ depthTest: false, transparent: true }));
  private contactDir = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ depthTest: false, transparent: true }));
  private contactLabel = h('div', { class: 'vp-label' });
  /** panels refresh their overlay checkboxes through this when a toggle flips anywhere */
  readonly overlayListeners = new Set<() => void>();
  private pathLine: THREE.Line;
  private testLine: THREE.Line;
  private testMarks = new THREE.Group();
  private creatureRing: THREE.Mesh;
  private lineup = new THREE.Group();
  /** null = whole row, otherwise the index of the creature in portrait framing */
  private lineupFrame: number | null = null;
  private lineupRigs: { rig: CurletRig; id: string; label: HTMLElement }[] = [];
  private stage: THREE.Mesh | null = null;
  private last = performance.now();
  private down: { x: number; y: number; onGizmo: boolean } | null = null;
  private panDrag: { x: number; y: number; lx: number; ly: number; moved: boolean; button: number } | null = null;
  private hovering: PickResult = { kind: 'none' };
  private lastHover = 0;
  private raf = 0;
  private fpsEma = 60;
  private frameEma = 16;
  private simEma = 1;
  private pathFrom: NavCell | null = null;

  constructor(host: HTMLElement, store: Store) {
    this.host = host;
    this.store = store;
    this.canvas = h('canvas', { class: 'vp-canvas' });
    this.labelLayer = h('div', { class: 'vp-labels' });
    host.append(this.canvas, this.labelLayer);
    this.contactLabel.style.display = 'none';
    this.labelLayer.append(this.contactLabel);
    this.world = new PocketWorld({ canvas: this.canvas, content: store.content, mode: 'studio', tier: 'high' });
    const w = this.world;

    this.controls = new OrbitControls(w.camera, this.canvas);
    // Fixed-perspective gameplay camera is the default. The orbit rig is an explicit Studio authoring tool only
    // (legacy preset/capture/framing helpers call takeCamera()); it is never bound to normal viewport drag/zoom.
    this.controls.enabled = false;
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.minDistance = 1.5;
    this.controls.maxDistance = 80;
    this.controls.addEventListener('start', () => { if (this.world.cameraMode !== 'external') this.takeCamera(); });

    this.gizmo = new TransformControls(w.camera, this.canvas);
    this.gizmo.setSize(0.75);
    this.gizmo.addEventListener('dragging-changed', (e) => {
      const dragging = (e as unknown as { value: boolean }).value;
      this.controls.enabled = !dragging && this.world.cameraMode === 'external';
      if (!dragging) {
        this.commitGizmo();
        this.onGizmoDrag?.(null);
      }
    });
    this.gizmo.addEventListener('objectChange', () => this.previewGizmo());
    this.proxy.rotation.order = 'YXZ';
    this.applyGizmoMode();

    const lineMat = (color: number) => new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true });
    this.pathLine = new THREE.Line(new THREE.BufferGeometry(), lineMat(COL.path));
    this.testLine = new THREE.Line(new THREE.BufferGeometry(), lineMat(COL.test));
    this.pathLine.renderOrder = this.testLine.renderOrder = 20;
    this.creatureRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: COL.sel, depthTest: false, transparent: true, opacity: 0.9 }));
    this.creatureRing.renderOrder = 21;
    this.creatureRing.visible = false;
    this.contactDot.renderOrder = this.contactDir.renderOrder = 24;
    this.contactGroup.add(this.contactDot, this.contactDir);
    this.overlayRoot.add(this.edgeGroup, this.pathLine, this.testLine, this.testMarks, this.colliderGroup, this.contactGroup);
    this.tools.name = 'studio-tools';
    this.spatialGroup.name = 'spatial-overlays';
    this.tools.add(this.overlayRoot, this.selRoot, this.spatialGroup, this.creatureRing, this.gizmo.getHelper());
    w.scene.add(this.tools, this.lineup, this.proxy);
    this.scale = new ScaleReference(w, store, this.labelLayer, this.tools);
    this.frameHooks.add((dt) => this.scale.update(dt));

    w.on('rebuilt', () => {
      this.rebuildOverlays();
      this.refreshSelection();
    });
    // world 'content' fires after the world applied an edit (palette/material libs already updated)
    w.on('content', (keys) => {
      const k = keys as string[];
      if (this.lineupOn && k.some((x) => x === 'creature' || x === 'palette' || x === 'materials')) this.refreshLineup();
    });
    store.on((e) => {
      if (e.type === 'selection') this.refreshSelection();
    });

    this.canvas.addEventListener('pointerdown', (e) => this.onDown(e));
    this.canvas.addEventListener('pointerup', (e) => this.onUp(e));
    this.canvas.addEventListener('pointermove', (e) => this.onMove(e));
    this.canvas.addEventListener('pointerleave', () => {
      this.hovering = { kind: 'none' };
      this.world.setCursor(null);
    });
    this.canvas.addEventListener('wheel', (e) => {
      if (this.world.cameraMode !== 'rig') return;
      e.preventDefault();
      const [x, y] = this.ndc(e);
      this.world.worldCamera.zoomBy(Math.exp(e.deltaY * 0.0012), x, y);
    }, { passive: false });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    this.rebuildOverlays();
  }

  // ───────────────────────────────────────────── camera

  /** Hand the camera from the world's rig to the orbit controls (first user drag). */
  takeCamera(): void {
    if (this.world.cameraMode === 'external') return;
    this.world.worldCamera.snap();
    this.controls.target.copy(this.world.cameraTarget);
    this.world.cameraMode = 'external';
    this.controls.enabled = true;
    this.controls.update();
  }

  /** Leave Studio authoring orbit and return to the fixed-perspective World Camera (gameplay camera). */
  releaseCamera(): void {
    this.controls.enabled = false;
    this.world.cameraMode = 'rig';
    this.world.worldCamera.reset(true);
  }

  applyPreset(id: string): void {
    if (this.lineupOn) this.setLineup(false);
    this.controls.enabled = false;
    this.world.rig.framing = 'diorama';
    this.world.cameraMode = 'rig';
    this.world.applyCameraPreset(id);
  }

  /** Camera framing like the desktop's: follow the creature at a closer zoom. */
  setFraming(f: 'diorama' | 'cozy' | 'creature'): void {
    const w = this.world;
    this.controls.enabled = false;
    w.cameraMode = 'rig';
    w.rig.framing = f;
    if (f === 'creature' && w.agents[0]) w.worldCamera.focusCreature(w.agents[0].id, true, true);
    else if (f === 'cozy') { w.worldCamera.reset(true); w.worldCamera.zoomTo(w.worldCamera.habitatHeight * 0.68, true); }
    else w.worldCamera.reset(true);
  }

  frameSelection(): void {
    const sel = this.store.selection;
    let p: THREE.Vector3 | null = null;
    if (sel?.kind === 'creature') p = this.world.agents.find((a) => a.id === sel.id)?.pos.clone() ?? null;
    else if (sel) {
      const t = this.world.resolvedTiles.find((x) => x.id === sel.tile);
      if (t) p = new THREE.Vector3(...t.origin);
      if (sel.kind === 'slot') {
        const pv = this.propFor(sel.tile, sel.slot);
        if (pv) p = pv.group.position.clone();
      }
    }
    if (!p) return;
    this.takeCamera();
    const delta = p.clone().sub(this.controls.target);
    this.controls.target.add(delta);
    this.world.camera.position.add(delta);
  }

  resize(): void {
    const r = this.host.getBoundingClientRect();
    this.world.resize(Math.max(1, r.width), Math.max(1, r.height));
  }

  setPresentation(on: boolean): void {
    this.presenting = on;
    this.tools.visible = !on;
    this.labelLayer.style.visibility = on ? 'hidden' : '';
    if (on) this.takeCamera();
  }

  // ───────────────────────────────────────────── loop

  start(): void {
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      const now = performance.now();
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      const t0 = performance.now();
      if (!this.paused) {
        const sim = dt * this.speed;
        const steps = Math.max(1, Math.ceil(sim / 0.05));
        for (let i = 0; i < steps; i++) this.world.update(sim / steps);
      } else this.world.stepCamera(dt);
      const simMs = performance.now() - t0;
      if (this.world.cameraMode === 'external') this.controls.update(dt);
      if (this.interact === 'play' && now - this.lastHover > 33) {
        this.world.hover(this.hovering.kind === 'creature' ? this.hovering.agent : null, (now - this.lastHover) / 1000);
        this.lastHover = now;
      }
      this.updateTools();
      for (const f of this.frameHooks) f(dt);
      this.world.render();
      const frameMs = performance.now() - t0;
      const k = 0.08;
      this.fpsEma += ((dt > 0 ? 1 / dt : 60) - this.fpsEma) * k;
      this.frameEma += (frameMs - this.frameEma) * k;
      this.simEma += (simMs - this.simEma) * k;
      const s = this.world.stats;
      s.fps = this.fpsEma;
      s.frameMs = this.frameEma;
      s.simMs = this.simEma;
    };
    cancelAnimationFrame(this.raf);
    this.last = performance.now();
    loop();
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
  }

  // ───────────────────────────────────────────── input

  private ndc(e: { clientX: number; clientY: number }): [number, number] {
    const r = this.canvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1];
  }

  private onDown(e: PointerEvent): void {
    const onGizmo = this.gizmo.axis !== null;
    if (e.button === 0) this.down = { x: e.clientX, y: e.clientY, onGizmo };
    // In World Camera mode left/right drag pans the world (fixed yaw/pitch). OrbitControls stay disabled until an
    // authoring tool explicitly calls takeCamera().
    if (this.world.cameraMode === 'rig' && !onGizmo && (e.button === 0 || e.button === 2)) {
      this.panDrag = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: false, button: e.button };
      this.canvas.setPointerCapture(e.pointerId);
    }
  }

  private onMove(e: PointerEvent): void {
    if (this.panDrag && e.buttons) {
      const d = this.panDrag;
      const dx = e.clientX - d.lx, dy = e.clientY - d.ly;
      d.lx = e.clientX; d.ly = e.clientY;
      if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) d.moved = true;
      if (d.moved) {
        this.world.worldCamera.panByPixels(dx, dy);
        this.canvas.style.cursor = 'grabbing';
      }
      return;
    }
    if (e.buttons) return;
    const [x, y] = this.ndc(e);
    this.hovering = this.world.pick(x, y);
    this.world.setCursor(this.hovering.kind === 'none' ? null : this.hovering.point);
    this.canvas.style.cursor = this.hovering.kind === 'creature' || this.hovering.kind === 'prop' ? 'pointer' : '';
  }

  private onUp(e: PointerEvent): void {
    if (this.panDrag) {
      const p = this.panDrag;
      this.panDrag = null;
      if (this.canvas.hasPointerCapture(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId);
      this.canvas.style.cursor = '';
      if (p.moved) { this.down = null; return; }
    }
    const d = this.down;
    this.down = null;
    if (!d || d.onGizmo || e.button !== 0) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) return; // it was an orbit drag
    const [x, y] = this.ndc(e);
    if (this.presenting) return;
    if (this.onGroundAction) {
      const hit = this.world.pick(x, y);
      if (hit.kind === 'tile' || hit.kind === 'prop') this.onGroundAction(hit.point);
      return;
    }
    // empty-slot markers of the selected tile take priority in edit mode
    if (this.interact === 'edit' && this.slotMarkers.length) {
      const rc = new THREE.Raycaster();
      rc.setFromCamera(new THREE.Vector2(x, y), this.world.camera);
      const hit = rc.intersectObjects(this.slotMarkers, false)[0];
      if (hit) {
        const { tile, slot } = hit.object.userData as { tile: string; slot: string };
        this.store.select({ kind: 'slot', tile, slot });
        return;
      }
    }
    const r = this.world.pick(x, y);
    if (this.pathTestOn && (r.kind === 'tile' || r.kind === 'prop')) return this.pathClick(r.point);
    if (this.interact === 'play') {
      if (r.kind === 'creature') this.world.poke(r.agent);
      else if (r.kind === 'prop') {
        this.world.touchProp(r.prop, 1);
        this.world.call(r.point);
      } else if (r.kind === 'tile') this.world.call(r.point);
      this.onPick(r);
      return;
    }
    if (r.kind === 'creature') this.store.select({ kind: 'creature', id: r.agent.id });
    else if (r.kind === 'prop') this.store.select({ kind: 'slot', tile: r.prop.tileId, slot: r.prop.slotId });
    else if (r.kind === 'tile') this.store.select({ kind: 'tile', tile: r.tile.id });
    else this.store.select(null);
    this.onPick(r);
  }

  // ───────────────────────────────────────────── selection & gizmo

  propFor(tile: string, slot: string): PropView | undefined {
    return this.world.props.find((p) => p.tileId === tile && p.slotId === slot);
  }

  private tile(id: string): ResolvedTile | undefined {
    return this.world.resolvedTiles.find((t) => t.id === id);
  }

  setGizmoMode(m: 'translate' | 'rotate'): void {
    this.gizmoMode = m;
    this.applyGizmoMode();
  }

  setSnap(on: boolean): void {
    this.snap = on;
    this.applyGizmoMode();
  }

  private applyGizmoMode(): void {
    const g = this.gizmo;
    g.setMode(this.gizmoMode);
    g.setSpace('world');
    g.showX = this.gizmoMode === 'translate';
    g.showZ = this.gizmoMode === 'translate';
    g.showY = this.gizmoMode === 'rotate';
    g.setTranslationSnap(this.snap ? 0.025 : null);
    g.setRotationSnap(this.snap ? THREE.MathUtils.degToRad(5) : null);
  }

  refreshSelection(): void {
    for (const o of [...this.selRoot.children]) {
      this.selRoot.remove(o);
      disposeDeep(o);
    }
    this.slotMarkers = [];
    this.gizmo.detach();
    this.creatureRing.visible = false;
    const sel = this.store.selection;
    if (!sel || this.lineupOn) return;
    if (sel.kind === 'creature') {
      this.creatureRing.visible = true;
      return;
    }
    const t = this.tile(sel.tile);
    if (!t) return;
    const std = this.world.content.standards.tile;
    this.selRoot.add(squareFrame(std.size - std.gap - 0.05, 0.035, new THREE.Vector3(t.origin[0], t.origin[1] + 0.03, t.origin[2]), COL.sel));
    // slot markers: every standard slot of the selected tile (click an empty one to fill it)
    for (const [slotId, anchor] of Object.entries(std.slots)) {
      const [rx, rz] = rotateLocal(anchor[0], anchor[1], t.placement.rot);
      const filled = !!t.placement.slots[slotId];
      const isSel = sel.kind === 'slot' && sel.slot === slotId;
      const m = new THREE.Mesh(
        new THREE.CircleGeometry(filled ? 0.07 : 0.09, 24).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: isSel ? COL.sel : COL.slot, transparent: true, opacity: filled ? 0.55 : 0.85, depthTest: false }),
      );
      m.position.set(t.origin[0] + rx, t.origin[1] + 0.04, t.origin[2] + rz);
      m.renderOrder = 22;
      m.userData = { tile: t.id, slot: slotId };
      this.selRoot.add(m);
      this.slotMarkers.push(m);
    }
    if (sel.kind === 'slot') {
      const pv = this.propFor(sel.tile, sel.slot);
      if (pv) {
        const r = pv.def.footprint.radius * pv.slot.scale + 0.08;
        const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.035, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: COL.sel, depthTest: false, transparent: true }));
        ring.position.copy(pv.group.position).setY(pv.group.position.y + 0.035);
        ring.renderOrder = 22;
        this.selRoot.add(ring);
        this.proxy.position.copy(pv.group.position);
        this.proxy.rotation.set(0, pv.group.rotation.y, 0);
        this.gizmo.attach(this.proxy);
      }
    }
  }

  private previewGizmo(): void {
    const sel = this.store.selection;
    if (sel?.kind !== 'slot') return;
    const pv = this.propFor(sel.tile, sel.slot);
    if (!pv) return;
    if (this.gizmoMode === 'rotate') {
      // Rotate around the placement ground anchor, not the model origin: keep the slot point fixed.
      const t = this.tile(sel.tile);
      const fill = t?.placement.slots[sel.slot];
      const ref = this.world.content.standards.tile.slots[sel.slot];
      if (t && fill && ref) {
        const [sx, sz] = rotateLocal(ref[0] + (fill.offset?.[0] ?? 0), ref[1] + (fill.offset?.[1] ?? 0), t.placement.rot);
        const ga = objectGroundAnchor(pv.def);
        const scale = pv.slot.scale;
        const ax = ga ? ga[0] * scale : 0, az = ga ? ga[2] * scale : 0;
        const yaw = this.proxy.rotation.y;
        const cos = Math.cos(yaw), sin = Math.sin(yaw);
        pv.group.position.x = t.origin[0] + sx - (ax * cos + az * sin);
        pv.group.position.z = t.origin[2] + sz - (-ax * sin + az * cos);
      }
    } else {
      pv.group.position.x = this.proxy.position.x;
      pv.group.position.z = this.proxy.position.z;
    }
    pv.group.rotation.y = this.proxy.rotation.y;
    this.onGizmoDrag?.({ tile: sel.tile, slot: sel.slot, x: pv.group.position.x, z: pv.group.position.z, yaw: pv.group.rotation.y, mode: this.gizmoMode });
  }

  /** Nudge the selected slot object in world X/Z (arrow keys), committed like a gizmo drag. */
  nudge(dx: number, dz: number): void {
    const sel = this.store.selection;
    if (sel?.kind !== 'slot' || !this.propFor(sel.tile, sel.slot)) return;
    this.proxy.position.x += dx;
    this.proxy.position.z += dz;
    this.previewGizmo();
    this.commitGizmo();
    this.onGizmoDrag?.(null);
  }

  /** Gizmo released: convert the world transform back into the slot's tile-local offset / rot. */
  private commitGizmo(): void {
    const sel = this.store.selection;
    if (sel?.kind !== 'slot') return;
    const t = this.tile(sel.tile);
    const fill = t?.placement.slots[sel.slot];
    const anchor = this.world.content.standards.tile.slots[sel.slot];
    if (!t || !fill || !anchor) return;
    let deg = THREE.MathUtils.radToDeg(this.proxy.rotation.y) + t.placement.rot * 90;
    deg = round(((((deg + 180) % 360) + 360) % 360) - 180, 1);
    if (this.gizmoMode === 'rotate') {
      if (Math.abs(deg - (fill.rot ?? 0)) < 0.05) return;
      patchSlot(this.store, sel.tile, sel.slot, { rot: Math.abs(deg) < 0.05 ? undefined : deg }, `Rotate ${fill.object}`);
      return;
    }
    // proxy.position is the model origin; the slot offset is measured at the ground anchor, so add back the
    // rotated, scaled origin -> anchor vector before subtracting the standard slot anchor.
    const obj = this.world.content.objects.objects[fill.object];
    const scale = (fill.scale ?? 1) * (obj?.scale ?? 1);
    const [ax, az] = obj ? slotAnchorOriginOffset(obj, deg, scale) : [0, 0];
    const wx = this.proxy.position.x - t.origin[0];
    const wz = this.proxy.position.z - t.origin[2];
    const [lx, lz] = rotateLocal(wx, wz, (4 - t.placement.rot) % 4);
    const off: [number, number] = [round(lx + ax - anchor[0], 3), round(lz + az - anchor[1], 3)];
    if (Math.abs(off[0] - (fill.offset?.[0] ?? 0)) < 1e-4 && Math.abs(off[1] - (fill.offset?.[1] ?? 0)) < 1e-4) return;
    patchSlot(this.store, sel.tile, sel.slot, { offset: Math.hypot(...off) < 1e-4 ? undefined : off }, `Move ${fill.object}`);
  }

  // ───────────────────────────────────────────── overlays

  setOverlay(k: keyof Overlays, on: boolean): void {
    this.overlays[k] = on;
    if (k === 'colliders') this.applyColliders();
    this.applyOverlayVisibility();
    for (const fn of this.overlayListeners) fn();
  }

  private applyOverlayVisibility(): void {
    if (this.navMesh) this.navMesh.visible = this.overlays.nav;
    if (this.poiMesh) this.poiMesh.visible = this.overlays.pois;
    this.edgeGroup.visible = this.overlays.edges;
    this.pathLine.visible = this.overlays.path;
    this.colliderGroup.visible = this.overlays.colliders;
    this.contactGroup.visible = this.overlays.contacts;
  }

  /** Collider wireframes from the world's physical layout: terrain caps/shelves, object colliders
   *  and the boundary. Disposed while off, so the overlay costs nothing unless it is on. */
  private applyColliders(): void {
    for (const o of [...this.colliderGroup.children]) {
      this.colliderGroup.remove(o);
      disposeDeep(o);
    }
    this.capsuleGroup.clear();
    if (!this.overlays.colliders) return;
    for (const c of this.world.physical.layout.colliders) {
      const src = c.shape === 'box' ? new THREE.BoxGeometry(...c.size)
        : new THREE.CylinderGeometry(c.radius, c.radius, c.height, 24);
      const geo = new THREE.EdgesGeometry(src);
      src.dispose();
      const m = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: PHYS_COLORS.collider[c.kind], transparent: true, opacity: 0.9, depthTest: false }));
      m.position.set(...c.center);
      m.rotation.y = c.yaw;
      m.renderOrder = 16;
      this.colliderGroup.add(m);
    }
    this.colliderGroup.add(this.capsuleGroup);
    this.updateCapsules();
  }

  private updateCapsules(): void {
    if (!this.overlays.colliders || this.presenting || this.lineupOn) return;
    const { agents, physical: { config } } = this.world;
    if (this.capsuleGroup.children.length !== agents.length) {
      for (const o of [...this.capsuleGroup.children]) {
        this.capsuleGroup.remove(o);
        disposeDeep(o);
      }
      for (const _ of agents) {
        const geo = new THREE.CapsuleGeometry(config.radius, config.height - config.radius * 2, 6, 16);
        const mesh = new THREE.LineSegments(new THREE.WireframeGeometry(geo),
          new THREE.LineBasicMaterial({ color: PHYS_COLORS.collider.creature, opacity: 0.75, transparent: true, depthTest: false }));
        geo.dispose();
        mesh.renderOrder = 17;
        this.capsuleGroup.add(mesh);
      }
    }
    for (let i = 0; i < agents.length; i++) {
      const { x, y, z } = agents[i].physical.feet;
      this.capsuleGroup.children[i].position.set(x, y + config.height / 2, z);
    }
  }

  rebuildOverlays(): void {
    const w = this.world;
    const c = w.content;
    const std = c.standards.tile;
    for (const m of [this.navMesh, this.poiMesh]) {
      if (!m) continue;
      this.overlayRoot.remove(m);
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    for (const o of [...this.edgeGroup.children]) {
      this.edgeGroup.remove(o);
      disposeDeep(o);
    }
    const tmp = new THREE.Matrix4();
    const col = new THREE.Color();
    // nav cells
    const cells = [...w.nav.cells.values()];
    const navMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(w.nav.cs * 0.8, w.nav.cs * 0.8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false }), cells.length);
    cells.forEach((cell, i) => {
      // nav cell y is the actual surface height (cap/shelf top, pond bed under water): no waterDepth subtraction
      const y = cell.y + 0.015;
      navMesh.setMatrixAt(i, tmp.makeTranslation(cell.x, y, cell.z));
      navMesh.setColorAt(i, col.setHex(cell.walkable ? COL.walk : cell.blockedBy ? COL.blocked : cell.code === 'w' ? COL.water : COL.solid));
    });
    navMesh.renderOrder = 10;
    this.navMesh = navMesh;
    // POIs
    const poiMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 12, 8), new THREE.MeshBasicMaterial({ depthTest: false, transparent: true }), Math.max(1, w.pois.length));
    poiMesh.count = w.pois.length;
    w.pois.forEach((p, i) => {
      poiMesh.setMatrixAt(i, tmp.makeTranslation(p.x, p.y + 0.07, p.z));
      poiMesh.setColorAt(i, col.setHex(p.kind === 'pond' ? COL.pond : COL.anchor));
    });
    poiMesh.renderOrder = 23;
    this.poiMesh = poiMesh;
    this.overlayRoot.add(navMesh, poiMesh);
    // tile edge connections
    const byCoord = new Map(w.resolvedTiles.map((t) => [tileKey(t.placement.x, t.placement.z), t] as const));
    this.edgeReport = checkConnections(c, w.resolvedTiles, byCoord);
    for (const r of this.edgeReport) {
      const a = this.tile(r.a), b = this.tile(r.b);
      if (!a || !b) continue;
      const [dx, dz] = SIDE_DIR[r.side];
      const len = std.size * 0.84;
      const geo = dx !== 0 ? new THREE.BoxGeometry(0.06, 0.035, len) : new THREE.BoxGeometry(len, 0.035, 0.06);
      // broken seams draw on top of everything so they cannot hide behind foliage
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: r.ok ? COL.ok : COL.bad, transparent: true, opacity: r.ok ? 0.75 : 0.95, depthTest: r.ok }));
      m.position.set(a.origin[0] + (dx * std.size) / 2, Math.max(a.origin[1], b.origin[1]) + 0.04, a.origin[2] + (dz * std.size) / 2);
      m.renderOrder = 15;
      this.edgeGroup.add(m);
    }
    this.applyOverlayVisibility();
    if (this.overlays.colliders) this.applyColliders();
    // a rebuilt nav grid invalidates the old path test
    if (this.pathResult) this.runPathTest(this.pathResult.from, this.pathResult.to);
  }

  // ───────────────────────────────────────────── A* path test

  setPathTest(on: boolean): void {
    this.pathTestOn = on;
    this.pathFrom = null;
    if (!on) {
      this.pathResult = null;
      this.testLine.geometry.setFromPoints([]);
      this.clearTestMarks();
      this.onPathTest(null);
    }
  }

  private clearTestMarks(): void {
    for (const o of [...this.testMarks.children]) {
      this.testMarks.remove(o);
      disposeDeep(o);
    }
  }

  private pathClick(p: THREE.Vector3): void {
    const nav = this.world.nav;
    const cell = nav.cellAt(p.x, p.z);
    const target = cell?.walkable ? cell : nav.nearestWalkable(p.x, p.z, 1);
    if (!target) return;
    if (!this.pathFrom) {
      this.pathFrom = target;
      this.clearTestMarks();
      this.testMarks.add(marker(target, COL.test));
      this.testLine.geometry.setFromPoints([]);
      return;
    }
    const from = this.pathFrom;
    this.pathFrom = null;
    this.runPathTest(from, target);
  }

  runPathTest(from: NavCell, to: NavCell): PathTestResult {
    const nav = this.world.nav;
    const f = nav.get(from.gx, from.gz) ?? from;
    const t = nav.get(to.gx, to.gz) ?? to;
    const cells = nav.findPath(f, t);
    let length = 0;
    if (cells) for (let i = 1; i < cells.length; i++) length += Math.hypot(cells[i].x - cells[i - 1].x, cells[i].z - cells[i - 1].z);
    const res: PathTestResult = { from: f, to: t, cells, length, tiles: cells ? [...new Set(cells.map((c) => c.tileId))] : [] };
    this.pathResult = res;
    this.clearTestMarks();
    this.testMarks.add(marker(f, COL.test), marker(t, cells ? COL.ok : COL.bad));
    this.testLine.geometry.setFromPoints(cells ? cells.map((c) => new THREE.Vector3(c.x, c.y + 0.08, c.z)) : []);
    this.onPathTest(res);
    return res;
  }

  // ───────────────────────────────────────────── lineup (creature variants side by side)

  setLineup(on: boolean): void {
    const w = this.world;
    for (const l of this.lineupRigs) {
      this.lineup.remove(l.rig.root);
      l.rig.dispose();
      l.label.remove();
    }
    this.lineupRigs = [];
    if (this.stage) {
      this.lineup.remove(this.stage);
      disposeDeep(this.stage);
      this.stage = null;
    }
    this.lineupOn = on;
    for (const g of [w.dioramaGroup, w.agentGroup, w.particles.group, w.emotes.group, w.ambient.group]) g.visible = !on;
    this.overlayRoot.visible = !on;
    this.refreshSelection();
    if (!on) {
      w.cameraMode = 'rig';
      w.snapCamera();
      return;
    }
    const c = w.content;
    const ids = Object.keys(c.creature.variants);
    const spacing = c.creature.body.width * c.creature.scale * 1.55;
    const yaw = THREE.MathUtils.degToRad(w.rig.yaw);
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const center = w.center.clone().setY(0);
    const halfW = ((ids.length - 1) * spacing) / 2 + c.creature.body.width * c.creature.scale;
    // editor-only turntable (not game content): neutral warm grey so variant colours read true
    this.stage = new THREE.Mesh(new THREE.CylinderGeometry(halfW + 0.25, halfW + 0.3, 0.14, 72), new THREE.MeshStandardMaterial({ color: 0xebe4d8, roughness: 0.95 }));
    this.stage.position.copy(center).setY(-0.07);
    this.stage.receiveShadow = true;
    this.lineup.add(this.stage);
    ids.forEach((id, i) => {
      const rig = new CurletRig(c.creature, w.lib.creature(c.creature.species, id), w.propFactory.blobMaterial);
      rig.root.position.copy(center).addScaledVector(right, (i - (ids.length - 1) / 2) * spacing);
      rig.root.rotation.y = yaw;
      this.lineup.add(rig.root);
      const v = c.creature.variants[id];
      const label = h('div', { class: `vp-label rarity-${v.rarity}` }, h('b', null, v.label), h('span', null, v.rarity));
      this.labelLayer.append(label);
      this.lineupRigs.push({ rig, id, label });
    });
    this.lineupFrame = null;
    this.frameLineupRow();
  }

  /** Frame the whole row from the front, slightly above (distance depends on the viewport aspect). */
  frameLineupRow(): void {
    const w = this.world;
    const c = w.content.creature;
    this.lineupFrame = null;
    this.showOnly(null);
    const n = Math.max(1, this.lineupRigs.length);
    const halfW = ((n - 1) * c.body.width * c.scale * 1.55) / 2 + c.body.width * c.scale;
    const yaw = THREE.MathUtils.degToRad(w.rig.yaw), pitch = THREE.MathUtils.degToRad(14);
    const target = w.center.clone().setY(c.body.height * c.scale * 0.55);
    const dist = (halfW * 2.15) / (2 * Math.tan(THREE.MathUtils.degToRad(w.camera.fov) / 2) * w.camera.aspect) + 1.2;
    w.cameraMode = 'external';
    this.controls.target.copy(target);
    w.camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist).add(target);
    this.controls.update();
  }

  /** Re-apply the current lineup framing (after the viewport or capture size changed). */
  private reframeLineup(): void {
    if (this.lineupFrame === null) this.frameLineupRow();
    else this.frameLineup(this.lineupFrame);
  }

  /** Re-skin lineup rigs after a creature/palette/material edit (rebuild only if the variant set changed). */
  private refreshLineup(): void {
    const c = this.world.content;
    const ids = Object.keys(c.creature.variants);
    if (ids.join() !== this.lineupRigs.map((l) => l.id).join()) return this.setLineup(true);
    for (const l of this.lineupRigs) {
      l.rig.setDef(c.creature, this.world.lib.creature(c.creature.species, l.id));
      const v = c.creature.variants[l.id];
      l.label.className = `vp-label rarity-${v.rarity}`;
      l.label.replaceChildren(h('b', null, v.label), h('span', null, v.rarity));
    }
  }

  /** Show every lineup creature (null) or just one, so a portrait is not photobombed by its neighbours. */
  private showOnly(index: number | null): void {
    this.lineupRigs.forEach((l, i) => {
      const on = index === null || i === index;
      l.rig.root.visible = on;
      l.label.style.display = on ? '' : 'none';
    });
  }

  /** Portrait camera relative to the creature's front (degrees): the review turntable orbits it, light stays fixed. */
  lineupAngle = { az: 0, el: 12 };

  /** Close portrait of one lineup creature, facing the camera, alone on the turntable. */
  frameLineup(index: number): void {
    const l = this.lineupRigs[index];
    if (!l) return;
    this.lineupFrame = index;
    this.showOnly(index);
    const w = this.world;
    const c = w.content.creature;
    const target = l.rig.root.position.clone().setY(c.body.height * c.scale * 0.58);
    const yaw = THREE.MathUtils.degToRad(w.rig.yaw + this.lineupAngle.az), pitch = THREE.MathUtils.degToRad(this.lineupAngle.el);
    const aspect = Math.max(0.5, w.camera.aspect);
    const fov = THREE.MathUtils.degToRad(w.camera.fov);
    // fit the creature (curl included) in both axes with air around it
    const bh = c.body.height * c.scale, bw = c.body.width * c.scale;
    const need = Math.max(bh * 2.1, (bw * 3.2) / aspect);
    const dist = need / (2 * Math.tan(fov / 2)) + bw * 0.6;
    w.cameraMode = 'external';
    this.controls.target.copy(target);
    w.camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist).add(target);
    this.controls.update();
  }

  // ───────────────────────────────────────────── per-frame tool updates

  private updateTools(): void {
    this.updateCapsules();
    this.updateContact();
    const w = this.world;
    const sel = this.store.selection;
    if (sel?.kind === 'creature') {
      const a = w.agents.find((x) => x.id === sel.id);
      if (a) {
        const r = a.rig.worldHeight * 0.55;
        this.creatureRing.scale.setScalar(r);
        this.creatureRing.position.set(a.pos.x, a.pos.y + 0.03, a.pos.z);
      }
    }
    if (this.overlays.path && !this.lineupOn) {
      const a = w.agents[0];
      const pts = a ? a.pathPoints() : [];
      this.pathLine.geometry.setFromPoints(pts.map((p) => new THREE.Vector3(p[0], p[1] + 0.07, p[2])));
    }
    // the turntable would swallow the creatures in flat-ink silhouette mode
    if (this.stage) this.stage.visible = !w.silhouette;
    if (this.lineupOn && this.lineupRigs.length) {
      const anim = w.content.animation;
      const idle = anim.clips.idle;
      const rect = this.canvas.getBoundingClientRect();
      const v = new THREE.Vector3();
      this.lineupRigs.forEach((l, i) => {
        const pose = restPose(anim);
        if (idle) sampleClip(idle, (w.time * 0.9 + i * 0.61) % idle.duration, pose);
        l.rig.applyPose(pose, w.night);
        v.copy(l.rig.root.position).setY(-0.12).project(w.camera);
        // alternate rows so neighbouring labels never overlap in a narrow viewport
        const drop = i % 2 ? 30 : 0;
        l.label.style.transform = `translate(${((v.x + 1) / 2) * rect.width}px, ${((1 - v.y) / 2) * rect.height + drop}px) translate(-50%, 0)`;
      });
    }
  }

  // ───────────────────────────────────────────── physical contact diagnostics

  /** Per-frame contact marker from `world.lastContact`: a dot, a tick along the contact direction,
   *  a floating label, and nothing at all while the overlay is off or there was no contact. */
  private updateContact(): void {
    const c = this.overlays.contacts && !this.lineupOn && !this.presenting ? this.world.lastContact : undefined;
    if (!c) {
      this.contactGroup.visible = false;
      this.contactLabel.style.display = 'none';
      return;
    }
    this.contactGroup.visible = true;
    const color = PHYS_COLORS.contact[c.kind];
    (this.contactDot.material as THREE.MeshBasicMaterial).color.setHex(color);
    (this.contactDir.material as THREE.LineBasicMaterial).color.setHex(color);
    this.contactDot.position.copy(c.position);
    this.contactDir.geometry.setFromPoints([c.position, c.position.clone().addScaledVector(c.direction, 0.16 + 0.2 * Math.min(1, Math.max(0, c.intensity)))]);
    const v = c.position.clone().project(this.world.camera);
    const r = this.canvas.getBoundingClientRect();
    this.contactLabel.style.display = '';
    this.contactLabel.textContent = `${c.kind} · ${c.surface}`;
    this.contactLabel.style.transform = `translate(${((v.x + 1) / 2) * r.width}px, ${((1 - v.y) / 2) * r.height}px) translate(-50%, -130%)`;
  }

  /** Bake the variant name + rarity pills into a capture (the live ones are DOM overlays, not in the canvas). */
  private drawLineupLabels(ctx: CanvasRenderingContext2D, cw: number, ch: number): void {
    const w = this.world;
    const v = new THREE.Vector3();
    const font = 'system-ui, "Segoe UI", sans-serif';
    const k = cw / 1280;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    this.lineupRigs.forEach((l, i) => {
      if (l.label.style.display === 'none') return;
      v.copy(l.rig.root.position).setY(-0.12).project(w.camera);
      const x = ((v.x + 1) / 2) * cw;
      const y = ((1 - v.y) / 2) * ch + (i % 2 ? 34 : 6) * k;
      const name = l.label.querySelector('b')?.textContent ?? l.id;
      const rarEl = l.label.querySelector('span');
      const rar = rarEl?.textContent ?? '';
      ctx.font = `700 ${15 * k}px ${font}`;
      const nw = ctx.measureText(name).width;
      ctx.font = `600 ${12 * k}px ${font}`;
      const pw = Math.max(nw, ctx.measureText(rar).width) + 20 * k;
      ctx.fillStyle = 'rgba(255, 250, 240, 0.94)';
      ctx.beginPath();
      ctx.roundRect(x - pw / 2, y, pw, 38 * k, 10 * k);
      ctx.fill();
      ctx.fillStyle = '#4a3b33';
      ctx.font = `700 ${15 * k}px ${font}`;
      ctx.fillText(name, x, y + 12 * k);
      ctx.fillStyle = rarEl ? getComputedStyle(rarEl).color : '#7a6a60';
      ctx.font = `600 ${12 * k}px ${font}`;
      ctx.fillText(rar, x, y + 28 * k);
    });
  }

  /** Capture the rendered frame without editor tools (selection, gizmo, overlays, labels). */
  captureClean(): string {
    return this.captureSized(0, 0, { tools: false });
  }

  /**
   * Capture at an explicit resolution (0 = current size), independent of the panel layout, so review
   * screenshots are consistent landscape frames. `tools` keeps overlays/labels (for validation shots).
   */
  captureSized(width: number, height: number, opts: { tools?: boolean } = {}): string {
    const w = this.world;
    const r = this.host.getBoundingClientRect();
    const resized = width > 0 && height > 0;
    const vis = this.tools.visible;
    this.tools.visible = !!opts.tools && !this.presenting;
    this.labelLayer.style.visibility = opts.tools ? '' : 'hidden';
    if (resized) {
      w.resize(width, height);
      if (w.cameraMode === 'rig') w.snapCamera();
      if (this.lineupOn) this.reframeLineup();
    }
    if (this.lineupOn) this.updateTools();
    const url = w.capture(opts.tools && this.lineupOn ? (ctx, cw, ch) => this.drawLineupLabels(ctx, cw, ch) : undefined);
    if (resized) {
      w.resize(Math.max(1, r.width), Math.max(1, r.height));
      if (w.cameraMode === 'rig') w.snapCamera();
      if (this.lineupOn) this.reframeLineup();
    }
    this.tools.visible = vis;
    this.labelLayer.style.visibility = this.presenting ? 'hidden' : '';
    return url;
  }
}

function round(v: number, d: number): number {
  const k = 10 ** d;
  return Math.round(v * k) / k;
}

function marker(c: NavCell, color: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 16).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true }));
  m.position.set(c.x, c.y + 0.2, c.z);
  m.renderOrder = 24;
  return m;
}

function squareFrame(size: number, thick: number, at: THREE.Vector3, color: number): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.95 });
  const half = size / 2;
  for (const [x, z, sx, sz] of [[0, -half, size, thick], [0, half, size, thick], [-half, 0, thick, size], [half, 0, thick, size]] as const) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.02, sz), mat);
    m.position.set(x, 0, z);
    m.renderOrder = 21;
    g.add(m);
  }
  g.position.copy(at);
  return g;
}

function disposeDeep(o: THREE.Object3D): void {
  o.traverse((x) => {
    const m = x as THREE.Mesh;
    m.geometry?.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((y) => y.dispose());
    else mat?.dispose();
  });
}
