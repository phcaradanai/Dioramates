// Electron Three.js WebGL2 parity verification for CUR-010-q4-source.glb (Candidate C Opal + Refined Lotus Crown).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const require = createRequire(path.join(ROOT, 'package.json'));
const electronPath = require('electron');
const GLB_PATH = path.join(ROOT, 'assets/creature/variants/curlet/CUR-010-aurorabloom-q4/CUR-010-q4-source.glb');
const OUT_DIR = path.join(ROOT, 'assets/creature/collection-boards/curlet/cur010-q4/threejs');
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
  const yaw = -52 * Math.PI / 180, el = 14 * Math.PI / 180, dist = 1.98;
  cam34.position.set(Math.sin(yaw) * Math.cos(el) * dist, 0.35 + Math.sin(el) * dist, Math.cos(yaw) * Math.cos(el) * dist);
  cam34.lookAt(0, 0.35, -0.04);

  const camCrown = new THREE.PerspectiveCamera(28, W / H, 0.05, 30);
  camCrown.position.set(-0.52, 0.80, 0.82);
  camCrown.lookAt(0.0, 0.59, -0.01);

  const camClose = new THREE.PerspectiveCamera(28, W / H, 0.05, 30);
  camClose.position.set(-0.34, 0.62, 0.86);
  camClose.lookAt(0.0, 0.44, 0.14);

  const gltf = await new GLTFLoader().loadAsync('/cur010.glb');
  const root = gltf.scene;
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    if (o.name.includes('lotus') || o.name.includes('tail_crystal') || o.name.includes('brow_')) {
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
      mat.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <color_fragment>',
          \`#include <color_fragment>
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.950, 0.965, 1.000), 0.060);\`
        );
      };
      mat.customProgramCacheKey = () => 'cur010_cand_c_opal';
      o.material = mat;
    } else if (o.name.includes('eye_')) {
      const old = o.material;
      o.material = new THREE.MeshPhysicalMaterial({
        map: old.map || null, color: 0xffffff, roughness: 0.08, metalness: 0.0, clearcoat: 0.92, clearcoatRoughness: 0.04,
      });
    } else if (o.name.includes('body')) {
      const old = o.material;
      o.material = new THREE.MeshPhysicalMaterial({
        map: old.map, roughnessMap: old.roughnessMap || null, roughness: 0.44, metalness: 0.0, sheen: 0.26, sheenRoughness: 0.55, clearcoat: 0.22, clearcoatRoughness: 0.28,
      });
    }
  });
  const box = new THREE.Box3().setFromObject(root);
  const sz = box.getSize(new THREE.Vector3());
  scene.add(root);

  renderer.render(scene, cam34);
  ipcRenderer.send('save-shot', { name: 'cur010_q4_threejs.png', data: renderer.domElement.toDataURL('image/png') });
  renderer.render(scene, camCrown);
  ipcRenderer.send('save-shot', { name: 'cur010_q4_threejs_crown.png', data: renderer.domElement.toDataURL('image/png') });
  renderer.render(scene, camClose);
  ipcRenderer.send('save-shot', { name: 'cur010_q4_threejs_closeup.png', data: renderer.domElement.toDataURL('image/png') });
  ipcRenderer.send('done', { ok: true, renderer: 'WebGL2', bbox_m: { x: +sz.x.toFixed(4), y: +sz.y.toFixed(4), z: +sz.z.toFixed(4) } });
}
run().catch((err) => ipcRenderer.send('done', { ok: false, error: String(err) }));
</script></body></html>`;

const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  if (url === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(HTML); return; }
  if (url === '/cur010.glb') { res.writeHead(200, { 'Content-Type': 'model/gltf-binary' }); fs.createReadStream(GLB_PATH).pipe(res); return; }
  if (url.startsWith('/three/')) {
    const fp = path.join(ROOT, 'node_modules', 'three', url.slice('/three/'.length));
    if (!fs.existsSync(fp)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': fp.endsWith('.js') ? 'application/javascript' : 'application/octet-stream' });
    fs.createReadStream(fp).pipe(res);
    return;
  }
  res.writeHead(404); res.end();
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const mainCode = `
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('fs'), path = require('path');
const outDir = ${JSON.stringify(OUT_DIR)};
app.whenReady().then(() => {
  const win = new BrowserWindow({ width: 700, height: 720, show: false, webPreferences: { nodeIntegration: true, contextIsolation: false } });
  ipcMain.on('save-shot', (_e, { name, data }) => {
    fs.writeFileSync(path.join(outDir, name), Buffer.from(data.replace(/^data:image\\/png;base64,/, ''), 'base64'));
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
child.on('exit', (code) => { fs.rmSync(mainFile, { force: true }); server.close(); process.exit(code ?? 0); });
