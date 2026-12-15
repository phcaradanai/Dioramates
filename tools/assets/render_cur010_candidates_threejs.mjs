// Electron Three.js WebGL2 identical-rig comparison for CUR-010 Crystal Optical-Clarity Candidates A, B, C.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const require = createRequire(path.join(ROOT, 'package.json'));
const electronPath = require('electron');
const CAND_DIR = path.join(ROOT, 'assets/creature/collection-boards/curlet/cur010-q4/candidates');
const OUT_DIR = path.join(CAND_DIR, 'threejs');
fs.mkdirSync(OUT_DIR, { recursive: true });

const GLB_MAP = {
  base: path.join(ROOT, 'assets/creature/variants/curlet/CUR-010-aurorabloom-q4/CUR-010-q4-source.glb'),
  cand_a: path.join(CAND_DIR, 'CUR-010-q4-cand_a.glb'),
  cand_b: path.join(CAND_DIR, 'CUR-010-q4-cand_b.glb'),
  cand_c: path.join(CAND_DIR, 'CUR-010-q4-cand_c.glb'),
};

const SPECS = {
  base: {
    roughness: 0.08, ior: 1.48, transmission: 0.58, thickness: 0.14,
    attenuationColor: '#ffffff', attenuationDistance: 100.0, dispersion: 0.0,
    clearcoat: 0.90, clearcoatRoughness: 0.05, iridescence: 0.85, iridescenceIOR: 1.46,
    iridescenceRange: [220, 480], envMapIntensity: 1.35, clearMix: 0.0, clearVec: [0.96, 0.97, 1.0],
  },
  cand_a: {
    roughness: 0.045, ior: 1.50, transmission: 0.85, thickness: 0.22,
    attenuationColor: '#aebcff', attenuationDistance: 0.20, dispersion: 0.24,
    clearcoat: 1.00, clearcoatRoughness: 0.020, iridescence: 0.82, iridescenceIOR: 1.44,
    iridescenceRange: [220, 480], envMapIntensity: 1.55, clearMix: 0.0, clearVec: [0.94, 0.96, 1.0],
  },
  cand_b: {
    roughness: 0.022, ior: 1.55, transmission: 0.92, thickness: 0.20,
    attenuationColor: '#c4d8ff', attenuationDistance: 0.26, dispersion: 0.38,
    clearcoat: 1.00, clearcoatRoughness: 0.012, iridescence: 0.88, iridescenceIOR: 1.43,
    iridescenceRange: [190, 450], envMapIntensity: 1.70, clearMix: 0.12, clearVec: [0.96, 0.975, 1.0],
  },
  cand_c: {
    roughness: 0.055, ior: 1.49, transmission: 0.88, thickness: 0.21,
    attenuationColor: '#b8c4ff', attenuationDistance: 0.22, dispersion: 0.28,
    clearcoat: 1.00, clearcoatRoughness: 0.018, iridescence: 1.00, iridescenceIOR: 1.48,
    iridescenceRange: [260, 540], envMapIntensity: 1.62, clearMix: 0.06, clearVec: [0.95, 0.965, 1.0],
  },
};

const HTML = `<!doctype html>
<html>
<head><meta charset="utf-8" /><style>html,body{margin:0;overflow:hidden;background:#dfd8d0;}canvas{display:block;width:680px;height:680px;}</style>
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script></head>
<body><script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
const { ipcRenderer } = require('electron');

const SPECS = ${JSON.stringify(SPECS)};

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

  const camClose = new THREE.PerspectiveCamera(28, W / H, 0.05, 30);
  camClose.position.set(-0.34, 0.62, 0.86);
  camClose.lookAt(0.0, 0.44, 0.14);

  const camCrown = new THREE.PerspectiveCamera(28, W / H, 0.05, 30);
  camCrown.position.set(-0.52, 0.80, 0.82);
  camCrown.lookAt(0.0, 0.59, -0.01);

  const loader = new GLTFLoader();
  for (const tag of ['base', 'cand_a', 'cand_b', 'cand_c']) {
    const gltf = await loader.loadAsync('/glb/' + tag);
    const root = gltf.scene;
    const sp = SPECS[tag];
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      if (o.name.includes('lotus') || o.name.includes('tail_crystal') || o.name.includes('brow_')) {
        const mat = new THREE.MeshPhysicalMaterial({
          vertexColors: true,
          color: 0xffffff,
          roughness: sp.roughness,
          metalness: 0.0,
          ior: sp.ior,
          transmission: sp.transmission,
          thickness: sp.thickness,
          attenuationColor: new THREE.Color(sp.attenuationColor),
          attenuationDistance: sp.attenuationDistance,
          dispersion: sp.dispersion,
          specularIntensity: 1.0,
          specularColor: new THREE.Color('#ffffff'),
          clearcoat: sp.clearcoat,
          clearcoatRoughness: sp.clearcoatRoughness,
          iridescence: sp.iridescence,
          iridescenceIOR: sp.iridescenceIOR,
          iridescenceThicknessRange: sp.iridescenceRange,
          envMapIntensity: sp.envMapIntensity,
        });
        if (sp.clearMix > 0) {
          const mixFactor = sp.clearMix.toFixed(3);
          const cv = sp.clearVec.map((x) => x.toFixed(3)).join(', ');
          mat.onBeforeCompile = (shader) => {
            shader.fragmentShader = shader.fragmentShader.replace(
              '#include <color_fragment>',
              \`#include <color_fragment>
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(\${cv}), \${mixFactor});\`
            );
          };
          mat.customProgramCacheKey = () => 'cur010_clear_' + tag;
        }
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
    scene.add(root);
    renderer.render(scene, camClose);
    ipcRenderer.send('save-shot', { name: tag + '_threejs_brows.png', data: renderer.domElement.toDataURL('image/png') });
    renderer.render(scene, camCrown);
    ipcRenderer.send('save-shot', { name: tag + '_threejs_crown.png', data: renderer.domElement.toDataURL('image/png') });
    renderer.render(scene, cam34);
    ipcRenderer.send('save-shot', { name: tag + '_threejs_34.png', data: renderer.domElement.toDataURL('image/png') });
    scene.remove(root);
  }
  ipcRenderer.send('done', { ok: true, renderer: 'WebGL2' });
}
run().catch((err) => ipcRenderer.send('done', { ok: false, error: String(err) }));
</script></body></html>`;

const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  if (url === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(HTML); return; }
  if (url.startsWith('/glb/')) {
    const tag = url.slice('/glb/'.length);
    const fp = GLB_MAP[tag];
    if (!fp || !fs.existsSync(fp)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': 'model/gltf-binary' });
    fs.createReadStream(fp).pipe(res);
    return;
  }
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
