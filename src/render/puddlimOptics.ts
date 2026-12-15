import * as THREE from 'three';

/**
 * Approved Three.js r187 WebGL2 optical shaders for frozen Puddlim Q4 hero variants:
 * - PUD-009 Pearlescent R03 (`applyPearlNacreOptics`): Fresnel pearl / mother-of-pearl nacre
 *   with dynamic thin-film iridescence and dual-lobe IBL reflection.
 * - PUD-007 Jellydrop R02 (`applyJellyWaterOptics`, `applyJellyCoreOptics`): Thin-lens
 *   watery-jelly outer membrane revealing the luminous inner droplet core.
 */

export function applyPearlNacreOptics(mat: THREE.MeshPhysicalMaterial, kind: 'pearl' | 'shell'): void {
  const isPearl = kind === 'pearl';
  const mixAmt = isPearl ? '0.24' : '0.22';
  const glossGain = isPearl ? '0.42' : '0.32';
  const satinGain = isPearl ? '0.22' : '0.20';
  mat.customProgramCacheKey = () => `puddlim-pearl-nacre-r03-${kind}`;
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
        `material.diffuseColor = mix(material.diffuseColor, orient, ${mixAmt});`,
        'material.diffuseContribution = material.diffuseColor * (1.0 - material.metalness);',
        'float rimNacre = pow(facing, 1.50);',
        'material.iridescence = mix(0.38, 0.72, rimNacre);',
        'material.iridescenceThickness = mix(290.0, 500.0, 0.5 + 0.5 * sin(facing * 4.2 + normal.y * 1.4 + normal.x * 0.8));',
      ].join('\n'))
      .replace('#include <aomap_fragment>', [
        '#include <aomap_fragment>',
        '#ifdef USE_ENVMAP',
        '  float nDotV = saturate(dot(normal, geometryViewDir));',
        '  float nRim = 1.0 - nDotV;',
        '  vec3 filmIri = evalIridescence(1.0, material.iridescenceIOR, max(0.20, nDotV), material.iridescenceThickness, vec3(0.18));',
        '  vec3 iriTint = mix(vec3(1.0), clamp(filmIri * 2.2 + 0.45, 0.68, 1.22), 0.58);',
        '  vec3 orientTint = mix(vec3(0.98, 0.97, 1.0), mix(vec3(0.78, 0.96, 0.97), vec3(0.88, 0.80, 1.0), nRim), smoothstep(0.14, 0.82, nRim));',
        '  vec3 crispCatch = getIBLRadiance(geometryViewDir, normal, 0.064);',
        '  float catchPeak = smoothstep(0.95, 2.35, max(crispCatch.r, max(crispCatch.g, crispCatch.b)));',
        `  reflectedLight.indirectSpecular += crispCatch * mix(vec3(1.0), vec3(1.0, 0.995, 1.0), catchPeak) * (${glossGain} * (0.28 + 0.78 * catchPeak));`,
        '  vec3 satinLobe = getIBLRadiance(geometryViewDir, normal, 0.34);',
        `  reflectedLight.indirectSpecular += satinLobe * orientTint * iriTint * (${satinGain} * (0.28 + 0.88 * nRim * nRim));`,
        '#endif',
      ].join('\n'));
  };
}

export function applyJellyWaterOptics(mat: THREE.MeshPhysicalMaterial): void {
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
      ].join('\n'))
      .replace('#include <dithering_fragment>', [
        'float jEdge = pow(1.0 - saturate(dot(normal, geometryViewDir)), 2.8);',
        'gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.84, 0.91, 1.0), jEdge * 0.30);',
        '#include <dithering_fragment>',
      ].join('\n'));
  };
}

export function applyJellyCoreOptics(mat: THREE.MeshPhysicalMaterial): void {
  mat.customProgramCacheKey = () => 'puddlim-jelly-core-r02c';
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <dithering_fragment>', [
        'gl_FragColor.rgb += diffuseColor.rgb * 0.08;',
        '#include <dithering_fragment>',
      ].join('\n'));
  };
}
