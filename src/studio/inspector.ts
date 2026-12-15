/**
 * Schema-driven inspector: renders an editing form for any part of any content section straight from the
 * canonical zod schemas (src/core/schema.ts), so every field the runtime reads is editable in the Studio
 * with the same constraints (ranges, enums, required keys) the validator enforces.
 */
import type { Content, SectionKey } from '../core/schema.ts';
import { SECTION_SCHEMAS } from '../core/schema.ts';
import { toFileJSON } from '../core/content.ts';
import { getPath, type Path, type Store } from './store.ts';
import { h, numberField, selectField, checkbox, textField, toast, button, ask } from './ui.ts';

// zod 4 internals (stable shape: _zod.def.type + container fields; verified against zod ^4.6)
type ZS = { _zod: { def: Record<string, unknown> & { type: string } }; description?: string; minValue?: number | null; maxValue?: number | null; options?: unknown[] };

interface Unwrapped {
  s: ZS;
  optional: boolean;
  dflt?: unknown;
  description?: string;
}

function unwrap(schema: unknown): Unwrapped {
  let s = schema as ZS;
  let optional = false;
  let dflt: unknown;
  let description = s.description;
  for (let guard = 0; guard < 20; guard++) {
    const d = s._zod.def;
    description ??= s.description;
    if (d.type === 'optional' || d.type === 'nullable') {
      optional = true;
      s = d.innerType as ZS;
    } else if (d.type === 'default' || d.type === 'prefault') {
      dflt = typeof d.defaultValue === 'function' ? (d.defaultValue as () => unknown)() : d.defaultValue;
      s = d.innerType as ZS;
    } else if (d.type === 'lazy') s = (d.getter as () => ZS)();
    else if (d.type === 'pipe') s = d.in as ZS;
    else if (d.type === 'readonly' || d.type === 'catch') s = d.innerType as ZS;
    else break;
  }
  description ??= s.description;
  return { s, optional, dflt, description };
}

/** Resolve the schema at a path inside a section (records/arrays/objects). */
export function schemaAt(key: SectionKey, path: Path): unknown {
  let s: unknown = SECTION_SCHEMAS[key];
  for (const p of path) {
    const u = unwrap(s).s;
    const d = u._zod.def;
    if (d.type === 'object') s = (d.shape as Record<string, unknown>)[p as string];
    else if (d.type === 'record') s = d.valueType;
    else if (d.type === 'array') s = d.element;
    else if (d.type === 'tuple') s = (d.items as unknown[])[p as number];
    else return undefined;
    if (!s) return undefined;
  }
  return s;
}

export interface InspectorOptions {
  store: Store;
  key: SectionKey;
  /** case-insensitive filter on field paths */
  filter?: string;
  /** open nested groups up to this depth */
  openDepth?: number;
}

const LONG_TEXT = /^(notes|description|concept|summary|role|note|epithet)$/;
const COLORISH = /(^|[A-Z_])(color|colors|tint|sky|ground|top|bottom|shallow|deep|foam|emissive|sheenColor)$/i;
const READONLY = new Set(['status', 'approvedAt', 'approvalNote']);

/** Render an inspector for `path` inside section `key`. */
export function inspector(opts: InspectorOptions, path: Path = [], label?: string): HTMLElement {
  const root = h('div', { class: 'inspector' });
  const schema = path.length ? schemaAt(opts.key, path) : SECTION_SCHEMAS[opts.key];
  const value = getPath(opts.store.content[opts.key], path);
  const node = render(opts, schema, value, path, label ?? (path.length ? String(path[path.length - 1]) : opts.key), 0);
  if (node) root.append(node);
  else root.append(h('p', { class: 'muted' }, opts.filter ? 'No fields match the filter.' : 'Nothing to edit.'));
  return root;
}

/**
 * Value edits keep the form as is (so focus and slider drags survive); structural edits (add/remove/
 * reorder) use origin 'inspector-structure' so every open inspector re-renders.
 */
function commit(opts: InspectorOptions, path: Path, value: unknown, final = true, structural = false): void {
  const origin = structural ? 'inspector-structure' : final ? 'inspector-final' : 'inspector';
  const r = opts.store.set(opts.key, path, value, { origin, coalesce: structural ? undefined : `${opts.key}:${path.join('.')}` });
  if (!r.ok) toast(`Rejected: ${r.error.split('\n')[0]}`, 'error', 5000);
}

function matches(opts: InspectorOptions, path: Path): boolean {
  return !opts.filter || path.join('.').toLowerCase().includes(opts.filter.toLowerCase());
}

function field(label: string, desc: string | undefined, control: HTMLElement, extra?: HTMLElement | null): HTMLElement {
  return h('div', { class: 'field', title: desc ?? '' }, h('span', { class: 'flabel' }, label, desc ? h('i', { class: 'hint' }, ' ⓘ') : null), h('span', { class: 'fctl' }, control, extra ?? null));
}

function render(opts: InspectorOptions, schema: unknown, value: unknown, path: Path, label: string, depth: number): HTMLElement | null {
  if (!schema) return null;
  const u = unwrap(schema);
  const d = u.s._zod.def;
  const t = d.type;
  const desc = u.description;

  if (value === undefined && (u.optional || u.dflt !== undefined)) {
    if (!matches(opts, path)) return null;
    return field(label, desc, button('+ add', () => commit(opts, path, structuredClone(u.dflt ?? defaultFor(u.s)), true, true), { kind: 'chip', title: 'Add this optional field' }));
  }

  switch (t) {
    case 'object': {
      const shape = d.shape as Record<string, unknown>;
      const kids: HTMLElement[] = [];
      for (const [k, child] of Object.entries(shape)) {
        if (k === '$schema') continue;
        const v = (value as Record<string, unknown> | undefined)?.[k];
        if (READONLY.has(k) && path[path.length - 1] === 'meta') {
          if (v !== undefined && matches(opts, [...path, k])) kids.push(field(k, 'Set only by the human approval workflow (Review panel)', h('span', { class: `badge status-${v}` }, String(v))));
          continue;
        }
        const n = render(opts, child, v, [...path, k], k, depth + 1);
        if (n) kids.push(n);
      }
      if (!kids.length) return null;
      if (depth === 0) return h('div', { class: 'group root' }, kids);
      return h('details', { class: 'group', open: depth <= (opts.openDepth ?? 1) || !!opts.filter }, h('summary', { title: desc ?? '' }, label, optionalRemove(opts, u, path)), kids);
    }
    case 'record': {
      const rec = (value ?? {}) as Record<string, unknown>;
      const kids: HTMLElement[] = [];
      for (const [k, v] of Object.entries(rec)) {
        const n = render(opts, d.valueType, v, [...path, k], k, depth + 1);
        if (!n) continue;
        kids.push(h('div', { class: 'rec-entry' }, n, h('span', { class: 'rec-tools' }, button('⧉', () => duplicateEntry(opts, path, k), { kind: 'chip', title: `Duplicate ${k}` }), button('✕', () => removeEntry(opts, path, k), { kind: 'chip', title: `Remove ${k}` }))));
      }
      if (!kids.length && opts.filter && !matches(opts, path)) return null;
      return h(
        'details',
        { class: 'group', open: depth <= (opts.openDepth ?? 1) || !!opts.filter },
        h('summary', { title: desc ?? '' }, label, h('small', { class: 'muted' }, ` ${Object.keys(rec).length}`)),
        kids,
        button('+ entry', () => addEntry(opts, path, d.valueType, rec), { kind: 'chip' }),
      );
    }
    case 'array': {
      const arr = (Array.isArray(value) ? value : []) as unknown[];
      const el = unwrap(d.element).s._zod.def.type;
      if (el === 'number' || el === 'string' || el === 'enum') {
        if (!matches(opts, path)) return null;
        if (el === 'number' && arr.length <= 4) return field(label, desc, inlineNumbers(opts, path, arr as number[]));
        const inp = textField(arr.join(', '), (s) => commit(opts, path, s.split(',').map((x) => x.trim()).filter(Boolean).map((x) => (el === 'number' ? parseFloat(x) : x))));
        return field(label, desc, inp);
      }
      if (el === 'object' || el === 'tuple' || el === 'array') {
        const kids = arr
          .map((v, i) => {
            const n = render(opts, d.element, v, [...path, i], itemLabel(v, i), depth + 1);
            return n ? h('div', { class: 'rec-entry' }, n, h('span', { class: 'rec-tools' }, button('↑', () => moveItem(opts, path, i, -1), { kind: 'chip', title: 'Move up' }), button('⧉', () => commit(opts, path, [...arr.slice(0, i + 1), structuredClone(v), ...arr.slice(i + 1)], true, true), { kind: 'chip', title: 'Duplicate' }), button('✕', () => commit(opts, path, arr.filter((_, j) => j !== i), true, true), { kind: 'chip', title: 'Remove' }))) : null;
          })
          .filter(Boolean) as HTMLElement[];
        if (!kids.length && opts.filter && !matches(opts, path)) return null;
        return h('details', { class: 'group', open: depth <= (opts.openDepth ?? 1) || !!opts.filter }, h('summary', { title: desc ?? '' }, label, h('small', { class: 'muted' }, ` ${arr.length}`)), kids, button('+ item', () => commit(opts, path, [...arr, structuredClone(arr[arr.length - 1] ?? defaultFor(unwrap(d.element).s))], true, true), { kind: 'chip' }));
      }
      return jsonField(opts, path, label, desc, value);
    }
    case 'tuple': {
      if (!matches(opts, path)) return null;
      return field(label, desc, inlineNumbers(opts, path, (value ?? []) as number[]));
    }
    case 'enum': {
      if (!matches(opts, path)) return null;
      const options = (u.s.options ?? Object.values(d.entries as Record<string, string>)) as string[];
      return field(label, desc, selectField(options, String(value ?? ''), (v) => commit(opts, path, v)));
    }
    case 'boolean':
      if (!matches(opts, path)) return null;
      return field(label, desc, checkbox(!!value, (v) => commit(opts, path, v)));
    case 'number': {
      if (!matches(opts, path)) return null;
      const min = u.s.minValue ?? undefined, max = u.s.maxValue ?? undefined;
      const isInt = (d.checks as unknown[] | undefined)?.some((c) => (c as { _zod?: { def?: { format?: string } } })._zod?.def?.format === 'safeint') ?? false;
      const fin = (x: number | null | undefined) => (x !== null && x !== undefined && Number.isFinite(x) ? x : undefined);
      return field(label, desc, numberField({ value: Number(value ?? 0), min: fin(min), max: fin(max), int: isInt, onInput: (v, final) => commit(opts, path, v, final) }));
    }
    case 'string': {
      if (!matches(opts, path)) return null;
      return field(label, desc, stringControl(opts, path, label, String(value ?? ''), desc));
    }
    case 'literal':
      if (!matches(opts, path)) return null;
      return field(label, desc, h('code', null, JSON.stringify(value)));
    default:
      return jsonField(opts, path, label, desc, value);
  }
}

function optionalRemove(opts: InspectorOptions, u: Unwrapped, path: Path): HTMLElement | null {
  if (!u.optional) return null;
  return h('button', { class: 'btn chip inline', title: 'Remove this optional group', onclick: (e: MouseEvent) => { e.preventDefault(); commit(opts, path, undefined, true, true); } }, '✕');
}

function itemLabel(v: unknown, i: number): string {
  const o = v as Record<string, unknown> | undefined;
  const name = o && typeof o === 'object' ? (o.label ?? o.id ?? o.do ?? o.hour ?? o.kind ?? o.object) : undefined;
  return name !== undefined ? `${i} · ${String(name)}` : `#${i}`;
}

function inlineNumbers(opts: InspectorOptions, path: Path, arr: number[]): HTMLElement {
  return h(
    'div',
    { class: 'vec' },
    arr.map((v, i) => {
      const inp = h('input', { type: 'number', class: 'num', value: String(v), step: 'any' }) as HTMLInputElement;
      inp.addEventListener('change', () => {
        const next = [...arr];
        next[i] = parseFloat(inp.value);
        commit(opts, path, next);
      });
      return inp;
    }),
  );
}

function stringControl(opts: InspectorOptions, path: Path, label: string, value: string, desc?: string): HTMLElement {
  const c = opts.store.content;
  const palette = c.palette.colors;
  const isColor = value.startsWith('#') || !!palette[value] || COLORISH.test(label) || /palette key/i.test(desc ?? '');
  if (label === 'material' || label === 'extends' || (c.materials.materials[value] && label !== 'id')) {
    return selectField(Object.keys(c.materials.materials).sort(), value, (v) => commit(opts, path, v));
  }
  if (label === 'object' && c.objects.objects) return selectField(Object.keys(c.objects.objects).sort(), value, (v) => commit(opts, path, v));
  if (label === 'clip') return selectField(Object.keys(c.animation.clips).sort(), value, (v) => commit(opts, path, v));
  if (label === 'type' && path[0] === 'tiles' && opts.key === 'scene') return selectField(Object.keys(c.tiles.types), value, (v) => commit(opts, path, v));
  if (isColor) return colorRef(opts, path, value);
  if (LONG_TEXT.test(label)) return textField(value, (v) => commit(opts, path, v), { multiline: true });
  return textField(value, (v) => commit(opts, path, v));
}

/** Palette reference picker: swatch + palette key select; picking a custom colour stores a literal hex. */
export function colorRef(opts: InspectorOptions, path: Path, value: string): HTMLElement {
  const pal = opts.store.content.palette;
  const hex = value.startsWith('#') ? value : (pal.colors[value]?.hex ?? '#ff00ff');
  const swatch = h('input', { type: 'color', value: hex.slice(0, 7), title: 'Custom colour (stores a literal hex: prefer palette keys)' }) as HTMLInputElement;
  swatch.addEventListener('change', () => commit(opts, path, swatch.value.toUpperCase()));
  // A scene has ~130 palette keys and hundreds of colour fields: only the current value is a real option
  // until the dropdown is first used, which keeps big inspectors (time keys, materials) light.
  const sel = h('select', { title: pal.colors[value]?.role ?? '' }, h('option', { value, selected: true }, value)) as HTMLSelectElement;
  let filled = false;
  const fill = () => {
    if (filled) return;
    filled = true;
    const groups: Record<string, string[]> = {};
    for (const [k, c] of Object.entries(opts.store.content.palette.colors)) (groups[c.group] ??= []).push(k);
    sel.replaceChildren();
    if (!opts.store.content.palette.colors[value]) sel.append(h('option', { value, selected: true }, `${value} (literal)`));
    for (const [g, keys] of Object.entries(groups)) sel.append(h('optgroup', { label: opts.store.content.palette.groups[g] ?? g }, keys.map((k) => h('option', { value: k, selected: k === value }, k))));
  };
  sel.addEventListener('pointerdown', fill);
  sel.addEventListener('focus', fill);
  sel.addEventListener('change', () => commit(opts, path, sel.value));
  return h('div', { class: 'colorref' }, swatch, sel);
}

function jsonField(opts: InspectorOptions, path: Path, label: string, desc: string | undefined, value: unknown): HTMLElement | null {
  if (!matches(opts, path)) return null;
  // canonical compact JSON (same formatter as the files): short arrays such as keyframes stay on one line
  const text = toFileJSON(value ?? null).trimEnd();
  const ta = h('textarea', { class: 'json', rows: Math.min(10, text.split('\n').length), spellcheck: 'false' }) as HTMLTextAreaElement;
  ta.value = text;
  ta.addEventListener('change', () => {
    try {
      commit(opts, path, JSON.parse(ta.value));
    } catch (e) {
      toast(`JSON: ${(e as Error).message}`, 'error');
    }
  });
  return field(label, desc ?? 'Edited as JSON (validated against the schema on apply)', ta);
}

async function addEntry(opts: InspectorOptions, path: Path, valueType: unknown, rec: Record<string, unknown>): Promise<void> {
  const k = await ask('New entry key', { placeholder: 'lowercase_id' });
  if (!k) return;
  if (rec[k]) return void toast(`"${k}" already exists`, 'warn');
  const first = Object.values(rec)[0];
  commit(opts, [...path, k], structuredClone(first ?? defaultFor(unwrap(valueType).s)), true, true);
}

async function duplicateEntry(opts: InspectorOptions, path: Path, k: string): Promise<void> {
  const rec = getPath(opts.store.content[opts.key], path) as Record<string, unknown>;
  const nk = await ask(`Duplicate "${k}" as`, { value: `${k}_copy` });
  if (!nk || rec[nk]) return;
  commit(opts, [...path, nk], structuredClone(rec[k]), true, true);
}

function removeEntry(opts: InspectorOptions, path: Path, k: string): void {
  commit(opts, [...path, k], undefined, true, true);
}

function moveItem(opts: InspectorOptions, path: Path, i: number, dir: number): void {
  const arr = [...((getPath(opts.store.content[opts.key], path) as unknown[]) ?? [])];
  const j = i + dir;
  if (j < 0 || j >= arr.length) return;
  [arr[i], arr[j]] = [arr[j], arr[i]];
  commit(opts, path, arr, true, true);
}

function defaultFor(s: ZS): unknown {
  const d = s._zod.def;
  switch (d.type) {
    case 'number':
      return Math.max(0, s.minValue ?? 0);
    case 'string':
      return '';
    case 'boolean':
      return false;
    case 'array':
      return [];
    case 'tuple':
      return (d.items as unknown[]).map((x) => defaultFor(unwrap(x).s));
    case 'record':
      return {};
    case 'enum':
      return (s.options as string[])[0];
    case 'object': {
      const o: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(d.shape as Record<string, unknown>)) {
        const u = unwrap(v);
        if (u.optional) continue;
        o[k] = u.dflt !== undefined ? structuredClone(u.dflt) : defaultFor(u.s);
      }
      return o;
    }
    default:
      return null;
  }
}

/** Convenience: an inspector card with a filter box for a whole section or a sub-path. */
export function inspectorCard(store: Store, key: SectionKey, path: Path = [], title?: string): HTMLElement {
  let filter = '';
  const body = h('div');
  const draw = () => body.replaceChildren(inspector({ store, key, filter, openDepth: path.length ? 2 : 1 }, path));
  const search = h('input', { type: 'search', class: 'filter', placeholder: 'Filter fields…', oninput: () => { filter = search.value; draw(); } }) as HTMLInputElement;
  draw();
  const off = store.on((e) => {
    if (!body.isConnected) return off();
    if (e.type === 'change' && e.key === key && e.origin !== 'inspector' && e.origin !== 'inspector-final') draw();
  });
  return h('section', { class: 'card' }, h('h3', null, title ?? `${key}${path.length ? ' · ' + path.join('.') : ''}`), search, body);
}

export type { Content };
