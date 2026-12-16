/**
 * Scale Reference Mode (Studio only): metric ruler and ground grid, the 175 cm calibration human, bounding
 * dimensions and a live creature height check, drawn over the shared world (ADR 0022). Everything here is an
 * editor tool: it lives in the viewport's tools group, so a clean capture and the desktop never see it.
 */
import * as THREE from 'three';
import type { PocketWorld } from '../world/world.ts';
import type { Store } from './store.ts';
import { setAoRole } from '../render/ao.ts';
import { buildHuman } from '../render/scale.ts';
import { measuredDesignHeight } from '../core/scale.ts';
import { h } from './ui.ts';

export interface ScaleOptions {
  human: boolean;
  ruler: boolean;
  grid: boolean;
  boxes: boolean;
  /** Optional canonical reference lineup: creature, shelter, building, trees and decor side by side */
  reference: boolean;
}

// editor-only colours (not game content)
const COL = { creature: 0xf2a73b, bad: 0xf04e6e, human: 0x7b86a3, ruler: 0x2c3140, grid: 0xffffff, object: 0x5b8def, shelter: 0x5b8def, building: 0x9a7be0, tree: 0x4fa36a, decor: 0xc9985a };
const cm = (m: number): string => `${Math.round(m * 100)} cm`;

interface Tag {
  el: HTMLElement;
  at: THREE.Vector3;
}

export class ScaleReference {
  on = false;
  readonly options: ScaleOptions = { human: true, ruler: true, grid: true, boxes: true, reference: false };
  /** Where the human stands (world x, z); null = beside the creature when the mode is switched on */
  humanAt: THREE.Vector2 | null = null;
  private readonly root = new THREE.Group();
  private readonly parts = { human: new THREE.Group(), ruler: new THREE.Group(), grid: new THREE.Group(), boxes: new THREE.Group(), reference: new THREE.Group() };
  private referenceMats: THREE.Material[] = [];
  private readonly tags = new Map<string, Tag>();
  private readonly creatureBox = new THREE.Box3();
  private readonly creatureHelper = new THREE.Box3Helper(this.creatureBox, COL.creature);
  private readonly objectBox = new THREE.Box3();
  private readonly objectHelper = new THREE.Box3Helper(this.objectBox, COL.object);
  private readonly tmp = new THREE.Vector3();
  private readonly mat = new THREE.MeshStandardMaterial({ color: COL.human, roughness: 0.85, metalness: 0, transparent: true, opacity: 0.92 });
  private acc = 1;
  private lastSelKey = '';
  /** the creature's current standing height (m), for the readout and the tag colour */
  height = 0;
  /** called when the mode, an option or the human's place changes, so every control that shows it can redraw */
  readonly listeners = new Set<() => void>();

  private readonly world: PocketWorld;
  private readonly store: Store;
  private readonly labels: HTMLElement;

  constructor(world: PocketWorld, store: Store, labels: HTMLElement, tools: THREE.Group) {
    this.world = world;
    this.store = store;
    this.labels = labels;
    this.root.name = 'scale-reference';
    this.root.visible = false;
    for (const g of Object.values(this.parts)) this.root.add(g);
    this.parts.boxes.add(this.creatureHelper, this.objectHelper);
    for (const b of [this.creatureHelper, this.objectHelper]) {
      b.renderOrder = 22;
      (b.material as THREE.LineBasicMaterial).depthTest = false;
      (b.material as THREE.LineBasicMaterial).transparent = true;
    }
    this.objectHelper.visible = false;
    tools.add(this.root);
    world.on('rebuilt', () => {
      if (this.on) this.rebuild();
    });
  }

  setOn(on: boolean): void {
    this.on = on;
    this.root.visible = on;
    if (on) {
      this.humanAt = null;
      this.rebuild();
    }
    this.showTags();
    this.changed();
  }

  setOption(k: keyof ScaleOptions, v: boolean): void {
    this.options[k] = v;
    this.applyOptions();
    if (k === 'reference' && this.on) this.rebuild();
    this.changed();
  }

  private changed(): void {
    for (const fn of this.listeners) fn();
  }

  /** Put the human beside the creature (to the camera's right, on walkable ground when there is some). */
  placeHuman(x?: number, z?: number): void {
    const a = this.world.agents[0];
    if (x !== undefined && z !== undefined) this.humanAt = new THREE.Vector2(x, z);
    else if (a) {
      const yaw = THREE.MathUtils.degToRad(this.world.rig.yaw);
      const right = new THREE.Vector2(Math.cos(yaw), -Math.sin(yaw));
      let best: THREE.Vector2 | null = null;
      for (const d of [1.3, -1.3, 1.8, -1.8]) {
        const p = new THREE.Vector2(a.pos.x, a.pos.z).addScaledVector(right, d);
        const cell = this.world.nav.cellAt(p.x, p.y);
        if (cell?.walkable) { best = p; break; }
      }
      this.humanAt = best ?? new THREE.Vector2(a.pos.x, a.pos.z).addScaledVector(right, 1.3);
    } else this.humanAt = new THREE.Vector2(this.world.center.x, this.world.center.z);
    if (this.on) this.rebuild();
  }

  /** Rebuild the static parts (after a content change or a world rebuild). */
  rebuild(): void {
    const w = this.world;
    const c = w.content;
    const s = c.standards.scale;
    for (const g of [this.parts.human, this.parts.ruler, this.parts.grid, this.parts.reference]) clearGroup(g);
    for (const t of this.tags.values()) t.el.remove();
    this.tags.clear();
    if (!this.humanAt) this.placeHuman();
    const hx = this.humanAt!.x, hz = this.humanAt!.y;
    const hy = w.nav.heightAt(hx, hz) ?? 0;

    // the calibration human, turned to face the creature
    const human = buildHuman(s.human, this.mat);
    human.position.set(hx, hy, hz);
    const a = w.agents[0];
    if (a) human.rotation.y = Math.atan2(a.pos.x - hx, a.pos.z - hz);
    human.traverse((o) => setAoRole(o, 'skip'));
    this.parts.human.add(human);
    this.setTag('human', `human · ${cm(s.human.height)}`, new THREE.Vector3(hx, hy + s.human.height + 0.12, hz), 'human');

    // a vertical ruler to 4.5 m with a tick every 10 cm, long at 50 cm and 1 m, and the creature and human heights marked
    const yaw = THREE.MathUtils.degToRad(w.rig.yaw);
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const rx = hx + right.x * 0.55, rz = hz + right.z * 0.55;
    const top = 4.5;
    const pts: number[] = [rx, hy, rz, rx, hy + top, rz];
    for (let i = 0; i <= top * 10; i++) {
      const len = i % 10 === 0 ? 0.2 : i % 5 === 0 ? 0.12 : 0.06;
      const y = hy + i / 10;
      pts.push(rx, y, rz, rx + right.x * len, y, rz + right.z * len);
    }
    this.parts.ruler.add(lines(pts, COL.ruler, 0.95));
    for (let m = 1; m <= 4; m++) this.setTag(`ruler${m}`, `${m} m`, new THREE.Vector3(rx + right.x * 0.28, hy + m, rz + right.z * 0.28), 'ruler');
    const limit = s.creature.maxHeight;
    this.parts.ruler.add(lines([rx, hy + limit, rz, rx + right.x * 0.5, hy + limit, rz + right.z * 0.5], COL.bad, 1));
    this.setTag('limit', `creature limit ${cm(limit)}`, new THREE.Vector3(rx + right.x * 0.62, hy + limit, rz + right.z * 0.62), 'limit');

    // a one-metre ground grid (faint half-metres between) across the diorama
    const b = w.bounds;
    const x0 = Math.floor(b.min.x), x1 = Math.ceil(b.max.x), z0 = Math.floor(b.min.z), z1 = Math.ceil(b.max.z);
    const major: number[] = [], minor: number[] = [];
    for (let x = x0; x <= x1; x += 0.5) (Number.isInteger(x) ? major : minor).push(x, 0.03, z0, x, 0.03, z1);
    for (let z = z0; z <= z1; z += 0.5) (Number.isInteger(z) ? major : minor).push(x0, 0.03, z, x1, 0.03, z);
    this.parts.grid.add(lines(major, COL.grid, 0.55), lines(minor, COL.grid, 0.22));
    this.buildReference(hx, hy, hz, right, yaw);
    this.applyOptions();
    this.lastSelKey = '';
    this.acc = 1;
  }

  /** Per frame: the live creature box and tag, the selected object's box and every tag's screen position. */
  update(dt: number): void {
    if (!this.on) return;
    const w = this.world;
    const lim = w.content.standards.scale.creature.maxHeight;
    this.acc += dt;
    const a = w.agents[0];
    if (a && this.acc >= 0.2) {
      this.acc = 0;
      a.rig.solidBounds(this.creatureBox);
      this.height = Math.max(0, this.creatureBox.max.y - (a.pos.y || 0));
      const bad = this.height > lim;
      (this.creatureHelper.material as THREE.LineBasicMaterial).color.setHex(bad ? COL.bad : COL.creature);
      this.setTag('creature', `${a.name} · ${cm(this.height)}`, this.tmp.set(a.pos.x, this.creatureBox.max.y + 0.1, a.pos.z), bad ? 'bad' : 'creature');
    }
    // the selected object, with its real dimensions
    const sel = this.store.selection;
    const key = sel?.kind === 'slot' ? `${sel.tile}.${sel.slot}` : '';
    if (key !== this.lastSelKey) {
      this.lastSelKey = key;
      const prop = sel?.kind === 'slot' ? w.props.find((p) => p.tileId === sel.tile && p.slotId === sel.slot) : undefined;
      this.objectHelper.visible = !!prop && this.options.boxes;
      this.tags.get('object')?.el.remove();
      this.tags.delete('object');
      if (prop) {
        prop.group.updateWorldMatrix(true, true);
        this.objectBox.setFromObject(prop.group);
        const size = this.objectBox.getSize(new THREE.Vector3());
        this.setTag('object', `${prop.def.label} · ${cm(size.y)} tall · ${cm(Math.max(size.x, size.z))} wide`, new THREE.Vector3((this.objectBox.min.x + this.objectBox.max.x) / 2, this.objectBox.max.y + 0.1, (this.objectBox.min.z + this.objectBox.max.z) / 2), 'object');
      }
    }
    this.project();
  }

  /** Canonical-size silhouettes beside the human: creature, shelter, building, trees and decor (from content, never invented). */
  private buildReference(hx: number, hy: number, hz: number, right: THREE.Vector3, yaw: number): void {
    const g = this.parts.reference;
    for (const mat of this.referenceMats) mat.dispose();
    this.referenceMats = [];
    const c = this.store.content;
    const s = c.standards.scale;
    const mp = s.metersPerUnit || 1;
    const objs = Object.entries(c.objects.objects);
    const byHeight = (a: [string, (typeof objs)[number][1]], b: [string, (typeof objs)[number][1]]): number =>
      measuredDesignHeight(b[1]) * b[1].scale - measuredDesignHeight(a[1]) * a[1].scale;
    const match = (re: RegExp, cat?: string): [string, (typeof objs)[number][1]] | undefined =>
      objs.filter(([id, o]) => (cat ? o.category === cat : true) && re.test(id)).sort(byHeight)[0];
    const trees = objs.filter(([, o]) => o.category === 'tree').sort((a, b) => byHeight(b, a));
    const decor = objs.filter(([, o]) => o.category === 'decor').sort((a, b) => byHeight(b, a));
    const byPlacement = (kind: string) => objs.filter(([, o]) => o.placement?.category === kind).sort(byHeight);
    const shelters = byPlacement('shelter');
    const buildings = byPlacement('building');
    const landmarks = byPlacement('landmark');
    const shelter = shelters[0] ?? match(/retreat|nest|igloo|hut/) ?? decor[0];
    const building = buildings[0] ?? match(/pavilion|cottage|temple|gateway/) ?? decor[1] ?? decor[0];
    const landmark = landmarks[0] ?? building;
    const smallTree = trees[trees.length - 1];
    const medTree = trees[Math.floor(trees.length / 2)];
    const largeTree = trees[0];
    const decorPick = decor[Math.min(decor.length - 1, Math.floor(decor.length * 0.7))];

    const items: { key: string; text: string; h: number; w: number; color: number; capsule?: boolean }[] = [];
    const creatureH = (this.height || c.creature.body.height * c.creature.scale) * mp;
    items.push({
      key: 'ref:creature', text: `${c.creature.name} · ${cm(creatureH)}`, h: creatureH,
      w: Math.max(0.2, c.creature.body.width * c.creature.scale * mp), color: COL.creature, capsule: true,
    });
    const addObj = (key: string, entry: [string, (typeof objs)[number][1]] | undefined, color: number, prefix: string): void => {
      if (!entry) return;
      const [, o] = entry;
      const hh = measuredDesignHeight(o) * o.scale * mp;
      const ww = Math.max(0.25, o.footprint.radius * 2 * o.scale * mp);
      items.push({ key: `ref:${key}`, text: `${prefix} · ${o.label} · ${cm(hh)}`, h: hh, w: Math.min(ww, 1.6), color });
    };
    addObj('shelter', shelter, COL.shelter, 'shelter');
    addObj('building', building, COL.building, 'building');
    if (landmarks.length) addObj('landmark', landmark, COL.building, 'landmark');
    addObj('tree_small', smallTree, COL.tree, 'small tree');
    addObj('tree_medium', medTree, COL.tree, 'medium tree');
    addObj('tree_large', largeTree, COL.tree, 'large tree');
    addObj('decor', decorPick, COL.decor, 'decor');

    const mats = new Map<number, { fill: THREE.MeshBasicMaterial; edge: THREE.LineBasicMaterial }>();
    const matFor = (color: number) => {
      let mm = mats.get(color);
      if (!mm) {
        mm = {
          fill: new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, depthWrite: false }),
          edge: new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: false }),
        };
        mats.set(color, mm);
        this.referenceMats.push(mm.fill, mm.edge);
      }
      return mm;
    };
    let dist = 1.15;
    for (const item of items) {
      dist += item.w / 2 + 0.32;
      const x = hx + right.x * dist, z = hz + right.z * dist;
      const gy = this.world.nav.heightAt(x, z) ?? hy;
      const geo = item.capsule
        ? new THREE.CapsuleGeometry(item.w / 2, Math.max(0.05, item.h - item.w), 4, 10)
        : new THREE.BoxGeometry(item.w, item.h, 0.34);
      const mm = matFor(item.color);
      const mesh = new THREE.Mesh(geo, mm.fill);
      mesh.position.set(x, gy + item.h / 2, z);
      mesh.rotation.y = yaw;
      mesh.renderOrder = 18;
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo), mm.edge);
      edge.position.copy(mesh.position);
      edge.rotation.y = yaw;
      edge.renderOrder = 19;
      g.add(mesh, edge);
      this.setTag(item.key, item.text, new THREE.Vector3(x, gy + item.h + 0.1, z), 'object');
      dist += item.w / 2 + 0.32;
    }
  }

  private applyOptions(): void {
    const o = this.options;
    this.parts.human.visible = o.human;
    this.parts.ruler.visible = o.ruler;
    this.parts.grid.visible = o.grid;
    this.parts.boxes.visible = o.boxes;
    this.parts.reference.visible = o.reference;
    this.showTags();
  }

  private showTags(): void {
    const o = this.options;
    for (const [k, t] of this.tags) {
      const part = k === 'human' ? o.human : k.startsWith('ruler') || k === 'limit' ? o.ruler : k.startsWith('ref:') ? o.reference : o.boxes;
      t.el.style.display = this.on && part ? '' : 'none';
    }
  }

  private setTag(id: string, text: string, at: THREE.Vector3, kind: string): void {
    let t = this.tags.get(id);
    if (!t) {
      t = { el: h('div', { class: `scale-tag ${kind}` }), at: new THREE.Vector3() };
      this.labels.append(t.el);
      this.tags.set(id, t);
      this.showTags();
    }
    t.el.className = `scale-tag ${kind}`;
    t.el.textContent = text;
    t.at.copy(at);
  }

  private project(): void {
    const cam = this.world.camera;
    const W = this.labels.clientWidth, H = this.labels.clientHeight;
    for (const t of this.tags.values()) {
      if (t.el.style.display === 'none') continue;
      const v = this.tmp.copy(t.at).project(cam);
      const visible = v.z > -1 && v.z < 1;
      t.el.style.visibility = visible ? '' : 'hidden';
      if (visible) t.el.style.transform = `translate(${((v.x * 0.5 + 0.5) * W).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * H).toFixed(1)}px) translate(-50%, -100%)`;
    }
  }
}

function lines(pts: number[], color: number, opacity: number): THREE.LineSegments {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthTest: false });
  const l = new THREE.LineSegments(geo, mat);
  l.renderOrder = 20;
  l.frustumCulled = false;
  return l;
}

function clearGroup(g: THREE.Group): void {
  for (const o of [...g.children]) {
    g.remove(o);
    o.traverse((c) => {
      const m = c as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      if (c !== o && (c as THREE.LineSegments).material && !(c as THREE.Mesh).isMesh) (((c as THREE.LineSegments).material) as THREE.Material).dispose();
    });
    const mat = (o as THREE.LineSegments).material;
    if (mat && !(o as THREE.Mesh).isMesh) (mat as THREE.Material).dispose();
  }
}
