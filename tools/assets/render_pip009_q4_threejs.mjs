// Electron Three.js WebGL2 parity verification for PIP-009-q4-source.glb (Aurora Opal Gem Candidate C).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const require = createRequire(path.join(ROOT, 'package.json'));
const electronPath = require('electron');
const GLB_PATH = path.join(ROOT, 'assets/creature/variants/pipkin/PIP-009-celestip-q4/PIP-009-q4-source.glb');
const OUT_DIR = path.join(ROOT, 'assets/creature/collection-boards/pipkin/pip009-q4/threejs');
fs.mkdirSync(OUT_DIR, { recursive: true });

const HTML = `<!doctype html>
<html>
<head><meta charset="utf-8" /><style>html,body{margin:0;overflow:hidden;background:#dfd8d0;}canvas{display:block;width:680px;height:680px;}</style>
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script></head>
<body><script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
const { ipcRenderer } = require('electron');

async function run() {
  const W = 680, H = 680;
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#dfd8d0');
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.92;

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshStandardMaterial({ color: '#ede7df', roughness: 0.92 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const key = new THREE.DirectionalLight('#fff8ee', 2.45);
  key.position.set(-2.05, 2.35, 2.00);
  key.castShadow = true;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  scene.add(key);
  scene.add(new THREE.HemisphereLight('#e0efff', '#eadfd2', 0.92));
  const rim = new THREE.DirectionalLight('#fff6ff', 1.55);
  rim.position.set(0.55, 1.95, -2.30);
  scene.add(rim);

  const cam34 = new THREE.PerspectiveCamera(31, W / H, 0.05, 30);
  const yaw = -56 * Math.PI / 180, el = 12 * Math.PI / 180, dist = 2.05;
  cam34.position.set(Math.sin(yaw) * Math.cos(el) * dist, 0.36 + Math.sin(el) * dist, Math.cos(yaw) * Math.cos(el) * dist);
  cam34.lookAt(-0.02, 0.36, -0.02);

  const camEars = new THREE.PerspectiveCamera(28, W / H, 0.05, 30);
  camEars.position.set(-0.56, 0.84, 0.96);
  camEars.lookAt(0.0, 0.56, 0.0);

  const gltf = await new GLTFLoader().loadAsync('/pip009.glb');
  const root = gltf.scene;
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    if (o.name.includes('ear_') || o.name.includes('bud_') || o.name.includes('tail_')) {
      const mat = new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        color: 0xffffff,
        roughness: 0.055,
        metalness: 0.0,
        ior: 1.49,
        transmission: 0.88,
        thickness: 0.21,
        attenuationColor: new THREE.Color('#b8c4ff'),
        attenuationDistance: 0.22,
        dispersion: 0.28,
        specularIntensity: 1.0,
        specularColor: new THREE.Color('#ffffff'),
        clearcoat: 1.00,
        clearcoatRoughness: 0.018,
        iridescence: 1.00,
        iridescenceIOR: 1.48,
        iridescenceThicknessRange: [260, 540],
        envMapIntensity: 1.62,
      });
      if (o.geometry.attributes.color) {
        const col = o.geometry.attributes.color;
        const c = new THREE.Color();
        const clearTint = new THREE.Color('#f2f6ff');
        for (let i = 0; i < col.count; i++) {
          c.fromBufferAttribute(col, i).lerp(clearTint, 0.06);
          col.setXYZ(i, c.r, c.g, c.b);
        }
        col.needsUpdate = true;
      }
      o.material = mat;
    }
  });
  scene.add(root);

  renderer.render(scene, cam34);
  const b34 = renderer.domElement.toDataURL('image/png');
  renderer.render(scene, camEars);
  const bears = renderer.domElement.toDataURL('image/png');
  ipcRenderer.send('done', { b34, bears });
}
run().catch((e) => { console.error(e); ipcRenderer.send('err', String(e)); });
</script></body>
</html>`;

const server = http.createServer((req, res) => {
  if (req.url === '/') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(HTML); return; }
  if (req.url === '/pip009.glb') { res.writeHead(200, { 'Content-Type': 'model/gltf-binary' }); fs.createReadStream(GLB_PATH).pipe(res); return; }
  if (req.url.startsWith('/three/')) {
    const p = path.join(ROOT, 'node_modules', req.url);
    const ext = path.extname(p);
    res.writeHead(200, { 'Content-Type': ext === '.js' || ext === '.mjs' ? 'application/javascript' : 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
    return;
  }
  res.writeHead(404); res.end();
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();

const mainScript = `
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
app.whenReady().then(() => {
  const win = new BrowserWindow({
    width: 700, height: 700, show: false,
    webPreferences: { nodeIntegration: true, contextIsolation: false, webSecurity: false }
  });
  ipcMain.once('done', (_ev, d) => {
    fs.writeFileSync(${JSON.stringify(path.join(OUT_DIR, 'pip009_q4_threejs_34.png'))}, Buffer.from(d.b34.split(',')[1], 'base64'));
    fs.writeFileSync(${JSON.stringify(path.join(OUT_DIR, 'pip009_q4_threejs_ears.png'))}, Buffer.from(d.bears.split(',')[1], 'base64'));
    app.quit();
  });
  ipcMain.once('err', (_ev, msg) => { console.error(msg); process.exit(1); });
  win.loadURL('http://127.0.0.1:${port}/');
});
`;

const tmpMain = path.join(OUT_DIR, '_runner.cjs');
fs.writeFileSync(tmpMain, mainScript, 'utf8');
const child = spawn(electronPath, [tmpMain], { stdio: 'inherit' });
child.on('exit', (code) => {
  try { fs.unlinkSync(tmpMain); } catch {}
  server.close();
  console.log('Three.js render exit code:', code);
  process.exit(code ?? 0);
});
