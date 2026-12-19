/** Shared WebGL 2 sampling for the atmosphere passes. The pinned PCF map stores comparison depth. */
export const sunVisibility = /* glsl */ `
  uniform highp sampler2DShadow uSunShadow;
  uniform mat4 uShadowMatrix;
  uniform float uBias;
  uniform float uSoftness;
  uniform float uCover;
  uniform vec4 uClouds[4];
  uniform vec3 uBoundsMin;
  uniform vec3 uBoundsMax;
  uniform float uEdge;
  uniform vec2 uFade;

  float shadowAt(vec3 q) {
    return texture(uSunShadow, vec3(q.xy, q.z + uBias));
  }

  vec3 shadowCoord(vec3 p) {
    return (uShadowMatrix * vec4(p, 1.0)).xyz;
  }

  bool insideShadow(vec3 q) {
    return all(greaterThan(q, vec3(0.0))) && all(lessThan(q, vec3(1.0)));
  }

  // Penalise broad, evenly lit air. Light surrounded by occlusion gets the strongest contrast.
  // The comparison filter depends on the same cloud field as direct surface lighting.
  float sunGap(vec3 q, float cloud) {
    if (!insideShadow(q)) return 0.0;
    float centre = shadowAt(q);
    vec3 penumbra = vec3(0.8, 0.6, 0.0) * uSoftness * mix(1.65, 1.0, cloud);
    float nearA = shadowAt(q + penumbra);
    float nearB = shadowAt(q - penumbra);
    float localLight = centre * mix(0.58, 1.0, (nearA + nearB) * 0.5);
    vec3 surround = vec3(uSoftness * 4.2, 0.0, 0.0);
    float contrast = 1.0 - (shadowAt(q + surround) + shadowAt(q - surround)) * 0.5;
    return localLight * mix(0.025, 0.85, smoothstep(0.08, 0.72, contrast));
  }

  float volumeFade(vec3 p) {
    vec3 room = min(p - uBoundsMin, uBoundsMax - p);
    float edge = smoothstep(0.0, uEdge, min(room.x, room.z));
    // Metres, so a taller volume over a tall canopy keeps shafts all the way down to the ground.
    float above = p.y - uBoundsMin.y;
    float below = uBoundsMax.y - p.y;
    return edge * smoothstep(0.0, uFade.x, above) * smoothstep(0.0, uFade.y, below);
  }
`;

export const fullscreenVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const volumeVertex = /* glsl */ `
  varying vec2 vUv;
  uniform vec4 uClip;
  void main() {
    vec2 p = mix(uClip.xy, uClip.zw, position.xy * 0.5 + 0.5);
    vUv = p * 0.5 + 0.5;
    gl_Position = vec4(p, 0.0, 1.0);
  }
`;

export const marchFragment = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D uDepth;
  uniform mat4 uWorldFromClip;
  uniform vec3 uViewDir;
  uniform vec3 uTint;
  uniform float uDensity;
  uniform float uIntensity;
  uniform float uLength;
  uniform int uSteps;
  uniform int uMode;
  /* VISIBILITY */
  /* CLOUDS */

  vec3 worldAt(float z) {
    vec4 p = uWorldFromClip * vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
    return p.xyz / p.w;
  }

  void main() {
    float depth = texture(uDepth, vUv).r;
    vec3 origin = worldAt(0.0);
    vec3 hit = worldAt(depth);

    // Slab intersection, clipped by the first visible scene surface.
    // Replace zero components with a tiny nonzero value for axis-aligned camera poses.
    vec3 direction = mix(vec3(0.00001), uViewDir, greaterThan(abs(uViewDir), vec3(0.00001)));
    vec3 a = (uBoundsMin - origin) / direction;
    vec3 b = (uBoundsMax - origin) / direction;
    vec3 enter = min(a, b);
    vec3 exit = max(a, b);
    float start = max(0.0, max(enter.x, max(enter.y, enter.z)));
    float end = min(dot(hit - origin, uViewDir), min(exit.x, min(exit.y, exit.z)));

    if (uMode == 3 || uMode == 4) {
      if (depth == 1.0 || any(lessThan(hit, uBoundsMin)) || any(greaterThan(hit, uBoundsMax))) discard;
      vec3 coord = shadowCoord(hit + vec3(0.0, 0.015, 0.0));
      if (!insideShadow(coord)) discard;
      float light = shadowAt(coord);
      float ground = light * pbCloudShade(hit) * (1.0 - uCover);
      gl_FragColor = vec4(uMode == 3 ? uTint * ground : vec3(light), 0.0);
      return;
    }

    end = min(end, start + uLength);
    if (start >= end) discard;
    float stride = (end - start) / float(uSteps);
    vec3 delta = uViewDir * stride;
    vec3 p = origin + uViewDir * (start + stride * 0.5);
    vec3 q = shadowCoord(p);
    vec3 qDelta = (uShadowMatrix * vec4(delta, 0.0)).xyz;
    float radiance = 0.0;
    float density = 0.0;
    for (int i = 0; i < 32; i++) {
      if (i >= uSteps) break;
      float cloud = pbCloudShade(p) * (1.0 - uCover);
      float air = volumeFade(p) * uDensity;
      float visibility = uMode == 5 ? (insideShadow(q) ? shadowAt(q) : 0.0) : sunGap(q, cloud);
      radiance += visibility * air * cloud;
      density += air;
      p += delta;
      q += qDelta;
    }
    float light = (1.0 - exp(-radiance * stride)) * uIntensity;
    if (uMode == 5) light = radiance / max(density, 0.001);
    gl_FragColor = vec4(uTint * light, 0.0);
  }
`;

export const compositeFragment = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D uBeauty;
  uniform sampler2D uDepth;
  uniform sampler2D uScatter;
  uniform vec2 uScatterSize;
  uniform float uDepthRange;
  uniform float uDepthTolerance;
  uniform int uMode;

  void main() {
    vec4 beauty = texture(uBeauty, vUv);
    if (beauty.a == 0.0) {
      gl_FragColor = beauty;
      return;
    }
    // Bilinear reconstruction across samples with compatible scene depth.
    vec2 grid = vUv * uScatterSize - 0.5;
    vec2 origin = floor(grid);
    vec2 f = fract(grid);
    float z = texture(uDepth, vUv).r;
    vec3 sum = vec3(0.0);
    float total = 0.0;
    for (int y = 0; y < 2; y++) {
      for (int x = 0; x < 2; x++) {
        vec2 k = vec2(float(x), float(y));
        vec2 uv = (origin + k + 0.5) / uScatterSize;
        float gap = abs(texture(uDepth, uv).r - z) * uDepthRange;
        vec2 w = mix(1.0 - f, f, k);
        float weight = w.x * w.y * (1.0 - smoothstep(0.0, uDepthTolerance, gap));
        sum += texture(uScatter, uv).rgb * weight;
        total += weight;
      }
    }
    vec3 light = sum / max(total, 0.025);
    // Beauty contains display-space, premultiplied RGB. Exact coverage survives the composite.
    vec3 headroom = max(vec3(0.0), beauty.a - beauty.rgb);
    vec3 result = uMode == 0 ? beauty.rgb + headroom * clamp(light, 0.0, 0.65) : light * beauty.a;
    gl_FragColor = vec4(result, beauty.a);
  }
`;

export const moteVertex = /* glsl */ `
  attribute vec4 drift;
  uniform vec2 uWind;
  uniform float uTime;
  uniform float uPointScale;
  uniform float uMoteSize;
  uniform float uThreshold;
  uniform float uIntensity;
  uniform float uMoteDensity;
  varying float vLight;
  /* VISIBILITY */
  /* CLOUDS */

  void main() {
    float phase = drift.x;
    vec3 extent = uBoundsMax - uBoundsMin;
    vec3 travel = vec3(uWind.x, 0.018, uWind.y) * uTime / extent;
    vec3 curl = sin(vec3(0.31, 0.27, 0.19) * uTime + phase * vec3(7.3, 37.1, 13.7));
    vec3 local = fract(position + travel * drift.y + 0.025 * curl);
    vec3 p = mix(uBoundsMin, uBoundsMax, local);
    float cloud = pbCloudShade(p) * (1.0 - uCover);
    float gap = sunGap(shadowCoord(p), cloud) * cloud;
    float visibility = smoothstep(uThreshold, uThreshold + 0.16, gap);
    float fade = volumeFade(p);
    vLight = step(drift.w, uMoteDensity) * visibility * fade * sqrt(uIntensity) * 1.6;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    gl_PointSize = max(1.0, uMoteSize * drift.z * uPointScale);
  }
`;

export const moteFragment = /* glsl */ `
  uniform sampler2D uDepth;
  uniform vec2 uScatterSize;
  uniform vec3 uMoteTint;
  varying float vLight;
  void main() {
    if (vLight <= 0.0 || gl_FragCoord.z >= texture(uDepth, gl_FragCoord.xy / uScatterSize).r) discard;
    float shape = 1.0 - smoothstep(0.0, 1.0, length(gl_PointCoord * 2.0 - 1.0));
    gl_FragColor = vec4(uMoteTint * (shape * shape * vLight), 0.0);
  }
`;
