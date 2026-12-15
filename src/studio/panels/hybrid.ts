/**
 * Hybrid 2.5D: how the user's original models are presented. Everything here drives the shared runtime
 * (`PocketWorld.setRepresentation`, the recipe the real shader reads); nothing is a separate preview scene.
 */
import type { StudioCtx, Workspace } from '../ctx.ts';
import { h, card, row, button, checkbox, selectField, toast, fmt, clear } from '../ui.ts';
import type { Season, WeatherMode } from '../../core/weather.ts';
import { ATLAS_FILTERS, REPRESENTATIONS, reloadVisual, visualAtlases, visualStats } from '../../render/visual.ts';
import type { Content, RepresentationT } from '../../core/schema.ts';

const HINT: Record<RepresentationT, string> = {
  mesh: 'A · source-faithful 3D reference and fallback',
  billboard: 'B · one camera-facing frame',
  multiview: 'C · nearest baked azimuth, no view blending',
  blend: 'D · two neighbouring views cross-faded (diagnostic)',
  layered: 'E · blend with optional wind deformation (diagnostic)',
  auto: 'C + 3D · exclusive switch based on screen pixels per view texel and pitch error',
};
const CHANNELS = ['colour', 'alpha', 'normal', 'depth'] as const;
type Channel = (typeof CHANNELS)[number];

function loadImage(src: string): Promise<HTMLImageElement> {
  // the project's TS lib predates Promise.withResolvers
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('atlas not readable'));
    img.src = src;
  });
}

/** Display the file in its disk orientation. Raw ND colour is indicative: canvas readback quantizes low alpha. */
function drawChannel(canvas: HTMLCanvasElement, image: ImageBitmap, channel: Channel, premultiplied: boolean): void {
  const scale = Math.min(1, 1024 / Math.max(image.width, image.height));
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.setTransform(1, 0, 0, -1, 0, canvas.height);
  g.imageSmoothingEnabled = false;
  g.drawImage(image, 0, 0, canvas.width, canvas.height);
  if (channel === 'colour' && !premultiplied) return;
  const px = g.getImageData(0, 0, canvas.width, canvas.height);
  const d = px.data;
  for (let i = 0; i < d.length; i += 4) {
    if (channel === 'colour') {
      const a = d[i + 3] / 255;
      if (a === 0 || a === 1) continue;
      for (let j = i; j < i + 3; j++) {
        const s = d[j] / 255;
        const linear = (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4) / a;
        d[j] = 255 * (linear <= 0.0031308 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - 0.055);
      }
      continue;
    }
    if (channel !== 'normal') d[i] = d[i + 1] = d[i + 2] = d[i + 3];
    d[i + 3] = 255;
  }
  g.putImageData(px, 0, 0);
}

export const hybridWorkspace: Workspace = {
  id: 'hybrid',
  label: 'Hybrid 2.5D',
  icon: '◫',
  hint: 'Compare recipe-backed originals in 3D and baked 2.5D, live in the shared world; mesh-only trees remain 3D',
  render(ctx: StudioCtx) {
    const w = ctx.vp.world;
    const factory = w.propFactory.visuals;
    const hybrids = () => Object.entries(w.content.objects.objects).filter(([, o]) => o.visual?.recipe).map(([id, o]) => ({ ...o, id }));
    let selected = hybrids()[0]?.id ?? '';
    let channel: Channel = 'colour';
    let bakeSize = '512';
    let bakeQuality = 'lossless';
    let baking = false;
    let comparing = false;
    const body = h('div');

    const apply = async (rep: RepresentationT | null) => {
      if (comparing) return;
      try {
        if (rep === current()) factory.invalidate();
        await w.setRepresentation(rep);
      } catch (e) {
        toast(String(e), 'error');
      }
      draw();
    };
    const current = () => w.propFactory.representation;

    /** Capture identical camera/light/time with wind and cutaway disabled for both sides. */
    const compare = async (width: number, height: number, label: string) => {
      if (comparing || baking) return;
      if (!w.props.some((p) => p.def.visual)) {
        toast('Open a layout containing the user trees before capturing a comparison.', 'error');
        return;
      }
      comparing = true;
      const keep = current();
      const rep = !keep || keep === 'mesh' ? 'multiview' : keep;
      const was = ctx.vp.paused;
      const options = { ...factory.options };
      try {
        ctx.vp.paused = true;
        Object.assign(factory.options, { cutaway: false, wind: false });
        factory.invalidate();
        await w.setRepresentation('mesh');
        const a = ctx.vp.captureSized(width, height);
        await w.setRepresentation(rep);
        const b = ctx.vp.captureSized(width, height);
        const [ia, ib] = await Promise.all([loadImage(a), loadImage(b)]);
        const c = h('canvas') as HTMLCanvasElement;
        c.width = width * 2;
        c.height = height;
        const g = c.getContext('2d')!;
        g.drawImage(ia, 0, 0);
        g.drawImage(ib, width, 0);
        ctx.compare(c.toDataURL('image/png'), `${label} · mesh (left) vs ${rep} (right)`);
      } catch (e) {
        toast(String(e), 'error');
      } finally {
        Object.assign(factory.options, options);
        ctx.vp.paused = was;
        comparing = false;
        factory.invalidate();
        await apply(keep);
      }
    };

    function draw() {
      const def = hybrids().find((o) => o.id === selected);
      const entry = def && visualAtlases(def);
      const stats = visualStats();
      const rep = current();
      const cards: HTMLElement[] = [];

      const STEPS: [string, string][] = [
        ['1 · Import', 'The original GLB stays untouched under assets/models_mesh.'],
        ['2 · Bake', 'Choose pixels per view and texture quality below. Bake only changes the provisional atlas and recipe.'],
        ['3 · Motion preset', 'Wind card below: trunk bend, branch sway, flutter, root hold. The same numbers move the sprite and the 3D mesh.'],
        ['4 · Collider & anchors', 'Unchanged from objects.json; the sprite never alters collision. Anchors are listed in the Anchors card.'],
        ['5 · Preview', 'Representation, camera, light, weather, season and haze below, in the shared runtime.'],
        ['6 · Approve', 'A human decision in Review & Approval. Nothing here approves anything.'],
      ];
      cards.push(
        card(
          'Workflow',
          h('ol', { class: 'small' }, STEPS.map(([t, d]) => h('li', {}, h('b', {}, t + ' — '), d))),
        ),
      );

      const slide = (label: string, get: () => number, set: (v: number) => void, min: number, max: number, step: number) => {
        const val = h('b', { class: 'val' }, fmt(get(), 2));
        const input = h('input', { type: 'range', min: String(min), max: String(max), step: String(step), class: 'wide', value: String(get()) }) as HTMLInputElement;
        input.addEventListener('input', () => { set(parseFloat(input.value)); val.textContent = fmt(get(), 2); });
        return row(label, input, val);
      };
      const camera = (): void => { w.cameraMode = 'rig'; };
      cards.push(
        card(
          'Preview controls',
          slide('Camera yaw°', () => w.rig.yaw, (v) => { camera(); w.rig.yaw = v; }, 0, 360, 1),
          slide('Camera pitch°', () => w.rig.pitch, (v) => { camera(); w.rig.pitch = v; }, 10, 80, 1),
          slide('Zoom', () => w.rig.zoom, (v) => { camera(); w.rig.zoom = v; }, 0.6, 5, 0.05),
          slide('Hour', () => w.clock.hour, (v) => { w.clock.mode = 'fixed'; w.clock.fixedHour = v; w.clock.hour = v; w.applyLighting(); }, 0, 24, 0.1),
          slide('Depth haze', () => w.content.environment.haze.density, (v) => { w.content.environment.haze.density = v; w.applyLighting(); }, 0, 0.2, 0.005),
          row('Season', selectField(['spring', 'summer', 'autumn', 'winter'], 'summer', (v) => w.setSeasonPreview(v as Season))),
          row('Weather', selectField(['clear', 'rain', 'snow'], 'clear', (v) => w.setWeatherPreview(v === 'clear' ? null : (v as WeatherMode), 0.8))),
          h('p', { class: 'muted small' }, 'Parallax is the real 3D perspective: orbit the camera and every layer shifts by its true depth. Wind strength follows the weather.'),
        ),
      );

      cards.push(
        card(
          'Representation',
          h('p', { class: 'muted small' }, 'Display only: position, collider, navigation, anchors and saves never change. The original mesh stays as reference and fallback.'),
          h('div', { class: 'actions' }, REPRESENTATIONS.map((r) => button(r, () => void apply(r), { kind: 'chip', active: rep === r, title: HINT[r] }))),
          h('p', { class: 'small' }, rep ? HINT[rep] : 'per object default (content)'),
          button('Object defaults', () => void apply(null), { kind: 'ghost' }),
        ),
      );

      cards.push(
        card(
          'Compare at desktop scale',
          h('div', { class: 'actions' },
            button('Desktop 460×430', () => void compare(460, 430, 'Desktop window')),
            button('Studio 800×600', () => void compare(800, 600, 'Studio view'))),
          h('p', { class: 'muted small' }, 'Same live camera, light, weather and season, with cutaway and wind off. Select multiview, blend or auto to isolate each mode.'),
        ),
      );

      cards.push(
        card(
          'Shader options',
          row('Colour filtering', selectField([...ATLAS_FILTERS], factory.options.filter, (v) => {
            factory.options.filter = v as (typeof ATLAS_FILTERS)[number];
            void apply(rep);
          })),
          row('Anisotropic mip filtering', selectField(
            ['1', '2', '4', '8'].filter((n) => Number(n) <= Math.max(1, w.renderer.capabilities.getMaxAnisotropy())),
            String(factory.options.anisotropy), (v) => { factory.options.anisotropy = +v; void apply(rep); },
          )),
          row('Depth occlusion (writes pixel depth)', checkbox(factory.options.depthAware, (v) => { factory.options.depthAware = v; void apply(rep); })),
          row('Depth reprojection (blend only)', checkbox(factory.options.reproject, (v) => { factory.options.reproject = v; void apply(rep); })),
          row('Allow canopy cutaway on these trees', checkbox(factory.options.cutaway, (v) => { factory.options.cutaway = v; void apply(rep); })),
          row('Wind on foliage', checkbox(factory.options.wind, (v) => { factory.options.wind = v; void apply(rep); })),
          row('Pitch compensation', checkbox(factory.options.elevationCompensation > 0, (v) => { factory.options.elevationCompensation = v ? 1 : 0; void apply(rep); })),
        ),
      );

      if (def && entry) {
        const r = entry.recipe;
        const recipePath = def.visual!.recipe!;
        const atlas = entry.color.image as ImageBitmap;
        const bake = async (): Promise<void> => {
          if (baking || comparing) return;
          const atlasEdge = +bakeSize * Math.max(r.bake.cols, r.bake.rows);
          if (atlasEdge > w.renderer.capabilities.maxTextureSize) {
            toast(`This ${atlasEdge}px atlas exceeds this GPU's ${w.renderer.capabilities.maxTextureSize}px texture limit.`, 'error');
            return;
          }
          baking = true;
          draw();
          try {
            const res = await fetch('/api/visual/bake', {
              method: 'POST', headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ id: r.id, size: +bakeSize, quality: bakeQuality }),
            });
            const result = await res.json();
            if (!res.ok) throw new Error(result.error);
            const release = await reloadVisual(recipePath);
            factory.invalidate();
            await w.setRepresentation(current());
            release();
            toast('Provisional atlas rebaked and loaded', 'ok');
          } catch (e) {
            toast(String(e), 'error');
          } finally {
            baking = false;
            draw();
          }
        };
        const lod = { ...(factory.lodOverrides.get(def.id) ?? def.visual!.lod) };
        const lodInput = (label: string, key: keyof typeof lod, step: number) => row(label, h('input', {
          type: 'number', value: String(lod[key]), min: key.startsWith('zoom') ? '0.01' : '0', step: String(step),
          onchange: (e: Event) => { lod[key] = (e.target as HTMLInputElement).valueAsNumber; },
        }));
        const slider = (label: string, get: () => number, set: (v: number) => void, min: number, max: number, step: number) => {
          const val = h('b', { class: 'val' }, fmt(get(), 2));
          const input = h('input', { type: 'range', min: String(min), max: String(max), step: String(step), class: 'wide', value: String(get()) }) as HTMLInputElement;
          input.addEventListener('input', () => { set(parseFloat(input.value)); val.textContent = fmt(get(), 2); });
          input.addEventListener('change', () => void apply(rep));
          return row(label, input, val);
        };
        cards.push(
          card(
            'Object',
            h('select', { onchange: (e: Event) => { selected = (e.target as HTMLSelectElement).value; draw(); } }, hybrids().map((o) => h('option', { value: o.id, selected: o.id === selected }, `${o.label} (${o.id})`))),
            h('p', { class: 'small' }, `${r.bake.frames} × ${r.bake.frameSize}px views · ${atlas.width}×${atlas.height}px atlas · ${r.bake.elevationDeg}° bake pitch · ${r.metric.height} m tall`),
          ),
          card(
            'Bake quality',
            row('Pixels per view', selectField(['256', '512', '1024', '2048'], bakeSize, (v) => { bakeSize = v; })),
            row('Texture encoding', selectField([['lossless', 'Lossless PNG'], ['95', 'WebP 95 (compare)'], ['88', 'WebP 88 (compare)']], bakeQuality, (v) => { bakeQuality = v; })),
            button(baking ? 'Baking…' : 'Rebake selected tree', () => void bake(), { kind: 'primary', disabled: baking || !import.meta.env.DEV }),
            h('p', { class: 'muted small' }, 'Requires local Blender. Use the smallest view that stays sharper than the projected tree; an entire atlas is several views wide and high. Original GLBs are never modified.'),
          ),
          card(
            'Auto LOD thresholds',
            lodInput('Return to sprite: pixels / texel', 'zoomStart', 0.05),
            lodInput('Switch to 3D: pixels / texel', 'zoomEnd', 0.05),
            lodInput('Return to sprite: pitch error°', 'pitchStartDeg', 1),
            lodInput('Switch to 3D: pitch error°', 'pitchEndDeg', 1),
            button('Apply thresholds and preview Auto', () => {
              if (!(lod.zoomStart > 0 && lod.zoomStart < lod.zoomEnd && lod.pitchStartDeg >= 0 && lod.pitchStartDeg < lod.pitchEndDeg)) {
                toast('Return thresholds must be below switch thresholds', 'error');
                return;
              }
              factory.lodOverrides.set(def.id, { ...lod });
              void apply('auto');
            }),
            button('Save thresholds to working objects', () => {
              const result = ctx.store.update('objects', `${def.label} LOD thresholds`, (draft) => {
                (draft as Content['objects']).objects[def.id].visual!.lod = { ...lod };
              });
              if (result.ok) factory.lodOverrides.delete(def.id);
              toast(result.ok ? 'Updated working objects. Use Studio Save to persist.' : result.error, result.ok ? 'ok' : 'error');
            }),
            h('p', { class: 'muted small' }, 'Either upper threshold switches to 3D; both lower thresholds must be met to return. Cutaway is independent.'),
          ),
          card(
            'Look',
            slider('Alpha cut', () => r.look.alphaCut, (v) => (r.look.alphaCut = v), 0.05, 0.9, 0.01),
            slider('Normal strength', () => r.look.normalStrength, (v) => (r.look.normalStrength = v), 0, 1.5, 0.01),
            slider('Depth strength (occlusion)', () => r.look.depthStrength, (v) => (r.look.depthStrength = v), 0, 1.5, 0.01),
          ),
          card(
            'Wind (layered)',
            slider('Trunk bend', () => r.motion.trunkBend, (v) => (r.motion.trunkBend = v), 0, 1, 0.01),
            slider('Branch sway', () => r.motion.branchSway, (v) => (r.motion.branchSway = v), 0, 1, 0.01),
            slider('Leaf flutter', () => r.motion.flutter, (v) => (r.motion.flutter = v), 0, 1, 0.01),
            slider('Root hold (grounded fraction)', () => r.motion.rootHold, (v) => (r.motion.rootHold = v), 0, 1, 0.01),
            button('Save recipe', async () => {
              const res = await fetch('/api/visual', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ recipe: recipePath, look: r.look, motion: r.motion, anchors: r.anchors }) });
              toast(res.ok ? 'Recipe saved (atlases untouched)' : 'Save failed', res.ok ? 'ok' : 'error');
            }, { kind: 'primary' }),
          ),
        );

        const canvas = h('canvas', { style: { width: '100%', imageRendering: 'pixelated', background: '#444' } }) as HTMLCanvasElement;
        const showChannel = () => {
          const t = channel === 'colour' || channel === 'alpha' ? entry.color : entry.nd;
          drawChannel(canvas, t.image as ImageBitmap, channel, !!r.bake.premultipliedColor);
        };
        showChannel();
        cards.push(
          card(
            'Atlas inspector',
            h('div', { class: 'actions' }, CHANNELS.map((c) => button(c, () => { channel = c; draw(); }, { kind: 'chip', active: channel === c }))),
            canvas,
            h('p', { class: 'muted small' }, 'Colour alpha is coverage. ND alpha is linear depth (zero = no hit); its RGB is camera-space normal.'),
          ),
          card(
            'Anchors',
            h('p', { class: 'muted small' }, 'Asset-local points in metres, independent of the visible sprite (resting, perching, leaf emission, rain drip).'),
            ...r.anchors.map((a) => h('p', { class: 'small' }, `${a.id} · ${a.kind} · ${a.position.map((n) => fmt(n, 2)).join(', ')} · r ${fmt(a.radius, 2)}`)),
          ),
        );
      }

      const s = w.stats;
      cards.push(
        card(
          'Cost (live)',
          h('p', { class: 'small' }, `${s.calls} draw calls · ${(s.triangles / 1000).toFixed(0)}k triangles`),
          h('p', { class: 'small' }, stats.map((x) => `${x.id.split('/').slice(-2, -1)[0]} atlas ${(x.atlasBytes / 1048576).toFixed(1)} MB`).join(' · ') || 'no atlases loaded'),
          h('p', { class: 'muted small' }, 'Headless or software GL timing is not representative; use the desktop perf report for GPU time.'),
        ),
      );
      clear(body, ...cards);
    }

    draw();
    ctx.frame(() => undefined);
    return body;
  },
};
