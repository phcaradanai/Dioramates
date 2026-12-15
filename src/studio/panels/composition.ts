/**
 * Composition card (Milestone 05), rendered inside the Scene & Tiles workspace: the scene's
 * named arrangements — story, framing guide, focus — swapped whole through the shared core
 * `activateComposition` (src/core/compositions.ts). Identity, weather, seed and progression
 * stay shared; the active layout's tiles remain `scene.tiles`, edited with the regular map,
 * gizmo and slot tools; a switch is one undoable Store edit at the same camera, with the
 * previous arrangement kept in the compare pane. Guides are the same frame-relative overlays
 * as the isolated composition study (thirds, golden spiral via the shared GOLDEN/spiral
 * helpers, symmetry axis) plus a projected focal marker and sightline diagnostics that reuse
 * the world's own picking and the existing nav/collider overlays — no second physics.
 * Studio-only diagnostics: everything lives in the viewport label layer, so Present mode
 * and clean captures hide it; nothing runs while the guides are off.
 */
import * as THREE from 'three';
import type { StudioCtx } from '../ctx.ts';
import { h, card, row, button, selectField, checkbox, toast, clear, ask } from '../ui.ts';
import { activateComposition } from '../../core/compositions.ts';
import { GOLDEN, spiral } from '../../production/compositionPlacement.ts';
import { rotateLocal } from '../../core/tiles.ts';
import type { Content, SceneT } from '../../core/schema.ts';
import type { PickResult } from '../../world/world.ts';

type BankT = NonNullable<SceneT['compositions']>;
type LayoutT = BankT['layouts'][string];

const svgNS = 'http://www.w3.org/2000/svg';
const GUIDE_LABEL: Record<LayoutT['guide'], string> = { thirds: 'Rule of thirds', golden: 'Golden spiral', symmetric: 'Symmetry axis' };
// guide line colours match the isolated composition study (editor-only, not game content)
const GRID_STROKE = '#ffffff8e';
const GUIDE_STROKE = '#ffcf89';
const STATE_STROKE = { clear: '#fff6ad', occluded: '#ff9396', cropped: '#ff9396' } as const;

const slug = (label: string): string => label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'layout';

export function compositionCard(ctx: StudioCtx): HTMLElement {
  const { store, vp } = ctx;
  const w = vp.world;

  // ── layout bank: select + story ──────────────────────────
  const bankEl = h('div');
  const drawBank = (): void => {
    const bank = store.content.scene.compositions;
    const sel = selectField(
      bank
        ? Object.entries(bank.layouts).map(([id, l]) => [id, l.label] as [string, string])
        : ([[ '', '— none yet —' ]] as [string, string][]),
      bank?.active ?? '',
      (id) => switchTo(id),
    );
    sel.id = 'm05-layout';
    const active = bank?.layouts[bank.active];
    if (!active) return void clear(bankEl, h('p', { class: 'muted small' }, 'No composition bank in this scene yet — snapshot the current arrangement to start one.'), row('Layout', sel));
    const focus = active.focus;
    const guideSel = selectField((['thirds', 'golden', 'symmetric'] as const).map((g) => [g, GUIDE_LABEL[g]] as [string, string]), active.guide, (v) => patchLayout({ guide: v as LayoutT['guide'] }, `Guide of ${active.label} → ${GUIDE_LABEL[v as LayoutT['guide']]}`));
    clear(
      bankEl,
      row('Layout', sel),
      h('p', { class: 'muted' }, `“${active.story}”`),
      h('div', { class: 'small muted' }, `${GUIDE_LABEL[active.guide]} · focus ${focus.tile}${focus.slot ? `.${focus.slot}` : ''}`),
      row('Guide', guideSel),
      row('Focus', button('Set to selection', () => setFocusToSelection(active.label), { kind: 'chip', title: 'Make the selected tile or placed object this layout’s focus (undoable)' })),
    );
  };

  /** Undoable patch of the active layout (guide, focus). */
  const patchLayout = (patch: Partial<LayoutT>, label: string): void => {
    const id = store.content.scene.compositions?.active;
    if (!id) return;
    const r = store.update('scene', label, (d) => {
      const bank = (d as Content['scene']).compositions;
      if (bank) Object.assign(bank.layouts[id], patch);
    });
    if (!r.ok) toast(r.error, 'error');
  };

  /** Point the active layout's focus at whatever the shared editor has selected. */
  const setFocusToSelection = (layoutLabel: string): void => {
    const sel = store.selection;
    if (!sel || sel.kind === 'creature') return toast('Select a tile or a placed object first', 'warn');
    if (sel.kind === 'slot' && !vp.propFor(sel.tile, sel.slot)) return toast('Select a filled slot or its tile', 'warn');
    patchLayout({ focus: sel.kind === 'slot' ? { tile: sel.tile, slot: sel.slot } : { tile: sel.tile } }, `Focus of ${layoutLabel} → ${sel.kind === 'slot' ? `${sel.tile}.${sel.slot}` : sel.tile}`);
  };

  /** One undoable Store edit through the shared core: park the buffer, load the target — same camera. */
  const switchTo = (id: string): void => {
    const s = store.content.scene;
    const next = s.compositions?.layouts[id];
    if (!s.compositions || !next || id === s.compositions.active) return;
    const before = vp.captureClean(); // the compare pane keeps the previous arrangement beside the new one
    if (w.cameraMode === 'rig') vp.takeCamera(); // freeze the framing so both layouts render at the same camera
    const r = store.update('scene', `Composition → ${next.label}`, (d) => activateComposition(d as Content['scene'], id));
    if (!r.ok) return toast(r.error, 'error');
    const sel = store.selection;
    if (sel && sel.kind !== 'creature' && !store.content.scene.tiles.some((t) => t.id === sel.tile)) store.select(null);
    ctx.compare(before, `Before · ${s.compositions.layouts[s.compositions.active].label}`);
    toast(`Switched to “${next.label}” — undo (↶) flips back`, 'ok');
  };

  /** Park the current arrangement as a new layout (first snapshot starts the bank). */
  const snapshot = async (): Promise<void> => {
    const label = (await ask('New layout label', { placeholder: 'e.g. Morning glade' }))?.trim();
    if (!label) return;
    const story = (await ask(`Story for “${label}”`, { placeholder: 'The beat this arrangement should read at a glance', multiline: true, confirm: 'Save layout' }))?.trim();
    if (!story) return;
    const s = store.content.scene;
    const ids = new Set(s.compositions ? Object.keys(s.compositions.layouts) : []);
    const base = slug(label);
    let id = base;
    for (let n = 2; ids.has(id); n++) id = `${base}-${n}`;
    const sel = store.selection;
    const focusTile = sel && sel.kind !== 'creature' ? sel.tile : s.tiles[0]?.id;
    if (!focusTile) return toast('Place at least one tile first', 'error');
    const focus = sel?.kind === 'slot' ? { tile: sel.tile, slot: sel.slot } : { tile: focusTile };
    const r = store.update('scene', `Layout → ${label}`, (d) => {
      const scene = d as Content['scene'];
      if (!scene.compositions)
        scene.compositions = { active: id, layouts: { [id]: { label, story, guide: 'thirds', focus } } };
      else scene.compositions.layouts[id] = { label, story, guide: 'thirds', focus, tiles: structuredClone(scene.tiles) };
    });
    if (!r.ok) return toast(r.error, 'error');
    toast(`Created layout “${label}”`, 'ok');
  };

  // ── guides overlay (label layer: hidden in Present mode and clean captures) ──
  let guidesOn = false;
  const overlay = document.createElementNS(svgNS, 'svg');
  overlay.setAttribute('aria-hidden', 'true');
  overlay.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:none';
  vp.labelLayer.append(overlay);
  ctx.own(() => overlay.remove());

  const diag = h('div', { class: 'small' });
  const camDir = new THREE.Vector3();
  const proj = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const bodyPt = new THREE.Vector3();

  /** World point of the active layout's focus (filled slot → its object, else the tile/slot anchor). */
  const focusPoint = (): { p: THREE.Vector3; name: string; match: (r: PickResult) => boolean } | null => {
    const f = store.content.scene.compositions?.layouts[store.content.scene.compositions.active]?.focus;
    if (!f) return null;
    const t = w.resolvedTiles.find((x) => x.id === f.tile);
    if (!t) return null;
    if (f.slot) {
      const pv = vp.propFor(f.tile, f.slot);
      if (pv) {
        const p = pv.group.position.clone();
        p.y += pv.def.height * pv.slot.scale * 0.7;
        return { p, name: pv.def.label, match: (r) => r.kind === 'prop' && r.prop.tileId === f.tile && r.prop.slotId === f.slot };
      }
      const anchor = store.content.standards.tile.slots[f.slot];
      if (anchor) {
        const [rx, rz] = rotateLocal(anchor[0], anchor[1], t.placement.rot);
        return { p: new THREE.Vector3(t.origin[0] + rx, t.origin[1] + 0.3, t.origin[2] + rz), name: `${f.tile}.${f.slot} (empty)`, match: (r) => r.kind === 'tile' && r.tile.id === f.tile };
      }
    }
    const [x, y, z] = t.origin;
    const water = w.physical.layout.sample(x, z)?.water;
    const ground = water ? y - store.content.standards.tile.waterDepth : y;
    return { p: new THREE.Vector3(x, ground + 0.02, z), name: f.tile, match: (r) => r.kind === 'tile' && r.tile.id === f.tile };
  };

  /** Camera-aware crop/occlusion of one world point, reusing the world's own picking. */
  const sample = (p: THREE.Vector3, match: (r: PickResult) => boolean): { u: number; v: number; state: 'clear' | 'occluded' | 'cropped'; by: string } => {
    w.camera.getWorldDirection(camDir);
    if (tmp.copy(p).sub(w.camera.position).dot(camDir) <= 0.02) return { u: -0.05, v: -0.05, state: 'cropped', by: '' };
    proj.copy(p).project(w.camera);
    const u = (1 + proj.x) / 2;
    const v = (1 - proj.y) / 2;
    if (u < 0 || u > 1 || v < 0 || v > 1 || Math.abs(proj.z) > 1) return { u, v, state: 'cropped', by: '' };
    const r = w.pick(proj.x, proj.y);
    if (r.kind === 'none' || match(r) || r.point.distanceToSquared(w.camera.position) >= p.distanceToSquared(w.camera.position))
      return { u, v, state: 'clear', by: '' };
    const by = r.kind === 'prop' ? r.prop.def.label : r.kind === 'tile' ? `tile ${r.tile.id}` : r.kind === 'creature' ? r.agent.name : '';
    return { u, v, state: 'occluded', by };
  };

  const drawGuides = (): void => {
    overlay.style.display = guidesOn ? '' : 'none';
    if (!guidesOn) {
      overlay.replaceChildren();
      clear(diag);
      return;
    }
    const rect = vp.host.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    overlay.setAttribute('viewBox', `0 0 ${width} ${height}`);
    overlay.replaceChildren();
    const svg = (tag: string, attrs: Record<string, number | string>): void => {
      const node = document.createElementNS(svgNS, tag);
      for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
      overlay.append(node);
    };
    const grid = (lines: readonly number[], stroke: string): void => {
      for (const t of lines) {
        svg('line', { x1: t * width, y1: 0, x2: t * width, y2: height, stroke, 'stroke-dasharray': '5 5' });
        svg('line', { x1: 0, y1: t * height, x2: width, y2: t * height, stroke, 'stroke-dasharray': '5 5' });
      }
    };
    grid([1 / 3, 2 / 3], GRID_STROKE);
    const guide = store.content.scene.compositions?.layouts[store.content.scene.compositions.active]?.guide;
    if (guide === 'symmetric') svg('line', { x1: width / 2, x2: width / 2, y1: 0, y2: height, stroke: GUIDE_STROKE, 'stroke-width': 2 });
    if (guide === 'golden') {
      grid(GOLDEN, GUIDE_STROKE);
      let d = '';
      for (let i = 0; i <= 112; i++) {
        const [x, y] = spiral(i / 16);
        d += `${i ? ' L' : 'M'}${(GOLDEN[1] * width + x * height).toFixed(1)} ${(GOLDEN[1] * height + y * height).toFixed(1)}`;
      }
      svg('path', { d, fill: 'none', stroke: GUIDE_STROKE, 'stroke-width': 2 });
    }
    // projected focal marker and creature sightlines (crop/occlusion at the current camera)
    const lines: string[] = [];
    const focus = focusPoint();
    if (focus) {
      const s = sample(focus.p, focus.match);
      svg('circle', { cx: (s.u * width).toFixed(1), cy: (s.v * height).toFixed(1), r: 9, stroke: STATE_STROKE[s.state], 'stroke-width': 2, fill: 'none' });
      lines.push(`Focus “${focus.name}”: ${s.state}${s.by ? ` (behind ${s.by})` : ''}`);
    }
    const a = w.agents[0];
    if (a) {
      let clearCount = 0;
      for (const k of [0.28, 0.55, 0.82]) {
        const s = sample(bodyPt.copy(a.pos).setY(a.pos.y + a.rig.worldHeight * k), (r) => r.kind === 'creature' && r.agent === a);
        if (s.state === 'clear') clearCount++;
        svg('circle', { cx: (s.u * width).toFixed(1), cy: (s.v * height).toFixed(1), r: 5, stroke: STATE_STROKE[s.state], 'stroke-width': 2, fill: 'none' });
      }
      lines.push(`Creature sightlines: ${clearCount}/3 clear (eye line, body, crown)`);
    }
    clear(diag, lines.map((l) => h('div', { class: 'muted' }, l)));
  };

  const guidesBox = checkbox(false, (v) => {
    guidesOn = v;
    drawGuides();
  }, 'composition guides');
  guidesBox.querySelector('input')!.id = 'm05-guides';

  // bounded frames: nothing runs while off; while on, at most one redraw per 80 ms, and only
  // when the camera, the viewport size or (twice a second) the world actually moved
  let acc = 0;
  let sig = '';
  ctx.frame((dt: number) => {
    if (!guidesOn) {
      acc = 0;
      return;
    }
    acc += dt;
    if (acc < 0.08) return;
    acc = 0;
    const c = w.camera;
    const t = vp.controls.target;
    const next = `${c.position.x.toFixed(3)} ${c.position.y.toFixed(3)} ${c.position.z.toFixed(3)} ${c.fov} ${t.x.toFixed(3)} ${t.y.toFixed(3)} ${t.z.toFixed(3)} ${vp.host.clientWidth}x${vp.host.clientHeight} ${Math.floor(w.time * 2)}`;
    if (next === sig) return;
    sig = next;
    drawGuides();
  });
  const offRebuilt = w.on('rebuilt', () => {
    sig = '';
  });
  ctx.own(offRebuilt);

  // ── clearance & massing: the existing overlays, not a second physics ──
  const chips = h('div');
  const drawChips = (): void => {
    clear(
      chips,
      h('div', { class: 'chips' },
        checkbox(vp.overlays.nav, (v) => vp.setOverlay('nav', v), 'nav cells'),
        checkbox(vp.overlays.colliders, (v) => vp.setOverlay('colliders', v), 'colliders'),
        checkbox(w.silhouette, (v) => { w.silhouette = v; }, 'ink silhouette'),
      ),
      h('div', { class: 'legend' },
        h('span', null, h('i', { style: { background: '#74c98a' } }), 'walkable'),
        h('span', null, h('i', { style: { background: '#f2a15c' } }), 'blocked'),
        h('span', null, h('i', { style: { background: '#e0a24f' } }), 'object collider')),
    );
  };
  drawChips();
  vp.overlayListeners.add(drawChips);
  ctx.own(() => vp.overlayListeners.delete(drawChips));

  // ── matched camera pair: the default preset framing and its mirror through the same target
  // (same distance and pitch, yaw + 180°). Studio camera state only — nothing is saved. ──
  const mirrorAngle = (): void => {
    vp.takeCamera();
    const t = vp.controls.target;
    const p = w.camera.position;
    p.set(t.x * 2 - p.x, p.y, t.z * 2 - p.z);
    vp.controls.update();
  };

  const redraw = (): void => {
    drawBank();
    if (guidesOn) sig = ''; // force one guide refresh after the world applied the new buffer
  };
  redraw();
  ctx.watch((e) => {
    if (e.type === 'change' && e.key === 'scene') redraw();
  });

  const el = card(
    'Forest compositions',
    h('p', { class: 'muted small' }, 'Switch to compare or edit an arrangement. Save applies the selected layout to the desktop. Switching never approves a proposal.'),
    bankEl,
    row('Guides', guidesBox),
    diag,
    row('Clearance', chips),
    row('Camera', h('div', { class: 'chips' },
      button('Default angle', () => vp.applyPreset(store.content.environment.camera.default), { kind: 'chip', title: 'The desktop default preset framing' }),
      button('Mirror angle', () => mirrorAngle(), { kind: 'chip', title: 'Same distance and pitch from the opposite side — the matched pair for judging balance and occlusion' }),
    )),
    h('div', { class: 'actions' }, button('Snapshot current as layout', () => {
      void snapshot();
    }, { kind: 'ghost', title: 'Park the current arrangement as a new layout (label + story)' })),
  );
  el.id = 'm05-composition';
  return el;
}
