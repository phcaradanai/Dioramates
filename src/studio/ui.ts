/** Tiny DOM toolkit for the Studio: no framework, just typed element builders and form controls. */

export type Child = Node | string | number | null | undefined | false | Child[];
type Props = Record<string, unknown> | null | undefined;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Props, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = String(v);
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
      else if (k === 'value' || k === 'checked' || k === 'selected' || k === 'disabled' || k === 'indeterminate') (el as unknown as Record<string, unknown>)[k] = v;
      else if (k === 'html') el.innerHTML = String(v);
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  append(el, children);
  return el;
}

export function append(el: Element, children: Child[]): void {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.append(c instanceof Node ? c : String(c));
  }
}

export function clear(el: Element, ...children: Child[]): Element {
  el.replaceChildren();
  append(el, children);
  return el;
}

export function button(label: Child, onClick: (e: MouseEvent) => void, opts: { kind?: 'primary' | 'ghost' | 'danger' | 'chip'; title?: string; active?: boolean; disabled?: boolean } = {}): HTMLButtonElement {
  return h('button', { class: `btn ${opts.kind ?? ''} ${opts.active ? 'active' : ''}`, title: opts.title, disabled: opts.disabled, onclick: onClick }, label);
}

export function card(title: Child, ...children: Child[]): HTMLElement {
  return h('section', { class: 'card' }, title ? h('h3', null, title) : null, ...children);
}

export function row(label: Child, ...children: Child[]): HTMLElement {
  return h('div', { class: 'row' }, h('label', null, label), h('div', { class: 'ctl' }, ...children));
}

/** Slider + number box. onInput fires continuously; `final` is true on release / enter. */
export function numberField(opts: { value: number; min?: number; max?: number; step?: number; int?: boolean; onInput: (v: number, final: boolean) => void }): HTMLElement {
  const { min, max } = opts;
  const step = opts.step ?? (opts.int ? 1 : guessStep(opts.value, min, max));
  const box = h('input', { type: 'number', class: 'num', value: String(round(opts.value, step)), step: String(step), min: min !== undefined ? String(min) : undefined, max: max !== undefined ? String(max) : undefined }) as HTMLInputElement;
  const fire = (v: number, final: boolean) => {
    if (!Number.isFinite(v)) return;
    if (opts.int) v = Math.round(v);
    if (min !== undefined) v = Math.max(min, v);
    if (max !== undefined) v = Math.min(max, v);
    opts.onInput(v, final);
  };
  box.addEventListener('change', () => fire(parseFloat(box.value), true));
  if (min === undefined || max === undefined) return h('div', { class: 'numfield' }, box);
  const slider = h('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(opts.value) }) as HTMLInputElement;
  slider.addEventListener('input', () => {
    box.value = slider.value;
    fire(parseFloat(slider.value), false);
  });
  slider.addEventListener('change', () => fire(parseFloat(slider.value), true));
  box.addEventListener('change', () => (slider.value = box.value));
  return h('div', { class: 'numfield' }, slider, box);
}

function guessStep(v: number, min?: number, max?: number): number {
  const span = min !== undefined && max !== undefined ? max - min : Math.max(1, Math.abs(v) * 2);
  if (span <= 2) return 0.005;
  if (span <= 20) return 0.01;
  if (span <= 200) return 0.1;
  return 1;
}

function round(v: number, step: number): number {
  const d = Math.max(0, Math.ceil(-Math.log10(step)));
  return +v.toFixed(Math.min(6, d + 1));
}

export function selectField(options: (string | [string, string])[], value: string, onChange: (v: string) => void, opts: { groups?: Record<string, (string | [string, string])[]> } = {}): HTMLSelectElement {
  const sel = h('select', { onchange: () => onChange(sel.value) }) as HTMLSelectElement;
  const add = (parent: HTMLElement, o: string | [string, string]) => {
    const [v, l] = Array.isArray(o) ? o : [o, o];
    parent.append(h('option', { value: v, selected: v === value }, l));
  };
  options.forEach((o) => add(sel, o));
  for (const [g, list] of Object.entries(opts.groups ?? {})) {
    const og = h('optgroup', { label: g });
    list.forEach((o) => add(og, o));
    sel.append(og);
  }
  if (value && ![...sel.options].some((o) => o.value === value)) sel.prepend(h('option', { value, selected: true }, `${value} (unknown)`));
  return sel;
}

export function checkbox(value: boolean, onChange: (v: boolean) => void, label?: string): HTMLElement {
  const cb = h('input', { type: 'checkbox', checked: value, onchange: () => onChange(cb.checked) }) as HTMLInputElement;
  return label ? h('label', { class: 'check' }, cb, label) : cb;
}

export function textField(value: string, onChange: (v: string) => void, opts: { multiline?: boolean; placeholder?: string } = {}): HTMLElement {
  if (opts.multiline) {
    const ta = h('textarea', { rows: 3, placeholder: opts.placeholder, onchange: () => onChange(ta.value) }) as HTMLTextAreaElement;
    ta.value = value;
    return ta;
  }
  const inp = h('input', { type: 'text', value, placeholder: opts.placeholder, onchange: () => onChange(inp.value) }) as HTMLInputElement;
  return inp;
}

let toastHost: HTMLElement | null = null;
export function toast(message: string, kind: 'info' | 'ok' | 'warn' | 'error' = 'info', ms = 3200): void {
  toastHost ??= document.body.appendChild(h('div', { class: 'toasts' }));
  const t = h('div', { class: `toast ${kind}` }, message);
  toastHost.append(t);
  setTimeout(() => t.classList.add('out'), ms);
  setTimeout(() => t.remove(), ms + 400);
}

/** Modal prompt that returns null on cancel. */
export function ask(title: string, opts: { placeholder?: string; value?: string; confirm?: string; multiline?: boolean; danger?: boolean } = {}): Promise<string | null> {
  return new Promise((resolve) => {
    const input = (opts.multiline ? h('textarea', { rows: 4, placeholder: opts.placeholder }) : h('input', { type: 'text', placeholder: opts.placeholder })) as HTMLInputElement;
    input.value = opts.value ?? '';
    const close = (v: string | null) => {
      back.remove();
      resolve(v);
    };
    const back = h(
      'div',
      { class: 'modal-back', onclick: (e: MouseEvent) => e.target === back && close(null) },
      h('div', { class: 'modal' }, h('h3', null, title), input, h('div', { class: 'modal-actions' }, button('Cancel', () => close(null), { kind: 'ghost' }), button(opts.confirm ?? 'OK', () => close(input.value), { kind: opts.danger ? 'danger' : 'primary' }))),
    );
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !opts.multiline) close(input.value);
      if (e.key === 'Escape') close(null);
    });
    document.body.append(back);
    input.focus();
  });
}

export function fmt(n: number, d = 1): string {
  return Number.isFinite(n) ? n.toFixed(d) : '–';
}
