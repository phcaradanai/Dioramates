// Self-contained Electron host for CUR-010 Q1 real Three.js WebGL capture (zero edits to src/ or content/).
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const arg = Object.fromEntries(
  process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
    const [k, ...v] = a.slice(2).split('=');
    return [k, v.length ? v.join('=') : true];
  })
);
const outDir = arg.out;
const url = arg.url;
fs.mkdirSync(outDir, { recursive: true });

app.whenReady().then(() => {
  const win = new BrowserWindow({
    width: 768,
    height: 768,
    show: false,
    useContentSize: true,
    backgroundColor: '#faf2e8',
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      backgroundThrottling: false,
    },
  });

  ipcMain.handle('save-png', (_e, filename, dataUrl) => {
    const b64 = dataUrl.replace(/^data:image\/png;base64,/, '');
    fs.writeFileSync(path.join(outDir, filename), Buffer.from(b64, 'base64'));
    return true;
  });

  ipcMain.handle('done', (_e, info) => {
    console.log('@@THREEJS@@' + JSON.stringify(info));
    setTimeout(() => { win.destroy(); app.quit(); }, 100);
  });

  win.webContents.on('console-message', (_e, level, msg) => {
    if (level >= 2) console.error('[page]', msg);
  });

  win.loadURL(url);
});

app.on('window-all-closed', () => app.quit());
