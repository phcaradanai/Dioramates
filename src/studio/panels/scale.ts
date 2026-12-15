/**
 * World scale card (ADR 0022): switches Scale Reference Mode on, and says in numbers whether the world keeps its
 * metric proportions: the creature's measured height against the 100 cm limit, every object against its real-world
 * range, all lined up beside the 175 cm human. Used by the Scene and Creature workspaces.
 */
import type { StudioCtx } from '../ctx.ts';
import { h, card, button, checkbox, clear } from '../ui.ts';
import { measureCreature } from '../../render/scale.ts';
import { scaleIssues, type CreatureMeasure } from '../../core/scale.ts';
import { resolveSlots, resolveTiles } from '../../core/tiles.ts';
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
  let timer = 0;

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
        const hh = o.height * o.scale * s.metersPerUnit;
        const r = s.categories[o.category]?.height;
        return { name: o.label, h: hh, kind: r && (hh < r[0] || hh > r[1]) ? 'bad' : '', range: r as [number, number] | undefined, id };
      }),
    ];
    rows.sort((a, b) => b.h - a.h);
    const top = Math.max(...rows.map((r) => Math.max(r.h, r.range?.[1] ?? 0)), s.human.height) * 1.05;
    clear(lineup,
      h('div', { class: 'muted small' }, 'Height beside the human (bar) and the real-world range of its category (blue band). The red line is the creature limit.'),
      h('div', { class: 'scale-bars' }, rows.flatMap((r) => [
        h('span', { class: 'name' }, r.name),
        bar(r.h, top, r.kind, r.name === name || r.kind === 'human' ? undefined : undefined, r.range),
        h('span', { class: 'cmv' }, cm(r.h)),
      ])),
    );

    clear(issues, ...report.issues.map((i) => h('div', { class: i.severity === 'error' ? 'issue bad' : 'issue warn' }, h('b', null, i.area), ` ${i.message}`)));
    if (!report.issues.length) clear(issues, h('div', { class: 'muted small' }, '✓ every object keeps its category range; the creature is well under the limit; trees are visibly taller.'));
  };

  const opt = (k: keyof ScaleOptions, label: string): HTMLElement => checkbox(vp.scale.options[k], (v) => vp.scale.setOption(k, v), label);
  const drawBody = (): void => {
    clear(body,
      h('div', { class: 'chips' },
        button(vp.scale.on ? 'Scale reference: on' : 'Scale reference', () => { vp.scale.setOn(!vp.scale.on); drawBody(); }, { kind: 'chip', active: vp.scale.on, title: 'Metric ruler and grid, the 175 cm human and bounding dimensions in the viewport (editor only)' }),
        button('Human beside creature', () => { if (!vp.scale.on) vp.scale.setOn(true); vp.scale.placeHuman(); drawBody(); }, { kind: 'chip', title: 'Stand the calibration human next to the creature' }),
      ),
      h('div', { class: 'chips' }, opt('human', 'Human'), opt('ruler', 'Ruler'), opt('grid', '1 m grid'), opt('boxes', 'Dimensions')),
      verdict, lineup, issues,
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
