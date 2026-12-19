/**
 * Material library (Bible 03). Every material is built from content/materials.json + palette.json and
 * patched with the shared "world shader": GPU wind + gusts, creature push, impulse shakes, cloud shadows.
 * Materials are cached by key and updated IN PLACE when content changes (Studio live editing).
 */
import * as THREE from 'three';
import { shadeShelteredDirectionalLight } from './solarShelter.ts';
import type { Content, MaterialDefT } from '../core/schema.ts';
import { FOLIAGE_Y_SCALE } from '../core/foliage.ts';
import { makeTerrainTexture, TERRAIN_FINISH_BODY, TERRAIN_FINISH_DECL } from './terrainFinish.ts';
import { WIND_CHUNK, WIND_UNIFORMS } from './windChunk.ts';
import { GROUND_WEATHER_BODY, GROUND_WEATHER_DECL, createGroundWeatherUniforms, type GroundWeatherUniforms } from './groundWeatherChunk.ts';

export interface WorldUniforms {
  uTime: { value: number };
  /** xy = wind direction (xz), z = base strength, w = gust amplitude. The local gust comes from `pbWindSample` (src/render/windChunk.ts). */
  uWind: { value: THREE.Vector4 };
  /** x = 1 / front wavelength, y = front phase (cycles), z = turbulence amplitude, w = turbulence frequency */
  uWindField: { value: THREE.Vector4 };
  /** x, y = turbulence phases (cycles), z = gust event envelope, w = front edge */
  uWindTurb: { value: THREE.Vector4 };
  /** per plant class (0 = grass, 1 = tree): gain, flutter, lag, jitter */
  uWindClass: { value: THREE.Vector4[] };
  /** Creature bend field (src/core/bendField.ts): rg = bend vector × 0.5 + 0.5 over the diorama footprint */
  uBend: { value: THREE.Texture };
  /** x0, z0, 1 / width, 1 / depth of that footprint */
  uBendRect: { value: THREE.Vector4 };
  /** x = maximum bend angle (rad; wind + creature combined never tilt past it), z = bend live */
  uBendLook: { value: THREE.Vector4 };
  /** Bend shading (content `grass.look`): x = bend that reads as fully flattened, y = root crush, z = tip sheen */
  uBendTint: { value: THREE.Vector4 };
  /** Snow carried by each crown, bush and flower patch (src/core/foliage.ts): r = load, g = 1 inside a crown, b / a = its base / top height ÷ FOLIAGE_Y_SCALE */
  uFoliageSnow: { value: THREE.Texture };
  /** x0, z0, 1 / width, 1 / depth of that texture's footprint */
  uFoliageRect: { value: THREE.Vector4 };
  /** per shake: x, z, startTime, strength */
  uShake: { value: THREE.Vector4[] };
  /** per cloud shadow: x, z (on ground, already projected along the sun), radius, strength */
  uClouds: { value: THREE.Vector4[] };
  uSolarShelters: { value: THREE.Vector4[] };
  uSolarShelterCount: { value: number };
  /** night grade: rgb = luminance-normalised tint, a = amount (0 by day) */
  uGrade: { value: THREE.Vector4 };
  /** Creatures and other heroes: the night grade only. The soft day grade never mutes the companions (V01). */
  uGradeHero: { value: THREE.Vector4 };
  /** Share of the lit colour's own hue kept inside the grade (0 = the original luminance-only grade). Per-scene light profile. */
  uGradeChroma: { value: number };
  /** Colour left under a cloud shadow (white = the original neutral darkening; cooler = only blue skylight remains). */
  uCloudCool: { value: THREE.Color };
  /** baked ground light (src/core/ground.ts): rgb = multiplier / 2 over the diorama's footprint */
  uGround: { value: THREE.Texture };
  /** x0, z0, 1/width, 1/depth of that footprint in world units */
  uGroundRect: { value: THREE.Vector4 };
  /** creature-focus cutaway: xyz = the point that must stay visible (the creature's centre), w = hole radius in m (0 = off) */
  uFocus: { value: THREE.Vector4 };
  /** x = softness (share of the radius the hole fades over), y = fade-in distance (m) in front of the creature,
   *  z = backing radius (m, always cut: the creature is behind it), w = y of the lowest ground the hole may open onto */
  uFocusShape: { value: THREE.Vector4 };
  /** x0, z0, 1/width, 1/depth of the tile footprint (no margin): a cut is only made where the view ray still ends on it */
  uCutBounds: { value: THREE.Vector4 };
  /** Wetness, puddle coverage, snow depth, recent grass pressure over the tile footprint. */
  uSurface: { value: THREE.Texture };
  uSurfaceRect: { value: THREE.Vector4 };
  /** x = ground field live, y = exposed object wetness, z = exposed object snow, w = debug field. */
  uSurfaceLook: { value: THREE.Vector4 };
  /** Trodden-path memory on grass ground (scene.atmosphere.trail): x = strength (0 = off, every other habitat). */
  uTrail: { value: THREE.Vector4 };
  uTrailTint: { value: THREE.Color };
  /** dawn ground mist: rgb colour, w amount (0 = none) */
  uMist: { value: THREE.Vector4 };
  /** mist shape: x thickness (m), y ground level (m), z patch scale (1/m), w drift speed (m/s) */
  uMistShape: { value: THREE.Vector4 };
  uSurfaceMeta: GroundWeatherUniforms['uSurfaceMeta'];
  uRainLook: GroundWeatherUniforms['uRainLook'];
  uRainLook2: GroundWeatherUniforms['uRainLook2'];
  uRippleLayers: GroundWeatherUniforms['uRippleLayers'];
  uPuddleLook: GroundWeatherUniforms['uPuddleLook'];
  uPuddleThreshold: { value: number };
  /** x/y = up-normal range where an object starts / fully holds snow, z = blue cast of shaded snow, w = grass base burial height (m) */
  uSnowLook: { value: THREE.Vector4 };
  /** x = grass tip dusting (0..1) */
  uSnowLook2: { value: THREE.Vector4 };
  uSnowTint: { value: THREE.Color };
  uPuddleTint: { value: THREE.Color };
  uAutumnTint: { value: THREE.Color };
  uSeason: { value: THREE.Vector4 };
  /** rgb = air colour (linear), a = haze density per metre */
  uHaze: { value: THREE.Vector4 };
}

export function createWorldUniforms(): WorldUniforms {
  return {
    uTime: { value: 0 },
    uWind: { value: new THREE.Vector4(0.5, 0.86, 0.5, 0) },
    uWindField: { value: new THREE.Vector4(0.1, 0, 0, 0) },
    uWindTurb: { value: new THREE.Vector4(0, 0, 0, 0.3) },
    uWindClass: { value: [new THREE.Vector4(1, 1, 0, 0), new THREE.Vector4(1, 1, 0, 0)] },
    uBend: { value: new THREE.Texture() },
    uBendRect: { value: new THREE.Vector4(0, 0, 1, 1) },
    uBendLook: { value: new THREE.Vector4(0, 0, 0, 0) },
    uBendTint: { value: new THREE.Vector4(0, 0, 0, 0) },
    uFoliageSnow: { value: new THREE.Texture() },
    uFoliageRect: { value: new THREE.Vector4(0, 0, 1, 1) },
    uShake: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, -100, 0)) },
    uClouds: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 1, 0)) },
    uSolarShelters: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },
    uSolarShelterCount: { value: 0 },
    uGrade: { value: new THREE.Vector4(1, 1, 1, 0) },
    uGradeHero: { value: new THREE.Vector4(1, 1, 1, 0) },
    uGradeChroma: { value: 0 },
    uCloudCool: { value: new THREE.Color(1, 1, 1) },
    uGround: { value: new THREE.Texture() },
    uGroundRect: { value: new THREE.Vector4(0, 0, 1, 1) },
    uFocus: { value: new THREE.Vector4(0, 0, 0, 0) },
    uFocusShape: { value: new THREE.Vector4(0.45, 0.8, 0.4, 0) },
    uCutBounds: { value: new THREE.Vector4(0, 0, 1, 1) },
    uSurface: { value: new THREE.Texture() },
    uSurfaceRect: { value: new THREE.Vector4(0, 0, 1, 1) },
    uSurfaceLook: { value: new THREE.Vector4() },
    uTrail: { value: new THREE.Vector4() },
    uTrailTint: { value: new THREE.Color(1, 1, 1) },
    uMist: { value: new THREE.Vector4(1, 1, 1, 0) },
    uMistShape: { value: new THREE.Vector4(0.35, 0, 0.9, 0.05) },
    ...createGroundWeatherUniforms(),
    uPuddleThreshold: { value: 0 },
    uSnowLook: { value: new THREE.Vector4(0.3, 0.8, 0.28, 0.11) },
    uSnowLook2: { value: new THREE.Vector4(0.75, 0, 0, 0) },
    uSnowTint: { value: new THREE.Color() },
    uPuddleTint: { value: new THREE.Color() },
    uAutumnTint: { value: new THREE.Color() },
    uSeason: { value: new THREE.Vector4(0, 1, 0, 0) },
    uHaze: { value: new THREE.Vector4(0.5, 0.55, 0.65, 0) },
  };
}

/** Set the night grade from a tint colour (linear) and amount; the tint is normalised to unit luminance. */
export function setGrade(u: WorldUniforms, tint: THREE.Color, amount: number, hero?: { tint: THREE.Color; amount: number }): void {
  const l = Math.max(1e-4, tint.r * 0.2126 + tint.g * 0.7152 + tint.b * 0.0722);
  u.uGrade.value.set(tint.r / l, tint.g / l, tint.b / l, amount);
  const h = hero ?? { tint, amount };
  const hl = Math.max(1e-4, h.tint.r * 0.2126 + h.tint.g * 0.7152 + h.tint.b * 0.0722);
  u.uGradeHero.value.set(h.tint.r / hl, h.tint.g / hl, h.tint.b / hl, h.amount);
}

const VERT_HEADER = /* glsl */ `
attribute vec2 sway;
uniform float uTime;
${WIND_UNIFORMS}
uniform vec4 uWindClass[2];
uniform sampler2D uBend;
uniform vec4 uBendRect;
uniform vec4 uBendLook;
uniform vec4 uShake[4];
${WIND_CHUNK}
varying vec3 vPbWorld;
varying vec3 vPbBend;
#ifdef PB_GROUND
uniform sampler2D uSurface;
uniform vec4 uSurfaceRect;
uniform vec4 uSurfaceLook;
#endif
/** Rodrigues rotation about a unit axis through the root: |v| is preserved exactly, so blades bend, never stretch. */
vec3 pbRootRotate(vec3 v, vec3 ax, float ang) {
  float s = sin(ang), c = cos(ang);
  return v * c + cross(ax, v) * s + ax * (dot(ax, v) * (1.0 - c));
}
vec3 pbWindOffset(vec3 wp, vec3 origin, float h) {
  vec3 off = vec3(0.0);
  // bend shading source, zero on every early-out path: raw field magnitude, root crush weight, tip sheen weight
  vPbBend = vec3(0.0);
  float w = sway.x;
  if (w <= 0.0) return off;
  float spd = max(sway.y, 0.1);
  // fast authored sway = grass / flower / reed class, slow = tree / bush class; the response blends between the two
  float grassK = smoothstep(0.7, 1.05, spd);
  vec4 cls = mix(uWindClass[1], uWindClass[0], grassK);
  vec2 dir = uWind.xy;
  float t = uTime * spd;
  float ph = dot(origin.xz, vec2(1.731, 1.137));
  // one travelling field for every plant; taller parts sample it upwind (tips lag roots), each plant a beat apart
  vec2 sp = wp.xz - dir * (cls.z * h) + vec2(sin(ph * 1.7), cos(ph * 2.3)) * cls.w;
  vec4 ws = pbWindSample(sp);
  float gust = uWind.w * ws.z;
  float turb = ws.w * uWindField.z;
  float base = uWind.z * (0.55 + 0.45 * sin(t * 1.6 + ph)) * (1.0 + turb);
  float flutter = sin(t * 4.1 + ph * 2.7 + wp.y * 3.0) * 0.22 * (uWind.z + gust) * cls.y;
  float amt = ((base + gust) * cls.x + flutter) * w * h;
  off.xz += dir * amt;
  off.xz += vec2(-dir.y, dir.x) * (sin(t * 2.2 + ph * 1.3) * 0.3 + turb * 0.5) * w * h * (uWind.z + gust) * cls.y;
  // creature bend: low plants pivot on their root like pinned blades. Every horizontal push so far
  // (wind, flutter) is linear in height, so it folds into one root-pinned rotation with the same tip
  // displacement; the creature angle adds on top, clamped so wind + bend never pass the authored ceiling.
  // Mirrored in tests/grassArc.test.ts - transcribe any change here there in the same edit.
  // the height fade softens flower heads and keeps trees out of the corridor bend (both class-gated),
  // but inside one grass blade it would taper the angle per vertex and kink the blade's interior
  // (measured +116% segment stretch on a real walking pass, vs +288% for the old additive branch) -
  // so the grass class skips it and bends as one rigid body at every authored height
  float fadeH = 1.0 - smoothstep(0.25, 0.6, h);
  float low = grassK * mix(fadeH, 1.0, step(0.9, grassK));
  if (uBendLook.z > 0.0 && low > 0.0) {
    vec2 bend = (texture2D(uBend, (wp.xz - uBendRect.xy) * uBendRect.zw).xy - 0.501961) * 2.0;
    vec3 v = wp - origin;
    // rigid wind lean: off grows as w * h (w = mesh height weight), so off / (w * |v|) is the same for
    // every vertex of a blade - one fold angle per plant, tip displacement preserved exactly. Weight-
    // capped classes (flower heads) keep the plain |v| fold: their weight saturates, so dividing by w
    // would strip the authored cap and let the heads flatten with the blades.
    float foldW = mix(1.0, w, smoothstep(0.45, 0.75, grassK));
    vec2 kv = off.xz / max(foldW * length(v), 1e-4);
    float push = length(kv);
    float windTilt = asin(clamp(push, 0.0, 0.999));
    float bmag = length(bend);
    float theta = min(uBendLook.x * min(bmag, 1.0) * low, max(uBendLook.x - windTilt, 0.0));
    vec3 p = v;
    if (windTilt > 0.0) {
      vec2 wd = kv / max(push, 1e-5);
      p = pbRootRotate(p, vec3(wd.y, 0.0, -wd.x), windTilt);
    }
    if (theta > 0.0) {
      vec2 bd = bend / max(bmag, 1e-5);
      p = pbRootRotate(p, vec3(bd.y, 0.0, -bd.x), theta);
    }
    off.xz = p.xz - v.xz;
    off.y += p.y - v.y;
    vPbBend = vec3(bmag * low, 1.0 - smoothstep(0.02, 0.20, h), smoothstep(0.12, 0.30, h));
  }
  #ifdef PB_GROUND
  if (uSurfaceLook.x > 0.0 && h < 0.5) {
    float pressure = texture2D(uSurface, (origin.xz - uSurfaceRect.xy) * uSurfaceRect.zw).a;
    off.y -= pressure * h * 0.52;
    off.xz += dir * pressure * h * 0.34;
  }
  #endif
  // impulse shakes (tree bumped, clicked, bird landing): a damped rock about the plant's root. It used to be added as a
  // sideways offset growing with height (w * h * 6), which sheared tall reeds and flowers several metres when a creature
  // walked into them, so they looked like they swelled. Now the same lean is a rotation about the root: every vertex keeps
  // its distance from the root (no stretch), and the angle is capped so even a hard bump stays a gentle rock.
  vec2 shk = vec2(0.0);
  for (int i = 0; i < 4; i++) {
    vec4 s = uShake[i];
    float age = uTime - s.z;
    if (s.w > 0.0 && age >= 0.0 && age < 3.0) {
      vec2 dd = origin.xz - s.xy;
      float d = length(dd);
      float fall = 1.0 - smoothstep(0.0, 1.0, d);
      float osc = sin(age * 15.0) * exp(-age * 3.2);
      shk += vec2(0.7071, 0.7071) * osc * fall * s.w * 6.0;
    }
  }
  float shkL = length(shk);
  if (shkL > 1e-5) {
    vec3 v0 = wp - origin;
    vec3 cur = v0 + off;
    float r = max(length(cur), 1e-4);
    // same small-angle lean as before (tip offset ~ w * h * |shk|), as an angle, capped at ~17 degrees
    float ang = min(shkL * w * h / r, 0.3);
    vec2 sd = shk / shkL;
    cur = pbRootRotate(cur, vec3(sd.y, 0.0, -sd.x), ang);
    off = cur - v0;
  }
  return off;
}
`;

export const PB_VERT_PROJECT = /* glsl */ `
vec4 pbLocal = vec4( transformed, 1.0 );
vec4 pbOriginL = vec4( 0.0, 0.0, 0.0, 1.0 );
#ifdef USE_BATCHING
  pbLocal = batchingMatrix * pbLocal;
  pbOriginL = batchingMatrix * pbOriginL;
#endif
#ifdef USE_INSTANCING
  pbLocal = instanceMatrix * pbLocal;
  pbOriginL = instanceMatrix * pbOriginL;
#endif
vec4 pbWorld = modelMatrix * pbLocal;
vec3 pbOrigin = ( modelMatrix * pbOriginL ).xyz;
pbWorld.xyz += pbWindOffset( pbWorld.xyz, pbOrigin, max( pbWorld.y - pbOrigin.y, 0.0 ) );
vPbWorld = pbWorld.xyz;
vec4 mvPosition = viewMatrix * pbWorld;
gl_Position = projectionMatrix * mvPosition;
`;

export const CLOUD_SHADE_GLSL = /* glsl */ `
float pbCloudShade(vec3 wp) {
  float s = 1.0;
  for (int i = 0; i < 4; i++) {
    vec4 c = uClouds[i];
    if (c.w > 0.0) {
      float d = distance(wp.xz, c.xy) / c.z;
      s *= 1.0 - c.w * (1.0 - smoothstep(0.25, 1.0, d));
    }
  }
  return s;
}
`;

const FRAG_HEADER = /* glsl */ `
uniform vec4 uClouds[4];
uniform vec4 uGrade;
uniform vec4 uGradeHero;
uniform float uGradeChroma;
uniform vec3 uCloudCool;
varying vec3 vPbWorld;
varying vec3 vPbBend;
uniform vec4 uBendTint;
uniform vec4 uSurfaceLook;
uniform sampler2D uFoliageSnow;
uniform vec4 uFoliageRect;
uniform float uPuddleThreshold;
uniform vec4 uSnowLook;
uniform vec4 uSnowLook2;
uniform vec3 uSnowTint;
uniform vec3 uPuddleTint;
uniform vec3 uAutumnTint;
uniform vec4 uSeason;
uniform vec4 uHaze;
uniform float uTime;
uniform vec4 uMist;
uniform vec4 uMistShape;
float pbMistHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pbMistNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(pbMistHash(i), pbMistHash(i + vec2(1.0, 0.0)), f.x), mix(pbMistHash(i + vec2(0.0, 1.0)), pbMistHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// Dawn ground mist (ADR 0063): thickest at the ground, thinning with height, in slow drifting patches. The tile sides
// below ground level stay clear so the island keeps its edge.
vec3 pbMist(vec3 col, vec3 wp) {
  if (uMist.w <= 0.0) return col;
  vec2 mp = wp.xz * uMistShape.z + vec2(1.0, 0.6) * uTime * uMistShape.w * uMistShape.z;
  float n = pbMistNoise(mp) * 0.62 + pbMistNoise(mp * 2.3 + vec2(7.1, 3.4) - vec2(0.4, 0.9) * uTime * uMistShape.w) * 0.38;
  float h = max(0.0, wp.y - uMistShape.y);
  float m = uMist.w * exp(-h / uMistShape.x) * smoothstep(uMistShape.y - 0.18, uMistShape.y - 0.02, wp.y) * (0.12 + 0.88 * smoothstep(0.36, 0.74, n));
  return mix(col, uMist.rgb, clamp(m, 0.0, 0.85));
}
#ifdef PB_GROUND
uniform sampler2D uGround;
uniform vec4 uGroundRect;
uniform sampler2D uSurface;
uniform vec4 uSurfaceRect;
${GROUND_WEATHER_DECL}
#endif
${TERRAIN_FINISH_DECL}
#ifdef PB_WATERFLOW
uniform vec2 uWaterFlow;
float pbWfHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pbWfNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(pbWfHash(i), pbWfHash(i + vec2(1.0, 0.0)), f.x), mix(pbWfHash(i + vec2(0.0, 1.0)), pbWfHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
#endif
#ifdef PB_CUTAWAY
uniform vec4 uFocus;
uniform vec4 uFocusShape;
uniform vec4 uCutBounds;
// 4 x 4 Bayer ordered dither, 0..1
const float PB_BAYER[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
float pbBayer(vec2 p) {
  ivec2 q = ivec2(mod(floor(p), 4.0));
  return (PB_BAYER[q.x + q.y * 4] + 0.5) / 16.0;
}
// 0..1: how much of this fragment is cut away. Only fragments between the camera and the creature, near the line of sight.
float pbCutaway(vec3 wp) {
  if (uFocus.w <= 0.0) return 0.0;
  vec3 toFocus = uFocus.xyz - cameraPosition;
  float tf = length(toFocus);
  vec3 rd = toFocus / tf;
  float tFrag = dot(wp - cameraPosition, rd);
  float front = tf - tFrag;
  if (front <= 0.0) return 0.0;
  float d = length(wp - (cameraPosition + rd * tFrag));
  float hole = 1.0 - smoothstep(uFocus.w * (1.0 - uFocusShape.x), uFocus.w, d);
  // Never open a window onto nothing. Within the backing radius the creature itself is behind this fragment; further out
  // the view ray must still end on the ground inside the tile footprint (not on the backdrop, or on the user's desktop).
  float backed = 1.0 - smoothstep(uFocusShape.z * 0.75, uFocusShape.z, d);
  if (backed < 1.0) {
    vec3 ray = normalize(wp - cameraPosition);
    float t = ray.y < -0.02 ? ( uFocusShape.w - wp.y ) / ray.y : -1.0;
    vec2 uv = ( wp.xz + ray.xz * max(t, 0.0) - uCutBounds.xy ) * uCutBounds.zw;
    vec2 e = min(uv, 1.0 - uv);
    backed = max(backed, t < 0.0 ? 0.0 : smoothstep(0.0, 0.05, min(e.x, e.y)));
  }
  return hole * backed * smoothstep(0.0, uFocusShape.y, front);
}
#endif
vec3 pbGrade(vec3 lit) {
  if (uGrade.a <= 0.0) return lit;
  float l = dot(lit, vec3(0.2126, 0.7152, 0.0722));
  // chroma 0 = the original luminance-only grade; >0 keeps part of the lit hue under the tint (colour survives at night)
  return mix(lit, mix(l * uGrade.rgb, lit * uGrade.rgb, uGradeChroma), uGrade.a);
}
vec3 pbGradeHero(vec3 lit) {
  if (uGradeHero.a <= 0.0) return lit;
  float l = dot(lit, vec3(0.2126, 0.7152, 0.0722));
  return mix(lit, mix(l * uGradeHero.rgb, lit * uGradeHero.rgb, uGradeChroma), uGradeHero.a);
}
${CLOUD_SHADE_GLSL}
// cloud shadow as colour: darkening plus a shift toward the cool skylight that remains where the sun is blocked
vec3 pbCloudMul(vec3 wp) {
  float s = pbCloudShade(wp);
  return vec3(s) * mix(uCloudCool, vec3(1.0), s);
}
`;

const WEATHER_FRAGMENT = /* glsl */ `
  #include <normal_fragment_maps>
${TERRAIN_FINISH_BODY}
  #if defined(PB_GROUND) || defined(PB_WEATHER) || defined(PB_CUTAWAY)
    float up = inverseTransformDirection(normal, viewMatrix).y;
    float top = smoothstep(0.26, 0.82, up);
  #endif
  #ifdef PB_GROUND
    if (uSurfaceLook.x > 0.0) {
${GROUND_WEATHER_BODY}
    }
    // trampled grass reads as a colour wedge, not just a displacement: crushed, shaded roots and lit tips
    if (uBendTint.x > 0.0 && vPbBend.x > 0.0) {
      float flat01 = clamp(vPbBend.x * uBendTint.x, 0.0, 1.0);
      diffuseColor.rgb *= 1.0 - uBendTint.y * flat01 * vPbBend.y;
      diffuseColor.rgb += uBendTint.z * flat01 * vPbBend.z;
    }
  #elif defined(PB_WEATHER) || defined(PB_CUTAWAY)
    float wet = uSurfaceLook.y * top;
    float snowCover = smoothstep(0.08, 0.78, uSurfaceLook.z);
    // inside a crown, bush or flower patch the snow is that plant's own: it builds from the top, breaks up at the fringe and
    // retreats where the plant has shaken its load off; everywhere else it is the exposed-object mantle
    vec4 foliageSnow = texture2D(uFoliageSnow, (vPbWorld.xz - uFoliageRect.xy) * uFoliageRect.zw);
    float grain = fract(sin(dot(floor(vPbWorld * 34.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    // only fragments inside the crown's own height band take the crown's load: the trunk, roots and anything standing under it use the mantle
    if (foliageSnow.g > 0.5 && vPbWorld.y > foliageSnow.b * ${FOLIAGE_Y_SCALE.toFixed(1)} - 0.05) {
      float crownBase = foliageSnow.b * ${FOLIAGE_Y_SCALE.toFixed(1)};
      float crownTop = foliageSnow.a * ${FOLIAGE_Y_SCALE.toFixed(1)};
      float crown = clamp((vPbWorld.y - crownBase) / max(crownTop - crownBase, 0.05), 0.0, 1.0);
      float thickness = foliageSnow.r * (0.6 + 0.4 * crown) + (grain - 0.5) * 0.2 * foliageSnow.r;
      snowCover = smoothstep(0.1, 0.46, thickness);
    }
    // progressive cap: the cover threshold falls with the up-normal, so curved tops are first flecked and then closed while sides stay bare;
    // per-fragment grain breaks the edge into a broken, soft rim instead of a hard line
    float catchUp = smoothstep(uSnowLook.x, uSnowLook.y, up);
    float capThr = mix(1.3, 0.06, catchUp) + (grain - 0.5) * 0.24;
    // grain can pull the threshold below zero: no coverage must give exactly no cap
    float cap = smoothstep(capThr - 0.12, capThr + 0.12, snowCover) * smoothstep(0.0, 0.05, snowCover);
    diffuseColor.rgb *= 1.0 - 0.22 * wet;
    roughnessFactor = mix(roughnessFactor, 0.31, wet);
    #ifdef PB_CUTAWAY
      diffuseColor.rgb *= mix(vec3(1.0), vec3(1.08, 1.04, 0.93), uSeason.x * 0.7);
    #endif
    #ifdef PB_DECIDUOUS
      float leafValue = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
      diffuseColor.rgb = mix(diffuseColor.rgb, uAutumnTint * (0.5 + leafValue), uSeason.z * 0.82);
    #endif
    // lit flat top is clean white; tilted and shaded parts cool toward blue
    vec3 propSnow = uSnowTint * mix(vec3(1.0 - 0.55 * uSnowLook.z, 1.0 - 0.28 * uSnowLook.z, 1.0), vec3(1.0), smoothstep(0.55, 0.96, up)) * (0.9 + 0.1 * smoothstep(0.7, 1.0, up));
    diffuseColor.rgb = mix(diffuseColor.rgb, propSnow, cap);
    roughnessFactor = mix(roughnessFactor, 0.88, cap);
  #endif
`;

/** Patch a standard material with the world shader; `extend` runs after it (hybrid 2.5D impostors replace the projection and the albedo/normal). */
export function patchWorldShader(mat: THREE.Material, u: WorldUniforms, extend?: (shader: THREE.WebGLProgramParametersWithUniforms) => void): void {
  // Hero materials (creatures) compile their own program variant (cache key below) so the soft day grade can skip them.
  mat.onBeforeCompile = (shader) => {
    const gradeFn = mat.userData.pbHero ? 'pbGradeHero' : 'pbGrade';
    Object.assign(shader.uniforms, u);
    const wf = mat.userData.pbWaterFlow as { value: THREE.Vector2 } | undefined;
    if (wf) shader.uniforms.uWaterFlow = wf;
    const terrain = mat.userData.pbTerrain as Record<string, THREE.IUniform> | undefined;
    if (terrain) Object.assign(shader.uniforms, terrain);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_HEADER)
      .replace('#include <project_vertex>', PB_VERT_PROJECT);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG_HEADER)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n#ifdef PB_CUTAWAY\nif ( pbCutaway( vPbWorld ) > pbBayer( gl_FragCoord.xy ) ) discard;\n#endif')
      .replace('#include <color_fragment>', '#include <color_fragment>\n#ifdef PB_GROUND\nvec4 pbBakedGround = texture2D( uGround, (vPbWorld.xz - uGroundRect.xy) * uGroundRect.zw );\ndiffuseColor.rgb *= pbBakedGround.rgb * 2.0;\n#endif\n#ifdef PB_WATERFLOW\n{\n  vec2 wfCoord = vec2((vPbWorld.x + vPbWorld.z) * 14.0, vPbWorld.y * 5.2 - uTime * uWaterFlow.y);\n  float s1 = pbWfNoise(wfCoord);\n  float s2 = pbWfNoise(vec2(wfCoord.x * 1.85 + 3.7, wfCoord.y * 1.45 - uTime * uWaterFlow.y * 0.45));\n  float streak = smoothstep(0.46, 0.84, s1 * 0.62 + s2 * 0.38);\n  float splashFoam = (1.0 - smoothstep(-0.04, 0.16, vPbWorld.y)) * (0.55 + 0.45 * s2);\n  float crestFoam = smoothstep(0.55, 0.78, vPbWorld.y) * (0.35 + 0.65 * s1);\n  float foamAmt = clamp(streak * 0.55 + splashFoam * 0.8 + crestFoam * 0.45, 0.0, 0.92);\n  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.98, 1.0), foamAmt);\n}\n#endif')
      .replace('#include <normal_fragment_maps>', WEATHER_FRAGMENT)
      // cloud shade + night grade act on reflected light only: emissive glow stays warm and bright
      .replace('#include <opaque_fragment>', 'outgoingLight = ' + gradeFn + '( ( outgoingLight - totalEmissiveRadiance ) * pbCloudMul( vPbWorld ) ) + totalEmissiveRadiance;\nif ( uHaze.w > 0.0 ) outgoingLight = mix( outgoingLight, uHaze.rgb, 1.0 - exp( -uHaze.w * distance( cameraPosition, vPbWorld ) ) );\noutgoingLight = pbMist( outgoingLight, vPbWorld );\n#include <opaque_fragment>');
    shader.fragmentShader = shadeShelteredDirectionalLight(shader.fragmentShader, "vPbWorld");
    extend?.(shader);
  };
  mat.customProgramCacheKey = () => `${extend ? 'pb-world-v16-ext' : 'pb-world-v16'}${mat.userData.pbHero ? '-hero' : ''}`;
}

export type PbMaterial = THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;

interface Tracked {
  mat: PbMaterial;
  baseEmissive: number;
  nightEmissive: number;
}

export interface CreatureMaterials {
  body: PbMaterial;
  belly: PbMaterial;
  feet: PbMaterial;
  curl: PbMaterial;
  bud: PbMaterial;
  cheek: PbMaterial;
  eye: PbMaterial;
  highlight: PbMaterial;
  mouth: PbMaterial;
}

export class MaterialLibrary {
  private cache = new Map<string, Tracked>();
  private creatureCache = new Map<string, CreatureMaterials>();
  private night = 0;
  private terrainTexture?: THREE.DataTexture;
  content: Content;
  readonly uniforms: WorldUniforms;

  constructor(content: Content, uniforms: WorldUniforms) {
    this.content = content;
    this.uniforms = uniforms;
  }

  /** Palette key or #hex → linear THREE.Color. Unknown keys render magenta so they are impossible to miss. */
  color(ref: string | undefined, fallback = '#ff00ff'): THREE.Color {
    if (!ref) return new THREE.Color(fallback);
    if (ref.startsWith('#')) return new THREE.Color(ref);
    const c = this.content.palette.colors[ref];
    return new THREE.Color(c ? c.hex : fallback);
  }

  hex(ref: string | undefined): string {
    if (!ref) return '#ff00ff';
    if (ref.startsWith('#')) return ref;
    return this.content.palette.colors[ref]?.hex ?? '#ff00ff';
  }

  resolveDef(key: string): MaterialDefT {
    const lib = this.content.materials.materials;
    const chain: MaterialDefT[] = [];
    let cur: MaterialDefT | undefined = lib[key];
    let guard = 0;
    while (cur && guard++ < 8) {
      chain.unshift(cur);
      cur = cur.extends ? lib[cur.extends] : undefined;
    }
    return Object.assign({}, ...chain);
  }

  private build(def: MaterialDefT, vertexColors = true): Tracked {
    const physical = def.type === 'physical';
    const mat: PbMaterial = physical ? new THREE.MeshPhysicalMaterial() : new THREE.MeshStandardMaterial();
    mat.vertexColors = vertexColors;
    this.apply(mat, def);
    patchWorldShader(mat, this.uniforms);
    return { mat, baseEmissive: def.emissiveIntensity ?? 0, nightEmissive: def.nightEmissive ?? 0 };
  }

  private apply(mat: PbMaterial, def: MaterialDefT): void {
    mat.color.copy(this.color(def.color ?? '#ffffff'));
    mat.roughness = def.roughness ?? 0.8;
    mat.metalness = def.metalness ?? 0;
    mat.envMapIntensity = def.envIntensity ?? 0.6;
    mat.emissive.copy(def.emissive ? this.color(def.emissive) : new THREE.Color(0, 0, 0));
    mat.emissiveIntensity = (def.emissiveIntensity ?? 0) + this.night * (def.nightEmissive ?? 0);
    const wantGround = !!def.groundBake;
    if (wantGround !== (mat.defines?.PB_GROUND !== undefined)) {
      mat.defines = { ...mat.defines };
      if (wantGround) mat.defines.PB_GROUND = '';
      else delete mat.defines.PB_GROUND;
      mat.needsUpdate = true; // the define changes the program
    }
    const finish = def.terrainFinish;
    if (finish) {
      this.terrainTexture ??= makeTerrainTexture();
      const terrain = (mat.userData.pbTerrain as {
        uTerrainGrain: { value: THREE.Texture };
        uTerrainShade: { value: THREE.Color };
        uTerrainLight: { value: THREE.Color };
        uTerrainShore: { value: THREE.Color };
        uTerrainFinish: { value: THREE.Vector4 };
        uTerrainEdge: { value: THREE.Vector3 };
      } | undefined) ?? {
        uTerrainGrain: { value: this.terrainTexture },
        uTerrainShade: { value: new THREE.Color() },
        uTerrainLight: { value: new THREE.Color() },
        uTerrainShore: { value: new THREE.Color() },
        uTerrainFinish: { value: new THREE.Vector4() },
        uTerrainEdge: { value: new THREE.Vector3() },
      };
      // Use linear ratios so vertex AO and contact shade continue to multiply the authored tones.
      const ratio = (ref: string) => {
        const c = this.color(ref);
        return c.setRGB(c.r / Math.max(0.001, mat.color.r), c.g / Math.max(0.001, mat.color.g), c.b / Math.max(0.001, mat.color.b));
      };
      terrain.uTerrainShade.value.copy(ratio(finish.shade));
      terrain.uTerrainLight.value.copy(ratio(finish.light));
      terrain.uTerrainShore.value.copy(finish.shore ? ratio(finish.shore.color) : new THREE.Color(1, 1, 1));
      terrain.uTerrainFinish.value.set(finish.patchScale, finish.grainScale, finish.grain, finish.roughness);
      terrain.uTerrainEdge.value.set(finish.shore?.strength ?? 0, finish.strata ?? 0, this.content.materials.terrainToneMix ?? 1);
      mat.userData.pbTerrain = terrain;
    } else delete mat.userData.pbTerrain;
    if (!!finish !== (mat.defines?.PB_TERRAIN_FINISH !== undefined)) {
      mat.defines = { ...mat.defines };
      if (finish) mat.defines.PB_TERRAIN_FINISH = '';
      else delete mat.defines.PB_TERRAIN_FINISH;
      mat.needsUpdate = true;
    }
    const wantCutaway = !!def.cutaway;
    if (wantCutaway !== (mat.defines?.PB_CUTAWAY !== undefined)) {
      mat.defines = { ...mat.defines };
      if (wantCutaway) mat.defines.PB_CUTAWAY = '';
      else delete mat.defines.PB_CUTAWAY;
      mat.needsUpdate = true;
    }
    const deciduous = !!def.color?.startsWith('leaf_green_');
    if (deciduous !== (mat.defines?.PB_DECIDUOUS !== undefined)) {
      mat.defines = { ...mat.defines };
      if (deciduous) mat.defines.PB_DECIDUOUS = '';
      else delete mat.defines.PB_DECIDUOUS;
      mat.needsUpdate = true;
    }
    const wantBlade = !!def.snowBlade;
    if (wantBlade !== (mat.defines?.PB_BLADE !== undefined)) {
      mat.defines = { ...mat.defines };
      if (wantBlade) mat.defines.PB_BLADE = '';
      else delete mat.defines.PB_BLADE;
      mat.needsUpdate = true;
    }
    const weather = def.snowCatch || def.color?.startsWith('stone') || def.color === 'moss' || def.color?.startsWith('wood_') || def.color?.startsWith('mush_cap');
    if (Boolean(weather) !== (mat.defines?.PB_WEATHER !== undefined)) {
      mat.defines = { ...mat.defines };
      if (weather) mat.defines.PB_WEATHER = '';
      else delete mat.defines.PB_WEATHER;
      mat.needsUpdate = true;
    }
    const wantFlow = !!def.waterFlow;
    if (wantFlow) {
      const wf = (mat.userData.pbWaterFlow as { value: THREE.Vector2 } | undefined) ?? { value: new THREE.Vector2() };
      wf.value.set(def.waterFlow![0], def.waterFlow![1]);
      mat.userData.pbWaterFlow = wf;
    }
    if (wantFlow !== (mat.defines?.PB_WATERFLOW !== undefined)) {
      mat.defines = { ...mat.defines };
      if (wantFlow) mat.defines.PB_WATERFLOW = '';
      else delete mat.defines.PB_WATERFLOW;
      mat.needsUpdate = true;
    }
    if (mat instanceof THREE.MeshPhysicalMaterial) {
      mat.sheen = def.sheen ?? 0;
      mat.sheenRoughness = def.sheenRoughness ?? 0.6;
      mat.sheenColor.copy(this.color(def.sheenColor ?? '#ffffff'));
      mat.clearcoat = def.clearcoat ?? 0;
      mat.clearcoatRoughness = def.clearcoatRoughness ?? 0.4;
      mat.iridescence = def.iridescence ?? 0;
    }
    mat.needsUpdate = false;
  }

  get(key: string): PbMaterial {
    let t = this.cache.get(key);
    if (!t) {
      const def = this.resolveDef(key);
      if (!Object.keys(def).length) console.warn(`[materials] unknown material "${key}"`);
      t = this.build(def);
      t.mat.name = key;
      this.cache.set(key, t);
    }
    return t.mat;
  }

  has(key: string): boolean {
    return !!this.content.materials.materials[key];
  }

  /** Creature materials from a variant (colours) + finish (surface). Cached per species/variant. */
  creature(species: string, variantId: string): CreatureMaterials {
    const id = `${species}:${variantId}`;
    const cached = this.creatureCache.get(id);
    if (cached) return cached;
    const v = this.content.creature.variants[variantId] ?? this.content.creature.variants[this.content.creature.defaultVariant];
    const finish = this.content.materials.finishes[v.finish] ?? {};
    const mk = (key: string, def: MaterialDefT): PbMaterial => {
      const t = this.build(def);
      t.mat.name = `${id}:${key}`;
      t.mat.userData.pbHero = true;
      this.cache.set(`__creature:${id}:${key}`, t);
      return t.mat;
    };
    const set: CreatureMaterials = {
      body: mk('body', { ...finish, color: v.colors.body }),
      belly: mk('belly', { ...finish, color: v.colors.belly }),
      feet: mk('feet', { ...finish, color: v.colors.feet, roughness: Math.min(1, (finish.roughness ?? 0.6) + 0.1) }),
      curl: mk('curl', { type: 'physical', roughness: 0.6, sheen: 0.4, sheenRoughness: 0.6, sheenColor: 'highlight', envIntensity: 0.8, color: v.colors.curl }),
      bud: mk('bud', { type: 'physical', roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.3, envIntensity: 0.9, color: v.colors.bud, emissive: v.colors.bud, emissiveIntensity: 0.12, nightEmissive: v.finish === 'starlit' ? 2.4 : 1.6 }),
      cheek: mk('cheek', { ...this.resolveDef('cheek'), color: v.colors.cheek }),
      eye: mk('eye', { ...this.resolveDef('face_ink'), color: v.colors.eye }),
      highlight: mk('highlight', this.resolveDef('highlight')),
      mouth: mk('mouth', this.resolveDef('mouth_inner')),
    };
    this.creatureCache.set(id, set);
    return set;
  }

  /** Re-apply all definitions in place (palette / material edits from the Studio). */
  update(content: Content): void {
    this.content = content;
    for (const [key, t] of this.cache) {
      if (key.startsWith('__creature:')) continue;
      const def = this.resolveDef(key);
      this.apply(t.mat, def);
      t.baseEmissive = def.emissiveIntensity ?? 0;
      t.nightEmissive = def.nightEmissive ?? 0;
    }
    // Creature sets are cheap: drop and let the rig request fresh ones.
    for (const [key, t] of this.cache) if (key.startsWith('__creature:')) { t.mat.dispose(); this.cache.delete(key); }
    this.creatureCache.clear();
  }

  setNight(n: number): void {
    if (Math.abs(n - this.night) < 0.002) return;
    this.night = n;
    for (const t of this.cache.values()) {
      if (t.nightEmissive > 0) t.mat.emissiveIntensity = t.baseEmissive + n * t.nightEmissive;
    }
  }

  stats(): { materials: number } {
    return { materials: this.cache.size };
  }

  dispose(): void {
    this.terrainTexture?.dispose();
    for (const t of this.cache.values()) t.mat.dispose();
    this.cache.clear();
    this.creatureCache.clear();
  }
}
