import * as THREE from 'three';
import { camera as environmentCamera } from '../../content/environment.json';
import { window as desktopWindow } from '../../content/desktop.json';
import { scale, tile, units } from '../../content/standards.json';
import { h } from '../studio/ui.ts';
import { GOLDEN, compositionSite, placeComposition, routeClearance, spiral, type Candidate, type CompositionPlan } from './compositionPlacement.ts';

const seed = 7;
const preset = environmentCamera.presets[environmentCamera.default as keyof typeof environmentCamera.presets];
const candidateLabels: Record<Candidate, string> = {
  random: 'Random baseline', symmetric: 'Symmetric', golden: 'Golden section', asymmetric: 'Natural asymmetric',
};
const svgNS = 'http://www.w3.org/2000/svg';
const activityHeight = Math.min(0.85, scale.creature.maxHeight);

function options(id: string, label: string, entries: Record<string, string>) {
  const select = h('select', { id }, Object.entries(entries).map(([value, text]) => h('option', { value }, text)));
  return { select, field: h('label', null, `${label} `, select) };
}

function frameCamera(camera: THREE.PerspectiveCamera, aspect: number, half: number, reverse: boolean) {
  camera.aspect = aspect;
  camera.zoom = preset.zoom;
  camera.updateProjectionMatrix();
  const yaw = THREE.MathUtils.degToRad(preset.yaw + (reverse ? 180 : 0));
  const pitch = THREE.MathUtils.degToRad(preset.pitch);
  const back = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const up = new THREE.Vector3().crossVectors(back, right);
  const target = new THREE.Vector3(preset.target[0], preset.target[1] + 1.10, preset.target[2]);
  const tanV = Math.tan(THREE.MathUtils.degToRad(preset.fov / 2)) / preset.zoom;
  // Fit the same conservative envelope at both camera angles, independent of prop placement.
  let distance = 0;
  const offset = new THREE.Vector3();
  for (const x of [-half - 0.22, half + 0.22]) for (const z of [-half - 0.22, half + 0.22]) {
    for (const y of [-tile.baseDepth, 3.1]) {
      offset.set(x, y, z).sub(target);
      distance = Math.max(distance, Math.abs(offset.dot(right)) / (tanV * aspect * 0.86) + offset.dot(back),
        Math.abs(offset.dot(up)) / (tanV * 0.86) + offset.dot(back));
    }
  }
  camera.position.copy(target).addScaledVector(back, distance);
  camera.lookAt(target);
  camera.updateMatrixWorld();
}

/** Static, isolated composition study. No world updates, persisted settings, or art approval. */
export function mountComposition(container: HTMLElement): () => void {
  const candidate = options('composition-candidate', 'Arrangement', candidateLabels);
  const layout = options('composition-layout', 'Layout', { single: 'Single tile', multi: 'Connected 2 × 2 tiles' });
  const angle = options('composition-camera', 'Camera', { diagonal: 'Runtime angle', reverse: 'Opposite angle' });
  const size = options('composition-size', 'Viewport', { desktop: 'Desktop pixels', studio: 'Responsive Studio' });
  const guides = h('input', { type: 'checkbox', id: 'composition-guide', 'aria-controls': 'composition-guide-overlay' });
  const metrics = h('output', { id: 'composition-metrics', class: 'muted small', 'aria-label': 'Composition diagnostics',
    style: { display: 'block', whiteSpace: 'pre-wrap', marginTop: '8px' } });
  const overlay = document.createElementNS(svgNS, 'svg');
  overlay.id = 'composition-guide-overlay';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  const canvas = renderer.domElement;
  canvas.id = 'composition-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Metric diorama composition preview');
  canvas.style.display = 'block';
  const frame = h('div', { style: { position: 'relative', width: 'fit-content' } }, canvas, overlay);
  const root = h('div', null,
    h('p', { class: 'muted small' }, 'One glade, four arrangements. Compare the same props, light and lens at both angles; the guides describe the frame, not a winning design.'),
    h('div', { class: 'actions', style: { flexWrap: 'wrap', marginBottom: '8px' } }, candidate.field, layout.field,
      angle.field, size.field, h('label', null, guides, ' Composition guides')),
    h('div', { style: { overflowX: 'auto' } }, frame), metrics);
  container.append(root);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1e3040');
  const camera = new THREE.PerspectiveCamera(preset.fov, 1, 0.05, 80);
  const designCamera = camera.clone();
  const study = new THREE.Group();
  const subject = new THREE.Group();
  const key = new THREE.DirectionalLight('#ffe1bb', 2.8);
  key.position.set(-3, 7, 4);
  const fill = new THREE.HemisphereLight('#e1efff', '#768189', 1.9);
  scene.add(study, subject, key, fill);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  key.castShadow = true;
  key.shadow.autoUpdate = false;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -4, right: 4, bottom: -4, top: 4, near: 0.5, far: 15 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias = 0.023;
  key.shadow.bias = -0.0001;

  const geom = {
    box: new THREE.BoxGeometry(1, 1, 1), trunk: new THREE.CylinderGeometry(0.73, 1, 1, 9),
    apex: new THREE.ConeGeometry(1, 1, 9), round: new THREE.SphereGeometry(1, 12, 8),
    facets: new THREE.DodecahedronGeometry(1), disk: new THREE.CylinderGeometry(1, 1, 1, 48),
    creature: new THREE.CapsuleGeometry(units.creatureBodyWidth / 2, activityHeight - units.creatureBodyWidth, 6, 16),
  };
  const mat = {
    soil: '#526965', turf: '#7fa37c', turfAlt: '#789d77', sand: '#b0b78d', pond: '#58a7aa', rim: '#3e7980',
    wood: '#6b5050', pine: '#2d6460', tips: '#49827a', shrub: '#67915c', stone: '#748a96', stem: '#477852',
    petals: '#e6a5b3', lantern: '#ffc276', post: '#ad664f', visitor: '#edb6ba', eye: '#54394f',
  };
  const materials = Object.fromEntries(Object.entries(mat).map(([id, color]) => [id, new THREE.MeshStandardMaterial({ color })])) as
    Record<keyof typeof mat, THREE.MeshStandardMaterial>;
  const mesh = (group: THREE.Group, shape: keyof typeof geom, color: keyof typeof mat, x: number, y: number, z: number,
    w: number, height: number, d: number, cast = true) => {
    const item = new THREE.Mesh(geom[shape], materials[color]);
    item.position.set(x, y, z);
    item.scale.set(w, height, d);
    item.castShadow = cast;
    item.receiveShadow = true;
    group.add(item);
    return item;
  };
  const projection = new THREE.Vector3();
  const project = (cam: THREE.PerspectiveCamera, x: number, y: number, z: number): [number, number] => {
    projection.set(x, y, z).project(cam);
    return [(1 + projection.x) / 2, (1 - projection.y) / 2];
  };
  const desktopAspect = desktopWindow.width / desktopWindow.height;
  let lastArrangement = '';
  let width = 0, height = 0;
  let site = compositionSite(tile.size, false, units.creatureBodyWidth);
  let plan: CompositionPlan;
  let props: THREE.Group[] = [];

  function build(multi: boolean, mode: Candidate) {
    study.clear();
    subject.clear();
    props = [];
    site = compositionSite(tile.size, multi, units.creatureBodyWidth);
    frameCamera(designCamera, desktopAspect, site.board.x1, false);
    plan = placeComposition(site, { seed, multi, candidate: mode, aspect: desktopAspect,
      project: (x, y, z) => project(designCamera, x, y, z) });

    const sides = multi ? 2 : 1;
    const half = site.board.x1;
    mesh(study, 'box', 'soil', 0, -(tile.baseDepth + tile.capThickness) / 2, 0,
      half * 2, tile.baseDepth - tile.capThickness, half * 2, false);
    for (let row = 0; row < sides; row++) for (let col = 0; col < sides; col++) {
      mesh(study, 'box', (row + col) % 2 ? 'turfAlt' : 'turf', (col + 0.5) * tile.size - half,
        -tile.capThickness / 2, (row + 0.5) * tile.size - half, tile.size - 0.005, tile.capThickness, tile.size - 0.005, false);
    }
    const wet = site.exclusions[0];
    mesh(study, 'disk', 'rim', wet.x, 0.008, wet.z, wet.radius, 0.014, wet.radius, false);
    mesh(study, 'disk', 'pond', wet.x, 0.018, wet.z, wet.radius * 0.9, 0.014, wet.radius * 0.9, false);
    const { entry, activity } = site.route;
    // An implied approach, not stepping obstacles: surfaces sit a few millimetres above the slab.
    for (let i = 0; i <= (multi ? 6 : 3); i++) {
      const t = i / (multi ? 7 : 4);
      const x = THREE.MathUtils.lerp(activity.x, entry.x - 0.17, t);
      mesh(study, 'disk', 'sand', x, 0.006, x, 0.13, 0.012, 0.13, false);
    }
    mesh(subject, 'creature', 'visitor', activity.x, activityHeight / 2, activity.z, 0.82, 1, 0.82);
    for (const k of [-1, 1]) {
      mesh(subject, 'round', 'eye', activity.x - 0.16 + k * 0.085, activityHeight * 0.68,
        activity.z - 0.16 - k * 0.085, 0.03, 0.033, 0.03);
    }
    for (const p of plan.props) {
      const group = new THREE.Group();
      const { x, z, height: y, silhouette: r } = p;
      props.push(group);
      study.add(group);
      switch (p.kind) {
        case 'tree':
          mesh(group, 'trunk', 'wood', x, y * 0.32, z, 0.09, y * 0.64, 0.09);
          mesh(group, 'apex', 'pine', x, y * 0.53, z, r, y * 0.58, r);
          mesh(group, 'apex', 'tips', x, y * 0.75, z, r * 0.72, y * 0.5, r * 0.72);
          break;
        case 'lantern':
          mesh(group, 'trunk', 'post', x, y * 0.35, z, 0.045, y * 0.7, 0.045);
          mesh(group, 'box', 'lantern', x, y * 0.72, z, 0.22, y * 0.23, 0.22);
          mesh(group, 'apex', 'post', x, y * 0.9, z, r, y * 0.2, r);
          break;
        case 'flower':
          mesh(group, 'trunk', 'stem', x, y * 0.42, z, 0.016, y * 0.84, 0.016);
          mesh(group, 'round', 'petals', x, y * 0.8, z, r, y * 0.2, r);
          break;
        case 'shrub':
        case 'stone':
          mesh(group, 'facets', p.kind === 'shrub' ? 'shrub' : 'stone', x, y * 0.47, z, r, y * 0.53, r);
          break;
      }
    }
    scene.updateMatrixWorld(true);
    key.shadow.needsUpdate = true;
  }

  const raycaster = new THREE.Raycaster();
  const point = new THREE.Vector3();
  const direction = new THREE.Vector3();
  function sampleVisibility(x: number, z: number, y: number, owner: THREE.Group | undefined) {
    const [u, v] = project(camera, x, y, z);
    if (u < 0 || u > 1 || v < 0 || v > 1) return { u, v, state: 'cropped' };
    point.set(x, y, z);
    direction.copy(point).sub(camera.position);
    raycaster.far = direction.length() - 0.001;
    raycaster.set(camera.position, direction.normalize());
    const obstacles = owner === subject ? props : [...props, subject];
    const occluded = raycaster.intersectObjects(obstacles).some(({ object }) => object.parent !== owner);
    return { u, v, state: occluded ? 'occluded' : 'clear' };
  }

  function draw() {
    const mode = candidate.select.value as Candidate;
    const multi = layout.select.value === 'multi';
    const reverse = angle.select.value === 'reverse';
    const arrangement = `${mode}/${multi}`;
    const studio = size.select.value === 'studio';
    const w = studio ? Math.max(1, Math.min(container.clientWidth, 840)) : desktopWindow.width;
    const ht = studio ? Math.round(w * 0.64) : desktopWindow.height;
    if (w !== width || ht !== height) {
      width = w; height = ht;
      renderer.setSize(width, height);
    }
    if (lastArrangement !== arrangement) {
      build(multi, mode);
      lastArrangement = arrangement;
    }
    frameCamera(camera, width / height, site.board.x1, reverse);
    renderer.render(scene, camera);

    const focal = plan.props[0];
    const landmark = focal?.kind === 'lantern' ? sampleVisibility(focal.x, focal.z, focal.height * 0.72, props[0]) : undefined;
    const { activity } = site.route;
    const samples = [0.28, 0.55, 0.82].map((y) => sampleVisibility(activity.x, activity.z, activityHeight * y, subject));
    const clear = samples.filter((s) => s.state === 'clear').length;
    let left = 0, right = 0;
    const bands = [0, 0, 0];
    const marks: [number, number, number][] = [];
    for (const p of plan.props) {
      const [u, v] = project(camera, p.x, p.height * 0.5, p.z);
      const dep = (p.x + p.z) / (2 * site.board.x1) * (reverse ? -1 : 1);
      bands[dep > 1 / 3 ? 0 : dep < -1 / 3 ? 2 : 1]++;
      // Geometric weight proxy only: projected height × width, not salience or visible pixels.
      const distance = point.set(p.x, p.height * 0.5, p.z).distanceToSquared(camera.position);
      const weight = p.height * p.silhouette * 2 / distance;
      if (Math.abs(u - 0.5) < 1e-6) { left += weight / 2; right += weight / 2; }
      else if (u < 0.5) left += weight;
      else right += weight;
      marks.push([u, v, weight]);
    }
    const h = site.board.x1;
    const planted = plan.props.reduce((a, p) => a + Math.PI * p.radius ** 2, 0);
    const water = Math.PI * site.exclusions[0].radius ** 2;
    const open = 1 - (planted + water) / (4 * h * h);
    const gap = routeClearance(site, plan.props);
    const { calls, triangles } = renderer.info.render;
    metrics.textContent = `${candidateLabels[mode]} · ${layout.select.value} · ${angle.select.value} · ${width}×${height} CSS px · seed=${seed} · guide=${guides.checked ? 'on' : 'off'}\n` +
      `${plan.props.length} props (${plan.missing} unplaced) · depth front/middle/back ${bands.join('/')} · left/right mass proxy ${Math.round(100 * left / (left + right))}/${Math.round(100 * right / (left + right))}\n` +
      `Lantern sightline: ${landmark?.state ?? 'unplaced'} · creature sightlines: ${clear}/${samples.length} clear · open ground: ${Math.round(100 * open)}% · approach margin: ${gap.toFixed(2)} m beyond ${(site.route.radius * 2).toFixed(2)} m width\n` +
      `${calls} draw calls · ${triangles} triangles (fixture frame)`;

    overlay.setAttribute('data-visible', String(guides.checked));
    overlay.style.display = guides.checked ? '' : 'none';
    if (!guides.checked) { overlay.replaceChildren(); return; }
    overlay.setAttribute('viewBox', `0 0 ${width} ${height}`);
    overlay.replaceChildren();
    const svg = (tag: string, attrs: Record<string, number | string>) => {
      const node = document.createElementNS(svgNS, tag);
      for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
      overlay.append(node);
    };
    function grid(lines: readonly number[], stroke: string) {
      for (const t of lines) {
        svg('line', { x1: t * width, y1: 0, x2: t * width, y2: height, stroke, 'stroke-dasharray': '5 5' });
        svg('line', { x1: 0, y1: t * height, x2: width, y2: t * height, stroke, 'stroke-dasharray': '5 5' });
      }
    }
    grid([1 / 3, 2 / 3], '#ffffff8e');
    if (mode === 'symmetric') svg('line', { x1: width / 2, x2: width / 2, y1: 0, y2: height, stroke: '#ffcf89', 'stroke-width': 2 });
    if (mode === 'golden') {
      grid(GOLDEN, '#ffcf89');
      let d = '';
      for (let i = 0; i <= 112; i++) {
        const [x, y] = spiral(i / 16);
        d += `${i ? ' L' : 'M'}${(GOLDEN[1] * width + x * height).toFixed(1)} ${(GOLDEN[1] * height + y * height).toFixed(1)}`;
      }
      svg('path', { d, fill: 'none', stroke: '#ffcf89', 'stroke-width': 2 });
    }
    for (const [u, v, weight] of marks) svg('circle', { cx: u * width, cy: v * height, r: 2 + Math.min(5, weight * 160), fill: '#ffffff93' });
    for (const s of landmark ? [...samples, landmark] : samples) {
      svg('circle', { cx: s.u * width, cy: s.v * height, r: s === landmark ? 9 : 5,
        stroke: s.state === 'clear' ? '#fff6ad' : '#ff9396', 'stroke-width': 2, fill: 'none' });
    }
  }

  root.addEventListener('change', draw);
  const observer = new ResizeObserver(() => { if (size.select.value === 'studio') draw(); });
  observer.observe(container);
  draw();
  return () => {
    observer.disconnect();
    root.removeEventListener('change', draw);
    root.remove();
    for (const geometry of Object.values(geom)) geometry.dispose();
    for (const material of Object.values(materials)) material.dispose();
    key.shadow.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };
}
