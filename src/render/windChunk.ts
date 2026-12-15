/**
 * GLSL twin of `core/wind.ts` `WindField.sample` (P03 contract). Include it once per vertex shader, after `uniform float uTime;`.
 *
 *   uWind      xy = wind direction (xz), z = base strength (strength × breeze × 0.05), w = gust amplitude (gustStrength × 0.06)
 *   uWindField x = 1 / front wavelength, y = front phase (cycles, wrapped on the CPU), z = turbulence amplitude, w = turbulence frequency
 *   uWindTurb  x, y = turbulence octave phases (cycles), z = gust event envelope 0..1, w = front edge
 *
 * `pbWindSample(xz)` returns (drift x, drift z, local gust 0..1, turbulence -1..1), identical to `WindSample`.
 * `pbWindPush(xz, ph)` is the steady + gust push in the units every wind consumer (grass, trees, impostors) scales by.
 */
import { TURB1, TURB2, WIND_BASE_SCALE, WIND_DRIFT } from '../core/wind.ts';

const f = (n: number) => n.toFixed(6);

export const WIND_UNIFORMS = /* glsl */ `
uniform vec4 uWind;
uniform vec4 uWindField;
uniform vec4 uWindTurb;
`;

export const WIND_CHUNK = /* glsl */ `
vec4 pbWindSample(vec2 xz) {
  vec2 dir = uWind.xy;
  float front = dot(xz, dir) * uWindField.x - uWindField.y;
  float wave = 0.5 + 0.5 * sin(6.2831853 * fract(front));
  float gust = uWindTurb.z * smoothstep(uWindTurb.w, 1.0, wave);
  float a1 = dot(xz, vec2(${f(TURB1.x)}, ${f(TURB1.z)})) * uWindField.w * ${f(TURB1.mul)} - uWindTurb.x;
  float a2 = dot(xz, vec2(${f(TURB2.x)}, ${f(TURB2.z)})) * uWindField.w * ${f(TURB2.mul)} - uWindTurb.y;
  float turb = 0.6 * sin(6.2831853 * fract(a1)) + 0.4 * sin(6.2831853 * fract(a2));
  return vec4(dir * (uWind.z * ${f(WIND_DRIFT / WIND_BASE_SCALE)}), gust, turb);
}
float pbWindPush(vec2 xz, float ph) {
  return uWind.z * (0.55 + 0.45 * sin(uTime * 0.9 + ph)) + uWind.w * pbWindSample(xz).z;
}
`;
