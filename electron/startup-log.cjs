'use strict';
/**
 * Lightweight, dependency-free startup diagnostics for the Dioramates Electron shell.
 * Writes one bounded, rotated plain-text log under <userData>/logs/startup.log. It never records save contents,
 * creature names, receipts or settings; only lifecycle stages, versions, profile location, window geometry and errors.
 * Logging must never take the game down: every filesystem operation is best-effort and swallowed on failure.
 */
const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_MAX_BYTES = 256 * 1024;
const DEFAULT_KEEP = 3;
const MAX_MESSAGE = 600;
const MAX_FIELD = 240;
const SENSITIVE_KEY = /token|secret|password|cookie|authorization|receipt|save|creature|name$/i;

function cleanText(value, max = MAX_MESSAGE) {
  try {
    return String(value).replace(/[\r\n\t]+/g, ' ').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, max);
  } catch {
    return '(unprintable)';
  }
}

function cleanMeta(meta) {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return undefined;
  const out = {};
  let keys = 0;
  for (const key of Object.keys(meta)) {
    if (keys >= 24) break;
    if (!/^[A-Za-z][A-Za-z0-9_.-]{0,39}$/.test(key) || SENSITIVE_KEY.test(key)) continue;
    let v = meta[key];
    if (v === undefined || v === null) continue;
    if (typeof v === 'string') v = cleanText(v, MAX_FIELD);
    else if (typeof v === 'number') v = Number.isFinite(v) ? v : String(v);
    else if (typeof v === 'boolean') v = v;
    else if (Array.isArray(v)) v = v.slice(0, 10).map((x) => (typeof x === 'string' ? cleanText(x, 80) : typeof x === 'number' || typeof x === 'boolean' ? x : '[object]'));
    else if (typeof v === 'object') { try { v = cleanText(JSON.stringify(v), MAX_FIELD); } catch { continue; } }
    else continue;
    out[key] = v; keys++;
  }
  return keys ? out : undefined;
}

function errorSummary(err) {
  if (!err) return 'unknown error';
  if (typeof err === 'string') return cleanText(err, 1200);
  const msg = err.message ? cleanText(err.message, 300) : cleanText(String(err), 300);
  const stack = typeof err.stack === 'string' ? cleanText(err.stack, 1500) : '';
  return stack && stack.includes(msg.slice(0, 40)) ? stack : msg + (stack ? ' | ' + stack : '');
}

function createStartupLog(options = {}) {
  const dir = options.dir;
  const maxBytes = Number.isFinite(options.maxBytes) && options.maxBytes >= 256 ? Math.floor(options.maxBytes) : DEFAULT_MAX_BYTES;
  const keep = Number.isSafeInteger(options.keep) && options.keep >= 0 && options.keep <= 16 ? options.keep : DEFAULT_KEEP;
  const file = dir ? path.join(dir, 'startup.log') : null;
  const clock = typeof options.now === 'function' ? options.now : () => new Date();
  let usable = false;
  try {
    if (dir) { fs.mkdirSync(dir, { recursive: true }); usable = true; }
  } catch { usable = false; }

  function rotateIfNeeded(incoming) {
    if (!usable || !file) return;
    let size = 0;
    try { size = fs.statSync(file).size; } catch { size = 0; }
    if (size === 0 || size + incoming <= maxBytes) return;
    try {
      if (keep === 0) { fs.rmSync(file, { force: true }); return; }
      try { fs.rmSync(path.join(dir, `startup.${keep}.log`), { force: true }); } catch {}
      for (let i = keep - 1; i >= 1; i--) {
        const src = path.join(dir, `startup.${i}.log`);
        const dst = path.join(dir, `startup.${i + 1}.log`);
        try { if (fs.existsSync(src)) fs.renameSync(src, dst); } catch {}
      }
      try { fs.renameSync(file, path.join(dir, 'startup.1.log')); } catch { try { fs.rmSync(file, { force: true }); } catch {} }
    } catch { /* keep appending to the existing file rather than losing the failure */ }
  }

  function write(level, stage, message, meta) {
    try {
      const when = clock(); const stamp = when instanceof Date ? when.toISOString() : new Date(when).toISOString();
      const cleanMetaObj = cleanMeta(meta);
      let line = `${stamp} ${String(level || 'info').toUpperCase()} ${cleanText(stage || 'app', 48)}`;
      if (message !== undefined && message !== null && message !== '') line += ' ' + cleanText(message);
      if (cleanMetaObj) line += ' ' + JSON.stringify(cleanMetaObj);
      line += '\n';
      const buf = Buffer.from(line, 'utf8');
      if (usable && file) { rotateIfNeeded(buf.length); fs.appendFileSync(file, buf); }
      return line;
    } catch { return ''; }
  }

  return {
    info: (stage, message, meta) => write('info', stage, message, meta),
    warn: (stage, message, meta) => write('warn', stage, message, meta),
    error: (stage, message, meta) => write('error', stage, message, meta),
    fatal: (stage, err, meta) => write('fatal', stage, errorSummary(err), meta),
    write,
    get path() { return usable ? file : null; },
    get dir() { return usable ? dir : null; },
    get available() { return usable; },
  };
}

module.exports = { createStartupLog, cleanText, cleanMeta, errorSummary, DEFAULT_MAX_BYTES, DEFAULT_KEEP };
