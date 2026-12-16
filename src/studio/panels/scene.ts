/**
 * Scene workspace: the modular tile diorama. Tile map (drag to move/swap, click to select, + to add),
 * tile and slot editing, connection/nav validation, overlays, A* path test, the variant swap test
 * and the composition layouts (named arrangements, framing guides, focus — Milestone 05).
 */
import * as THREE from 'three';
import type { StudioCtx, Workspace } from '../ctx.ts';
import { h, card, row, button, selectField, numberField, checkbox, toast, fmt, clear } from '../ui.ts';
import { moveTile, rotateTile, setLevel, setTileType, removeTile, fillSlot, patchSlot, uniqueTileId, occupied } from '../sceneOps.ts';
import { variantSwapTest } from '../../core/invariants.ts';
import { rotateCells, SIDE_DIR, type Side } from '../../core/tiles.ts';
import { validateContent } from '../../core/validate.ts';
import { HABITAT_SCENES } from '../../core/content.ts';
import type { Content } from '../../core/schema.ts';
import { physicalWorldCard, SURF } from './physical.ts';
import { scaleCard } from './scale.ts';
import { compositionCard } from './composition.ts';
import { spatialInspectorCard } from '../spatialInspector.ts';


export const sceneWorkspace: Workspace = {
  id: 'scene',
  label: 'Scene & Tiles',
  icon: '▦',
  hint: 'Arrange modular tiles, fill object slots, check connections and navigation',
  render(ctx) {
    const { store, vp } = ctx;
    let newType = Object.keys(store.content.tiles.types)[0];
    let report = validateContent(store.content);

    // ── tile map ────────────────────────────────────────────
    const mapBody = h('div', { class: 'tilemap-wrap' });
    const drawMap = () => {
      const c = store.content;
      const tiles = c.scene.tiles;
      const xs = tiles.map((t) => t.x), zs = tiles.map((t) => t.z);
      const x0 = Math.min(...xs) - 1, x1 = Math.max(...xs) + 1, z0 = Math.min(...zs) - 1, z1 = Math.max(...zs) + 1;
      const sel = store.selection;
      const selTile = sel && sel.kind !== 'creature' ? sel.tile : null;
      const grid = h('div', { class: 'tilemap', style: { gridTemplateColumns: `repeat(${x1 - x0 + 1}, 52px)` } });
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          const t = occupied(c.scene, x, z);
          if (t) {
            const type = c.tiles.types[t.type];
            const cells = type ? rotateCells(type.cells, t.rot) : [];
            const mini = h('div', { class: 'mini', style: { gridTemplateColumns: `repeat(${cells.length || 1}, 1fr)` } }, cells.flatMap((r) => r.split('').map((code) => h('i', { style: { background: SURF[code] ?? '#ddd' } }))));
            const el = h('div', { class: `tm-tile ${selTile === t.id ? 'sel' : ''}`, 'data-x': x, 'data-z': z, title: `${t.id} · ${t.type} · rot ${t.rot * 90}° · level ${t.level}\nDrag to move/swap` }, mini, h('span', { class: 'lvl' }, `L${t.level}`), h('span', { class: 'rot' }, `${t.rot * 90}°`));
            el.addEventListener('pointerdown', (e) => startDrag(e, t.id, x, z));
            grid.append(el);
          } else {
            const adjacent = tiles.some((o) => Math.abs(o.x - x) + Math.abs(o.z - z) === 1);
            const el = h('div', { class: `tm-empty ${adjacent ? 'add' : ''}`, 'data-x': x, 'data-z': z, title: adjacent ? `Add a "${newType}" tile at (${x}, ${z})` : '' }, adjacent ? '+' : '');
            if (adjacent) el.addEventListener('click', () => addAt(x, z));
            grid.append(el);
          }
        }
      }
      // broken seams
      const bad = vp.edgeReport.filter((r) => !r.ok);
      clear(mapBody, grid, h('div', { class: 'legend' }, Object.entries(c.tiles.surfaces).map(([code, s]) => h('span', null, h('i', { style: { background: SURF[code] ?? '#ddd' } }), s.label)), h('span', { class: bad.length ? 'bad' : 'ok' }, bad.length ? `${bad.length} broken seam${bad.length > 1 ? 's' : ''}` : `${vp.edgeReport.length} seams OK`)));
    };
    const addAt = (x: number, z: number) => {
      const s = store.content.scene;
      const nb = s.tiles.find((o) => Math.abs(o.x - x) + Math.abs(o.z - z) === 1);
      const id = uniqueTileId(s, x, z);
      const r = store.update('scene', `Add ${newType} tile`, (d) => {
        (d as Content['scene']).tiles.push({ id, type: newType, x, z, rot: 0, level: nb?.level ?? 0, slots: {} });
      });
      if (r.ok) store.select({ kind: 'tile', tile: id });
      else toast(r.error, 'error');
    };
    let drag: { id: string; x: number; z: number; sx: number; sy: number } | null = null;
    const startDrag = (e: PointerEvent, id: string, x: number, z: number) => {
      drag = { id, x, z, sx: e.clientX, sy: e.clientY };
      const up = (ev: PointerEvent) => {
        window.removeEventListener('pointerup', up);
        const d = drag;
        drag = null;
        if (!d) return;
        if (Math.hypot(ev.clientX - d.sx, ev.clientY - d.sy) < 5) return store.select({ kind: 'tile', tile: d.id });
        const target = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null)?.closest('[data-x]') as HTMLElement | null;
        if (!target) return;
        const tx = +target.dataset.x!, tz = +target.dataset.z!;
        if (tx !== d.x || tz !== d.z) moveTile(store, d.id, tx - d.x, tz - d.z);
      };
      window.addEventListener('pointerup', up);
    };
    const currentSceneId = store.content.scene.meta.id in HABITAT_SCENES ? store.content.scene.meta.id : 'forest-glade';
    const mapCard = card(
      'Tile layout',
      row(
        'Habitat scene',
        selectField(
          Object.entries(HABITAT_SCENES).map(([k, s]) => [k, s.label] as [string, string]),
          currentSceneId,
          (v) => {
            const next = new URL(location.href);
            if (v === 'forest-glade') next.searchParams.delete('scene');
            else next.searchParams.set('scene', v);
            location.href = next.toString();
          },
        ),
      ),
      h('p', { class: 'muted small' }, 'Drag a tile onto another cell to move it (or swap two tiles). Click + to add. Keys: arrows move · R rotate · PgUp/PgDn level · Del remove.'),
      row('New tile type', selectField(Object.entries(store.content.tiles.types).map(([k, t]) => [k, t.label] as [string, string]), newType, (v) => { newType = v; drawMap(); })),
      mapBody,
    );

    // ── selected tile ───────────────────────────────────────
    const tileBody = h('div');
    const drawTile = () => {
      const sel = store.selection;
      const c = store.content;
      const t = sel && sel.kind !== 'creature' ? c.scene.tiles.find((x) => x.id === sel.tile) : undefined;
      if (!t) return void clear(tileBody, h('p', { class: 'muted' }, 'Select a tile in the viewport or the map.'));
      const dirBtn = (label: string, side: Side) => button(label, () => moveTile(store, t.id, ...SIDE_DIR[side]), { kind: 'chip', title: `Move ${side.toUpperCase()}` });
      const slotRows = Object.keys(c.standards.tile.slots).map((slotId) => {
        const f = t.slots[slotId];
        const isSel = sel?.kind === 'slot' && sel.slot === slotId;
        const objSel = selectField([['', '— empty —'], ...Object.entries(c.objects.objects).map(([k, o]) => [k, `${o.label} (${o.category})`] as [string, string])], f?.object ?? '', (v) => {
          fillSlot(store, t.id, slotId, v ? { object: v } : null);
          store.select({ kind: 'slot', tile: t.id, slot: slotId });
        });
        return h('div', { class: `slot-row ${isSel ? 'sel' : ''}`, 'data-slot': slotId }, button(slotId, () => store.select({ kind: 'slot', tile: t.id, slot: slotId }), { kind: 'chip', active: isSel, title: 'Select slot (gizmo)' }), objSel, f ? h('small', { class: 'muted' }, f.variant ?? c.objects.objects[f.object]?.defaultVariant ?? '') : null);
      });
      clear(
        tileBody,
        row('Tile', h('code', null, t.id), h('small', { class: 'muted' }, ` (${t.x}, ${t.z})`)),
        row('Type', selectField(Object.entries(c.tiles.types).map(([k, tt]) => [k, tt.label] as [string, string]), t.type, (v) => setTileType(store, t.id, v))),
        row('Rotation', button('⟲', () => rotateTile(store, t.id, -1), { kind: 'chip', title: 'Counter-clockwise (Shift+R)' }), h('b', { class: 'val' }, `${t.rot * 90}°`), button('⟳', () => rotateTile(store, t.id, 1), { kind: 'chip', title: 'Clockwise (R)' })),
        row('Level', button('−', () => setLevel(store, t.id, -1), { kind: 'chip' }), h('b', { class: 'val' }, String(t.level)), button('+', () => setLevel(store, t.id, 1), { kind: 'chip' }), h('small', { class: 'muted' }, ` ${fmt(t.level * c.standards.tile.levelHeight, 2)}u`)),
        row('Move', dirBtn('N', 'n'), dirBtn('W', 'w'), dirBtn('E', 'e'), dirBtn('S', 's')),
        h('h4', null, 'Object slots'),
        slotRows,
        h('div', { class: 'actions' }, button('Frame (F)', () => vp.frameSelection(), { kind: 'ghost' }), button('Remove tile', () => removeTile(store, t.id), { kind: 'danger' })),
      );
    };
    const tileCard = card('Selected tile', tileBody);

    // ── selected slot object ────────────────────────────────
    const slotBody = h('div');
    const drawSlot = () => {
      const sel = store.selection;
      const c = store.content;
      if (sel?.kind !== 'slot') return void clear(slotBody, h('p', { class: 'muted' }, 'Select an object (click it) or a slot marker to place, move and swap variants.'));
      const t = c.scene.tiles.find((x) => x.id === sel.tile);
      const f = t?.slots[sel.slot];
      if (!t || !f) return void clear(slotBody, h('p', { class: 'muted' }, `Slot ${sel.tile}.${sel.slot} is empty: choose an object in "Selected tile".`));
      const obj = c.objects.objects[f.object];
      const variant = f.variant ?? obj?.defaultVariant ?? '';
      const live = (fn: (g: THREE.Group) => void) => {
        const pv = vp.propFor(sel.tile, sel.slot);
        if (pv) fn(pv.group);
      };
      clear(
        slotBody,
        row('Object', h('b', null, obj?.label ?? f.object), h('small', { class: 'muted' }, ` ${obj?.category ?? ''}`)),
        obj && Object.keys(obj.variants).length > 1
          ? row('Variant', h('div', { class: 'chips' }, Object.entries(obj.variants).map(([vid, v]) => button(h('span', null, v.label, h('small', null, ` ${v.rarity ?? 'Unassigned'}`)), () => patchSlot(store, t.id, sel.slot, { variant: vid === obj.defaultVariant ? undefined : vid }, `Variant → ${v.label}`), { kind: 'chip', active: vid === variant }))))
          : null,
        row('Rotate °', numberField({ value: f.rot ?? 0, min: -180, max: 180, step: 1, onInput: (v, final) => (final ? patchSlot(store, t.id, sel.slot, { rot: v || undefined }) : live((g) => (g.rotation.y = -t.rot * (Math.PI / 2) + THREE.MathUtils.degToRad(v)))) })),
        row('Scale', numberField({ value: f.scale ?? 1, min: 0.5, max: 1.6, step: 0.01, onInput: (v, final) => (final ? patchSlot(store, t.id, sel.slot, { scale: v === 1 ? undefined : v }) : live((g) => g.scale.setScalar(v))) })),
        row('Offset', h('code', null, f.offset ? `${fmt(f.offset[0], 3)}, ${fmt(f.offset[1], 3)}` : '0, 0'), f.offset ? button('reset', () => patchSlot(store, t.id, sel.slot, { offset: undefined }, 'Reset offset'), { kind: 'chip' }) : null),
        row('Gizmo', button('Move (W)', () => { vp.setGizmoMode('translate'); drawSlot(); }, { kind: 'chip', active: vp.gizmoMode === 'translate' }), button('Rotate (E)', () => { vp.setGizmoMode('rotate'); drawSlot(); }, { kind: 'chip', active: vp.gizmoMode === 'rotate' }), checkbox(vp.snap, (v) => vp.setSnap(v), 'snap')),
        h('div', { class: 'actions' }, button('Edit object def', () => { ctx.go('objects'); }, { kind: 'ghost' }), button('Clear slot', () => fillSlot(store, t.id, sel.slot, null), { kind: 'danger' })),
      );
    };
    const slotCard = card('Selected object', slotBody);

    // ── validation ──────────────────────────────────────────
    const valBody = h('div');
    const drawValidation = () => {
      const s = report.stats;
      const errors = report.issues.filter((i) => i.severity === 'error');
      const warns = report.issues.filter((i) => i.severity === 'warning');
      const bad = vp.edgeReport.filter((r) => !r.ok);
      const walkTo = vp.world.pois.filter((p) => p.cell).length;
      clear(
        valBody,
        h('div', { class: 'kv' }, [
          ['Tiles', s.tiles], ['Seams', `${s.connections ?? vp.edgeReport.length} (${bad.length} broken)`], ['Walkable cells', s.walkableCells], ['Nav islands', s.navComponents], ['Walk-to POIs reachable', `${s.reachablePois ?? '–'} / ${walkTo}`], ['Perches & lilies', vp.world.pois.length - walkTo],
        ].map(([k, v]) => h('div', null, h('span', null, String(k)), h('b', { class: k === 'Nav islands' && Number(v) > 1 ? 'bad' : '' }, String(v ?? '–'))))),
        bad.map((r) => h('div', { class: 'issue error' }, `${r.a} ↔ ${r.b} (${r.side}): ${r.reason ?? 'mismatch'}`)),
        errors.map((i) => h('div', { class: 'issue error' }, h('b', null, i.area), ' ', i.message)),
        warns.slice(0, 12).map((i) => h('div', { class: 'issue warn' }, h('b', null, i.area), ' ', i.message)),
        !errors.length && !bad.length ? h('div', { class: 'issue ok' }, '✔ Tiles connect, navigation is continuous, all references resolve.') : null,
      );
    };
    // ── authored creature roster ───────────────────────────
    let addSpecies = Object.keys(store.content.families.families)[0] ?? 'curlet';
    const creatureBody = h('div');
    const drawCreatures = () => {
      const c = store.content;
      clear(
        creatureBody,
        row('Add species', selectField(Object.entries(c.families.families).map(([id, family]) => [id, family.label] as [string, string]), addSpecies, (value) => { addSpecies = value; drawCreatures(); }),
          button('Add creature', () => {
            const idBase = `studio-${addSpecies}`;
            const used = new Set(c.scene.creatures.map((creature) => creature.id));
            let index = 1;
            while (used.has(`${idBase}-${index}`)) index++;
            const spawnTile = c.scene.tiles[0]?.id ?? '';
            const result = store.update('scene', `Add ${c.families.families[addSpecies]?.label ?? addSpecies}`, (draft) => {
              (draft as Content['scene']).creatures.push({ id: `${idBase}-${index}`, species: addSpecies, variant: c.creature.defaultVariant, name: c.families.families[addSpecies]?.label ?? addSpecies, spawnTile });
            });
            if (!result.ok) toast(result.error, 'error');
          }, { kind: 'primary' })),
        c.scene.creatures.map((creature) => h('div', { class: 'slot-row' },
          button(creature.name || creature.id, () => store.select({ kind: 'creature', id: creature.id }), { kind: 'chip', active: store.selection?.kind === 'creature' && store.selection.id === creature.id }),
          selectField(Object.entries(c.families.families).map(([id, family]) => [id, family.label] as [string, string]), creature.species, (species) => {
            store.update('scene', `Set ${creature.id} species`, (draft) => {
              const target = (draft as Content['scene']).creatures.find((entry) => entry.id === creature.id);
              if (target) target.species = species;
            });
          }),
          selectField(c.scene.tiles.map((tile) => [tile.id, tile.id] as [string, string]), creature.spawnTile, (spawnTile) => {
            store.update('scene', `Move ${creature.id} spawn`, (draft) => {
              const target = (draft as Content['scene']).creatures.find((entry) => entry.id === creature.id);
              if (target) target.spawnTile = spawnTile;
            });
          }),
          button('×', () => { store.update('scene', `Remove ${creature.id}`, (draft) => {
            (draft as Content['scene']).creatures = (draft as Content['scene']).creatures.filter((entry) => entry.id !== creature.id);
          }); }, { kind: 'danger', title: 'Remove from the scene roster' }),
        )),
      );
    };
    drawCreatures();
    const creatureRosterCard = card('Scene creatures', h('p', { class: 'muted small' }, 'Choose any registered body family for a scene creature. This edits only the Studio scene roster; it does not change starter saves, hatch pools or economy.'), creatureBody);

    const valCard = card('Validation (live)', valBody);

    // ── overlays & A* ───────────────────────────────────────
    const pathOut = h('div', { class: 'small' });
    vp.onPathTest = (r) => {
      if (!r) return void clear(pathOut);
      clear(pathOut, r.cells ? h('div', { class: 'issue ok' }, `✔ Path found: ${r.cells.length} cells, ${fmt(r.length, 2)}u, across ${r.tiles.length} tile${r.tiles.length > 1 ? 's' : ''} (${r.tiles.join(' → ')})`) : h('div', { class: 'issue error' }, '✘ No path between these cells'));
    };
    ctx.own(() => (vp.onPathTest = () => {}));
    // the nav-cells toggle lives in the Physical world card's diagnostics; these stay the composition overlays
    const ovChips = h('div');
    const drawOvChips = () => {
      clear(ovChips, h('div', { class: 'chips' }, (['edges', 'pois', 'path'] as const).map((k) => checkbox(vp.overlays[k], (v) => vp.setOverlay(k, v), { edges: 'Tile seams', pois: 'POIs', path: 'Creature path' }[k]))));
    };
    drawOvChips();
    vp.overlayListeners.add(drawOvChips);
    ctx.own(() => vp.overlayListeners.delete(drawOvChips));
    const ovCard = card(
      'Overlays & navigation test',
      ovChips,
      h('div', { class: 'legend' }, [['#74c98a', 'walkable'], ['#f2a15c', 'blocked by object'], ['#5fb2ea', 'water'], ['#a98af0', 'object POI'], ['#55c6e6', 'pond POI']].map(([c, l]) => h('span', null, h('i', { style: { background: c } }), l))),
      row('A* test', checkbox(vp.pathTestOn, (v) => { vp.setPathTest(v); if (v) vp.setOverlay('nav', true); toast(v ? 'Click a start cell, then a goal cell in the viewport' : 'Path test off'); }, 'click start → goal')),
      pathOut,
    );

    // ── variant swap test ───────────────────────────────────
    const swapOut = h('div', { class: 'small' });
    const multi = Object.entries(store.content.objects.objects).filter(([, o]) => Object.keys(o.variants).length > 1);
    let swapObj = multi.find(([k]) => k.includes('tree'))?.[0] ?? multi[0]?.[0] ?? '';
    const swapCard = card(
      'Variant swap test',
      h('p', { class: 'muted small' }, 'Swaps every placed instance through each variant and checks that nav cells, POIs and anchors stay identical.'),
      row('Object', selectField(multi.map(([k, o]) => [k, o.label] as [string, string]), swapObj, (v) => (swapObj = v))),
      h('div', { class: 'actions' },
        button('Run test', () => {
          const r = variantSwapTest(store.content, swapObj);
          clear(swapOut, h('div', { class: `issue ${r.ok ? 'ok' : 'error'}` }, `${r.ok ? '✔' : '✘'} ${r.instances} placed × ${r.variants.length} variants: ${r.ok ? 'placement & navigation unchanged' : 'navigation changed!'}`), r.detail.map((d) => h('div', { class: 'muted' }, d)));
        }, { kind: 'primary' }),
        button('Cycle in scene', () => {
          const obj = store.content.objects.objects[swapObj];
          if (!obj) return;
          const ids = Object.keys(obj.variants);
          const cur = store.content.scene.tiles.flatMap((t) => Object.values(t.slots)).find((f) => f.object === swapObj);
          const next = ids[(ids.indexOf(cur?.variant ?? obj.defaultVariant) + 1) % ids.length];
          store.update('scene', `All ${obj.label} → ${obj.variants[next].label}`, (d) => {
            for (const t of (d as Content['scene']).tiles) for (const f of Object.values(t.slots)) if (f.object === swapObj) f.variant = next === obj.defaultVariant ? undefined : next;
          });
        }, { kind: 'ghost', title: 'Set every instance to the next variant (undoable)' }),
      ),
      swapOut,
    );

    const redrawAll = () => {
      drawMap();
      drawTile();
      drawSlot();
    };
    redrawAll();
    drawValidation();
    ctx.watch((e) => {
      if (e.type === 'selection') redrawAll();
      if (e.type === 'change' && (e.key === 'scene' || e.key === 'tiles' || e.key === 'objects' || e.key === 'standards')) {
        redrawAll();
        if (e.key === 'scene') drawCreatures();
      }
    });
    let vTimer = 0;
    const offRebuilt = vp.world.on('rebuilt', () => {
      clearTimeout(vTimer);
      vTimer = window.setTimeout(() => {
        report = validateContent(store.content);
        drawValidation();
        drawMap();
      }, 120);
    });
    ctx.own(offRebuilt);
    return h('div', null, mapCard, compositionCard(ctx), creatureRosterCard, tileCard, slotCard, spatialInspectorCard(ctx), physicalWorldCard(ctx), valCard, scaleCard(ctx), ovCard, swapCard);
  },
};
