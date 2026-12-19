/**
 * Shell-side localization for the Electron main process (tray menu + native dialogs).
 *
 * The renderer uses the TypeScript engine in src/i18n; both read the same canonical locale list
 * (`locales/locales.json`) and the same JSON catalogs (`locales/<id>/*.json`). The Electron shell
 * only needs the `shell.*` namespace at startup, so it loads that one small catalog synchronously
 * from disk — no network, no bundling step, works packaged (locales are an extraResource).
 *
 * Plain CJS, dependency-free, for the sandboxed main process. Interpolation supports `{name}`
 * placeholders; shell copy does not use ICU branches.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const SAFE = { en: 'Something cosy is on its way.', th: 'มีอะไรน่ารัก ๆ กำลังจะมาถึงนะ' };

function canonical(tag) {
  return String(tag == null ? '' : tag).trim().replace(/_/g, '-').toLowerCase();
}

function loadLocaleConfig(localesDir) {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(localesDir, 'locales.json'), 'utf8'));
    const locales = Array.isArray(raw.locales) ? raw.locales.filter((l) => l && typeof l.id === 'string') : [];
    if (!locales.length) throw new Error('no locales configured');
    return { defaultLocale: String(raw.defaultLocale || locales[0].id), fallbackLocale: String(raw.fallbackLocale || raw.defaultLocale || locales[0].id), locales };
  } catch {
    return { defaultLocale: 'en-US', fallbackLocale: 'en-US', locales: [{ id: 'en-US', nativeName: 'English', englishName: 'English', intlLocale: 'en-US' }, { id: 'th-TH', nativeName: 'ภาษาไทย', englishName: 'Thai', intlLocale: 'th-TH' }] };
  }
}

function createShellI18n(options) {
  const localesDir = options && options.localesDir;
  const cfg = loadLocaleConfig(localesDir);
  const locales = cfg.locales;
  const byId = new Map(locales.map((l) => [String(l.id).toLowerCase(), l]));
  const primary = (tag) => canonical(tag).split('-')[0];

  function match(tag) {
    const wanted = canonical(tag);
    if (!wanted) return null;
    const exact = byId.get(wanted);
    if (exact) return exact.id;
    const base = primary(wanted);
    const same = locales.find((l) => primary(l.id) === base);
    return same ? same.id : null;
  }

  function systemTag() {
    const raw = options && options.systemLanguage;
    if (Array.isArray(raw)) return raw.find((x) => typeof x === 'string') || '';
    return typeof raw === 'string' ? raw : '';
  }

  function detectSystem(raw) {
    const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
    for (const tag of list) {
      const hit = match(tag);
      if (hit) return hit;
    }
    return cfg.defaultLocale;
  }

  let currentId = match(options && options.savedLanguage) || detectSystem(options && options.systemLanguage) || cfg.defaultLocale;

  function readCatalog(id) {
    const dirs = [id, cfg.fallbackLocale, cfg.defaultLocale, 'en-US'];
    for (const loc of dirs) {
      if (!loc) continue;
      try {
        const parsed = JSON.parse(fs.readFileSync(path.join(localesDir, loc, 'shell.json'), 'utf8'));
        if (parsed && typeof parsed === 'object') return parsed;
      } catch {
        /* try next fallback */
      }
    }
    return {};
  }

  let table = readCatalog(currentId);
  let fallback = readCatalog(cfg.fallbackLocale);
  const warned = new Set();

  function safeFallback(id) {
    const base = primary(id);
    return SAFE[base] || SAFE.en;
  }

  function t(key, params) {
    let template = Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined;
    if (template === undefined && fallback && Object.prototype.hasOwnProperty.call(fallback, key)) template = fallback[key];
    if (typeof template !== 'string') {
      if (!warned.has(key)) {
        warned.add(key);
        try { console.warn('[i18n-shell] missing shell message:', key); } catch { /* no console */ }
      }
      return safeFallback(currentId);
    }
    if (!params) return template;
    return template.replace(/\{([a-zA-Z_][a-zA-Z0-9_]*)\}/g, (whole, name) => {
      const value = Object.prototype.hasOwnProperty.call(params, name) ? params[name] : undefined;
      return value === undefined || value === null ? '' : String(value);
    });
  }

  return {
    get locale() { return currentId; },
    get locales() { return locales.map((l) => ({ id: l.id, nativeName: l.nativeName, englishName: l.englishName, intlLocale: l.intlLocale })); },
    match,
    detectSystem,
    setLocale(tagOrSaved, systemLanguage) {
      const next = match(tagOrSaved) || detectSystem(systemLanguage) || cfg.defaultLocale;
      currentId = next;
      table = readCatalog(currentId);
      fallback = readCatalog(cfg.fallbackLocale);
      warned.clear();
      return currentId;
    },
    has(key) {
      return typeof key === 'string' && (Object.prototype.hasOwnProperty.call(table, key) || (fallback && Object.prototype.hasOwnProperty.call(fallback, key)));
    },
    t,
    /** Shell copy uses `{name}` params only; this is intentionally the same interpolation contract. */
    systemTag() { return systemTag(); },
  };
}

module.exports = { createShellI18n, loadLocaleConfig };
