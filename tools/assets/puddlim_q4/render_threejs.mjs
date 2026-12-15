// Standardized Electron Three.js r187 WebGL2 runtime renderer for PUD-001..PUD-008.
// Renders neutral studio (3/4, front, side, rear), actual PocketWorld 09:30 desktop gameplay
// lighting (hero 3/4 + 128/96/64 px ortho), and walk/hop locomotion poses.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..');
const require = createRequire(path.join(ROOT, 'package.json'));
const electronPath = require('electron');

const VARIANT_META = {
  'PUD-001': { slug: 'original-puddlim', preset: 'matte_vinyl', r: 0.58 },
  'PUD-002': { slug: 'pebble', preset: 'matte_vinyl', r: 0.62 },
  'PUD-003': { slug: 'lilypad', preset: 'matte_vinyl', r: 0.54 },
  'PUD-004': { slug: 'axolumi', preset: 'satin_vinyl', r: 0.42 },
  'PUD-005': { slug: 'blue-lagoon', preset: 'satin_vinyl', r: 0.40 },
  'PUD-006': { slug: 'coralfin', preset: 'matte_vinyl', r: 0.54 },
  'PUD-007': { slug: 'jellydrop', preset: 'pearl_satin', r: 0.34 },
  'PUD-008': { slug: 'tidehorn', preset: 'satin_vinyl', r: 0.40 },
};

const argv = process.argv.slice(2);
let reqVariants = [];
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--variants') {
    while (i + 1 < argv.length && !argv[i + 1].startsWith('--')) reqVariants.push(argv[++i]);
  }
}
if (reqVariants.length === 0 || reqVariants.includes('all')) {
  reqVariants = Object.keys(VARIANT_META);
}

const envJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/environment.json'), 'utf8'));
const paletteJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/palette.json'), 'utf8'));
const palHex = (k) => paletteJson.colors[k]?.hex ?? '#ffffff';
const k0 = envJson.timeKeys.find((k) => k.hour === 9);
const desktopLightCfg = {
  studio: envJson.studio,
  sunAzimuth: k0.sunAzimuth,
  sunElevation: k0.sunElevation,
  sunColor: palHex(k0.sunColor),
  sunIntensity: k0.sunIntensity,
  hemiSky: palHex(k0.hemiSky),
  hemiGround: palHex(k0.hemiGround),
  hemiIntensity: k0.hemiIntensity,
  fillColor: palHex(envJson.fill.color),
  fillIntensity: envJson.fill.intensity,
  fillAzimuth: envJson.fill.azimuth,
  fillElevation: envJson.fill.elevation,
  envIntensity: k0.envIntensity,
  exposure: k0.exposure,
};

const jobs = reqVariants.map((vid) => {
  const m = VARIANT_META[vid];
  const outDir = path.join(ROOT, 'reports/art-production/puddlim-q4-candidates', vid, 'threejs');
  fs.mkdirSync(outDir, { recursive: true });
  return {
    vid,
    short: vid.toLowerCase().replace('-', ''),
    preset: m.preset,
    rough: m.r,
    glbUrl: `/glb/${vid}`,
    glbPath: path.join(ROOT, 'assets/creature/variants/puddlim', `${vid}-${m.slug}-q4`, `${vid}-q4-source.glb`),
    outDir,
  };
});

const HTML = `<!doctype html>
<html>
<head><meta charset="utf-8" /><style>html,body{margin:0;overflow:hidden;background:#f8f0e4;}canvas{display:block;width:680px;height:680px;}</style>
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script></head>
<body><script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const { ipcRenderer } = require('electron');

const DESKTOP_CFG = ${JSON.stringify(desktopLightCfg)};
const JOBS = ${JSON.stringify(jobs)};

function softFalloff(r, softness) {
  const x = Math.min(1, Math.max(0, r));
  if (x >= 1) return 0;
  const s = Math.min(1, Math.max(0, softness));
  const bell = Math.exp(-4.5 * x * x) * (1 - x * x);
  const flat = 1 - Math.pow(x, 8);
  return flat * (1 - s) + bell * s;
}
function falloffTexture(softness, size = 64) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.hypot((x + 0.5) / size - 0.5, (y + 0.5) / size - 0.5) * 2;
      const k = (y * size + x) * 4;
      data[k] = data[k + 1] = data[k + 2] = 255;
      data[k + 3] = Math.round(softFalloff(r, softness) * 255);
    }
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.needsUpdate = true;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}
function studioDir(azDeg, elDeg) {
  const az = azDeg * Math.PI / 180, el = elDeg * Math.PI / 180;
  return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
}
function dirFromAzEl(azDeg, elDeg) {
  const az = azDeg * Math.PI / 180, el = elDeg * Math.PI / 180;
  return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
}
function buildStudioPMREM(renderer, studioDef) {
  const envScene = new THREE.Scene();
  const sky = studioDef.sky;
  const top = new THREE.Color(sky.top).multiplyScalar(sky.topIntensity);
  const mid = new THREE.Color(sky.horizon).multiplyScalar(sky.horizonIntensity);
  const low = new THREE.Color(sky.ground).multiplyScalar(sky.groundIntensity);
  const domeGeo = new THREE.SphereGeometry(30, 32, 18);
  const pos = domeGeo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 30;
    if (y >= 0) c.copy(mid).lerp(top, THREE.MathUtils.smoothstep(Math.pow(y, 0.8), 0, 1));
    else c.copy(mid).lerp(low, THREE.MathUtils.smoothstep(-y, 0, 0.5));
    col.set([c.r, c.g, c.b], i * 3);
  }
  domeGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  envScene.add(new THREE.Mesh(domeGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, toneMapped: false })));
  for (const l of studioDef.lights) {
    const mat = new THREE.MeshBasicMaterial({
      map: falloffTexture(l.softness),
      color: new THREE.Color(l.color).multiplyScalar(l.intensity),
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const box = new THREE.Mesh(new THREE.PlaneGeometry(l.size, l.size), mat);
    box.position.copy(studioDir(l.azimuthDeg, l.elevationDeg)).multiplyScalar(10);
    box.lookAt(0, 0, 0);
    envScene.add(box);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(envScene, studioDef.blur ?? 0.04).texture;
  pmrem.dispose();
  return tex;
}

// Soft translucent water-jelly outer membrane shader (luminous aqua-lilac meniscus, zero dark hairline!)
function applyJellyWaterOptics(mat) {
  mat.customProgramCacheKey = () => 'puddlim-jelly-water-r02d';
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <aomap_fragment>', [
        '#include <aomap_fragment>',
        '#ifdef USE_ENVMAP',
        '  float jNdv = saturate(dot(normal, geometryViewDir));',
        '  float jRim = 1.0 - jNdv;',
        '  vec3 jCatch = getIBLRadiance(geometryViewDir, normal, 0.018);',
        '  float jPeak = smoothstep(0.95, 2.15, max(jCatch.r, max(jCatch.g, jCatch.b)));',
        '  reflectedLight.indirectSpecular += jCatch * (0.52 * jPeak);',
        '  vec3 jMeniscus = getIBLRadiance(geometryViewDir, normal, 0.16);',
        '  reflectedLight.indirectSpecular += jMeniscus * vec3(0.76, 0.88, 1.0) * (0.32 * pow(jRim, 3.2));',
        '#endif',
      ].join('\\n'))
      .replace('#include <dithering_fragment>', [
        'float jEdge = pow(1.0 - saturate(dot(normal, geometryViewDir)), 2.8);',
        'gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.84, 0.91, 1.0), jEdge * 0.30);',
        '#include <dithering_fragment>',
      ].join('\\n'));
  };
}

// Luminous nested inner jelly core shader (vivid jewel-pastel core seen cleanly inside outer water membrane)
function applyJellyCoreOptics(mat) {
  mat.customProgramCacheKey = () => 'puddlim-jelly-core-r02c';
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <dithering_fragment>', [
        'gl_FragColor.rgb += diffuseColor.rgb * 0.08;',
        '#include <dithering_fragment>',
      ].join('\\n'));
  };
}

function makePresetBodyMat(src, preset, roughness) {
  const sheenW = preset === 'matte_vinyl' ? 0.16 : preset === 'pearl_satin' ? 0.22 : 0.10;
  const coatW = preset === 'matte_vinyl' ? 0.0 : preset === 'pearl_satin' ? 0.34 : 0.22;
  return new THREE.MeshPhysicalMaterial({
    map: src?.map ?? null,
    roughnessMap: src?.roughnessMap ?? null,
    aoMap: src?.aoMap ?? null,
    roughness: src?.roughnessMap ? 1.0 : roughness,
    metalness: 0.0,
    sheen: sheenW,
    sheenColor: new THREE.Color('#fff5fb'),
    sheenRoughness: 0.50,
    clearcoat: coatW,
    clearcoatRoughness: 0.24,
    iridescence: preset === 'pearl_satin' ? 0.18 : 0.0,
    iridescenceIOR: 1.36,
    envMapIntensity: 0.90,
  });
}

function makePresetVertMat(hasCol, preset, roughness, coatOverride = null) {
  const sheenW = preset === 'matte_vinyl' ? 0.16 : preset === 'pearl_satin' ? 0.22 : 0.10;
  const coatW = coatOverride ?? (preset === 'matte_vinyl' ? 0.0 : preset === 'pearl_satin' ? 0.34 : 0.22);
  return new THREE.MeshPhysicalMaterial({
    vertexColors: hasCol,
    color: 0xffffff,
    roughness,
    metalness: 0.0,
    sheen: sheenW,
    sheenColor: new THREE.Color('#fff5fb'),
    sheenRoughness: 0.48,
    clearcoat: coatW,
    clearcoatRoughness: 0.24,
    envMapIntensity: 0.92,
  });
}

async function run() {
  const W = 680, H = 680;
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  document.body.appendChild(renderer.domElement);

  const neutralStudioDef = {
    blur: 0.035,
    sky: { top: '#eef4ff', horizon: '#fff4e6', ground: '#f2e3cf', topIntensity: 0.92, horizonIntensity: 0.82, groundIntensity: 0.84 },
    lights: [
      { id: 'key', color: '#fffaf2', intensity: 6.0, azimuthDeg: 38, elevationDeg: 42, size: 6.5, softness: 0.68 },
      { id: 'catchlight', color: '#ffffff', intensity: 11.2, azimuthDeg: 40, elevationDeg: 46, size: 3.3, softness: 0.40 },
      { id: 'fill', color: '#dce9ff', intensity: 2.4, azimuthDeg: -58, elevationDeg: 22, size: 8.5, softness: 0.85 },
      { id: 'rim', color: '#fff2ff', intensity: 5.2, azimuthDeg: 168, elevationDeg: 36, size: 4.5, softness: 0.62 },
    ],
  };
  const neutralEnv = buildStudioPMREM(renderer, neutralStudioDef);
  const desktopEnv = buildStudioPMREM(renderer, DESKTOP_CFG.studio);

  const loader = new GLTFLoader();
  const sunDir = dirFromAzEl(DESKTOP_CFG.sunAzimuth, DESKTOP_CFG.sunElevation);

  for (const job of JOBS) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#f8f0e4');
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 16),
      new THREE.MeshStandardMaterial({ color: '#faf3e8', roughness: 0.94 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const neutralLights = new THREE.Group();
    const nKey = new THREE.DirectionalLight('#fff9f0', 2.15);
    nKey.position.set(1.95, 2.45, 2.05);
    nKey.castShadow = true;
    nKey.shadow.mapSize.set(1024, 1024);
    nKey.shadow.bias = -0.0004;
    nKey.shadow.normalBias = 0.02;
    neutralLights.add(nKey);
    neutralLights.add(new THREE.HemisphereLight('#ebf3ff', '#f0e4d6', 0.82));
    const nRim = new THREE.DirectionalLight('#fff2ff', 1.15);
    nRim.position.set(-0.45, 1.95, -2.20);
    neutralLights.add(nRim);
    scene.add(neutralLights);

    const desktopLights = new THREE.Group();
    const dSun = new THREE.DirectionalLight(DESKTOP_CFG.sunColor, DESKTOP_CFG.sunIntensity);
    dSun.position.copy(sunDir).multiplyScalar(10);
    dSun.castShadow = true;
    dSun.shadow.mapSize.set(2048, 2048);
    dSun.shadow.camera.left = -1.2;
    dSun.shadow.camera.right = 1.2;
    dSun.shadow.camera.top = 1.2;
    dSun.shadow.camera.bottom = -1.2;
    dSun.shadow.camera.near = 1.0;
    dSun.shadow.camera.far = 20.0;
    dSun.shadow.bias = -0.0002;
    dSun.shadow.normalBias = 0.004;
    desktopLights.add(dSun);
    desktopLights.add(new THREE.HemisphereLight(DESKTOP_CFG.hemiSky, DESKTOP_CFG.hemiGround, DESKTOP_CFG.hemiIntensity));
    const dFill = new THREE.DirectionalLight(DESKTOP_CFG.fillColor, DESKTOP_CFG.fillIntensity);
    dFill.position.copy(dirFromAzEl(DESKTOP_CFG.fillAzimuth, DESKTOP_CFG.fillElevation)).multiplyScalar(10);
    desktopLights.add(dFill);
    scene.add(desktopLights);

    function setLightingMode(mode) {
      if (mode === 'desktop') {
        neutralLights.visible = false;
        desktopLights.visible = true;
        scene.environment = desktopEnv;
        scene.environmentIntensity = DESKTOP_CFG.envIntensity;
        scene.environmentRotation.y = Math.atan2(sunDir.x, sunDir.z);
        renderer.toneMappingExposure = DESKTOP_CFG.exposure;
        scene.background.set('#eef4ea');
        floor.material.color.set('#dce8cf');
      } else {
        neutralLights.visible = true;
        desktopLights.visible = false;
        scene.environment = neutralEnv;
        scene.environmentIntensity = 0.86;
        scene.environmentRotation.y = 0;
        renderer.toneMappingExposure = 0.94;
        scene.background.set('#f8f0e4');
        floor.material.color.set('#faf3e8');
      }
    }
    setLightingMode('neutral');

    const gltf = await loader.loadAsync(job.glbUrl);
    const loadedScene = gltf.scene;
    const byName = new Map();
    const stats = { variantId: job.vid, meshes: [], bounds: {} };

    loadedScene.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      byName.set(o.name, o);
      const src = o.material;
      const nm = o.name;
      const hasCol = !!o.geometry.attributes.color;
      stats.meshes.push({
        name: nm,
        tris: o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3,
        hasUV: !!o.geometry.attributes.uv,
        hasColor: hasCol,
        material: src?.name ?? 'unnamed',
      });

      if (nm.includes('body')) {
        o.material = makePresetBodyMat(src, job.preset, job.rough);
      } else if (nm.includes('foot_')) {
        o.material = makePresetVertMat(hasCol, job.preset, job.rough);
      } else if (job.vid === 'PUD-007' && nm.includes('_core')) {
        const cm = new THREE.MeshPhysicalMaterial({
          vertexColors: hasCol,
          color: 0xffffff,
          roughness: 0.16,
          metalness: 0.0,
          clearcoat: 0.48,
          clearcoatRoughness: 0.08,
          sheen: 0.52,
          sheenColor: new THREE.Color('#eef7ff'),
          sheenRoughness: 0.40,
          envMapIntensity: 0.96,
        });
        applyJellyCoreOptics(cm);
        o.material = cm;
        o.castShadow = false;
      } else if (job.vid === 'PUD-007' && (nm.includes('tail') || nm.includes('fin_'))) {
        const jm = new THREE.MeshPhysicalMaterial({
          vertexColors: hasCol,
          color: 0xffffff,
          roughness: 0.042,
          metalness: 0.0,
          transmission: 0.80,
          thickness: 0.032,
          ior: 1.333,
          attenuationColor: new THREE.Color('#cfdfff'),
          attenuationDistance: 0.48,
          clearcoat: 1.0,
          clearcoatRoughness: 0.018,
          iridescence: 0.34,
          iridescenceIOR: 1.34,
          iridescenceThicknessMinimum: 240,
          iridescenceThicknessMaximum: 420,
          envMapIntensity: 1.15,
        });
        applyJellyWaterOptics(jm);
        o.material = jm;
        o.castShadow = true;
        o.renderOrder = 2;
      } else if (nm.includes('eye_') && src?.map) {
        src.map.colorSpace = THREE.SRGBColorSpace;
        src.map.needsUpdate = true;
      } else if (!nm.includes('mouth') || nm.includes('inner')) {
        if (!nm.includes('eye_')) {
          const isMatteStone = job.vid === 'PUD-002';
          const isHorn = nm.includes('horn_');
          o.material = makePresetVertMat(
            hasCol,
            isMatteStone ? 'matte_vinyl' : 'satin_vinyl',
            isMatteStone ? 0.62 : isHorn ? 0.30 : 0.40,
            isMatteStone ? 0.0 : isHorn ? 0.35 : 0.22
          );
        }
      }
    });

    loadedScene.updateMatrixWorld(true);
    const rawBox = new THREE.Box3().setFromObject(loadedScene);
    const yGround = -rawBox.min.y;
    const rigRoot = new THREE.Group();
    const hopGroup = new THREE.Group();
    const pivotGroup = new THREE.Group();
    pivotGroup.rotation.order = 'YXZ';
    rigRoot.add(hopGroup);
    hopGroup.add(pivotGroup);

    const footData = new Map();
    const footRest = new Map();
    let tailHolder = null;
    const tailPivot = new THREE.Vector3(0, 0.222 + yGround, -0.276);
    for (const m of Array.from(byName.values())) {
      m.updateWorldMatrix(true, false);
      m.geometry.applyMatrix4(m.matrixWorld);
      m.geometry.translate(0, yGround, 0);
      m.position.set(0, 0, 0);
      m.rotation.set(0, 0, 0);
      m.scale.set(1, 1, 1);
      if (m.name.includes('foot_')) {
        const bb = new THREE.Box3().setFromBufferAttribute(m.geometry.attributes.position);
        const c = bb.getCenter(new THREE.Vector3());
        const h = new THREE.Group();
        h.position.copy(c);
        m.position.copy(c).negate();
        h.add(m);
        rigRoot.add(h);
        footData.set(m.name, h);
        footRest.set(m.name, c.clone());
      } else if (m.name.includes('tail')) {
        if (!tailHolder) {
          tailHolder = new THREE.Group();
          tailHolder.position.copy(tailPivot);
          pivotGroup.add(tailHolder);
        }
        m.position.copy(tailPivot).negate();
        tailHolder.add(m);
      } else {
        pivotGroup.add(m);
      }
    }
    scene.add(rigRoot);
    rigRoot.updateMatrixWorld(true);
    const finalBox = new THREE.Box3().setFromObject(rigRoot);
    const size = finalBox.getSize(new THREE.Vector3());
    stats.bounds = {
      width: Number(size.x.toFixed(4)),
      height: Number(size.y.toFixed(4)),
      length: Number(size.z.toFixed(4)),
      minY: Number(finalBox.min.y.toFixed(4)),
      maxY: Number(finalBox.max.y.toFixed(4)),
    };

    function resetPose() {
      hopGroup.position.set(0, 0, 0);
      pivotGroup.scale.set(1, 1, 1);
      pivotGroup.rotation.set(0, 0, 0);
      for (const [k, rest] of footRest.entries()) {
        const h = footData.get(k);
        h.position.copy(rest);
        h.rotation.set(0, 0, 0);
      }
      if (tailHolder) tailHolder.rotation.set(0, 0, 0);
    }

    function applyPose(cfg) {
      resetPose();
      const s = cfg.squash ?? 0;
      pivotGroup.scale.set(1 + s * 0.5, 1 - s, 1 + s * 0.5);
      hopGroup.position.y = cfg.lift ?? 0;
      const DEG = Math.PI / 180;
      pivotGroup.rotation.set((cfg.lean ?? 0) * DEG, 0, ((cfg.footL ?? 0) - (cfg.footR ?? 0)) * 7 * DEG);
      const footLift = Math.max(0, (cfg.lift ?? 0) - 0.03) * 0.85;
      for (const [k, rest] of footRest.entries()) {
        const h = footData.get(k);
        const g0 = k.includes('foot_fl') || k.includes('foot_br');
        const step = g0 ? (cfg.footL ?? 0) : (cfg.footR ?? 0);
        const reach = g0 ? (cfg.reachL ?? 0) : (cfg.reachR ?? 0);
        h.position.set(rest.x, rest.y + step * 0.03 + footLift, rest.z + step * 0.025 + reach);
        h.rotation.x = -step * 0.35;
      }
      if (tailHolder) tailHolder.rotation.y = (cfg.tailWag ?? 0) * 28 * DEG;
    }

    function makeCam(yawDeg, elDeg, dist, target, fov = 30) {
      const cam = new THREE.PerspectiveCamera(fov, 1, 0.05, 30);
      const yw = yawDeg * Math.PI / 180, el = elDeg * Math.PI / 180;
      cam.position.set(
        target.x + Math.sin(yw) * Math.cos(el) * dist,
        target.y + Math.sin(el) * dist,
        target.z + Math.cos(yw) * Math.cos(el) * dist
      );
      cam.lookAt(target);
      return cam;
    }

    renderer.setSize(W, H, false);
    const out = {};
    const heroCam = makeCam(52, 12, 1.94, new THREE.Vector3(0.0, 0.25, -0.06), 30);
    const camShots = [
      ['threejs_34', heroCam],
      ['threejs_front', makeCam(0, 10, 1.92, new THREE.Vector3(0.0, 0.24, 0.04), 30)],
      ['threejs_side', makeCam(90, 8, 2.10, new THREE.Vector3(0.0, 0.25, -0.08), 30)],
      ['threejs_rear', makeCam(155, 14, 2.02, new THREE.Vector3(0.0, 0.26, -0.10), 30)],
    ];
    if (job.vid === 'PUD-007') {
      camShots.push(
        ['threejs_close_bubble', makeCam(124, 16, 0.92, new THREE.Vector3(0.0, 0.27, -0.36), 26)],
        ['threejs_close_fin', makeCam(62, 10, 0.92, new THREE.Vector3(0.17, 0.17, 0.14), 26)],
      );
    }
    for (const [k, cam] of camShots) {
      renderer.render(scene, cam);
      out[k] = renderer.domElement.toDataURL('image/png');
    }

    // Walk & Hop poses in Neutral studio
    const animCam = makeCam(56, 10, 1.92, new THREE.Vector3(0.0, 0.24, -0.05), 30);
    applyPose({ footL: 0.92, footR: 0.0, reachL: 0.022, reachR: -0.018, lean: 4, tailWag: 0.65 });
    renderer.render(scene, animCam);
    out['anim_walk'] = renderer.domElement.toDataURL('image/png');

    applyPose({ lift: 0.14, squash: -0.10, lean: -7, footL: 0.25, footR: 0.25, tailWag: -0.35 });
    renderer.render(scene, animCam);
    out['anim_hop'] = renderer.domElement.toDataURL('image/png');
    resetPose();

    // Desktop Gameplay Lighting 3/4 + 128/96/64 px Ortho
    setLightingMode('desktop');
    renderer.render(scene, heroCam);
    out['threejs_desktop_lit_34'] = renderer.domElement.toDataURL('image/png');

    for (const px of [128, 96, 64]) {
      const viewH = size.y * (180 / px);
      const ortho = new THREE.OrthographicCamera(-viewH / 2, viewH / 2, viewH / 2, -viewH / 2, 0.05, 30);
      const yw = 45 * Math.PI / 180, el = 33 * Math.PI / 180, d = 4.0;
      const tgt = new THREE.Vector3(0.0, size.y * 0.48, -0.05);
      ortho.position.set(tgt.x + Math.sin(yw) * Math.cos(el) * d, tgt.y + Math.sin(el) * d, tgt.z + Math.cos(yw) * Math.cos(el) * d);
      ortho.lookAt(tgt);
      renderer.setSize(180, 180, false);
      renderer.render(scene, ortho);
      out['desktop_' + px] = renderer.domElement.toDataURL('image/png');
    }

    ipcRenderer.send('variant-done', { vid: job.vid, short: job.short, outDir: job.outDir, images: out, stats });
  }
  ipcRenderer.send('all-done');
}
run().catch((e) => { console.error(e); ipcRenderer.send('err', String(e)); });
</script></body>
</html>`;

const glbMap = Object.fromEntries(jobs.map((j) => [`/glb/${j.vid}`, j.glbPath]));
const server = http.createServer((req, res) => {
  if (req.url === '/') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(HTML); return; }
  if (glbMap[req.url]) { res.writeHead(200, { 'Content-Type': 'model/gltf-binary' }); fs.createReadStream(glbMap[req.url]).pipe(res); return; }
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
  win.webContents.on('console-message', (_ev, level, message) => {
    if (level >= 2) console.error('[BrowserConsole]', message);
  });
  ipcMain.on('variant-done', (_ev, payload) => {
    for (const [k, dataUrl] of Object.entries(payload.images)) {
      fs.writeFileSync(path.join(payload.outDir, payload.short + '_q4_' + k + '.png'), Buffer.from(dataUrl.split(',')[1], 'base64'));
    }
    fs.writeFileSync(path.join(payload.outDir, 'runtime-stats.json'), JSON.stringify(payload.stats, null, 2));
    console.log('Three.js rendered:', payload.vid);
  });
  ipcMain.once('all-done', () => app.quit());
  ipcMain.once('err', (_ev, msg) => { console.error(msg); process.exit(1); });
  win.loadURL('http://127.0.0.1:${port}/');
});
`;

const tmpMain = path.join(ROOT, 'tmp/_puddlim_threejs_runner.cjs');
fs.mkdirSync(path.dirname(tmpMain), { recursive: true });
fs.writeFileSync(tmpMain, mainScript, 'utf8');
const child = spawn(electronPath, [tmpMain], { stdio: 'inherit' });
child.on('exit', (code) => {
  try { fs.unlinkSync(tmpMain); } catch {}
  server.close();
  process.exit(code ?? 0);
});
