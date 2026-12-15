// Capture actual Three.js WebGL2 runtime evidence for nimbus-recovery-source.glb via Electron GPU.
// ZERO edits to src/ or content/. Reuses tools/assets/cur010_q1_threejs_runner.cjs.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const require = createRequire(path.join(ROOT, 'package.json'));
const electronPath = require('electron');
const GLB_PATH = path.join(ROOT, 'assets', 'creature', 'nimbus', 'recovery', 'nimbus-recovery-source.glb');
const OUT_DIR = path.join(ROOT, 'assets', 'creature', 'nimbus', 'recovery', 'runtime-threejs');
fs.mkdirSync(OUT_DIR, { recursive: true });

const HTML = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>html,body{margin:0;padding:0;overflow:hidden;background:#f7f0e7;}canvas{display:block;width:768px;height:600px;}</style>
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
  const W = 768, H = 600;
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: false });
  renderer.setSize(W, H, false);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.00;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#f7f0e7');
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.72;

  // Soft studio 3-point lighting matching Cycles preview
  const key = new THREE.DirectionalLight('#fffbf5', 1.65);
  key.position.set(-2.5, 3.0, 2.8);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -1.5; key.shadow.camera.right = 1.5; key.shadow.camera.top = 1.5; key.shadow.camera.bottom = -1.5;
  key.shadow.bias = -0.0004;
  scene.add(key);

  const hemi = new THREE.HemisphereLight('#f2f7ff', '#e8dfd4', 1.05);
  scene.add(hemi);

  const fill = new THREE.DirectionalLight('#eef4ff', 0.65);
  fill.position.set(2.8, 1.8, 2.2);
  scene.add(fill);

  const rim = new THREE.DirectionalLight('#ffffff', 0.75);
  rim.position.set(0.2, 2.4, -2.8);
  scene.add(rim);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 12),
    new THREE.ShadowMaterial({ opacity: 0.14 })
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

  // Matched camera (glTF is +Y up, front is +Z; yaw=-18°, el=7°, dist=2.30)
  const target = new THREE.Vector3(0, 0.28, 0);
  const dist = 2.30;
  const yaw = -18 * Math.PI / 180;
  const elC = 7 * Math.PI / 180;
  const cam = new THREE.PerspectiveCamera(26, W / H, 0.05, 50);
  cam.position.set(
    Math.sin(yaw) * Math.cos(elC) * dist,
    target.y + Math.sin(elC) * dist,
    Math.cos(yaw) * Math.cos(elC) * dist
  );
  cam.lookAt(target);

  // 1. Raw glTF MeshStandardMaterial render
  renderer.render(scene, cam);
  await ipcRenderer.invoke('save-png', 'threejs-raw-gltf.png', renderer.domElement.toDataURL('image/png'));

  // 2. Enhanced MeshPhysicalMaterial (velvet cloud sheen + glossy eye clearcoat)
  model.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const old = o.material;
    const mn = old.name || '';
    if (mn.includes('cloud_body')) {
      o.material = new THREE.MeshPhysicalMaterial({
        map: old.map,
        roughnessMap: old.roughnessMap,
        metalnessMap: old.metalnessMap,
        aoMap: old.aoMap,
        color: 0xffffff,
        roughness: 1.0,
        metalness: 0.0,
        sheen: 0.38,
        sheenRoughness: 0.85,
        sheenColor: new THREE.Color('#e8f4ff'),
      });
    } else if (mn.includes('eye_gloss')) {
      o.material = new THREE.MeshPhysicalMaterial({
        map: old.map,
        color: 0xffffff,
        roughness: 0.22,
        metalness: 0.0,
        clearcoat: 0.35,
        clearcoatRoughness: 0.12,
      });
    }
  });
  renderer.render(scene, cam);
  await ipcRenderer.invoke('save-png', 'threejs-physical-sheen.png', renderer.domElement.toDataURL('image/png'));

  // 3. Habitat-daylight Three.js render
  scene.background = new THREE.Color('#c2ddf2');
  key.color.set('#ffeed6');
  key.intensity = 2.45;
  key.position.set(-3.2, 3.8, 2.6);
  hemi.color.set('#d9ecfa');
  hemi.groundColor.set('#7fa368');
  hemi.intensity = 1.0;
  ground.material = new THREE.MeshStandardMaterial({ color: '#7ea664', roughness: 0.94, metalness: 0.0 });
  renderer.render(scene, cam);
  await ipcRenderer.invoke('save-png', 'threejs-habitat-daylight.png', renderer.domElement.toDataURL('image/png'));

  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  await ipcRenderer.invoke('done', {
    ok: true,
    renderer: renderer.capabilities.isWebGL2 ? 'WebGL2' : 'WebGL1',
    bbox_m: { x: +size.x.toFixed(4), y: +size.y.toFixed(4), z: +size.z.toFixed(4) },
  });
}

run().catch((e) => {
  console.error(e);
  ipcRenderer.invoke('done', { ok: false, error: String(e) });
});
</script>
</body>
</html>`;

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/' || urlPath === '/index.html') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(HTML);
    return;
  }
  if (urlPath === '/model.glb') {
    res.writeHead(200, { 'content-type': 'model/gltf-binary' });
    fs.createReadStream(GLB_PATH).pipe(res);
    return;
  }
  if (urlPath.startsWith('/three/')) {
    const file = path.join(ROOT, 'node_modules', urlPath.slice(1));
    if (fs.existsSync(file) && fs.statSync(file).isFile()) {
      const ext = path.extname(file);
      const mime = ext === '.js' ? 'application/javascript' : 'application/octet-stream';
      res.writeHead(200, { 'content-type': mime });
      fs.createReadStream(file).pipe(res);
      return;
    }
  }
  res.writeHead(404);
  res.end('not found');
});

server.listen(0, '127.0.0.1', () => {
  const port = server.address().port;
  const runner = path.join(ROOT, 'tools', 'assets', 'cur010_q1_threejs_runner.cjs');
  const child = spawn(electronPath, [runner, `--url=http://127.0.0.1:${port}/`, `--out=${OUT_DIR}`], {
    stdio: 'inherit',
  });
  child.on('exit', (code) => {
    server.close();
    process.exit(code ?? 0);
  });
});
