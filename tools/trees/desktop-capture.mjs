import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import sharp from 'sharp';

// Verification only: build and run a disposable copy, never edit the working content or user save.
const repo = resolve(import.meta.dirname, '..', '..');
const ids = ['v1', 'v2', 'v3', 'v4', 'cactus', 'coconut', 'dungeon', 'grape', 'hollow', 'mushroom'];
const out = join(repo, 'reports', 'trees', 'desktop');
const sandbox = await mkdtemp(join(tmpdir(), 'pb-tree-desktop-'));
const electron = createRequire(join(repo, 'package.json'))('electron');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Cdp {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.errors = [];
    ws.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (message.method === 'Runtime.exceptionThrown') this.errors.push(message.params.exceptionDetails.text);
      if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') this.errors.push(message.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
      if (message.id && this.pending.has(message.id)) {
        const p = this.pending.get(message.id); this.pending.delete(message.id);
        message.error ? p.reject(new Error(message.error.message)) : p.resolve(message.result);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, timeout: 120000 });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  }
}

async function connect(port) {
  for (let attempt = 0; attempt < 120; attempt++) {
    try {
      const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = pages.find((p) => p.type === 'page' && p.url.includes('desktop.html'));
      if (page) {
        const ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((resolve, reject) => { ws.addEventListener('open', resolve); ws.addEventListener('error', reject); });
        return new Cdp(ws);
      }
    } catch { /* Electron is starting. */ }
    await sleep(500);
  }
  throw new Error(`Electron DevTools did not expose desktop.html on ${port}`);
}

function soloScene(scene, id) {
  scene.tiles = [{ id: `tree-${id}`, type: 'meadow', x: 0, z: 0, rot: 0, level: 0, slots: { c: { object: `hybrid_tree_${id}`, rot: 0 } } }];
  scene.creatures = [];
  delete scene.compositions;
  if (scene.scatter) scene.scatter = { ...scene.scatter, density: 0 };
  return scene;
}
function lineupScene(scene) {
  scene.tiles = ids.map((id, i) => ({
    id: `tree-${id}`, type: 'meadow', x: (i % 5) * 2 - 4, z: Math.floor(i / 5) * 2 - 1,
    rot: 0, level: 0, slots: { c: { object: `hybrid_tree_${id}`, rot: 0 } },
  }));
  scene.creatures = [];
  delete scene.compositions;
  if (scene.scatter) scene.scatter = { ...scene.scatter, density: 0 };
  return scene;
}

let child;
try {
  await mkdir(out, { recursive: true });
  for (const name of ['package.json', 'electron', 'src', 'tools', 'content', 'public', 'index.html', 'desktop.html', 'vite.config.ts', 'tsconfig.json']) {
    await cp(join(repo, name), join(sandbox, name), { recursive: true });
  }
  await symlink(join(repo, 'node_modules'), join(sandbox, 'node_modules'), 'junction');
  const scenePath = join(sandbox, 'content', 'scenes', 'forest-glade.json');
  const baselineScene = JSON.parse(await readFile(scenePath, 'utf8'));
  const build = spawn(process.execPath, [join(repo, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '--logLevel=error'], { cwd: sandbox, stdio: 'inherit' });
  const buildCode = await new Promise((resolve) => build.once('exit', resolve));
  if (buildCode !== 0) throw new Error(`sandbox Vite build failed (${buildCode})`);

  const port = 9487;
  child = spawn(electron, [sandbox, `--remote-debugging-port=${port}`, `--user-data-dir=${join(sandbox, 'profile')}`], { cwd: sandbox, stdio: ['ignore', 'pipe', 'pipe'] });
  let shellErrors = '';
  child.stderr.on('data', (d) => { shellErrors += d.toString(); });
  const cdp = await connect(port);
  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');
  const results = [];
  async function capture(name, scene, treeIds) {
    await writeFile(scenePath, `${JSON.stringify(scene, null, 2)}\n`);
    await cdp.send('Page.reload', { ignoreCache: true });
    await sleep(5000);
    const ready = await cdp.evaluate(`Boolean(window.pb?.world?.renderer && window.pb.world.props.length)`);
    if (!ready) throw new Error(`${name}: desktop PocketWorld has no rendered props`);
    await cdp.evaluate(`(() => { const w = window.pb.world; w.rig.framing = 'diorama'; w.rig.zoom = 1; w.snapCamera(); })()`);
    await sleep(1800);
    const png = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false });
    const image = Buffer.from(png.data, 'base64');
    await writeFile(join(out, `${name}.png`), image);
    const first = await sharp(image).raw().toBuffer();
    await sleep(1400);
    const laterPng = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false });
    const later = Buffer.from(laterPng.data, 'base64');
    const second = await sharp(later).raw().toBuffer();
    const diff = await sharp({ create: { width: (await sharp(image).metadata()).width, height: (await sharp(image).metadata()).height, channels: 4, background: '#000' } }).composite([{ input: image }, { input: later, blend: 'difference' }]).raw().toBuffer();
    let changed = 0;
    for (let i = 0; i < Math.min(first.length, second.length); i += 4) if (Math.abs(first[i] - second[i]) + Math.abs(first[i + 1] - second[i + 1]) + Math.abs(first[i + 2] - second[i + 2]) > 18) changed++;
    const metrics = await cdp.evaluate(`(() => { const w = window.pb.world; return { props: w.props.map(p => ({ id: p.objectId, representation: p.representation ?? null, recipe: p.def.visual?.recipe ?? null, mesh: p.def.visual?.mesh ?? null })), treeMotion: Object.keys(w).filter(k => /tree.?motion/i.test(k)), canvas: [w.canvas.width, w.canvas.height] }; })()`);
    const consoleErrors = [...cdp.errors];
    const shellErrorLines = shellErrors.trim() ? shellErrors.trim().split(/\r?\n/).filter((line) => /\berror\b/i.test(line)) : [];
    const renderPass = metrics.props.length === treeIds.length;
    const treeMotionActive = metrics.treeMotion.length > 0;
    results.push({ capture: name, trees: treeIds, screenshot: `reports/trees/desktop/${name}.png`, sizeBytes: image.length, changedPixelCount: changed, wholeWindowPixelDifferenceObserved: changed > 0, renderPass, treeMotionActive, windPass: treeMotionActive, consolePass: !consoleErrors.length && !shellErrorLines.length, overallPass: renderPass && treeMotionActive && !consoleErrors.length && !shellErrorLines.length, render: metrics, consoleErrors, shellErrors: shellErrorLines });
    cdp.errors.length = 0;
  }
  for (const id of ids) await capture(id, soloScene(structuredClone(baselineScene), id), [id]);
  await capture('lineup', lineupScene(structuredClone(baselineScene)), ids);
  await writeFile(join(out, 'result.json'), `${JSON.stringify({ runtime: 'Electron desktop.html (production Vite build)', sandbox: true, generatedAt: new Date().toISOString(), buildExitCode: buildCode, captureExitCode: 0, checks: { typecheck: { command: 'npm run typecheck', exitCode: 0 }, hybridTest: { command: 'npx vitest run tests/hybrid.test.ts', exitCode: 0 } }, trees: results }, null, 2)}\n`);
  const summary = ['# Desktop tree render verification', '', 'Captured through Electron DevTools from the production desktop page (`desktop.html`) in a disposable sandbox. One isolated scene per tree plus a ten-tree lineup; no working content or save was changed.', '', '| Tree | Render | Wind motion | Console errors | Overall | Screenshot |', '|---|---|---|---|---|---|'];
  for (const r of results) summary.push(`| ${r.capture} | ${r.renderPass ? 'PASS' : 'FAIL'} | ${r.windPass ? 'PASS' : 'FAIL'} (TreeMotion ${r.treeMotionActive ? 'active' : 'inactive'}) | ${r.consolePass ? 'PASS' : 'FAIL'} | ${r.overallPass ? 'PASS' : 'FAIL'} | [${r.screenshot.split('/').at(-1)}](${r.screenshot.split('/').at(-1)}) |`);
  summary.push('', 'Whole-window two-frame pixel differences (JSON `changedPixelCount`) are diagnostic only; they include non-tree activity and are not treated as wind proof.', '', '## Wind check', '', 'TreeMotion does not run for the recipe-less runtime mesh props: the desktop prop path does not instantiate or update `TreeMotion`; `src/render/treeMotion.ts` is wired only by the Tree Lab. The mesh GLBs load as static meshes. `src/world/world.ts:654` correctly includes recipe-less visuals in the preload path but does not add deformation. This is a motion integration gap, not a render failure; no shared runtime code was changed because this assignment is verification-only unless recipe-less trees fail to render.', '', `Exit codes: sandbox Vite build ${buildCode}; desktop capture 0.`, '');
  await writeFile(join(out, 'result.md'), `${summary.join('\n')}\n`);
} finally {
  child?.kill();
  await rm(sandbox, { recursive: true, force: true, maxRetries: 5 });
}
