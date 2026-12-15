/**
 * Behavior workspace: the live utility-AI brain of the creature. Needs, current behaviour and step,
 * the full score table (why each behaviour is or is not available), force / react buttons, the brain
 * log, and the behaviour content (tuned live, saved to curlet.behavior.json).
 */
import * as THREE from 'three';
import type { Workspace } from '../ctx.ts';
import { h, card, row, button, selectField, numberField, checkbox, fmt, clear } from '../ui.ts';
import { inspectorCard } from '../inspector.ts';

export const behaviorWorkspace: Workspace = {
  id: 'behavior',
  label: 'Behavior',
  icon: '✦',
  hint: 'Live brain: needs, scores, forcing behaviours and reactions',
  render(ctx) {
    const { store, vp } = ctx;
    const w = vp.world;
    const agent = () => w.agents[0];
    let focus = 'selection';

    const statusBody = h('div');
    const needBars: Record<string, { bar: HTMLElement; val: HTMLElement }> = {};
    const needsEl = h('div', { class: 'needs' },
      (['energy', 'curiosity', 'joy'] as const).map((k) => {
        const bar = h('i');
        const val = h('b');
        needBars[k] = { bar, val };
        return h('div', { class: `need need-${k}` }, h('span', null, k), h('div', { class: 'track' }, bar), val);
      }),
    );
    const drawStatus = () => {
      const a = agent();
      if (!a) return void clear(statusBody, h('p', { class: 'muted' }, 'No creature in the scene.'));
      const b = a.brain;
      const cur = b.current;
      const step = cur?.step ? JSON.stringify(cur.step).slice(0, 80) : '—';
      clear(statusBody,
        h('div', { class: 'kv' },
          h('div', null, h('span', null, 'Doing'), h('b', null, cur ? `${cur.kind === 'reaction' ? '⚡ ' : ''}${cur.id}` : 'idle gap')),
          h('div', null, h('span', null, 'Mode'), h('b', null, b.mode)),
          h('div', null, h('span', null, 'Time'), h('b', null, `${fmt(w.clock.hour, 2)}h ${w.isNight() ? '☾ night' : '☀ day'}`)),
          h('div', null, h('span', null, 'Asleep'), h('b', null, b.sleeping ? 'yes' : 'no')),
        ),
        h('code', { class: 'step' }, step),
      );
      for (const k of ['energy', 'curiosity', 'joy'] as const) {
        const v = b.needs[k];
        needBars[k].bar.style.width = `${(v * 100).toFixed(1)}%`;
        needBars[k].val.textContent = v.toFixed(2);
      }
    };

    const scoreBody = h('div', { class: 'scores' });
    const drawScores = () => {
      const a = agent();
      if (!a) return;
      const rows = a.brain.scoreAll(w.isNight()).sort((x, y) => (y.available ? 1 : 0) - (x.available ? 1 : 0) || y.p - x.p || y.score - x.score);
      clear(scoreBody,
        h('div', { class: 'srow head' }, h('span', null, 'Behaviour'), h('span', null, 'score'), h('span', null, 'chance'), h('span')),
        rows.map((r) =>
          h('div', { class: `srow ${r.available ? '' : 'off'} ${a.brain.current?.id === r.id ? 'cur' : ''}`, title: r.reason ?? '' },
            h('span', null, r.label),
            h('span', null, fmt(r.score, 2)),
            h('span', { class: 'pbar' }, h('i', { style: { width: `${(r.p * 100).toFixed(0)}%` } }), h('small', null, r.available ? `${(r.p * 100).toFixed(0)}%` : (r.reason ?? ''))),
            h('span', null, button('force', () => a.brain.force(r.id), { kind: 'chip', title: `Start "${r.label}" now` })),
          ),
        ),
      );
    };

    // cause → effect: leaves are let go beside the creature or onto the pond; the table says what it made of them
    const perceptionBody = h('div', { class: 'kv' });
    const drawPerception = () => {
      const a = agent();
      if (!a) return;
      const c = w.causal;
      const rows: [string, string][] = [
        ['Leaves landed / rang the pond', `${c.landed} / ${c.rippled}`],
        ['Noticed by the creature', String(c.noticed)],
        ['Drinking sips / ripples', `${c.sips} / ${c.sipRipples}`],
      ];
      for (const [name, p] of Object.entries(a.perceived)) {
        const m = p.missed;
        rows.push([`${name}: landed near it`, `${p.near}  →  noticed ${p.noticed}`], [`${name}: not noticed because`, `asleep ${m.asleep} · busy ${m.busy} · reacting ${m.reacting} · cooldown ${m.cooldown} · roll ${m.roll}`]);
      }
      clear(perceptionBody, rows.map(([k, v]) => h('div', null, h('span', null, k), h('b', null, v))));
    };
    const dropLeaf = (where: 'beside' | 'pond') => {
      const a = agent();
      if (!a) return;
      if (where === 'beside') {
        const ang = Math.random() * Math.PI * 2;
        w.dropLeaf(a.pos.x + Math.cos(ang) * 0.6, a.pos.z + Math.sin(ang) * 0.6, { height: 0.5, color: 'leaf_autumn_a' });
      } else {
        // low and over the middle of a still basin, so the breeze cannot carry it onto the sand.
        // A habitat can hold several water tiles (H03: spring + stream + pond); averaging every water cell across
        // them lands between the tiles (on the bridge!). Prefer a basin/pond tile (pond_inlet / pond), then any water tile.
        // `ResolvedTile.cells` is the list of row strings (e.g. ["swws","swws","swws","gssg"]), not single chars.
        const waterTiles = w.resolvedTiles.filter((t) => t.cells.some((row) => row.includes('w')));
        const basin = waterTiles.find((t) => t.typeId === 'pond_inlet' || t.typeId === 'pond') ?? waterTiles[0];
        let pond = basin ? [...w.nav.cells.values()].filter((c) => c.code === 'w' && c.tileId === basin.id) : [];
        if (!pond.length) pond = [...w.nav.cells.values()].filter((c) => c.code === 'w');
        if (!pond.length) return;
        const mx = pond.reduce((s, c) => s + c.x, 0) / pond.length, mz = pond.reduce((s, c) => s + c.z, 0) / pond.length;
        w.dropLeaf(mx + (Math.random() - 0.5) * 0.3, mz + (Math.random() - 0.5) * 0.3, { height: 0.2, color: 'leaf_autumn_a' });
      }
    };

    const logBody = h('div', { class: 'log' });
    const drawLog = () => {
      const a = agent();
      if (!a) return;
      clear(logBody, [...a.brain.log].reverse().slice(0, 30).map((l) => h('div', null, h('small', null, `${fmt(l.t, 0)}s`), ' ', l.text)));
    };

    const react = (name: string) => {
      const a = agent();
      if (!a) return;
      if (name === 'call') {
        const ang = Math.random() * Math.PI * 2;
        const p = a.pos.clone().add(new THREE.Vector3(Math.cos(ang) * 1.2, 0, Math.sin(ang) * 1.2));
        const cell = w.nav.nearestWalkable(p.x, p.z, 2);
        if (cell) w.call(new THREE.Vector3(cell.x, cell.y, cell.z));
      } else if (name === 'poke' || name === 'tickle') {
        if (name === 'tickle') for (let i = 0; i < 3; i++) w.poke(a);
        else w.poke(a);
      } else a.brain.react(name, a);
    };

    const controls = card(
      'Drive',
      row('Brain', checkbox(!!agent()?.paused, (v) => { const a = agent(); if (a) a.paused = v; }, 'paused')),
      row('Reactions', h('div', { class: 'chips' }, Object.keys(store.content.behavior.reactions).map((r) => button(r, () => react(r), { kind: 'chip', title: store.content.behavior.reactions[r].description })))),
      row('Cause → effect', h('div', { class: 'chips' },
        button('drop a leaf beside it', () => dropLeaf('beside'), { kind: 'chip', title: `A leaf comes down within reach of the creature. Whether it notices is a chance that depends on its curiosity, what it is doing and how close the leaf lands (reactions.notice_leaf.trigger).` }),
        button('drop a leaf on the pond', () => dropLeaf('pond'), { kind: 'chip', title: 'A leaf comes down on the water: it lands and rings the pond (environment.vfx.leaves.landRipple).' }),
      )),
      row('Set needs', h('div', { class: 'chips' }, (['energy', 'curiosity', 'joy'] as const).map((k) => h('span', { class: 'mini-num' }, k, numberField({ value: agent()?.brain.needs[k] ?? 0.5, min: 0, max: 1, step: 0.01, onInput: (v) => { const a = agent(); if (a) a.brain.needs[k] = v; } }))))),
      row('Sim', checkbox(vp.paused, (v) => (vp.paused = v), 'paused'), h('span', { class: 'mini-num' }, 'speed', numberField({ value: vp.speed, min: 0.25, max: 8, step: 0.25, onInput: (v) => (vp.speed = v) }))),
      h('p', { class: 'muted small' }, 'Tip: switch the viewport to Play mode to poke the creature, pet it (rest the cursor on it) or click the ground to call it.'),
    );

    const inspHost = h('div');
    const drawInspector = () => {
      const b = store.content.behavior;
      const opts: [string, string][] = [['selection', 'Selection & pacing'], ['needs', 'Needs dynamics'], ...Object.keys(b.behaviors).map((k) => [`behaviors.${k}`, `Behaviour: ${b.behaviors[k].label}`] as [string, string]), ...Object.keys(b.reactions).map((k) => [`reactions.${k}`, `Reaction: ${k}`] as [string, string])];
      clear(inspHost, row('Edit', selectField(opts, focus, (v) => { focus = v; drawInspector(); })), inspectorCard(store, 'behavior', focus.split('.')));
    };

    let acc = 0, acc2 = 0;
    ctx.frame((dt) => {
      acc += dt;
      acc2 += dt;
      if (acc > 0.2) {
        acc = 0;
        drawStatus();
      }
      if (acc2 > 0.6) {
        acc2 = 0;
        drawScores();
        drawLog();
        drawPerception();
      }
    });
    drawStatus();
    drawScores();
    drawLog();
    drawPerception();
    drawInspector();
    return h('div', null, card('Now', statusBody, needsEl), controls, card('Cause and effect: what it noticed', perceptionBody), card('Score table (softmax choice)', scoreBody), card('Brain log', logBody), inspHost);
  },
};
