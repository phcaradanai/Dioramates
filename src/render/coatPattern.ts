import type { SkinT } from '../core/schema.ts';

export type CoatPattern = NonNullable<SkinT['presentation']['pattern']>;

export const COAT_PATTERN_ID: Record<CoatPattern, number> = {
  sunrise: 1, seed: 2, sprig: 3, lantern: 4, petal: 5, ribbon: 6, star: 7, arc: 8,
};

/** Local flank projection. The motif sits behind the face and cannot change bounds or contact. */
export const COAT_PATTERN_GLSL = /* glsl */ `
uniform int uCoatPattern;
uniform vec3 uCoatPatternTint;
float pbInk(float d) {
  float aa = max(fwidth(d), 0.001);
  return 1.0 - smoothstep(-aa, aa, d);
}
float pbOval(vec2 p, vec2 center, vec2 size) {
  return pbInk(length((p - center) / size) - 1.0);
}
float pbLine(vec2 p, vec2 a, vec2 b, float width) {
  vec2 arm = b - a;
  return pbInk(length(p - a - arm * clamp(dot(p-a, arm)/dot(arm, arm), 0.0, 1.0)) - width);
}
float pbCoatMotif(vec3 local, float heightFraction) {
  vec2 p = vec2(local.z * PB_CR_BODY_INV + 0.05, heightFraction - 0.59);
  float flank = smoothstep(0.12, 0.32, abs(local.x) * PB_CR_BODY_INV);
  float mark = 0.0;
  if (uCoatPattern == 1) {
    mark = pbOval(p, vec2(0.0), vec2(0.17, 0.15)) * smoothstep(-0.025, 0.0, p.y);
    mark = max(mark, pbLine(p, vec2(-0.19,-0.047), vec2(0.19,-0.047), 0.017));
  } else if (uCoatPattern == 2) {
    mark = max(pbOval(p, vec2(-0.11,0.035), vec2(0.052,0.073)), pbOval(p, vec2(0.015,0.096), vec2(0.037,0.059)));
    mark = max(mark, pbOval(p, vec2(0.10,-0.035), vec2(0.045,0.061)));
  } else if (uCoatPattern == 3) {
    mark = pbLine(p, vec2(-0.09,-0.12), vec2(0.08,0.15), 0.018);
    mark = max(mark, pbOval(p, vec2(-0.066,0.032), vec2(0.077,0.042)));
    mark = max(mark, pbOval(p, vec2(0.076,0.079), vec2(0.07,0.037)));
  } else if (uCoatPattern == 4) {
    vec2 q = abs(p);
    mark = pbInk(q.x + q.y * 0.78 - 0.155) - pbInk(q.x + q.y * 0.78 - 0.105);
    mark = max(mark, pbOval(p, vec2(0.0), vec2(0.038)));
  } else if (uCoatPattern == 5) {
    p.x = abs(p.x);
    mark = max(pbOval(p, vec2(0.079,-0.006), vec2(0.065,0.052)), pbOval(p, vec2(0.022,0.075), vec2(0.052,0.06)));
    mark = max(mark, pbOval(p, vec2(0.025,-0.08), vec2(0.059,0.054)));
  } else if (uCoatPattern == 6) {
    mark = pbLine(p, vec2(-0.18,0.10), vec2(0.18,-0.025), 0.035);
    mark = max(mark, pbLine(p, vec2(-0.13,-0.016), vec2(0.13,-0.109), 0.019));
  } else if (uCoatPattern == 7) {
    vec2 q = abs(p);
    mark = pbInk(min(q.x + 0.24*q.y, 0.24*q.x + q.y) + 0.58*max(q.x,q.y) - 0.113);
    mark = max(mark, pbOval(p, vec2(0.17,0.09), vec2(0.034)));
  } else if (uCoatPattern == 8) {
    float r = length(p + vec2(0.0,0.14));
    mark = max(pbInk(abs(r - 0.26) - 0.018), pbInk(abs(r - 0.19) - 0.014));
    mark *= smoothstep(-0.12, -0.07, p.y);
  }
  return mark * flank;
}
`;
