import * as THREE from 'three';

// Read the largest distinct cuts once at registration. Each plane supports the
// complete (bevels included) convex gem. No vertex or index buffers are edited.
const CUTS = 28;

function supportPlanes(g: THREE.BufferGeometry): THREE.Vector4[] {
  const p = g.getAttribute('position');
  const index = g.index;
  const cuts: THREE.Vector3[] = [];
  const at = (i: number) => new THREE.Vector3().fromBufferAttribute(p, index ? index.getX(i) : i);
  for (let i = 0; i < (index?.count ?? p.count); i += 3) {
    const a = at(i);
    cuts.push(at(i + 1).sub(a).cross(at(i + 2).sub(a)));
  }
  cuts.sort((a, b) => b.lengthSq() - a.lengthSq());
  const planes: THREE.Vector4[] = [];
  const point = new THREE.Vector3();
  for (const n of cuts) {
    if (!n.lengthSq()) continue;
    n.normalize();
    if (planes.some(v => n.x * v.x + n.y * v.y + n.z * v.z > 0.98)) continue;
    let d = -Infinity;
    for (let i = 0; i < p.count; i++) d = Math.max(d, n.dot(point.fromBufferAttribute(p, i)));
    planes.push(new THREE.Vector4(n.x, n.y, n.z, d));
    if (planes.length === CUTS) break;
  }
  while (planes.length < CUTS) planes.push(new THREE.Vector4(0, 0, 0, 1));
  return planes;
}

// Candidate C retains its native material, IOR, coat, RGB dispersion and
// scene transmission. Trace one exit in local space to find the path length.
const optics = /* glsl */ `
  mat3 toView = mat3(viewMatrix) * mat3(modelMatrix);
  mat3 toLocal = inverse(toView);
  vec3 inside = refract(-geometryViewDir, normal, 1.0/material.ior);
  vec3 ray = normalize(toLocal * inside);
  float depth = thickness * 1.65;
  float face = 10.0, adjacent = 10.0, corner = 10.0;
  vec3 back = -normal;
  for (int i = 0; i < ${CUTS}; ++i) {
    vec4 plane = opalCuts[i];
    float distanceToCut = max(0.0, plane.w-dot(plane.xyz,opalPosition));
    corner = min(corner,max(adjacent,distanceToCut));
    adjacent = min(adjacent,max(face,distanceToCut));
    face = min(face,distanceToCut);
    float denom = dot(plane.xyz, ray);
    if (denom > 0.0001) {
      float hit = distanceToCut / denom;
      if (hit < depth) {
        depth = hit;
        back = transpose(toLocal) * plane.xyz;
      }
    }
  }
  back = normalize(back);
  float incidence = saturate(dot(back, inside));
  float critical = sqrt(1.0 - 1.0 / (material.ior * material.ior));
  float bounce = 1.0 - smoothstep(critical-0.09, critical+0.09, incidence);
  float seam = 1.0 - smoothstep(0.00005,clamp(0.44*length(fwidth(opalPosition)),0.0010,0.0026),adjacent-face);
  float point = 1.0 - smoothstep(0.0002,0.0035,corner-face);
  vec3 reflected = reflect(inside, back);
  vec3 reverseRay = normalize(toLocal * reflected);
  vec3 start = opalPosition + depth*ray;
  vec3 pavilion = normal;
  float path = 1.0;
  for (int i = 0; i < ${CUTS}; ++i) {
    vec4 plane = opalCuts[i];
    float denom = dot(plane.xyz, reverseRay);
    if (denom > 0.0001) {
      float hit = (plane.w-dot(plane.xyz, start)) / denom;
      if (hit > 0.00001 && hit < path) {
        path = hit;
        pavilion = transpose(toLocal) * plane.xyz;
      }
    }
  }
  pavilion = normalize(pavilion);
  material.thickness = max(0.001, depth);
  material.attenuationColor = mix(attenuationColor, vec3(0.88,0.91,1.0), 0.76);
`;

const reflection = /* glsl */ `
  #ifdef USE_ENVMAP
    vec3 returnLight = getIBLRadiance(-reflected, -pavilion, 0.12);
    float fire = saturate(dot(pavilion, reflected));
    float tilt = saturate(dot(normal,geometryViewDir));
    vec3 film = evalIridescence(1.0, material.iridescenceIOR, max(0.22,incidence),
      mix(260.0,540.0,0.48*fire+0.32*band+0.20*tilt), vec3(0.19));
    vec3 sheen = film - vec3(dot(film,vec3(0.33333)));
    vec3 core = transmitted.rgb * (1.0 + clamp(1.95*sheen, -0.25, 0.25));
    vec3 internal = returnLight * mix(opalTint, vec3(1.0), 0.62);
    float glint = smoothstep(0.76,0.99,fire);
    transmitted.rgb = mix(core, internal, 0.06+0.23*bounce);
    transmitted.rgb += internal * (0.16 + 0.90*glint + 0.23*bounce);
    // The critical-angle window catches the studio along individual cuts.
    float flash = 1.0 - smoothstep(0.0,0.065,abs(incidence-critical));
    float ridge = smoothstep(0.12,0.42,geometryRoughness);
    transmitted.rgb += returnLight * (2.6*flash*flash + 2.0*ridge);
    transmitted.rgb += returnLight * (2.6*point + 1.45*seam*mix(0.06,1.0,glint) + 1.25*pow(1.0-tilt,2.0));
  #endif
`;

export function applyOpal(g: THREE.BufferGeometry, mat: THREE.MeshPhysicalMaterial): void {
  const planes = supportPlanes(g);
  mat.customProgramCacheKey = () => 'celestip-opal-v1';
  mat.onBeforeCompile = shader => {
    shader.uniforms.opalCuts = { value: planes };
    const varying = 'varying vec3 opalPosition, opalTint;\n';
    shader.vertexShader = varying + 'attribute vec4 color_1;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
      opalPosition = position;
      opalTint = color_1.rgb;`,
    );
    const refraction = THREE.ShaderChunk.transmission_fragment
      .replace('material.attenuationColor = attenuationColor;', optics)
      .replace('vec3 v = normalize( cameraPosition - pos );',
        'vec3 v = transformDirectionByInverseViewMatrix(geometryViewDir, viewMatrix);')
      .replace('totalDiffuse = mix(', reflection + '\n totalDiffuse = mix(');
    shader.fragmentShader = varying + `uniform vec4 opalCuts[${CUTS}];\n` + shader.fragmentShader
      .replace('#include <color_fragment>', `
        // Linear pigment from the Blender Color layer and the C review clear mix.
        diffuseColor.rgb = mix(opalTint*vec3(1.03,1.15,1.25), vec3(0.95,0.965,1.0), 0.06);`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        float band = smoothstep(-0.32,0.29,opalTint.r-opalTint.g);
        material.iridescenceThickness = mix(iridescenceThicknessMinimum, iridescenceThicknessMaximum, band);`)
      .replace('#include <transmission_fragment>', refraction);
  };
}

export function applySatin(mat: THREE.MeshPhysicalMaterial): void {
  // Keep the approved KHR_materials_sheen layer, including its roughness.
  mat.iridescence = 0.08;
  mat.iridescenceIOR = 1.35;
  mat.clearcoat = 0.21;
  mat.clearcoatRoughness = 0.34;
  mat.customProgramCacheKey = () => 'celestip-satin-v1';
  mat.onBeforeCompile = shader => {
    const position = 'varying vec3 satinPosition;\n';
    shader.vertexShader = position + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n satinPosition = position;');
    shader.fragmentShader = position + shader.fragmentShader.replace(
      '#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      // Soft chroma keys operate on the filtered linear paint. Keep its alpha,
      // albedo, UVs and packed ORM intact. Protect the warm pink cheek pigment.
      vec3 paint = diffuseColor.rgb;
      float gold = smoothstep(0.19,0.36,paint.g-paint.b);
      float petal = smoothstep(0.15,0.29,paint.b-paint.g) * smoothstep(0.035,0.11,paint.r-paint.g);
      // The original paint script places cheeks at ±0.168, 0.205 m.
      vec2 delta = (abs(satinPosition.xy)-vec2(0.168,0.205))/vec2(0.044,0.026);
      float cheek = (1.0-smoothstep(1.2,2.6,length(delta))) * smoothstep(0.12,0.19,satinPosition.z);
      float pearl = max(gold,petal);
      material.sheenColor *= mix(vec3(0.82,0.76,0.92),vec3(1.0),cheek);
      material.iridescence = mix(0.08,0.21,pearl)*max(0.001,1.0-cheek);
      material.iridescenceThickness = 325.0 + 90.0*gold - 42.0*petal;
      material.clearcoat = mix(0.21+0.24*pearl,0.08,cheek);
      material.clearcoatRoughness = mix(mix(0.34,0.21,pearl),0.28,cheek);
      material.roughness *= mix(0.93-0.15*pearl,1.0,cheek);`,
    ).replace('#include <aomap_fragment>', `#include <aomap_fragment>
      #ifdef USE_ENVMAP
        float rim = 1.0-saturate(dot(normal,geometryViewDir));
        vec3 nacre = mix(vec3(0.68,0.80,1.0),vec3(0.89,0.80,1.0),rim);
        vec3 softbox = getIBLRadiance(geometryViewDir,normal,0.42);
        reflectedLight.indirectSpecular += softbox * nacre *
          (0.025+0.36*rim*rim+pearl*(0.065+0.07*rim)) * (1.0-cheek);
      #endif`);
  };
}
