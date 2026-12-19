import './library.css';
import type { Workspace, StudioCtx } from '../ctx.ts';
import { h, button, clear, toast } from '../ui.ts';
import { assetBrief, buildCatalog, categories, collectionTreeSources, rarityDisplay, sourceInventoryFrom, treeReferenceUrl, type CollectionItem, type CoverageRow, type PreviewSpec, type TreePrepFacts } from '../collection/catalog.ts';
import { createCollectionPreview, type CollectionPreview } from '../collection/preview.ts';
import { loadSourceInventory, type SourceAssetRecord } from '../collection/sourceInventory.ts';
import { loadHabitatScenes, sceneForPreview, type HabitatScenes } from '../../core/habitatRegistry.ts';

const PAGE_SIZE = 36;
const FALLBACK_RARITY_COLORS: Record<string, string> = {
  common: '#8d9198', uncommon: '#54a87a', rare: '#4a8bd3', epic: '#a46bd4', legendary: '#e4a832',
};
type SortMode = 'name' | 'category' | 'rarity' | 'status';
type GroupMode = 'none' | 'category' | 'rarity' | 'status' | 'runtime' | 'theme' | 'body' | 'family';
type Filters = { search: string; rarity: string; family: string; theme: string; body: string; compatibility: string; production: string; runtime: string; status: string; placement: string; approval: string };
const emptyFilters = (): Filters => ({ search: '', rarity: '', family: '', theme: '', body: '', compatibility: '', production: '', runtime: '', status: '', placement: '', approval: '' });

const rarityValue = (item: CollectionItem) => item.rarity?.toLowerCase() ?? '';
async function loadTreePrep(records: SourceAssetRecord[]): Promise<TreePrepFacts> {
  const prep = await Promise.all(collectionTreeSources.map(async (source) => {
    const response = await fetch(`/assets/environment/tree-lab/tree_${source.runtimeId}.prep.json`, { cache: 'no-store' });
    if (!response.ok) return [source.runtimeId, {}] as const;
    const data = await response.json() as Record<string, unknown>;
    const runtimePath = `assets/environment/tree-lab/tree_${source.runtimeId}.runtime.glb`;
    const runtimeBytes = records.find((record) => record.path.replaceAll(String.fromCharCode(92), '/') === runtimePath)?.size;
    const number = (...keys: string[]) => {
      for (const key of keys) if (typeof data[key] === 'number') return data[key] as number;
      return undefined;
    };
    return [source.runtimeId, {
      bytes: runtimeBytes ?? number('runtimeBytes', 'bytesAfter'),
      trisAfter: number('runtimeTriangles', 'trisAfter'),
      runtimeTriangles: number('runtimeTriangles', 'trisAfter'),
      originalTriangles: number('originalTriangles', 'trisBefore'),
      heightM: number('heightM', 'height'),
    }] as const;
  }));
  return Object.fromEntries(prep);
}
const rarityRank: Record<string, number> = { legendary: 5, epic: 4, rare: 3, uncommon: 2, common: 1 };
const normalized = (v: string | undefined) => (v ?? '').toLocaleLowerCase();
const categoryLabel = (id: string) => categories.find(([key]) => key === id)?.[1] ?? id;
const text = (v: unknown) => v == null ? '' : String(v);
const isProductionGap = (item: CollectionItem) => ['Missing', 'Unregistered', 'Planned', 'Placeholder'].includes(item.status);

function uniqueValues(items: CollectionItem[], getter: (item: CollectionItem) => string[]): string[] {
  return [...new Set(items.flatMap(getter).map((value) => value.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
function selectControl(label: string, options: string[], value: string, onChange: (value: string) => void, labelOf: (value: string) => string = (option) => option): HTMLLabelElement {
  const select = h('select', { 'aria-label': label, onchange: () => onChange(select.value) }) as HTMLSelectElement;
  select.add(new Option('All', ''));
  if (label === 'Rarity') select.add(new Option('Unassigned rarity', '__unassigned__'));
  for (const option of options) select.add(new Option(labelOf(option), option));
  select.value = value;
  return h('label', { class: 'cl-filter' }, h('span', null, label), select);
}
function downloadFile(name: string, body: string, mime: string) {
  const url = URL.createObjectURL(new Blob([body], { type: mime }));
  const link = h('a', { href: url, download: name }) as HTMLAnchorElement;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
function jsonExport(items: CollectionItem[], coverage: CoverageRow[]) {
  return JSON.stringify({ exportedAt: new Date().toISOString(), count: items.length, coverage, items, missing: items.filter(isProductionGap) }, null, 2);
}
function markdownExport(items: CollectionItem[], coverage: CoverageRow[]) {
  const lines = ['# Collection inventory', '', `Exported ${new Date().toISOString()} · ${items.length} filtered items`, '', '## Coverage', '', '| Group | Actual | Target | Notes |', '|---|---:|---:|---|'];
  for (const row of coverage) lines.push(`| ${row.label} | ${row.actual} | ${row.target ?? '—'} | ${(row.note ?? '').replaceAll('|', '\\|')} |`);
  lines.push('', '## Filtered inventory', '', '| Name | Category | Rarity | Status | Runtime |', '|---|---|---|---|---|');
  for (const item of items) lines.push(`| ${item.name.replaceAll('|', '\\|')} | ${categoryLabel(item.category)} | ${item.rarity ?? '—'} | ${item.status} | ${item.runtime.replaceAll('|', '\\|')} |`);
  const missing = items.filter(isProductionGap);
  lines.push('', '## Production gaps', '', 'Planned concepts are design-only; they are not represented as missing registry records.', '');
  if (!missing.length) lines.push('No production gaps in this export set.');
  for (const item of missing) lines.push(`- **${item.name}** (${item.status}) — ${(item.limitations ?? []).join('; ') || item.runtime}`);
  return lines.join('\n');
}
function fitText(item: CollectionItem) {
  return [item.name, item.id, item.category, item.status, item.rarity, item.family, item.bodyForm, item.theme, item.body, item.palette?.join(' '), item.anatomy?.join(' '), item.revision, item.runtimeGlb, item.compatibility?.join(' '), item.runtime, item.source?.join(' '), item.models?.join(' '), item.tags.join(' ')].join(' ').toLocaleLowerCase();
}
function groupKey(item: CollectionItem, mode: GroupMode) {
  if (mode === 'category') return categoryLabel(item.category);
  if (mode === 'rarity') return item.rarity ? `${item.rarity[0].toUpperCase()}${item.rarity.slice(1)}` : 'No rarity assigned';
  if (mode === 'status') return item.status;
  if (mode === 'runtime') return item.status === 'Ready' ? 'Runtime ready' : item.status === 'Provisional' ? 'Bound / provisional' : item.status === 'Planned' ? 'Design only' : item.status === 'Placeholder' ? 'Placeholder only' : 'Runtime gap';
  if (mode === 'theme') return item.theme || 'No theme assigned';
  if (mode === 'body') return item.body || item.compatibility?.join(', ') || 'No body assigned';
  if (mode === 'family') return item.family ? item.body || item.family : 'No native family';
  return '';
}
function matches(item: CollectionItem, filters: Filters, search: string) {
  return (!search || fitText(item).includes(search)) &&
    (!filters.rarity || (filters.rarity === '__unassigned__' ? !item.rarity : normalized(item.rarity) === normalized(filters.rarity))) &&
    (!filters.family || normalized(item.family) === normalized(filters.family)) &&
    (!filters.theme || normalized(item.theme).includes(normalized(filters.theme))) &&
    (!filters.body || normalized(item.body).includes(normalized(filters.body))) &&
    (!filters.compatibility || item.compatibility?.some((value) => normalized(value).includes(normalized(filters.compatibility))) || normalized(item.body).includes(normalized(filters.compatibility))) &&
    (!filters.production || [...(item.source ?? []), ...(item.models ?? []), ...(item.materials ?? [])].some((value) => normalized(value).includes(normalized(filters.production)))) &&
    (!filters.runtime || normalized(item.runtime).includes(normalized(filters.runtime))) &&
    (!filters.status || item.status === filters.status) &&
    (!filters.placement || item.placement === filters.placement) &&
    (!filters.approval || item.approval === filters.approval);
}

export const collectionLibraryWorkspace: Workspace = {
  id: 'collection-library', label: 'Collection Library', icon: '▦', wide: true,
  hint: 'Browse, inspect and compare registered content and production artwork without changing game content',
  render(ctx) { return renderLibrary(ctx); },
};

function renderLibrary(ctx: StudioCtx): HTMLElement {
  const root = h('main', { class: 'collection-library', 'aria-label': 'Collection Library' });
  root.dataset.cardSize = 'comfortable';
  const content = ctx.store.content;
  let scenes: HabitatScenes = { [content.scene.meta.id]: content.scene };
  let catalog = buildCatalog(content);
  let inventoryError = '';
  let category = '';
  let filters: Filters = emptyFilters();
  let sort: SortMode = 'name';
  let groupMode: GroupMode = 'category';
  let cardSize = 'comfortable';
  let page = 1;
  let compareMode: 'normalized' | 'metric' = 'normalized';
  const collapsed = new Set<string>();
  const selectedCompare = new Set<string>();
  let galleryPreviewHost = h('div', { class: 'cl-preview-host', 'aria-hidden': 'true' });
  let galleryPreview = createCollectionPreview(galleryPreviewHost, content);
  let galleryObserver: IntersectionObserver | undefined;
  let activeDialog: HTMLDialogElement | undefined;
  let dialogPreview: CollectionPreview | undefined;
  let thumbQueue: HTMLElement[] = [];
  let thumbActive = 0;
  let thumbGeneration = 0;
  let destroyed = false;

  const disposeGalleryPreviews = () => {
    galleryObserver?.disconnect(); galleryObserver = undefined;
    thumbGeneration++;
    thumbQueue = []; thumbActive = 0;
    galleryPreview?.dispose();
    galleryPreviewHost.remove();
  };
  const resetGalleryPreviews = () => {
    if (destroyed) return;
    galleryPreviewHost = h('div', { class: 'cl-preview-host', 'aria-hidden': 'true' });
    galleryPreview = createCollectionPreview(galleryPreviewHost, content);
    observeCards();
  };
  const teardownDialog = () => {
    dialogPreview?.dispose(); dialogPreview = undefined;
    activeDialog?.remove(); activeDialog = undefined;
    resetGalleryPreviews();
  };
  ctx.own(() => {
    destroyed = true;
    galleryObserver?.disconnect();
    galleryPreview?.dispose(); dialogPreview?.dispose();
    activeDialog?.remove(); galleryPreviewHost.remove();
  });

  const header = h('header', { class: 'cl-hero' },
    h('div', { class: 'cl-hero-copy' },
      h('div', { class: 'cl-eyebrow' }, 'STUDIO / PRODUCTION INVENTORY'),
      h('div', { class: 'cl-title-row' }, h('h1', null, 'Collection Library'), h('span', { class: 'cl-readonly' }, 'READ ONLY')),
      h('p', null, 'A field guide to what is registered, what is bound, and what still needs artwork.'),
    ),
    h('div', { class: 'cl-head-tools' },
      button('Export JSON', () => downloadFile('collection-inventory.json', jsonExport(visibleItems(), catalog.coverage), 'application/json'), { kind: 'ghost' }),
      button('Export Markdown', () => downloadFile('collection-inventory.md', markdownExport(visibleItems(), catalog.coverage), 'text/markdown')),
    ),
  );
  const overview = h('section', { class: 'cl-overview', 'aria-label': 'Inventory overview' });
  const coverage = h('section', { class: 'cl-coverage', 'aria-label': 'Coverage overview' });
  const toolbar = h('section', { class: 'cl-toolbar', 'aria-label': 'Inventory filters' });
  const filtersPanel = h('div', { class: 'cl-filter-grid' });
  const categoryTabs = h('nav', { class: 'cl-categories', 'aria-label': 'Inventory categories' });
  const gridHost = h('section', { class: 'cl-results', 'aria-live': 'polite', 'aria-label': 'Collection inventory' });
  const countLine = h('div', { class: 'cl-results-meta' });
  const cardGrid = h('div', { class: 'cl-grid' });
  const pager = h('div', { class: 'cl-pagination' });
  const rootStatus = h('div', { class: 'cl-status', role: 'status', 'aria-live': 'polite' }, 'Loading source model inventory metadata…');

  function visibleItems() {
    const search = filters.search.trim().toLocaleLowerCase();
    const rows = catalog.items.filter((item) => (!category || item.category === category) && matches(item, filters, search));
    rows.sort((a, b) => {
      if (sort === 'category') return categoryLabel(a.category).localeCompare(categoryLabel(b.category)) || a.name.localeCompare(b.name);
      if (sort === 'rarity') return (rarityRank[rarityValue(b)] ?? 0) - (rarityRank[rarityValue(a)] ?? 0) || a.name.localeCompare(b.name);
      if (sort === 'status') return a.status.localeCompare(b.status) || a.name.localeCompare(b.name);
      return a.name.localeCompare(b.name);
    });
    return rows;
  }
  function updateOverview(items: CollectionItem[]) {
    const allCount = catalog.items.length;
    const ready = catalog.items.filter((item) => item.status === 'Ready').length;
    const provisional = catalog.items.filter((item) => item.status === 'Provisional').length;
    const missing = catalog.items.filter((item) => item.status === 'Missing' || item.status === 'Unregistered').length;
    clear(overview,
      metric('TOTAL ENTRIES', allCount, 'registered inventory records'),
      metric('READY', ready, 'bound records', 'ready'),
      metric('PROVISIONAL', provisional, 'in-progress bindings', 'provisional'),
      metric('GAPS', missing, 'missing or unregistered', 'gap'),
      h('div', { class: 'cl-overview-note' }, h('span', null, `${items.length} in this view`), inventoryError ? h('span', { class: 'cl-error-inline' }, `Source inventory note: ${inventoryError}`) : 'Coverage targets remain separate from authored artwork.'),
    );
    clear(coverage, ...catalog.coverage.map((row) => coverageCard(row)));
  }
  function metric(label: string, value: number, caption: string, tone = '') {
    return h('div', { class: `cl-metric ${tone}` }, h('span', { class: 'cl-metric-label' }, label), h('strong', null, String(value).padStart(2, '0')), h('small', null, caption));
  }
  function coverageCard(row: CoverageRow) {
    const meter = row.target ? h('div', { class: 'cl-meter', role: 'meter', 'aria-label': `${row.label} coverage`, 'aria-valuemin': '0', 'aria-valuemax': row.target, 'aria-valuenow': row.actual }, h('i', { style: { width: `${Math.min(100, row.actual / row.target * 100)}%` } })) : null;
    return h('article', { class: 'cl-coverage-card' }, h('div', null, h('strong', null, row.label), h('span', null, row.target !== undefined ? `${row.actual} / ${row.target}` : String(row.actual))), meter, row.note ? h('small', null, row.note) : null);
  }
  function renderCategoryTabs() {
    const categoryCounts = new Map<string, number>();
    for (const item of catalog.items) categoryCounts.set(item.category, (categoryCounts.get(item.category) ?? 0) + 1);
    clear(categoryTabs,
      categoryButton('', 'Everything', catalog.items.length),
      ...categories.filter(([id]) => categoryCounts.has(id)).map(([id, label]) => categoryButton(id, label, categoryCounts.get(id)!)),
    );
  }
  function categoryButton(id: string, label: string, count: number) {
    return h('button', { type: 'button', class: `cl-category ${category === id ? 'active' : ''}`, 'aria-pressed': String(category === id), onclick: () => { category = id; page = 1; renderResults(); renderCategoryTabs(); } }, h('span', null, label), h('b', null, String(count)));
  }
  function renderFilters() {
    const items = catalog.items;
    const rarities = uniqueValues(items, (item) => item.rarity ? [item.rarity] : []);
    const families = uniqueValues(items, (item) => item.family ? [item.family] : []);
    const themes = uniqueValues(items, (item) => item.theme ? [item.theme] : []);
    const bodies = uniqueValues(items, (item) => item.body ? item.body.split(',').map((v) => v.trim()) : []);
    const compatibilities = uniqueValues(items, (item) => [...(item.compatibility ?? []), ...(item.body ? [item.body] : [])]);
    const search = h('input', { type: 'search', value: filters.search, placeholder: 'Search names, IDs, tags, paths…', 'aria-label': 'Search inventory', oninput: () => { filters.search = search.value; page = 1; renderResults(); } }) as HTMLInputElement;
    const production = h('input', { type: 'search', value: filters.production, placeholder: 'Filter paths and materials', 'aria-label': 'Filter production assets', oninput: () => { filters.production = production.value; page = 1; renderResults(); } }) as HTMLInputElement;
    const runtime = h('input', { type: 'search', value: filters.runtime, placeholder: 'Filter runtime binding', 'aria-label': 'Filter runtime bindings', oninput: () => { filters.runtime = runtime.value; page = 1; renderResults(); } }) as HTMLInputElement;
    const rarity = selectControl('Rarity', rarities, filters.rarity, (value) => { filters.rarity = value; page = 1; renderResults(); });
    const family = selectControl('Family', families, filters.family, (value) => { filters.family = value; page = 1; renderResults(); });
    const productionStatus = selectControl('Production status', [...new Set(items.map((item) => item.status))], filters.status, (value) => { filters.status = value; page = 1; renderResults(); }, (status) => status === 'Ready' ? 'Ready / bound' : status);
    const placement = selectControl('Scene placement', uniqueValues(items, (item) => item.placement ? [item.placement] : []), filters.placement, (value) => { filters.placement = value; page = 1; renderResults(); });
    const approval = selectControl('Art status', uniqueValues(items, (item) => item.approval ? [item.approval] : []), filters.approval, (value) => { filters.approval = value; page = 1; renderResults(); });
    const theme = selectControl('Theme', themes, filters.theme, (value) => { filters.theme = value; page = 1; renderResults(); });
    const body = selectControl('Body', bodies, filters.body, (value) => { filters.body = value; page = 1; renderResults(); });
    const compatibility = selectControl('Compatibility', compatibilities, filters.compatibility, (value) => { filters.compatibility = value; page = 1; renderResults(); });
    const group = h('select', { 'aria-label': 'Group inventory', onchange: () => { groupMode = group.value as GroupMode; page = 1; renderResults(); } }) as HTMLSelectElement;
    for (const [value, label] of [['category', 'Category'], ['none', 'No groups'], ['rarity', 'Rarity'], ['status', 'Production status'], ['runtime', 'Runtime status'], ['family', 'Family'], ['theme', 'Theme'], ['body', 'Body']] as const) group.add(new Option(label, value));
    group.value = groupMode;
    const sortBy = h('select', { 'aria-label': 'Sort inventory', onchange: () => { sort = sortBy.value as SortMode; page = 1; renderResults(); } }) as HTMLSelectElement;
    for (const [value, label] of [['name', 'Name A–Z'], ['category', 'Category'], ['rarity', 'Rarity'], ['status', 'Status']] as const) sortBy.add(new Option(label, value));
    sortBy.value = sort;
    const size = h('select', { 'aria-label': 'Thumbnail size', onchange: () => { cardSize = size.value; root.dataset.cardSize = cardSize; } }) as HTMLSelectElement;
    for (const [value, label] of [['compact', 'Compact'], ['comfortable', 'Comfortable'], ['large', 'Large']] as const) size.add(new Option(label, value));
    size.value = cardSize;
    const clearFilters = button('Reset filters', () => { filters = emptyFilters(); category = ''; page = 1; renderFilters(); renderCategoryTabs(); renderResults(); }, { kind: 'ghost' });
    clear(filtersPanel,
      h('label', { class: 'cl-filter cl-filter-search' }, h('span', null, 'Search'), search), rarity, family, productionStatus, placement, approval, theme, body, compatibility,
      h('label', { class: 'cl-filter cl-filter-text' }, h('span', null, 'Production'), production),
      h('label', { class: 'cl-filter cl-filter-text' }, h('span', null, 'Runtime'), runtime),
      h('label', { class: 'cl-filter' }, h('span', null, 'Group'), group),
      h('label', { class: 'cl-filter' }, h('span', null, 'Sort'), sortBy),
      h('label', { class: 'cl-filter' }, h('span', null, 'Cards'), size), clearFilters,
    );
  }
  function makeCard(item: CollectionItem): HTMLElement {
    const selected = selectedCompare.has(item.key);
    const status = h('span', { class: `cl-status-chip ${statusClass(item.status)}` }, item.status);
    const rarity = item.rarity ? h('span', { class: 'cl-rarity', style: { color: rarityColor(item.rarity) } }, h('i'), item.rarity) : h('span', { class: 'cl-rarity cl-rarity-none' }, rarityDisplay(item.rarity));
    const visual = h('div', { class: 'cl-card-visual', 'aria-label': item.preview ? 'Preview loads when visible' : 'No preview artwork registered' });
    const rawSource = item.tags.includes('source') || item.facts?.kind === 'source';
    if (rawSource) visual.append(h('div', { class: 'cl-no-preview' }, h('span', { 'aria-hidden': 'true' }, '↗'), h('span', null, 'Raw source · load on request')));
    else if (!item.preview) visual.append(h('div', { class: 'cl-no-preview' }, h('span', { 'aria-hidden': 'true' }, item.status === 'Missing' ? '!' : '◌'), h('span', null, item.status === 'Missing' ? 'Asset unavailable' : 'No preview asset')));
    else {
      visual.append(h('div', { class: 'cl-thumb-placeholder', role: 'status' }, 'Waiting for view'));
      const img = h('img', { class: 'cl-thumb', alt: `${item.name} preview`, loading: 'lazy' }) as HTMLImageElement;
      visual.append(img);
      const note = item.tags.includes('tree') && ['objects', 'vegetation'].includes(item.category) ? 'Baked preview' : 'Preview';
      visual.append(h('span', { class: `cl-preview-label ${note === 'Baked preview' ? 'baked' : ''}` }, note));
      visual.dataset.previewState = 'waiting';
      visual.dataset.previewSpec = item.key;
      visual.setAttribute('data-preview-spec', item.key);
      visual.dataset.specJson = JSON.stringify(item.preview);
      visual.dataset.itemName = item.name;
    }
    const compareToggle = h('label', { class: 'cl-compare-check', title: item.preview ? 'Add to comparison' : 'No registered 3D preview' }, h('input', { type: 'checkbox', checked: selected, disabled: !item.preview, 'aria-label': `Select ${item.name} for comparison`, onchange: () => toggleCompare(item) }), h('span', null, item.preview ? 'Compare' : 'No 3D'));
    const top = h('div', { class: 'cl-card-top' }, h('span', { class: 'cl-card-category' }, categoryLabel(item.category)), compareToggle);
    const identity = item.tags.includes('identity-verified') ? h('span', { class: 'cl-tree-identity verified' }, 'SHA-256 match') : item.tags.includes('identity-file-match') ? h('span', { class: 'cl-tree-identity' }, 'Source identity: file match') : null;
    const copy = h('div', { class: 'cl-card-copy' }, h('h3', null, item.name), h('div', { class: 'cl-card-tags' }, status,
      item.placement ? h('span', { class: 'cl-card-category' }, item.placement) : null,
      item.approval ? h('span', { class: 'cl-card-category' }, 'Art · ' + item.approval) : null, rarity, identity));
    const palette = item.swatches?.length ? null : item.palette;
    const swatchColors = item.swatches?.length ? item.swatches : palette;
    const swatches = swatchColors?.length ? h('div', { class: 'cl-swatches', 'aria-label': palette?.length ? 'Native palette' : 'Material swatches' }, ...swatchColors.slice(0, 7).map((color) => h('i', { title: color, style: { backgroundColor: color } }))) : null;
    const actions = h('div', { class: 'cl-card-actions' }, button('Inspect', () => inspect(item), { kind: 'ghost' }), h('span', { class: 'cl-card-id', title: item.id }, item.id));
    return h('article', { class: 'cl-card', 'data-key': item.key }, visual, h('div', { class: 'cl-card-body' }, top, copy, swatches, h('p', { class: 'cl-card-desc' }, item.description || item.runtime), actions));
  }
  function statusClass(status: CollectionItem['status']) { return status.toLowerCase().replaceAll(' ', '-'); }
  function observeCards() {
    galleryObserver?.disconnect();
    const cards = [...root.querySelectorAll<HTMLElement>('.cl-card-visual[data-spec-json]')];
    if (!cards.length || !('IntersectionObserver' in window)) {
      for (const card of cards) enqueueThumb(card);
      return;
    }
    galleryObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) if (entry.isIntersecting) { galleryObserver?.unobserve(entry.target); enqueueThumb(entry.target as HTMLElement); }
    }, { root: null, rootMargin: '180px 0px', threshold: 0.01 });
    for (const card of cards) galleryObserver.observe(card);
  }
  function enqueueThumb(el: HTMLElement) {
    if (el.dataset.previewState !== 'waiting') return;
    el.dataset.previewState = 'queued'; thumbQueue.push(el); drainThumbs();
  }
  function drainThumbs() {
    while (!destroyed && thumbActive < 2 && thumbQueue.length) {
      const el = thumbQueue.shift()!;
      if (!el.isConnected || el.dataset.previewState !== 'queued') continue;
      thumbActive++;
      const generation = thumbGeneration;
      const image = el.querySelector('img');
      const placeholder = el.querySelector('.cl-thumb-placeholder');
      if (placeholder) placeholder.textContent = 'Loading preview…';
      const spec = JSON.parse(el.dataset.specJson ?? 'null') as PreviewSpec | null;
      if (!spec) { finish(null); continue; }
      galleryPreview.thumbnail(spec).then((url) => finish(url), () => finish(null));
      function finish(url: string | null) {
        if (generation !== thumbGeneration) return;
        thumbActive--;
        if (el.isConnected) {
          if (url && image) { image.src = url; image.classList.add('loaded'); el.dataset.previewState = 'loaded'; if (placeholder) placeholder.textContent = ''; }
          else { el.dataset.previewState = 'unavailable'; if (placeholder) placeholder.textContent = 'Preview unavailable'; }
        }
        drainThumbs();
      }
    }
  }
  function renderResults() {
    const items = visibleItems();
    updateOverview(items);
    clear(countLine, h('strong', null, `${items.length.toLocaleString()} items`), h('span', null, category ? `in ${categoryLabel(category)}` : 'across the full registry'), selectedCompare.size ? h('span', { class: 'cl-compare-count' }, `${selectedCompare.size} selected for compare`) : null);
    cardGrid.className = `cl-grid ${groupMode === 'none' ? '' : 'grouped'}`;
    clear(cardGrid);
    const maximum = Math.min(page * PAGE_SIZE, items.length);
    const shown = items.slice(0, maximum);
    if (!items.length) {
      cardGrid.append(h('div', { class: 'cl-empty' }, h('span', { class: 'cl-empty-mark' }, '∅'), h('h2', null, 'No entries match these filters'), h('p', null, 'Try a broader search, remove a filter, or reset the view.'), button('Reset filters', () => { filters = emptyFilters(); category = ''; page = 1; renderFilters(); renderCategoryTabs(); renderResults(); }, { kind: 'primary' })));
    } else if (groupMode === 'none') {
      for (const item of shown) cardGrid.append(makeCard(item));
    } else {
      const groups = new Map<string, CollectionItem[]>();
      for (const item of shown) { const key = groupKey(item, groupMode); const group = groups.get(key) ?? []; group.push(item); groups.set(key, group); }
      for (const [key, values] of groups) {
        const section = h('section', { class: `cl-group ${collapsed.has(key) ? 'collapsed' : ''}` });
        const trigger = h('button', { type: 'button', class: 'cl-group-toggle', 'aria-expanded': String(!collapsed.has(key)), onclick: () => { collapsed.has(key) ? collapsed.delete(key) : collapsed.add(key); renderResults(); } }, h('span', { class: 'cl-group-chevron', 'aria-hidden': 'true' }, collapsed.has(key) ? '＋' : '−'), h('strong', null, key), h('span', null, `${values.length}${items.length > shown.length ? '+' : ''}`));
        section.append(trigger);
        if (!collapsed.has(key)) { const groupCards = h('div', { class: 'cl-grid cl-group-grid' }, ...values.map(makeCard)); section.append(groupCards); }
        cardGrid.append(section);
      }
    }
    const more = items.length > maximum;
    clear(pager, more ? button(`Load next ${Math.min(PAGE_SIZE, items.length - maximum)} · ${items.length - maximum} remaining`, () => { page++; renderResults(); }, { kind: 'primary' }) : null, h('span', null, `Showing ${maximum} of ${items.length}`));
    observeCards();
  }
  function toggleCompare(item: CollectionItem) {
    if (selectedCompare.has(item.key)) selectedCompare.delete(item.key);
    else if (selectedCompare.size >= 4) { toast('Compare up to four entries at a time.', 'warn'); renderResults(); return; }
    else selectedCompare.add(item.key);
    renderResults();
  }
  function openDialog(title: string, contents: HTMLElement, extraClass = '') {
    if (activeDialog) {
      const previous = activeDialog;
      dialogPreview?.dispose(); dialogPreview = undefined;
      previous.remove();
      activeDialog = undefined;
    }
    disposeGalleryPreviews();
    const dialog = h('dialog', { class: `cl-dialog ${extraClass}`, 'aria-label': title });
    const top = h('header', { class: 'cl-dialog-head' }, h('div', null, h('span', { class: 'cl-eyebrow' }, 'COLLECTION INSPECTOR'), h('h2', null, title)), button('Close', () => dialog.close(), { kind: 'ghost' }));
    dialog.append(top, contents);
    dialog.addEventListener('close', () => { if (activeDialog === dialog) teardownDialog(); });
    dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
    document.body.append(dialog);
    activeDialog = dialog;
    dialog.showModal();
    return dialog;
  }
  function inspect(item: CollectionItem) {
    const body = h('div', { class: 'cl-inspector' });
    const previewArea = h('section', { class: 'cl-inspector-preview' });
    const details = h('section', { class: 'cl-inspector-details' });
    const identityBadge = item.tags.includes('identity-verified') ? h('span', { class: 'cl-tree-identity verified' }, 'SHA-256 match') : item.tags.includes('identity-file-match') ? h('span', { class: 'cl-tree-identity' }, 'Source identity: file match') : null;
    const badges = h('div', { class: 'cl-card-tags' }, h('span', { class: `cl-status-chip ${statusClass(item.status)}` }, item.status), item.rarity ? rarityBadge(item.rarity) : h('span', { class: 'cl-unassigned' }, rarityDisplay(item.rarity)), identityBadge, h('span', { class: 'cl-card-category' }, categoryLabel(item.category)));
    details.append(badges, h('p', { class: 'cl-inspector-description' }, item.description ?? item.runtime));
    let cameraComparison = false;
    let selectedPreview = item.preview;
    const factsHost = h('section', { class: 'cl-inspector-facts' });
    const refreshFacts = (composition?: string) => {
      const scene = item.preview?.kind === 'habitat' ? sceneForPreview(scenes, item.id, composition) : undefined;
      const slots = scene?.tiles.flatMap((tile) => Object.entries(tile.slots).map(([slot, fill]) => ({
        tile: tile.id, slot, object: fill.object, variant: fill.variant ?? content.objects.objects[fill.object]?.defaultVariant ?? 'unknown',
      }))) ?? [];
      const facts = scene ? {
        ...item.facts, 'Placed tiles': String(scene.tiles.length), 'Placed objects': String(slots.length),
        'Active composition': scene.compositions?.active ?? 'single layout',
        'Object assignments': [...new Set(slots.map((slot) => slot.object))].sort().join(', '),
      } : item.facts;
      clear(factsHost,
        facts && Object.keys(facts).length ? h('dl', { class: 'cl-facts' }, ...Object.entries(facts).flatMap(([label, value]) => [h('dt', null, label), h('dd', null, value)])) : null,
        scene && slots.length ? h('details', null, h('summary', null, 'Tile and object assignments'),
          h('ul', null, ...slots.map((slot) => h('li', null, `${slot.tile} / ${slot.slot} → ${slot.object}.${slot.variant}`)))) : null,
      );
    };
    refreshFacts();
    if (item.preview?.kind === 'creature') {
      const boundSkins = Object.entries(content.collection.skins).filter(([, skin]) =>
        skin.binding?.species === item.preview!.id &&
        (!item.preview!.variant || skin.binding.variant === item.preview!.variant) &&
        skin.status !== 'planned',
      );
      if (boundSkins.length) {
        const coat = h('select', { 'aria-label': 'Creature coat preview', onchange: () => {
          const choice = coat.value;
          const selected = boundSkins.find(([id]) => id === choice);
          const spec = selected ? { ...item.preview!, skin: selected[0] } : { ...item.preview!, skin: undefined };
          dialogPreview?.show([spec], 'metric').catch(() => previewArea.append(h('p', { class: 'cl-error-inline' }, 'That coat preview could not be loaded.')));
        } }) as HTMLSelectElement;
        coat.add(new Option('Base appearance', ''));
        for (const [id, skin] of boundSkins) coat.add(new Option(`${skin.label} · ${skin.rarity}`, id));
        coat.value = item.preview.skin ?? '';
        details.append(h('label', { class: 'cl-coat-picker' }, h('span', null, 'Preview coat'), coat));
      }
    }
    if (item.preview?.kind === 'object' && item.alternatePreviews?.length) {
      const variant = h('select', { 'aria-label': 'Object variant', onchange: () => {
        const spec = item.alternatePreviews?.[Number(variant.value) - 1]?.preview ?? item.preview;
        if (spec) dialogPreview?.show([spec], 'metric').catch((error) => previewArea.append(h('p', { class: 'cl-error-inline' }, text(error))));
      } }) as HTMLSelectElement;
      variant.add(new Option('Default appearance', '0'));
      item.alternatePreviews.forEach(({ label }, index) => variant.add(new Option(label, String(index + 1))));
      details.append(h('label', { class: 'cl-coat-picker' }, h('span', null, 'Object variant'), variant));
    }
    if (item.category === 'habitats' && item.alternatePreviews?.length) {
      const layouts = h('select', { 'aria-label': 'Scene composition', onchange: () => {
        selectedPreview = item.alternatePreviews?.[Number(layouts.value) - 1]?.preview ?? item.preview;
        refreshFacts(selectedPreview?.composition);
        if (selectedPreview) dialogPreview?.show([{ ...selectedPreview, cameraStudy: cameraComparison }], 'metric').catch(() => previewArea.append(h('p', { class: 'cl-error-inline' }, 'Composition preview could not be loaded.')));
      } }) as HTMLSelectElement;
      layouts.add(new Option('Active composition', '0'));
      item.alternatePreviews.forEach(({ label }, index) => layouts.add(new Option(label, String(index + 1))));
      details.append(h('label', { class: 'cl-coat-picker' }, h('span', null, 'Composition'), layouts));
    }
    if (item.placement || item.approval) details.append(h('p', { class: 'cl-runtime-note' },
      [item.placement ? 'Scene placement: ' + item.placement : '', item.approval ? 'Art status: ' + item.approval : ''].filter(Boolean).join(' · ')));
    details.append(factsHost);
    if (item.palette?.length) details.append(h('h3', null, 'Native palette'), h('div', { class: 'cl-swatch-list' }, ...item.palette.map((color) => h('span', { title: color }, h('i', { style: { backgroundColor: color } }), color))));
    if (item.anatomy?.length) details.append(h('h3', null, 'Anatomical features'), h('ul', { class: 'cl-anatomy' }, ...item.anatomy.map((feature) => h('li', null, feature.replace(':', ' · ')))));
    if (item.materialDefinitions?.length) details.append(h('h3', null, 'Material definitions'), h('ul', null, ...item.materialDefinitions.map((definition) => h('li', null, h('b', null, definition.label), ` · ${definition.id}`, definition.gltfParity ? h('small', null, ` · ${definition.gltfParity}`) : null))));
    if (item.referenceImage) details.append(h('h3', null, 'Reference image'), h('img', { class: 'cl-tree-reference', src: item.referenceImage, alt: `${item.name} supplied reference` }));
    else if (item.reference) {
      const referenceUrl = treeReferenceUrl(item.reference);
      if (referenceUrl) details.append(h('h3', null, 'Reference image'), h('img', { class: 'cl-tree-reference', src: referenceUrl, alt: `${item.name} supplied reference` }));
    }
    if (item.swatches?.length) details.append(h('h3', null, 'Material swatches'), h('div', { class: 'cl-swatch-list' }, ...item.swatches.map((color) => h('span', { title: color }, h('i', { style: { backgroundColor: color } }), color))));
    for (const [label, values] of [['Source', item.source], ['Models', item.models], ['Materials', item.materials], ['Requirements', item.requirements], ['Compatibility', item.compatibility], ['Limitations', item.limitations]] as [string, string[] | undefined][]) {
      if (values?.length) details.append(h('h3', null, label), h('ul', null, ...values.map((value) => {
        const target = label === 'Compatibility'
          ? catalog.items.find((candidate) => candidate.category === 'bodies' && candidate.id === value)
          : label === 'Requirements'
            ? catalog.items.find((candidate) => candidate.id === value || candidate.key === value || candidate.key.endsWith(`:${value}`))
            : undefined;
        return h('li', { class: label === 'Limitations' ? 'cl-limit' : '' }, target ? button(value, () => inspect(target), { kind: 'ghost' }) : value);
      })));
    }
    details.append(h('div', { class: 'cl-runtime-note' }, h('b', null, 'Runtime / production'), h('p', null, item.runtime)));
    const actions = h('div', { class: 'cl-inspector-actions' },
      button('Copy Asset Brief', () => copyBrief(item)),
      button(selectedCompare.has(item.key) ? 'Remove from compare' : 'Add to compare', () => { toggleCompare(item); if (selectedCompare.has(item.key)) toast('Added to compare.', 'ok'); }, { kind: 'ghost', disabled: !item.preview }),
      item.family && item.category === 'creatures'
        ? button(`Compare ${item.body ?? item.family} variants`, () => {
            selectedCompare.clear();
            for (const variant of catalog.items.filter((candidate) => candidate.category === 'creatures' && candidate.family === item.family && candidate.preview).slice(0, 4)) selectedCompare.add(variant.key);
            activeDialog?.close();
            compare();
          }, { kind: 'ghost' })
        : null,
      button('Fullscreen preview', () => { activeDialog?.classList.toggle('fullscreen'); }, { kind: 'ghost', disabled: !item.preview }),
    );
    details.append(actions);
    body.append(previewArea, details);
    const dialog = openDialog(item.name, body);
    if (item.preview) {
      const host = h('div', { class: 'cl-live-preview' });
      if (item.category === 'habitats') {
        const baseline = h('figure', { class: 'cl-camera-baseline', hidden: true },
          h('figcaption', null, 'Before · recorded gameplay view'),
          h('img', { src: '/api/habitat-camera-baseline/' + encodeURIComponent(item.id), alt: 'Original gameplay-camera composition' }));
        const caption = h('figcaption', { hidden: true }, 'Selected layout · live gameplay view');
        const current = h('figure', null, caption, host);
        const pair = h('div', { class: 'cl-camera-pair' }, baseline, current);
        const toggle = button('Compare gameplay camera', () => {
          cameraComparison = !cameraComparison;
          baseline.hidden = !cameraComparison;
          caption.hidden = !cameraComparison;
          pair.classList.toggle('comparing', cameraComparison);
          toggle.textContent = cameraComparison ? 'Return to interactive preview' : 'Compare gameplay camera';
          toggle.setAttribute('aria-pressed', String(cameraComparison));
          if (selectedPreview) dialogPreview?.show([{ ...selectedPreview, cameraStudy: cameraComparison }], 'metric')
            .catch(() => previewArea.append(h('p', { class: 'cl-error-inline' }, 'Camera comparison could not be loaded.')));
        }, { kind: 'chip' });
        toggle.setAttribute('aria-pressed', 'false');
        previewArea.append(toggle, pair);
      } else previewArea.append(host);
      if (item.tags.includes('source') || item.facts?.kind === 'source') previewArea.prepend(h('p', { class: 'cl-source-warning' }, 'Original source geometry is loaded only after an explicit request. Large files can take time and memory.'));
      dialogPreview = createCollectionPreview(host, content);
      dialogPreview.show([item.preview], 'metric').catch((error) => { previewArea.append(h('p', { class: 'cl-error-inline' }, `Preview error: ${text(error)}`)); });
    } else previewArea.append(h('div', { class: 'cl-unavailable' }, h('span', null, item.status === 'Missing' ? '!' : '◌'), h('strong', null, item.status === 'Missing' ? 'Required asset unavailable' : 'No standalone preview registered'), h('p', null, item.limitations?.join(' ') || item.runtime)));
    dialog.querySelector<HTMLButtonElement>('.cl-dialog-head button')?.focus();
  }
  function rarityBadge(rarity: string) { return h('span', { class: 'cl-rarity', style: { color: rarityColor(rarity) } }, h('i'), rarity); }
  function rarityColor(rarity: string) {
    const colorKey = ctx.store.content.economy.rarities[rarity]?.color;
    return colorKey ? ctx.store.content.palette.colors[colorKey]?.hex ?? FALLBACK_RARITY_COLORS[normalized(rarity)] ?? 'var(--muted)' : FALLBACK_RARITY_COLORS[normalized(rarity)] ?? 'var(--muted)';
  }
  async function copyBrief(item: CollectionItem) {
    try { await navigator.clipboard.writeText(assetBrief(item)); toast('Asset brief copied.', 'ok'); }
    catch { toast('Clipboard access is unavailable in this context.', 'error'); }
  }
  function compare() {
    const items = catalog.items.filter((item) => selectedCompare.has(item.key));
    if (!items.length) { toast('Select one to four entries to compare.', 'info'); return; }
    const body = h('div', { class: 'cl-compare-dialog-body' });
    const controls = h('div', { class: 'cl-compare-controls', role: 'group', 'aria-label': 'Comparison scale' }, h('span', null, 'Scale'),
      button('Normalized', () => setMode('normalized'), { kind: 'chip', active: compareMode === 'normalized' }), button('Metric · metres', () => setMode('metric'), { kind: 'chip', active: compareMode === 'metric' }));
    const host = h('div', { class: 'cl-compare-stage' });
    const itemList = h('div', { class: 'cl-compare-list' }, ...items.map((item) => h('article', null, h('h3', null, item.name), h('div', { class: 'cl-card-tags' }, h('span', { class: `cl-status-chip ${statusClass(item.status)}` }, item.status), item.rarity ? rarityBadge(item.rarity) : h('span', { class: 'cl-unassigned' }, rarityDisplay(item.rarity))), h('p', null, item.runtime), button('Copy brief', () => copyBrief(item), { kind: 'ghost' }))));
    body.append(controls, host, itemList);
    const dialog = openDialog('Compare inventory entries', body, 'cl-compare-dialog');
    dialogPreview = createCollectionPreview(host, content);
    const setMode = (mode: 'normalized' | 'metric') => {
      compareMode = mode;
      controls.querySelectorAll('button').forEach((control, i) => control.classList.toggle('active', i === (mode === 'normalized' ? 0 : 1)));
      dialogPreview?.show(items.flatMap((item) => item.preview ? [item.preview] : []), mode).catch(() => toast('One or more previews could not be loaded.', 'warn'));
      if (items.some((item) => !item.preview)) host.dataset.missingCount = String(items.filter((item) => !item.preview).length);
    };
    setMode(compareMode);
    dialog.querySelector<HTMLButtonElement>('.cl-dialog-head button')?.focus();
  }

  toolbar.append(filtersPanel);
  const categoryArea = h('section', { class: 'cl-category-area' }, h('div', { class: 'cl-section-heading' }, h('span', { class: 'cl-eyebrow' }, 'BROWSE BY REGISTRY'), h('span', null, 'Category totals reflect records, not artwork coverage.')), categoryTabs);
  gridHost.append(countLine, cardGrid, pager);
  root.append(header, overview, h('details', { class: 'cl-coverage-disclosure' }, h('summary', null, h('span', { class: 'cl-eyebrow' }, 'COVERAGE & TARGETS'), h('small', null, 'Expand authored coverage, target counts, and production notes')), coverage), categoryArea, toolbar, h('div', { class: 'cl-results-heading' }, h('div', null, h('span', { class: 'cl-eyebrow' }, 'INVENTORY'), h('h2', null, 'Browse entries')), h('div', { class: 'cl-results-actions' }, button('Compare selected', compare, { kind: 'primary' }), button('Production gaps · JSON', () => { const missing = catalog.items.filter(isProductionGap); downloadFile('collection-production-gaps.json', JSON.stringify(missing, null, 2), 'application/json'); }, { kind: 'ghost' }), button('Production gaps · Markdown', () => { const missing = catalog.items.filter(isProductionGap); downloadFile('collection-production-gaps.md', markdownExport(missing, catalog.coverage), 'text/markdown'); }, { kind: 'ghost' }))), rootStatus, gridHost);
  renderFilters(); renderCategoryTabs(); renderResults();
  let inventory: SourceAssetRecord[] = [];
  let inventoryComplete = false;
  let treePrep: TreePrepFacts = {};
  const refreshCatalog = () => {
    if (destroyed) return;
    catalog = buildCatalog(ctx.store.content, sourceInventoryFrom(inventory), inventoryComplete, treePrep, scenes);
    renderFilters(); renderCategoryTabs(); renderResults();
  };
  let sceneRefresh = 0;
  const refreshScenes = async () => {
    const request = ++sceneRefresh;
    const result = await loadHabitatScenes(ctx.store.content.scene);
    if (destroyed || request !== sceneRefresh) return;
    scenes = result.scenes;
    if (result.issues.length) {
      rootStatus.textContent = 'Scene loading issues: ' + result.issues.join(' · ');
      rootStatus.classList.add('warning');
    }
    refreshCatalog();
  };
  ctx.watch((event) => { if (event.type === 'change') void refreshScenes(); });
  const sceneChanged = (event: { key: string; channel: string }) => {
    if (event.key === 'scene' && event.channel === 'working') void refreshScenes();
  };
  import.meta.hot?.on('pb:content-changed', sceneChanged);
  ctx.own(() => import.meta.hot?.off('pb:content-changed', sceneChanged));
  void refreshScenes();
  loadSourceInventory().then(async (records: SourceAssetRecord[]) => {
    if (destroyed) return;
    rootStatus.textContent = 'Loading tree prep metadata…';
    rootStatus.classList.remove('warning');
    treePrep = await loadTreePrep(records);
    if (destroyed) return;
    rootStatus.textContent = '';
    inventory = records;
    inventoryComplete = true;
    refreshCatalog();
  }).catch((error: unknown) => {
    if (destroyed) return;
    inventoryError = error instanceof Error ? error.message : String(error);
    rootStatus.textContent = `Source model metadata unavailable; registry and content entries remain browseable. ${inventoryError}`;
    rootStatus.classList.add('warning');
    renderResults();
  });
  return root;
}


