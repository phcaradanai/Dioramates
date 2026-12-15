// Electron WebGL2 verification: load all 60 staged runtime GLBs from dist/assets/creature/variants/
// and render a 2x4 runtime check of approved + provisional Legendary pilots.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const require = createRequire(path.join(ROOT, 'package.json'));
const electronPath = require('electron');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, 'reports/art-production/runtime-60-variants-manifest.json'), 'utf8'));
const OUT_DIR = path.join(ROOT, 'reports/tmp/handoff-shots');
fs.mkdirSync(OUT_DIR, { recursive: true });

const SAMPLE_IDS = ['CUR-001', 'CUR-010', 'PIP-009', 'PUD-009', 'CIN-008', 'NIM-008', 'NOC-008', 'GRU-008'];
const VARIANT_URLS = MANIFEST.variants.map((v) => ({ id: v.id, url: '/' + v.runtimeGlbUrl, preset: v.materialPreset }));

const HTML = `<!doctype html>
<html>
<head><meta charset="utf-8" /><style>html,body{margin:0;overflow:hidden;background:#e8e2d9;}</style>
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script></head>
<body><script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
const { ipcRenderer } = require('electron');

const VARIANTS = ${JSON.stringify(VARIANT_URLS)};
const SAMPLES = new Set(${JSON.stringify(SAMPLE_IDS)});

async function run() {
  const W = 512, H = 512;
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.02;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e8e2d9');
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.92;
  const key = new THREE.DirectionalLight('#fff8ee', 2.4);
  key.position.set(-2.0, 2.3, 2.0);
  scene.add(key);
  scene.add(new THREE.HemisphereLight('#e0efff', '#eadfd2', 0.95));

  const cam = new THREE.PerspectiveCamera(32, 1, 0.05, 30);
  const yaw = -48 * Math.PI / 180, el = 14 * Math.PI / 180, dist = 2.1;
  cam.position.set(Math.sin(yaw) * Math.cos(el) * dist, 0.36 + Math.sin(el) * dist, Math.cos(yaw) * Math.cos(el) * dist);
  cam.lookAt(0, 0.36, 0);

  const loader = new GLTFLoader();
  let loaded = 0;
  const errors = [];
  const shots = {};

  for (const v of VARIANTS) {
    try {
      const gltf = await loader.loadAsync(v.url);
      let meshes = 0;
      gltf.scene.traverse((o) => { if (o.isMesh) meshes++; });
      if (meshes === 0) throw new Error('0 meshes');
      loaded++;
      if (SAMPLES.has(v.id)) {
        scene.add(gltf.scene);
        renderer.render(scene, cam);
        shots[v.id] = renderer.domElement.toDataURL('image/png');
        scene.remove(gltf.scene);
      }
    } catch (e) {
      errors.push(v.id + ': ' + String(e));
    }
  }
  ipcRenderer.send('done', { loaded, total: VARIANTS.length, errors, shots });
}
run().catch((e) => ipcRenderer.send('done', { loaded: 0, total: VARIANTS.length, errors: [String(e)], shots: {} }));
</script></body>
</html>`;

const server = http.createServer((req, res) => {
  if (req.url === '/') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(HTML); return; }
  if (req.url.startsWith('/three/')) {
    const p = path.join(ROOT, 'node_modules', req.url);
    res.writeHead(200, { 'Content-Type': req.url.endsWith('.js') || req.url.endsWith('.mjs') ? 'application/javascript' : 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
    return;
  }
  if (req.url.startsWith('/assets/')) {
    const p = path.join(ROOT, 'dist', req.url);
    if (!fs.existsSync(p)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': 'model/gltf-binary' });
    fs.createReadStream(p).pipe(res);
    return;
  }
  res.writeHead(404); res.end();
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const { port } = server.address();

const tmpRunner = path.join(OUT_DIR, '_verify60.cjs');
fs.writeFileSync(tmpRunner, `
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
app.whenReady().then(() => {
  const win = new BrowserWindow({ width: 540, height: 540, show: false, webPreferences: { nodeIntegration: true, contextIsolation: false, webSecurity: false } });
  ipcMain.once('done', (_e, res) => {
    for (const [id, dataUrl] of Object.entries(res.shots)) {
      fs.writeFileSync(path.join(${JSON.stringify(OUT_DIR)}, id + '_webgl2.png'), Buffer.from(dataUrl.split(',')[1], 'base64'));
    }
    console.log(JSON.stringify({ loaded: res.loaded, total: res.total, errors: res.errors, shots: Object.keys(res.shots) }));
    app.exit(res.errors.length === 0 && res.loaded === res.total ? 0 : 1);
  });
  win.loadURL('http://127.0.0.1:${port}/');
});
`, 'utf8');

const child = spawn(electronPath, [tmpRunner], { stdio: 'inherit' });
child.on('exit', (code) => {
  try { fs.unlinkSync(tmpRunner); } catch {}
  server.close();
  process.exit(code ?? 1);
});
