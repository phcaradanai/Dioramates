import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { h, button } from '../studio/ui.ts';

const width = 360;
const height = 300;

function disposeModel(gltf: GLTF) {
  const resources = new Set<{ dispose(): void }>();
  for (const scene of gltf.scenes) scene.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    resources.add(node.geometry);
    if (node instanceof THREE.SkinnedMesh) resources.add(node.skeleton);
    for (const material of [node.material].flat() as THREE.Material[]) {
      resources.add(material);
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) resources.add(value);
    }
  });
  for (const resource of resources) resource.dispose();
}

export function mountAssetPreview(host: HTMLElement): () => void {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(width * 2, height);
  renderer.setScissorTest(true);
  renderer.info.autoReset = false;
  const canvas = renderer.domElement;
  canvas.id = 'production-glb-canvas';
  canvas.setAttribute('aria-label', 'Original and optimized GLB rendered at the same camera and pose');
  canvas.style.cssText = 'display:block;width:100%;height:auto';
  const camera = new THREE.PerspectiveCamera(34, width / height, 0.01, 100);
  const views = [new THREE.Scene(), new THREE.Scene()];
  for (const scene of views) {
    scene.background = new THREE.Color('#293141');
    const key = new THREE.DirectionalLight(0xfff1d6, 2.35);
    key.position.set(1.5, 4, 3);
    scene.add(key, new THREE.HemisphereLight(0xffffff, 0x8c8d99, 1.6));
  }
  const state = h('p', { id: 'production-glb-status', role: 'status' }, 'Loading disposable GLBs…');
  const metrics = h('output', { id: 'production-glb-metrics', class: 'muted small' });
  const slider = h('input', { id: 'production-glb-pose', type: 'range', min: 0, max: 1, step: 0.01, value: '0', 'aria-label': 'Animation phase' });
  const clips = h('select', { id: 'production-glb-clip', 'aria-label': 'Animation clip', disabled: true });
  const angle = h('select', { id: 'production-glb-angle', 'aria-label': 'Asset camera angle' },
    [['0.57', 'Three-quarter'], ['0', 'Front'], ['1.57', 'Side'], ['3.14', 'Back']].map(([value, label]) => h('option', { value }, label)));
  let gltfs: GLTF[] = [];
  let mixers: THREE.AnimationMixer[] = [];
  let actions: (THREE.AnimationAction | undefined)[] = [];
  let frame = 0;
  let disposed = false;
  let target = new THREE.Vector3();
  let radius = 1;

  function draw(phase: number) {
    const elapsed = performance.now();
    renderer.info.reset();
    const heading = Number(angle.value);
    camera.position.set(Math.sin(heading) * radius, radius * 0.33, Math.cos(heading) * radius).add(target);
    camera.lookAt(target);
    views.forEach((scene, i) => {
      const action = actions[i];
      if (action) {
        action.time = action.getClip().duration * phase;
        mixers[i].update(0);
      }
      renderer.setViewport(i * width, 0, width, height);
      renderer.setScissor(i * width, 0, width, height);
      renderer.render(scene, camera);
    });
    const { calls, triangles } = renderer.info.render;
    const { geometries, textures } = renderer.info.memory;
    Object.assign(metrics.dataset, { phase: phase.toFixed(3), calls: String(calls), triangles: String(triangles), geometries: String(geometries), textures: String(textures) });
    metrics.textContent = `Both views · ${calls} draws · ${triangles} triangles · ${geometries} geometries / ${textures} textures · ${(performance.now() - elapsed).toFixed(2)} ms CPU submit`;
  }
  function selectClip() {
    for (const m of mixers) m.stopAllAction();
    actions = gltfs.map((gltf, i) => {
      const clip = gltf.animations.find(({ name }) => name === clips.value);
      if (!clip) return undefined;
      const action = mixers[i].clipAction(clip).play();
      action.paused = true;
      return action;
    });
    draw(slider.valueAsNumber);
  }
  function pause() { cancelAnimationFrame(frame); frame = 0; }
  slider.addEventListener('input', () => { pause(); draw(slider.valueAsNumber); });
  angle.addEventListener('change', () => draw(slider.valueAsNumber));
  clips.addEventListener('change', () => { pause(); selectClip(); });
  const play = button('Play clip', () => {
    pause();
    const animation = actions[0]?.getClip();
    if (!animation?.duration) return;
    const start = performance.now();
    function animate(now: number) {
      const phase = ((now - start) / (animation!.duration * 1000)) % 1;
      slider.valueAsNumber = phase;
      draw(phase);
      frame = requestAnimationFrame(animate);
    }
    frame = requestAnimationFrame(animate);
  }, { disabled: true });
  host.append(h('p', { class: 'muted small' }, 'Left: original export. Right: optimized export. Both use the same camera, lighting and animation phase.'),
    h('div', { class: 'actions' }, h('label', null, 'Angle ', angle), h('label', null, 'Clip ', clips), h('label', null, 'Pose ', slider), play, button('Pause clip', pause)),
    canvas, metrics, state);
  draw(0);

  const manager = new THREE.LoadingManager();
  const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
  const urls = ['original', 'optimized'].map((n) => `/reports/tmp/toolchain/${n}.glb`);
  void Promise.allSettled(urls.map((url) => loader.loadAsync(url))).then((results) => {
    gltfs = results.flatMap((r) => r.status === 'fulfilled' ? [r.value] : []);
    if (disposed) { gltfs.forEach(disposeModel); return; }
    if (gltfs.length !== views.length) {
      state.textContent = 'Cannot load both fixture GLBs. Run npm run production:assets, then reopen GLB comparison.';
      return;
    }
    const bounds = gltfs.map((g) => new THREE.Box3().setFromObject(g.scene, true));
    const fullBounds = bounds[0].clone().union(bounds[1]);
    target = fullBounds.getCenter(new THREE.Vector3());
    radius = fullBounds.getSize(new THREE.Vector3()).length() * 1.65;
    gltfs.forEach((g, i) => views[i].add(g.scene));
    mixers = gltfs.map((g) => new THREE.AnimationMixer(g.scene));
    const common = gltfs[0].animations.filter((clip) => gltfs[1].animations.some(({ name }) => name === clip.name));
    clips.replaceChildren(...common.map(({ name }) => h('option', { value: name }, name)));
    clips.disabled = play.disabled = common.length === 0;
    const sizes = bounds.map((b) => b.getSize(new THREE.Vector3()).toArray());
    state.dataset.ready = 'true';
    state.dataset.bounds = JSON.stringify(sizes);
    state.textContent = sizes.map((s) => s.map((m) => m.toFixed(3)).join(' × ')).join(' m / ') + ` m · ${common.length} matching clips`;
    selectClip();
  });
  return () => {
    disposed = true; manager.abort(); pause();
    mixers.forEach((m, i) => { m.stopAllAction(); m.uncacheRoot(gltfs[i].scene); });
    gltfs.forEach(disposeModel);
    renderer.dispose(); renderer.forceContextLoss();
  };
}
