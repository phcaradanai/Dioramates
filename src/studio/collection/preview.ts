import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Content } from '../../core/schema.ts';
import type { PreviewSpec } from './catalog.ts';
import { loadPreviewAsset, visibleBounds, type PreviewAsset, type PreviewPart } from './previewAssets.ts';
import { habitatThumbnail, mountHabitatPreview } from './habitatPreview.ts';

export interface CollectionPreview {
  show(specs: PreviewSpec[], mode?: 'normalized' | 'metric'): Promise<void>;
  thumbnail(spec: PreviewSpec): Promise<string | null>;
  dispose(): void;
}

type Mode = 'normalized' | 'metric';
interface Stage {
  renderer: THREE.WebGLRenderer;
  environment: THREE.WebGLRenderTarget;
  dispose(): void;
}
interface Pane {
  key: string;
  spec: PreviewSpec;
  details: HTMLElement;
  bounds: THREE.Box3;
  frame: THREE.Box3;
  camera: THREE.OrthographicCamera;
  center: THREE.Vector3;
  request?: AbortController;
  loaded?: Promise<void>;
  asset?: PreviewAsset;
  scene?: THREE.Scene;
  guide?: THREE.Box3Helper;
  grid?: THREE.GridHelper;
  gridSpan?: number;
  track: number;
  time: number;
  playing: boolean;
  syncTransport?: () => void;
  focus?: PreviewPart;
  unwatchGeometry?: () => void;
}

const neutral = new THREE.Color(0x272a31);
const views = {
  Front: new THREE.Vector3(0, 0, 1), Side: new THREE.Vector3(1, 0, 0), Rear: new THREE.Vector3(0, 0, -1),
  Top: new THREE.Vector3(0, 1, 0.00001), Iso: new THREE.Vector3(1, 0.92, 1),
};
const THUMBNAIL_LIMIT = 48;
const thumbnailCaches = new WeakMap<Content, Map<string, string>>();

function specKey(spec: PreviewSpec) {
  return JSON.stringify([spec.kind, spec.id, spec.variant, spec.url, spec.skin, spec.part, spec.composition, spec.cameraStudy]);
}

function createStage(canvas: HTMLCanvasElement, pixelRatio: number): Stage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.setClearColor(neutral);
  const generator = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = generator.fromScene(room, 0.04);
  room.dispose();
  generator.dispose();
  return { renderer, environment, dispose() {
    environment.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  } };
}

function sceneFor(asset: PreviewAsset, stage: Stage) {
  const scene = new THREE.Scene();
  scene.environment = stage.environment.texture;
  scene.environmentIntensity = 0.65;
  const sky = new THREE.HemisphereLight(0xffffff, 0xd6d6d6, 1.35);
  const key = new THREE.DirectionalLight(0xffffff, 2.3);
  key.position.set(3, 5, 4);
  const rim = new THREE.DirectionalLight(0xffffff, 0.65);
  rim.position.set(-4, 2, -3);
  scene.add(asset.root, sky, key, rim);
  return scene;
}

function fitCamera(camera: THREE.OrthographicCamera, center: THREE.Vector3, direction: THREE.Vector3, extent: number, width: number, height: number, unitsPerPixel: number) {
  const halfWidth = width * unitsPerPixel * 0.5, halfHeight = height * unitsPerPixel * 0.5;
  camera.left = -halfWidth;
  camera.right = halfWidth;
  camera.top = halfHeight;
  camera.bottom = -halfHeight;
  const distance = Math.max(extent * 2, 0.1);
  camera.near = distance * 0.01;
  camera.far = distance * 3;
  camera.position.copy(center).addScaledVector(direction, distance);
  camera.lookAt(center);
  camera.updateProjectionMatrix();
}

function button(text: string, run: () => void) {
  const el = document.createElement('button');
  el.type = 'button';
  el.textContent = text;
  el.addEventListener('click', run);
  return el;
}

function check(label: string, change: (on: boolean) => void) {
  const wrap = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.addEventListener('change', () => change(input.checked));
  wrap.append(input, ` ${label}`);
  return { wrap, input };
}

function select(label: string, id: string, options: { id: string; label: string }[], change: (id: string) => void) {
  const wrap = document.createElement('label');
  const input = document.createElement('select');
  for (const entry of options) input.add(new Option(entry.label, entry.id));
  input.value = id;
  input.addEventListener('change', () => change(input.value));
  wrap.append(`${label} `, input);
  return wrap;
}

function paragraph(text: string) {
  const p = document.createElement('p');
  p.className = 'muted small';
  p.textContent = text;
  return p;
}

function createModelCollectionPreview(host: HTMLElement, content: Content): CollectionPreview {
  const lifetime = new AbortController();
  const metersPerUnit = content.standards.scale.metersPerUnit;
  let disposed = false;
  let stage: Stage | undefined;
  let thumbStage: Stage | undefined;
  let controls: OrbitControls | undefined;
  let observer: ResizeObserver | undefined;
  let panes: Pane[] = [];
  let mode: Mode = 'normalized';
  let raf = 0, previous = 0;
  let width = 0, height = 0;
  let gridOn = false, wireOn = false, boundsOn = false;
  let thumbQueue = Promise.resolve();
  const pendingThumbs = new Map<string, Promise<string | null>>();
  const cache = thumbnailCaches.get(content) ?? new Map<string, string>();
  thumbnailCaches.set(content, cache);

  const viewport = document.createElement('div');
  viewport.style.cssText = 'height:clamp(260px,43vh,500px);position:relative;min-width:0;overflow:hidden;border-radius:8px';
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'Interactive collection models. Drag to orbit, right-drag or use arrow keys to pan, scroll to zoom.');
  viewport.append(canvas);
  const toolbar = document.createElement('div');
  const details = document.createElement('div');
  const units = paragraph('');
  toolbar.setAttribute('aria-label', 'Preview camera and overlays');
  toolbar.style.cssText = 'display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px;margin:0 0 8px';
  details.style.cssText = 'display:grid;grid-auto-rows:min-content;gap:6px 12px;margin-top:8px';
  const rig = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100);
  const wire = new THREE.MeshBasicMaterial({ color: 0xd9e3ec, wireframe: true, side: THREE.DoubleSide });
  const dir = new THREE.Vector3(), pan = new THREE.Vector3(), size = new THREE.Vector3();
  const thumbCamera = new THREE.OrthographicCamera();
  const thumbBox = new THREE.Box3();
  const focusBox = new THREE.Box3(), partBox = new THREE.Box3();
  const thumbCenter = new THREE.Vector3(), thumbDirection = new THREE.Vector3();
  const empty = paragraph('');
  empty.style.cssText = 'position:absolute;inset:0;display:grid;place-content:center;text-align:center;pointer-events:none;margin:0;padding:1rem';
  viewport.append(empty);

  function schedule() {
    if (!disposed && !raf) raf = requestAnimationFrame(draw);
  }

  function resetCamera(view?: THREE.Vector3) {
    if (view) rig.position.copy(view).setLength(5);
    else if (controls) rig.position.sub(controls.target).setLength(5);
    controls?.target.set(0, 0, 0);
    rig.zoom = 1;
    rig.lookAt(0, 0, 0);
    rig.updateProjectionMatrix();
    controls?.update();
    schedule();
  }

  for (const [label, view] of Object.entries(views)) toolbar.append(button(label, () => resetCamera(view)));
  toolbar.append(button('Fit', () => { for (const pane of panes) refreshBounds(pane); resetCamera(); }), button('Reset', () => resetCamera(views.Iso)));
  const boundsToggle = check('Bounds', (on) => { boundsOn = on; if (on) for (const pane of panes) refreshBounds(pane); schedule(); });
  const wireToggle = check('Wireframe', (on) => { wireOn = on; schedule(); });
  const gridToggle = check('Metre grid', (on) => { gridOn = on; schedule(); });
  toolbar.append(wireToggle.wrap, boundsToggle.wrap, gridToggle.wrap);

  function syncMessage() {
    const rendered = panes.some((pane) => pane.asset);
    const loading = panes.some((pane) => pane.request);
    viewport.hidden = !rendered && !loading;
    toolbar.hidden = !rendered;
    // Inline flex would otherwise override the browser's [hidden] style.
    toolbar.style.display = rendered ? 'flex' : 'none';
    units.hidden = !rendered;
    empty.hidden = rendered || !loading;
    empty.style.display = empty.hidden ? 'none' : 'grid';
    empty.textContent = 'Loading preview…';
  }

  function ensureStage() {
    if (stage) return stage;
    stage = createStage(canvas, Math.min(devicePixelRatio, 2));
    controls = new OrbitControls(rig, canvas);
    controls.enableDamping = false;
    controls.minZoom = 0.07;
    controls.maxZoom = 50;
    controls.addEventListener('change', schedule);
    controls.listenToKeyEvents(canvas);
    observer = new ResizeObserver(schedule);
    observer.observe(viewport);
    resetCamera(views.Iso);
    return stage;
  }

  function measurePart(part: PreviewPart, out: THREE.Box3) {
    out.makeEmpty();
    for (const object of part.objects) {
      visibleBounds(object, partBox);
      out.union(partBox);
    }
  }

  function refreshBounds(pane: Pane) {
    if (!pane.asset) return;
    pane.asset.bounds(pane.bounds);
    pane.frame.copy(pane.bounds);
    if (pane.focus) {
      measurePart(pane.focus, pane.frame);
      if (pane.frame.isEmpty()) pane.frame.copy(pane.bounds);
    }
    pane.frame.getCenter(pane.center);
    const dimensions = pane.details.querySelector('.collection-preview-dimensions');
    if (dimensions && !pane.bounds.isEmpty()) {
      pane.bounds.getSize(size);
      dimensions.textContent = `${[size.x, size.y, size.z].map((span) => (span * metersPerUnit).toFixed(2)).join(' × ')} m (W × H × D at fit pose)`;
    }
  }

  function draw(now: number) {
    raf = 0;
    if (!stage || !controls || disposed || viewport.hidden) { previous = 0; return; }
    const dt = previous ? Math.min((now - previous) / 1000, 0.05) : 0;
    let playing = false;
    for (const pane of panes) {
      const track = pane.asset?.tracks?.[pane.track];
      if (!pane.playing || !track) continue;
      pane.time += dt;
      if (pane.time >= track.duration) {
        if (track.loop && track.duration > 0) pane.time %= track.duration;
        else { pane.time = track.duration; pane.playing = false; pane.syncTransport?.(); }
      }
      track.sample(pane.time);
      if (!pane.playing) refreshBounds(pane);
      playing ||= pane.playing;
    }
    previous = playing ? now : 0;
    if (playing) schedule();
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w < 6 || h < 6) return;
    const renderer = stage.renderer;
    if (width !== w || height !== h) {
      width = w; height = h;
      renderer.setSize(w, h, false);
    }
    const cols = panes.length === 1 ? 1 : 2, rows = panes.length > 2 ? 2 : 1;
    const paneW = Math.floor(w / cols), paneH = Math.floor(h / rows);
    const fitPixels = Math.max(1, Math.min(paneW, paneH) - 2);
    let sharedExtent = 0.01;
    for (const pane of panes) if (!pane.frame.isEmpty()) sharedExtent = Math.max(sharedExtent, pane.frame.getSize(size).length());
    const metresAtZoom = sharedExtent * 1.12 / fitPixels / rig.zoom * metersPerUnit;
    const legend = mode === 'metric'
      ? `Metric comparison · ${(metresAtZoom * 100).toPrecision(3)} m per 100 screen px in every pane`
      : 'Normalized framing · fits each model separately; apparent sizes are not comparable';
    if (units.textContent !== legend) units.textContent = legend;
    dir.subVectors(rig.position, controls.target).normalize();
    renderer.setScissorTest(false);
    renderer.clear();
    renderer.setScissorTest(true);
    for (let index = 0; index < panes.length; index++) {
      const pane = panes[index];
      if (!pane.scene || pane.frame.isEmpty()) continue;
      const extent = Math.max(0.01, pane.frame.getSize(size).length());
      const scale = (mode === 'metric' ? sharedExtent : extent) * 1.12 / fitPixels;
      pan.copy(controls.target).multiplyScalar(scale * h * 0.5).add(pane.center);
      // Use measured subject extent for clipping even when zooming into a focused part.
      const depth = Math.max(extent, pane.bounds.getSize(size).length());
      fitCamera(pane.camera, pan, dir, depth, paneW - 2, paneH - 2, scale / rig.zoom);
      pane.scene.overrideMaterial = wireOn ? wire : null;
      if (boundsOn && !pane.guide) {
        pane.guide = new THREE.Box3Helper(pane.bounds, 0xf3c364);
        (pane.guide.material as THREE.Material).allowOverride = false;
        pane.scene.add(pane.guide);
      }
      if (pane.guide) pane.guide.visible = boundsOn;
      if (gridOn) {
        const span = Math.min(100, Math.max(2, Math.ceil(extent * metersPerUnit) + 2));
        if (pane.gridSpan !== span) {
          pane.grid?.removeFromParent();
          pane.grid?.dispose();
          pane.grid = new THREE.GridHelper(span / metersPerUnit, span, 0x8b939b, 0x535a62);
          (pane.grid.material as THREE.Material).allowOverride = false;
          pane.gridSpan = span;
          pane.scene.add(pane.grid);
        }
        pane.grid!.position.set(Math.round(pane.center.x * metersPerUnit) / metersPerUnit, Math.min(0, pane.bounds.min.y) - 0.005, Math.round(pane.center.z * metersPerUnit) / metersPerUnit);
      }
      if (pane.grid) pane.grid.visible = gridOn;
      const x = (index % cols) * paneW + 1, y = (rows - 1 - Math.floor(index / cols)) * paneH + 1;
      renderer.setViewport(x, y, paneW - 2, paneH - 2);
      renderer.setScissor(x, y, paneW - 2, paneH - 2);
      renderer.render(pane.scene, pane.camera);
    }
    renderer.setScissorTest(false);
  }

  function clearAsset(pane: Pane) {
    pane.unwatchGeometry?.();
    pane.unwatchGeometry = undefined;
    pane.asset?.root.removeFromParent();
    pane.asset?.dispose();
    pane.guide?.dispose();
    pane.grid?.dispose();
    pane.asset = pane.scene = pane.guide = pane.grid = pane.gridSpan = pane.focus = pane.syncTransport = undefined;
    pane.bounds.makeEmpty();
    pane.frame.makeEmpty();
    pane.playing = false;
  }

  function renderDetails(pane: Pane, asset: PreviewAsset) {
    const name = document.createElement('strong');
    name.textContent = asset.label;
    const status = paragraph('');
    status.classList.add('collection-preview-dimensions');
    pane.details.replaceChildren(name, status);
    if (asset.note) pane.details.append(paragraph(asset.note));
    const options = document.createElement('div');
    options.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px';
    pane.details.append(options);
    if (asset.variants && asset.variants.length > 1) options.append(select('Variant', asset.variant ?? '', asset.variants, (variant) => {
      pane.spec = { ...pane.spec, variant };
      pane.loaded = loadPane(pane, true);
    }));
    const parts = asset.parts;
    if (parts?.length) options.append(select('Focus part', pane.focus?.id ?? '', [{ id: '', label: 'All parts' }, ...parts], (id) => {
      pane.focus = parts.find((part) => part.id === id);
      pane.spec = { ...pane.spec, part: pane.focus?.id };
      refreshBounds(pane);
      resetCamera(pane.focus?.view && views[pane.focus.view]);
    }));
    const board = asset.habitat;
    if (board) {
      let tile = '';
      const facts = paragraph('');
      const update = () => {
        board.setView(tile, exploded.input.checked);
        facts.textContent = board.tiles.find((entry) => entry.id === tile)?.facts ?? '';
        facts.hidden = !facts.textContent;
        refreshBounds(pane);
        resetCamera();
      };
      const exploded = check('Exploded', update);
      const tileOptions = board.tiles.map(({ id, label }) => ({ id, label: `${id} — ${label}` }));
      options.append(exploded.wrap, select('Inspect tile', '', [{ id: '', label: 'Whole board' }, ...tileOptions], (value) => {
        tile = value;
        exploded.input.disabled = Boolean(tile);
        update();
      }));
      facts.hidden = true;
      pane.details.append(facts);
    }
    const tracks = asset.tracks;
    if (tracks?.length) {
      const play = button('Play', () => {
        const track = tracks[pane.track];
        if (pane.time >= track.duration) { pane.time = 0; track.sample(0); }
        pane.playing = !pane.playing;
        if (!pane.playing) refreshBounds(pane);
        pane.syncTransport?.();
        schedule();
      });
      pane.syncTransport = () => { play.textContent = pane.playing ? 'Pause' : 'Play'; };
      const restart = button('Restart', () => {
        pane.time = 0;
        tracks[pane.track].sample(0);
        refreshBounds(pane);
        schedule();
      });
      options.append(select('Clip', String(pane.track), tracks.map((track, index) => ({ id: String(index), label: track.label })), (index) => {
        pane.track = Number(index);
        pane.time = 0;
        tracks[pane.track].sample(0);
        refreshBounds(pane);
        schedule();
      }), play, restart);
      pane.syncTransport();
    }
  }

  async function loadPane(pane: Pane, confirmed: boolean) {
    pane.request?.abort();
    clearAsset(pane);
    const spec = pane.spec;
    if (spec.kind === 'model' && spec.url && !confirmed) {
      const source = /\/assets\/models_mesh\/trees\//.test(spec.url);
      const size = source && spec.sourceBytes !== undefined ? ` (${(spec.sourceBytes / (1024 * 1024)).toFixed(1)} MiB)` : '';
      pane.details.replaceChildren(paragraph(source ? `${spec.id} · original model${size}. Loading downloads the full source file.` : `${spec.id} · glTF file. This preview is loaded on request.`),
        button(source ? 'Load original model' : 'Load model preview', () => { pane.loaded = loadPane(pane, true); }));
      syncMessage();
      return;
    }
    const request = new AbortController();
    pane.request = request;
    pane.details.replaceChildren(paragraph(`Loading ${spec.id}…`));
    syncMessage();
    try {
      const asset = await loadPreviewAsset(content, spec, false, request.signal);
      if (disposed || request.signal.aborted) { asset?.dispose(); return; }
      if (!asset) {
        pane.details.replaceChildren(paragraph(`${spec.id} · No registered renderable preview is available.`));
        return;
      }
      pane.asset = asset;
      pane.scene = sceneFor(asset, ensureStage());
      pane.track = asset.initialTrack ?? 0;
      pane.time = 0;
      pane.playing = Boolean(asset.autoPlay && asset.tracks?.length);
      asset.tracks?.[pane.track]?.sample(0);
      pane.focus = asset.parts?.find((part) => part.id === spec.part);
      if (panes.length === 1 && pane.focus?.view) resetCamera(views[pane.focus.view]);
      renderDetails(pane, asset);
      refreshBounds(pane);
      pane.unwatchGeometry = asset.watchGeometry?.(() => queueMicrotask(() => {
        if (pane.asset !== asset) return;
        refreshBounds(pane);
        schedule();
      }));
      if (pane.bounds.isEmpty()) {
        clearAsset(pane);
        pane.details.replaceChildren(paragraph(`${spec.id} · No visible render geometry was found in the default scene.`));
      }
    } catch (error) {
      if (!request.signal.aborted && !disposed) {
        clearAsset(pane);
        pane.details.replaceChildren(paragraph(`${spec.id} · Preview unavailable: ${error instanceof Error ? error.message : String(error)}`));
      }
    } finally {
      if (pane.request === request) {
        pane.request = undefined;
        if (!disposed) { syncMessage(); schedule(); }
      }
    }
  }

  return {
    async show(specs, framing = 'normalized') {
      if (disposed) return;
      mode = framing;
      const stale = panes.slice();
      panes = specs.slice(0, 4).map((spec) => {
        const key = specKey(spec);
        const index = stale.findIndex((pane) => pane.key === key);
        return index < 0
          ? { key, spec, details: document.createElement('section'), camera: new THREE.OrthographicCamera(), center: new THREE.Vector3(), bounds: new THREE.Box3(), frame: new THREE.Box3(), track: 0, time: 0, playing: false }
          : stale.splice(index, 1)[0];
      });
      for (const pane of stale) { pane.request?.abort(); clearAsset(pane); }
      details.replaceChildren(...panes.map((pane) => pane.details));
      details.style.gridTemplateColumns = panes.length > 1 ? 'repeat(2,minmax(0,1fr))' : 'minmax(0,1fr)';
      if (viewport.parentNode !== host) host.replaceChildren(toolbar, viewport, units, details);
      syncMessage();
      if (panes.every((pane) => !pane.asset)) resetCamera();
      else schedule();
      await Promise.all(panes.map((pane) => pane.loaded ??= loadPane(pane, false)));
    },
    thumbnail(spec) {
      if (disposed) return Promise.resolve(null);
      const key = specKey(spec);
      const value = cache.get(key);
      if (value !== undefined) {
        cache.delete(key);
        cache.set(key, value);
        return Promise.resolve(value);
      }
      const pending = pendingThumbs.get(key);
      if (pending) return pending;
      const job = thumbQueue.then(async () => {
        if (disposed) return null;
        let asset: PreviewAsset | null = null;
        try {
          asset = await loadPreviewAsset(content, spec, true, lifetime.signal);
          if (!asset || disposed) return null;
          const clip = asset.tracks?.[asset.initialTrack ?? 0];
          clip?.sample(Math.min(0.35, clip.duration * 0.3));
          asset.bounds(thumbBox);
          if (thumbBox.isEmpty()) return null;
          const depth = Math.max(0.01, thumbBox.getSize(size).length());
          const focus = asset.parts?.find((part) => part.id === spec.part);
          let framing = thumbBox;
          if (focus) {
            measurePart(focus, focusBox);
            if (!focusBox.isEmpty()) framing = focusBox;
          }
          const extent = Math.max(0.01, framing.getSize(size).length());
          const resolution = 160;
          if (!thumbStage) {
            thumbStage = createStage(document.createElement('canvas'), 1);
            thumbStage.renderer.setSize(resolution, resolution, false);
          }
          thumbDirection.copy(views[focus?.view ?? 'Iso']).normalize();
          fitCamera(thumbCamera, framing.getCenter(thumbCenter), thumbDirection, depth, resolution, resolution, extent * 1.08 / resolution);
          const scene = sceneFor(asset, thumbStage);
          thumbStage.renderer.render(scene, thumbCamera);
          return thumbStage.renderer.domElement.toDataURL('image/png');
        } catch {
          return null;
        } finally {
          asset?.dispose();
        }
      }).then((image) => {
        pendingThumbs.delete(key);
        if (!disposed && image !== null) {
          cache.set(key, image);
          if (cache.size > THUMBNAIL_LIMIT) cache.delete(cache.keys().next().value!);
        }
        return image;
      });
      pendingThumbs.set(key, job);
      thumbQueue = job.then(() => undefined);
      return job;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      lifetime.abort();
      if (raf) cancelAnimationFrame(raf);
      observer?.disconnect();
      controls?.dispose();
      for (const pane of panes) { pane.request?.abort(); clearAsset(pane); }
      panes = [];
      stage?.dispose();
      thumbStage?.dispose();
      wire.dispose();
      if (viewport.parentNode === host) host.replaceChildren();
    },
  };
}

/** Scene cards use PocketWorld. Object and creature cards retain the shared model inspector. */
export function createCollectionPreview(host: HTMLElement, content: Content): CollectionPreview {
  const lifetime = new AbortController();
  let view = new AbortController();
  let model: CollectionPreview | undefined;
  let children: CollectionPreview[] = [];
  let cleanups: (() => void)[] = [];
  let queue = Promise.resolve();
  const thumbnails = new Map<string, Promise<string | null>>();
  function clearViews() {
    view.abort();
    for (const cleanup of cleanups) cleanup();
    for (const child of children) child.dispose();
    cleanups = []; children = [];
    model?.dispose(); model = undefined;
    host.replaceChildren();
    view = new AbortController();
  }
  return {
    async show(specs, mode) {
      if (lifetime.signal.aborted) return;
      clearViews();
      if (!specs.some((spec) => spec.kind === 'habitat')) {
        model = createModelCollectionPreview(host, content);
        await model.show(specs, mode);
        return;
      }
      const grid = document.createElement('div');
      grid.style.cssText = 'display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr))';
      host.append(grid);
      for (const spec of specs.slice(0, 4)) {
        const cell = document.createElement('section');
        grid.append(cell);
        if (spec.kind === 'habitat') cleanups.push(mountHabitatPreview(cell, content, spec, view.signal));
        else {
          const child = createModelCollectionPreview(cell, content);
          children.push(child);
          await child.show([spec], mode);
        }
      }
    },
    thumbnail(spec) {
      if (lifetime.signal.aborted) return Promise.resolve(null);
      if (spec.kind !== 'habitat') {
        model ??= createModelCollectionPreview(document.createElement('div'), content);
        return model.thumbnail(spec);
      }
      const key = specKey(spec);
      let result = thumbnails.get(key);
      if (!result) {
        result = queue.then(() => habitatThumbnail(content, spec, lifetime.signal)).catch(() => null);
        thumbnails.set(key, result);
        queue = result.then(() => undefined);
      }
      return result;
    },
    dispose() {
      if (lifetime.signal.aborted) return;
      lifetime.abort();
      clearViews();
      thumbnails.clear();
    },
  };
}
