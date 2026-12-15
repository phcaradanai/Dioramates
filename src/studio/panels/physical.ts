/**
 * Functional Physical World card (Milestone 04), rendered inside the Scene & Tiles workspace:
 * the canonical physics-facing numbers of the diorama — the selected object's collider
 * (legacy unset = footprint blocking), per-code surface walkability/classification, the selected
 * tile's level, navigation constraints, the creature's collision radius and optional physical
 * body, and pond depth — plus the physical diagnostics overlays (nav cells, collider shapes,
 * contacts) and a click trial that walks the real body along the live navigation.
 * Every edit is one validated, undoable Store edit of content. The diagnostics are Studio-only:
 * zero draw cost while off, never drawn in the desktop window or in presentation captures.
 */
import type * as THREE from 'three';
import type { StudioCtx } from '../ctx.ts';
import { h, card, row, button, checkbox, numberField, selectField, toast, fmt, clear } from '../ui.ts';
import { setLevel } from '../sceneOps.ts';
import type { Content, ObjectDefT } from '../../core/schema.ts';
import type { CreatureAgent } from '../../world/agent.ts';
import { physicalMotion, pondProfile } from '../../core/physical.ts';

type ColliderDef = NonNullable<ObjectDefT['collider']>;
type MotionPhysical = NonNullable<Content['creature']['motion']['physical']>;

// editor map colours per surface code (display only; also used by the Scene tile map)
export const SURF: Record<string, string> = { g: '#9fcf7f', p: '#e9d39f', s: '#c8c2d8', w: '#7fc6ee' };

/** Editor-only overlay colours for the physical diagnostics (display, not game content). */
export const PHYS_COLORS = {
  collider: { terrain: 0x66c7c2, object: 0xe0a24f, boundary: 0xb08ae8, creature: 0xe96d9d },
  contact: { step: 0x6fe08a, land: 0x55c6e6, rest: 0xffc94d, bump: 0xf04e6e },
};

/** `#rrggbb` form of an editor overlay colour, for DOM legends. */
export const physCss = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;

// ───────────────────────────────────────────── the card

const hint = (text: string): HTMLElement => h('p', { class: 'muted' }, text);
const r3 = (v: number): number => Math.round(v * 1000) / 1000;

export function physicalWorldCard(ctx: StudioCtx): HTMLElement {
  const { store, vp } = ctx;

  // ── object collider ──────────────────────────────────────
  const objBody = h('div');
  const drawCollider = (): void => {
    const sel = store.selection;
    const c = store.content;
    if (sel?.kind !== 'slot') return void clear(objBody, hint('Click an object in the viewport (or a slot marker) to edit its collider.'));
    const t = c.scene.tiles.find((x) => x.id === sel.tile);
    const fill = t?.slots[sel.slot];
    const obj = fill ? c.objects.objects[fill.object] : undefined;
    if (!t || !fill || !obj) return void clear(objBody, hint(`Slot ${sel.tile}.${sel.slot} is empty: choose an object in "Selected tile".`));
    const col = obj.collider;
    const commit = (next: ColliderDef | undefined, label: string): void => {
      const r = store.set('objects', ['objects', fill.object, 'collider'], next, { label, coalesce: next ? `collider:${fill.object}` : undefined });
      if (!r.ok) toast(r.error, 'error');
    };
    // a committed edit redraws the card through the store watch below
    const shapeSel = selectField(
      [
        ['legacy', obj.footprint.blocks ? 'Inherited solid footprint' : 'Inherited pass-through footprint'],
        ['none', 'None (never solid)'],
        ['box', 'Box'],
        ['cylinder', 'Cylinder'],
      ],
      col?.shape ?? 'legacy',
      (v) => {
        if (v === 'legacy') return commit(undefined, `Collider legacy: ${obj.label}`);
        const hgt = r3(obj.height);
        if (v === 'none') return commit({ shape: 'none' }, `Collider none: ${obj.label}`);
        if (v === 'box')
          return commit(
            { shape: 'box', offset: [0, r3(hgt / 2), 0], size: [r3(obj.footprint.radius * 2), hgt, r3(obj.footprint.radius * 2)] },
            `Collider box: ${obj.label}`,
          );
        commit({ shape: 'cylinder', offset: [0, r3(hgt / 2), 0], radius: r3(obj.footprint.radius), height: hgt }, `Collider cylinder: ${obj.label}`);
      },
    );
    shapeSel.id = 'phys-collider-shape';
    const nf = (label: string, value: number, opts: { min?: number; max?: number; step: number }, patch: (v: number) => ColliderDef | undefined): HTMLElement =>
      numberField({ value, ...opts, onInput: (v, final) => { if (final) commit(patch(r3(v)), `Collider ${label}: ${obj.label}`); } });
    const withOffset = (i: number, v: number): ColliderDef | undefined => {
      if (!col || col.shape === 'none') return col;
      const offset = [...col.offset] as [number, number, number];
      offset[i] = v;
      return { ...col, offset };
    };
    clear(
      objBody,
      row('Object', h('b', null, obj.label), h('small', { class: 'muted' }, ` model height ${fmt(obj.height * obj.scale, 2)} m · collider dimensions use model space before slot scaling`)),
      row('Shape', shapeSel),
      col?.shape === 'box'
        ? [
            row('Center offset', nf('offset x', col.offset[0], { step: 0.01 }, (v) => withOffset(0, v)), nf('offset y', col.offset[1], { step: 0.01 }, (v) => withOffset(1, v)), nf('offset z', col.offset[2], { step: 0.01 }, (v) => withOffset(2, v))),
            row('Size w·h·d', nf('size w', col.size[0], { min: 0.01, step: 0.01 }, (v) => { if (col.shape === 'box') return { ...col, size: [v, col.size[1], col.size[2]] }; }), nf('size h', col.size[1], { min: 0.01, step: 0.01 }, (v) => { if (col.shape === 'box') return { ...col, size: [col.size[0], v, col.size[2]] }; }), nf('size d', col.size[2], { min: 0.01, step: 0.01 }, (v) => { if (col.shape === 'box') return { ...col, size: [col.size[0], col.size[1], v] }; })),
          ]
        : null,
      col?.shape === 'cylinder'
        ? [
            row('Center offset', nf('offset x', col.offset[0], { step: 0.01 }, (v) => withOffset(0, v)), nf('offset y', col.offset[1], { step: 0.01 }, (v) => withOffset(1, v)), nf('offset z', col.offset[2], { step: 0.01 }, (v) => withOffset(2, v))),
            row('Dimensions', nf('radius', col.radius, { min: 0.01, step: 0.005 }, (v) => { if (col.shape === 'cylinder') return { ...col, radius: v }; }), nf('height', col.height, { min: 0.01, step: 0.01 }, (v) => { if (col.shape === 'cylinder') return { ...col, height: v }; })),
          ]
        : null,
      h('p', { class: 'muted small' }, 'All placements use this shape with their own offsets, rotations and scales. Inherited uses the object’s footprint.'),
    );
  };

  // ── selected tile: level + surface codes ────────────────
  const tileBody = h('div');
  const drawTile = (): void => {
    const sel = store.selection;
    const c = store.content;
    const t = sel && sel.kind !== 'creature' ? c.scene.tiles.find((x) => x.id === sel.tile) : undefined;
    if (!t) return void clear(tileBody, hint('Select a tile to edit its level and surface codes.'));
    const type = c.tiles.types[t.type];
    const codes = [...new Set((type?.cells ?? []).flatMap((r) => r.split('')))];
    const lh = c.standards.tile.levelHeight;
    const setSurf = <K extends 'walkable' | 'ground' | 'cost'>(code: string, key: K, value: Content['tiles']['surfaces'][string][K]): void => {
      const r = store.set('tiles', ['surfaces', code, key], value, { label: `Surface ${code}: ${key}` });
      if (!r.ok) toast(r.error, 'error');
    };
    clear(
      tileBody,
      row('Level', button('−', () => setLevel(store, t.id, -1), { kind: 'chip' }), h('b', { class: 'val' }, String(t.level)), button('+', () => setLevel(store, t.id, 1), { kind: 'chip' }), h('small', { class: 'muted' }, ` surface at ${fmt(t.level * lh, 2)}u`)),
      codes.length
        ? h(
            'div',
            { class: 'slot-rows' },
            codes.map((code) => {
              const s = c.tiles.surfaces[code];
              if (!s) return null;
              return h(
                'div',
                { class: 'slot-row' },
                h('span', { class: 'chips' }, h('i', { style: { background: SURF[code] ?? '#ddd' } }), h('code', null, code), h('small', { class: 'muted' }, ` ${s.label}`)),
                checkbox(s.walkable, (v) => setSurf(code, 'walkable', v), 'walkable'),
                checkbox(s.ground, (v) => setSurf(code, 'ground', v), 'ground'),
                numberField({ value: s.cost, min: 0, max: 4, step: 0.05, onInput: (v, final) => { if (final) setSurf(code, 'cost', v); } }),
              );
            }),
          )
        : null,
      h('p', { class: 'muted small' }, 'Codes are shared by every tile type that uses them. Walkable feeds the nav grid, ground seals tile edges, cost biases A*.'),
    );
  };

  // ── navigation constraints & pond ────────────────────────
  const navBody = h('div');
  const drawNav = (): void => {
    const std = store.content.standards.tile;
    const setStd = (name: string, v: number, label: string): void => {
      const r = store.set('standards', ['tile', name], v, { label, coalesce: `standards:tile:${name}` });
      if (!r.ok) toast(r.error, 'error');
    };
    const stepField = h('div', { 'data-field': 'max-step-levels' }, numberField({ value: std.maxStepLevels, min: 0, max: 4, step: 1, int: true, onInput: (v, final) => { if (final) setStd('maxStepLevels', v, 'Max step levels'); } }));
    const clearance = Math.max(0, vp.world.nav.clearance - physicalMotion(store.content).radius);
    const clearField = h('div', { 'data-field': 'nav-clearance' }, numberField({ value: clearance, min: 0, max: 0.6, step: 0.005, onInput: (v, final) => { if (final) setStd('physicalClearance', v, 'Clearance beyond capsule'); } }));
    const pondField = h('div', { 'data-field': 'pond-depth' }, numberField({ value: std.waterDepth, min: 0.01, max: 0.4, step: 0.005, onInput: (v, final) => { if (final) setStd('waterDepth', v, 'Pond water offset'); } }));
    clear(
      navBody,
      row('Max step levels', stepField),
      row('Clearance beyond capsule', clearField),
      row('Pond water offset', pondField),
      h('p', { class: 'muted small' }, `The capsule can climb ${fmt(std.maxStepLevels * std.levelHeight, 2)} m. Navigation keeps ${fmt(clearance, 3)} m of extra space between it and solid props. The pond bed is ${fmt(-pondProfile(std).bedTop, 3)} m below the cap.`),
    );
  };

  // ── creature body ────────────────────────────────────────
  const creatureBody = h('div');
  const drawCreature = (): void => {
    const c = store.content.creature;
    const mo = c.motion;
    const phys = mo.physical;
    const setCr = (path: (string | number)[], v: unknown, label: string, coalesce?: string): void => {
      const r = store.set('creature', path, v, { label, coalesce });
      if (!r.ok) toast(r.error, 'error');
    };
    const bodySel = selectField(
      [
        ['inherited', 'Inherited body settings'],
        ['explicit', 'Explicit height · gravity · water'],
      ],
      phys ? 'explicit' : 'inherited',
      (v) => {
        if (v === 'inherited') setCr(['motion', 'physical'], undefined, 'Creature body settings inherited');
        else {
          const { height, gravity, water } = physicalMotion(store.content);
          setCr(['motion', 'physical'], { height, gravity, water }, 'Explicit creature body settings');
        }
      },
    );
    clear(
      creatureBody,
      row('Unscaled radius', h('div', { 'data-field': 'motion-radius' }, numberField({ value: mo.radius, min: 0.05, max: 0.6, step: 0.005, onInput: (v, final) => { if (final) setCr(['motion', 'radius'], v, 'Motion radius', 'creature:motion:radius'); } }))),
      row('Body settings', bodySel),
      phys
        ? [
            row('Body height', numberField({ value: phys.height, min: 0.1, max: 1, step: 0.005, onInput: (v, final) => { if (final) setCr(['motion', 'physical'], { ...phys, height: r3(v) }, 'Physical body height', 'creature:motion:physical'); } })),
            row('Gravity', numberField({ value: phys.gravity, min: 1, max: 25, step: 0.05, onInput: (v, final) => { if (final) setCr(['motion', 'physical'], { ...phys, gravity: r3(v) }, 'Physical gravity', 'creature:motion:physical'); } })),
            row('Water', selectField([['blocked', 'Blocked (stays out of water)'], ['wade', 'Wade (crosses shallow water)']], phys.water, (v) => setCr(['motion', 'physical'], { ...phys, water: v as MotionPhysical['water'] }, `Water: ${v}`))),
          ]
        : null,
      row('Foot contact offsets',
        numberField({ value: c.feet.spacing, min: 0, step: 0.005, onInput: (v, final) => { if (final) setCr(['feet', 'spacing'], v, 'Foot contact spacing', 'creature:feet:spacing'); } }),
        numberField({ value: c.feet.forward, step: 0.005, onInput: (v, final) => { if (final) setCr(['feet', 'forward'], v, 'Foot contact forward offset', 'creature:feet:forward'); } }),
        h('small', { class: 'muted' }, 'spacing · forward (model space)'),
      ),
      h('p', { class: 'muted small' }, `The scaled collision radius is ${fmt(physicalMotion(store.content).radius, 3)} m. Inherited settings use the runtime body defaults; explicit settings pin the standing height (≤ 1 m), gravity and water policy.`),
    );
  };

  // ── diagnostics ─────────────────────────────────────────
  const diagBody = h('div');
  const legend = h(
    'div',
    { class: 'legend' },
    ...Object.entries(PHYS_COLORS.collider).map(([k, n]) => h('span', null, h('i', { style: { background: physCss(n) } }), `${k} collider`)),
    ...Object.entries(PHYS_COLORS.contact).map(([k, n]) => h('span', null, h('i', { style: { background: physCss(n) } }), k)),
  );
  const drawDiag = (): void => {
    const cb = (id: string, k: 'nav' | 'colliders' | 'contacts', label: string): HTMLElement => {
      const box = checkbox(vp.overlays[k], (v) => vp.setOverlay(k, v), label);
      box.querySelector('input')!.id = id;
      return box;
    };
    clear(
      diagBody,
      h('div', { class: 'chips' }, cb('diag-nav', 'nav', 'nav cells'), cb('diag-colliders', 'colliders', 'colliders'), cb('diag-contacts', 'contacts', 'contacts')),
      legend,
    );
  };
  drawDiag();
  // keep the checkboxes in step with toggles made elsewhere (toolbar chips, the A* test)
  vp.overlayListeners.add(drawDiag);
  ctx.own(() => vp.overlayListeners.delete(drawDiag));

  const contactOut = h('div', { class: 'small' });
  let contactText = '';
  let contactAcc = 0;
  ctx.frame((dt: number) => {
    contactAcc += dt;
    if (contactAcc < 0.1) return;
    contactAcc = 0;
    const c = vp.overlays.contacts ? vp.world.lastContact : undefined;
    const text = c
      ? `last contact: ${c.kind} · ${c.surface} · (${fmt(c.position.x, 2)}, ${fmt(c.position.y, 2)}, ${fmt(c.position.z, 2)}) · ${fmt(c.intensity, 2)}`
      : vp.overlays.contacts
        ? 'no contact yet'
        : '';
    if (text === contactText) return;
    contactText = text;
    clear(contactOut, h('span', { class: 'muted' }, text));
  });

  // ── motion trial ─────────────────────────────────────────
  // Reuses the existing click-to-walk affordance (playerTarget + goto): nothing is saved.
  let forced: { agent: CreatureAgent; paused: boolean } | null = null;
  const trialStatus = h('p', { class: 'muted small', role: 'status' });
  const sendTo = (point: THREE.Vector3): void => {
    const world = vp.world;
    const agent = world.agents[0];
    const target = world.nav.cellAt(point.x, point.z);
    if (!agent || !target?.walkable) {
      trialStatus.textContent = 'Pick walkable ground.';
      return;
    }
    if (forced) forced.agent.brain.paused = forced.paused;
    world.playerTarget = point;
    if (!agent.goto({ do: 'goto', target: 'player' })) {
      forced = null;
      trialStatus.textContent = 'No walkable route to that point.';
      return;
    }
    forced = { agent, paused: agent.brain.paused };
    agent.brain.paused = true;
    trialStatus.textContent = vp.paused ? 'Walk queued. Resume the simulation (Space) to see it.' : 'Walking the live navigation path — watch the contact marker and collider bumps.';
  };
  const trialBox = checkbox(false, (v) => {
    vp.onGroundAction = v ? sendTo : null;
    trialStatus.textContent = v ? 'Click walkable ground in the viewport.' : '';
  }, 'click sends the creature');
  trialBox.querySelector('input')!.id = 'phys-trial';
  ctx.frame(() => {
    if (forced && !forced.agent.moving()) {
      forced.agent.brain.paused = forced.paused;
      forced = null;
    }
  });
  ctx.own(() => {
    if (forced) forced.agent.brain.paused = forced.paused;
    vp.onGroundAction = null;
  });

  const redraw = (): void => {
    drawCollider();
    drawTile();
    drawNav();
    drawCreature();
  };
  redraw();
  ctx.watch((e) => {
    if (e.type === 'selection') redraw();
    if (e.type === 'change' && ['objects', 'tiles', 'scene', 'standards', 'creature'].includes(e.key ?? '')) redraw();
  });
  const el = card(
    'Physical world (functional)',
    h('h4', null, 'Object collider'),
    objBody,
    h('h4', null, 'Tile surfaces & level'),
    tileBody,
    h('h4', null, 'Navigation & pond'),
    navBody,
    h('h4', null, 'Creature body'),
    creatureBody,
    h('h4', null, 'Diagnostics'),
    diagBody,
    contactOut,
    h('h4', null, 'Motion trial'),
    h('div', { class: 'chips' }, trialBox),
    trialStatus,
  );
  el.id = 'phys-card';
  return el;
}
