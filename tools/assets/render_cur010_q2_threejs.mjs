// Capture actual Three.js WebGL2 runtime evidence for CUR-010-q2-source.glb via Electron GPU.
// ZERO edits to src/ or content/. Reuses tools/assets/cur010_q1_threejs_runner.cjs.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const require = createRequire(path.join(ROOT, 'package.json'));
const electronPath = require('electron');
const OUT_DIR = path.join(ROOT, 'assets', 'creature', 'variants', 'curlet', 'CUR-010-aurorabloom-q2', 'runtime-threejs');
fs.mkdirSync(OUT_DIR, { recursive: true });

const HTML = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>html,body{margin:0;padding:0;overflow:hidden;background:#fdf6ee;}canvas{display:block;width:768px;height:768px;}</style>
<script type="importmap">
{
  "imports": {
    "three": "/three/build/three.module.js",
    "three/addons/": "/three/examples/jsm/"
  }
}
</script>
</head>
<body>
<script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
const { ipcRenderer } = require('electron');

async function run() {
  const W = 768, H = 768;
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: false });
  renderer.setSize(W, H, false);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#f6efe6');
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.78;

  // Habitat-like Morning/Noon lighting matching content/environment.json
  const sun = new THREE.DirectionalLight('#fff6e8', 2.4);
  const az = 220 * Math.PI / 180, el = 46 * Math.PI / 180;
  sun.position.set(Math.sin(az) * Math.cos(el) * 8, Math.sin(el) * 8, Math.cos(az) * Math.cos(el) * 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -2; sun.shadow.camera.right = 2; sun.shadow.camera.top = 2; sun.shadow.camera.bottom = -2;
  sun.shadow.bias = -0.0004;
  scene.add(sun);

  const hemi = new THREE.HemisphereLight('#d9ecfa', '#c2d4b4', 1.08);
  scene.add(hemi);

  const fill = new THREE.DirectionalLight('#eef2ff', 0.85);
  fill.position.set(4, 2.5, 4);
  scene.add(fill);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 10),
    new THREE.ShadowMaterial({ opacity: 0.16 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync('/model.glb');
  const model = gltf.scene;
  model.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  scene.add(model);

  // Reference-matched camera (yaw=-52°, el=14°, dist=1.98)
  const target = new THREE.Vector3(0, 0.35, -0.06);
  const dist = 1.98;
  const yaw = -52 * Math.PI / 180;
  const elC = 14 * Math.PI / 180;
  const cam = new THREE.PerspectiveCamera(31, 1, 0.05, 50);
  cam.position.set(
    Math.sin(yaw) * Math.cos(elC) * dist,
    target.y + Math.sin(elC) * dist,
    Math.cos(yaw) * Math.cos(elC) * dist
  );
  cam.lookAt(target);

  // 1. Raw unmodified glTF render
  renderer.render(scene, cam);
  await ipcRenderer.invoke('save-png', 'threejs-raw-gltf.png', renderer.domElement.toDataURL('image/png'));

  // 2. Enhanced MeshPhysicalMaterial runtime render (luminous opal crystals + silky pearl body!)
  model.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mn = o.material.name || '';
    if (mn.includes('Crystal')) {
      o.material = new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        color: 0xffffff,
        roughness: 0.15,
        metalness: 0.0,
        ior: 1.48,
        transmission: 0.24,
        thickness: 0.16,
        clearcoat: 0.88,
        clearcoatRoughness: 0.06,
        iridescence: 0.65,
        iridescenceIOR: 1.45,
        envMapIntensity: 1.15,
      });
    } else if (mn.includes('Body')) {
      const old = o.material;
      o.material = new THREE.MeshPhysicalMaterial({
        map: old.map,
        roughnessMap: old.roughnessMap,
        roughness: 1.0,
        metalness: 0.0,
        clearcoat: 0.18,
        clearcoatRoughness: 0.28,
        sheen: 0.30,
        sheenColor: new THREE.Color('#f4f9ff'),
        iridescence: 0.48,
        iridescenceIOR: 1.42,
        envMapIntensity: 0.90,
      });
    }
  });
  renderer.render(scene, cam);
  await ipcRenderer.invoke('save-png', 'threejs-enhanced-physical.png', renderer.domElement.toDataURL('image/png'));

  await ipcRenderer.invoke('done', { ok: true, renderer: renderer.capabilities.isWebGL2 ? 'WebGL2' : 'WebGL1' });
}
run().catch((err) => ipcRenderer.invoke('done', { ok: false, error: String(err) }));
</script>
</body>
</html>`;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.json': 'application/json',
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/' || urlPath === '/index.html') {
    res.writeHead(200, { 'Content-Type': MIME['.html'] });
    res.end(HTML);
    return;
  }
  if (urlPath === '/model.glb') {
    const p = path.join(ROOT, 'assets', 'creature', 'variants', 'curlet', 'CUR-010-aurorabloom-q2', 'CUR-010-q2-source.glb');
    res.writeHead(200, { 'Content-Type': MIME['.glb'] });
    fs.createReadStream(p).pipe(res);
    return;
  }
  if (urlPath.startsWith('/three/')) {
    const rel = urlPath.slice('/three/'.length);
    const p = path.join(ROOT, 'node_modules', 'three', rel);
    if (fs.existsSync(p)) {
      res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
      fs.createReadStream(p).pipe(res);
      return;
    }
  }
  res.writeHead(404);
  res.end('Not found');
});

server.listen(0, '127.0.0.1', () => {
  const port = server.address().port;
  const runner = path.join(ROOT, 'tools', 'assets', 'cur010_q1_threejs_runner.cjs');
  const child = spawn(electronPath, [runner, `--url=http://127.0.0.1:${port}/`, `--out=${OUT_DIR}`], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (d) => process.stdout.write(d));
  child.stderr.on('data', (d) => process.stderr.write(d));
  child.on('exit', (code) => {
    server.close();
    process.exit(code ?? 0);
  });
});
