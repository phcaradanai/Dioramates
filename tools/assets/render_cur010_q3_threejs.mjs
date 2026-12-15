// Electron Three.js WebGL2 runtime parity check for CUR-010-q3-source.glb (zero edits to src/).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const require = createRequire(path.join(ROOT, 'package.json'));
const electronPath = require('electron');
const GLB_PATH = path.join(ROOT, 'assets', 'creature', 'variants', 'curlet', 'CUR-010-aurorabloom-q3', 'CUR-010-q3-source.glb');
const OUT_DIR = path.join(ROOT, 'assets', 'creature', 'variants', 'curlet', 'CUR-010-aurorabloom-q3', 'runtime-threejs');
fs.mkdirSync(OUT_DIR, { recursive: true });

const HTML = `<!doctype html>
<html>
<head><meta charset="utf-8" /><style>html,body{margin:0;overflow:hidden;background:#faf4ec;}canvas{display:block;width:680px;height:680px;}</style>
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
  scene.background = new THREE.Color('#faf4ec');
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.80;

  const key = new THREE.DirectionalLight('#fff8ee', 2.0);
  key.position.set(-2.5, 3.0, 2.2); key.castShadow = true; scene.add(key);
  scene.add(new THREE.HemisphereLight('#eef5ff', '#eadfd2', 1.1));
  const rim = new THREE.DirectionalLight('#f8f2ff', 0.9);
  rim.position.set(1.5, 2.2, -2.5); scene.add(rim);

  const gltf = await new GLTFLoader().loadAsync('/model.glb');
  const model = gltf.scene;
  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  scene.add(model);

  const target = new THREE.Vector3(0, 0.35, -0.04);
  const dist = 1.96, yaw = -52 * Math.PI / 180, el = 14 * Math.PI / 180;
  const cam = new THREE.PerspectiveCamera(31, 1, 0.05, 50);
  cam.position.set(Math.sin(yaw)*Math.cos(el)*dist, target.y+Math.sin(el)*dist, Math.cos(yaw)*Math.cos(el)*dist);
  cam.lookAt(target);

  renderer.render(scene, cam);
  await ipcRenderer.invoke('save-png', 'q3-threejs-raw.png', renderer.domElement.toDataURL('image/png'));

  model.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mn = o.material.name || '';
    if (mn.includes('Crystal')) {
      o.material = new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        color: 0xffffff,
        roughness: 0.08,
        metalness: 0.0,
        ior: 1.49,
        transmission: 0.52,
        thickness: 0.14,
        clearcoat: 0.94,
        clearcoatRoughness: 0.04,
        iridescence: 0.65,
        iridescenceIOR: 1.38,
        flatShading: true,
      });
    } else if (mn.includes('Body')) {
      o.material = new THREE.MeshPhysicalMaterial({
        map: o.material.map,
        roughnessMap: o.material.roughnessMap,
        color: 0xffffff,
        roughness: 1.0,
        metalness: 0.0,
        sheen: 0.28,
        sheenColor: new THREE.Color('#eef7f8'),
        clearcoat: 0.22,
        clearcoatRoughness: 0.28,
      });
    }
  });
  renderer.render(scene, cam);
  await ipcRenderer.invoke('save-png', 'q3-threejs-physical.png', renderer.domElement.toDataURL('image/png'));

  const box = new THREE.Box3().setFromObject(model);
  const sz = box.getSize(new THREE.Vector3());
  await ipcRenderer.invoke('done', { ok: true, renderer: renderer.capabilities.isWebGL2 ? 'WebGL2' : 'WebGL1', bbox_m: { x: +sz.x.toFixed(4), y: +sz.y.toFixed(4), z: +sz.z.toFixed(4) } });
}
run().catch((e) => ipcRenderer.invoke('done', { ok: false, error: String(e) }));
</script></body></html>`;

const server = http.createServer((req, res) => {
  const u = (req.url || '/').split('?')[0];
  if (u === '/' || u === '/index.html') { res.writeHead(200, {'content-type':'text/html; charset=utf-8'}); res.end(HTML); return; }
  if (u === '/model.glb') { res.writeHead(200, {'content-type':'model/gltf-binary'}); fs.createReadStream(GLB_PATH).pipe(res); return; }
  if (u.startsWith('/three/')) {
    const f = path.join(ROOT, 'node_modules', u.slice(1));
    if (fs.existsSync(f)) { res.writeHead(200, {'content-type':'application/javascript'}); fs.createReadStream(f).pipe(res); return; }
  }
  res.writeHead(404); res.end('not found');
});
server.listen(0, '127.0.0.1', () => {
  const runner = path.join(ROOT, 'tools', 'assets', 'cur010_q1_threejs_runner.cjs');
  const child = spawn(electronPath, [runner, `--url=http://127.0.0.1:${server.address().port}/`, `--out=${OUT_DIR}`], { stdio: 'inherit' });
  child.on('exit', (code) => { server.close(); process.exit(code ?? 0); });
});
