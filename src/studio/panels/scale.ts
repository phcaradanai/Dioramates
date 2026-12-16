/**
 * World scale card (ADR 0022): switches Scale Reference Mode on, and says in numbers whether the world keeps its
 * metric proportions: the creature's measured height against the 100 cm limit, every object against its real-world
 * range, all lined up beside the 175 cm human. Used by the Scene and Creature workspaces.
 */
import type { StudioCtx } from '../ctx.ts';
import { h, card, button, checkbox, clear, numberField, toast } from '../ui.ts';
import { measureCreature } from '../../render/scale.ts';
import { measuredDesignHeight, scaleCategory, scaleIssues, type CreatureMeasure } from '../../core/scale.ts';
import { resolveSlots, resolveTiles } from '../../core/tiles.ts';
import { adoptedTargetRange, resolvePlacementInstances, scaleReport, type ScaleReport } from '../../core/placement.ts';
import { patchSlot } from '../sceneOps.ts';
import type { ScaleOptions } from '../scaleRef.ts';

const cm = (m: number): string => `${Math.round(m * 100)} cm`;

// The measurement is a few hundred milliseconds: keep the last one for as long as nothing it depends on changed.
let cache: { key: string; measure: CreatureMeasure } | null = null;

export function scaleCard(ctx: StudioCtx): HTMLElement {
  const { store, vp } = ctx;
  const body = h('div', null);
  const verdict = h('div', null);
  const lineup = h('div', null);
  const issues = h('div', null);
  const inspector = h('div', null);
  let timer = 0;
  let previewKey = '';
  let previewMult = 1;

  const measure = (): CreatureMeasure => {
    const c = store.content;
    const key = JSON.stringify([c.creature, c.animation, c.standards.scale, c.materials]);
    if (!cache || cache.key !== key) cache = { key, measure: measureCreature(c) };
    return cache.measure;
  };

  const draw = (): void => {
    const c = store.content;
    const s = c.standards.scale;
    const m = measure();
    const { tiles } = resolveTiles(c);
    const { slots } = resolveSlots(c, tiles);
    const report = scaleIssues(c, { slots, measure: m });
    const limit = s.creature.maxHeight;
    const ok = m.height <= limit;
    const name = c.creature.name;

    clear(verdict,
      h('div', { class: `scale-verdict ${ok ? 'ok' : 'bad'}` }, `${ok ? '✓' : '✗'} ${name} stands ${cm(m.height)} in “${m.tallestClip}” (limit ${cm(limit)})`),
      h('div', { class: 'muted small' },
        `at rest ${cm(m.rest)} · peak ${cm(m.peak)} in “${m.peakClip}” (limit ${cm(s.creature.maxPeakHeight)}) · body ${cm(m.width)} wide, ${cm(m.depth)} long · 1 u = ${s.metersPerUnit} m`),
      h('details', null,
        h('summary', null, 'Height in every clip'),
        h('div', { class: 'scale-bars' }, Object.entries(m.byClip).sort((a, b) => b[1] - a[1]).flatMap(([k, v]) => {
          const standing = s.creature.restClips.includes(k);
          return [
            h('span', { class: 'name', title: standing ? 'counts toward the limit (standing or resting pose)' : 'an action: reported, not limited' }, `${k}${standing ? ' ●' : ''}`),
            bar(v, s.human.height, standing && v > limit ? 'bad' : standing ? 'creature' : '', limit),
            h('span', { class: 'cmv' }, cm(v)),
          ];
        })),
      ),
    );

    // everything beside the human, shortest to tallest; the blue band behind a bar is the real-world range of its category
    const rows: { name: string; h: number; kind: string; range?: [number, number] }[] = [
      { name: 'human (reference)', h: s.human.height, kind: 'human' },
      { name: name, h: m.height, kind: ok ? 'creature' : 'bad' },
      ...Object.entries(c.objects.objects).map(([id, o]) => {
        const hh = measuredDesignHeight(o) * o.scale * s.metersPerUnit;
        const adopted = adoptedTargetRange(c, id);
        const cat = scaleCategory(c, o);
        const r = adopted?.range ?? (s.categories[cat]?.height as [number, number] | undefined);
        const tol = adopted ? c.standards.spatial.scale.tolerance : 0;
        const outside = !!r && (hh < r[0] * (1 - tol) || hh > r[1] * (1 + tol));
        return { name: o.label, h: hh, kind: outside && (!adopted || adopted.hard) ? 'bad' : '', range: r, id };
      }),
    ];
    rows.sort((a, b) => b.h - a.h);
    const top = Math.max(...rows.map((r) => Math.max(r.h, r.range?.[1] ?? 0)), s.human.height) * 1.05;
    clear(lineup,
      h('div', { class: 'muted small' }, 'Height beside the human (bar) and the target range of its category (blue band; adopted spatial target where declared, else standards.scale.categories). The red line is the creature limit.'),
      h('div', { class: 'scale-bars' }, rows.flatMap((r) => [
        h('span', { class: 'name' }, r.name),
        bar(r.h, top, r.kind, r.name === name || r.kind === 'human' ? undefined : undefined, r.range),
        h('span', { class: 'cmv' }, cm(r.h)),
      ])),
    );

    clear(issues, ...report.issues.map((i) => h('div', { class: i.severity === 'error' ? 'issue bad' : 'issue warn' }, h('b', null, i.area), ` ${i.message}`)));
    if (!report.issues.length) clear(issues, h('div', { class: 'muted small' }, '✓ every object keeps its category range; the creature is well under the limit; trees are visibly taller.'));
    drawInspector();
  };

  // Scale Inspector for the selected placement: measured vs canonical size, multiplier, category target,
  // creature reference, ground contact/footprint, entrance/interior/bridge checks, before/after preview and
  // a canonical "Reset to canonical size" edit (a normal undoable working-scene edit; nothing is auto-saved).
  const drawInspector = (): void => {
    const sel = store.selection;
    if (!sel || sel.kind !== 'slot') {
      clear(inspector,
        h('h4', null, 'Scale inspector'),
        h('div', { class: 'muted small' }, 'Select a placed object in the viewport or Scene list to inspect its world dimensions, footprint, target range and checks.'),
      );
      return;
    }
    const c = store.content;
    const tile = c.scene.tiles.find((t) => t.id === sel.tile);
    const fill = tile?.slots[sel.slot];
    if (!tile || !fill) {
      clear(inspector, h('h4', null, 'Scale inspector'), h('div', { class: 'muted small' }, 'Empty slot — select a placed object.'));
      return;
    }
    let base: ScaleReport;
    try {
      base = scaleReport(c, { tileId: tile.id, slot: sel.slot, object: fill.object });
    } catch (e) {
      clear(inspector, h('h4', null, 'Scale inspector'), h('div', { class: 'issue bad' }, (e as Error).message));
      return;
    }
    const curMult = base.multiplier;
    const key = `${sel.tile}/${sel.slot}:${fill.object}`;
    if (previewKey !== key) {
      previewKey = key;
      previewMult = curMult;
    }
    const inst = resolvePlacementInstances(c).find((i) => i.ref.tileId === tile.id && i.ref.slot === sel.slot);
    const obj = c.objects.objects[fill.object];
    const m = (v: number): string => `${v.toFixed(2)} m`;
    const sizeText = (s: { w: number; h: number; d: number }): string => `${m(s.w)} W × ${m(s.h)} H × ${m(s.d)} D`;
    const rangeText = (r: ScaleReport): string => (r.target ? `${m(r.target[0])} – ${m(r.target[1])}` : 'none declared');
    let fpText = 'no footprint';
    if (inst) {
      const fp = inst.footprint;
      fpText = fp.shape === 'obb'
        ? `${m(fp.hw * 2)} × ${m(fp.hd * 2)} (OBB)`
        : `⌀ ${m(fp.radius * 2)} (circle)`;
    }
    const delta = inst ? inst.anchorWorld[1] - inst.groundY : 0;

    const compareBox = h('div', null);
    const warnBox = h('div', null);
    const applyBtn = button('Apply preview', () => {}, { kind: 'primary', title: 'Apply the previewed multiplier as an undoable working-scene edit (not saved)' });
    const resetBtn = button('Reset to canonical size', () => {
      if (patchSlot(store, tile.id, sel.slot, { scale: undefined }, `Reset ${obj?.label ?? fill.object} to canonical size`)) {
        previewMult = 1;
        toast(`${obj?.label ?? fill.object} reset to canonical size (working edit — Save to keep)`, 'ok');
      }
    }, { kind: 'chip', title: 'Set the placement multiplier to 1 (canonical size); undoable, not auto-saved' });

    const updateCompare = (): void => {
      let after: ScaleReport;
      if (Math.abs(previewMult - curMult) < 1e-9) after = base;
      else {
        const previewContent = {
          ...c,
          scene: {
            ...c.scene,
            tiles: c.scene.tiles.map((t) => (t.id !== tile.id ? t : { ...t, slots: { ...t.slots, [sel.slot]: { ...fill, scale: previewMult } } })),
          },
        };
        after = scaleReport(previewContent, { tileId: tile.id, slot: sel.slot, object: fill.object });
      }
      const cell = (label: string, r: ScaleReport, mult: number): HTMLElement =>
        h('div', null,
          h('div', { class: 'head' }, `${label} · ×${mult}`),
          h('div', null, `H ${m(r.measured.h)}`),
          h('div', null, `W ${m(r.measured.w)} · D ${m(r.measured.d)}`),
          h('div', { class: 'muted small' }, `target ${rangeText(r)}`),
        );
      clear(compareBox,
        h('h4', null, 'Before / after comparison'),
        h('div', { class: 'sp-compare' }, cell('Before', base, curMult), cell('After', after, previewMult)),
        h('div', { class: 'sp-checks' }, ...after.checks.map((ch) =>
          h('div', { class: `sp-check ${ch.status}` },
            h('b', null, ch.id),
            h('span', null, ch.message),
          ),
        )),
      );
      const warnings = [
        ...base.checks.filter((ch) => ch.status === 'warn' || ch.status === 'fail').map((ch) => ({ when: 'now', ch })),
        ...(after === base ? [] : after.checks.filter((ch) => ch.status === 'warn' || ch.status === 'fail').map((ch) => ({ when: 'after', ch }))),
      ];
      clear(warnBox,
        h('h4', null, 'Mismatch warnings'),
        warnings.length
          ? h('div', null, ...warnings.map(({ when, ch }) => h('div', { class: `sp-check ${ch.status}` }, h('b', null, `${when} · ${ch.id}`), h('span', null, ch.message))))
          : h('div', { class: 'sp-check pass' }, h('span', null, '✓ No scale mismatches for this placement.')),
      );
      applyBtn.disabled = Math.abs(previewMult - curMult) < 1e-6;
      applyBtn.textContent = `Apply ×${Number(previewMult.toFixed(2))}`;
      applyBtn.onclick = () => {
        const next = Math.abs(previewMult - 1) < 1e-6 ? undefined : Number(previewMult.toFixed(3));
        if (patchSlot(store, tile.id, sel.slot, { scale: next }, `Scale ${obj?.label ?? fill.object} ×${Number(previewMult.toFixed(2))}`)) {
          toast(`Applied ×${Number(previewMult.toFixed(2))} to ${tile.id}.${sel.slot} (working edit — Save to keep)`, 'ok');
        }
      };
      resetBtn.disabled = Math.abs(curMult - 1) < 1e-6;
    };

    const multField = numberField({
      value: previewMult, min: 0.1, max: 5, step: 0.05,
      onInput: (v) => { previewMult = v; updateCompare(); },
    });
    const entranceCheck = base.checks.find((ch) => /entrance/i.test(ch.id) || /entrance/i.test(ch.message));
    const interiorCheck = base.checks.find((ch) => /interior/i.test(ch.id) || /interior/i.test(ch.message));

    clear(inspector,
      h('h4', null, 'Scale inspector'),
      h('div', { class: 'sp-sel-head' },
        h('b', null, obj?.label ?? fill.object),
        h('span', { class: 'muted small' }, ` · ${tile.id}.${sel.slot} · category ${base.category}`),
      ),
      h('div', { class: 'kv' },
        h('div', null, h('span', null, 'Actual W × H × D'), h('b', null, sizeText(base.measured))),
        h('div', null, h('span', null, 'Canonical size (×1)'), h('b', null, sizeText(base.canonical))),
        h('div', null, h('span', null, 'Instance multiplier'), h('b', null, `×${curMult}`)),
        h('div', null, h('span', null, 'Category target range'), h('b', null, `${rangeText(base)} (${base.category})`)),
        h('div', null, h('span', null, 'Creature reference'), h('b', null, `${c.creature.name} · ${m(base.creature.h)} tall × ${m(base.creature.w)} wide`)),
        h('div', null, h('span', null, 'Ground contact / footprint'), h('b', { class: Math.abs(delta) > 0.02 ? 'bad' : '' }, `Δ ${delta >= 0 ? '+' : ''}${delta.toFixed(3)} m · ${fpText}`)),
        h('div', null, h('span', null, 'Entrance clearance'), h('b', null, entranceCheck ? `${entranceCheck.status}: ${entranceCheck.message}` : 'no entrance declared for this object')),
        h('div', null, h('span', null, 'Interior clearance'), h('b', null, interiorCheck ? `${interiorCheck.status}: ${interiorCheck.message}` : 'no interior declared for this object')),
      ),
      h('div', { class: 'sp-scale-controls' },
        h('span', { class: 'muted small' }, 'Preview multiplier'),
        multField,
        applyBtn,
        resetBtn,
      ),
      compareBox,
      warnBox,
    );
    updateCompare();
  };

  const opt = (k: keyof ScaleOptions, label: string): HTMLElement => checkbox(vp.scale.options[k], (v) => vp.scale.setOption(k, v), label);
  const drawBody = (): void => {
    clear(body,
      h('div', { class: 'chips' },
        button(vp.scale.on ? 'Scale reference: on' : 'Scale reference', () => { vp.scale.setOn(!vp.scale.on); drawBody(); }, { kind: 'chip', active: vp.scale.on, title: 'Metric ruler and grid, the 175 cm human and bounding dimensions in the viewport (editor only)' }),
        button('Human beside creature', () => { if (!vp.scale.on) vp.scale.setOn(true); vp.scale.placeHuman(); drawBody(); }, { kind: 'chip', title: 'Stand the calibration human next to the creature' }),
      ),
      h('div', { class: 'chips' }, opt('human', 'Human'), opt('ruler', 'Ruler'), opt('grid', '1 m grid'), opt('boxes', 'Dimensions'), opt('reference', 'Reference lineup')),
      verdict, lineup, issues, inspector,
    );
  };
  drawBody();
  vp.scale.listeners.add(drawBody);
  ctx.own(() => vp.scale.listeners.delete(drawBody));
  const redraw = (): void => {
    clearTimeout(timer);
    timer = window.setTimeout(draw, 250);
  };
  draw();
  ctx.watch((e) => {
    if (e.type === 'change' && ['creature', 'animation', 'standards', 'objects', 'scene', 'tiles', 'materials'].includes(e.key ?? '')) redraw();
    if (e.type === 'selection') drawInspector();
  });
  ctx.own(() => clearTimeout(timer));
  return card('World scale (metric)', body);
}

function bar(value: number, max: number, kind: string, limit?: number, range?: [number, number]): HTMLElement {
  const track = h('div', { class: 'track' });
  if (range) track.append(h('div', { class: 'range', style: { left: `${(range[0] / max) * 100}%`, width: `${((range[1] - range[0]) / max) * 100}%` } }));
  track.append(h('div', { class: `bar ${kind}`, style: { width: `${Math.min(100, (value / max) * 100)}%` } }));
  if (limit !== undefined) track.append(h('div', { class: 'limitline', style: { left: `${(limit / max) * 100}%` } }));
  return track;
}
