// Electron Three.js WebGL2 runtime parity renders for Curlet Batch C1 (zero edits to src/).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const require = createRequire(path.join(ROOT, 'package.json'));
const electronPath = require('electron');
const OUT_DIR = path.join(ROOT, 'assets', 'creature', 'collection-boards', 'curlet', 'batch-c1', 'threejs');
fs.mkdirSync(OUT_DIR, { recursive: true });

const MODELS = [
  { tag: 'cur010_q4', glb: path.join(ROOT, 'assets/creature/variants/curlet/CUR-010-aurorabloom-q4/CUR-010-q4-source.glb') },
  { tag: 'cur002_r2', glb: path.join(ROOT, 'assets/creature/variants/curlet/CUR-002-beanlet-r2/CUR-002-r2-source.glb') },
  { tag: 'cur003_r2', glb: path.join(ROOT, 'assets/creature/variants/curlet/CUR-003-berrybud-r2/CUR-003-r2-source.glb') },
];

const HTML = `<!doctype html>
<html>
<head><meta charset="utf-8" /><style>html,body{margin:0;overflow:hidden;background:#faf4ec;}canvas{display:block;width:600px;height:600px;}</style>
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script></head>
<body><script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
const { ipcRenderer } = require('electron');

async function run() {
  const W = 600, H = 600;
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#faf4ec');
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.80;

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshStandardMaterial({ color: '#f3ece2', roughness: 0.94 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const key = new THREE.DirectionalLight('#fff8ee', 2.0);
  key.position.set(-2.2, 2.5, 1.8);
  key.castShadow = true;
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.025;
  scene.add(key);
  const fill = new THREE.DirectionalLight('#eef4ff', 0.95);
  fill.position.set(2.2, 1.4, 1.6);
  scene.add(fill);
  const rim = new THREE.DirectionalLight('#faf6ff', 1.15);
  rim.position.set(0.2, 1.9, -2.3);
  scene.add(rim);

  const camera = new THREE.PerspectiveCamera(31, W / H, 0.05, 30);
  const yaw = -52 * Math.PI / 180, el = 14 * Math.PI / 180, dist = 1.98;
  camera.position.set(Math.sin(yaw) * Math.cos(el) * dist, 0.35 + Math.sin(el) * dist, Math.cos(yaw) * Math.cos(el) * dist);
  camera.lookAt(0, 0.35, -0.04);

  const loader = new GLTFLoader();
  const tags = ${JSON.stringify(MODELS.map((m) => m.tag))};
  const results = {};
  for (const tag of tags) {
    const gltf = await loader.loadAsync('/glb/' + tag + '.glb');
    const root = gltf.scene;
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      if (tag === 'cur010_q4' && o.name.includes('lotus') || tag === 'cur010_q4' && o.name.includes('tail_crystal') || tag === 'cur010_q4' && o.name.includes('brow_')) {
        o.material = new THREE.MeshPhysicalMaterial({
          vertexColors: true,
          roughness: 0.08,
          metalness: 0.0,
          ior: 1.48,
          transmission: 0.20,
          thickness: 0.22,
          clearcoat: 0.92,
          clearcoatRoughness: 0.04,
          iridescence: 0.60,
          iridescenceIOR: 1.46,
          flatShading: true,
        });
      } else if (o.name.includes('eye_')) {
        const old = o.material;
        o.material = new THREE.MeshPhysicalMaterial({
          map: old.map || null,
          color: old.map ? 0xffffff : old.color,
          roughness: 0.08,
          metalness: 0.0,
          clearcoat: 0.92,
          clearcoatRoughness: 0.04,
        });
      } else if (tag === 'cur010_q4' && o.name.includes('body')) {
        const old = o.material;
        o.material = new THREE.MeshPhysicalMaterial({
          map: old.map,
          roughnessMap: old.roughnessMap || null,
          roughness: 0.44,
          metalness: 0.0,
          sheen: 0.26,
          sheenRoughness: 0.55,
          clearcoat: 0.22,
          clearcoatRoughness: 0.28,
        });
      }
    });
    const box = new THREE.Box3().setFromObject(root);
    const sz = box.getSize(new THREE.Vector3());
    results[tag] = { x: +sz.x.toFixed(4), y: +sz.y.toFixed(4), z: +sz.z.toFixed(4) };
    scene.add(root);
    renderer.render(scene, camera);
    const dataUrl = renderer.domElement.toDataURL('image/png');
    ipcRenderer.send('save-shot', { tag, dataUrl });
    scene.remove(root);
  }
  ipcRenderer.send('done', { ok: true, renderer: 'WebGL2', bboxes: results });
}
run().catch((err) => ipcRenderer.send('done', { ok: false, error: String(err) }));
</script></body></html>`;

const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  if (url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(HTML);
    return;
  }
  if (url.startsWith('/glb/')) {
    const tag = path.basename(url, '.glb');
    const item = MODELS.find((m) => m.tag === tag);
    if (!item) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': 'model/gltf-binary' });
    fs.createReadStream(item.glb).pipe(res);
    return;
  }
  if (url.startsWith('/three/')) {
    const rel = url.slice('/three/'.length);
    const fp = path.join(ROOT, 'node_modules', 'three', rel);
    if (!fs.existsSync(fp)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': fp.endsWith('.js') ? 'application/javascript' : 'application/octet-stream' });
    fs.createReadStream(fp).pipe(res);
    return;
  }
  res.writeHead(404);
  res.end();
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const mainCode = `
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('fs'), path = require('path');
const outDir = ${JSON.stringify(OUT_DIR)};
app.whenReady().then(() => {
  const win = new BrowserWindow({ width: 620, height: 640, show: false, webPreferences: { nodeIntegration: true, contextIsolation: false } });
  ipcMain.on('save-shot', (_e, { tag, dataUrl }) => {
    const buf = Buffer.from(dataUrl.replace(/^data:image\\/png;base64,/, ''), 'base64');
    fs.writeFileSync(path.join(outDir, tag + '_threejs.png'), buf);
  });
  ipcMain.on('done', (_e, payload) => {
    console.log('@@THREEJS@@' + JSON.stringify(payload));
    app.quit();
  });
  win.loadURL('http://127.0.0.1:${port}/');
});
`;
const mainFile = path.join(OUT_DIR, '_electron_main.cjs');
fs.writeFileSync(mainFile, mainCode);

const child = spawn(electronPath, [mainFile], { stdio: 'inherit' });
child.on('exit', (code) => {
  fs.rmSync(mainFile, { force: true });
  server.close();
  process.exit(code ?? 0);
});
