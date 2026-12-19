import * as THREE from 'three';
import { CHANNEL, type SurfaceDebug, type SurfaceState } from '../core/surfaces.ts';
import { clamp } from '../core/rng.ts';
import { setAoRole } from './ao.ts';
import { leafGeo } from './geometry.ts';
import type { MaterialLibrary, WorldUniforms } from './materials.ts';
import { META_HEIGHT_RANGE } from './groundWeatherChunk.ts';

const MAX_TEXTURE_SIDE = 256;
const MAX_LITTER = 320;
const MAX_MARKS = 120;
const MAX_RIPPLES = 24;
const RIPPLE_AGE = 1.0;
// Keep small steps true to size, compressing broad landing glyphs toward 0.095 m (then scaled by look.snowTrackScale).
const SNOW_TRACK_KNEE = 0.075;
const SNOW_TRACK_SHOULDER = 0.02;

function snowTrackRadius(radius: number): number {
  const excess = radius - SNOW_TRACK_KNEE;
  return excess > 0 ? SNOW_TRACK_KNEE + SNOW_TRACK_SHOULDER * excess / (SNOW_TRACK_SHOULDER + excess) : radius;
}

const toneTmp = new THREE.Color();
/** Dampen a settled piece toward its own grey and darken it (`vfx.leaves.settledDark` / `settledDesat`). */
function toneSettled(c: THREE.Color, dark: number, desat: number): void {
  const g = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
  c.lerp(toneTmp.setScalar(g), desat).multiplyScalar(1 - dark);
}

function batch<M extends THREE.Material>(geometry: THREE.BufferGeometry, material: M, capacity: number, name: string) {
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.name = name;
  setAoRole(mesh, 'skip');
  return mesh;
}

const GLYPH_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vColor;
  attribute float opacity;
  varying float vOpacity;
  #ifdef PB_TRACKS
    attribute float trackStyle;
    varying float vTrackStyle;
  #endif
  void main() {
    vUv = uv * 2.0 - 1.0;
    vOpacity = opacity;
    vColor = instanceColor;
    #ifdef PB_TRACKS
      vTrackStyle = trackStyle;
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;
const MARK_FRAGMENT = /* glsl */ `
  uniform vec3 uSnowTint;
  // x pit darkness, y mound brightness, z mound opacity (environment.surfaces.look.snowTrack*)
  uniform vec3 uTrackLook;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vOpacity;
  varying float vTrackStyle;
  void main() {
    if (vTrackStyle < 0.25) {
      // Bare soil keeps its original profile and palette.
      float d = length((vUv + vec2(0.08 * vUv.y, 0.04)) * vec2(1.27, 1.13));
      float edge = 1.0 - smoothstep(0.8, 0.93, d);
      float rim = smoothstep(0.7, 0.84, d) * edge;
      float floorShade = 1.0 - 0.28 * (1.0 - smoothstep(0.0, 0.65, d));
      gl_FragColor = vec4(mix(vColor * 0.56 * floorShade, vColor * 1.6, rim), (edge * 0.9 + rim * 0.1) * vOpacity);
    } else {
      float snow = step(0.75, vTrackStyle);
      // +V points back from travel on the ground plane. Taper the heel and keep the lip inside the impression.
      float taper = mix(1.12, 1.42, smoothstep(-0.55, 0.62, vUv.y));
      float d = length(vec2((vUv.x + 0.05 * vUv.y) * taper, vUv.y * 1.12));
      float flank = smoothstep(-0.60, 0.45, dot(vUv, vec2(-0.55, 0.84)));
      if (snow > 0.5) {
        // Snow print: a dark blue-shaded pit with a shadowed wall, ringed by displaced snow that is brighter than the surrounding cover.
        float outer = 1.0 - smoothstep(0.80, 0.98, d);
        float pitMask = 1.0 - smoothstep(0.40, 0.56, d);
        float wall = smoothstep(0.18, 0.56, d);
        float pitShade = (1.0 - uTrackLook.x) + uTrackLook.x * 0.62 * (0.4 + 0.6 * flank) * wall + uTrackLook.x * 0.0;
        vec3 pit = uSnowTint * vec3(0.66, 0.76, 1.0) * mix(1.0 - uTrackLook.x, pitShade, wall * 0.6 + 0.4);
        vec3 mound = mix(uSnowTint * vec3(0.92, 0.97, 1.0), vec3(1.0), uTrackLook.y * (0.35 + 0.65 * flank));
        vec3 col = mix(mound, pit, pitMask);
        float a = outer * mix(uTrackLook.z, 0.94, pitMask);
        gl_FragColor = vec4(col, a * vOpacity);
      } else {
      float edge = 1.0 - smoothstep(0.81, 0.97, d);
      float band = smoothstep(0.66, 0.80, d) * edge;
      float rim = band;
      float floorShade = 0.79 + 0.21 * smoothstep(0.18, 0.73, d);
      vec3 floorColor = vColor * 0.88;
      vec3 rimColor = vColor * 0.68;
      float opacity = edge * 0.58 + rim * 0.16;
      gl_FragColor = vec4(mix(floorColor, rimColor, rim), opacity * vOpacity);
      }
    }
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
const RING_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vOpacity;
  void main() {
    float d = length(vUv);
    float mainRing = 1.0 - smoothstep(0.025, 0.115, abs(d - 0.78));
    float innerRing = (1.0 - smoothstep(0.015, 0.09, abs(d - 0.49))) * 0.43;
    gl_FragColor = vec4(vColor, (mainRing + innerRing) * vOpacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
// one soft contact blob under each littered cell: settled litter shades the ground it lies on
const LITTER_SHADOW_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vOpacity;
  void main() {
    float a = 1.0 - smoothstep(0.25, 1.0, length(vUv));
    gl_FragColor = vec4(vColor, a * 0.85 * vOpacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function glyph(capacity: number, frag: string, name: string, shader?: THREE.ShaderMaterialParameters) {
  const geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  geo.setAttribute('opacity', new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({ ...shader, vertexShader: GLYPH_VERTEX, fragmentShader: frag,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const mesh = batch(geo, mat, capacity, name);
  mesh.setColorAt(0, new THREE.Color(1, 1, 1));
  mesh.renderOrder = 5;
  return mesh;
}

function upload(mesh: THREE.InstancedMesh, count: number): void {
  mesh.count = count;
  mesh.visible = count > 0;
  if (!count) return;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  const alpha = mesh.geometry.attributes.opacity;
  if (alpha) alpha.needsUpdate = true;
}

/** One bounded field shared by ground shaders; one instanced batch per repeated solid or contact glyph. */
export class SurfaceView {
  readonly group = new THREE.Group();
  private readonly marks: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly trackStyles = new Uint8Array(MAX_MARKS);
  private readonly rings = glyph(MAX_RIPPLES, RING_FRAGMENT, 'surface:ripples');
  private readonly litterShadow = glyph(MAX_LITTER, LITTER_SHADOW_FRAGMENT, 'surface:litter-shadow');
  private readonly leaves = batch(leafGeo(0.031, 0.004, 0.059), new THREE.MeshStandardMaterial({ roughness: 0.79, side: THREE.DoubleSide }), MAX_LITTER, 'surface:settled-leaves');
  private readonly petals = batch(new THREE.SphereGeometry(1, 7, 4), new THREE.MeshStandardMaterial({ roughness: 0.77 }), MAX_LITTER, 'surface:settled-petals');
  private readonly ripples = new Float32Array(MAX_RIPPLES * 6);
  private nextRipple = 0;
  private field = new Uint8Array(4);
  private texture = new THREE.DataTexture(this.field, 1, 1);
  /** Per-cell static look: r porosity, g sky exposure, b level height / META_HEIGHT_RANGE, a cell exists. Same layout as `field`. */
  private meta = new Uint8Array(4);
  private metaTexture = new THREE.DataTexture(this.meta, 1, 1);
  private offsets = new Int32Array(0);
  private revision = -1;
  private mode: SurfaceDebug = 'off';
  private state: SurfaceState | null = null;
  private mantle = 0;
  private film = 0;
  private readonly uniforms: WorldUniforms;
  private readonly debrisColors = { leaves: [new THREE.Color(), new THREE.Color(), new THREE.Color()], petals: [new THREE.Color(), new THREE.Color(), new THREE.Color()] };
  // settled litter renders damp and dark (`vfx.leaves.settledDark` / `settledDesat`), not fresh canopy
  private readonly settledColors = { leaves: [new THREE.Color(), new THREE.Color(), new THREE.Color()], petals: [new THREE.Color(), new THREE.Color(), new THREE.Color()] };
  private readonly shadowTone = new THREE.Color(0.13, 0.12, 0.16);
  // visual scale of a settled leaf / petal (`vfx.leaves.size` / `vfx.petals.size`): the same legibility scale as the airborne pools
  private litterScale = 1;
  private petalScale = 1;
  private settledDark = 0;
  private settledDesat = 0;
  // Saved mark-kind tints plus the lighter warm-sand variants used when the marked cell is a sand profile.
  private readonly trackColors = { snow: new THREE.Color(), wet: new THREE.Color(), mud: new THREE.Color(), soil: new THREE.Color(), sand: new THREE.Color(), sandWet: new THREE.Color(), sandMud: new THREE.Color() };
  private readonly rippleColor = new THREE.Color();
  private readonly matrix = new THREE.Matrix4();
  private readonly point = new THREE.Vector3();
  private readonly scale = new THREE.Vector3();
  private readonly rotation = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();

  constructor(uniforms: WorldUniforms) {
    this.uniforms = uniforms;
    this.marks = glyph(MAX_MARKS, MARK_FRAGMENT, 'surface:tracks', {
      defines: { PB_TRACKS: 1 }, uniforms: { uSnowTint: uniforms.uSnowTint, uTrackLook: { value: new THREE.Vector3(0.5, 0.8, 0.8) } },
    });
    this.marks.geometry.setAttribute('trackStyle', new THREE.InstancedBufferAttribute(this.trackStyles, 1, true).setUsage(THREE.DynamicDrawUsage));
    this.group.name = 'reactive surfaces';
    this.group.add(this.leaves, this.petals, this.marks, this.rings, this.litterShadow);
    this.ripples.fill(-10);
    this.texture.needsUpdate = true;
    this.metaTexture.needsUpdate = true;
    uniforms.uSurface.value = this.texture;
    uniforms.uSurfaceMeta.value = this.metaTexture;
    const white = new THREE.Color(1, 1, 1);
    for (const mesh of [this.leaves, this.petals]) mesh.setColorAt(0, white);
  }

  configure(lib: MaterialLibrary): void {
    const surfaces = lib.content.environment.surfaces;
    this.uniforms.uPuddleThreshold.value = surfaces.puddleThreshold;
    const look = surfaces.look;
    this.uniforms.uRainLook.value.set(this.uniforms.uRainLook.value.x, look.rippleStrength, look.snowNormal, look.snowShade);
    this.uniforms.uRainLook2.value.set(look.dampDark, look.gloss, look.slopeCut[0], look.slopeCut[1]);
    this.uniforms.uRippleLayers.value.set(surfaces.rippleLayers[0], surfaces.rippleLayers[1], surfaces.rippleLayers[2], surfaces.layerBand);
    this.uniforms.uPuddleLook.value.set(look.puddleTint, look.puddleMix, look.puddleEdge, look.puddleRough);
    const vfx = lib.content.environment.vfx;
    this.litterScale = vfx.leaves.size;
    this.petalScale = vfx.petals.size;
    this.settledDark = vfx.leaves.settledDark;
    this.settledDesat = vfx.leaves.settledDesat;
    this.marks.material.uniforms.uTrackLook.value.set(look.snowTrackPit, look.snowTrackMound, look.snowTrackOpacity);
    this.uniforms.uSnowLook.value.set(look.snowCatch[0], look.snowCatch[1], look.snowBlue, look.snowBury);
    this.uniforms.uSnowLook2.value.set(look.snowTip, 0, 0, 0);
    const color = (ref: string, into: THREE.Color) => into.copy(lib.color(ref));
    color(lib.content.environment.weather.snowColor, this.uniforms.uSnowTint.value);
    color(lib.content.environment.vfx.water.shallow, this.uniforms.uPuddleTint.value);
    color(lib.content.environment.vfx.water.foam, this.rippleColor);
    color('stone_dark', this.trackColors.snow).lerp(this.uniforms.uSnowTint.value, 0.58);
    color('soil_dark', this.trackColors.soil);
    this.trackColors.mud.copy(this.trackColors.soil).multiplyScalar(0.63);
    this.trackColors.wet.copy(this.trackColors.soil).lerp(this.rippleColor, 0.18).multiplyScalar(0.65);
    // Sand footprints reuse the existing mark kinds/tints pipeline: warm sandstone when the palette provides it (H04),
    // otherwise the shared soil tone so older palettes never resolve an unknown key. Damp prints use darker wet sand.
    const sandTint = Object.prototype.hasOwnProperty.call(lib.content.palette.colors, 'lagoon_sandstone') ? 'lagoon_sandstone' : 'soil_dark';
    color(sandTint, this.trackColors.sand);
    this.trackColors.sandMud.copy(this.trackColors.sand).lerp(this.trackColors.soil, 0.35).multiplyScalar(0.78);
    this.trackColors.sandWet.copy(this.trackColors.sand).lerp(this.rippleColor, 0.12).multiplyScalar(0.72);
    for (let i = 0; i < 3; i++) {
      const letter = 'abc'[i];
      color(`leaf_autumn_${letter}`, this.debrisColors.leaves[i]);
      color(`leaf_sakura_${letter}`, this.debrisColors.petals[i]);
      toneSettled(this.settledColors.leaves[i].copy(this.debrisColors.leaves[i]), this.settledDark, this.settledDesat);
      toneSettled(this.settledColors.petals[i].copy(this.debrisColors.petals[i]), this.settledDark, this.settledDesat);
    }
    this.revision = -1;
  }

  bind(state: SurfaceState): void {
    this.state = state;
    this.revision = -1;
    this.offsets = new Int32Array(state.cells.length).fill(-1);
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    let snow = 0, wet = 0;
    for (const cell of state.cells) {
      minX = Math.min(minX, cell.x); minZ = Math.min(minZ, cell.z);
      maxX = Math.max(maxX, cell.x); maxZ = Math.max(maxZ, cell.z);
      if (cell.sky > 0.7 && state.profile(cell).kind !== 'water') {
        snow = Math.max(snow, state.data[cell.index + CHANNEL.snow]);
        wet = Math.max(wet, state.data[cell.index + CHANNEL.wet]);
      }
    }
    const cs = state.cellSize;
    let width = Math.round((maxX - minX) / cs) + 1;
    let height = Math.round((maxZ - minZ) / cs) + 1;
    if (width > 0 && height > 0 && width <= MAX_TEXTURE_SIDE && height <= MAX_TEXTURE_SIDE) {
      this.uniforms.uSurfaceRect.value.set(minX - cs / 2, minZ - cs / 2, 1 / (width * cs), 1 / (height * cs));
      state.cells.forEach((cell, i) => {
        this.offsets[i] = 4 * (Math.round((cell.z - minZ) / cs) * width + Math.round((cell.x - minX) / cs));
      });
    } else width = height = 1; // No unbounded allocation for widely separated modules.
    this.texture.dispose();
    this.field = new Uint8Array(width * height * 4);
    this.texture = new THREE.DataTexture(this.field, width, height);
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
    this.texture.needsUpdate = true;
    this.uniforms.uSurface.value = this.texture;
    this.metaTexture.dispose();
    this.meta = new Uint8Array(width * height * 4);
    this.metaTexture = new THREE.DataTexture(this.meta, width, height);
    this.metaTexture.minFilter = this.metaTexture.magFilter = THREE.NearestFilter; // fetched texel-exact by the ground shader
    this.metaTexture.needsUpdate = true;
    this.uniforms.uSurfaceMeta.value = this.metaTexture;
    this.mantle = snow;
    this.film = wet;
    this.uniforms.uSurfaceLook.value.y = wet;
    this.uniforms.uSurfaceLook.value.z = snow;
    this.uniforms.uSurfaceLook.value.x = 0;
    this.ripples.fill(-10);
    this.refresh();
  }

  setDebug(mode: SurfaceDebug): void {
    this.mode = mode;
    this.revision = -1;
    this.refresh();
  }

  ripple(x: number, y: number, z: number, time: number, power: number, radius: number): void {
    const i = this.nextRipple * 6;
    this.ripples[i] = x; this.ripples[i + 1] = y; this.ripples[i + 2] = z;
    this.ripples[i + 3] = time; this.ripples[i + 4] = power; this.ripples[i + 5] = radius;
    this.nextRipple = (this.nextRipple + 1) % MAX_RIPPLES;
  }

  update(dt: number, time: number, rain: number, snow: number): void {
    if (!this.state) return;
    const cfg = this.state.config;
    this.uniforms.uRainLook.value.x = rain;
    this.film = clamp(this.film + dt * (cfg.wetting * rain - cfg.evaporation * (1 - rain)), 0, 1);
    this.mantle = clamp(this.mantle + dt * (cfg.snowfall * snow - cfg.melt * (1 - snow)), 0, 1);
    const look = this.uniforms.uSurfaceLook.value;
    look.y = this.film;
    look.z = this.mantle;
    this.refresh();
    const a = this.rings.geometry.attributes.opacity;
    let count = 0;
    for (let i = 0; i < this.ripples.length; i += 6) {
      const life = (time - this.ripples[i + 3]) / RIPPLE_AGE;
      if (life < 0 || life >= 1) continue;
      const r = this.ripples[i + 5] * (0.25 + 0.75 * life);
      this.transform(this.rings, count, this.ripples[i], this.ripples[i + 1], this.ripples[i + 2], r, 1, r, 0);
      this.rings.setColorAt(count, this.rippleColor);
      a.setX(count++, this.ripples[i + 4] * (1 - life) ** 1.35);
    }
    upload(this.rings, count);
  }

  private transform(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, yaw: number): void {
    this.matrix.compose(this.point.set(x, y, z), this.rotation.setFromEuler(this.euler.set(0, yaw, 0)), this.scale.set(sx, sy, sz));
    mesh.setMatrixAt(i, this.matrix);
  }

  private refresh(): void {
    const state = this.state;
    if (!state || this.revision === state.revision) return;
    this.revision = state.revision;
    let leaves = 0, petals = 0, marks = 0, shadows = 0, live = false, changed = false, metaChanged = false;
    const d = state.data, cs = state.cellSize;
    const shadowOpacity = this.litterShadow.geometry.attributes.opacity as THREE.InstancedBufferAttribute;
    for (let k = 0; k < state.cells.length; k++) {
      const cell = state.cells[k];
      const i = cell.index, p = this.offsets[k];
      const wet = d[i], water = d[i + CHANNEL.water], snow = d[i + CHANNEL.snow], pressure = d[i + CHANNEL.grass];
      const deformation = d[i + CHANNEL.deform], leaf = d[i + CHANNEL.leaf], petal = d[i + CHANNEL.petal];
      const debug = this.mode === 'wetness' ? wet : this.mode === 'water' ? water : this.mode === 'snow' ? snow
        : this.mode === 'leaves' ? Math.min(1, leaf + petal) : this.mode === 'deformation' ? deformation : this.mode === 'shelter' ? 1 - cell.sky : wet;
      if (p >= 0) {
        const a = Math.round(debug * 255), b = Math.round(water * 255), c = Math.round(snow * 255), e = Math.round(pressure * 255);
        if (this.field[p] !== a || this.field[p + 1] !== b || this.field[p + 2] !== c || this.field[p + 3] !== e) {
          this.field[p] = a; this.field[p + 1] = b; this.field[p + 2] = c; this.field[p + 3] = e;
          changed = true;
        }
        live ||= a + b + c + e > 0;
        const m = this.meta;
        const pm = Math.round(state.profile(cell).porosity * 255), sm = Math.round(cell.sky * 255);
        const hm = Math.round(clamp(cell.y / META_HEIGHT_RANGE, 0, 1) * 255);
        if (m[p] !== pm || m[p + 1] !== sm || m[p + 2] !== hm || m[p + 3] !== 255) {
          m[p] = pm; m[p + 1] = sm; m[p + 2] = hm; m[p + 3] = 255;
          metaChanged = true;
        }
      }
      if (snow > 0.55 || (leaf <= 0.025 && petal <= 0.03)) continue;
      const kind = state.profile(cell).kind;
      if (kind === 'water') continue;
      const seed = cell.seed;
      const y = cell.y + (kind === 'stone' ? 0.035 : 0.011);
      let drew = false;
      for (let j = 0; j < 5; j++) {
        const mask = seed >>> (j * 5);
        const x = cell.x + ((mask & 15) / 15 - 0.5) * cs * 0.79;
        const z = cell.z + (((mask >>> 4) & 15) / 15 - 0.5) * cs * 0.79;
        const yaw = (mask & 63) * 0.41;
        if (leaf > j * 0.185 + 0.025 && leaves < MAX_LITTER) {
          const s = 0.76 + (mask & 7) * 0.08;
          const span = s * this.litterScale;
          this.transform(this.leaves, leaves, x, y + j * 0.002, z, span, s, span, yaw);
          this.leaves.setColorAt(leaves++, this.settledColors.leaves[mask % 3]);
          drew = true;
        }
        if (petal > j * 0.18 + 0.03 && petals < MAX_LITTER) {
          this.transform(this.petals, petals, x + 0.009, y + j * 0.001, z, 0.022 * this.petalScale, 0.005, 0.018 * this.petalScale, yaw);
          this.petals.setColorAt(petals++, this.settledColors.petals[mask % 3]);
          drew = true;
        }
      }
      // contact shadow: one soft blob per littered cell, under the whole cluster
      if (drew && shadows < MAX_LITTER) {
        const radius = cs * 0.4 + 0.09;
        this.transform(this.litterShadow, shadows, cell.x, cell.y + (kind === 'stone' ? 0.033 : 0.007), cell.z, radius, 1, radius, 0);
        this.litterShadow.setColorAt(shadows, this.shadowTone);
        shadowOpacity.setX(shadows++, 0.14 + 0.20 * Math.min(1, leaf + petal));
      }
    }
    const { opacity, trackStyle } = this.marks.geometry.attributes;
    const trackScale = state.config.look.trackScale;
    const snowTrackScale = state.config.look.snowTrackScale;
    const trackOpacity = state.config.look.trackOpacity ?? 1;
    for (const mark of state.marks) {
      if (mark.alpha < 0.02) continue;
      const snow = mark.kind === 'snow';
      if (snow && d[mark.cell.index + CHANNEL.snow] < 0.08) continue;
      // Snow is shaded on the ground itself, so all tracks use the same support offsets.
      const cellKind = state.profile(mark.cell).kind;
      const sandMark = cellKind === 'sand' && !snow;
      const y = mark.cell.y + (cellKind === 'stone' ? 0.032 : 0.008);
      // wet and muddy prints are legibility glyphs, not true contact disks: scale them up at diorama scale (snow keeps its own size)
      const radius = snow ? snowTrackRadius(mark.radius) * snowTrackScale : mark.radius * trackScale;
      this.transform(this.marks, marks, mark.x, y, mark.z, radius, 1, radius * 1.28, mark.yaw);
      const tint = sandMark
        ? mark.kind === 'soil' ? this.trackColors.sand : mark.kind === 'mud' ? this.trackColors.sandMud : this.trackColors.sandWet
        : this.trackColors[mark.kind];
      this.marks.setColorAt(marks, tint);
      this.trackStyles[marks] = snow ? 255 : mark.kind === 'soil' ? 0 : 128;
      opacity.setX(marks++, snow ? mark.alpha : mark.alpha * trackOpacity);
    }
    if (marks) trackStyle.needsUpdate = true;
    if (changed) this.texture.needsUpdate = true;
    if (metaChanged) this.metaTexture.needsUpdate = true;
    const look = this.uniforms.uSurfaceLook.value;
    look.x = Number(live || (this.mode !== 'off' && this.offsets[0] >= 0));
    look.w = Number(this.mode !== 'off');
    upload(this.leaves, leaves);
    upload(this.petals, petals);
    upload(this.marks, marks);
    upload(this.litterShadow, shadows);
  }

  dispose(): void {
    this.texture.dispose();
    this.metaTexture.dispose();
    for (const mesh of [this.leaves, this.petals, this.marks, this.rings, this.litterShadow]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
  }
}
