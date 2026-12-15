/**
 * Evidence page for the 28 approved native creatures: renders the ACTUAL runtime NativeVariantRig
 * (the class the desktop world and the Studio collection preview both instantiate) with the
 * desktop LightRig + studio environment map sampled from environment.timeKeys, on the Library's
 * neutral inspection backdrop. Read-only: serves data URLs to tools/evidence/capture-creatures.mjs.
 *
 * Not part of the Studio or the shipped runtime; it only mounts runtime modules for screenshots.
 */
import * as THREE from 'three';
import { fetchContent } from '../../src/core/content.ts';
import type { Content, NativeVariantDefT } from '../../src/core/schema.ts';
import { restPose } from '../../src/core/anim.ts';
import { MaterialLibrary, createWorldUniforms } from '../../src/render/materials.ts';
import { PropFactory } from '../../src/render/props.ts';
import { NativeVariantRig } from '../../src/render/variantRig.ts';
import { buildStudioEnvMap } from '../../src/render/studioEnv.ts';
import { LightRig, sampleTime } from '../../src/render/lighting.ts';

type Vec3 = [number, number, number];

interface RenderRequest {
  variant: string;
  width: number;
  height: number;
  /** vertical world extent of the orthographic view, metres */
  metersHigh: number;
  /** unit direction from the subject toward the camera */
  direction: Vec3;
  /** colour temperature / sun angle to sample (hours, environment.timeKeys) */
  hour: number;
  target?: 'ground' | 'bounds' | 'face';
}

interface MaterialReport {
  mesh: string;
  material: string;
  type: string;
  transmission: number;
  iridescence: number;
  clearcoat: number;
  roughness: number;
  envMapIntensity: number;
}

interface RenderResult {
  variant: string;
  label: string;
  family: string;
  rarity: string;
  approval: string;
  height: number;
  bounds: { min: Vec3; max: Vec3 };
  materials: MaterialReport[];
  hour: number;
  lightLabel: string;
  sunDir: Vec3;
  exposure: number;
  dataUrl: string;
}

const status = document.getElementById('status') as HTMLElement;
const canvas = document.getElementById('stage') as HTMLCanvasElement;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const neutral = new THREE.Color('#272a31');
scene.background = neutral;

let content!: Content;
let library!: MaterialLibrary;
let factory!: PropFactory;
let lights!: LightRig;

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(4, 64).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ color: new THREE.Color('#2b2e35'), roughness: 0.94, metalness: 0 }),
);
ground.receiveShadow = true;
ground.position.y = 0;
scene.add(ground);

const grid = new THREE.GridHelper(4, 16, 0x6b727d, 0x424750);
const gridMat = grid.material as THREE.Material;
gridMat.transparent = true;
gridMat.opacity = 0.55;
gridMat.depthWrite = false;
grid.position.y = 0.002;
scene.add(grid);

function vec3(v: THREE.Vector3): Vec3 {
  return [+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)];
}

function describeMaterials(rig: NativeVariantRig): MaterialReport[] {
  const out: MaterialReport[] = [];
  for (const mesh of rig.pickables) {
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      const physical = mat as THREE.MeshPhysicalMaterial;
      out.push({
        mesh: mesh.name,
        material: mat.name,
        type: mat.type,
        transmission: +(physical.transmission ?? 0).toFixed(3),
        iridescence: +(physical.iridescence ?? 0).toFixed(3),
        clearcoat: +(physical.clearcoat ?? 0).toFixed(3),
        roughness: +(physical.roughness ?? 0).toFixed(3),
        envMapIntensity: +(physical.envMapIntensity ?? 1).toFixed(2),
      });
    }
  }
  return out;
}

async function init() {
  const response = await fetchContent('/content/');
  if (!response.content) throw new Error(`content invalid: ${response.issues.map((i) => `${i.section}: ${i.message}`).join('; ')}`);
  content = response.content;
  const uniforms = createWorldUniforms();
  library = new MaterialLibrary(content, uniforms);
  factory = new PropFactory(content, library);
  scene.environment = buildStudioEnvMap(renderer, content.environment.studio);
  lights = new LightRig();
  lights.configure(content, new THREE.Vector3(0, 0.4, 0), 1.4, { enabled: true, mapSize: 2048 });
  scene.add(lights.group);
  status.textContent = 'ready';
  return {
    families: Object.keys(content.families.families),
    approved: Object.values(content.families.families).flatMap((family) =>
      Object.entries(family.variants ?? {})
        .filter(([, v]) => v.approval === 'approved')
        .map(([id, v]) => ({ id, species: family.label, label: v.label, rarity: v.rarity, glb: v.glb, preset: v.materialPreset ?? '' })),
    ),
    studio: content.environment.studio,
  };
}

async function render(request: RenderRequest): Promise<RenderResult> {
  const family = Object.values(content.families.families).find((f) => f.variants?.[request.variant]);
  const variant = family?.variants?.[request.variant] as NativeVariantDefT | undefined;
  if (!family || !variant) throw new Error(`variant ${request.variant} is not in content/creatures/families.json`);
  const species = Object.keys(content.families.families).find((id) => content.families.families[id] === family)!;

  renderer.setPixelRatio(1);
  renderer.setSize(request.width, request.height, false);

  const rig = new NativeVariantRig(species, variant, content, library.creature(species, variant.id), factory.blobMaterial);
  await rig.ready;
  rig.root.position.set(0, 0, 0);
  rig.root.updateMatrixWorld(true);
  rig.applyPose(restPose(content.animation), 0);
  rig.root.updateMatrixWorld(true);
  scene.add(rig.root);

  const state = sampleTime(content.environment.timeKeys, request.hour, library);
  lights.apply(state, content, library, scene, renderer);
  renderer.toneMappingExposure = state.exposure;

  const bounds = rig.solidBounds(new THREE.Box3());
  const center = bounds.getCenter(new THREE.Vector3());
  if (request.target === 'face') {
    const eyes = rig.pickables.filter((mesh) => /eye/i.test(mesh.name));
    if (eyes.length) {
      const eyeBox = new THREE.Box3();
      for (const eye of eyes) eyeBox.expandByObject(eye);
      center.copy(eyeBox.getCenter(new THREE.Vector3()));
      center.y -= 0.02;
    }
  } else if (request.target !== 'bounds') {
    center.set(0, request.metersHigh * 0.3, 0);
  }

  const aspect = request.width / request.height;
  const halfH = request.metersHigh / 2;
  const camera = new THREE.OrthographicCamera(-halfH * aspect, halfH * aspect, halfH, -halfH, 0.01, 30);
  const dir = new THREE.Vector3(...request.direction).normalize();
  camera.position.copy(center).addScaledVector(dir, 8);
  camera.lookAt(center);
  camera.updateProjectionMatrix();

  renderer.render(scene, camera);
  const dataUrl = canvas.toDataURL('image/png');
  const materials = describeMaterials(rig);

  scene.remove(rig.root);
  rig.dispose();

  return {
    variant: variant.id,
    label: `${family.label} · ${variant.label}`,
    family: family.label,
    rarity: variant.rarity,
    approval: variant.approval ?? 'unset',
    height: +rig.height.toFixed(4),
    bounds: { min: vec3(bounds.min), max: vec3(bounds.max) },
    materials,
    hour: state.hour,
    lightLabel: state.label,
    sunDir: vec3(state.sunDir),
    exposure: +state.exposure.toFixed(3),
    dataUrl,
  };
}

(window as unknown as Record<string, unknown>).showcase = { init, render };
status.textContent = 'mounting runtime…';
