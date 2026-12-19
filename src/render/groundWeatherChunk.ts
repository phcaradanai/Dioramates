/**
 * Ground weather shader chunk (P03 ENV-06/07/08/09): what the ground fragment does with the reactive surface field.
 * `materials.ts` splices `GROUND_WEATHER_DECL` into the ground fragment header and `GROUND_WEATHER_BODY` into the
 * `PB_GROUND` branch of the world fragment; `SurfaceView` feeds the textures and uniforms.
 *
 * Inputs (all measured, never a global tint):
 * - `uSurface`      r wet, g standing water, b snow depth, a grass pressure          (bilinear, per cell)
 * - `uSurfaceMeta`  r porosity, g sky exposure, b level height / 4 m, a 1 where a cell exists (one texel per cell)
 *
 * Design notes (ideas credited in `content/techniques.json`; no source was copied):
 * - Only porous ground darkens with water; stone keeps most of its colour and turns glossy first (specular fades in before
 *   the albedo changes), so wet stone never reads as dark plastic.
 * - Puddles show a 4-layer cell ripple, each layer switched on by a quarter of the rain intensity, only inside the standing
 *   water and only where the sky is open: no rings under a canopy or a roof. The sheet itself is a DARK tint (`uPuddleLook`):
 *   a puddle must read darker and bluer than merely wet ground, never brighter.
 * - Snow is gated by the up-facing normal (no snow on vertical faces). Its thickness is the SAME field as its normal: the
 *   gradient of the snow channel tilts the shading normal, so drifts have a lit and a shaded side. Thin snow lets the ground show.
 * - The field is read with a layer-aware bilinear filter: a tap belonging to a cell whose level differs from the fragment's
 *   height by more than the layer band is ignored, so a raised mound never bleeds wetness or snow onto the ground beneath it.
 */
import * as THREE from 'three';

export interface GroundWeatherUniforms {
  /** r porosity, g sky exposure, b level height / 4 m, a cell exists. Same size and cell order as `uSurface`. */
  uSurfaceMeta: { value: THREE.Texture };
  /** x rain 0..1, y ripple normal strength, z snow normal strength, w snow shade (cool tint of thick snow). */
  uRainLook: { value: THREE.Vector4 };
  /** x damp darkening, y wet roughness floor, z/w up-facing slope cut (fully tilted .. fully flat). */
  uRainLook2: { value: THREE.Vector4 };
  /** xyz ripple layer thresholds (fractions of full intensity), w layer band in metres. */
  uRippleLayers: { value: THREE.Vector4 };
  /** x tint brightness (scale on uPuddleTint), y colour mix, z edge band above the threshold, w roughness of a full puddle. */
  uPuddleLook: { value: THREE.Vector4 };
}

export function createGroundWeatherUniforms(): GroundWeatherUniforms {
  return {
    uSurfaceMeta: { value: new THREE.Texture() },
    uRainLook: { value: new THREE.Vector4(0, 0.2, 0.9, 0.2) },
    uRainLook2: { value: new THREE.Vector4(0.52, 0.34, 0.5, 0.86) },
    uRippleLayers: { value: new THREE.Vector4(0.25, 0.5, 0.75, 0.125) },
    uPuddleLook: { value: new THREE.Vector4(0.28, 0.85, 0.05, 0.14) },
  };
}

/** Level height is stored in 8 bits over this range (m); 4 m / 255 is far finer than the 0.25 m level step. */
export const META_HEIGHT_RANGE = 4;

export const GROUND_WEATHER_DECL = /* glsl */ `
uniform sampler2D uSurfaceMeta;
uniform vec4 uTrail;
uniform vec3 uTrailTint;
uniform vec4 uRainLook;
uniform vec4 uRainLook2;
uniform vec4 uRippleLayers;
uniform vec4 uPuddleLook;
struct PbGround { vec4 field; vec4 meta; };
// Layer-aware bilinear read: taps from another level (or no cell at all) get zero weight and the rest renormalise.
PbGround pbGroundSample(vec3 wp) {
  ivec2 size = textureSize(uSurface, 0);
  vec2 s = (wp.xz - uSurfaceRect.xy) * uSurfaceRect.zw * vec2(size) - 0.5;
  ivec2 i0 = ivec2(floor(s));
  vec2 f = s - vec2(i0);
  PbGround g = PbGround(vec4(0.0), vec4(0.0));
  float wsum = 0.0;
  for (int k = 0; k < 4; k++) {
    ivec2 o = ivec2(k & 1, k >> 1);
    ivec2 t = clamp(i0 + o, ivec2(0), size - 1);
    vec4 m = texelFetch(uSurfaceMeta, t, 0);
    float w = (o.x == 1 ? f.x : 1.0 - f.x) * (o.y == 1 ? f.y : 1.0 - f.y);
    w *= m.a * step(abs(m.b * ${META_HEIGHT_RANGE.toFixed(1)} - wp.y), uRippleLayers.w);
    g.field += texelFetch(uSurface, t, 0) * w;
    g.meta += m * w;
    wsum += w;
  }
  if (wsum > 1e-4) { g.field /= wsum; g.meta /= wsum; } else { g.field = vec4(0.0); g.meta = vec4(0.0); }
  return g;
}
// Snow depth tap one blur radius away; off-level or missing cells fall back to the centre so rims of tiles and the mound keep their depth.
float pbSnowTap(vec3 p, float centre) {
  PbGround t = pbGroundSample(p);
  return t.meta.a > 0.5 ? t.field.b : centre;
}
// One ripple layer: a drop per cell at a jittered centre, a ring growing and fading with the cell's own phase. Returns the water slope.
vec2 pbRippleLayer(vec2 p, float scale, float seed) {
  vec2 q = p * scale;
  vec2 id = floor(q);
  vec2 f = fract(q) - 0.5;
  float h = fract(sin(dot(id + seed * 17.0, vec2(127.1, 311.7))) * 43758.5453);
  float h2 = fract(h * 91.7 + seed);
  vec2 d = f - (vec2(h, h2) - 0.5) * 0.4;
  float r = length(d);
  float age = fract(uTime * (0.8 + 0.5 * h2) + h * 7.0);
  float ring = age * 0.46;
  float band = (r - ring) / 0.06;
  float wave = sin((r - ring) * 44.0) * exp(-band * band) * (1.0 - age) * (1.0 - age);
  return d / max(r, 1e-3) * wave * step(0.3, h2);
}
`;

export const GROUND_WEATHER_BODY = /* glsl */ `
      PbGround pg = pbGroundSample(vPbWorld);
      vec4 field = pg.field;
      float porosity = pg.meta.r;
      float sky = pg.meta.g;
      float grain = sin(vPbWorld.x * 23.0 + sin(vPbWorld.z * 17.0)) * sin(vPbWorld.z * 31.0) * 0.07;
      float blotch = sin(vPbWorld.x * 7.3 + sin(vPbWorld.z * 5.1)) * sin(vPbWorld.z * 6.1 + sin(vPbWorld.x * 4.3)) * 0.16;
      float flatness = smoothstep(uRainLook2.z, uRainLook2.w, up);
      // the standing water's edge wanders with the micro-relief, so a shallow puddle is a ragged patch and a deep one a clean sheet
      float sheet = smoothstep(uPuddleThreshold, uPuddleThreshold + uPuddleLook.z, field.g + grain * 0.35 + blotch * 0.45) * flatness;
      // snow: depth is blurred over ~1.4 cells (tent of five taps) so the sheet is continuous and has no per-cell domes
      float snowC = field.b;
      vec2 snowGrad = vec2(0.0);
      if (field.b > 0.0015) {
        vec2 hs = 0.7 / (uSurfaceRect.zw * vec2(textureSize(uSurface, 0)));
        float sxp = pbSnowTap(vPbWorld + vec3(hs.x, 0.0, 0.0), field.b);
        float sxn = pbSnowTap(vPbWorld - vec3(hs.x, 0.0, 0.0), field.b);
        float szp = pbSnowTap(vPbWorld + vec3(0.0, 0.0, hs.y), field.b);
        float szn = pbSnowTap(vPbWorld - vec3(0.0, 0.0, hs.y), field.b);
        snowC = (field.b * 2.0 + sxp + sxn + szp + szn) / 6.0;
        snowGrad = vec2(sxp - sxn, szp - szn) / (2.0 * hs);
      }
      // thin snow still forms a sheet (its extent is fixed early), the depth shows as thickness, tint and slope
      float thick = smoothstep(0.3, 0.95, snowC);
      float cover = smoothstep(0.03, 0.26, snowC + (grain * 0.8 + blotch * 0.55) * (1.0 - thick * 0.6)) * flatness * smoothstep(0.0, 0.03, snowC);
      float damp = field.r * top * (1.0 - cover);
      // wetness: porous ground darkens, stone mostly turns glossy (specular first, albedo second)
      diffuseColor.rgb *= 1.0 - uRainLook2.x * damp * (0.2 + 0.8 * porosity);
      roughnessFactor = mix(roughnessFactor, uRainLook2.y, smoothstep(0.0, 0.4, damp) * (1.0 - 0.55 * porosity));
      #ifndef PB_BLADE
      // trodden path: where a creature walked, pressed grass lies flat and catches the sky, a lighter sage swath that
      // fades as the meadow stands back up (field.a = recent grass pressure; uTrail.x = 0 everywhere but the habitats that ask)
      if (uTrail.x > 0.0 && field.a > 0.003) {
        float worn = smoothstep(0.03, 0.5, field.a + grain * 0.6 + blotch * 0.25) * smoothstep(0.0, 0.03, field.a) * uTrail.x * top;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uTrailTint * 1.32, worn); // lighter: flattened blades catch the sky
      }
      #endif
      // standing water: a dark tint, so the puddle reads deeper than the wet ground around it
      diffuseColor.rgb = mix(diffuseColor.rgb, uPuddleTint * uPuddleLook.x, sheet * uPuddleLook.y);
      roughnessFactor = mix(roughnessFactor, uPuddleLook.w, sheet);
      #ifndef FLAT_SHADED
      vec2 wobble = vec2(cos(vPbWorld.z * 31.0 + uTime * 4.0), sin(vPbWorld.x * 24.0 - uTime * 3.0)) * 0.02;
      float rainRing = uRainLook.x * sky * sheet;
      vec2 slope = vec2(0.0);
      if (rainRing > 0.01) {
        slope += pbRippleLayer(vPbWorld.xz, 7.0, 1.0) * smoothstep(0.02, 0.12, uRainLook.x);
        slope += pbRippleLayer(vPbWorld.xz, 9.3, 2.0) * smoothstep(uRippleLayers.x, uRippleLayers.x + 0.1, uRainLook.x);
        slope += pbRippleLayer(vPbWorld.xz, 12.1, 3.0) * smoothstep(uRippleLayers.y, uRippleLayers.y + 0.1, uRainLook.x);
        slope += pbRippleLayer(vPbWorld.xz, 15.7, 4.0) * smoothstep(uRippleLayers.z, uRippleLayers.z + 0.1, uRainLook.x);
      }
      normal = normalize(normal + mat3(viewMatrix) * vec3(wobble.x + slope.x * rainRing * uRainLook.y, 0.0, wobble.y + slope.y * rainRing * uRainLook.y) * sheet);
      diffuseColor.rgb += length(slope) * rainRing * 0.035;
      #endif
      float cov = cover;
      float litSnow = clamp(0.5 + 3.0 * (grain * 0.8 + blotch * 0.55) + 0.5 * (up - 0.8), 0.0, 1.0);
      #ifdef PB_BLADE
        // grass blades: a thick sheet buries their bases, then dusts the tips from the top; flecks break the edge
        float lvl = max(vPbWorld.y - pg.meta.b * ${META_HEIGHT_RANGE.toFixed(1)}, 0.0);
        // grain only breaks up snow that exists: zero cell snow must stay exactly zero (clear weather)
        float cellSnow = smoothstep(0.03, 0.26, snowC + (grain * 0.8 + blotch * 0.55) * (1.0 - thick * 0.6)) * smoothstep(0.0, 0.03, snowC);
        float bury = 0.02 + uSnowLook.w * thick;
        float buried = (1.0 - smoothstep(bury, bury + 0.04, lvl)) * cellSnow;
        float prog = smoothstep(0.2, 0.85, snowC) * uSnowLook2.x;
        float flecks = smoothstep(0.25, 0.75, 0.5 + (grain * 0.8 + blotch * 0.55) * 2.6 + prog * 0.6);
        float dust = prog * smoothstep(0.07, 0.19, lvl) * (0.55 + 0.45 * top) * flecks;
        cov = max(cover, clamp(max(buried, dust), 0.0, 1.0));
        litSnow = clamp(litSnow * 0.5 + 0.35 + 0.5 * top, 0.0, 1.0);
      #endif
      // snow: thickness tilts the normal (same field), thin snow lets the ground show through
      if (cov > 0.002) {
        #ifndef FLAT_SHADED
        vec3 nw = inverseTransformDirection(normal, viewMatrix);
        nw.xz -= (clamp(snowGrad, vec2(-1.2), vec2(1.2)) * 0.22 + vec2(cos(vPbWorld.z * 13.0 + vPbWorld.x * 3.0), sin(vPbWorld.x * 11.0 - vPbWorld.z * 2.0)) * 0.035) * uRainLook.z * cov;
        normal = normalize(transformDirection(nw, viewMatrix));
        #endif
        // lit crests are clean white, shaded dips and drift flanks cool toward blue
        vec3 snowCol = uSnowTint * (0.94 + 0.3 * grain) * mix(vec3(1.0 - 0.5 * uSnowLook.z, 1.0 - 0.25 * uSnowLook.z, 1.0), vec3(1.04), litSnow);
        snowCol *= mix(vec3(1.0), vec3(0.88, 0.95, 1.08), thick * clamp(uRainLook.w * 3.0, 0.0, 1.0));
        #ifdef PB_TERRAIN_FINISH
          snowCol *= mix(vec3(1.0), terrainTint, 0.22) * (1.0 + terrainGrain * uTerrainFinish.z * 0.42);
        #endif
        diffuseColor.rgb = mix(diffuseColor.rgb, snowCol, cov * mix(0.8, 1.0, thick));
        roughnessFactor = mix(roughnessFactor, 0.88, cov);
      }
      if (uSurfaceLook.w > 0.0) {
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.14, 0.24, 0.62), vec3(0.98, 0.48, 0.08), field.r), 0.85 * top);
      }
`;
