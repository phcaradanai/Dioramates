/**
 * Baked impostors (Bible 15). One quad per object, built from a multi-azimuth, fixed-elevation orthographic bake of the
 * original 3D model (tools/trees/bake.mjs). The quad is a standard material patched with the world shader, so the
 * sun, ambient light, fog, weather and cutaway use the shared world uniforms. A sprite remains an approximation of the
 * source PBR mesh: one view cannot retain material response, parallax and hidden geometry at arbitrary angles.
 *
 * Modes (one compiled program each):
 *   billboard  frame 0 on a camera-facing quad: the flat-card baseline
 *   multiview  nearest baked azimuth: pops between views
 *   blend      two neighbouring azimuths cross-faded, atlas normals relit by the scene, depth atlas written to gl_FragDepth
 *   layered    blend plus motion inside the sprite (trunk bend, branch sway, leaf flutter), driven by uWind / uTime
 *   auto       nearest view with an exclusive, hysteretic 3D hand-over (see PropFactory)
 */
import * as THREE from 'three';
import { patchWorldShader, PB_VERT_PROJECT, type WorldUniforms } from './materials.ts';
import type { RepresentationT } from '../core/schema.ts';
import { setAoRole } from './ao.ts';
import { WIND_CHUNK, WIND_UNIFORMS } from './windChunk.ts';

export type ImpostorMode = Exclude<RepresentationT, 'mesh' | 'auto'>;

export interface LodSettings { zoomStart: number; zoomEnd: number; pitchStartDeg: number; pitchEndDeg: number }

export interface ImpostorRecipe {
  id: string;
  kind: string;
  bake: {
    frames: number; cols: number; rows: number; frameSize: number; elevationDeg: number; orthoMeters: number;
    pivotV: number; depthRange: number; height: number; sourceBounds: number[][]; metersPerSourceUnit: number;
    bakeSeconds?: number; padding?: number; premultipliedColor?: boolean; files: { color: string; nd: string };
    material?: { roughness: number; metallic: number; specularColorFactor: [number, number, number] };
  };
  metric: { height: number };
  look: { alphaCut: number; normalStrength: number; depthStrength: number; barkRef: number[]; foliageThreshold: [number, number] };
  motion: { trunkBend: number; branchSway: number; flutter: number; rootHold: number; crownStart: number };
  anchors: { id: string; kind: string; position: number[]; radius: number }[];
}

const MODE_ID: Record<ImpostorMode, number> = { billboard: 0, multiview: 1, blend: 2, layered: 3 };

const VERT_DECL = /* glsl */ `
uniform vec4 uImpA;
uniform vec4 uImpB;
uniform vec4 uImpE;
varying vec2 vImpUv;
varying vec3 vImpF;
varying vec4 vImpGeo;
varying vec3 vImpW;
varying vec3 vImpR;
varying vec3 vImpOrigin;
`;

// Replaces the standard projection: the quad is rebuilt every frame as a camera-facing plane through the tree centre,
// sized in metres, with its ground pivot fixed to the object's origin whatever the camera does.
const VERT_PROJECT = /* glsl */ `
#ifdef USE_INSTANCING
  mat4 impM = modelMatrix * instanceMatrix;
#else
  mat4 impM = modelMatrix;
#endif
vec3 impOrigin = impM[3].xyz;
float impScale = length(impM[0].xyz);
float impYaw = atan(-impM[0].z, impM[0].x);
vec3 impCenter = impOrigin + vec3(0.0, uImpB.w * 0.5 * impScale, 0.0);
vec3 impW = isOrthographic ? vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z) : normalize(cameraPosition - impCenter);
vec3 impR = normalize(cross(vec3(0.0, 1.0, 0.0), impW));
vec3 impUp = cross(impW, impR);
float impCosP = sqrt(max(1e-4, 1.0 - impW.y * impW.y));
// vertical foreshortening follows the live pitch, so the tree keeps its metric height and its grounded pivot when the camera tilts
float impVC = mix(1.0, impCosP / cos(uImpA.w), uImpE.z);
float impViewAz = atan(impW.x, impW.z);
float impF = mod((impViewAz - impYaw) / 6.28318531 * uImpA.x, uImpA.x);
#if PB_IMP_MODE == 0
  float impFa = 0.0; float impFb = 0.0; float impT = 0.0;
#elif PB_IMP_MODE == 1
  float impFa = mod(floor(impF + 0.5), uImpA.x); float impFb = impFa; float impT = 0.0;
#else
  float impFa = floor(impF); float impFb = mod(impFa + 1.0, uImpA.x); float impT = smoothstep(0.0, 1.0, impF - impFa);
#endif
float impW2 = uImpB.x * impScale;
vec3 impPos = impCenter + impR * position.x * impW2 + impUp * position.y * impW2 * impVC;
vec4 pbWorld = vec4(impPos, 1.0);
vPbWorld = impPos;
vImpUv = position.xy + 0.5;
vImpF = vec3(impFa, impFb, impT);
vImpGeo = vec4(impYaw, impScale, impF - floor(impF), 0.0);
vImpW = impW;
vImpR = impR;
vImpOrigin = impOrigin;
vec4 mvPosition = viewMatrix * pbWorld;
gl_Position = projectionMatrix * mvPosition;
`;

const FRAG_DECL = /* glsl */ `
uniform sampler2D uImpColor;
uniform sampler2D uImpND;
uniform vec4 uImpA;   // frames, cols, rows, elevation (rad)
uniform vec4 uImpB;   // ortho metres, pivot v, depth range m, height m
uniform vec4 uImpC;   // alpha cut, normal strength, depth strength, 1 / frame size
uniform vec4 uImpD;   // trunk bend, branch sway, flutter, root hold
uniform vec4 uImpE;   // crown start, wind on, elevation compensation
uniform vec2 uImpPacking; // per-side padding in view texels, premultiplied linear colour
#ifdef PB_IMP_DEPTH
uniform mat4 projectionMatrix;
#endif
uniform vec3 uImpBark;
uniform vec2 uImpFoliage;
${WIND_UNIFORMS}
${WIND_CHUNK}
varying vec2 vImpUv;
varying vec3 vImpF;
varying vec4 vImpGeo;
varying vec3 vImpW;
varying vec3 vImpR;
varying vec3 vImpOrigin;
vec2 impCell(float i, vec2 uv) {
  float row = floor(i / uImpA.y);
  vec2 cell = vec2(i - row * uImpA.y, uImpA.z - 1.0 - row);
  vec2 h = vec2(0.5 * uImpC.w);
  return (cell + clamp(uv, h, 1.0 - h)) / uImpA.yz;
}
bool impInFrame(vec2 uv) {
  return all(greaterThanEqual(uv, vec2(0.0))) && all(lessThanEqual(uv, vec2(1.0)));
}
vec4 impColor(float frame, vec2 uv) {
  // The derivatives are in the logical view, not the warped coordinates or the atlas cell index.
  vec2 span = 1.0 / uImpA.yz;
  vec2 dx = dFdx(vImpUv);
  vec2 dy = dFdy(vImpUv);
  // Limit coarse mip footprints to the extruded gutter, even when many trees occupy only a few pixels.
  float footprint = max(length(dx), length(dy));
  float limit = max(uImpPacking.x * 0.5, 1.0) * uImpC.w;
  float cap = min(1.0, limit / max(footprint, 1e-6));
  vec4 rgba = textureGrad(uImpColor, impCell(frame, uv), dx * span * cap, dy * span * cap);
  if (!impInFrame(uv)) return vec4(0.0);
  if (uImpPacking.y > 0.5) rgba.rgb /= max(rgba.a, 1.0 / 255.0);
  return rgba;
}
vec4 impND(float frame, vec2 uv) {
  return impInFrame(uv) ? texture2D(uImpND, impCell(frame, uv)) : vec4(0.5, 0.5, 1.0, 0.0);
}
vec3 impFrameNormal(vec3 n, float fi) {
  float a = 6.28318531 * fi / uImpA.x + vImpGeo.x;
  float ce = cos(uImpA.w);
  vec3 w = vec3(sin(a) * ce, sin(uImpA.w), cos(a) * ce);
  vec3 r = vec3(cos(a), 0.0, -sin(a));
  return n.x * r + n.y * cross(w, r) + n.z * w;
}
#ifdef PB_IMP_REPROJECT
// One conservative correction for a continuous surface. A jump across a depth edge cannot recover hidden geometry.
vec2 impParallax(float fi, float ang, vec2 uv) {
  float d = impND(fi, uv).a;
  if (d <= 0.0) return uv;
  float z = (d - 0.5) * 2.0 * uImpB.z * uImpC.z / uImpB.x * cos(uImpA.w);
  vec2 u = uv;
  u.x = 0.5 + (uv.x - 0.5 - z * sin(ang)) / max(cos(ang), 0.5);
  float other = impND(fi, u).a;
  return other > 0.0 && abs(other - d) < 0.04 ? u : uv;
}
#endif
// Motion inside the sprite, in sprite-plane metres: roots hold, the trunk leans, branches sway, leaves flutter.
vec2 impWindShift(vec2 uv, vec3 srgb) {
  float h = max((uv.y - uImpB.y) * uImpB.x / cos(uImpA.w) / uImpB.w, 0.0);
  float root = smoothstep(uImpD.w, uImpD.w + 0.4, h);
  float crown = smoothstep(uImpE.x, uImpE.x + 0.35, h);
  float fol = smoothstep(uImpFoliage.x, uImpFoliage.y, distance(srgb, uImpBark));
  float ph = dot(vImpOrigin.xz, vec2(1.731, 1.137));
  float gst = pbWindSample(vImpOrigin.xz).z * uWind.w;
  float s = pbWindPush(vImpOrigin.xz, ph);
  float along = dot(vec3(uWind.x, 0.0, uWind.y), vImpR);
  float bend = (uImpD.x * root * root + uImpD.y * crown * fol * 0.5) * s * h;
  float gustWobble = sin(uTime * 1.7 + ph * 1.3 + h * 2.0) * 0.5 * s * uImpD.y * crown * fol * 0.25;
  float flutter = sin(uv.x * 90.0 + uv.y * 70.0 + uTime * 5.0 + ph) * uImpD.z * fol * crown * (uWind.z + gst) * 0.035;
  return vec2(along * bend + gustWobble + flutter, flutter * 0.4 - abs(bend) * 0.12) / uImpB.x;
}
`;

const FRAG_ALBEDO = /* glsl */ `
float impFa = floor(vImpF.x + 0.5);
float impFb = floor(vImpF.y + 0.5);
float impT = vImpF.z;
vec2 impUv = vImpUv;
#if PB_IMP_MODE == 3
  if (uImpE.y > 0.0) {
    vec3 srgb0 = pow(max(impColor(impFa, vImpUv).rgb, vec3(0.0)), vec3(0.4545));
    impUv -= impWindShift(vImpUv, srgb0);
  }
#endif
#if PB_IMP_MODE >= 2
  vec2 impUa = impUv, impUb = impUv;
  #ifdef PB_IMP_REPROJECT
    float impStep = 6.28318531 / uImpA.x;
    impUa = impParallax(impFa, -vImpGeo.z * impStep, impUv);
    impUb = impParallax(impFb, (1.0 - vImpGeo.z) * impStep, impUv);
  #endif
  vec4 impCa = impColor(impFa, impUa);
  vec4 impCb = impColor(impFb, impUb);
  float impWb = impCb.a * impT;
  float impWa = impCa.a * (1.0 - impT);
  float impSum = max(impWa + impWb, 1e-4);
  vec3 impRgb = (impCa.rgb * impWa + impCb.rgb * impWb) / impSum;
  // Never average unrelated surfaces or let an uncovered frame pull an edge toward zero depth.
  bool impUseA = impWa >= impWb;
  vec4 impN = impUseA ? impND(impFa, impUa) : impND(impFb, impUb);
  float impNormalFrame = impUseA ? impFa : impFb;
  float impAlpha = impWa + impWb;
#else
  vec4 impCa = impColor(impFa, impUv);
  vec4 impN = impND(impFa, impUv);
  vec3 impRgb = impCa.rgb;
  float impNormalFrame = impFa;
  float impAlpha = impCa.a;
#endif
if (impAlpha < uImpC.x) discard;
float impDepth = impN.a > 0.0 ? impN.a : 0.5;
diffuseColor.rgb *= impRgb;
vec3 impNw = impN.a > 0.0 ? impFrameNormal(impN.xyz * 2.0 - 1.0, impNormalFrame) : vImpW;
impNw = normalize(mix(vec3(0.0, 1.0, 0.0), impNw, uImpC.y));
`;

const FRAG_NORMAL = /* glsl */ `
#include <normal_fragment_begin>
normal = normalize((viewMatrix * vec4(impNw, 0.0)).xyz);
`;

// Depth-aware: the sprite plane is pushed toward the camera by the baked depth, so creatures, the ground and other trees
// intersect with the crown and trunk instead of with a card.
const FRAG_DEPTH = /* glsl */ `
#if PB_IMP_MODE >= 1
  vec3 impP = vPbWorld + normalize(vImpW) * ((impDepth - 0.5) * 2.0 * uImpB.z * uImpC.z * vImpGeo.y);
  vec4 impClip = projectionMatrix * viewMatrix * vec4(impP, 1.0);
  gl_FragDepth = clamp(impClip.z / impClip.w * 0.5 + 0.5, 0.0, 1.0);
#endif
#include <dithering_fragment>
`;

export interface ImpostorOptions {
  glaze?: (shader: THREE.WebGLProgramParametersWithUniforms) => void;
  mode: ImpostorMode;
  recipe: ImpostorRecipe;
  color: THREE.Texture;
  nd: THREE.Texture;
  uniforms: WorldUniforms;
  seasonal: boolean;
  wind: boolean;
  depthAware: boolean;
  elevationCompensation: number;
  cutaway?: boolean;
  reproject?: boolean;
}

export function createImpostorMaterial(o: ImpostorOptions): THREE.MeshStandardMaterial {
  const { bake, look, motion } = o.recipe;
  const mat = new THREE.MeshPhysicalMaterial({
    roughness: bake.material?.roughness ?? 0.82,
    metalness: bake.material?.metallic ?? 0,
    envMapIntensity: bake.material ? 1 : 0.6,
  });
  if (bake.material) mat.specularColor.fromArray(bake.material.specularColorFactor);
  mat.defines = { PB_IMP_MODE: MODE_ID[o.mode] };
  if (o.cutaway) mat.defines.PB_CUTAWAY = '';
  mat.defines.PB_WEATHER = ''; // crowns carry snow and wet
  if (o.depthAware && o.mode !== 'billboard') mat.defines.PB_IMP_DEPTH = '';
  if (o.reproject) mat.defines.PB_IMP_REPROJECT = '';
  if (o.seasonal) mat.defines.PB_DECIDUOUS = '';
  const u: Record<string, THREE.IUniform> = {
    uImpColor: { value: o.color },
    uImpND: { value: o.nd },
    uImpA: { value: new THREE.Vector4(bake.frames, bake.cols, bake.rows, THREE.MathUtils.degToRad(bake.elevationDeg)) },
    uImpB: { value: new THREE.Vector4(bake.orthoMeters, bake.pivotV, bake.depthRange, bake.height) },
    uImpC: { value: new THREE.Vector4(look.alphaCut, look.normalStrength, look.depthStrength, 1 / bake.frameSize) },
    uImpPacking: { value: new THREE.Vector2(bake.padding ?? 0, bake.premultipliedColor ? 1 : 0) },
    uImpD: { value: new THREE.Vector4(motion.trunkBend, motion.branchSway, motion.flutter, motion.rootHold) },
    uImpE: { value: new THREE.Vector4(motion.crownStart, o.wind ? 1 : 0, o.elevationCompensation, 0) },
    uImpBark: { value: new THREE.Vector3(...look.barkRef) },
    uImpFoliage: { value: new THREE.Vector2(...look.foliageThreshold) },
  };
  patchWorldShader(mat, o.uniforms, (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_DECL)
      .replace(PB_VERT_PROJECT, VERT_PROJECT);
    shader.fragmentShader = shader.fragmentShader
      .replace('uniform float uTime;', 'uniform float uTime;\n' + FRAG_DECL)
      .replace('#include <map_fragment>', FRAG_ALBEDO)
      .replace('#include <normal_fragment_begin>', FRAG_NORMAL)
      .replace('#include <dithering_fragment>', o.depthAware && o.mode !== 'billboard' ? FRAG_DEPTH : '#include <dithering_fragment>');
    o.glaze?.(shader);
  });
  mat.customProgramCacheKey = () => o.glaze ? 'pb-impostor-glaze' : 'pb-impostor-v3';
  return mat;
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * The endpoints are the two hysteresis thresholds. Between them, keep the currently displayed representation.
 * @param projY camera.projectionMatrix.elements[5]; @param pxHeight drawing-buffer height; @param viewZ distance along the view axis;
 * @param sinElev camera height over the object / distance to it; @param scale object scale
 */
export function lodAmount(recipe: ImpostorRecipe, lod: LodSettings, projY: number, pxHeight: number, viewZ: number, sinElev: number, scale: number): number {
  const ratio = (projY * pxHeight * 0.5) / Math.max(viewZ, 0.01) * scale * (recipe.bake.orthoMeters / recipe.bake.frameSize);
  const err = Math.abs(Math.asin(Math.min(1, Math.max(-1, sinElev))) - THREE.MathUtils.degToRad(recipe.bake.elevationDeg));
  const d = THREE.MathUtils.degToRad;
  return Math.max(smooth(lod.zoomStart, lod.zoomEnd, ratio), smooth(d(lod.pitchStartDeg), d(lod.pitchEndDeg), err));
}

// Same wind as impWindShift, on the geometry: the sprite shifts texels along the view-right axis by (wind · right) * bend,
// the mesh moves its vertices by wind * bend, so both lean the same way by the same amount. Crown mask by height only
// (the sprite also masks by foliage colour: the mesh trunk above crownStart is thin and moves little anyway).
const MESH_WIND_VERT = /* glsl */ `
vec3 pbMeshWind(vec3 wp, vec3 origin, float sc) {
  float h = max(wp.y - origin.y, 0.0) / max(uMeshWind.w * sc, 1e-3);
  float root = smoothstep(uMeshMotion.w, uMeshMotion.w + 0.4, h);
  float crown = smoothstep(uMeshMotion.z, uMeshMotion.z + 0.35, h);
  float ph = dot(origin.xz, vec2(1.731, 1.137));
  float gst = pbWindSample(origin.xz).z * uWind.w;
  float s = pbWindPush(origin.xz, ph);
  float bend = (uMeshMotion.x * root * root + uMeshMotion.y * crown * 0.5) * s * h;
  float wobble = sin(uTime * 1.7 + ph * 1.3 + h * 2.0) * 0.5 * s * uMeshMotion.y * crown * 0.25;
  float flutter = sin(wp.x * 9.0 + wp.y * 7.0 + uTime * 5.0 + ph) * 0.035 * (uWind.z + gst) * crown * uMeshWind.z;
  vec2 dir = uWind.xy;
  return vec3(dir.x * bend - dir.y * (wobble + flutter), -abs(bend) * 0.12, dir.y * bend + dir.x * (wobble + flutter)) * uMeshWind.x * sc;
}
`;

/**
 * Patch the 3D reference mesh of a hybrid object: the world shader (already applied by patchWorldShader) plus the
 * recipe's optional wind. Call from patchWorldShader's `extend`.
 */
export function extendMeshShader(shader: THREE.WebGLProgramParametersWithUniforms, recipe: { motion: ImpostorRecipe['motion']; bake: Pick<ImpostorRecipe['bake'], 'height' | 'metersPerSourceUnit'> }, gain = 1): void {
  const m = recipe.motion;
  Object.assign(shader.uniforms, {
    uMeshMotion: { value: new THREE.Vector4(m.trunkBend, m.branchSway, m.crownStart, m.rootHold) },
    // y = metres per mesh unit: the reference mesh is in source units (×metersPerSourceUnit to metres), so its world scale
    // carries that factor. Heights and offsets are measured against the object's real scale, not the unit conversion.
    uMeshWind: { value: new THREE.Vector4(gain, 1 / (recipe.bake.metersPerSourceUnit || 1), m.flutter, recipe.bake.height) },
  });
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform vec4 uMeshMotion;\nuniform vec4 uMeshWind;\n')
    .replace('varying vec3 vPbWorld;', 'varying vec3 vPbWorld;\n' + MESH_WIND_VERT)
    .replace('vPbWorld = pbWorld.xyz;', 'pbWorld.xyz += pbMeshWind(pbWorld.xyz, pbOrigin, length(modelMatrix[0].xyz) * uMeshWind.y);\nvPbWorld = pbWorld.xyz;');
}

const quad = new THREE.PlaneGeometry(1, 1);

/** The camera-facing quad. It is rebuilt in the vertex shader, so it must never be frustum-culled by its resting geometry. */
export function createImpostorMesh(material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(quad, material);
  mesh.frustumCulled = false;
  mesh.name = 'impostor';
  // The override-material prepass has neither the custom projection nor coverage: it would occlude as a solid square.
  setAoRole(mesh, 'skip');
  return mesh;
}

const proxyMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

/**
 * Physical stand-in for the sprite: a crown ellipsoid and a trunk cylinder. It casts the (fixed, world-space) shadow, so
 * the shadow never turns with the camera, and it is what picking and anchors see. Collision is the object's own collider.
 */
export interface ShadowProxy {
  group: THREE.Group;
  meshes: THREE.Mesh[];
}

export function createShadowProxy(recipe: ImpostorRecipe): ShadowProxy {
  const { bake, motion } = recipe;
  const b = bake.sourceBounds;
  const s = bake.metersPerSourceUnit;
  const radius = Math.max(Math.abs(b[0][0]), Math.abs(b[1][0]), Math.abs(b[0][1]), Math.abs(b[1][1])) * s * 0.9;
  const base = motion.crownStart * bake.height;
  const crown = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 9), proxyMaterial);
  crown.scale.set(radius, (bake.height - base) / 2, radius);
  crown.position.y = base + (bake.height - base) / 2;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, base + 0.3, 8), proxyMaterial);
  trunk.position.y = (base + 0.3) / 2;
  for (const m of [crown, trunk]) {
    m.castShadow = true;
    m.name = 'proxy';
  }
  const group = new THREE.Group();
  group.name = 'shadow-proxy';
  group.add(crown, trunk);
  return { group, meshes: [crown, trunk] };
}
