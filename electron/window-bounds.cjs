'use strict';
/** Pure window-bounds recovery used by the Electron shell and unit tests (no Electron import). */
function finite(n) { return typeof n === 'number' && Number.isFinite(n); }
function intersectArea(a, b) {
  const w = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  const h = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  return w * h;
}
/**
 * Turn saved BrowserWindow bounds into bounds guaranteed visible on a connected display. Invalid saved values fall back
 * to `fallback`; partly/fully off-screen bounds are clamped into the display they overlap most (or the primary fallback
 * display). Sizes are clamped to the window's min/max limits. Returns { bounds, recovered, reason }.
 */
function normalizeWindowBounds(raw, displays, limits, fallback) {
  const minW = Math.max(1, Math.round(limits.minWidth)), minH = Math.max(1, Math.round(limits.minHeight));
  const maxW = Math.max(minW, Math.round(limits.maxWidth)), maxH = Math.max(minH, Math.round(limits.maxHeight));
  const valid = raw && typeof raw === 'object' && finite(raw.x) && finite(raw.y) && finite(raw.width) && finite(raw.height) && raw.width > 0 && raw.height > 0;
  if (!valid) return { bounds: { ...fallback }, recovered: true, reason: raw === undefined || raw === null ? 'missing' : 'invalid' };
  const width = Math.min(maxW, Math.max(minW, Math.round(raw.width)));
  const height = Math.min(maxH, Math.max(minH, Math.round(raw.height)));
  const x = Math.round(raw.x), y = Math.round(raw.y);
  const list = Array.isArray(displays) ? displays.map((d) => d && d.workArea).filter((wa) => wa && finite(wa.x) && finite(wa.y) && finite(wa.width) && finite(wa.height) && wa.width > 0 && wa.height > 0) : [];
  if (!list.length) return { bounds: { ...fallback }, recovered: true, reason: 'no-display' };
  const rect = { x, y, width, height };
  let best = null, bestArea = 0;
  for (const wa of list) { const area = intersectArea(rect, wa); if (area > bestArea) { bestArea = area; best = wa; } }
  if (!best) {
    const fb = fallback && finite(fallback.x) && finite(fallback.y) ? fallback : { x: list[0].x, y: list[0].y, width, height };
    return { bounds: { ...fb }, recovered: true, reason: 'off-screen' };
  }
  // Clamp on each axis; if the window is wider than the work area align its left/top edge with the work area.
  const nx = width >= best.width ? best.x : Math.min(Math.max(x, best.x), best.x + best.width - width);
  const ny = height >= best.height ? best.y : Math.min(Math.max(y, best.y), best.y + best.height - height);
  const recovered = width !== raw.width || height !== raw.height || nx !== raw.x || ny !== raw.y;
  const reason = bestArea === 0 ? 'off-screen' : nx !== x || ny !== y ? 'partly-off-screen' : width !== raw.width || height !== raw.height ? 'resized' : null;
  return { bounds: { x: nx, y: ny, width, height }, recovered, reason };
}
module.exports = { normalizeWindowBounds, intersectArea };
