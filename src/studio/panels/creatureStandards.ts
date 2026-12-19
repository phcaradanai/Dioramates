import * as THREE from 'three';
import type { Workspace } from '../ctx.ts';
import { h, button } from '../ui.ts';
import { createCreatureRig, type CreatureRig } from '../../render/creatureFactory.ts';
import { NativeVariantRig } from '../../render/variantRig.ts';
import { createWorldUniforms, MaterialLibrary } from '../../render/materials.ts';
import { creatureDesignScale, coreVolumeRoot } from '../../core/creatureDesign.ts';
import { previewPose } from '../../core/families.ts';

export const creatureStandardsWorkspace: Workspace = {
  id: 'creature-standards', label: 'Creature Standards', icon: '◎', wide: true,
  hint: 'Compare every runtime creature at a fixed metric scale and camera angle',
  render(ctx) {
    const c = ctx.store.content;
    const entries = Object.entries(c.families.families).flatMap(([species, f]) =>
      Object.values(f.variants ?? {}).map((variant) => ({ species, variant })));
    const pageSize = 8;
    let page = 0, angle: 'front' | 'three-quarter' = 'front', design = true, disposed = false, generation = 0;
    let rigs: { rig: CreatureRig; species: string }[] = [];
    const uniforms = createWorldUniforms();
    uniforms.uWind.value.z = uniforms.uWind.value.w = 0;
    const library = new MaterialLibrary(c, uniforms);
    const blob = new THREE.MeshBasicMaterial({ visible: false });
    const canvas = h('canvas', { 'aria-label': 'Fixed-scale creature comparison' });
    canvas.style.cssText = 'width:100%;display:block;aspect-ratio: 1024 / 480; background:#272a31';
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(1024, 480, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.setClearColor(0x272a31);
    renderer.autoClear = false;
    const scenes: THREE.Scene[] = [];
    const camera = new THREE.OrthographicCamera();
    const labels = h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '4px', fontSize: '12px' } });
    const status = h('p', { class: 'muted small', 'data-design-status': '' });
    const pageSelect = h('select', { 'aria-label': 'Creature comparison page' });
    for (let n = 0; n < Math.ceil(entries.length / pageSize); n++) pageSelect.add(new Option(`Page ${n + 1} of ${Math.ceil(entries.length / pageSize)}`, String(n)));
    const view = h('select', { 'aria-label': 'Creature comparison view' });
    view.add(new Option('Front', 'front')); view.add(new Option('Three-quarter', 'three-quarter'));
    const mode = h('select', { 'aria-label': 'Creature comparison standard' });
    mode.add(new Option('Standardized', 'standard')); mode.add(new Option('Authored', 'authored'));
    const render = () => {
      const review = c.families.design.review;
      const half = review.verticalSpan / 2;
      camera.left = -half * 256 / 240; camera.right = half * 256 / 240;
      camera.top = half; camera.bottom = -half;
      const yaw = (angle === 'front' ? 0 : review.yaw) * Math.PI / 180;
      camera.position.set(Math.sin(yaw) * 3, review.centerY, Math.cos(yaw) * 3);
      camera.lookAt(0, review.centerY, 0); camera.updateProjectionMatrix();
      renderer.setScissorTest(false); renderer.clear(); renderer.setScissorTest(true);
      scenes.forEach((scene, i) => {
        const x = (i % 4) * 256, y = (1 - Math.floor(i / 4)) * 240;
        renderer.setViewport(x, y, 256, 240); renderer.setScissor(x, y, 256, 240);
        renderer.render(scene, camera);
      });
      renderer.setScissorTest(false);
    };
    const release = () => { for (const r of rigs) r.rig.dispose(); rigs = []; scenes.length = 0; };
    const load = async () => {
      const token = ++generation;
      release(); labels.replaceChildren(); status.textContent = 'Loading runtime models…'; render();
      const slice = entries.slice(page * pageSize, (page + 1) * pageSize);
      const current = slice.map(({ species, variant }) => ({
        species, rig: createCreatureRig(species, c, library.creature(species, variant.id), blob, undefined, variant.id, design),
      }));
      rigs = current;
      try {
        await Promise.all(current.map(({ rig }) => rig instanceof NativeVariantRig ? rig.ready : Promise.resolve()));
        if (disposed || token !== generation) return;
        for (const [i, { rig, species }] of current.entries()) {
          for (const child of rig.root.children) if (child instanceof THREE.Mesh) child.visible = false;
          const pose = previewPose(c, species, 'idle', 0).pose;
          rig.applyPose(pose, 0);
          const scene = new THREE.Scene();
          scene.add(rig.root, new THREE.HemisphereLight(0xffffff, 0xd6d6d6, 1.35));
          const key = new THREE.DirectionalLight(0xffffff, 2.3); key.position.set(3, 5, 4);
          const rim = new THREE.DirectionalLight(0xffffff, 0.65); rim.position.set(-4, 2, -3);
          scene.add(key, rim); scenes.push(scene);
          const entry = slice[i], scale = design ? creatureDesignScale(c, species) : 1;
          labels.append(h('div', { style: { padding: '4px' } },
            h('b', null, `${entry.variant.id} · ${entry.variant.label}`),
            h('div', { class: 'muted' }, `${c.families.families[species].label} · core ${(coreVolumeRoot(c.families.families[species].design.core) * scale * 100).toFixed(1)} cm`)));
        }
        status.textContent = `Fixed orthographic camera · ${c.families.design.review.verticalSpan} m vertical span · ${angle === 'front' ? 0 : c.families.design.review.yaw}° yaw · ${design ? 'standardized' : 'authored'}`;
        render();
      } catch (error) { if (!disposed && token === generation) status.textContent = String(error); }
    };
    pageSelect.addEventListener('change', () => { page = Number(pageSelect.value); void load(); });
    view.addEventListener('change', () => { angle = view.value as typeof angle; if (scenes.length) { status.textContent = `Fixed camera · ${angle} · ${design ? 'standardized' : 'authored'}`; render(); } });
    mode.addEventListener('change', () => { design = mode.value === 'standard'; void load(); });
    ctx.own(() => {
      disposed = true; generation++; release(); library.dispose(); blob.dispose(); renderer.dispose(); renderer.forceContextLoss();
      for (const texture of [uniforms.uBend, uniforms.uFoliageSnow, uniforms.uSurface]) texture.value.dispose();
    });
    queueMicrotask(() => { if (!disposed) void load(); });
    return h('section', { class: 'card', 'data-creature-standards': '' },
      h('h2', null, 'Body and facial standards'),
      h('p', { class: 'muted' }, 'All native variants use the same metric camera. Compare authored and standardized views, then switch angles.'),
      h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } }, pageSelect, view, mode,
        button('Previous', () => { pageSelect.selectedIndex = page = (page + pageSelect.options.length - 1) % pageSelect.options.length; void load(); }),
        button('Next', () => { pageSelect.selectedIndex = page = (page + 1) % pageSelect.options.length; void load(); })),
      status, canvas, labels);
  },
};
