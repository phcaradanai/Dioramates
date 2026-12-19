/**
 * Lava pools (ADR 0078, provisional). A closed lava pool is a rectangle of `l` cells, rendered like a pond with an
 * emissive, slowly churning surface instead of water: no ripples, debris, rain or fish. One ShaderMaterial per pool,
 * one draw. Lava joins to neighbouring lava are not implemented yet (fluidBodies joins water only).
 */
import * as THREE from 'three';

export interface LocalRect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export interface LavaSurface {
  readonly mesh: THREE.Mesh;
  update(time: number): void;
  dispose(): void;
}

/** Bounding rectangle of the lava cells in tile-local metres (the same frame as the water rect), or null. */
export function lavaRect(cells: readonly string[], cellsPerSide: number, cellSize: number): LocalRect | null {
  let c0 = Infinity, r0 = Infinity, c1 = -Infinity, r1 = -Infinity;
  for (let r = 0; r < cells.length; r++)
    for (let c = 0; c < cells[r].length; c++)
      if (cells[r][c] === 'l') {
        c0 = Math.min(c0, c); r0 = Math.min(r0, r); c1 = Math.max(c1, c); r1 = Math.max(r1, r);
      }
  if (!Number.isFinite(c0)) return null;
  const n = cellsPerSide / 2;
  return { x0: (c0 - n) * cellSize, z0: (r0 - n) * cellSize, x1: (c1 + 1 - n) * cellSize, z1: (r1 + 1 - n) * cellSize };
}

/** Which borders of the tile hold lava (a joined lava side). Closed pools have none. */
export function lavaOpenSides(cells: readonly string[]): { n: boolean; e: boolean; s: boolean; w: boolean } {
  const n = cells.length;
  if (!n) return { n: false, e: false, s: false, w: false };
  return {
    n: cells[0].includes('l'),
    e: cells.some((row) => row[row.length - 1] === 'l'),
    s: cells[n - 1].includes('l'),
    w: cells.some((row) => row[0] === 'l'),
  };
}

// World-space pattern: joined pools share one continuous surface, so the noise must not restart in every tile.
const VERT = /* glsl */ `
  varying vec2 vWorld;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

// Two octaves of drifting value noise: bright molten cores, dark cooling crust, a faint breathing pulse.
const FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uCore;
  uniform vec3 uHot;
  uniform vec3 uCrust;
  varying vec2 vWorld;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  void main() {
    vec2 p = vWorld * 3.0;
    float t = uTime * 0.12;
    float n = vnoise(p + vec2(t, -t * 0.6)) * 0.6 + vnoise(p * 2.3 - vec2(t * 0.8, t)) * 0.4;
    float crust = smoothstep(0.52, 0.64, n);
    vec3 core = uCore;
    vec3 hot = uHot;
    vec3 cool = uCrust;
    vec3 col = mix(core, hot, smoothstep(0.35, 0.6, n));
    col = mix(col, cool, crust * 0.85);
    col *= 0.92 + 0.12 * sin(uTime * 1.7 + n * 6.0);
    gl_FragColor = vec4(col, 1.0);
  }
`;

/** Palette hex (#rrggbb) to 0..1 components, the same raw values the shader and vertex colours use. */
export function hexToUnit(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** The three lava colours, read from the master palette (group 'hazard'). */
export function lavaColors(palette: Record<string, { hex: string }>): { core: [number, number, number]; hot: [number, number, number]; crust: [number, number, number] } {
  return { core: hexToUnit(palette.lava_core.hex), hot: hexToUnit(palette.lava_hot.hex), crust: hexToUnit(palette.lava_crust.hex) };
}

/** A lava surface over `rect` at world height `y` (tile-local frame: the caller adds the tile origin). */
export function buildLavaSurface(rect: LocalRect, y: number, colors: { core: readonly number[]; hot: readonly number[]; crust: readonly number[] }): LavaSurface {
  const w = rect.x1 - rect.x0, d = rect.z1 - rect.z0;
  const geo = new THREE.PlaneGeometry(w, d);
  geo.rotateX(-Math.PI / 2);
  geo.translate((rect.x0 + rect.x1) / 2, y, (rect.z0 + rect.z1) / 2);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCore: { value: new THREE.Vector3(...colors.core) },
      uHot: { value: new THREE.Vector3(...colors.hot) },
      uCrust: { value: new THREE.Vector3(...colors.crust) },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'lava';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return {
    mesh,
    update(time: number) {
      material.uniforms.uTime.value = time;
    },
    dispose() {
      geo.dispose();
      material.dispose();
    },
  };
}
