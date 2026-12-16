/**
 * Studio Spatial Inspector: toggleable placement overlays (ground contact, footprints, colliders,
 * canopy/visual bounds, navigation clearance, cross-tile overlaps), object and scene validation
 * from the shared pure core (src/core/placement.ts), a fast live preview while dragging an object
 * with the transform gizmo, and candidate auto-fixes applied as ordinary undoable working-scene edits.
 *
 * Editor-only: nothing here is read by the runtime, the desktop window or clean captures. Applying a
 * fix never saves and never touches approved/ - the user reviews the diff, applies working edits, and
 * saves through the Studio as usual.
 */
import * as THREE from 'three';
import type { StudioCtx } from './ctx.ts';
import { card, h, button, checkbox, clear, toast } from './ui.ts';
import { api } from './api.ts';
import { HABITAT_SCENES, parseContent } from '../core/content.ts';
import type { Content } from '../core/schema.ts';
import { resolveSlots, resolveTiles, rotateLocal, slotAnchorOriginOffset } from '../core/tiles.ts';
import {
  applyFixPlan, deriveSpatialProfile, planAutoFix, resolvePlacementInstances, validateLayout, validatePlacement,
  type FixPlan, type PlacedInstance, type SlotPatch, type SlotRef, type SpatialIssue, type SpatialProfile,
  type SpatialReport,
} from '../core/placement.ts';
import type { Selection } from './store.ts';

type Severity = 'error' | 'warning' | 'info' | 'valid';

/** Overlay toggles persist while the Studio stays open. */
const overlayOptions = {
  ground: true,
  footprints: true,
  colliders: false,
  canopy: true,
  nav: false,
  overlaps: true,
};

// editor-only colours (not game content)
const COL = {
  valid: 0x4fc77a,
  warning: 0xf2a73b,
  error: 0xf04e6e,
  info: 0x5fb2ea,
  selected: 0xffc94d,
  canopy: 0x6fd3a0,
  bounds: 0x8aa0c8,
  collider: 0xe0a24f,
  nav: 0x5fb2ea,
  overlap: 0xff6fbf,
};
const SEV_HEX: Record<Severity, string> = { valid: '#1d6b3c', warning: '#8a5a00', error: '#9c2440', info: '#24557a' };
const SEV_COLOR: Record<Severity, number> = { valid: COL.valid, warning: COL.warning, error: COL.error, info: COL.info };

const refKey = (r: Pick<SlotRef, 'tileId' | 'slot'>): string => `${r.tileId}/${r.slot}`;
const label = (r: SlotRef): string => `${r.tileId}.${r.slot || 'tile'}${r.object ? ` · ${r.object}` : ''}`;
const m = (v: number): string => `${v >= 0 ? '+' : ''}${v.toFixed(3)} m`;

function severityOf(report: SpatialReport): Map<string, Severity> {
  const out = new Map<string, Severity>();
  for (const i of report.issues) {
    const k = refKey(i.ref);
    const cur = out.get(k);
    if (i.severity === 'error' || cur === undefined) out.set(k, i.severity);
    else if (i.severity === 'warning' && cur === 'info') out.set(k, 'warning');
  }
  return out;
}

// ── batched line drawing: a handful of draw calls per overlay instead of one per object ──

class SegBatch {
  private readonly byColor = new Map<number, number[]>();

  private add(color: number, x1: number, y1: number, z1: number, x2: number, y2: number, z2: number): void {
    let a = this.byColor.get(color);
    if (!a) {
      a = [];
      this.byColor.set(color, a);
    }
    a.push(x1, y1, z1, x2, y2, z2);
  }

  seg(color: number, a: readonly number[], b: readonly number[]): void {
    this.add(color, a[0], a[1], a[2], b[0], b[1], b[2]);
  }

  polyline(color: number, pts: readonly (readonly number[])[], closed = false): void {
    for (let i = 0; i + 1 < pts.length; i++) this.seg(color, pts[i], pts[i + 1]);
    if (closed && pts.length > 2) this.seg(color, pts[pts.length - 1], pts[0]);
  }

  circle(color: number, cx: number, y: number, cz: number, r: number, segments = 28): void {
    let px = cx + r, pz = cz;
    for (let i = 1; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const nx = cx + Math.cos(a) * r, nz = cz + Math.sin(a) * r;
      this.add(color, px, y, pz, nx, y, nz);
      px = nx;
      pz = nz;
    }
  }

  box(color: number, min: readonly number[], max: readonly number[]): void {
    const [x0, y0, z0] = min, [x1, y1, z1] = max;
    const c = [
      [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1],
      [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1],
    ];
    for (let i = 0; i < 4; i++) {
      this.seg(color, c[i], c[(i + 1) % 4]);
      this.seg(color, c[i + 4], c[((i + 1) % 4) + 4]);
      this.seg(color, c[i], c[i + 4]);
    }
  }

  commit(group: THREE.Group): void {
    for (const [color, arr] of this.byColor) {
      if (!arr.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false });
      const line = new THREE.LineSegments(geo, mat);
      line.renderOrder = 23;
      line.frustumCulled = false;
      group.add(line);
    }
    this.byColor.clear();
  }
}

/** Rotate a local XZ vector by a three.js Y rotation. */
function rotXZ(x: number, z: number, yaw: number): [number, number] {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [x * c + z * s, -x * s + z * c];
}

function clearGroup(g: THREE.Group): void {
  for (const o of [...g.children]) {
    g.remove(o);
    o.traverse((c) => {
      const mesh = c as THREE.Mesh;
      mesh.geometry?.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose();
    });
  }
}

// ── overlay renderer (owns vp.spatialGroup while the Scene workspace is open) ──

class SpatialOverlays {
  private readonly root: THREE.Group;
  private readonly groups: Record<keyof typeof overlayOptions, THREE.Group>;
  private readonly selGroup = new THREE.Group();
  private readonly dragGroup = new THREE.Group();
  private readonly dragLabel: HTMLElement;
  private readonly vp: StudioCtx['vp'];
  private instances: PlacedInstance[] = [];

  constructor(vp: StudioCtx['vp']) {
    this.vp = vp;
    this.root = vp.spatialGroup;
    this.groups = {
      ground: new THREE.Group(),
      footprints: new THREE.Group(),
      colliders: new THREE.Group(),
      canopy: new THREE.Group(),
      nav: new THREE.Group(),
      overlaps: new THREE.Group(),
    };
    this.root.clear();
    for (const g of Object.values(this.groups)) this.root.add(g);
    this.root.add(this.dragGroup, this.selGroup);
    this.root.visible = true;
    this.dragLabel = h('div', { class: 'vp-spatial-drag-tag', style: { display: 'none' } });
    vp.labelLayer.append(this.dragLabel);
    this.setOptions();
  }

  setOptions(): void {
    for (const k of Object.keys(this.groups) as (keyof typeof overlayOptions)[]) this.groups[k].visible = overlayOptions[k];
  }

  build(instances: PlacedInstance[], report: SpatialReport, selection: Selection): void {
    this.instances = instances;
    for (const g of Object.values(this.groups)) clearGroup(g);
    const sev = severityOf(report);
    const sel = selection;
    const selKey = sel?.kind === 'slot' ? `${sel.tile}/${sel.slot}` : '';

    const ground = new SegBatch();
    const foot = new SegBatch();
    const coll = new SegBatch();
    const canopy = new SegBatch();
    const nav = new SegBatch();
    const over = new SegBatch();

    for (const inst of instances) {
      const key = refKey(inst.ref);
      const s: Severity = sev.get(key) ?? 'valid';
      const color = SEV_COLOR[s];
      const a = inst.anchorWorld;
      const gy = inst.groundY;
      const mul = inst.scale;

      // ground contact: marker on the ground plus a stem to the object's anchor point
      const r0 = 0.05;
      ground.seg(color, [a[0] - r0, gy + 0.02, a[2]], [a[0] + r0, gy + 0.02, a[2]]);
      ground.seg(color, [a[0], gy + 0.02, a[2] - r0], [a[0], gy + 0.02, a[2] + r0]);
      if (Math.abs(a[1] - gy) > 0.002) ground.seg(color, [a[0], gy, a[2]], [a[0], a[1], a[2]]);
      ground.circle(color, a[0], gy + 0.025, a[2], 0.07, 12);

      // placement footprint (world)
      const fp = inst.footprint;
      if (fp.shape === 'obb') {
        const hw = fp.hw, hd = fp.hd;
        const yaw = fp.yaw ?? inst.yaw;
        const pts = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([lx, lz]) => {
          const [dx, dz] = rotXZ(lx, lz, yaw);
          return [fp.cx + dx, gy + 0.035, fp.cz + dz];
        });
        foot.polyline(color, pts, true);
      } else {
        foot.circle(color, fp.cx, gy + 0.035, fp.cz, Math.max(0.02, fp.radius), 32);
      }

      // physical collider from the derived spatial profile (matches what the runtime blocks)
      const col = inst.profile.collider;
      if (col && col.shape !== 'none') {
        const yaw = inst.yaw;
        const off = col.offset;
        const [ox, oz] = rotXZ(off[0] * mul, off[2] * mul, yaw);
        const cx = a[0] + ox, cz = a[2] + oz, cy = gy + off[1] * mul;
        if (col.shape === 'box') {
          const hx = Math.abs(col.size[0]) * mul * 0.5, hy = Math.abs(col.size[1]) * mul * 0.5, hz = Math.abs(col.size[2]) * mul * 0.5;
          const c = [
            [-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1],
            [-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1],
          ].map(([sx, sy, sz]) => {
            const [dx, dz] = rotXZ(sx * hx, sz * hz, yaw);
            return [cx + dx, cy + sy * hy, cz + dz];
          });
          for (let i = 0; i < 4; i++) {
            coll.seg(COL.collider, c[i], c[(i + 1) % 4]);
            coll.seg(COL.collider, c[i + 4], c[((i + 1) % 4) + 4]);
            coll.seg(COL.collider, c[i], c[i + 4]);
          }
        } else {
          const rad = col.radius * mul, hh = col.height * mul;
          const yb = cy - hh / 2, yt = cy + hh / 2;
          coll.circle(COL.collider, cx, yb, cz, rad, 20);
          coll.circle(COL.collider, cx, yt, cz, rad, 20);
          for (let i = 0; i < 8; i++) {
            const ang = (i / 8) * Math.PI * 2;
            const px = cx + Math.cos(ang) * rad, pz = cz + Math.sin(ang) * rad;
            coll.seg(COL.collider, [px, yb, pz], [px, yt, pz]);
          }
        }
      }

      // canopy envelope and visual bounds (never the anchor)
      const cw = inst.canopyWorld;
      if (cw) {
        const ccol = s === 'error' ? COL.error : s === 'warning' ? COL.warning : COL.canopy;
        canopy.circle(ccol, cw.cx, cw.yMin, cw.cz, cw.radius, 28);
        canopy.circle(ccol, cw.cx, cw.yMax, cw.cz, cw.radius, 28);
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          const px = cw.cx + Math.cos(ang) * cw.radius, pz = cw.cz + Math.sin(ang) * cw.radius;
          canopy.seg(ccol, [px, cw.yMin, pz], [px, cw.yMax, pz]);
        }
      }
      const b = inst.bounds;
      canopy.box(key === selKey ? COL.selected : COL.bounds, b.min, b.max);

      // navigation clearance ring
      const nc = inst.profile.navClearance;
      if (typeof nc === 'number' && nc > 0) nav.circle(COL.nav, inst.worldX, gy + 0.025, inst.worldZ, nc, 24);
    }

    // cross-tile overlap / clearance pairs: connector between the two anchors
    const byKey = new Map(instances.map((i) => [refKey(i.ref), i]));
    for (const issue of report.issues) {
      if (!issue.other) continue;
      const ka = refKey(issue.ref), kb = refKey(issue.other);
      if (issue.ref.tileId === issue.other.tileId) continue;
      const ia = byKey.get(ka), ib = byKey.get(kb);
      if (!ia || !ib) continue;
      const color = issue.severity === 'error' ? COL.error : issue.severity === 'warning' ? COL.warning : COL.overlap;
      const a = ia.anchorWorld, b2 = ib.anchorWorld;
      over.seg(color, [a[0], a[1] + 0.05, a[2]], [b2[0], b2[1] + 0.05, b2[2]]);
      over.circle(color, a[0], ia.groundY + 0.045, a[2], Math.max(0.18, ia.footprint.radius), 16);
      over.circle(COL.overlap, b2[0], ib.groundY + 0.045, b2[2], Math.max(0.18, ib.footprint.radius), 16);
      over.seg(COL.overlap, [(a[0] + b2[0]) / 2 - 0.06, (a[1] + b2[1]) / 2 + 0.06, (a[2] + b2[2]) / 2],
        [(a[0] + b2[0]) / 2 + 0.06, (a[1] + b2[1]) / 2 + 0.06, (a[2] + b2[2]) / 2]);
    }

    ground.commit(this.groups.ground);
    foot.commit(this.groups.footprints);
    coll.commit(this.groups.colliders);
    canopy.commit(this.groups.canopy);
    nav.commit(this.groups.nav);
    over.commit(this.groups.overlaps);
    this.setSelection(sel);
    this.setOptions();
  }

  setSelection(sel: Selection): void {
    clearGroup(this.selGroup);
    if (sel?.kind !== 'slot') return;
    const key = `${sel.tile}/${sel.slot}`;
    const inst = this.instances.find((i) => refKey(i.ref) === key);
    if (!inst) return;
    const batch = new SegBatch();
    const r = Math.max(0.24, inst.footprint.radius + 0.06);
    batch.circle(COL.selected, inst.footprint.cx, inst.groundY + 0.05, inst.footprint.cz, r, 32);
    batch.circle(COL.selected, inst.anchorWorld[0], inst.groundY + 0.05, inst.anchorWorld[2], 0.1, 16);
    batch.seg(COL.selected, [inst.anchorWorld[0], inst.groundY, inst.anchorWorld[2]], [inst.anchorWorld[0], inst.anchorWorld[1] + 0.35, inst.anchorWorld[2]]);
    batch.commit(this.selGroup);
  }

  /** Live preview while the gizmo drags a slot object: footprint + canopy + tag coloured by the candidate report. */
  showDrag(info: { tile: string; slot: string; object: string; x: number; y: number; z: number; yaw: number; scale: number },
    profile: SpatialProfile, candidateReport: SpatialReport): void {
    clearGroup(this.dragGroup);
    const errorCount = candidateReport.counts.error, warnCount = candidateReport.counts.warning;
    const color = errorCount ? COL.error : warnCount ? COL.warning : COL.valid;
    const groundY = info.y + profile.anchor[1] * info.scale;
    const y = groundY + 0.06;
    const batch = new SegBatch();
    const fp = profile.footprint;
    if (fp.shape === 'obb') {
      const hw = fp.size[0] / 2, hd = fp.size[1] / 2;
      const [cx, cz] = rotXZ(fp.offset[0] * info.scale, fp.offset[1] * info.scale, info.yaw);
      const pts = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([lx, lz]) => {
        const [dx, dz] = rotXZ(lx * info.scale, lz * info.scale, info.yaw);
        return [info.x + cx + dx, y, info.z + cz + dz];
      });
      batch.polyline(color, pts, true);
    } else {
      const [cx, cz] = rotXZ(fp.offset[0] * info.scale, fp.offset[1] * info.scale, info.yaw);
      batch.circle(color, info.x + cx, y, info.z + cz, Math.max(0.05, fp.radius * info.scale), 36);
    }
    const canopyCfg = profile.canopy;
    if (canopyCfg) {
      const [cx, cz] = rotXZ(canopyCfg.offset[0] * info.scale, canopyCfg.offset[1] * info.scale, info.yaw);
      const ccx = info.x + cx, ccz = info.z + cz, cr = canopyCfg.radius * info.scale;
      const yMin = info.y + canopyCfg.yMin * info.scale, yMax = info.y + canopyCfg.yMax * info.scale;
      batch.circle(color, ccx, yMin, ccz, cr, 28);
      batch.circle(color, ccx, yMax, ccz, cr, 28);
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const px = ccx + Math.cos(ang) * cr, pz = ccz + Math.sin(ang) * cr;
        batch.seg(color, [px, yMin, pz], [px, yMax, pz]);
      }
    }
    // The ground-anchor marker sits on the anchor, not on the model origin (offset-anchor imports).
    const [ax, az] = rotXZ(profile.anchor[0] * info.scale, profile.anchor[2] * info.scale, info.yaw);
    const anchorX = info.x + ax, anchorZ = info.z + az;
    batch.seg(color, [anchorX, groundY, anchorZ], [anchorX, groundY + 0.5, anchorZ]);
    batch.commit(this.dragGroup);

    const firstErr = candidateReport.issues.find((i) => i.severity === 'error');
    const firstWarn = candidateReport.issues.find((i) => i.severity === 'warning');
    const text = errorCount
      ? `✗ ${firstErr?.code ?? 'INVALID'}${errorCount > 1 ? ` +${errorCount - 1}` : ''}`
      : warnCount
        ? `▲ ${firstWarn?.code ?? 'WARNING'}${warnCount > 1 ? ` +${warnCount - 1}` : ''}`
        : '✓ Valid placement';
    this.dragLabel.textContent = `${info.object} · ${text}`;
    this.dragLabel.className = `vp-spatial-drag-tag ${errorCount ? 'error' : warnCount ? 'warning' : 'valid'}`;
    this.dragLabel.style.display = '';
    this.projectDragLabel(anchorX, groundY + 0.55, anchorZ);
  }

  private projectDragLabel(x: number, y: number, z: number): void {
    const v = new THREE.Vector3(x, y, z).project(this.vp.world.camera);
    const W = this.vp.host.clientWidth, H = this.vp.host.clientHeight;
    const visible = v.z > -1 && v.z < 1;
    this.dragLabel.style.visibility = visible ? '' : 'hidden';
    this.dragLabel.style.transform = `translate(${((v.x * 0.5 + 0.5) * W).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * H).toFixed(1)}px) translate(-50%, -100%)`;
  }

  hideDrag(): void {
    clearGroup(this.dragGroup);
    this.dragLabel.style.display = 'none';
  }

  dispose(): void {
    clearGroup(this.groups.ground);
    clearGroup(this.groups.footprints);
    clearGroup(this.groups.colliders);
    clearGroup(this.groups.canopy);
    clearGroup(this.groups.nav);
    clearGroup(this.groups.overlaps);
    clearGroup(this.selGroup);
    clearGroup(this.dragGroup);
    this.root.clear();
    this.root.visible = false;
    this.dragLabel.remove();
  }
}

// ── card ──

export function spatialInspectorCard(ctx: StudioCtx): HTMLElement {
  const { store, vp } = ctx;
  let disposed = false;

  let instances: PlacedInstance[] = resolvePlacementInstances(store.content);
  let report: SpatialReport = validateLayout(store.content);
  let plan: FixPlan | null = null;
  let selectedFixes: boolean[] = [];
  let lastApplied = 0;
  let habitatRows: { id: string; title: string; errors: number; warnings: number; instances: number; ms: number; note?: string; top: SpatialIssue[] }[] = [];
  let habitatsBusy = false;
  let drag: { tile: string; slot: string; object: string; x: number; z: number; yaw: number; report: SpatialReport; profile: SpatialProfile } | null = null;

  const overlay = new SpatialOverlays(vp);
  const overlayBox = h('div', { class: 'chips' });
  const actionsBox = h('div', { class: 'actions' });
  const dragBox = h('div', null);
  const reportBox = h('div', null);
  const selectedBox = h('div', null);
  const objectsBox = h('div', null);
  const issuesBox = h('div', null);
  const fixBox = h('div', null);
  const habitatsBox = h('div', null);
  const noteBox = h('p', { class: 'muted small' },
    'Validation runs in the shared core (ground contact, colliders, canopy, clearance, navigation, density, scale) whenever the scene loads or an object is added, moved, rotated, scaled or re-levelled. Auto-fixes are candidate working edits: review the diff, apply, then Save — approved files are never written here.');

  // ── actions ──
  const validateAll = async (): Promise<void> => {
    if (habitatsBusy) return;
    habitatsBusy = true;
    drawActions();
    const rows: typeof habitatRows = [];
    const currentId = store.content.scene.meta.id;
    try {
      for (const [id, def] of Object.entries(HABITAT_SCENES)) {
        let content: Content;
        if (id === currentId) content = store.content;
        else {
          const raw = await api.content('working', id);
          const parsed = parseContent(raw.sections);
          if (!parsed.content) {
            rows.push({ id, title: def.label, errors: 1, warnings: 0, instances: 0, ms: 0, note: `unreadable: ${parsed.issues.map((i) => i.message).join('; ')}`, top: [] });
            continue;
          }
          content = parsed.content;
        }
        const r = validateLayout(content);
        rows.push({
          id, title: def.label, errors: r.counts.error, warnings: r.counts.warning, instances: r.stats.instances,
          ms: r.stats.ms.total, top: r.issues.filter((i) => i.severity === 'error').slice(0, 3),
        });
      }
    } catch (e) {
      toast(`Validate All Habitats failed: ${(e as Error).message}`, 'error', 5000);
    }
    if (disposed) return;
    habitatsBusy = false;
    habitatRows = rows;
    drawActions();
    drawHabitats();
  };

  const previewFixes = (): void => {
    if (plan) {
      plan = null;
      drawFixes();
      return;
    }
    plan = planAutoFix(store.content, report);
    selectedFixes = plan.patches.map(() => true);
    drawFixes();
  };

  const applySelected = (): void => {
    if (!plan) return;
    const patches = plan.patches.filter((_, i) => selectedFixes[i]);
    if (!patches.length) {
      toast('No fixes selected', 'warn');
      return;
    }
    const subset: FixPlan = { patches, resolved: plan.resolved, unresolved: plan.unresolved };
    const next = applyFixPlan(store.content.scene, subset);
    const r = store.update('scene', `Apply spatial fixes (${patches.length})`, (d) => {
      Object.assign(d, next);
    });
    if (!r.ok) {
      toast(`Fixes rejected: ${r.error.split('\n')[0]}`, 'error', 5000);
      return;
    }
    lastApplied = patches.length;
    plan = null;
    selectedFixes = [];
    toast(`Applied ${patches.length} candidate fix${patches.length === 1 ? '' : 'es'} to the working scene — Save to keep them`, 'ok', 4500);
    runValidation();
  };

  const drawOverlayOptions = (): void => {
    const opt = (k: keyof typeof overlayOptions, text: string, title: string): HTMLElement =>
      checkbox(overlayOptions[k], (v) => {
        overlayOptions[k] = v;
        overlay.setOptions();
      }, text);
    clear(overlayBox,
      opt('ground', 'Ground contact', 'Anchor contact points and floating/sinking stems'),
      opt('footprints', 'Footprints', 'Placement footprint (2D) of every object, coloured by validity'),
      opt('colliders', 'Colliders', 'Physical collision shapes from the derived spatial profile'),
      opt('canopy', 'Canopy & bounds', 'Canopy envelope and visual bounds (never used as anchor)'),
      opt('nav', 'Nav clearance', 'Required navigation clearance ring'),
      opt('overlaps', 'Cross-tile overlaps', 'Overlap/clearance pairs across different tiles'),
    );
  };

  const undoBtn = button('Undo', () => { store.undo(); runValidation(); }, { kind: 'ghost' });
  const redoBtn = button('Redo', () => { store.redo(); runValidation(); }, { kind: 'ghost' });
  const drawActions = (): void => {
    undoBtn.disabled = !store.canUndo;
    undoBtn.title = store.canUndo ? `Undo: ${store.lastLabel}` : 'Nothing to undo';
    redoBtn.disabled = !store.canRedo;
    clear(actionsBox,
      button('Validate Scene', () => {
        runValidation();
        toast(`Spatial: ${report.counts.error} error${report.counts.error === 1 ? '' : 's'}, ${report.counts.warning} warning${report.counts.warning === 1 ? '' : 's'} · ${report.stats.ms.total.toFixed(1)} ms`, report.counts.error ? 'warn' : 'ok');
      }, { kind: 'primary', title: 'Re-run spatial validation on the current scene' }),
      button('Validate All Habitats', validateAll, { disabled: habitatsBusy, title: 'Run the same validation on every registered habitat scene' }),
      button(plan ? 'Close Auto-Fix Preview' : 'Preview Auto-Fix', previewFixes, { kind: 'chip', active: !!plan, title: 'Deterministic candidate fixes for the current issues (smallest move first, then scale)' }),
      undoBtn,
      redoBtn,
    );
  };

  const drawDrag = (): void => {
    if (!drag) {
      clear(dragBox);
      return;
    }
    const r = drag.report;
    const list = r.issues.slice(0, 6).map((i) => issueRow(i, false));
    clear(dragBox,
      h('div', { class: `sp-drag ${r.counts.error ? 'error' : r.counts.warning ? 'warning' : 'valid'}` },
        h('b', null, `Live placement preview · ${drag.tile}.${drag.slot} · ${drag.object}`),
        h('span', { class: 'muted small' }, ` — ${r.counts.error} error${r.counts.error === 1 ? '' : 's'}, ${r.counts.warning} warning${r.counts.warning === 1 ? '' : 's'} (${r.stats.ms.total.toFixed(1)} ms)`),
        r.issues.length ? h('div', null, ...list) : h('div', { class: 'small' }, '✓ No placement issues in this neighbourhood.'),
      ),
    );
  };

  const drawReport = (): void => {
    const sev = severityOf(report);
    let ok = 0, warned = 0, errored = 0;
    for (const inst of instances) {
      const s = sev.get(refKey(inst.ref));
      if (s === 'error') errored++;
      else if (s === 'warning') warned++;
      else ok++;
    }
    clear(reportBox,
      h('div', { class: 'sp-summary' },
        h('span', { class: `sp-count error ${report.counts.error ? '' : 'zero'}` }, `${report.counts.error} error${report.counts.error === 1 ? '' : 's'}`),
        h('span', { class: `sp-count warning ${report.counts.warning ? '' : 'zero'}` }, `${report.counts.warning} warning${report.counts.warning === 1 ? '' : 's'}`),
        h('span', { class: `sp-count info ${report.counts.info ? '' : 'zero'}` }, `${report.counts.info} info`),
      ),
      h('div', { class: 'kv' },
        h('div', null, h('span', null, 'Objects checked'), h('b', null, String(instances.length))),
        h('div', null, h('span', null, 'Pairs tested'), h('b', null, String(report.stats.pairsTested))),
        h('div', null, h('span', null, 'Objects valid'), h('b', { class: 'ok-text' }, String(ok))),
        h('div', null, h('span', null, 'Objects with warnings'), h('b', { class: warned ? 'warn-text' : '' }, String(warned))),
        h('div', null, h('span', null, 'Objects with errors'), h('b', { class: errored ? 'bad' : '' }, String(errored))),
        h('div', null, h('span', null, 'Timing'), h('b', null, `${report.stats.ms.total.toFixed(1)} ms`)),
      ),
      h('div', { class: 'legend' },
        h('span', null, h('i', { style: { background: SEV_HEX.error } }), 'error'),
        h('span', null, h('i', { style: { background: SEV_HEX.warning } }), 'warning'),
        h('span', null, h('i', { style: { background: SEV_HEX.valid } }), 'valid'),
        h('span', { class: 'muted' }, `resolve ${report.stats.ms.resolve.toFixed(1)} · ground ${report.stats.ms.ground.toFixed(1)} · pairs ${report.stats.ms.pairs.toFixed(1)} · nav ${report.stats.ms.nav.toFixed(1)} · scale ${report.stats.ms.scale.toFixed(1)} ms`),
      ),
    );
  };

  const drawSelected = (): void => {
    const sel = store.selection;
    if (!sel) {
      clear(selectedBox, h('h4', null, 'Selected object'), h('div', { class: 'muted small' }, 'Click an object, an issue or a status chip to select and focus it.'));
      return;
    }
    if (sel.kind !== 'slot') {
      if (sel.kind !== 'tile') {
        clear(selectedBox, h('h4', null, 'Selected object'), h('div', { class: 'muted small' }, 'Select a placed object or a tile to inspect it.'));
        return;
      }
      const tileIssues = report.issues.filter((i) => i.ref.tileId === sel.tile && (!i.ref.slot || i.ref.slot === ''));
      clear(selectedBox,
        h('h4', null, `Selected tile · ${sel.tile}`),
        tileIssues.length
          ? h('div', null, ...tileIssues.map((i) => issueRow(i, false)))
          : h('div', { class: 'issue ok' }, `✓ Tile ${sel.tile}: no tile-level spatial issues`),
      );
      return;
    }
    const tile = store.content.scene.tiles.find((t) => t.id === sel.tile);
    const fill = tile?.slots[sel.slot];
    if (!tile || !fill) {
      clear(selectedBox, h('h4', null, 'Selected object'), h('div', { class: 'muted small' }, 'Empty slot — pick an object to inspect its spatial profile.'));
      return;
    }
    const key = `${sel.tile}/${sel.slot}`;
    const inst = instances.find((i) => refKey(i.ref) === key);
    const issues = report.issues.filter((i) => refKey(i.ref) === key || (i.other && refKey(i.other) === key));
    const worst: Severity = issues.some((i) => i.severity === 'error') ? 'error' : issues.some((i) => i.severity === 'warning') ? 'warning' : 'valid';
    const def = store.content.objects.objects[fill.object];
    const parts: (HTMLElement | null)[] = [
      h('h4', null, 'Selected object'),
      h('div', { class: `sp-sel-head ${worst}` },
        h('b', null, `${def?.label ?? fill.object}`),
        h('span', { class: 'muted small' }, ` · ${sel.tile}.${sel.slot} · ×${inst?.multiplier ?? fill.scale ?? 1}`),
      ),
    ];
    if (issues.length) {
      const em = h('div', null, ...issues.map((i) => issueRow(i, true)));
      parts.push(em);
    } else {
      parts.push(h('div', { class: 'issue ok' }, `✓ Valid — ${fill.object} has no spatial issues at ${sel.tile}.${sel.slot}.`));
    }
    if (inst) {
      const fp = inst.footprint;
      const fpText = fp.shape === 'obb' ? `${(fp.hw * 2).toFixed(2)} × ${(fp.hd * 2).toFixed(2)} m OBB` : `⌀ ${(fp.radius * 2).toFixed(2)} m circle`;
      const size = [0, 1, 2].map((k) => inst.bounds.max[k] - inst.bounds.min[k]);
      parts.push(h('div', { class: 'kv' },
        h('div', null, h('span', null, 'Category'), h('b', null, inst.profile.category)),
        h('div', null, h('span', null, 'Anchor source'), h('b', null, inst.profile.anchorSource)),
        h('div', null, h('span', null, 'Ground contact Δ'), h('b', { class: Math.abs(inst.anchorWorld[1] - inst.groundY) > 0.02 ? 'bad' : '' }, m(inst.anchorWorld[1] - inst.groundY))),
        h('div', null, h('span', null, 'Footprint'), h('b', null, fpText)),
        h('div', null, h('span', null, 'World size W×H×D'), h('b', null, `${size[0].toFixed(2)} × ${size[1].toFixed(2)} × ${size[2].toFixed(2)} m`)),
        h('div', null, h('span', null, 'Collider'), h('b', null, inst.profile.collider ? inst.profile.collider.shape : 'none')),
        h('div', null, h('span', null, 'Clearance'), h('b', null, `${inst.profile.clearance.toFixed(2)} m · nav ${inst.profile.navClearance.toFixed(2)} m`)),
        h('div', null, h('span', null, 'Surfaces'), h('b', null, inst.profile.surfaces.join(', '))),
        h('div', null, h('span', null, 'Scale range'), h('b', null, `×${inst.profile.scaleRange[0]}–${inst.profile.scaleRange[1]}`)),
        h('div', null, h('span', null, 'Stack / floating'), h('b', null, `${inst.profile.policy.stack} · ${inst.profile.floating.intentional ? 'floating on purpose' : 'grounded'}`)),
      ));
    }
    clear(selectedBox, ...parts);
  };

  const drawObjects = (): void => {
    const sev = severityOf(report);
    const sel = store.selection;
    const selKey = sel?.kind === 'slot' ? `${sel.tile}/${sel.slot}` : '';
    const chip = (inst: PlacedInstance): HTMLElement => {
      const key = refKey(inst.ref);
      const s = sev.get(key) ?? 'valid';
      return h('button', {
        class: `sp-objchip ${s} ${key === selKey ? 'sel' : ''}`,
        title: `${inst.ref.object} — ${s === 'valid' ? 'valid' : s} · click to select and focus`,
        onclick: () => focusRef(inst.ref),
      }, `${inst.ref.tileId}.${inst.ref.slot}`);
    };
    const withIssues = instances.filter((i) => sev.has(refKey(i.ref)));
    const selected = instances.find((i) => refKey(i.ref) === selKey);
    const shown = [...withIssues];
    if (selected && !shown.includes(selected)) shown.push(selected);
    clear(objectsBox,
      h('h4', null, `Objects · ${instances.length}`),
      shown.length
        ? h('div', { class: 'sp-chips' }, ...shown.slice(0, 80).map(chip))
        : h('div', { class: 'issue ok' }, `✓ All ${instances.length} placed objects are valid.`),
      h('details', null,
        h('summary', null, `All placed objects (${instances.length})`),
        h('div', { class: 'sp-chips' }, ...instances.slice(0, 140).map(chip), instances.length > 140 ? h('span', { class: 'muted small' }, `+${instances.length - 140} more`) : null),
      ),
    );
  };

  const drawIssues = (): void => {
    const order = { error: 0, warning: 1, info: 2 } as const;
    const sorted = [...report.issues].sort((a, b) => order[a.severity] - order[b.severity] || a.code.localeCompare(b.code) || label(a.ref).localeCompare(label(b.ref)));
    clear(issuesBox,
      h('h4', null, `Scene issues · ${report.issues.length}`),
      sorted.length
        ? h('div', null, ...sorted.slice(0, 160).map((i) => issueRow(i, true)), sorted.length > 160 ? h('div', { class: 'muted small' }, `+${sorted.length - 160} more issues`) : null)
        : h('div', { class: 'issue ok' }, `✓ No spatial issues in this scene (${report.stats.instances} objects, ${report.stats.ms.total.toFixed(1)} ms).`),
    );
  };

  const drawFixes = (): void => {
    drawActions();
    if (!plan) {
      clear(fixBox);
      return;
    }
    const p = plan;
    const selectedCount = selectedFixes.filter(Boolean).length;
    const rows = p.patches.map((patch, i) => {
      const cb = checkbox(selectedFixes[i], (v) => {
        selectedFixes[i] = v;
        drawFixes();
      });
      return h('div', { class: 'sp-fixrow' },
        cb,
        h('div', { class: 'sp-fixtxt' },
          h('b', null, `${patch.tileId}.${patch.slot || '(tile)'}`),
          h('div', { class: 'small' }, diffText(patch)),
        ),
      );
    });
    clear(fixBox,
      h('div', { class: 'sp-fixpanel' },
        h('h4', null, `Auto-fix preview · ${p.patches.length} candidate patch${p.patches.length === 1 ? '' : 'es'} · ${selectedCount} selected`),
        h('div', { class: 'muted small' }, 'Candidate working edits only — never saved automatically and never written to approved/. Smallest move first, then scale. Reversible with Undo after applying.'),
        rows.length ? h('div', { class: 'sp-fixlist' }, ...rows) : h('div', { class: 'muted small' }, 'No fixable issues found in the current report.'),
        p.unresolved.length
          ? h('details', null,
            h('summary', null, `${p.unresolved.length} issue${p.unresolved.length === 1 ? '' : 's'} need manual review`),
            h('div', null, ...p.unresolved.slice(0, 40).map((u) => issueRow({ ...u.issue, message: `${u.issue.message} — ${u.reason}` }, false))),
          )
          : null,
        h('div', { class: 'actions' },
          button(`Apply selected fixes (${selectedCount})`, applySelected, { kind: 'primary', disabled: selectedCount === 0, title: 'Apply as one undoable edit on the working scene (not saved)' }),
          button('Select all', () => { selectedFixes = selectedFixes.map(() => true); drawFixes(); }, { kind: 'chip' }),
          button('Clear', () => { selectedFixes = selectedFixes.map(() => false); drawFixes(); }, { kind: 'chip' }),
          button('Cancel', () => { plan = null; drawFixes(); }, { kind: 'ghost' }),
        ),
      ),
    );
  };

  const drawHabitats = (): void => {
    if (!habitatRows.length) {
      clear(habitatsBox);
      return;
    }
    const totalErr = habitatRows.reduce((a, r) => a + r.errors, 0);
    const totalWarn = habitatRows.reduce((a, r) => a + r.warnings, 0);
    clear(habitatsBox,
      h('h4', null, `All habitats · ${habitatRows.length} checked · ${totalErr} errors, ${totalWarn} warnings`),
      h('div', { class: 'sp-habrows' }, ...habitatRows.map((r) =>
        h('div', { class: `sp-habrow ${r.errors ? 'error' : r.warnings ? 'warning' : 'valid'}` },
          h('b', null, r.title),
          h('span', { class: 'small' }, r.note ?? `${r.errors} errors · ${r.warnings} warnings · ${r.instances} objects · ${r.ms.toFixed(1)} ms`),
          r.top.length ? h('div', { class: 'muted small' }, r.top.map((i) => `${i.code}: ${i.message}`).join(' | ')) : null,
        ),
      )),
    );
  };

  const focusRef = (ref: SlotRef): void => {
    const t = store.content.scene.tiles.find((x) => x.id === ref.tileId);
    if (!t) {
      toast(`Tile ${ref.tileId} is not in this scene`, 'warn');
      return;
    }
    if (ref.slot && t.slots[ref.slot]) store.select({ kind: 'slot', tile: ref.tileId, slot: ref.slot });
    else store.select({ kind: 'tile', tile: ref.tileId });
    vp.frameSelection();
  };

  const issueRow = (issue: SpatialIssue, clickable: boolean): HTMLElement => {
    const el = h('div', {
      class: `sp-issue ${issue.severity}`,
      role: clickable ? 'button' : undefined,
      tabindex: clickable ? 0 : undefined,
      title: clickable ? 'Click to select and focus this object' : undefined,
    },
      h('b', null, issue.code),
      ' ',
      h('span', { class: 'sp-ref' }, label(issue.ref)),
      issue.other ? h('span', { class: 'sp-other' }, ` ↔ ${issue.other.tileId}.${issue.other.slot || 'tile'} · ${issue.other.object}`) : null,
      h('div', { class: 'sp-msg' }, issue.message),
    );
    if (clickable) {
      el.addEventListener('click', () => focusRef(issue.ref));
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          focusRef(issue.ref);
        }
      });
    }
    return el;
  };

  // ── live drag preview ──
  const onGizmoDrag = (info: { tile: string; slot: string; x: number; z: number; yaw: number; mode: 'translate' | 'rotate' } | null): void => {
    if (disposed) return;
    if (!info) {
      drag = null;
      overlay.hideDrag();
      drawDrag();
      return;
    }
    const content = store.content;
    const { tiles } = resolveTiles(content);
    const rt = tiles.find((t) => t.id === info.tile);
    const fill = rt?.placement.slots[info.slot];
    const anchor = content.standards.tile.slots[info.slot];
    if (!rt || !fill || !anchor) return;
    const round = (v: number, d: number): number => Number(v.toFixed(d));
    const obj = content.objects.objects[fill.object];
    const scale = typeof fill.scale === 'number' ? fill.scale : 1;
    const resolvedScale = scale * (obj?.scale ?? 1);
    let deg = THREE.MathUtils.radToDeg(info.yaw) + rt.placement.rot * 90;
    deg = round(((((deg + 180) % 360) + 360) % 360) - 180, 1);
    let offset: [number, number];
    if (info.mode === 'rotate') {
      offset = fill.offset ? [fill.offset[0], fill.offset[1]] : [0, 0];
    } else {
      const wx = info.x - rt.origin[0], wz = info.z - rt.origin[2];
      const [lx, lz] = rotateLocal(wx, wz, (4 - rt.placement.rot) % 4);
      const [ax, az] = obj ? slotAnchorOriginOffset(obj, deg, resolvedScale) : [0, 0];
      offset = [round(lx + ax - anchor[0], 3), round(lz + az - anchor[1], 3)];
    }
    const candidate = { tileId: info.tile, slot: info.slot, object: fill.object, offset, rot: deg, scale, level: rt.level };
    let candidateReport: SpatialReport;
    try {
      candidateReport = validatePlacement(content, candidate);
    } catch {
      return;
    }
    const { slots } = resolveSlots(content, tiles);
    const base = slots.find((s) => s.tileId === info.tile && s.slotId === info.slot)?.pos[1] ?? rt.origin[1];
    let profile: SpatialProfile;
    try {
      profile = deriveSpatialProfile(content, fill.object);
    } catch {
      return;
    }
    // profile geometry is object-local before any scale; the resolved world scale is placement × object scale
    drag = { tile: info.tile, slot: info.slot, object: fill.object, x: info.x, z: info.z, yaw: info.yaw, report: candidateReport, profile };
    overlay.showDrag({ tile: info.tile, slot: info.slot, object: fill.object, x: info.x, y: base, z: info.z, yaw: info.yaw, scale: resolvedScale }, profile, candidateReport);
    drawDrag();
  };

  // ── validation scheduling ──
  let timer = 0;
  const runValidation = (): void => {
    if (disposed) return;
    instances = resolvePlacementInstances(store.content);
    report = validateLayout(store.content);
    overlay.build(instances, report, store.selection);
    drawReport();
    drawSelected();
    drawObjects();
    drawIssues();
    drawFixes();
  };
  const schedule = (delay = 140): void => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      plan = null;
      selectedFixes = [];
      runValidation();
    }, delay);
  };

  drawOverlayOptions();
  overlay.build(instances, report, store.selection);
  drawReport();
  drawSelected();
  drawObjects();
  drawIssues();
  drawActions();

  ctx.watch((e) => {
    if (e.type === 'change' && ['scene', 'tiles', 'objects', 'standards'].includes(e.key ?? '')) schedule();
    else if (e.type === 'selection') {
      overlay.setSelection(store.selection);
      drawSelected();
      drawObjects();
      drawDrag();
    } else if (e.type === 'history') drawActions();
  });

  vp.onGizmoDrag = onGizmoDrag;
  ctx.own(() => {
    disposed = true;
    clearTimeout(timer);
    if (vp.onGizmoDrag === onGizmoDrag) vp.onGizmoDrag = null;
    overlay.dispose();
  });

  return card('Spatial inspector (placement & scale)',
    h('p', { class: 'muted small' }, 'Overlays are Studio-only. Select coverage, run validation, preview drags and review candidate fixes.'),
    overlayBox,
    actionsBox,
    noteBox,
    dragBox,
    reportBox,
    selectedBox,
    objectsBox,
    issuesBox,
    fixBox,
    habitatsBox,
  );
}

function diffText(patch: SlotPatch): string {
  const parts: string[] = [];
  const before = patch.before, after = patch.after;
  const keys = ['offset', 'rot', 'scale', 'level'] as const;
  for (const k of keys) {
    const bv = before[k], av = after[k];
    if (JSON.stringify(bv) === JSON.stringify(av)) continue;
    const fmtV = (v: unknown): string => {
      if (v === undefined || v === null) return 'default';
      if (k === 'offset' && Array.isArray(v)) return `[${(v as number[]).join(', ')}]`;
      if (k === 'rot') return `${v}°`;
      if (k === 'scale') return `×${v}`;
      return String(v);
    };
    parts.push(`${k}: ${fmtV(bv)} → ${fmtV(av)}`);
  }
  return parts.length ? parts.join(' · ') : 'no change';
}
