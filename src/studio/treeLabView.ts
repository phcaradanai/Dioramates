/**
 * Tree Motion Lab viewport: its own renderer and scenes (isolated from PocketWorld) so the supplied trees can be
 * inspected untouched (left) against the processed runtime GLB (right), with mesh / weight / skeleton overlays.
 * Provisional tooling: nothing here approves or replaces an asset.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import {
  DEFAULT_REGIONS, parseMotionSettings, TreeMotion,
  type Anchor, type MotionMode, type MotionSettings, type PrepInfo, type WindParams,
} from '../render/treeMotion.ts';

export const TREE_IDS = ['v1', 'v2', 'v3', 'v4'] as const;
export const TREE_NAMES: Record<string, string> = { v1: 'Tree 1 · green broadleaf', v2: 'Tree 2 · orange maple', v3: 'Tree 3 · pink sakura', v4: 'Tree 4 · dark pine' };
const BASE = './assets/environment/tree-lab';

export type PaneMode = 'both' | 'processed' | 'original';
export type ViewMode = 'shaded' | 'wire' | 'wind-trunk' | 'wind-branch' | 'wind-foliage' | 'wind-phase' | 'skin';
export type CamPreset = 'front' | 'side' | 'back' | 'top' | 'three-quarter' | 'game-diorama' | 'game-cozy';

export interface LabSelection { kind: 'bone' | 'anchor' | 'none'; id: string }

const ANCHOR_COLOURS: Record<string, number> = {
  'leaf-fall': 0x7bc043, 'petal-fall': 0xff9ac8, 'rain-drip': 0x4aa3ff, 'snow-accumulation': 0xffffff, 'insect-perch': 0xffd23f, 'creature-shelter': 0xb07be0,
};
const TIER_COLOUR: Record<string, number> = { root: 0xff4d4d, trunk: 0xff9f1c, branch: 0x2ec4b6, tip: 0x3a86ff };

export function rampColour(t: number, out: THREE.Color): THREE.Color {
  // blue -> cyan -> green -> yellow -> red
  t = Math.min(1, Math.max(0, t));
  const k = t * 4, i = Math.min(3, Math.floor(k)), f = k - i;
  const s = [[0.1, 0.15, 0.7], [0.1, 0.75, 0.85], [0.2, 0.8, 0.25], [0.95, 0.85, 0.15], [0.9, 0.15, 0.1]];
  return out.setRGB(s[i][0] + (s[i + 1][0] - s[i][0]) * f, s[i][1] + (s[i + 1][1] - s[i][1]) * f, s[i][2] + (s[i + 1][2] - s[i][2]) * f);
}

export class TreeLabView {
  readonly renderer: THREE.WebGLRenderer;
  readonly host: HTMLElement;
  readonly paneP: HTMLElement;
  readonly paneO: HTMLElement;
  readonly sceneP = new THREE.Scene();
  readonly sceneO = new THREE.Scene();
  readonly camP = new THREE.PerspectiveCamera(30, 1, 0.05, 200);
  readonly camO = new THREE.PerspectiveCamera(30, 1, 0.05, 200);
  readonly ctlP: OrbitControls;
  readonly ctlO: OrbitControls;
  readonly gizmo: TransformControls;
  tree: string = 'v1';
  info: PrepInfo | null = null;
  settings: MotionSettings | null = null;
  savedJson = '';
  motion: TreeMotion | null = null;
  original: THREE.Object3D | null = null;
  originalState: 'none' | 'loading' | 'ready' | 'error' = 'none';
  paneMode: PaneMode = 'both';
  view: ViewMode = 'shaded';
  showSkeleton = false;
  showAnchors = true;
  gameScale = false;
  selection: LabSelection = { kind: 'none', id: '' };
  onSelect: (s: LabSelection) => void = () => {};
  onFrame: (dtMs: number) => void = () => {};
  onChange: () => void = () => {};
  /** frame timing of the last 60 frames, ms */
  readonly frameMs: number[] = [];
  private readonly boneDots: THREE.Mesh[] = [];
  private readonly anchorDots = new Map<string, THREE.Mesh>();
  private skeletonLines: THREE.LineSegments | null = null;
  private readonly refGroup = new THREE.Group();
  private readonly gizmoHandle = new THREE.Object3D();
  private raf = 0;
  private last = performance.now();
  private disposed = false;
  private loadToken = 0;
  private syncing = false;
  private readonly ro: ResizeObserver;
  private skinWeightBone = -1;

  constructor(host: HTMLElement) {
    this.host = host;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setScissorTest(true);
    this.renderer.domElement.className = 'tl-canvas';
    this.paneO = document.createElement('div'); this.paneO.className = 'tl-pane tl-orig';
    this.paneP = document.createElement('div'); this.paneP.className = 'tl-pane tl-proc';
    const lo = document.createElement('span'); lo.className = 'tl-tag'; lo.textContent = 'ORIGINAL · untouched';
    const lp = document.createElement('span'); lp.className = 'tl-tag'; lp.textContent = 'PROCESSED · runtime';
    this.paneO.append(lo); this.paneP.append(lp);
    host.append(this.renderer.domElement, this.paneO, this.paneP);

    const pm = new THREE.PMREMGenerator(this.renderer);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    for (const sc of [this.sceneP, this.sceneO]) {
      sc.background = new THREE.Color(0xdfe9ee);
      sc.environment = env;
      sc.environmentIntensity = 0.55;
      const sun = new THREE.DirectionalLight(0xfff1d8, 2.2);
      sun.position.set(6, 10, 5);
      sc.add(sun, new THREE.HemisphereLight(0xcfe6ff, 0x6b5a45, 0.5));
      const ground = new THREE.Mesh(new THREE.CircleGeometry(6, 64), new THREE.MeshStandardMaterial({ color: 0xa9b98f, roughness: 1 }));
      ground.rotation.x = -Math.PI / 2; ground.position.y = -0.002;
      const grid = new THREE.GridHelper(12, 12, 0x6c7a55, 0x93a07a);
      (grid.material as THREE.Material).transparent = true; (grid.material as THREE.Material).opacity = 0.6;
      grid.position.y = 0.001;
      sc.add(ground, grid);
    }
    this.sceneP.add(this.refGroup);
    this.buildReferences();

    this.ctlP = new OrbitControls(this.camP, this.paneP);
    this.ctlO = new OrbitControls(this.camO, this.paneO);
    for (const c of [this.ctlP, this.ctlO]) { c.enableDamping = true; c.dampingFactor = 0.12; c.maxPolarAngle = Math.PI * 0.495; c.minDistance = 0.5; c.maxDistance = 60; c.screenSpacePanning = true; }
    this.ctlP.addEventListener('change', () => this.syncCams(this.camP, this.ctlP, this.camO, this.ctlO));
    this.ctlO.addEventListener('change', () => this.syncCams(this.camO, this.ctlO, this.camP, this.ctlP));
    this.gizmo = new TransformControls(this.camP, this.paneP);
    this.gizmo.setSize(0.6);
    this.gizmo.addEventListener('dragging-changed', (e) => { this.ctlP.enabled = !(e as unknown as { value: boolean }).value; });
    this.gizmo.addEventListener('objectChange', () => this.onGizmo());
    this.sceneP.add(this.gizmoHandle, this.gizmo.getHelper());
    this.paneP.addEventListener('pointerdown', (e) => this.pick(e));
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.setCamera('three-quarter');
    const loop = () => {
      if (this.disposed) return;
      this.raf = requestAnimationFrame(loop);
      const now = performance.now();
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      this.frame(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  // ── loading ────────────────────────────────────────────────────
  async loadTree(id: string, mode?: MotionMode): Promise<void> {
    const token = ++this.loadToken;
    this.tree = id;
    this.clearTree();
    const [info, settingsRaw] = await Promise.all([
      fetch(`${BASE}/tree_${id}.prep.json`).then((r) => r.json() as Promise<PrepInfo>),
      fetch(`${BASE}/tree_${id}.motion.json`, { cache: 'no-store' }).then((r) => r.json()),
    ]);
    const settings = parseMotionSettings(settingsRaw);
    if (mode) settings.mode = mode;
    const gltf = await new GLTFLoader().loadAsync(`${BASE}/tree_${id}.runtime.glb`);
    if (token !== this.loadToken) return;
    this.info = info;
    this.settings = settings;
    this.savedJson = JSON.stringify(parseMotionSettings(settingsRaw));
    const seed = TREE_IDS.indexOf(id as (typeof TREE_IDS)[number]) + 1;
    this.motion = new TreeMotion({ object: gltf.scene, info, settings, seed });
    this.sceneP.add(this.motion.root);
    this.buildOverlays();
    this.applyView();
    this.loadOriginal(id, info, token);
    this.onChange();
  }

  private loadOriginal(id: string, info: PrepInfo, token: number): void {
    this.originalState = 'loading';
    new GLTFLoader().loadAsync(`/api/tree-original/${id}`).then((g) => {
      if (token !== this.loadToken) { disposeTree(g.scene); return; }
      g.scene.updateMatrixWorld(true);
      // same bake as tools/trees/prep.mjs: metric scale, ground at y=0, centred on the bbox in xz
      const wrap = new THREE.Group();
      wrap.add(g.scene);
      const raw = new THREE.Box3().setFromObject(g.scene);
      const s = info.scaleApplied;
      const c = raw.getCenter(new THREE.Vector3());
      wrap.scale.setScalar(s);
      wrap.position.set(-c.x * s, -raw.min.y * s, -c.z * s);
      this.original = wrap;
      this.sceneO.add(wrap);
      this.originalState = 'ready';
      this.onChange();
    }).catch(() => { this.originalState = 'error'; this.onChange(); });
  }

  private clearTree(): void {
    if (this.motion) { this.sceneP.remove(this.motion.root); this.motion.dispose(); disposeTree(this.motion.root); this.motion = null; }
    if (this.original) { this.sceneO.remove(this.original); disposeTree(this.original); this.original = null; }
    this.originalState = 'none';
    this.gizmo.detach();
    for (const d of [...this.boneDots, ...this.anchorDots.values()]) { d.removeFromParent(); }
    this.boneDots.length = 0; this.anchorDots.clear();
    this.skeletonLines?.removeFromParent(); this.skeletonLines = null;
    this.selection = { kind: 'none', id: '' };
  }

  // ── overlays: skeleton + anchors ──────────────────────────────
  private buildOverlays(): void {
    const tm = this.motion!;
    const geo = new THREE.SphereGeometry(0.05, 12, 8);
    for (const b of tm.bonesRt) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: TIER_COLOUR[b.def.tier], depthTest: false, transparent: true }));
      m.renderOrder = 20; m.userData = { bone: b.def.name };
      m.scale.setScalar(b.def.tier === 'root' ? 1.6 : b.def.tier === 'trunk' ? 1.3 : b.def.tier === 'branch' ? 1.1 : 0.8);
      this.sceneP.add(m); this.boneDots.push(m);
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tm.bonesRt.length * 6), 3));
    this.skeletonLines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x222222, depthTest: false, transparent: true }));
    this.skeletonLines.renderOrder = 19; this.skeletonLines.frustumCulled = false;
    this.sceneP.add(this.skeletonLines);
    const ag = new THREE.IcosahedronGeometry(1, 1);
    for (const a of this.settings!.anchors) this.addAnchorDot(a, ag);
  }

  private addAnchorDot(a: Anchor, geo?: THREE.BufferGeometry): void {
    const m = new THREE.Mesh(geo ?? new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: ANCHOR_COLOURS[a.kind] ?? 0xffffff, depthTest: false, transparent: true, opacity: 0.85 }));
    m.renderOrder = 21; m.userData = { anchor: a.id };
    m.scale.setScalar(Math.max(0.04, Math.min(0.12, a.radius * 0.25)));
    this.sceneP.add(m); this.anchorDots.set(a.id, m);
  }

  addAnchor(a: Anchor): void { this.settings!.anchors.push(a); this.addAnchorDot(a); this.onChange(); }
  removeAnchor(id: string): void {
    const s = this.settings!; s.anchors = s.anchors.filter((a) => a.id !== id);
    this.anchorDots.get(id)?.removeFromParent(); this.anchorDots.delete(id);
    if (this.selection.id === id) this.select({ kind: 'none', id: '' });
    this.onChange();
  }

  private updateOverlays(): void {
    const tm = this.motion; if (!tm) return;
    const wp = new THREE.Vector3();
    const p = this.skeletonLines!.geometry.getAttribute('position') as THREE.BufferAttribute;
    tm.skinned.updateMatrixWorld(true);
    tm.bonesRt.forEach((b, i) => {
      if (tm.mode === 'C' || tm.mode === 'D') b.node.getWorldPosition(wp); else wp.set(...b.def.head);
      if (tm.mode === 'C' || tm.mode === 'D') wp.copy(tm.root.worldToLocal(wp)); // keep in tree space; root is at origin
      this.boneDots[i].position.copy(wp); this.boneDots[i].visible = this.showSkeleton;
      const par = b.parent >= 0 ? this.boneDots[b.parent].position : wp;
      p.setXYZ(i * 2, par.x, par.y, par.z); p.setXYZ(i * 2 + 1, wp.x, wp.y, wp.z);
      const sel = this.selection.kind === 'bone' && this.selection.id === b.def.name;
      this.boneDots[i].scale.setScalar((b.def.tier === 'root' ? 1.6 : b.def.tier === 'trunk' ? 1.3 : b.def.tier === 'branch' ? 1.1 : 0.8) * (sel ? 1.8 : 1));
    });
    p.needsUpdate = true;
    this.skeletonLines!.visible = this.showSkeleton;
    const tmp = new THREE.Vector3();
    for (const a of this.settings!.anchors) {
      const d = this.anchorDots.get(a.id); if (!d) continue;
      d.visible = this.showAnchors;
      if (this.selection.kind === 'anchor' && this.selection.id === a.id && this.gizmo.dragging) continue;
      d.position.copy(tm.anchorPosition(a, tmp));
      const sel = this.selection.kind === 'anchor' && this.selection.id === a.id;
      d.scale.setScalar(Math.max(0.04, Math.min(0.12, a.radius * 0.25)) * (sel ? 1.8 : 1));
    }
  }

  // ── selection / gizmo ──────────────────────────────────────────
  select(s: LabSelection): void {
    this.selection = s;
    this.gizmo.detach();
    const tm = this.motion;
    if (tm && s.kind === 'anchor') {
      // edit in the rest pose so the gizmo and stored position agree
      tm.paused = true; tm.reset();
      const a = this.settings!.anchors.find((x) => x.id === s.id);
      if (a) { this.gizmoHandle.position.set(...a.position); this.gizmo.attach(this.gizmoHandle); }
    } else if (tm && s.kind === 'bone') {
      const b = tm.boneByName.get(s.id);
      if (b) {
        tm.paused = true; tm.reset();
        const pv = this.settings!.bones[s.id]?.pivot ?? [0, 0, 0];
        this.gizmoHandle.position.set(b.def.head[0] + pv[0], b.def.head[1] + pv[1], b.def.head[2] + pv[2]);
        this.gizmo.attach(this.gizmoHandle);
      }
      if (this.view === 'skin') this.applyView();
    }
    this.onSelect(s);
  }

  private onGizmo(): void {
    const s = this.selection, set = this.settings, tm = this.motion;
    if (!set || !tm) return;
    const p = this.gizmoHandle.position;
    if (s.kind === 'anchor') {
      const a = set.anchors.find((x) => x.id === s.id);
      if (a) { a.position = [+p.x.toFixed(4), +p.y.toFixed(4), +p.z.toFixed(4)]; this.anchorDots.get(a.id)?.position.copy(p); }
    } else if (s.kind === 'bone') {
      const b = tm.boneByName.get(s.id);
      if (b) (set.bones[s.id] ??= {}).pivot = [+(p.x - b.def.head[0]).toFixed(4), +(p.y - b.def.head[1]).toFixed(4), +(p.z - b.def.head[2]).toFixed(4)];
    }
    this.onChange();
  }

  private pick(e: PointerEvent): void {
    if (this.gizmo.dragging || (this.gizmo as unknown as { axis: string | null }).axis) return;
    const r = this.paneP.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camP);
    const targets: THREE.Object3D[] = [];
    if (this.showSkeleton) targets.push(...this.boneDots);
    if (this.showAnchors) targets.push(...this.anchorDots.values());
    const hit = ray.intersectObjects(targets, false)[0];
    if (!hit) return;
    const ud = hit.object.userData as { bone?: string; anchor?: string };
    this.select(ud.bone ? { kind: 'bone', id: ud.bone } : { kind: 'anchor', id: ud.anchor! });
  }

  // ── view modes ─────────────────────────────────────────────────
  setView(v: ViewMode): void { this.view = v; this.applyView(); this.onChange(); }

  /** recolour the debug material for the active view */
  applyView(): void {
    const tm = this.motion; if (!tm) return;
    const geo = tm.skinned.geometry;
    const col = geo.getAttribute('color') as THREE.BufferAttribute;
    const wind = geo.getAttribute('aWind') as THREE.BufferAttribute;
    const c = new THREE.Color();
    const n = col.count;
    if (this.view.startsWith('wind-')) {
      const ch = { 'wind-trunk': 0, 'wind-branch': 1, 'wind-foliage': 2, 'wind-phase': 3 }[this.view as string] as number;
      const hn = (i: number) => Math.min(1, Math.max(0, geo.getAttribute('position').getY(i) / tm.info.height));
      for (let i = 0; i < n; i++) {
        let v: number;
        if (ch === 0) { const k = Math.min(1, Math.max(0, (hn(i) - tm.regions.rootHold) / (1 - tm.regions.rootHold))); v = Math.pow(k * k * (3 - 2 * k), tm.regions.bendPower); }
        else v = wind.getComponent(i, ch);
        rampColour(v, c); col.setXYZ(i, c.r, c.g, c.b);
      }
      col.needsUpdate = true; tm.setDebug(true);
    } else if (this.view === 'skin') {
      const b = this.selection.kind === 'bone' ? tm.info.bones.findIndex((x) => x.name === this.selection.id) : 0;
      this.skinWeightBone = b < 0 ? 0 : b;
      const si = geo.getAttribute('skinIndex') as THREE.BufferAttribute, sw = geo.getAttribute('skinWeight') as THREE.BufferAttribute;
      for (let i = 0; i < n; i++) {
        let w = 0;
        for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === this.skinWeightBone) w += sw.getComponent(i, k);
        rampColour(w, c); col.setXYZ(i, c.r, c.g, c.b);
      }
      col.needsUpdate = true; tm.setDebug(true);
    } else {
      tm.setDebug(false);
      (tm.skinned.material as THREE.MeshStandardMaterial).wireframe = this.view === 'wire';
    }
  }

  // ── camera ─────────────────────────────────────────────────────
  setCamera(p: CamPreset): void {
    const H = this.info?.height ?? 3.6;
    const tgt = new THREE.Vector3(0, H * 0.45, 0);
    let yaw = 45, pitch = 15, dist = H * 2.9, fov = 30;
    if (p === 'front') { yaw = 0; pitch = 4; } else if (p === 'side') { yaw = 90; pitch = 4; } else if (p === 'back') { yaw = 180; pitch = 4; }
    else if (p === 'top') { yaw = 0; pitch = 86; dist = H * 3.2; } else if (p === 'game-diorama') { yaw = 45; pitch = 33; dist = 14; fov = 24; tgt.set(0, 0.3, 0); }
    else if (p === 'game-cozy') { yaw = 45; pitch = 33; dist = 7; fov = 24; tgt.set(0, 0.5, 0); }
    this.gameScale = p === 'game-diorama' || p === 'game-cozy';
    this.refGroup.visible = this.gameScale || true;
    const yr = (yaw * Math.PI) / 180, pr = (pitch * Math.PI) / 180;
    for (const [cam, ctl] of [[this.camP, this.ctlP], [this.camO, this.ctlO]] as const) {
      cam.fov = fov; cam.updateProjectionMatrix();
      ctl.target.copy(tgt);
      cam.position.set(tgt.x + dist * Math.cos(pr) * Math.sin(yr), tgt.y + dist * Math.sin(pr), tgt.z + dist * Math.cos(pr) * Math.cos(yr));
      ctl.update();
    }
    this.onChange();
  }

  private syncCams(from: THREE.PerspectiveCamera, fc: OrbitControls, to: THREE.PerspectiveCamera, tc: OrbitControls): void {
    if (this.syncing) return;
    this.syncing = true;
    to.position.copy(from.position); to.quaternion.copy(from.quaternion); to.fov = from.fov; to.zoom = from.zoom; to.updateProjectionMatrix();
    tc.target.copy(fc.target);
    this.syncing = false;
  }

  /** a 1.75 m human column and a 0.85 m Curlet-height marker for scale checks */
  private buildReferences(): void {
    const mat = new THREE.MeshStandardMaterial({ color: 0xe07a5f, roughness: 0.8 });
    const human = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 1.75 - 0.4, 6, 12), mat);
    human.position.set(2.6, 0.875, 0.8);
    const curlet = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.85 - 0.4, 6, 12), new THREE.MeshStandardMaterial({ color: 0x81b29a, roughness: 0.8 }));
    curlet.position.set(2.1, 0.425, 1.4);
    const ruler = new THREE.Mesh(new THREE.BoxGeometry(0.03, 3.6, 0.03), new THREE.MeshBasicMaterial({ color: 0x333333 }));
    ruler.position.set(-2.9, 1.8, 0);
    this.refGroup.add(human, curlet, ruler);
    for (let m = 1; m <= 3; m++) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.02), new THREE.MeshBasicMaterial({ color: 0x333333 })); t.position.set(-2.9, m, 0); this.refGroup.add(t); }
    const orig = this.refGroup.clone();
    this.sceneO.add(orig);
  }

  // ── frame ──────────────────────────────────────────────────────
  private frame(dt: number): void {
    const t0 = performance.now();
    this.ctlP.update(); this.ctlO.update();
    this.motion?.update(dt);
    this.updateOverlays();
    this.render();
    this.frameMs.push(performance.now() - t0);
    if (this.frameMs.length > 60) this.frameMs.shift();
    this.onFrame(dt);
  }

  render(): void {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    const r = this.renderer;
    r.setScissorTest(true);
    const both = this.paneMode === 'both';
    const draw = (sc: THREE.Scene, cam: THREE.PerspectiveCamera, x: number, pw: number) => {
      r.setViewport(x, 0, pw, h); r.setScissor(x, 0, pw, h);
      cam.aspect = pw / Math.max(1, h); cam.updateProjectionMatrix();
      r.render(sc, cam);
    };
    r.setClearColor(0xdfe9ee);
    if (both) { draw(this.sceneO, this.camO, 0, Math.floor(w / 2)); draw(this.sceneP, this.camP, Math.floor(w / 2), w - Math.floor(w / 2)); }
    else if (this.paneMode === 'processed') draw(this.sceneP, this.camP, 0, w);
    else draw(this.sceneO, this.camO, 0, w);
  }

  private resize(): void {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = `${w}px`; this.renderer.domElement.style.height = `${h}px`;
    this.layoutPanes();
  }

  setPaneMode(m: PaneMode): void { this.paneMode = m; this.layoutPanes(); this.onChange(); }

  private layoutPanes(): void {
    const set = (el: HTMLElement, left: string, width: string, on: boolean) => { el.style.left = left; el.style.width = width; el.style.display = on ? 'block' : 'none'; };
    const m = this.paneMode;
    set(this.paneO, '0', m === 'both' ? '50%' : '100%', m !== 'processed');
    set(this.paneP, m === 'both' ? '50%' : '0', m === 'both' ? '50%' : '100%', m !== 'original');
  }

  /** PNG data URL of the current frame (for before/after captures) */
  snapshot(): string { this.render(); return this.renderer.domElement.toDataURL('image/png'); }

  setMode(mode: MotionMode): void {
    if (!this.motion || !this.settings) return;
    this.settings.mode = mode; this.motion.setMode(mode); this.motion.settings = this.settings;
    this.applyView(); this.onChange();
  }
  setParams(p: Partial<WindParams>): void { this.motion?.setParams(p); this.settings!.params = { ...this.motion!.params }; this.onChange(); }

  /** settings as they would be saved */
  currentSettings(): MotionSettings {
    const s = this.settings!, tm = this.motion!;
    return { ...s, mode: tm.mode, params: { ...tm.params }, regions: { ...tm.regions }, status: 'provisional' };
  }
  get dirty(): boolean { return !!this.settings && JSON.stringify(this.currentSettings()) !== this.savedJson; }

  async save(): Promise<void> {
    const s = this.currentSettings();
    const r = await fetch(`/api/tree-motion/${this.tree}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(s) });
    if (!r.ok) throw new Error(((await r.json()) as { error?: string }).error ?? `save failed (${r.status})`);
    this.savedJson = JSON.stringify(parseMotionSettings(s));
    this.onChange();
  }

  /** re-read tree_vN.motion.json from disk (discarding unsaved edits) */
  async reloadSettings(): Promise<void> {
    const raw = await fetch(`${BASE}/tree_${this.tree}.motion.json`, { cache: 'no-store' }).then((r) => r.json());
    const s = parseMotionSettings(raw);
    const tm = this.motion!;
    for (const d of this.anchorDots.values()) d.removeFromParent();
    this.anchorDots.clear();
    this.settings = s; tm.settings = s;
    tm.params = { ...(s.params ?? tm.params) }; tm.regions = { ...(s.regions ?? DEFAULT_REGIONS) };
    tm.setRegions(tm.regions); tm.setMode(s.mode);
    for (const a of s.anchors) this.addAnchorDot(a);
    this.savedJson = JSON.stringify(s);
    this.select({ kind: 'none', id: '' });
    this.onChange();
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.clearTree();
    this.ctlP.dispose(); this.ctlO.dispose(); this.gizmo.dispose();
    this.renderer.dispose();
    this.host.replaceChildren();
  }
}

function disposeTree(o: THREE.Object3D): void {
  o.traverse((n) => {
    const m = n as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      for (const v of Object.values(mat)) if ((v as THREE.Texture | undefined)?.isTexture) (v as THREE.Texture).dispose();
      mat.dispose();
    }
  });
}

export { cloneSkinned };
