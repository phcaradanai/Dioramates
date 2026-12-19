/**
 * Lighting & environment (time of day, camera framing, backdrops, wind/VFX), palette & materials,
 * and the object library. All edits are content edits applied live to the shared world.
 */
import * as THREE from 'three';
import type { StudioCtx, Workspace } from '../ctx.ts';
import { h, card, row, button, selectField, numberField, checkbox, textField, toast, ask, fmt, clear } from '../ui.ts';
import { inspectorCard } from '../inspector.ts';
import { auditPalette } from '../../core/color.ts';
import { fillSlot } from '../sceneOps.ts';
import { SECTION_KEYS } from '../../core/content.ts';

// ───────────────────────────────────────────────────────────── lighting & environment

export const lightingWorkspace: Workspace = {
  id: 'lighting',
  label: 'Light & Environment',
  icon: '☀',
  hint: 'Time of day, sun and sky keys, camera framing, backdrops, wind and VFX',
  render(ctx) {
    const { store, vp } = ctx;
    const w = vp.world;
    const timingWasOn = w.gpu.enabled;
    w.gpu.enable(true);
    ctx.own(() => w.gpu.enable(timingWasOn));
    let focus = 'timeKeys';

    const hourVal = h('b', { class: 'val' });
    const hourSlider = h('input', { type: 'range', min: '0', max: String(1439 / 60), step: String(1 / 60), class: 'wide' }) as HTMLInputElement;
    const setHour = (v: number) => {
      w.clock.mode = "fixed";
      w.clock.fixedHour = v;
      w.clock.hour = v;
      w.applyLighting();
    };
    hourSlider.addEventListener('input', () => setHour(parseFloat(hourSlider.value)));
    const strip = h('canvas', { class: 'daystrip', height: 26 }) as HTMLCanvasElement;
    const drawStrip = () => {
      const keys = [...store.content.environment.timeKeys].sort((a, b) => a.hour - b.hour);
      const width = strip.clientWidth || 360;
      strip.width = width;
      const g = strip.getContext('2d')!;
      const col = (ref: string) => '#' + w.lib.color(ref).getHexString();
      const grad = g.createLinearGradient(0, 0, width, 0);
      for (const k of keys) grad.addColorStop(k.hour / 24, col(k.skyBottom));
      g.fillStyle = grad;
      g.fillRect(0, 0, width, 26);
      g.font = '10px ui-sans-serif, system-ui';
      for (const k of keys) {
        const x = (k.hour / 24) * width;
        g.fillStyle = 'rgba(40,30,60,.55)';
        g.fillRect(x - 0.5, 0, 1, 26);
        g.fillStyle = k.night > 0.5 ? '#fff' : '#2c2438';
        g.fillText(k.label, x + 3, 17);
      }
      const x = (w.clock.hour / 24) * width;
      g.fillStyle = '#ff8a3d';
      g.fillRect(x - 1.5, 0, 3, 26);
    };
    strip.addEventListener('pointerdown', (e) => {
      const r = strip.getBoundingClientRect();
      const hr = ((e.clientX - r.left) / r.width) * 24;
      setHour(hr);
      // jump the inspector to the nearest key
      const keys = store.content.environment.timeKeys;
      let best = 0;
      keys.forEach((k, i) => {
        if (Math.abs(k.hour - hr) < Math.abs(keys[best].hour - hr)) best = i;
      });
      focus = `timeKeys.${best}`;
      drawInspector();
    });

    const quick: [string, number][] = [['Dawn', 6.1], ['Morning', 9], ['Noon', 12.5], ['Afternoon', 15.5], ['Golden', 17.6], ['Dusk', 19.2], ['Night', 22.5], ['Midnight', 0.5]];
    const orbitData = h('span', { class: 'muted' });
    const diagram = h('canvas', { width: 120, height: 76 }) as HTMLCanvasElement;
    const paintDirections = () => {
      const g = diagram.getContext('2d');
      if (!g) return;
      const { width, height } = diagram;
      g.clearRect(0, 0, width, height);
      g.font = '10px sans-serif';
      g.fillStyle = '#74666a';
      g.fillText('N', 56, 12); g.fillText('S', 56, 73);
      g.fillText('W', 19, 42); g.fillText('E', 93, 42);
      const { x, z } = w.solar.direction;
      for (const [dx, dz, tint] of [[x, z, '#ba6727'], [-x, -z, '#776b88']] as const) {
        g.strokeStyle = tint;
        g.lineWidth = 2;
        g.beginPath(); g.moveTo(60, 38); g.lineTo(60 + 25 * dx, 38 + 25 * dz); g.stroke();
        g.fillStyle = tint;
        g.beginPath(); g.arc(60 + 25 * dx, 38 + 25 * dz, 3, 0, Math.PI * 2); g.fill();
      }
    };
    let latitude = 0;
    let longitude = 0;
    const orbitCard = card('Solar orbit debugger',
      row('Solar angles', orbitData),
      row('Sun and shadow directions', diagram),
      row('Scattering view', selectField(['final', 'rays', 'occlusion', 'shadow', 'ground', 'particles', 'off'], 'final',
        (mode) => w.setAtmosphereDebug({ mode: mode as 'final' | 'rays' | 'occlusion' | 'shadow' | 'ground' | 'particles' | 'off' }))),
      row('Weather override', selectField(['cycle', 'clear', 'rain', 'snow'], 'cycle', (mode) =>
        w.setWeatherPreview(mode === 'cycle' ? null : mode as 'clear' | 'rain' | 'snow', 1))),
      row('Latitude', numberField({ value: 0, min: -90, max: 90, step: 0.01, onInput: (v) => { latitude = v; } })),
      row('Longitude', numberField({ value: 0, min: -180, max: 180, step: 0.01, onInput: (v) => { longitude = v; } })),
      row('Trajectory', button('Use these coordinates', () => w.setSolarLocation({ latitude, longitude })),
        button('Use artistic orbit', () => w.setSolarLocation(null))),
    );
    const clockMode = selectField(['accelerated', 'local', 'fixed'], w.clock.mode, (v) => { w.clock.mode = v as typeof w.clock.mode; w.clock.update(0); w.applyLighting(); });
    const timeCard = card(
      'Time of day',
      row('Hour', hourSlider, hourVal),
      strip,
      h('div', { class: 'chips' }, quick.map(([l, hr]) => button(l, () => setHour(hr), { kind: 'chip' }))),
      row('Clock', checkbox(w.clock.paused, (v) => (w.clock.paused = v), 'hold time'), h('span', { class: 'mini-num' }, 'cycle ×', numberField({ value: w.clock.speed, min: 0, max: 30, step: 0.5, onInput: (v) => (w.clock.speed = v) }))),
      row('Mode', clockMode, h('small', { class: 'muted' }, ' preview only; default lives in environment.clock')),
    );

    const camBody = h('div');
    const drawCam = () => {
      const env = store.content.environment;
      clear(camBody,
        row('Presets', h('div', { class: 'chips' }, Object.entries(env.camera.presets).map(([id, p]) => button(p.label, () => vp.applyPreset(id), { kind: 'chip', active: id === env.camera.default, title: `yaw ${p.yaw}° pitch ${p.pitch}° fov ${p.fov} zoom ${p.zoom}` })))),
        row('Framing', h('div', { class: 'chips' }, (['diorama', 'cozy', 'creature'] as const).map((f) => button(f, () => vp.setFraming(f), { kind: 'chip', active: w.rig.framing === f })))),
        row('Backdrop', selectField(Object.entries(env.backdrops).map(([k, b]) => [k, b.label] as [string, string]), w.backdropKey, (v) => w.setBackdrop(v))),
        h('div', { class: 'actions' }, button('Save view as preset…', () => saveView(ctx), { kind: 'ghost', title: 'Store the current orbit camera as a named preset in environment.json' })),
      );
    };

    const inspHost = h('div');
    const drawInspector = () => {
      const env = store.content.environment;
      const opts: [string, string][] = [
        ...env.timeKeys.map((k, i) => [`timeKeys.${i}`, `Time key: ${k.label} (${k.hour}h)`] as [string, string]),
        ['timeKeys', 'All time keys'], ['nightGrade', 'Night grade'], ['shadows', 'Shadows'], ['fill', 'Fill light'], ['wind', 'Wind'], ['grass', 'Grass'],
        ['vfx', 'VFX (leaves, fireflies, butterflies, birds, clouds, water)'], ['camera', 'Camera presets'], ['backdrops', 'Backdrops'], ['clock', 'Clock defaults'], ['solar', 'Solar orbit'], ['atmosphericSunlight', 'Atmospheric sunlight'],
      ];
      clear(inspHost, row('Edit', selectField(opts, focus, (v) => { focus = v; drawInspector(); })), inspectorCard(store, 'environment', focus.split('.').map((p) => (/^\d+$/.test(p) ? +p : p))));
    };

    let acc = 0;
    ctx.frame((dt) => {
      acc += dt;
      if (acc < 0.1) return;
      acc = 0;
      if (document.activeElement !== hourSlider) hourSlider.value = String(w.clock.hour);
      if (clockMode.value !== w.clock.mode) clockMode.value = w.clock.mode;
      const minute = Math.floor(w.clock.hour * 60 + 1e-6) % 1440;
      const clockLabel = String(Math.floor(minute / 60)).padStart(2, "0") + ":" + String(minute % 60).padStart(2, "0");
      hourVal.textContent = clockLabel + " · night " + fmt(w.night, 2);
      orbitData.textContent = "Sun az " + fmt(w.solar.azimuth, 1) + "° el " + fmt(w.solar.elevation, 1)
        + "° · Moon el " + fmt(w.solar.moon.elevation, 1) + "° · light " + w.solar.active
        + " · GPU " + (Number.isFinite(w.stats.gpuMs) ? fmt(w.stats.gpuMs!, 2) + " ms" : "unavailable");
      paintDirections();
      drawStrip();
    });
    ctx.watch((e) => {
      if (e.type === 'change' && e.key === 'environment') drawCam();
    });
    drawCam();
    drawInspector();
    queueMicrotask(drawStrip);
    return h('div', null, timeCard, orbitCard, card('Camera & backdrop', camBody), inspHost);
  },
};

async function saveView(ctx: StudioCtx): Promise<void> {
  const { store, vp } = ctx;
  const w = vp.world;
  vp.takeCamera();
  const id = await ask('Preset id (lowercase)', { placeholder: 'my_view' });
  if (!id) return;
  const dir = w.camera.position.clone().sub(vp.controls.target);
  const dist = dir.length();
  const yaw = THREE.MathUtils.radToDeg(Math.atan2(dir.x, dir.z));
  const pitch = THREE.MathUtils.radToDeg(Math.asin(dir.y / dist));
  const target = vp.controls.target.clone().sub(w.center);
  // zoom is relative to the auto-fit distance for this yaw/pitch/fov
  const saved = { yaw: w.rig.yaw, pitch: w.rig.pitch, fov: w.rig.fov, offset: w.rig.offset.clone() };
  w.rig.yaw = yaw;
  w.rig.pitch = pitch;
  w.rig.fov = w.camera.fov;
  w.rig.offset.copy(target);
  w.fitCamera();
  const zoom = w.rig.fitDist / dist;
  Object.assign(w.rig, { yaw: saved.yaw, pitch: saved.pitch, fov: saved.fov });
  w.rig.offset.copy(saved.offset);
  w.fitCamera();
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const r = store.set('environment', ['camera', 'presets', id], { label: id.replace(/_/g, ' '), yaw: r2(yaw), pitch: r2(pitch), fov: r2(w.camera.fov), zoom: r2(zoom), target: [r2(target.x), r2(target.y), r2(target.z)] }, { label: `Camera preset ${id}` });
  toast(r.ok ? `Saved preset "${id}" (save to keep it)` : r.error, r.ok ? 'ok' : 'error');
}

// ───────────────────────────────────────────────────────────── palette & materials

export const lookWorkspace: Workspace = {
  id: 'look',
  label: 'Palette & Materials',
  icon: '◐',
  hint: 'The colour palette (with OKLCH limits) and the soft matte material library',
  render(ctx) {
    const { store } = ctx;
    let selColor: string | null = null;
    let selMat = Object.keys(store.content.materials.materials)[0];
    let matKind: 'materials' | 'finishes' = 'materials';

    const palBody = h('div');
    const drawPalette = () => {
      const c = store.content;
      const audit = new Map(auditPalette(c.palette.colors, c.standards.palette).map((a) => [a.key, a]));
      const groups = new Map<string, string[]>();
      for (const [k, v] of Object.entries(c.palette.colors)) (groups.get(v.group) ?? groups.set(v.group, []).get(v.group)!).push(k);
      const bad = [...audit.values()].filter((a) => !a.ok);
      clear(palBody,
        h('div', { class: `issue ${bad.length ? 'warn' : 'ok'}` }, bad.length ? `${bad.length} colour(s) outside the OKLCH limits` : `✔ ${audit.size} colours within the OKLCH chroma/lightness limits`),
        [...groups.entries()].map(([g, keys]) =>
          h('div', { class: 'palgroup' }, h('h4', null, c.palette.groups[g] ?? g),
            h('div', { class: 'swgrid' }, keys.map((k) => {
              const a = audit.get(k);
              return h('button', { class: `swbtn ${selColor === k ? 'sel' : ''} ${a && !a.ok ? 'bad' : ''}`, title: `${k}\n${c.palette.colors[k].role}${a && !a.ok ? '\n⚠ ' + a.problems.join(', ') : ''}`, onclick: () => { selColor = k; drawPalette(); drawColorEditor(); } }, h('i', { style: { background: c.palette.colors[k].hex } }), h('span', null, k));
            })),
          ),
        ),
      );
    };

    const colBody = h('div');
    const drawColorEditor = () => {
      const c = store.content;
      if (!selColor || !c.palette.colors[selColor]) return void clear(colBody, h('p', { class: 'muted' }, 'Pick a swatch to edit it. Edits apply live everywhere the key is used.'));
      const key = selColor;
      const col = c.palette.colors[key];
      const a = auditPalette({ [key]: col }, c.standards.palette)[0];
      const uses = SECTION_KEYS.filter((s) => s !== 'palette').map((s) => [s, JSON.stringify(c[s]).split(`"${key}"`).length - 1] as const).filter(([, n]) => n > 0);
      const picker = h('input', { type: 'color', value: col.hex.slice(0, 7) }) as HTMLInputElement;
      picker.addEventListener('input', () => store.set('palette', ['colors', key, 'hex'], picker.value.toUpperCase(), { origin: 'inspector' }));
      picker.addEventListener('change', () => drawPalette());
      clear(colBody,
        row('Key', h('code', null, key)),
        row('Colour', picker, h('code', null, col.hex), h('small', { class: `muted ${a.ok ? '' : 'bad'}` }, ` L ${fmt(a.L, 2)} C ${fmt(a.C, 3)} h ${fmt(a.h, 0)}°`)),
        !a.ok ? h('div', { class: 'issue warn' }, a.problems.join('; ')) : null,
        row('Role', textField(col.role, (v) => store.set('palette', ['colors', key, 'role'], v))),
        row('Group', selectField(Object.keys(c.palette.groups), col.group, (v) => store.set('palette', ['colors', key, 'group'], v))),
        row('Accent', checkbox(!!col.accent, (v) => store.set('palette', ['colors', key, 'accent'], v || undefined), 'allows higher chroma')),
        row('Used in', uses.length ? uses.map(([s, n]) => h('span', { class: 'badge' }, `${s} ×${n}`)) : h('small', { class: 'muted' }, 'unused')),
      );
    };

    const matHost = h('div');
    const drawMat = () => {
      const m = store.content.materials;
      const list = Object.keys(m[matKind]);
      if (!list.includes(selMat)) selMat = list[0];
      clear(matHost,
        row('Library', selectField([['materials', 'World materials'], ['finishes', 'Creature finishes']], matKind, (v) => { matKind = v as typeof matKind; drawMat(); })),
        row(matKind === 'materials' ? 'Material' : 'Finish', selectField(list, selMat, (v) => { selMat = v; drawMat(); })),
        inspectorCard(store, 'materials', [matKind, selMat], `${matKind === 'materials' ? 'Material' : 'Finish'} · ${selMat}`),
      );
    };

    drawPalette();
    drawColorEditor();
    drawMat();
    ctx.watch((e) => {
      if (e.type === 'change' && e.key === 'palette' && e.origin !== 'inspector') {
        drawPalette();
        drawColorEditor();
      }
    });
    return h('div', null, card('Palette', palBody), card('Selected colour', colBody), matHost);
  },
};

// ───────────────────────────────────────────────────────────── objects

export const objectsWorkspace: Workspace = {
  id: 'objects',
  label: 'Objects',
  icon: '✿',
  hint: 'Object library: trees, rocks, flowers… parts, anchors, variants',
  render(ctx) {
    const { store } = ctx;
    const sel = store.selection;
    const placed = sel?.kind === 'slot' ? store.content.scene.tiles.find((t) => t.id === sel.tile)?.slots[sel.slot]?.object : undefined;
    let objId = placed ?? Object.keys(store.content.objects.objects)[0];

    const listBody = h('div');
    const drawList = () => {
      const c = store.content;
      const byCat = new Map<string, string[]>();
      for (const [k, o] of Object.entries(c.objects.objects)) (byCat.get(o.category) ?? byCat.set(o.category, []).get(o.category)!).push(k);
      const count = (id: string) => c.scene.tiles.reduce((n, t) => n + Object.values(t.slots).filter((f) => f.object === id).length, 0);
      clear(listBody, [...byCat.entries()].map(([cat, ids]) =>
        h('div', { class: 'objcat' }, h('h4', null, cat),
          h('div', { class: 'chips' }, ids.map((id) => button(h('span', null, c.objects.objects[id].label, h('small', null, ` ×${count(id)}`)), () => { objId = id; drawList(); drawDetail(); }, { kind: 'chip', active: id === objId }))),
        ),
      ));
    };

    const detailHost = h('div');
    const drawDetail = () => {
      const c = store.content;
      const o = c.objects.objects[objId];
      const s = store.selection;
      clear(detailHost,
        o
          ? card(o.label,
              h('p', { class: 'muted small' }, o.description ?? ''),
              row('Variants', h('div', { class: 'chips' }, Object.entries(o.variants).map(([k, v]) => h('span', { class: v.rarity ? `badge rarity-${v.rarity}` : 'badge' }, `${v.label}${k === o.defaultVariant ? ' (default)' : ''}${v.rarity ? ` · ${v.rarity}` : ' · Unassigned'}`)))),
              row('Footprint', h('code', null, `r ${o.footprint.radius}u ${o.footprint.blocks ? 'blocks nav' : 'walk-through'} · h ${o.height}u`)),
              s?.kind === 'slot' ? h('div', { class: 'actions' }, button(`Place in ${s.tile}.${s.slot}`, () => fillSlot(store, s.tile, s.slot, { object: objId }), { kind: 'primary' })) : h('p', { class: 'muted small' }, 'Select a slot in the Scene workspace to place this object.'),
            )
          : null,
        inspectorCard(store, 'objects', ['objects', objId], `Definition · ${objId}`),
      );
    };
    drawList();
    drawDetail();
    ctx.watch((e) => {
      if (e.type === 'change' && (e.key === 'scene' || (e.key === 'objects' && e.origin !== 'inspector'))) drawList();
      if (e.type === 'selection') drawDetail();
    });
    return h('div', null, card('Library', listBody), detailHost);
  },
};
