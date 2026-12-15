/** Colour science helpers for the palette audit (pure; no three.js). */

export function hexToRgb(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const c = (x: number) => Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

export function hexToOklch(hex: string): { L: number; C: number; h: number } {
  const [r, g, b] = hexToRgb(hex).map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const C = Math.hypot(a, bb);
  let h = (Math.atan2(bb, a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { L, C, h };
}

export function oklchToHex(L: number, C: number, h: number): string {
  const hr = (h * Math.PI) / 180;
  const a = C * Math.cos(hr), b = C * Math.sin(hr);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bl = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  return rgbToHex(toSrgb(r), toSrgb(g), toSrgb(bl));
}

export interface PaletteAuditEntry {
  key: string;
  hex: string;
  L: number;
  C: number;
  h: number;
  limit: number;
  ok: boolean;
  problems: string[];
}

export function auditPalette(
  colors: Record<string, { hex: string; accent?: boolean; group: string }>,
  limits: { maxChroma: number; accentMaxChroma: number; minLightness: number; maxLightness: number },
): PaletteAuditEntry[] {
  return Object.entries(colors).map(([key, c]) => {
    const { L, C, h } = hexToOklch(c.hex);
    const limit = c.accent ? limits.accentMaxChroma : limits.maxChroma;
    const problems: string[] = [];
    // Lightness limits apply to lit surface albedos (terrain, flora, water, creature bodies).
    // Face ink, eye highlights, sky, light colours, VFX and UI are exempt by design.
    const exempt = ['face', 'sky', 'backdrop', 'light', 'vfx', 'ui'].includes(c.group);
    if (C > limit) problems.push(`chroma ${C.toFixed(3)} > ${limit}`);
    if (!exempt && L < limits.minLightness) problems.push(`lightness ${L.toFixed(2)} < ${limits.minLightness}`);
    if (!exempt && L > limits.maxLightness) problems.push(`lightness ${L.toFixed(2)} > ${limits.maxLightness}`);
    return { key, hex: c.hex, L, C, h, limit, ok: problems.length === 0, problems };
  });
}
