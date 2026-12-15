/**
 * Technique Library workspace (Bible 11): the project's searchable, versioned production knowledge.
 * Browse and filter here; edit through the same schema inspector every section uses (Save writes
 * content/techniques.json). A technique is only "validated" with code, an example and limits attached.
 */
import { TECHNIQUE_CATEGORIES, type TechniqueT, type TechniquesT } from '../../core/schema.ts';
import { CATEGORY_LABEL, STATUS_ORDER as STATUSES, filterTechniques } from '../../core/techniques.ts';
import { h, button, card, clear } from '../ui.ts';
import { inspectorCard } from '../inspector.ts';
import type { StudioCtx, Workspace } from '../ctx.ts';

export const techniquesWorkspace: Workspace = {
  id: 'techniques',
  label: 'Techniques',
  icon: '✦',
  hint: 'Searchable, versioned production techniques: sources, reusable code, parameters, examples, limits',
  wide: true,
  render(ctx: StudioCtx) {
    const { store } = ctx;
    let query = '';
    let category: string | null = null;
    let status: string | null = null;
    const list = h('div', { class: 'tech-list' });
    const filters = h('div', { class: 'chips' });
    const count = h('span', { class: 'muted small' });
    /** which records are expanded: survives a redraw so editing a field below does not collapse the list */
    const open = new Set<string>();

    const draw = (): void => {
      const all = Object.entries(store.content.techniques.techniques);
      const hits = filterTechniques(store.content.techniques, { query, category, status });
      const validated = all.filter(([, t]) => t.status === 'validated');
      count.textContent = `${hits.length} of ${all.length} techniques · ${validated.length} validated · ${new Set(validated.map(([, t]) => t.category)).size}/${TECHNIQUE_CATEGORIES.length} categories covered`;
      clear(list, hits.length ? hits.map(([id, t]) => item(ctx, id, t, open)) : h('p', { class: 'muted' }, 'No technique matches. Try fewer words or clear a filter.'));
    };
    const drawFilters = (): void => {
      clear(filters,
        button('All categories', () => { category = null; drawFilters(); draw(); }, { kind: 'chip', active: category === null }),
        TECHNIQUE_CATEGORIES.map((c) => button(CATEGORY_LABEL[c], () => { category = category === c ? null : c; drawFilters(); draw(); }, { kind: 'chip', active: category === c })),
        h('span', { class: 'sep' }),
        STATUSES.map((s) => button(s, () => { status = status === s ? null : s; drawFilters(); draw(); }, { kind: 'chip', active: status === s })),
      );
    };
    const search = h('input', { type: 'search', placeholder: 'Search techniques, sources, parameters, files…', class: 'tech-search' }) as HTMLInputElement;
    search.addEventListener('input', () => { query = search.value; draw(); });
    drawFilters();
    draw();
    ctx.watch((e) => { if ((e.type === 'saved' || e.type === 'change') && list.isConnected && e.origin !== 'inspector') draw(); });

    return h('div', null,
      card('Technique Library',
        h('p', { class: 'small' }, 'Reuse a validated technique instead of writing a second implementation. Only techniques that measurably improved this project are validated; everything else says what it is.'),
        search, filters, count,
      ),
      list,
      researchCard(store.content.techniques.research),
      inspectorCard(store, 'techniques', ['techniques'], 'techniques.json · add or edit a technique (Save writes it)'),
    );
  },
};

/** Which outside references were considered and how far each was actually read (ADR 0013). */
function researchCard(research: TechniquesT['research']): HTMLElement {
  const rows = Object.entries(research).map(([id, r]) =>
    h('tr', { title: id },
      h('td', null, r.url ? h('a', { href: r.url, target: '_blank', rel: 'noopener' }, r.name) : r.name),
      h('td', { class: 'small' }, r.license),
      h('td', null, h('span', { class: `badge review-${r.review}` }, r.review)),
      h('td', { class: 'small' }, r.outcome),
    ),
  );
  return card('Research log',
    h('p', { class: 'small muted' }, 'Outside references are study material: nothing is installed or executed, and a source that was never read says so.'),
    h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['Source', 'Licence', 'Review', 'Outcome'].map((x) => h('th', null, x)))), h('tbody', null, rows)),
  );
}

function item(ctx: StudioCtx, id: string, t: TechniqueT, open: Set<string>): HTMLElement {
  const sources = t.sources.map((s) => h('li', null, s.url ? h('a', { href: s.url, target: '_blank', rel: 'noopener' }, s.name) : s.name, h('span', { class: 'muted small' }, ` · ${s.license} · ${s.use}${s.note ? ` — ${s.note}` : ''}`)));
  const params = t.parameters.length
    ? h('table', { class: 'tbl' }, h('tbody', null, t.parameters.map((p) => h('tr', null, h('td', null, h('code', null, p.name)), h('td', null, h('code', null, p.where)), h('td', null, p.note)))))
    : null;
  const shots = t.evidence.length
    ? h('div', { class: 'shots' }, t.evidence.map((e) => h('figure', { onclick: () => ctx.compare(`/${e}`, `${t.title} · ${e.split('/').pop()}`), title: 'Compare with the live viewport' }, h('img', { src: `/${e}`, loading: 'lazy' }), h('figcaption', null, e.split('/').pop()))))
    : null;
  const measured = t.measured.length
    ? h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['Metric', 'Before', 'After', 'Method'].map((x) => h('th', null, x)))), h('tbody', null, t.measured.map((m) => h('tr', null, h('td', null, m.metric), h('td', null, m.before), h('td', null, m.after), h('td', { class: 'muted small' }, m.method)))))
    : null;
  return h('details', { class: `group tech tech-${t.status}`, open: open.has(id), ontoggle: (e: Event) => { if ((e.target as HTMLDetailsElement).open) open.add(id); else open.delete(id); } },
    h('summary', null, h('b', null, t.title), ' ', h('span', { class: `badge tech-status-${t.status}` }, t.status), ' ', h('span', { class: 'muted small' }, `${CATEGORY_LABEL[t.category]} · v${t.version} · ${t.updated}`)),
    h('p', null, t.summary),
    t.tags.length ? h('p', { class: 'muted small' }, t.tags.map((x) => `#${x}`).join(' ')) : null,
    h('h4', null, 'Reference sources'), h('ul', { class: 'small' }, sources),
    t.implementation ? [h('h4', null, 'Reusable implementation'), h('p', { class: 'small' }, t.implementation.files.map((f) => [h('code', null, f), ' '])), h('p', { class: 'small' }, t.implementation.usage)] : h('p', { class: 'muted small' }, 'No reusable implementation recorded yet.'),
    params ? [h('h4', null, 'Adjustable parameters'), params] : null,
    shots ? [h('h4', null, 'Visual examples'), shots] : null,
    measured ? [h('h4', null, 'Measured'), measured] : null,
    t.limitations.length ? [h('h4', null, 'Limitations'), h('ul', { class: 'small' }, t.limitations.map((l) => h('li', null, l)))] : null,
    h('p', { class: 'muted small' }, h('code', null, id), t.decision ? [' · decision ', h('code', null, t.decision)] : null),
  );
}
