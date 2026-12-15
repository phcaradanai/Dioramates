// Electron Three.js WebGL2 runtime parity check for all 7 Legendary R2/Q4 GLBs (zero edits to src/).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const require = createRequire(path.join(ROOT, 'package.json'));
const electronPath = require('electron');
const OUT_DIR = path.join(ROOT, 'assets', 'creature', 'collection-boards', 'master-r2', 'threejs');
fs.mkdirSync(OUT_DIR, { recursive: true });

const MODELS = [
  { tag: 'CUR-010', glb: path.join(ROOT, 'assets/creature/variants/curlet/CUR-010-aurorabloom-q4/CUR-010-q4-source.glb') },
  { tag: 'PIP-009', glb: path.join(ROOT, 'assets/creature/variants/pipkin/PIP-009-celestip-r2/PIP-009-r2-source.glb') },
  { tag: 'PUD-009', glb: path.join(ROOT, 'assets/creature/variants/puddlim/PUD-009-pearlescent-r2/PUD-009-r2-source.glb') },
  { tag: 'CIN-008', glb: path.join(ROOT, 'assets/creature/variants/cinderpuff/CIN-008-solstice-r2/CIN-008-r2-source.glb') },
  { tag: 'NOC-008', glb: path.join(ROOT, 'assets/creature/variants/noctule/NOC-008-nyxora-r2/NOC-008-r2-source.glb') },
  { tag: 'GRU-008', glb: path.join(ROOT, 'assets/creature/variants/grubbin/GRU-008-royal-amber-r2/GRU-008-r2-source.glb') },
  { tag: 'NIM-008', glb: path.join(ROOT, 'assets/creature/variants/nimbus/NIM-008-nebuloom-r2/NIM-008-r2-source.glb') },
];

const HTML = `<!doctype html>
<html>
<head><meta charset="utf-8" /><style>html,body{margin:0;overflow:hidden;background:#faf4ec;}canvas{display:block;width:540px;height:540px;}</style>
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script></head>
<body><script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
const { ipcRenderer } = require('electron');

async function run() {
  const W = 540, H = 540;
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

  const camera = new THREE.PerspectiveCamera(32, W / H, 0.05, 30);
  const yaw = -50 * Math.PI / 180, el = 14 * Math.PI / 180, dist = 2.18;
  camera.position.set(Math.sin(yaw) * Math.cos(el) * dist, 0.35 + Math.sin(el) * dist, Math.cos(yaw) * Math.cos(el) * dist);
  camera.lookAt(0, 0.35, -0.02);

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
      const nm = o.name.toLowerCase();
      if (nm.includes('eye_')) {
        const old = o.material;
        o.material = new THREE.MeshPhysicalMaterial({
          map: old.map || null,
          color: old.map ? 0xffffff : old.color,
          roughness: 0.08,
          metalness: 0.0,
          clearcoat: 0.92,
          clearcoatRoughness: 0.04,
        });
      } else if (nm.includes('lotus') || nm.includes('crystal') || nm.includes('brow_') || nm.includes('plate_') || nm.includes('horn_') || nm.includes('c_')) {
        o.material = new THREE.MeshPhysicalMaterial({
          vertexColors: true,
          roughness: 0.08,
          metalness: 0.0,
          ior: 1.48,
          transmission: 0.22,
          thickness: 0.22,
          clearcoat: 0.92,
          clearcoatRoughness: 0.04,
          iridescence: 0.60,
          iridescenceIOR: 1.46,
          flatShading: nm.includes('lotus') || nm.includes('crystal') || nm.includes('plate_') || nm.includes('brow_'),
        });
      }
    });
    const box = new THREE.Box3().setFromObject(root);
    const sz = box.getSize(new THREE.Vector3());
    results[tag] = { x: +sz.x.toFixed(4), y: +sz.y.toFixed(4), z: +sz.z.toFixed(4) };
    scene.add(root);
    renderer.render(scene, camera);
    ipcRenderer.send('save-shot', { tag, dataUrl: renderer.domElement.toDataURL('image/png') });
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
  const win = new BrowserWindow({ width: 560, height: 580, show: false, webPreferences: { nodeIntegration: true, contextIsolation: false } });
  ipcMain.on('save-shot', (_e, { tag, dataUrl }) => {
    fs.writeFileSync(path.join(outDir, tag + '_threejs.png'), Buffer.from(dataUrl.replace(/^data:image\\/png;base64,/, ''), 'base64'));
  });
  ipcMain.on('done', (_e, payload) => {
    fs.writeFileSync(path.join(outDir, 'threejs-legendaries-report.json'), JSON.stringify(payload, null, 2));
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
