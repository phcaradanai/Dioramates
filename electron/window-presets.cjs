'use strict';
/**
 * Fixed window presets (V02 layout correction): the player chooses Mini / Standard / Max instead of free resizing.
 * Pure helpers (no Electron import) so the shell and unit tests share them. Sizes are logical pixels (DIP), which is
 * what Electron's bounds and work areas already use, so Windows DPI scaling is handled by the OS.
 */
const { intersectArea } = require('./window-bounds.cjs');

const FALLBACK_PRESETS = [
  { id: 'mini', label: 'Mini', size: [480, 460] },
  { id: 'standard', label: 'Standard', size: [640, 600] },
  { id: 'max', label: 'Max', size: [960, 720] },
];

function finite(n) { return typeof n === 'number' && Number.isFinite(n); }

/** Valid presets from content, smallest first; falls back to the three candidates when content has none. */
function presetList(def) {
  const raw = def && Array.isArray(def.presets) ? def.presets : [];
  const ok = raw.filter((p) => p && typeof p.id === 'string' && Array.isArray(p.size) && finite(p.size[0]) && finite(p.size[1]) && p.size[0] > 0 && p.size[1] > 0);
  const list = ok.length ? ok : FALLBACK_PRESETS;
  return [...list].sort((a, b) => a.size[0] * a.size[1] - b.size[0] * b.size[1]).map((p) => ({ id: p.id, label: p.label || p.id, size: [Math.round(p.size[0]), Math.round(p.size[1])] }));
}

/** Old free-size settings map onto the nearest preset (small/medium → Mini, large → Standard). */
function legacyPresetId(settings, presets, fallbackId) {
  const ids = presets.map((p) => p.id);
  if (settings && typeof settings.windowPreset === 'string' && ids.includes(settings.windowPreset)) return settings.windowPreset;
  if (settings && settings.size === 'large' && ids.includes('standard')) return 'standard';
  if (settings && (settings.size === 'small' || settings.size === 'medium') && ids.includes('mini')) return 'mini';
  return ids.includes(fallbackId) ? fallbackId : ids[0];
}

/**
 * The preset that will actually be used on a work area: the wanted one when it fits, otherwise the largest preset that
 * fits, otherwise the smallest (which the window then shows clamped into view). `fitted` is false when it had to step down.
 */
function fitPreset(presets, wantedId, workArea) {
  const wanted = presets.find((p) => p.id === wantedId) ?? presets[0];
  const fits = (p) => !workArea || (p.size[0] <= workArea.width && p.size[1] <= workArea.height);
  if (fits(wanted)) return { preset: wanted, fitted: true };
  const fitting = presets.filter(fits);
  const preset = fitting.length ? fitting[fitting.length - 1] : presets[0];
  return { preset, fitted: false };
}

/** The work area a rectangle overlaps most (or the first one). */
function workAreaFor(rect, workAreas) {
  const list = (workAreas || []).filter((wa) => wa && finite(wa.x) && finite(wa.y) && wa.width > 0 && wa.height > 0);
  if (!list.length) return null;
  if (!rect) return list[0];
  let best = list[0], bestArea = -1;
  for (const wa of list) { const a = intersectArea(rect, wa); if (a > bestArea) { bestArea = a; best = wa; } }
  return best;
}

/**
 * Bounds for a preset that keep the window's chosen corner where it was (the window grows or shrinks away from the
 * screen corner it lives in) and always inside the visible work area.
 */
function placePreset(prev, size, workArea, corner) {
  const [w, h] = size;
  const wa = workArea;
  const c = corner || 'bottom-right';
  let x, y;
  if (prev && finite(prev.x) && finite(prev.width)) {
    x = c.endsWith('left') ? prev.x : prev.x + prev.width - w;
    y = c.startsWith('top') ? prev.y : prev.y + prev.height - h;
  } else if (wa) {
    x = c.endsWith('left') ? wa.x + 18 : wa.x + wa.width - w - 18;
    y = c.startsWith('top') ? wa.y + 18 : wa.y + wa.height - h - 18;
  } else { x = 0; y = 0; }
  if (wa) {
    x = w >= wa.width ? wa.x : Math.min(Math.max(x, wa.x), wa.x + wa.width - w);
    y = h >= wa.height ? wa.y : Math.min(Math.max(y, wa.y), wa.y + wa.height - h);
  }
  return { x: Math.round(x), y: Math.round(y), width: w, height: h };
}

module.exports = { FALLBACK_PRESETS, presetList, legacyPresetId, fitPreset, workAreaFor, placePreset };
