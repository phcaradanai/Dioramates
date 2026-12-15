// Minimal Electron host for Studio captures: opens one ordinary visible window on a URL with the DevTools protocol exposed,
// on the real GPU, with background throttling off. The native desktop shell is driven through its own electron/main.cjs instead.
//   electron hybrid-fidelity-electron.cjs --url=http://127.0.0.1:5199/ --cdp=9333 --user-data-dir=... --size=1280x900
const { app, BrowserWindow } = require('electron');

const arg = Object.fromEntries(process.argv.slice(1).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=')]; }));
app.commandLine.appendSwitch('remote-debugging-port', arg.cdp);
if (arg['user-data-dir']) app.setPath('userData', arg['user-data-dir']);
const [width, height] = (arg.size || '1280x900').split('x').map(Number);

app.whenReady().then(() => {
  const win = new BrowserWindow({ width, height, show: true, useContentSize: true, webPreferences: { backgroundThrottling: false } });
  win.loadURL(arg.url);
});
app.on('window-all-closed', () => app.quit());
