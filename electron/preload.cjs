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
  saveSettings: (patch) => ipcRenderer.send('pb:settings', patch),
  writeSave: (state) => ipcRenderer.send('pb:save', state),
  reportStats: (stats) => ipcRenderer.send('pb:stats', stats),
  reportApplied: (d) => ipcRenderer.send('pb:applied', d),
  openMenu: () => ipcRenderer.send('pb:menu'),
  onContentChanged: (cb) => listen('pb:content-changed', cb),
  onSettings: (cb) => listen('pb:settings', cb),
  onWindowHidden: (cb) => listen('pb:window-hidden', cb),
  onWindowActivity: (cb) => listen('pb:window-activity', cb),
  onUiOpen: (cb) => listen('pb:ui-open', cb),
  onSelftest: (cb) => listen('pb:selftest', cb),
});
