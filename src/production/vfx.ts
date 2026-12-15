import * as THREE from 'three';
import { z } from 'zod';
import { Particles } from '../render/fx.ts';
import { h, button } from '../studio/ui.ts';

const recipeSchema = z.strictObject({
  version: z.literal(1), kind: z.enum(['splash', 'leaf', 'petal', 'dust', 'sparkle']),
  count: z.number().int().min(1).max(40), color: z.string().regex(/^#[\da-f]{6}$/i),
  speed: z.number().min(0).max(3), lift: z.number().min(0).max(4),
  size: z.number().min(0.2).max(4), lifetime: z.number().min(0.1).max(5),
});
type Recipe = z.infer<typeof recipeSchema>;
const initial: Recipe = { version: 1, kind: 'splash', count: 32, color: '#73dff5', speed: 1.1, lift: 2.8, size: 2.3, lifetime: 1.5 };
const step = 1 / 60;

/** Authoring fixture: identical recipes use the runtime emitter's initial seed and a fixed timestep. */
export function mountVfx(host: HTMLElement): () => void {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#232b38');
  const camera = new THREE.PerspectiveCamera(36, 2, 0.05, 20);
  camera.position.set(2.6, 1.7, 2.6);
  camera.lookAt(0, 0.35, 0);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.075, 48), new THREE.MeshStandardMaterial({ color: '#436376' }));
  base.position.y = -0.0375;
  const sky = new THREE.HemisphereLight(0xffffff, 0x8192a4, 2);
  const key = new THREE.DirectionalLight(0xffffff, 2);
  key.position.set(3, 5, 3);
  scene.add(base, sky, key);
  renderer.setSize(640, 320);
  renderer.domElement.style.cssText = 'display:block;width:100%;max-width:640px;height:auto';
  renderer.domElement.setAttribute('aria-label', 'Particle preview');
  renderer.domElement.id = 'production-vfx-canvas';
  const mark = h('output', { id: 'production-vfx-metrics', class: 'muted small' });
  const status = h('p', { role: 'status', id: 'production-vfx-status' });
  const kind = h('select', { id: 'production-vfx-kind', 'aria-label': 'Particle kind' }, recipeSchema.shape.kind.options.map((x) => h('option', { value: x }, x)));
  const color = h('input', { id: 'production-vfx-color', type: 'color', 'aria-label': 'Particle color' });
  const values = { count: ['Count', 1, 40, 1], speed: ['Spread speed', 0, 3, 0.1], lift: ['Lift', 0, 4, 0.1], size: ['Size', 0.2, 4, 0.1], lifetime: ['Lifetime (s)', 0.1, 5, 0.1] } as const;
  const keys = Object.keys(values) as (keyof typeof values)[];
  const fields = keys.map((k) => {
    const [, min, max, increment] = values[k];
    return h('input', { id: `production-vfx-${k}`, type: 'number', min, max, step: increment, style: { width: '5em' } });
  });
  const load = h('input', { type: 'file', accept: '.json,application/json', 'aria-label': 'Load particle recipe' });
  const set = (r: Recipe) => {
    kind.value = r.kind;
    color.value = r.color;
    fields.forEach((field, i) => { field.valueAsNumber = r[keys[i]]; });
  };
  const read = () => recipeSchema.parse({ version: 1, kind: kind.value, color: color.value,
    ...Object.fromEntries(fields.map((f, i) => [keys[i], f.valueAsNumber])) });
  let particles: Particles | undefined;
  let ticks = 0;
  let frame = 0;
  let disposed = false;
  const env = { heightAt: () => 0, wind: new THREE.Vector3(0.45, 0.25, 0.1) };
  const advance = () => particles?.update(step, ++ticks * step, env);
  function draw() {
    renderer.render(scene, camera);
    const { calls, triangles } = renderer.info.render;
    const active = particles?.count() ?? 0;
    Object.assign(mark.dataset, { active: String(active), calls: String(calls), triangles: String(triangles), tick: String(ticks) });
    mark.textContent = `${active} live · ${calls} draws · ${triangles} triangles · ${renderer.info.memory.geometries} geometries`;
  }
  function stop() {
    cancelAnimationFrame(frame);
    if (particles) { scene.remove(particles.group); particles.dispose(); particles = undefined; }
  }
  function start(r: Recipe, play: boolean) {
    stop();
    ticks = 0;
    particles = new Particles();
    scene.add(particles.group);
    particles.burst(r.kind, new THREE.Vector3(0, ['leaf', 'petal'].includes(r.kind) ? 0.7 : 0.07, 0), [new THREE.Color(r.color)], r.count,
      { speed: r.speed, up: r.lift, size: r.size, life: r.lifetime });
    // A frozen contact frame is the reduced-motion preview and the deterministic visual baseline.
    let elapsed = 0;
    if (!play) {
      for (let i = 0; i < 15; i++) advance();
      draw();
      return;
    }
    let previous = performance.now();
    const animate = (now: number) => {
      elapsed += Math.min(0.1, (now - previous) / 1000);
      previous = now;
      while (elapsed >= step) { advance(); elapsed -= step; }
      draw();
      if (particles?.count()) frame = requestAnimationFrame(animate);
    };
    advance();
    draw();
    frame = requestAnimationFrame(animate);
  }
  const run = (fn: (recipe: Recipe) => void) => {
    try { fn(read()); } catch (err) { status.textContent = `Recipe not applied: ${String(err)}`; }
  };
  load.addEventListener('change', async () => {
    const file = load.files?.[0];
    if (!file) return;
    try {
      if (file.size > 4096) throw new Error('Recipe exceeds 4 KiB.');
      const r = recipeSchema.parse(JSON.parse(await file.text()));
      if (disposed) return;
      set(r); start(r, false);
      status.textContent = `Loaded ${file.name}.`;
    } catch (e) { status.textContent = `Recipe not loaded: ${String(e)}`; }
    finally { load.value = ''; }
  });
  host.append(h('p', { class: 'muted small' }, 'Preview the shared runtime particle pool. Recipes are versioned local JSON files, not weather or game saves.'),
    h('div', { class: 'actions' }, h('label', null, 'Effect ', kind), h('label', null, 'Color ', color),
      keys.map((k, i) => h('label', null, `${values[k][0]} `, fields[i]))),
    h('div', { class: 'actions' }, button('Sample effect', () => run((r) => { start(r, false); status.textContent = 'Sampled at 0.25 s.'; })),
      button('Play effect', () => run((r) => { start(r, true); status.textContent = 'Playing effect.'; })),
      button('Clear effect', () => { stop(); ticks = 0; draw(); status.textContent = 'Effect cleared.'; }),
      button('Save recipe', () => run((r) => {
        const url = URL.createObjectURL(new Blob([JSON.stringify(r, null, 2) + '\n'], { type: 'application/json' }));
        h('a', { download: 'particle-recipe.json', href: url }).click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      })), load), renderer.domElement, mark, status);
  set(initial);
  start(initial, false);
  return () => {
    disposed = true; stop(); base.geometry.dispose(); base.material.dispose(); renderer.dispose(); renderer.forceContextLoss();
  };
}
