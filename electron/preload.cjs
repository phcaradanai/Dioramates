/** Narrow, typed bridge between the desktop page and the shell (contextIsolation + sandbox). */
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const listen = (channel, cb) => {
  const fn = (_e, data) => cb(data);
  ipcRenderer.on(channel, fn);
  return () => ipcRenderer.removeListener(channel, fn);
};

contextBridge.exposeInMainWorld('pbDesktop', {
  init: () => ipcRenderer.invoke('pb:init'),
  setHit: (hit) => ipcRenderer.send('pb:hit', !!hit),
  moveBy: (dx, dy) => ipcRenderer.send('pb:move-by', Number(dx), Number(dy)),
  resizeBy: (factor) => ipcRenderer.send('pb:resize-by', Number(factor)),
  setWindowPreset: (id) => ipcRenderer.send('pb:window-preset', String(id)),
  getWindowPreset: () => ipcRenderer.invoke('pb:window-preset-get'),
  onWindowPreset: (cb) => listen('pb:window-preset', cb),
  saveSettings: (patch) => ipcRenderer.send('pb:settings', patch),
  writeSave: (state) => ipcRenderer.send('pb:save', state),
  writeSaveSync: (state) => ipcRenderer.sendSync('pb:save-sync', state),
  rejectSave: () => ipcRenderer.invoke('pb:save-rejected'),
  snapshotSave: (tag) => ipcRenderer.sendSync('pb:save-snapshot', tag),
  reportStats: (stats) => ipcRenderer.send('pb:stats', stats),
  reportApplied: (d) => ipcRenderer.send('pb:applied', d),
  openMenu: () => ipcRenderer.send('pb:menu'),
  onContentChanged: (cb) => listen('pb:content-changed', cb),
  onSettings: (cb) => listen('pb:settings', cb),
  onWindowHidden: (cb) => listen('pb:window-hidden', cb),
  onWindowActivity: (cb) => listen('pb:window-activity', cb),
  onSaveStatus: (cb) => listen('pb:save-status', cb),
  onUiOpen: (cb) => listen('pb:ui-open', cb),
  onSelftest: (cb) => listen('pb:selftest', cb),
  // Persistence / About & Updates bridge (About UI, tray-initiated commands, flush handshake). Main validates the
  // sender document and owns every filesystem path/dialog; renderer only receives narrow results and one-time tokens.
  getAppInfo: () => ipcRenderer.invoke('pb:app-info'),
  checkForUpdates: () => ipcRenderer.invoke('pb:update-check'),
  installUpdate: () => ipcRenderer.invoke('pb:update-install'),
  onUpdateStatus: (cb) => listen('pb:update-status', cb),
  exportSaveBackup: () => ipcRenderer.invoke('pb:save-export'),
  pickSaveBackup: () => ipcRenderer.invoke('pb:save-import-pick'),
  applySaveBackup: (token) => ipcRenderer.invoke('pb:save-import-apply', String(token ?? '')),
  discardSaveBackup: (token) => ipcRenderer.invoke('pb:save-import-discard', String(token ?? '')),
  openSaveFolder: () => ipcRenderer.invoke('pb:open-save-folder'),
  onFlushRequest: (cb) => listen('pb:flush-request', cb),
  ackFlush: (id, result) => ipcRenderer.send('pb:flush-ack', { id: String(id ?? ''), ok: !!result && result.ok === true, ...(result && typeof result.error === 'string' ? { error: result.error.slice(0, 200) } : {}), ...(result && result.skipped === true ? { skipped: true } : {}) }),
  onUiCommand: (cb) => listen('pb:ui-command', cb),
});
