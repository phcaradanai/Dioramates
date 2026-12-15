// Electron Three.js r187 WebGL2 runtime parity, Celestip-adapted pearl/nacre optics,
// neutral production + actual desktop gameplay lighting, locomotion & desktop-scale preview for PUD-009 Q4 R03.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const require = createRequire(path.join(ROOT, 'package.json'));
const electronPath = require('electron');

// Parse optional CLI flags (--glb, --out, --hero-only) for standardized R01/R02/R03 comparison
const argv = process.argv.slice(2);
let GLB_PATH = path.join(ROOT, 'assets/creature/variants/puddlim/PUD-009-pearlescent-q4/PUD-009-q4-source.glb');
let OUT_DIR = path.join(ROOT, 'reports/art-production/puddlim-q4-candidates/PUD-009/threejs');
let HERO_ONLY = false;
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--glb' && argv[i + 1]) GLB_PATH = path.resolve(argv[++i]);
  else if (argv[i] === '--out' && argv[i + 1]) OUT_DIR = path.resolve(argv[++i]);
  else if (argv[i] === '--hero-only') HERO_ONLY = true;
}
fs.mkdirSync(OUT_DIR, { recursive: true });

// Read real desktop gameplay lighting config from content/environment.json & content/palette.json
const envJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/environment.json'), 'utf8'));
const paletteJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/palette.json'), 'utf8'));
const palHex = (k) => paletteJson.colors[k]?.hex ?? '#ffffff';
// Morning 09:00 / 09:30 gameplay key (exact PocketWorld startHour = 9.5)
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

const HTML = `<!doctype html>
<html>
<head><meta charset="utf-8" /><style>html,body{margin:0;overflow:hidden;background:#f8f0e4;}canvas{display:block;width:680px;height:680px;}</style>
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script></head>
<body><script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const { ipcRenderer } = require('electron');

const DESKTOP_CFG = ${JSON.stringify(desktopLightCfg)};
const HERO_ONLY = ${JSON.stringify(HERO_ONLY)};

// Exact port of src/render/studioEnv.ts softFalloff + HDR additive softbox studio PMREM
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

function studioDir(azimuthDeg, elevationDeg) {
  const az = azimuthDeg * Math.PI / 180;
  const el = elevationDeg * Math.PI / 180;
  return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
}

function dirFromAzEl(azDeg, elDeg) {
  const az = azDeg * Math.PI / 180;
  const el = elDeg * Math.PI / 180;
  return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
}

function buildStudioPMREM(renderer, studioDef, extraLights = []) {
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

  for (const l of [...studioDef.lights, ...extraLights]) {
    const mat = new THREE.MeshBasicMaterial({
      map: falloffTexture(l.softness),
      color: new THREE.Color(l.color).multiplyScalar(l.intensity),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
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

// Celestip-adapted pearl & mother-of-pearl optical shader (no metallic/emissive hacks):
// - Physical Fresnel nacre orient shift (ivory -> rose -> cyan -> lavender)
// - Dynamic thin-film iridescence via evalIridescence + material.iridescenceThickness
// - Dual-lobe IBL reflection via getIBLRadiance:
//     1. Crisp glossy white enamel catchlight (roughness ~0.045)
//     2. Broad velvety nacreous orient halo (roughness ~0.34)
function applyPearlNacreOptics(mat, kind) {
  const isPearl = kind === 'pearl';
  const mixAmt = isPearl ? '0.24' : '0.22';
  const glossGain = isPearl ? '0.42' : '0.32';
  const satinGain = isPearl ? '0.22' : '0.20';
  mat.customProgramCacheKey = () => 'puddlim-pearl-nacre-r03-' + kind;
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_physical_fragment>', [
        '#include <lights_physical_fragment>',
        'vec3 nViewDir = normalize(vViewPosition);',
        'float nacreNdv = saturate(dot(normal, nViewDir));',
        'float facing = 1.0 - nacreNdv;',
        'vec3 nIvory = vec3(0.895, 0.875, 0.935);',
        'vec3 nRose  = vec3(0.835, 0.655, 0.805);',
        'vec3 nCyan  = vec3(0.560, 0.835, 0.855);',
        'vec3 nLav   = vec3(0.640, 0.515, 0.885);',
        'vec3 orient = mix(nIvory, nRose, smoothstep(0.06, 0.38, facing));',
        'orient = mix(orient, nCyan, smoothstep(0.38, 0.65, facing));',
        'orient = mix(orient, nLav,  smoothstep(0.65, 0.92, facing));',
        'material.diffuseColor = mix(material.diffuseColor, orient, ' + mixAmt + ');',
        'material.diffuseContribution = material.diffuseColor * (1.0 - material.metalness);',
        'float rimNacre = pow(facing, 1.50);',
        'material.iridescence = mix(0.38, 0.72, rimNacre);',
        'material.iridescenceThickness = mix(290.0, 500.0, 0.5 + 0.5 * sin(facing * 4.2 + normal.y * 1.4 + normal.x * 0.8));',
      ].join('\\n'))
      .replace('#include <aomap_fragment>', [
        '#include <aomap_fragment>',
        '#ifdef USE_ENVMAP',
        '  float nDotV = saturate(dot(normal, geometryViewDir));',
        '  float nRim = 1.0 - nDotV;',
        '  vec3 filmIri = evalIridescence(1.0, material.iridescenceIOR, max(0.20, nDotV), material.iridescenceThickness, vec3(0.18));',
        '  vec3 iriTint = mix(vec3(1.0), clamp(filmIri * 2.2 + 0.45, 0.68, 1.22), 0.58);',
        '  vec3 orientTint = mix(vec3(0.98, 0.97, 1.0), mix(vec3(0.78, 0.96, 0.97), vec3(0.88, 0.80, 1.0), nRim), smoothstep(0.14, 0.82, nRim));',
        // Lobe 1: plush glossy white pearl enamel luster from HDR studio softbox
        '  vec3 crispCatch = getIBLRadiance(geometryViewDir, normal, 0.064);',
        '  float catchPeak = smoothstep(0.95, 2.35, max(crispCatch.r, max(crispCatch.g, crispCatch.b)));',
        '  reflectedLight.indirectSpecular += crispCatch * mix(vec3(1.0), vec3(1.0, 0.995, 1.0), catchPeak) * (' + glossGain + ' * (0.28 + 0.78 * catchPeak));',
        // Lobe 2: soft velvety nacreous orient scatter halo wrapping around curved pearl shoulders
        '  vec3 satinLobe = getIBLRadiance(geometryViewDir, normal, 0.34);',
        '  reflectedLight.indirectSpecular += satinLobe * orientTint * iriTint * (' + satinGain + ' * (0.28 + 0.88 * nRim * nRim));',
        '#endif',
      ].join('\\n'));
  };
}

async function run() {
  const W = 680, H = 680;
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.96;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#f8f0e4');

  // 1) Neutral Studio Production PMREM (HDR Gaussian softboxes + crisp pearl catchlight disc)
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
  // 2) Actual PocketWorld Desktop Gameplay PMREM (exact content/environment.json studio)
  const desktopEnv = buildStudioPMREM(renderer, DESKTOP_CFG.studio);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 16),
    new THREE.MeshStandardMaterial({ color: '#faf3e8', roughness: 0.94 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Neutral Production Light Group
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

  // Actual Desktop Gameplay Light Group (exact PocketWorld LightRig at Morning 09:30)
  const desktopLights = new THREE.Group();
  const sunDir = dirFromAzEl(DESKTOP_CFG.sunAzimuth, DESKTOP_CFG.sunElevation);
  const dSun = new THREE.DirectionalLight(DESKTOP_CFG.sunColor, DESKTOP_CFG.sunIntensity);
  dSun.position.copy(sunDir).multiplyScalar(10);
  dSun.castShadow = true;
  dSun.shadow.mapSize.set(1024, 1024);
  dSun.shadow.bias = -0.0005;
  dSun.shadow.normalBias = 0.025;
  desktopLights.add(dSun);
  const dHemi = new THREE.HemisphereLight(DESKTOP_CFG.hemiSky, DESKTOP_CFG.hemiGround, DESKTOP_CFG.hemiIntensity);
  desktopLights.add(dHemi);
  const dFill = new THREE.DirectionalLight(DESKTOP_CFG.fillColor, DESKTOP_CFG.fillIntensity);
  dFill.position.copy(dirFromAzEl(DESKTOP_CFG.fillAzimuth, DESKTOP_CFG.fillElevation)).multiplyScalar(10);
  desktopLights.add(dFill);
  desktopLights.visible = false;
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

  const gltf = await new GLTFLoader().loadAsync('/pud009.glb');
  const loadedScene = gltf.scene;
  const stats = { meshes: [], materials: [] };
  const byName = new Map();

  loadedScene.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    byName.set(o.name, o);
    const src = o.material;
    const name = o.name;
    stats.meshes.push({
      name,
      tris: o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3,
      hasUV: !!o.geometry.attributes.uv,
      hasColor: !!o.geometry.attributes.color,
      material: src?.name ?? 'unnamed',
    });

    if (name.includes('tail') || name.includes('fin_')) {
      const m = new THREE.MeshPhysicalMaterial({
        vertexColors: !!o.geometry.attributes.color,
        color: 0xffffff,
        roughness: 0.15,
        metalness: 0.0,
        ior: 1.54,
        specularIntensity: 1.0,
        clearcoat: 1.0,
        clearcoatRoughness: 0.038,
        sheen: 0.26,
        sheenColor: new THREE.Color('#fff4fc'),
        sheenRoughness: 0.34,
        iridescence: 0.56,
        iridescenceIOR: 1.44,
        iridescenceThicknessMinimum: 280,
        iridescenceThicknessMaximum: 500,
        envMapIntensity: 1.48,
      });
      applyPearlNacreOptics(m, 'shell');
      o.material = m;
    } else if (name.includes('pearl_')) {
      const m = new THREE.MeshPhysicalMaterial({
        vertexColors: !!o.geometry.attributes.color,
        color: 0xffffff,
        roughness: 0.13,
        metalness: 0.0,
        ior: 1.56,
        specularIntensity: 1.0,
        clearcoat: 1.0,
        clearcoatRoughness: 0.036,
        sheen: 0.22,
        sheenColor: new THREE.Color('#fff5fc'),
        sheenRoughness: 0.32,
        iridescence: 0.58,
        iridescenceIOR: 1.44,
        iridescenceThicknessMinimum: 290,
        iridescenceThicknessMaximum: 490,
        envMapIntensity: 1.82,
      });
      applyPearlNacreOptics(m, 'pearl');
      o.material = m;
    } else if (name.includes('body')) {
      o.material = new THREE.MeshPhysicalMaterial({
        map: src?.map ?? null,
        roughnessMap: src?.roughnessMap ?? null,
        aoMap: src?.aoMap ?? null,
        roughness: 1.0,
        metalness: 0.0,
        sheen: 0.24,
        sheenColor: new THREE.Color('#efe4ff'),
        sheenRoughness: 0.48,
        clearcoat: 0.20,
        clearcoatRoughness: 0.30,
        iridescence: 0.22,
        iridescenceIOR: 1.36,
        iridescenceThicknessMinimum: 260,
        iridescenceThicknessMaximum: 420,
        envMapIntensity: 0.90,
      });
    } else if (name.includes('foot_')) {
      o.material = new THREE.MeshPhysicalMaterial({
        vertexColors: !!o.geometry.attributes.color,
        color: 0xffffff,
        roughness: 0.50,
        metalness: 0.0,
        sheen: 0.24,
        sheenColor: new THREE.Color('#efe4ff'),
        sheenRoughness: 0.48,
        clearcoat: 0.20,
        clearcoatRoughness: 0.30,
        iridescence: 0.22,
        iridescenceIOR: 1.36,
        iridescenceThicknessMinimum: 260,
        iridescenceThicknessMaximum: 420,
        envMapIntensity: 0.90,
      });
    }
    stats.materials.push({
      mesh: name,
      type: o.material.type,
      iridescence: o.material.iridescence ?? 0,
      clearcoat: o.material.clearcoat ?? 0,
      roughness: o.material.roughness ?? 0,
      envMapIntensity: o.material.envMapIntensity ?? 1,
    });
  });

  // Grounded FamilyRig-compatible hierarchy for idle, walk, hop, and squash validation
  loadedScene.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(loadedScene);
  const yGroundOffset = -rawBox.min.y;

  const rigRoot = new THREE.Group();
  const hopGroup = new THREE.Group();
  const pivotGroup = new THREE.Group();
  pivotGroup.rotation.order = 'YXZ';
  rigRoot.add(hopGroup);
  hopGroup.add(pivotGroup);

  const footData = new Map();
  const footRestPos = new Map();
  for (const m of Array.from(byName.values())) {
    m.updateWorldMatrix(true, false);
    m.geometry.applyMatrix4(m.matrixWorld);
    m.geometry.translate(0, yGroundOffset, 0);
    m.position.set(0, 0, 0);
    m.rotation.set(0, 0, 0);
    m.scale.set(1, 1, 1);
    if (m.name.includes('foot_')) {
      const bb = new THREE.Box3().setFromBufferAttribute(m.geometry.attributes.position);
      const center = bb.getCenter(new THREE.Vector3());
      const holder = new THREE.Group();
      holder.name = m.name + '_holder';
      holder.position.copy(center);
      m.position.copy(center).negate();
      holder.add(m);
      rigRoot.add(holder);
      footData.set(m.name, holder);
      footRestPos.set(m.name, holder.position.clone());
    } else if (m.name.includes('tail')) {
      const pivot = new THREE.Vector3(0, 0.236 + yGroundOffset, -0.256);
      const holder = new THREE.Group();
      holder.position.copy(pivot);
      m.position.copy(pivot).negate();
      holder.add(m);
      pivotGroup.add(holder);
      footData.set('tail_holder', holder);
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
    hopGroup.rotation.set(0, 0, 0);
    pivotGroup.scale.set(1, 1, 1);
    pivotGroup.rotation.set(0, 0, 0);
    for (const [k, rest] of footRestPos.entries()) {
      const h = footData.get(k);
      h.position.copy(rest);
      h.rotation.set(0, 0, 0);
    }
    const th = footData.get('tail_holder');
    if (th) th.rotation.set(0, 0, 0);
  }

  function applyTestPose(cfg) {
    resetPose();
    const s = cfg.squash ?? 0;
    const sy = 1 - s;
    const sxz = 1 + s * 0.5;
    pivotGroup.scale.set(sxz, sy, sxz);
    hopGroup.position.y = cfg.lift ?? 0;
    const DEG = Math.PI / 180;
    const diff = (cfg.footL ?? 0) - (cfg.footR ?? 0);
    pivotGroup.rotation.set((cfg.lean ?? 0) * DEG, (cfg.twist ?? 0) * DEG, ((cfg.roll ?? 0) + diff * 7) * DEG);
    const footLift = Math.max(0, (cfg.lift ?? 0) - 0.03) * 0.85;
    for (const [k, rest] of footRestPos.entries()) {
      const h = footData.get(k);
      const isGait0 = k.includes('foot_fl') || k.includes('foot_br');
      const step = isGait0 ? (cfg.footL ?? 0) : (cfg.footR ?? 0);
      const reach = isGait0 ? (cfg.reachL ?? 0) : (cfg.reachR ?? 0);
      h.position.set(rest.x, rest.y + step * 0.03 + footLift, rest.z + step * 0.025 + reach);
      h.rotation.x = -step * 0.35;
    }
    const th = footData.get('tail_holder');
    if (th) th.rotation.y = (cfg.tailWag ?? 0) * 28 * DEG;
  }

  function makeCam(yawDeg, elDeg, dist, target, fov = 30) {
    const cam = new THREE.PerspectiveCamera(fov, W / H, 0.05, 30);
    const yw = yawDeg * Math.PI / 180;
    const el = elDeg * Math.PI / 180;
    cam.position.set(
      target.x + Math.sin(yw) * Math.cos(el) * dist,
      target.y + Math.sin(el) * dist,
      target.z + Math.cos(yw) * Math.cos(el) * dist
    );
    cam.lookAt(target);
    return cam;
  }

  const out = {};
  const heroCam = makeCam(52, 12, 1.94, new THREE.Vector3(0.0, 0.25, -0.06), 30);
  const allShots = [
    ['threejs_34', heroCam],
    ['threejs_front', makeCam(0, 10, 1.92, new THREE.Vector3(0.0, 0.24, 0.04), 30)],
    ['threejs_side', makeCam(90, 8, 2.10, new THREE.Vector3(0.0, 0.25, -0.08), 30)],
    ['threejs_rear', makeCam(155, 14, 2.02, new THREE.Vector3(0.0, 0.26, -0.10), 30)],
    ['threejs_close_pearls', makeCam(36, 18, 0.78, new THREE.Vector3(0.04, 0.37, 0.17), 28)],
    ['threejs_close_fin', makeCam(56, 10, 0.86, new THREE.Vector3(0.15, 0.17, 0.16), 28)],
    ['threejs_close_feet', makeCam(44, 4, 0.84, new THREE.Vector3(0.06, 0.08, 0.03), 28)],
    ['threejs_tail_front', makeCam(38, 15, 1.18, new THREE.Vector3(0.0, 0.36, -0.30), 28)],
    ['threejs_tail_side', makeCam(86, 12, 1.04, new THREE.Vector3(0.0, 0.35, -0.34), 28)],
    ['threejs_tail_rear', makeCam(162, 14, 1.10, new THREE.Vector3(0.0, 0.35, -0.34), 28)],
  ];

  const runShots = HERO_ONLY ? [allShots[0], allShots[5], allShots[6]] : allShots;
  for (const [keyName, cam] of runShots) {
    renderer.render(scene, cam);
    out[keyName] = renderer.domElement.toDataURL('image/png');
  }

  // Actual Desktop Gameplay Lighting hero shot (PocketWorld Morning 09:30 LightRig + studioEnv)
  setLightingMode('desktop');
  renderer.render(scene, heroCam);
  out['threejs_desktop_lit_34'] = renderer.domElement.toDataURL('image/png');

  if (!HERO_ONLY) {
    // Desktop gameplay-scale orthographic previews at 128px, 96px, 64px under ACTUAL desktop gameplay lighting
    for (const px of [128, 96, 64]) {
      const viewH = size.y * (180 / px);
      const ortho = new THREE.OrthographicCamera(-viewH / 2, viewH / 2, viewH / 2, -viewH / 2, 0.05, 30);
      const yw = 45 * Math.PI / 180;
      const el = 33 * Math.PI / 180;
      const d = 4.0;
      const tgt = new THREE.Vector3(0.0, size.y * 0.48, -0.05);
      ortho.position.set(
        tgt.x + Math.sin(yw) * Math.cos(el) * d,
        tgt.y + Math.sin(el) * d,
        tgt.z + Math.cos(yw) * Math.cos(el) * d
      );
      ortho.lookAt(tgt);
      renderer.setSize(180, 180, false);
      renderer.render(scene, ortho);
      out['desktop_' + px] = renderer.domElement.toDataURL('image/png');
    }

    // Back to neutral studio at 680x680 for Walk / Hop / Land animation validation
    renderer.setSize(W, H, false);
    setLightingMode('neutral');
    const animCam = makeCam(56, 10, 1.92, new THREE.Vector3(0.0, 0.24, -0.05), 30);
    applyTestPose({ footL: 0.92, footR: 0.0, reachL: 0.022, reachR: -0.018, lean: 4, tailWag: 0.65 });
    renderer.render(scene, animCam);
    out['anim_walk'] = renderer.domElement.toDataURL('image/png');

    applyTestPose({ lift: 0.14, squash: -0.10, lean: -7, footL: 0.25, footR: 0.25, tailWag: -0.35 });
    renderer.render(scene, animCam);
    out['anim_hop'] = renderer.domElement.toDataURL('image/png');

    applyTestPose({ lift: 0.0, squash: 0.18, lean: 5, footL: 0.0, footR: 0.0, tailWag: 0.20 });
    renderer.render(scene, animCam);
    out['anim_land'] = renderer.domElement.toDataURL('image/png');
    resetPose();
  }

  ipcRenderer.send('done', { images: out, stats });
}
run().catch((e) => { console.error(e); ipcRenderer.send('err', String(e)); });
</script></body>
</html>`;

const server = http.createServer((req, res) => {
  if (req.url === '/') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(HTML); return; }
  if (req.url === '/pud009.glb') { res.writeHead(200, { 'Content-Type': 'model/gltf-binary' }); fs.createReadStream(GLB_PATH).pipe(res); return; }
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
  ipcMain.once('done', (_ev, payload) => {
    for (const [k, dataUrl] of Object.entries(payload.images)) {
      fs.writeFileSync(path.join(${JSON.stringify(OUT_DIR)}, 'pud009_q4_' + k + '.png'), Buffer.from(dataUrl.split(',')[1], 'base64'));
    }
    fs.writeFileSync(path.join(${JSON.stringify(OUT_DIR)}, 'runtime-stats.json'), JSON.stringify(payload.stats, null, 2));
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
  console.log('Three.js PUD-009 R03 render exit code:', code);
  process.exit(code ?? 0);
});
