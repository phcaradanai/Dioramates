import { ShaderChunk } from 'three';

/** The rig adds its key before the unshadowed fill. Three keeps this order with or without PCF. */
export function shadeShelteredDirectionalLight(fragment: string, worldPosition: string): string {
  const lighting = ShaderChunk.lights_fragment_begin.replace(
    'getDirectionalLightInfo( directionalLight, directLight );',
    'getDirectionalLightInfo( directionalLight, directLight );\n#if UNROLLED_LOOP_INDEX == 0\n' +
      'directLight.color *= pbDirectSkyVisibility(' + worldPosition + '.xz);\n#endif',
  );
  return fragment.replace('#include <common>', '#include <common>\n' + SHELTER)
    .replace('#include <lights_fragment_begin>', lighting);
}

const SHELTER = /* glsl */ `
  uniform vec4 uSolarShelters[4];
  uniform int uSolarShelterCount;

  float pbDirectSkyVisibility(vec2 p) {
    for (int i = 0; i < 4; i++) {
      if (i >= uSolarShelterCount) break;
      vec4 r = uSolarShelters[i];
      if (all(greaterThanEqual(p, r.xy)) && all(lessThanEqual(p, r.zw))) return 0.0;
    }
    return 1.0;
  }
`;
