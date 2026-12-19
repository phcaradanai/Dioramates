import { HABITAT_SCENES, parseSection } from '../../core/content.ts';
import { sceneForPreview, type HabitatScenes } from '../../core/habitatRegistry.ts';
import type { Content, SceneT } from '../../core/schema.ts';
import { preloadPropModels } from '../../render/propModels.ts';
import { preloadFamilyModels } from '../../render/familyRig.ts';
import { initPhysics } from '../../world/characterPhysics.ts';
import { PocketWorld } from '../../world/world.ts';
import type { PreviewSpec } from './catalog.ts';
import { CAMERA_PROOF_HOUR, loadCameraProofFrame } from './cameraProof.ts';

async function loadScene(content: Content, id: string): Promise<SceneT> {
  if (content.scene.meta.id === id) return content.scene;
  const entry = (HABITAT_SCENES as Record<string, { file: string }>)[id];
  if (!entry) throw new Error('Unknown habitat scene: ' + id);
  const response = await fetch('/content/' + entry.file, { cache: 'no-store' });
  if (!response.ok) throw new Error('Scene unavailable: ' + id);
  const result = parseSection('scene', await response.json());
  if (!result.ok || result.value.meta.id !== id) throw new Error('Invalid scene: ' + id);
  return result.value;
}

/** Uses the same world, asset loaders, lighting and camera as the desktop. No save is written. */
export async function createHabitatWorld(content: Content, spec: PreviewSpec, canvas: HTMLCanvasElement, signal: AbortSignal) {
  const [source, frame] = await Promise.all([
    loadScene(content, spec.id),
    spec.cameraStudy ? loadCameraProofFrame(spec.id, signal) : Promise.resolve(undefined),
  ]);
  const scenes: HabitatScenes = { [spec.id]: source };
  const scene = sceneForPreview(scenes, spec.id, spec.composition)!;
  const previewContent = { ...content, scene };
  await Promise.all([initPhysics(), preloadPropModels(previewContent), preloadFamilyModels(previewContent)]);
  signal.throwIfAborted();
  const world = new PocketWorld({ canvas, content: previewContent, mode: 'desktop', transparent: true,
    tier: 'medium', devCreatureRoster: scene.creatures });
  world.clock.paused = true;
  world.setWeatherPreview('clear', 0);
  const dispose = () => { world.dispose(); world.renderer.forceContextLoss(); };
  return { world, dispose, frame };
}

export async function habitatThumbnail(content: Content, spec: PreviewSpec, signal: AbortSignal): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 220;
  const preview = await createHabitatWorld(content, spec, canvas, signal);
  try {
    preview.world.resize(320, 220);
    preview.world.worldCamera.focusWorld(true);
    for (let i = 0; i < 3; i++) preview.world.update(1 / 60);
    return preview.world.capture();
  } finally { preview.dispose(); }
}

export function mountHabitatPreview(host: HTMLElement, content: Content, spec: PreviewSpec, signal: AbortSignal): () => void {
  const canvas = document.createElement('canvas');
  canvas.className = 'cl-habitat-canvas';
  canvas.style.cssText = 'width:100%;height:clamp(260px,43vh,500px);display:block;touch-action:none;background:#272a31';
  if (spec.cameraStudy) {
    canvas.style.height = 'auto';
    canvas.style.aspectRatio = `${content.desktop.window.width} / ${content.desktop.window.height}`;
  }
  canvas.setAttribute('aria-label', spec.cameraStudy ? 'Locked gameplay camera comparison' : 'Playable habitat preview. Drag to pan and scroll to zoom.');
  canvas.tabIndex = 0;
  const message = document.createElement('p');
  message.textContent = 'Loading playable scene…';
  host.append(canvas, message);
  let disposed = false, raf = 0, last = 0;
  let release: (() => void) | undefined;
  let observer: ResizeObserver | undefined;
  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    if (raf) cancelAnimationFrame(raf);
    observer?.disconnect();
    release?.();
    canvas.remove();
    message.remove();
  };
  signal.addEventListener('abort', cleanup, { once: true });
  void createHabitatWorld(content, spec, canvas, signal).then((preview) => {
    if (disposed || signal.aborted) { preview.dispose(); return; }
    release = preview.dispose;
    const { world } = preview;
    if (spec.cameraStudy) world.clock.hour = CAMERA_PROOF_HOUR;
    const resize = () => spec.cameraStudy
      ? world.resize(content.desktop.window.width, content.desktop.window.height)
      : world.resize(Math.max(1, canvas.clientWidth), Math.max(1, canvas.clientHeight));
    observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    world.worldCamera.focusWorld(true);
    if (preview.frame) {
      const camera = world.worldCamera;
      camera.target.set(...preview.frame.target);
      camera.desiredTarget.set(...preview.frame.target);
      camera.viewHeight = camera.desiredViewHeight = preview.frame.viewHeight;
      camera.step(0);
    }
    let pointer: { x: number; y: number } | undefined;
    canvas.addEventListener('pointerdown', (event) => { if (spec.cameraStudy) return; pointer = { x: event.clientX, y: event.clientY }; canvas.setPointerCapture(event.pointerId); });
    canvas.addEventListener('pointermove', (event) => {
      if (!pointer) return;
      world.worldCamera.panByPixels(event.clientX - pointer.x, event.clientY - pointer.y);
      pointer = { x: event.clientX, y: event.clientY };
    });
    canvas.addEventListener('pointerup', () => { pointer = undefined; });
    canvas.addEventListener('pointercancel', () => { pointer = undefined; });
    canvas.addEventListener('wheel', (event) => {
      if (spec.cameraStudy) return;
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      world.worldCamera.zoomBy(Math.exp(Math.max(-400, Math.min(400, event.deltaY)) * 0.0012),
        (event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
    }, { passive: false });
    message.textContent = spec.cameraStudy ? 'Locked gameplay camera · clear weather · 15:00' : 'Desktop runtime · clear weather · authored roster';
    const frame = (now: number) => {
      if (disposed) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      world.update(dt);
      world.render();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  }).catch((error: unknown) => {
    if (!disposed) { canvas.remove(); message.textContent = 'Scene preview unavailable: ' + String(error); }
  });
  return cleanup;
}
