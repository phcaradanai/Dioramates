// Real-renderer evidence for the Hybrid trees: the untouched originals (assets/models_mesh), the shipped runtime GLBs, the
// matching fidelity fallback GLBs and the impostor representations, all drawn by the product's own PocketWorld, shader and
// lighting inside Electron on the real GPU, from one fixed set of matched cameras.
//
//   node tools/production/hybrid-fidelity-capture.mjs --tag=legacy --app=reports/tmp/hybrid-fidelity/baseline-app
//   node tools/production/hybrid-fidelity-capture.mjs --tag=after  --app=. --fidelity
//
// Options: --app=<dir>        the app tree to capture (default .); it is copied into reports/tmp/hybrid-fidelity/run-<tag>/ so the
//                             checkout is never touched. node_modules is shared by junction.
//          --tag=<name>       frames go to reports/tmp/hybrid-fidelity/frames/<tag>/ (raw PNG, not for commit)
//          --trees=v1,v2,...  default v1,v2,v3,v4
//          --surfaces=studio,native   default both
//          --size=900         Studio capture size (square CSS px at pixel ratio 1)
//          --fidelity         ship the tree_vN.fidelity.glb files into the sandbox (an app that references them) and also draw them
//          --variants=a,b     restrict variants; --views=a,b restrict views (debugging)
//          --diagnostics      add midpoint/depth/reprojection, enabled cutaway and an Auto projection sweep
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const REPO = resolve(import.meta.dirname, '..', '..');
const arg = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.length ? v.join('=') : true]; }));
const TAG = arg.tag || 'run';
const APP = resolve(arg.app === undefined || arg.app === true ? '.' : arg.app);
const TREES = (arg.trees || 'v1,v2,v3,v4').split(',');
const SURFACES = (arg.surfaces || 'studio,native').split(',');
const SIZE = Number(arg.size) || 900;
const WITH_FID = !!arg.fidelity;
const ONLY_VARIANTS = arg.variants ? arg.variants.split(',') : null;
const ONLY_VIEWS = arg.views ? arg.views.split(',') : null;
const DIAGNOSTICS = !!arg.diagnostics;
const SCRATCH = join(REPO, 'reports', 'tmp', 'hybrid-fidelity');
const SANDBOX = join(SCRATCH, `run-${TAG}`);
const FRAMES = join(SCRATCH, 'frames', TAG);
const OUT = join(REPO, 'reports', 'hybrid', 'fidelity');
const HEIGHT = { v1: 3.6, v2: 3.6, v3: 3.4, v4: 3.6 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const require = createRequire(join(REPO, 'package.json'));
const electronPath = require('electron');
const log = (...a) => console.log(`[fidelity ${new Date().toISOString().slice(11, 19)}]`, ...a);

// ─────────────────────────────────────────────────────────── sandbox
function junction(target, path) {
  rmSync(path, { recursive: true, force: true });
  symlinkSync(target, path, 'junction');
}

async function run(cmd, args, opts) {
  const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], ...opts });
  let out = '';
  child.stdout.on('data', (d) => (out += d));
  child.stderr.on('data', (d) => (out += d));
  const code = await new Promise((r) => child.on('exit', r));
  if (code !== 0) throw new Error(`${cmd} ${args.join(' ')} failed (${code})\n${out.slice(-2000)}`);
  return out;
}

async function prepareSandbox() {
  rmSync(SANDBOX, { recursive: true, force: true });
  mkdirSync(SANDBOX, { recursive: true });
  for (const p of ['src', 'tools', 'content', 'electron', 'index.html', 'desktop.html', 'vite.config.ts', 'tsconfig.json', 'package.json']) {
    if (existsSync(join(APP, p))) cpSync(join(APP, p), join(SANDBOX, p), { recursive: true });
  }
  if (existsSync(join(APP, 'approved'))) cpSync(join(APP, 'approved'), join(SANDBOX, 'approved'), { recursive: true });
  cpSync(join(APP, 'public'), join(SANDBOX, 'public'), { recursive: true, filter: (s) => WITH_FID || !s.endsWith('.fidelity.glb') });
  junction(join(REPO, 'node_modules'), join(SANDBOX, 'node_modules'));
  cpSync(join(REPO, 'tools', 'production', 'hybrid-fidelity-page.ts'), join(SANDBOX, 'src', '__fidelity.ts'));
  log('building the sandbox app (vite build)');
  await run(process.execPath, [join(REPO, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '--logLevel=error'], { cwd: SANDBOX });
  // after the build, so the 300 MB of GLBs are not copied into dist: the dev server serves these for the Studio-only model swap
  junction(join(REPO, 'assets', 'models_mesh'), join(SANDBOX, 'public', '_orig'));
  junction(join(REPO, 'public', 'assets', 'environment', 'tree-lab'), join(SANDBOX, 'public', '_lab'));
}

/** A solo scene: one tile, one tree, no creatures, no scatter, so every frame holds exactly the thing being compared. */
function writeSoloScene(tree) {
  const file = join(SANDBOX, 'content', 'scenes', 'forest-glade.json');
  const scene = JSON.parse(readFileSync(file, 'utf8'));
  scene.tiles = [{ id: 'mound', type: 'meadow', x: 0, z: 0, rot: 0, level: 0, slots: { c: { object: `hybrid_tree_${tree}`, rot: 0 } } }];
  scene.creatures = [];
  delete scene.compositions;
  if (scene.scatter) scene.scatter = { ...scene.scatter, density: 0 };
  writeFileSync(file, JSON.stringify(scene, null, 2));
}

// ─────────────────────────────────────────────────────────── devtools protocol
class Cdp {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map();
    ws.addEventListener('message', (e) => {
      const m = JSON.parse(e.data);
      const p = m.id && this.pending.get(m.id);
      if (p) { this.pending.delete(m.id); m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result); }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, timeout: 120000 });
    if (r.exceptionDetails) throw new Error(`page: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
    return r.result.value;
  }
}

async function connect(port, match) {
  for (let i = 0; i < 120; i++) {
    try {
      const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = pages.find((p) => p.type === 'page' && (!match || p.url.includes(match)));
      if (page) {
        const ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
        return new Cdp(ws);
      }
    } catch { /* not up yet */ }
    await sleep(500);
  }
  throw new Error(`no page on devtools port ${port}`);
}

// ─────────────────────────────────────────────────────────── views
/**
 * Matched cameras, all derived from the tree's own bounds so every variant of a tree sees identical pixels.
 * yaw/pitch are the rig's degrees; hv is the visible vertical extent in metres.
 */
function makeViews(b, full) {
  const H = b.max[1];
  const cx = (b.min[0] + b.max[0]) / 2, cz = (b.min[2] + b.max[2]) / 2;
  const R = Math.max(b.max[0] - b.min[0], b.max[2] - b.min[2]) / 2;
  const dirXZ = (yaw) => [Math.sin((yaw * Math.PI) / 180), Math.cos((yaw * Math.PI) / 180)];
  const rightXZ = (yaw) => [Math.cos((yaw * Math.PI) / 180), -Math.sin((yaw * Math.PI) / 180)];
  const around = { target: [cx, 0.5 * H, cz], hv: 1.45 * H };
  const v = [];
  const add = (name, group, yaw, pitch, target, hv, extra = {}) => v.push({ name, group, yaw, pitch, target, hv, ...extra });
  const yawName = (yaw) => `yaw${String(Math.floor(yaw)).padStart(3, '0')}${Number.isInteger(yaw) ? '' : 'p5'}`;
  for (const yaw of full ? Array.from({ length: 16 }, (_, k) => k * 22.5) : [0, 45, 90, 135, 180, 225, 270, 315]) add(yawName(yaw), 'rotation', yaw, 33, around.target, around.hv);
  if (DIAGNOSTICS) {
    add('half-view', 'midpoint', 11.25, 33, around.target, around.hv);
    add('half-view-zoom', 'midpoint', 11.25, 33, around.target, around.hv * 0.7);
    for (const [i, factor] of [3.0, 2.3, 1.7, 1.3, 1.7, 2.3, 3.0].entries()) {
      add(`lod${i}`, 'threshold', 45, 33, around.target, around.hv * factor);
    }
  }
  for (const p of [15, 55, 75]) add(`pitch${p}`, 'pitch', 45, p, around.target, around.hv);
  add('top', 'pitch', 45, 88, [cx, 0.5 * H, cz], 2.7 * R);
  for (const z of [2, 4, 8]) add(`zoom${z}`, 'zoom', 45, 33, [cx, 0.62 * H, cz], (1.45 * H) / z);
  const fd = dirXZ(45), fr = rightXZ(45);
  const crown = [cx + fd[0] * 0.55 * R, 0.68 * H, cz + fd[1] * 0.55 * R];
  add('foliage30', 'closeup', 45, 33, crown, 0.3 * H);
  add('foliage10', 'closeup', 45, 33, crown, 0.1 * H);
  add('trunk', 'closeup', 45, 33, [cx, 0.14 * H, cz], 0.3 * H);
  add('edge', 'closeup', 45, 33, [cx + fr[0] * 0.9 * R, 0.62 * H, cz + fr[1] * 0.9 * R], 0.3 * H);
  add('edge-wide', 'closeup', 45, 33, [cx + fr[0] * 0.8 * R, 0.62 * H, cz + fr[1] * 0.8 * R], 0.7 * H);
  // a creature standing at the trunk: the product's creature-focus cutaway opens a hole through whatever is in front of it
  for (const [name, yaw, pitch, y] of [['cut-a', 45, 33, 0.12], ['cut-b', 200, 33, 0.12], ['cut-c', 45, 20, 0.3]]) {
    add(name, 'cutaway', yaw, pitch, [cx, 0.45 * H, cz], 1.0 * H, { focus: [cx, y * H, cz], cut: true });
  }
  return { views: v, H, R, c: [cx, cz] };
}

// ─────────────────────────────────────────────────────────── capture of one tree on one surface
const STUDIO_VARIANTS = ['runtime', 'original', 'fidelity', 'billboard', 'multiview', 'blend', 'layered', 'auto'];
const NATIVE_VARIANTS = ['runtime', 'billboard', 'multiview', 'blend', 'layered', 'auto'];
const EXTRA = ['depth', 'reproject', 'cut-mesh', 'cut-sprite'];
const REPS = { runtime: 'mesh', original: 'mesh', fidelity: 'mesh', billboard: 'billboard', multiview: 'multiview', blend: 'blend', layered: 'layered', auto: 'auto', depth: 'blend', reproject: 'blend', 'cut-mesh': 'mesh', 'cut-sprite': 'multiview' };

async function captureTree(cdp, surface, tree, meta) {
  const studio = surface === 'studio';
  const driver = readFileSync(join(REPO, 'tools', 'production', 'hybrid-fidelity-driver.js'), 'utf8');
  await cdp.eval(driver);
  await cdp.eval('window.__fid.ready()');
  let info = await cdp.eval(`window.__fid.freeze(${JSON.stringify({ studio, pixelRatio: studio ? 1 : null })})`);
  // runtime mesh first: it defines the tree's bounds in the world
  await cdp.eval(`window.__fid.setRep('mesh')`);
  const b = await cdp.eval('window.__fid.bounds()');
  const { views, H, R, c } = makeViews(b, studio);
  const variants = [...(studio ? STUDIO_VARIANTS : NATIVE_VARIANTS), ...(DIAGNOSTICS ? EXTRA : [])].filter((v) => (v !== 'fidelity' || WITH_FID || existsSync(join(REPO, 'public/assets/environment/tree-lab', `tree_${tree}.fidelity.glb`))) && (!ONLY_VARIANTS || ONLY_VARIANTS.includes(v)));
  const viewList = views.filter((v) => (!ONLY_VIEWS || ONLY_VIEWS.includes(v.name)) && (studio || ['yaw045', 'yaw000', 'pitch75', 'zoom2', 'zoom4', 'foliage30', 'trunk', 'edge', 'cut-a'].includes(v.name) || /^yaw(000|045|090|180)$/.test(v.name)));
  const dir = join(FRAMES, surface, tree);
  const results = { tree, surface, info, bounds: b, H, R, center: c, variants: {}, models: {} };
  const save = (variant, name, dataUrl) => {
    const d = join(dir, variant);
    mkdirSync(d, { recursive: true });
    writeFileSync(join(d, `${name}.png`), Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));
  };
  const frame = async (variant, v) => {
    if (v.cut) await cdp.eval(`window.__fid.setFocus(${JSON.stringify(v.focus)})`);
    else await cdp.eval('window.__fid.setFocus(null)');
    const cam = await cdp.eval(`window.__fid.view(${JSON.stringify({ yaw: v.yaw, pitch: v.pitch, target: v.target, hv: v.hv, size: studio ? SIZE : null })})`);
    const data = await cdp.eval('window.__fid.settle(); window.__fid.capture()');
    const parts = await cdp.eval('window.__fid.parts()');
    save(variant, v.name, data);
    return { camera: cam.camera, parts };
  };
  // background plates: the same camera with the tree hidden give the exact silhouette mask of every variant
  await cdp.eval(`window.__fid.setRep('mesh')`);
  await cdp.eval('window.__fid.hideProps(true)');
  results.variants.bg = {};
  for (const v of viewList) results.variants.bg[v.name] = await frame('bg', v);
  await cdp.eval('window.__fid.hideProps(false)');

  if (studio) {
    results.models.original = await cdp.eval(`window.__fid.loadModel('original', '/_orig/tree_${tree}.glb', ${HEIGHT[tree]})`);
    const fid = variants.includes('fidelity') ? `/_lab/tree_${tree}.fidelity.glb` : null;
    if (fid) results.models.fidelity = await cdp.eval(`window.__fid.loadModel('fidelity', '${fid}', 0)`);
  }
  for (const variant of variants) {
    const t0 = Date.now();
    await cdp.eval('window.__fid.useModel(null)');
    const options = DIAGNOSTICS ? {
      cutaway: variant.startsWith('cut-'),
      depthAware: variant === 'depth' || variant === 'reproject',
      reproject: variant === 'reproject',
    } : null;
    const rep = await cdp.eval(`window.__fid.setRep(${JSON.stringify(REPS[variant])}, ${JSON.stringify(options)})`);
    if (variant === 'original' || variant === 'fidelity') await cdp.eval(`window.__fid.useModel('${variant}')`);
    results.variants[variant] = {};
    if (variant === 'runtime') {
      const textures = await cdp.eval('window.__fid.meshTextures()');
      if (!studio && WITH_FID && TAG !== 'legacy' && (!textures.length || !textures.every((dims) => dims.every(([width, height]) => width === 4096 && height === 4096)))) {
        throw new Error(`Native ${tree} lost one or more source maps: ${JSON.stringify(textures)}`);
      }
      results.variants[variant].textures = textures;
    }
    for (const v of viewList) {
      const r = await frame(variant, v);
      results.variants[variant][v.name] = r;
    }
    results.variants[variant].stats = await cdp.eval('window.__fid.stats()');
    results.variants[variant].tier = rep.tier;
    results.variants[variant].ms = Date.now() - t0;
    log(`${surface} ${tree} ${variant}: ${viewList.length} views in ${Date.now() - t0} ms`);
  }
  await cdp.eval('window.__fid.useModel(null)');
  results.views = viewList;
  results.infoAfter = await cdp.eval('window.__fid.info()');
  writeFileSync(join(FRAMES, surface, `${tree}.json`), JSON.stringify(results, null, 1));
  return results;
}

// ─────────────────────────────────────────────────────────── surfaces
async function runStudio() {
  const vitePort = 5390, cdpPort = 9391;
  const vite = spawn(process.execPath, [join(REPO, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', String(vitePort), '--strictPort', '--host', '127.0.0.1'], { cwd: SANDBOX, stdio: ['ignore', 'pipe', 'pipe'] });
  let viteOut = '';
  vite.stdout.on('data', (d) => (viteOut += d));
  vite.stderr.on('data', (d) => (viteOut += d));
  for (let i = 0; i < 60 && !/Local:/.test(viteOut); i++) await sleep(250);
  if (!/Local:/.test(viteOut)) throw new Error('vite dev server did not start\n' + viteOut);
  const url = `http://127.0.0.1:${vitePort}/`;
  let electron = null;
  const all = {};
  try {
    writeSoloScene(TREES[0]);
    electron = spawn(electronPath, [join(REPO, 'tools', 'production', 'hybrid-fidelity-electron.cjs'), `--url=${url}`, `--cdp=${cdpPort}`, `--user-data-dir=${join(SANDBOX, 'profile-studio')}`, `--size=${SIZE + 360}x${SIZE + 60}`], { stdio: ['ignore', 'pipe', 'pipe'] });
    const cdp = await connect(cdpPort, '127.0.0.1');
    await cdp.send('Page.enable');
    for (const tree of TREES) {
      writeSoloScene(tree);
      await sleep(800);
      await cdp.send('Page.navigate', { url });
      await sleep(2500);
      all[tree] = await captureTree(cdp, 'studio', tree);
    }
  } finally {
    electron?.kill();
    vite.kill();
  }
  return all;
}

async function runNative() {
  const cdpPort = 9392;
  let electron = null;
  const all = {};
  try {
    writeSoloScene(TREES[0]);
    electron = spawn(electronPath, [SANDBOX, `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${join(SANDBOX, 'profile-native')}`], { stdio: ['ignore', 'pipe', 'pipe'] });
    const cdp = await connect(cdpPort, 'desktop.html');
    await cdp.send('Page.enable');
    for (const tree of TREES) {
      writeSoloScene(tree);
      await sleep(800);
      await cdp.send('Page.reload', { ignoreCache: true });
      await sleep(2500);
      all[tree] = await captureTree(cdp, 'native', tree);
    }
  } finally {
    electron?.kill();
  }
  return all;
}

// ─────────────────────────────────────────────────────────── main
mkdirSync(FRAMES, { recursive: true });
mkdirSync(OUT, { recursive: true });
log(`app=${APP} tag=${TAG} trees=${TREES} surfaces=${SURFACES}`);
await prepareSandbox();
for (const s of SURFACES) {
  mkdirSync(join(FRAMES, s), { recursive: true });
  if (s === 'studio') await runStudio();
  else if (s === 'native') await runNative();
}
log('done; frames in', FRAMES);
process.exit(0);
