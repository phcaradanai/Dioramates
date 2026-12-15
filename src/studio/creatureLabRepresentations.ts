import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { setAoRole } from '../render/ao.ts';
import type { CurletRig } from '../render/creature.ts';

export type CreatureRepresentation = 'runtime' | 'source' | 'layered';

const sourceUrl = new URL('../../assets/creature/curlet-hero.glb', import.meta.url).href;
// Fixture budget, in texels, not a metric or art scale. Below the cap the crop samples at display pixel density.
const captureSize = 512;

interface SourceMetrics {
  readonly parts: number;
  readonly triangles: number;
  readonly clips: number;
  readonly rawHeightM: number;
  readonly displayHeightM: number;
}

function disposeSource(source: THREE.Group): void {
  source.removeFromParent();
  const resources = new Set<THREE.BufferGeometry | THREE.Material | THREE.Texture>();
  source.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    resources.add(node.geometry);
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      resources.add(material);
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) resources.add(value);
    }
  });
  for (const resource of resources) resource.dispose();
}

/** Display the three co-origin Hero GLB parts separately, without changing their scale, geometry or authored axes. */
function stageSource(source: THREE.Group, clips: number): SourceMetrics | null {
  const parts = ['body', 'foot', 'tail'].map((name) => source.children.find((node) => node.name === name));
  if (source.children.length !== parts.length || !parts.every((node): node is THREE.Mesh => node instanceof THREE.Mesh)) return null;
  const bounds = parts.map((mesh) => new THREE.Box3().setFromObject(mesh, true));
  const [body, foot, tail] = bounds;
  const raw = body.clone().union(foot).union(tail);
  const gap = (body.max.x - body.min.x) * 0.08;
  const center = new THREE.Vector3();
  let triangles = 0, displayHeightM = 0;
  for (let i = 0; i < parts.length; i++) {
    const mesh = parts[i], box = bounds[i];
    box.getCenter(center);
    // Offset the two loose parts on both axes so the cardinal side views still separate their silhouettes.
    const x = i === 0 ? -center.x : i === 1 ? body.min.x - gap - box.max.x : body.max.x + gap - box.min.x;
    const z = i === 0 ? -center.z : i === 1 ? body.max.z + gap - box.min.z : body.min.z - gap - box.max.z;
    mesh.position.add(center.set(x, -box.min.y, z));
    mesh.castShadow = mesh.receiveShadow = true;
    triangles += (mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count) / 3;
    displayHeightM = Math.max(displayHeightM, box.max.y - box.min.y);
  }
  return { parts: parts.length, triangles, clips, rawHeightM: raw.max.y - raw.min.y, displayHeightM };
}

/** Studio-only trial: the tree impostor's depth-writing cutout idea, but recaptured for each animated pose/view. */
class LayeredCapture {
  readonly bakeStats = { calls: 0, triangles: 0 };
  readonly captured: THREE.Mesh[] = [];
  private readonly scene = new THREE.Scene();
  private readonly target = new THREE.WebGLRenderTarget(captureSize, captureSize, {
    type: THREE.HalfFloatType,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthTexture: new THREE.DepthTexture(captureSize, captureSize, THREE.UnsignedIntType),
  });
  private readonly clipRect = new THREE.Vector4();
  private readonly texels = new THREE.Vector2();
  private readonly plate = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: this.target.texture },
      uDepth: { value: this.target.depthTexture },
      uRect: { value: this.clipRect },
      uTexels: { value: this.texels },
    },
    vertexShader: /* glsl */ `
      uniform vec4 uRect;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(mix(uRect.xy, uRect.zw, uv), 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uColor;
      uniform sampler2D uDepth;
      uniform vec2 uTexels;
      varying vec2 vUv;
      void main() {
        // Match coverage and depth from the same texel. The solid cutout avoids transparent sorting and halos.
        ivec2 pixel = min(ivec2(vUv * uTexels), ivec2(uTexels) - ivec2(1));
        vec4 captured = texelFetch(uColor, pixel, 0);
        if (captured.a < 0.5) discard;
        gl_FragDepth = texelFetch(uDepth, pixel, 0).r;
        gl_FragColor = vec4(captured.rgb, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  private readonly perspective = new THREE.PerspectiveCamera();
  private readonly orthographic = new THREE.OrthographicCamera();
  private readonly copies: THREE.Mesh[] = [];
  private readonly lights = new Map<THREE.Light, THREE.Light>();
  private readonly viewport = new THREE.Vector4();
  private readonly viewProjection = new THREE.Matrix4();
  private readonly modelViewProjection = new THREE.Matrix4();
  private readonly corner = new THREE.Vector4();
  private readonly clearColor = new THREE.Color();

  private readonly renderer: THREE.WebGLRenderer;
  private readonly stage: THREE.Scene;

  constructor(renderer: THREE.WebGLRenderer, stage: THREE.Scene) {
    this.renderer = renderer;
    this.stage = stage;
    this.target.scissorTest = true;
    this.plate.name = 'Curlet captured body and face';
    this.plate.frustumCulled = false;
    this.plate.visible = false;
    setAoRole(this.plate, 'skip');
    stage.add(this.plate);
  }

  hide(): void {
    this.plate.visible = false;
    this.bakeStats.calls = this.bakeStats.triangles = 0;
  }

  update(rig: CurletRig, camera: THREE.Camera): void {
    this.captured.length = 0;
    if (!rig.root.visible || !rig.hop.visible || !rig.pivot.visible) return;
    rig.root.updateWorldMatrix(true, true);
    const collect = (node: THREE.Object3D) => {
      if (node instanceof THREE.Mesh && node.layers.test(camera.layers)) this.captured.push(node);
    };
    for (const node of rig.pivot.children) {
      if (node !== rig.halo && node.name !== 'curl' && node.name !== 'bud' && node.name !== 'leaf') node.traverseVisible(collect);
    }
    if (this.captured.length === 0 || !this.crop(camera)) return;
    this.syncScene(camera);
    this.bake(camera);
    this.plate.layers.mask = camera.layers.mask;
    this.plate.visible = true;
  }

  /** Crop in clip X/Y only so the original perspective and window-space depth survive verbatim. */
  private crop(camera: THREE.Camera): boolean {
    const { z: width, w: height } = this.renderer.getCurrentViewport(this.viewport);
    camera.updateWorldMatrix(true, false);
    this.viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    let left = Infinity, bottom = Infinity, right = -Infinity, top = -Infinity;
    for (const mesh of this.captured) {
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const { min, max } = mesh.geometry.boundingBox!;
      this.modelViewProjection.multiplyMatrices(this.viewProjection, mesh.matrixWorld);
      for (let i = 0; i < 8; i++) {
        const p = this.corner.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z, 1)
          .applyMatrix4(this.modelViewProjection);
        if (p.w <= 0) {
          // The bounding box crosses the eye plane; let normal GPU clipping decide the full-view capture.
          left = bottom = -1;
          right = top = 1;
          break;
        }
        const x = p.x / p.w, y = p.y / p.w;
        left = Math.min(left, x); right = Math.max(right, x);
        bottom = Math.min(bottom, y); top = Math.max(top, y);
      }
    }
    // Snap to the current viewport's device pixels and pad the conservative bounding rect by two pixels.
    const x0 = Math.max(0, Math.floor((left + 1) * width / 2) - 2);
    const y0 = Math.max(0, Math.floor((bottom + 1) * height / 2) - 2);
    const x1 = Math.min(width, Math.ceil((right + 1) * width / 2) + 2);
    const y1 = Math.min(height, Math.ceil((top + 1) * height / 2) + 2);
    if (x1 <= x0 || y1 <= y0) return false;
    const scale = Math.min(1, captureSize / Math.max(x1 - x0, y1 - y0));
    this.texels.set(Math.max(1, Math.round((x1 - x0) * scale)), Math.max(1, Math.round((y1 - y0) * scale)));
    this.clipRect.set(2 * x0 / width - 1, 2 * y0 / height - 1, 2 * x1 / width - 1, 2 * y1 / height - 1);
    return true;
  }

  private syncScene(camera: THREE.Camera): void {
    // Share buffers/materials, not scene nodes. The fixture's actual pose and materials are authoritative.
    for (let i = 0; i < this.captured.length; i++) {
      const mesh = this.captured[i];
      let copy = this.copies[i];
      if (!copy) {
        copy = this.copies[i] = new THREE.Mesh(mesh.geometry, mesh.material);
        copy.matrixAutoUpdate = false;
        this.scene.add(copy);
      }
      copy.visible = true;
      copy.geometry = mesh.geometry;
      copy.material = mesh.material;
      copy.renderOrder = mesh.renderOrder;
      copy.matrix.copy(mesh.matrixWorld);
      copy.matrixWorldNeedsUpdate = true;
    }
    for (let i = this.captured.length; i < this.copies.length; i++) this.copies[i].visible = false;

    this.scene.environment = this.stage.environment;
    this.scene.environmentIntensity = this.stage.environmentIntensity;
    this.scene.environmentRotation.copy(this.stage.environmentRotation);
    this.scene.fog = this.stage.fog;
    for (const copy of this.lights.values()) copy.visible = false;
    this.stage.traverseVisible((light) => {
      if (!(light instanceof THREE.Light) || !light.layers.test(camera.layers)) return;
      let copy = this.lights.get(light);
      if (!copy) {
        copy = light.clone(false);
        copy.layers.set(0);
        copy.castShadow = false;
        copy.matrixAutoUpdate = false;
        this.lights.set(light, copy);
        this.scene.add(copy);
      }
      copy.visible = true;
      copy.color.copy(light.color);
      copy.intensity = light.intensity;
      light.updateWorldMatrix(true, false);
      copy.matrix.copy(light.matrixWorld);
      copy.matrixWorldNeedsUpdate = true;
      if (light instanceof THREE.HemisphereLight && copy instanceof THREE.HemisphereLight) copy.groundColor.copy(light.groundColor);
      if ((light instanceof THREE.DirectionalLight || light instanceof THREE.SpotLight) &&
          (copy instanceof THREE.DirectionalLight || copy instanceof THREE.SpotLight)) {
        light.target.updateWorldMatrix(true, false);
        copy.target.matrixWorld.copy(light.target.matrixWorld);
      }
    });
  }

  private bake(camera: THREE.Camera): void {
    const view = camera instanceof THREE.OrthographicCamera ? this.orthographic : this.perspective;
    view.matrixWorldAutoUpdate = false;
    view.matrixWorld.copy(camera.matrixWorld);
    view.matrixWorldInverse.copy(camera.matrixWorldInverse);
    if (camera instanceof THREE.PerspectiveCamera || camera instanceof THREE.OrthographicCamera) {
      view.near = camera.near;
      view.far = camera.far;
    }
    const { x: l, y: b, z: r, w: t } = this.clipRect;
    view.projectionMatrix.set(
      2 / (r - l), 0, 0, -(r + l) / (r - l),
      0, 2 / (t - b), 0, -(t + b) / (t - b),
      0, 0, 1, 0,
      0, 0, 0, 1,
    ).multiply(camera.projectionMatrix);
    view.projectionMatrixInverse.copy(view.projectionMatrix).invert();
    this.target.viewport.set(0, 0, this.texels.x, this.texels.y);
    this.target.scissor.copy(this.target.viewport);

    const renderer = this.renderer, info = renderer.info;
    const previousTarget = renderer.getRenderTarget();
    const face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel();
    renderer.getClearColor(this.clearColor);
    const alpha = renderer.getClearAlpha();
    const autoClear = renderer.autoClear, autoColor = renderer.autoClearColor, autoDepth = renderer.autoClearDepth;
    const autoReset = info.autoReset;
    const { calls, triangles } = info.render;
    try {
      info.autoReset = false;
      renderer.autoClear = renderer.autoClearColor = renderer.autoClearDepth = true;
      renderer.setClearColor(0, 0);
      renderer.setRenderTarget(this.target);
      renderer.render(this.scene, view);
      this.bakeStats.calls = info.render.calls - calls;
      this.bakeStats.triangles = info.render.triangles - triangles;
    } finally {
      // Leave final-pass counters independent of the bake, even when the fixture accumulates renderer.info.
      info.render.calls = calls;
      info.render.triangles = triangles;
      info.autoReset = autoReset;
      renderer.setRenderTarget(previousTarget, face, mip);
      renderer.setClearColor(this.clearColor, alpha);
      renderer.autoClear = autoClear;
      renderer.autoClearColor = autoColor;
      renderer.autoClearDepth = autoDepth;
    }
  }

  dispose(): void {
    this.plate.removeFromParent();
    this.plate.geometry.dispose();
    this.plate.material.dispose();
    this.target.dispose();
    this.scene.clear();
  }
}

/** Comparison-only presentation. The shared agent still owns and poses the same real CurletRig. */
export class CreatureLabRepresentations {
  private readonly masked = new Map<THREE.Object3D, number>();
  private layered?: LayeredCapture;
  private source?: THREE.Group;
  private metrics?: SourceMetrics;
  private sourceState: 'idle' | 'loading' | 'failed' = 'idle';
  private mode: CreatureRepresentation = 'runtime';
  private disposed = false;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly rig: CurletRig;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, rig: CurletRig) {
    this.renderer = renderer;
    this.scene = scene;
    this.rig = rig;
  }

  get status(): string {
    switch (this.mode) {
      case 'runtime': return 'Live 3D runtime rig';
      case 'source': {
        const m = this.metrics;
        if (m) return `Static raw GLB parts · ${m.parts} parts · ${m.triangles.toLocaleString()} triangles · ${(m.rawHeightM * 100).toFixed(1)} cm raw span / ${(m.displayHeightM * 100).toFixed(1)} cm tallest displayed · ${m.clips} clips`;
        return this.sourceState === 'failed' ? 'Could not display the raw Curlet GLB' : 'Loading static raw Curlet GLB parts…';
      }
      case 'layered': return 'Experimental depth cutout: captured body/face/tail + live feet, curl, leaf and bud. Re-baked per view and frame; captured parts do not cast or receive scene shadows.';
    }
  }

  get sourceMetrics(): SourceMetrics | undefined { return this.metrics; }
  /** Measured offscreen work for the last update. renderer.info after the main pass excludes this. */
  get bakeStats(): Readonly<{ calls: number; triangles: number }> | undefined { return this.layered?.bakeStats; }

  update(mode: CreatureRepresentation, camera: THREE.Camera): void {
    this.mode = mode;
    this.restoreLayers();
    this.layered?.hide();
    if (this.source) this.source.visible = mode === 'source';
    if (mode === 'source') {
      if (this.sourceState === 'idle' && !this.source) this.loadSource();
      // Layer masking keeps the live rig available to pose and bounds diagnostics without rendering it.
      this.rig.root.traverse((node) => this.mask(node));
    } else if (mode === 'layered') {
      const layered = this.layered ??= new LayeredCapture(this.renderer, this.scene);
      layered.update(this.rig, camera);
      for (const mesh of layered.captured) this.mask(mesh);
    }
  }

  private loadSource(): void {
    this.sourceState = 'loading';
    new GLTFLoader().load(sourceUrl, ({ scene, animations }) => {
      const metrics = !this.disposed && stageSource(scene, animations.length);
      if (!metrics) {
        disposeSource(scene);
        this.sourceState = 'failed';
        return;
      }
      this.metrics = metrics;
      this.source = scene;
      scene.name = 'Static Curlet source parts';
      scene.visible = this.mode === 'source';
      this.scene.add(scene);
    }, undefined, () => { this.sourceState = 'failed'; });
  }

  private mask(node: THREE.Object3D): void {
    this.masked.set(node, node.layers.mask);
    node.layers.disableAll();
  }

  private restoreLayers(): void {
    for (const [node, mask] of this.masked) node.layers.mask = mask;
    this.masked.clear();
  }

  dispose(): void {
    this.disposed = true;
    this.restoreLayers();
    this.layered?.dispose();
    if (this.source) disposeSource(this.source);
  }
}
