/**
 * Dioramates illustrated icon set (V02 Premium Cozy Toybox).
 *
 * One visual language for every player-facing icon: soft designer-toy shapes on a 32×32 grid, a gradient body lit from
 * the top-left, a warm cocoa outline, and one white specular highlight. Gradients live once in a hidden <defs> sprite
 * (ensureIconDefs) and are referenced by id, so a hundred icons cost one set of gradients. Icons are decorative
 * (aria-hidden); the control that holds one always carries its own accessible name. No emoji, no bitmap.
 */

const OUT = '#7a5140';
const SW = 'stroke="' + OUT + '" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"';
const HI = (d: string, o = 0.85): string => `<path d="${d}" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity="${o}"/>`;

/** Gradient stops per material name: [top-left, bottom-right]. */
const GRADIENTS: Record<string, [string, string]> = {
  peach: ['#ffe3c8', '#f5a679'],
  pink: ['#ffd9e5', '#ef93b0'],
  sage: ['#dff2c9', '#8fc874'],
  leaf: ['#c8ec9f', '#6fb35a'],
  blue: ['#dcf0fc', '#82bde6'],
  dew: ['#e4f7ff', '#5fb8e6'],
  lavender: ['#ece3fd', '#aa92e3'],
  honey: ['#fff0b8', '#f0b443'],
  cream: ['#fffdf6', '#f0dcc0'],
  cocoa: ['#c99b7a', '#8a5b43'],
  soil: ['#e2b48a', '#b27c55'],
  coral: ['#ffc9c0', '#ee7f78'],
  mint: ['#d8f6ea', '#7fcfb0'],
  night: ['#cfd3f7', '#7a7fcf'],
  glass: ['#ffffff', '#cfe9f7'],
};

let defsMounted = false;
/** Inject the shared gradient definitions once per document. Safe to call many times. */
export function ensureIconDefs(doc: Document = document): void {
  if (defsMounted || doc.getElementById('pb-icon-defs')) { defsMounted = true; return; }
  const ns = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(ns, 'svg');
  svg.id = 'pb-icon-defs';
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.style.position = 'absolute';
  svg.style.width = '0';
  svg.style.height = '0';
  svg.style.overflow = 'hidden';
  let html = '<defs>';
  for (const [name, [a, b]] of Object.entries(GRADIENTS)) {
    html += `<linearGradient id="pbg-${name}" x1="0.15" y1="0.05" x2="0.85" y2="0.95"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  }
  html += '<radialGradient id="pbg-glow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>';
  html += '</defs>';
  svg.innerHTML = html;
  doc.body.appendChild(svg);
  defsMounted = true;
}

const g = (name: keyof typeof GRADIENTS | string): string => `url(#pbg-${name})`;

/** The icon bodies (inner SVG markup on a 32×32 canvas). */
const ICONS: Record<string, string> = {
  // ── navigation
  home: `<path d="M5 15.5 16 6l11 9.5" fill="${g('coral')}" ${SW}/><path d="M7.5 14.5V26a1.5 1.5 0 0 0 1.5 1.5h14a1.5 1.5 0 0 0 1.5-1.5V14.5L16 7.3z" fill="${g('cream')}" ${SW}/><path d="M4.2 16.4 16 6.2l11.8 10.2" fill="none" stroke="${OUT}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M4.2 16.4 16 6.2l11.8 10.2" fill="none" stroke="#f39aa6" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/><rect x="13.2" y="19" width="5.6" height="8.5" rx="2.8" fill="${g('cocoa')}" ${SW}/><circle cx="21.2" cy="18.2" r="1.9" fill="${g('honey')}" ${SW}/>${HI('M10 16.5v4', 0.7)}`,
  eggs: `<ellipse cx="16" cy="25.5" rx="10" ry="3.4" fill="${g('soil')}" ${SW}/><path d="M16 4.5c-5 0-8.6 7.6-8.6 12.8 0 5.2 3.8 8.4 8.6 8.4s8.6-3.2 8.6-8.4C24.6 12.1 21 4.5 16 4.5z" fill="${g('cream')}" ${SW}/><circle cx="13" cy="12.5" r="1.5" fill="#f2a47a"/><circle cx="19" cy="16" r="1.3" fill="#f2a47a"/><circle cx="14.2" cy="19.4" r="1.1" fill="#ef93b0"/>${HI('M11.3 11.2c.7-2.2 1.8-3.7 3.2-4.4')}`,
  wishes: `<rect x="8" y="22" width="16" height="6.5" rx="2.5" fill="${g('pink')}" ${SW}/><circle cx="16" cy="13" r="9" fill="${g('glass')}" ${SW}/><path d="M16 8.5c-2.5 0-4.3 3.6-4.3 6.2s1.9 4 4.3 4 4.3-1.4 4.3-4-1.8-6.2-4.3-6.2z" fill="${g('peach')}" stroke="${OUT}" stroke-width="1.2"/><circle cx="16" cy="25.2" r="1.6" fill="${g('honey')}" stroke="${OUT}" stroke-width="1"/>${HI('M10.4 10.6c.9-2 2.5-3.3 4.4-3.8')}<path d="M25.5 5.2l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8z" fill="${g('honey')}" stroke="${OUT}" stroke-width=".9"/>`,
  collection: `<rect x="4.5" y="8" width="15" height="19" rx="4" fill="${g('lavender')}" ${SW} transform="rotate(-9 12 17.5)"/><rect x="11" y="6" width="16" height="20" rx="4.5" fill="${g('cream')}" ${SW}/><path d="M13.5 20.5c0-3.9 2.6-6.6 5.5-6.6s5.5 2.7 5.5 6.6c0 1.8-2.4 2.6-5.5 2.6s-5.5-.8-5.5-2.6z" fill="${g('peach')}" stroke="${OUT}" stroke-width="1.3"/><path d="M19 13.9c.2-2 1.2-3.2 2.8-3.7" fill="none" stroke="#6fb35a" stroke-width="1.6" stroke-linecap="round"/><circle cx="17.2" cy="18.4" r=".95" fill="${OUT}"/><circle cx="20.8" cy="18.4" r=".95" fill="${OUT}"/><path d="M18.3 20.4c.4.4 1 .4 1.4 0" fill="none" stroke="${OUT}" stroke-width=".9" stroke-linecap="round"/>${HI('M14 9.5h4.5', 0.8)}`,
  shop: `<rect x="6.5" y="14" width="19" height="13" rx="2" fill="${g('cream')}" ${SW}/><path d="M5 9.5h22l-1 5.2c-.4 1.6-2.8 1.6-3.3 0-.5 1.6-3 1.6-3.4 0-.5 1.6-3 1.6-3.4 0-.5 1.6-3 1.6-3.4 0-.5 1.6-2.9 1.6-3.3 0z" fill="${g('pink')}" ${SW}/><path d="M9.6 9.5 8.9 14.7M14.2 9.5l-.3 5.2M18.6 9.5l.3 5.2M23.2 9.5l.7 5.2" stroke="#fff" stroke-width="1.6" opacity=".9"/><path d="M6.5 9.5 9 5h14l2.5 4.5" fill="${g('honey')}" ${SW}/><rect x="13.5" y="19" width="5" height="8" rx="1.4" fill="${g('cocoa')}" stroke="${OUT}" stroke-width="1.2"/>`,
  habitat: `<path d="M16 9.5 27.5 15 16 20.5 4.5 15z" fill="${g('sage')}" ${SW}/><path d="M4.5 15v4.8L16 25.3v-4.8z" fill="${g('soil')}" ${SW}/><path d="M27.5 15v4.8L16 25.3v-4.8z" fill="#b27c55" ${SW}/><path d="M18.5 15.5v-3.6" stroke="${OUT}" stroke-width="1.6" stroke-linecap="round"/><circle cx="18.5" cy="9.8" r="4.4" fill="${g('pink')}" ${SW}/><circle cx="11" cy="15" r="2.2" fill="${g('leaf')}" stroke="${OUT}" stroke-width="1.1"/>${HI('M16.4 8.2c.5-.9 1.3-1.5 2.2-1.6', 0.9)}`,
  journal: `<path d="M4.5 8.5c3.8-1.2 7.6-.8 11.5 1.3v16.5c-3.9-2.1-7.7-2.5-11.5-1.3z" fill="${g('cream')}" ${SW}/><path d="M27.5 8.5c-3.8-1.2-7.6-.8-11.5 1.3v16.5c3.9-2.1 7.7-2.5 11.5-1.3z" fill="${g('cream')}" ${SW}/><path d="M7.5 13.5c2.3-.5 4.5-.2 6 .6M7.5 17c2.3-.5 4.5-.2 6 .6" stroke="#d8b99a" stroke-width="1.2" stroke-linecap="round"/><path d="M21.7 12.6c.9-1.3 3-1 3 .7 0 1.6-3 3.6-3 3.6s-3-2-3-3.6c0-1.7 2.1-2 3-.7z" fill="${g('coral')}" stroke="${OUT}" stroke-width="1.1"/><path d="M19.5 9.4v7.5l1.5-1.1 1.5 1.1V8.9" fill="${g('lavender')}" stroke="${OUT}" stroke-width="1.1" stroke-linejoin="round"/>`,
  settings: `<path d="M16 4.5l2.1 2.6 3.3-.6 1 3.2 3.2 1-.6 3.3 2.6 2.1-2.6 2.1.6 3.3-3.2 1-1 3.2-3.3-.6L16 27.5l-2.1-2.6-3.3.6-1-3.2-3.2-1 .6-3.3L4.5 16l2.6-2.1-.6-3.3 3.2-1 1-3.2 3.3.6z" fill="${g('blue')}" ${SW}/><circle cx="16" cy="16" r="4.4" fill="${g('cream')}" ${SW}/>${HI('M9.5 11.5c.6-1 1.4-1.8 2.4-2.4', 0.8)}`,
  // ── resources
  dew: `<path d="M16 3.5C12.8 8.6 8.3 13 8.3 18.5a7.7 7.7 0 0 0 15.4 0C23.7 13 19.2 8.6 16 3.5z" fill="${g('dew')}" ${SW}/>${HI('M12.4 16.2c.3-2.2 1.3-4 2.6-5.6', 0.95)}<circle cx="19.5" cy="21" r="1.2" fill="#fff" opacity=".8"/>`,
  stardust: `<path d="M16 3.8l3.3 7.4 8 .8-6 5.3 1.8 7.9L16 21l-7.1 4.2 1.8-7.9-6-5.3 8-.8z" fill="${g('lavender')}" ${SW}/>${HI('M12.3 12.5l1.4-3', 0.9)}<circle cx="25.5" cy="25" r="1.6" fill="${g('honey')}" stroke="${OUT}" stroke-width=".9"/>`,
  ticket: `<path d="M5 10.5a2 2 0 0 1 2-2h18a2 2 0 0 1 2 2v2.6a2.9 2.9 0 0 0 0 5.8v2.6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-2.6a2.9 2.9 0 0 0 0-5.8z" fill="${g('honey')}" ${SW}/><path d="M20 9.5v13" stroke="${OUT}" stroke-width="1.2" stroke-dasharray="1.6 1.6"/><path d="M12.6 12.5l1 2.2 2.4.2-1.8 1.6.6 2.3-2.2-1.3-2.1 1.3.5-2.3-1.8-1.6 2.4-.2z" fill="#fff" stroke="${OUT}" stroke-width=".9"/>`,
  heart: `<path d="M16 26.5S5 20 5 12.6C5 9 7.6 6.5 10.8 6.5c2.3 0 4.2 1.3 5.2 3.2 1-1.9 2.9-3.2 5.2-3.2 3.2 0 5.8 2.5 5.8 6.1C27 20 16 26.5 16 26.5z" fill="${g('coral')}" ${SW}/>${HI('M9 11.4c.4-1.5 1.5-2.4 2.9-2.6', 0.9)}`,
  heartEmpty: `<path d="M16 26.5S5 20 5 12.6C5 9 7.6 6.5 10.8 6.5c2.3 0 4.2 1.3 5.2 3.2 1-1.9 2.9-3.2 5.2-3.2 3.2 0 5.8 2.5 5.8 6.1C27 20 16 26.5 16 26.5z" fill="#f4e6dc" ${SW}/>`,
  star: `<path d="M16 4l3.4 7.5 8.1.8-6.1 5.4 1.8 8L16 21.5l-7.2 4.2 1.8-8-6.1-5.4 8.1-.8z" fill="${g('honey')}" ${SW}/>${HI('M12.6 12.6l1.3-2.8', 0.9)}`,
  starEmpty: `<path d="M16 4l3.4 7.5 8.1.8-6.1 5.4 1.8 8L16 21.5l-7.2 4.2 1.8-8-6.1-5.4 8.1-.8z" fill="#f1e5d8" ${SW}/>`,
  lock: `<path d="M10.5 14v-3a5.5 5.5 0 0 1 11 0v3" fill="none" stroke="${OUT}" stroke-width="2.4" stroke-linecap="round"/><rect x="7.5" y="13.5" width="17" height="13" rx="3.5" fill="${g('honey')}" ${SW}/><circle cx="16" cy="19" r="1.8" fill="${OUT}"/><path d="M16 20v3" stroke="${OUT}" stroke-width="1.6" stroke-linecap="round"/>`,
  sparkle: `<path d="M16 4c1 5.6 3.4 8.6 9 9.6-5.6 1-8 4-9 9.6-1-5.6-3.4-8.6-9-9.6 5.6-1 8-4 9-9.6z" fill="${g('honey')}" ${SW}/><path d="M25 21.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" fill="${g('pink')}" stroke="${OUT}" stroke-width=".9"/>`,
  camera: `<rect x="4.5" y="9.5" width="23" height="16" rx="4" fill="${g('pink')}" ${SW}/><path d="M11 9.5l1.6-3h6.8l1.6 3" fill="${g('cream')}" ${SW}/><circle cx="16" cy="17.5" r="5" fill="${g('glass')}" ${SW}/><circle cx="16" cy="17.5" r="2.2" fill="${g('blue')}"/><circle cx="23.5" cy="13" r="1.2" fill="#fff"/>`,
  party: `<path d="M6 27 11.5 9.5l11 11z" fill="${g('honey')}" ${SW}/><path d="M8.6 19.2l5.4 5.4M10.3 14l7.7 7.7" stroke="#ef93b0" stroke-width="1.8" stroke-linecap="round"/><circle cx="21" cy="7" r="1.8" fill="${g('pink')}" stroke="${OUT}" stroke-width="1"/><circle cx="26" cy="12.5" r="1.6" fill="${g('leaf')}" stroke="${OUT}" stroke-width="1"/><circle cx="17" cy="4.6" r="1.4" fill="${g('blue')}" stroke="${OUT}" stroke-width="1"/>`,
  egg: `<path d="M16 3.5c-5.2 0-9.2 8-9.2 13.5 0 5.6 4 9.5 9.2 9.5s9.2-3.9 9.2-9.5C25.2 11.5 21.2 3.5 16 3.5z" fill="${g('cream')}" ${SW}/><path d="M7.4 18.2c1.9-1.4 3.9-1.4 5.8 0s3.9 1.4 5.8 0 3.9-1.4 5.8 0" fill="none" stroke="#f2a47a" stroke-width="1.6" stroke-linecap="round"/><circle cx="13" cy="11.5" r="1.4" fill="#f2a47a"/><circle cx="19.2" cy="13.6" r="1.1" fill="#ef93b0"/>${HI('M10.6 10.6c.8-2.4 2-4 3.6-4.8')}`,
  capsule: `<path d="M6.5 16a9.5 9.5 0 0 1 19 0z" fill="${g('sage')}" ${SW}/><path d="M6.5 16a9.5 9.5 0 0 0 19 0z" fill="${g('cream')}" ${SW}/><rect x="6" y="15" width="20" height="2.2" rx="1.1" fill="#fff" stroke="${OUT}" stroke-width="1"/>${HI('M10 11.5c1.2-2.2 3.2-3.5 5.6-3.8')}`,
  styleCapsule: `<path d="M6.5 16a9.5 9.5 0 0 1 19 0z" fill="${g('pink')}" ${SW}/><path d="M6.5 16a9.5 9.5 0 0 0 19 0z" fill="${g('lavender')}" ${SW}/><rect x="6" y="15" width="20" height="2.2" rx="1.1" fill="#fff" stroke="${OUT}" stroke-width="1"/>${HI('M10 11.5c1.2-2.2 3.2-3.5 5.6-3.8')}`,
  bow: `<path d="M16 16c-3.4-4.6-9.5-6.4-10.4-3.4-.9 3.2 4.7 6.5 10.4 3.4zM16 16c3.4-4.6 9.5-6.4 10.4-3.4.9 3.2-4.7 6.5-10.4 3.4z" fill="${g('pink')}" ${SW}/><path d="M14 17.5l-3 8 2.6-1 1.6 2.2 1.3-8.6M18 17.5l3 8-2.6-1-1.6 2.2-1.3-8.6" fill="${g('lavender')}" ${SW}/><circle cx="16" cy="16" r="2.6" fill="${g('pink')}" ${SW}/>`,
  lamp: `<path d="M16 3.5v4" stroke="${OUT}" stroke-width="1.6" stroke-linecap="round"/><path d="M10.5 10.5 12.5 7.5h7l2 3z" fill="${g('cocoa')}" ${SW}/><rect x="11" y="10.5" width="10" height="10" rx="3" fill="${g('honey')}" ${SW}/><circle cx="16" cy="15.5" r="3" fill="url(#pbg-glow)"/><path d="M13 20.5h6l-1 3h-4z" fill="${g('cocoa')}" ${SW}/><path d="M16 23.5v4M12.5 27.5h7" stroke="${OUT}" stroke-width="1.6" stroke-linecap="round"/>`,
  flower: `<circle cx="16" cy="9.5" r="4" fill="${g('pink')}" ${SW}/><circle cx="10.5" cy="13.5" r="4" fill="${g('pink')}" ${SW}/><circle cx="21.5" cy="13.5" r="4" fill="${g('pink')}" ${SW}/><circle cx="12.5" cy="19.2" r="4" fill="${g('pink')}" ${SW}/><circle cx="19.5" cy="19.2" r="4" fill="${g('pink')}" ${SW}/><circle cx="16" cy="15" r="3.2" fill="${g('honey')}" ${SW}/>`,
  // ── camera controls
  zoomIn: `<circle cx="14" cy="14" r="8.5" fill="${g('glass')}" ${SW}/><path d="M20.3 20.3 26 26" stroke="${OUT}" stroke-width="3.4" stroke-linecap="round"/><path d="M20.3 20.3 26 26" stroke="#f0b443" stroke-width="1.6" stroke-linecap="round"/><path d="M14 10v8M10 14h8" stroke="${OUT}" stroke-width="2" stroke-linecap="round"/>`,
  zoomOut: `<circle cx="14" cy="14" r="8.5" fill="${g('glass')}" ${SW}/><path d="M20.3 20.3 26 26" stroke="${OUT}" stroke-width="3.4" stroke-linecap="round"/><path d="M20.3 20.3 26 26" stroke="#f0b443" stroke-width="1.6" stroke-linecap="round"/><path d="M10 14h8" stroke="${OUT}" stroke-width="2" stroke-linecap="round"/>`,
  fit: `<rect x="8" y="8" width="16" height="16" rx="3" fill="${g('sage')}" ${SW}/><path d="M4.5 10V6.5a2 2 0 0 1 2-2H10M22 4.5h3.5a2 2 0 0 1 2 2V10M27.5 22v3.5a2 2 0 0 1-2 2H22M10 27.5H6.5a2 2 0 0 1-2-2V22" fill="none" stroke="${OUT}" stroke-width="2" stroke-linecap="round"/>`,
  reset: `<path d="M7.5 16a8.5 8.5 0 1 0 2.5-6" fill="none" stroke="${OUT}" stroke-width="3.2" stroke-linecap="round"/><path d="M7.5 16a8.5 8.5 0 1 0 2.5-6" fill="none" stroke="#82bde6" stroke-width="1.6" stroke-linecap="round"/><path d="M6 5.5 10 10l-5.3 1.2" fill="${g('blue')}" ${SW}/><circle cx="16" cy="16" r="2.4" fill="${g('honey')}" stroke="${OUT}" stroke-width="1.2"/>`,
  follow: `<circle cx="16" cy="16" r="10.5" fill="none" stroke="${OUT}" stroke-width="1.5" stroke-dasharray="3 2.5"/><ellipse cx="16" cy="19" rx="5" ry="4.2" fill="${g('peach')}" ${SW}/><circle cx="10.4" cy="13" r="2.2" fill="${g('peach')}" ${SW}/><circle cx="14.2" cy="10.2" r="2.2" fill="${g('peach')}" ${SW}/><circle cx="18.6" cy="10.2" r="2.2" fill="${g('peach')}" ${SW}/><circle cx="22.2" cy="13" r="2.2" fill="${g('peach')}" ${SW}/>`,
  focus: `<circle cx="16" cy="16" r="9" fill="${g('cream')}" ${SW}/><circle cx="16" cy="16" r="4.2" fill="${g('coral')}" ${SW}/><path d="M16 3.5v4M16 24.5v4M3.5 16h4M24.5 16h4" stroke="${OUT}" stroke-width="1.8" stroke-linecap="round"/>`,
  back: `<circle cx="16" cy="16" r="11" fill="${g('cream')}" ${SW}/><path d="M18.5 10 12.5 16l6 6" fill="none" stroke="${OUT}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`,
  close: `<circle cx="16" cy="16" r="11" fill="${g('cream')}" ${SW}/><path d="M12 12l8 8M20 12l-8 8" stroke="${OUT}" stroke-width="2.4" stroke-linecap="round"/>`,
  // ── settings categories & presets
  eco: `<path d="M7 25c-1-9 4.5-16.5 18-18-.6 12.8-7.8 18.6-18 18z" fill="${g('leaf')}" ${SW}/><path d="M8.5 23.5c3.5-4.6 7.5-8.2 12-10.6" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".9"/>`,
  balanced: `<circle cx="16" cy="16" r="6.5" fill="${g('honey')}" ${SW}/><path d="M16 3.5v3.5M16 25v3.5M3.5 16H7M25 16h3.5M7.2 7.2l2.4 2.4M22.4 22.4l2.4 2.4M7.2 24.8l2.4-2.4M22.4 9.6l2.4-2.4" stroke="${OUT}" stroke-width="1.8" stroke-linecap="round"/>${HI('M13 13.6c.5-.9 1.3-1.5 2.2-1.8', 0.9)}`,
  beautiful: `<path d="M13 5c.9 5 3 7.2 8 8-5 .8-7.1 3-8 8-.9-5-3-7.2-8-8 5-.8 7.1-3 8-8z" fill="${g('pink')}" ${SW}/><path d="M23.5 16.5c.5 2.8 1.7 4 4.5 4.5-2.8.5-4 1.7-4.5 4.5-.5-2.8-1.7-4-4.5-4.5 2.8-.5 4-1.7 4.5-4.5z" fill="${g('honey')}" ${SW}/>`,
  performance: `<path d="M18.5 3.5 7.5 18h7l-2 10.5L24.5 13h-7z" fill="${g('honey')}" ${SW}/>`,
  custom: `<path d="M8 6.5v19M16 6.5v19M24 6.5v19" stroke="${OUT}" stroke-width="1.8" stroke-linecap="round"/><circle cx="8" cy="20" r="3" fill="${g('pink')}" ${SW}/><circle cx="16" cy="11" r="3" fill="${g('blue')}" ${SW}/><circle cx="24" cy="17" r="3" fill="${g('sage')}" ${SW}/>`,
  graphics: `<rect x="4.5" y="7" width="23" height="15.5" rx="3" fill="${g('blue')}" ${SW}/><path d="M7.5 19.5 13 13l3.5 4 2.5-2.5 5 5z" fill="${g('sage')}" stroke="${OUT}" stroke-width="1.2" stroke-linejoin="round"/><circle cx="21.5" cy="11.5" r="1.8" fill="${g('honey')}"/><path d="M12 26.5h8M16 22.5v4" stroke="${OUT}" stroke-width="1.8" stroke-linecap="round"/>`,
  framerate: `<path d="M5 22a11 11 0 1 1 22 0" fill="${g('mint')}" ${SW}/><path d="M5 22h22" stroke="${OUT}" stroke-width="1.5" stroke-linecap="round"/><path d="M16 21.5 21.5 13" stroke="${OUT}" stroke-width="2.4" stroke-linecap="round"/><circle cx="16" cy="21.5" r="2" fill="${g('coral')}" stroke="${OUT}" stroke-width="1.1"/>`,
  window: `<rect x="4.5" y="6" width="23" height="20" rx="3.5" fill="${g('cream')}" ${SW}/><path d="M4.5 11.5h23" stroke="${OUT}" stroke-width="1.5"/><circle cx="8.2" cy="8.8" r="1" fill="#ee7f78"/><circle cx="11.2" cy="8.8" r="1" fill="#f0b443"/><circle cx="14.2" cy="8.8" r="1" fill="#6fb35a"/><path d="M9 21.5 14 16l3 3 2.5-2.5 4 5" fill="none" stroke="#8fc874" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
  sound: `<path d="M5 13v6h5l6.5 5.5v-17L10 13z" fill="${g('peach')}" ${SW}/><path d="M20.5 12.5c1.6 1.8 1.6 5.2 0 7M23.8 9.5c3.3 3.7 3.3 9.3 0 13" fill="none" stroke="${OUT}" stroke-width="1.8" stroke-linecap="round"/>`,
  companion: `<ellipse cx="16" cy="19" rx="10" ry="8" fill="${g('peach')}" ${SW}/><path d="M16 11c.4-3.6 2.2-5.6 5-6.2" fill="none" stroke="#6fb35a" stroke-width="2" stroke-linecap="round"/><circle cx="12.5" cy="18" r="1.4" fill="${OUT}"/><circle cx="19.5" cy="18" r="1.4" fill="${OUT}"/><path d="M14.6 21.3c.8.8 2 .8 2.8 0" fill="none" stroke="${OUT}" stroke-width="1.2" stroke-linecap="round"/><circle cx="10" cy="21" r="1.4" fill="#ef93b0" opacity=".7"/><circle cx="22" cy="21" r="1.4" fill="#ef93b0" opacity=".7"/>`,
  memory: `<rect x="6" y="5.5" width="20" height="21" rx="2" fill="${g('cream')}" ${SW} transform="rotate(-5 16 16)"/><rect x="9" y="8.5" width="14" height="11" rx="1.2" fill="${g('sage')}" stroke="${OUT}" stroke-width="1.1" transform="rotate(-5 16 16)"/><circle cx="19" cy="12" r="1.8" fill="${g('honey')}" transform="rotate(-5 16 16)"/><rect x="12.5" y="3" width="7" height="4" rx="1" fill="#f6d9a8" opacity=".9" transform="rotate(8 16 5)"/>`,
  milestone: `<path d="M9.5 5.5h13v6a6.5 6.5 0 0 1-13 0z" fill="${g('honey')}" ${SW}/><path d="M9.5 8H6.5a3 3 0 0 0 3 5M22.5 8h3a3 3 0 0 1-3 5" fill="none" stroke="${OUT}" stroke-width="1.5"/><path d="M16 18v4.5" stroke="${OUT}" stroke-width="2"/><rect x="10.5" y="22.5" width="11" height="4" rx="1.5" fill="${g('cocoa')}" ${SW}/>${HI('M12.5 8v3', 0.85)}`,
  blueprint: `<rect x="5" y="5" width="22" height="22" rx="3" fill="${g('blue')}" ${SW}/><path d="M10 10h5v5h-5zM17 10h5v5h-5zM10 17h5v5h-5zM17 17h5v5h-5z" fill="#fff" opacity=".85" stroke="${OUT}" stroke-width=".9"/>`,
  friends: `<ellipse cx="11" cy="19" rx="6.5" ry="5.8" fill="${g('peach')}" ${SW}/><ellipse cx="21.5" cy="19.5" rx="6" ry="5.4" fill="${g('blue')}" ${SW}/><circle cx="9" cy="18.5" r=".95" fill="${OUT}"/><circle cx="13" cy="18.5" r=".95" fill="${OUT}"/><circle cx="19.6" cy="19" r=".95" fill="${OUT}"/><circle cx="23.4" cy="19" r=".95" fill="${OUT}"/><path d="M16.3 8.6c.6-1 2.1-.8 2.1.5s-2.1 2.6-2.1 2.6-2.1-1.3-2.1-2.6.6-1.6 2.1-.5z" fill="${g('coral')}" stroke="${OUT}" stroke-width=".9"/>`,
  rest: `<path d="M21.5 5.5a10.5 10.5 0 1 0 5 17.5A9 9 0 0 1 21.5 5.5z" fill="${g('night')}" ${SW}/><path d="M9 7h4l-4 4h4" fill="none" stroke="${OUT}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>`,
  awake: `<circle cx="16" cy="16" r="6.5" fill="${g('honey')}" ${SW}/><path d="M16 4.5v3M16 24.5v3M4.5 16h3M24.5 16h3M8 8l2 2M22 22l2 2M8 24l2-2M22 10l2-2" stroke="${OUT}" stroke-width="1.7" stroke-linecap="round"/>`,
  pencil: `<path d="M7 25l1.4-5.4L20.6 7.4a2.3 2.3 0 0 1 3.3 0l.7.7a2.3 2.3 0 0 1 0 3.3L12.4 23.6z" fill="${g('honey')}" ${SW}/><path d="M18.6 9.4l4 4" stroke="${OUT}" stroke-width="1.4"/><path d="M7 25l1.4-5.4 4 4z" fill="${g('cream')}" ${SW}/>`,
  tile: `<path d="M16 7 27.5 13 16 19 4.5 13z" fill="${g('sage')}" ${SW}/><path d="M4.5 13v6L16 25v-6z" fill="${g('soil')}" ${SW}/><path d="M27.5 13v6L16 25v-6z" fill="#b27c55" ${SW}/>`,
  decor: `<path d="M16 26.5v-8" stroke="${OUT}" stroke-width="1.8" stroke-linecap="round"/><circle cx="16" cy="12" r="7.5" fill="${g('leaf')}" ${SW}/><circle cx="12" cy="11" r="1.6" fill="${g('pink')}"/><circle cx="19" cy="9" r="1.5" fill="${g('pink')}"/><circle cx="18" cy="15" r="1.4" fill="${g('honey')}"/><ellipse cx="16" cy="27" rx="6" ry="1.6" fill="${OUT}" opacity=".2"/>`,
  looks: `<path d="M8 25.5 20.5 8.5a3 3 0 0 1 4.3 4.1L11.5 27z" fill="${g('lavender')}" ${SW}/><path d="M5.5 25.5c0-2.2 1.4-3.6 3.3-3.6 1.6 0 2.8 1.2 2.8 2.8 0 2.1-2.3 3-6.1 2.6z" fill="${g('pink')}" ${SW}/><path d="M5.5 10l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" fill="${g('honey')}" stroke="${OUT}" stroke-width=".8"/>`,
  water: `<path d="M16 4c-3.6 5.4-8 9.7-8 14.6a8 8 0 0 0 16 0C24 13.7 19.6 9.4 16 4z" fill="${g('dew')}" ${SW}/>`,
  plot: `<path d="M16 6 28 12.5 16 19 4 12.5z" fill="${g('sage')}" ${SW}/><path d="M10 9.3 22 15.7M22 9.3 10 15.7" stroke="${OUT}" stroke-width="1" opacity=".5"/><path d="M4 12.5v5L16 24v-5zM28 12.5v5L16 24v-5z" fill="${g('soil')}" ${SW}/>`,
  history: `<circle cx="16" cy="16" r="11" fill="${g('cream')}" ${SW}/><path d="M16 9.5V16l4.2 2.6" fill="none" stroke="${OUT}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  trade: `<path d="M7 12h15l-3.5-3.5M25 20H10l3.5 3.5" fill="none" stroke="${OUT}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
  check: `<circle cx="16" cy="16" r="11" fill="${g('leaf')}" ${SW}/><path d="M11 16.5l3.4 3.4L21.5 12" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`,
  info: `<circle cx="16" cy="16" r="11" fill="${g('blue')}" ${SW}/><circle cx="16" cy="10.5" r="1.6" fill="${OUT}"/><path d="M16 14.5v8" stroke="${OUT}" stroke-width="2.4" stroke-linecap="round"/>`,
  moon: `<path d="M21.5 5.5a10.5 10.5 0 1 0 5 17.5A9 9 0 0 1 21.5 5.5z" fill="${g('night')}" ${SW}/><circle cx="10" cy="9" r="1" fill="${g('honey')}"/>`,
};

export type IconName = keyof typeof ICONS;

/** Inner markup for a named icon; unknown names fall back to the sparkle so a missing icon never leaves a hole. */
export function iconMarkup(name: string): string {
  return ICONS[name] ?? ICONS.sparkle!;
}

/** A complete decorative <svg> string for an icon. */
export function iconSvg(name: string, cls = 'pb-ico'): string {
  return `<svg class="${cls}" viewBox="0 0 32 32" aria-hidden="true" focusable="false">${iconMarkup(name)}</svg>`;
}

/** An <span> holding an icon, ready to append. */
export function icon(name: string, cls = 'pb-ico'): HTMLSpanElement {
  const s = document.createElement('span');
  // Always 'pb-ico-wrap' + 'pb-ico'; extra classes are kept on the wrapper and the svg alike.
  const extra = cls.split(/\s+/).filter((c) => c && c !== 'pb-ico' && c !== 'pb-ico-wrap');
  s.className = ['pb-ico-wrap', ...extra].join(' ');
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = iconSvg(name, ['pb-ico', ...extra].join(' '));
  return s;
}

export const ICON_NAMES = Object.keys(ICONS);
