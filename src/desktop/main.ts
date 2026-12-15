/**
 * Desktop living-world page (Bible 09). Runs in the Electron corner window (pb://app/desktop.html) and
 * also in a normal browser (http://localhost:5173/desktop.html) for development and review.
 * Same PocketWorld as the Studio; this file only adds the desktop policy: frame limiting, adaptive
 * quality, smart click-through hit testing, gentle input, the dewdrop HUD and live content reload.
 */
import { fetchContent, SECTION_KEYS } from '../core/content.ts';
import type { Content, SectionKey } from '../core/schema.ts';
import type { SaveState } from '../core/economy.ts';
import { clamp } from '../core/rng.ts';
import { variantRarity } from '../core/families.ts';
import { PocketWorld, type Framing } from '../world/world.ts';
import type { CreatureAgent } from '../world/agent.ts';
import { initPhysics } from '../world/characterPhysics.ts';
import { preloadPropModels } from '../render/propModels.ts';
import { mountPlayerUi, playerApiFor } from './player/index.ts';

type Phase = 'active' | 'idle' | 'background';
type WeatherScenario = 'clear' | 'rain' | 'autumn' | 'snow';
interface Channel { requested: string; active: 'working' | 'approved'; fallback: boolean }
interface Settings { framing?: Framing; zoom?: number; cameraRev?: number; quality?: string; backdrop?: string; clock?: 'accelerated' | 'local'; scene?: string; [k: string]: unknown }
interface Init { settings: Settings; save: SaveState | null; channel: Channel; selftest: number; platform: string; version: string }
interface DesktopApi {
  init(): Promise<Init>;
  setHit(hit: boolean): void;
  moveBy(dx: number, dy: number): void;
  resizeBy(factor: number): void;
  saveSettings(patch: Settings): void;
  writeSave(state: SaveState): void;
  reportStats(stats: Record<string, unknown>): void;
  reportApplied(d: { changed: string[]; ms: number }): void;
  openMenu(): void;
  onContentChanged(cb: (d: { files: string[]; channel: Channel }) => void): () => void;
  onSettings(cb: (s: Settings) => void): () => void;
  onSelftest(cb: (d: { tier: string; phase: Phase; weather?: WeatherScenario; framing?: Framing; hour?: number; yaw?: number }) => void): () => void;
}

const api = (window as unknown as { pbDesktop?: DesktopApi }).pbDesktop;
const canvas = document.getElementById('world') as HTMLCanvasElement;
const hud = document.getElementById('hud')!;
hud.innerHTML = `
  <div class="pill" id="points"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5C6 4.4 3.6 6.9 3.6 9.8a4.4 4.4 0 0 0 8.8 0C12.4 6.9 10 4.4 8 1.5z"/></svg><b>0</b><small></small></div>
  <div class="toast" id="toast"></div>
  <div class="badge" id="badge"></div>`;
const $points = hud.querySelector('#points b') as HTMLElement;
const $rate = hud.querySelector('#points small') as HTMLElement;
const $pill = hud.querySelector('#points') as HTMLElement;
const $toast = hud.querySelector('#toast') as HTMLElement;
const $badge = hud.querySelector('#badge') as HTMLElement;

const local = <T,>(key: string, fallback: T): T => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '') as T;
  } catch {
    return fallback;
  }
};
const params = new URLSearchParams(location.search);
const init: Init = api
  ? await api.init()
  : {
      settings: local<Settings>('pb.desktop.settings', {}),
      save: local<SaveState | null>('pb.desktop.save', null),
      channel: { requested: params.get('channel') ?? 'working', active: params.get('channel') === 'approved' ? 'approved' : 'working', fallback: false },
      selftest: 0,
      platform: 'web',
      version: 'dev',
    };
let settings: Settings = init.settings ?? {};
let channel = init.channel;
const contentBase = () => (location.protocol === 'pb:' ? 'pb://app/content/' : channel.active === 'approved' ? '/approved/' : '/content/');

const activeSceneId = () => params.get('scene') ?? (typeof settings.scene === 'string' ? settings.scene : undefined);
const first = await fetchContent(contentBase(), undefined, activeSceneId());
if (!first.content) {
  $badge.textContent = 'Content invalid: ' + first.issues.map((i) => `${i.section}: ${i.message}`).join(' · ');
  $badge.classList.add('show', 'error');
  throw new Error('content invalid');
}
let content: Content = first.content;
let lastRaw = first.raw;
await Promise.all([initPhysics(), preloadPropModels(content)]);

const devRoster = import.meta.env.DEV && !api && (params.get('families') === 'seven' || params.get('stress') === '12')
  ? (() => {
      const species = Object.keys(content.families.families);
      const count = params.get('stress') === '12' ? 12 : species.length;
      const spawnTile = content.scene.tiles[0]?.id ?? '';
      return Array.from({ length: count }, (_, i) => {
        const id = `dev-family-${i + 1}`;
        const family = species[i % species.length];
        return { id, species: family, variant: content.creature.defaultVariant, name: content.families.families[family].label, spawnTile };
      });
    })()
  : undefined;
const world = new PocketWorld({ canvas, content, mode: 'desktop', transparent: true, tier: 'medium', save: init.save ?? undefined, devCreatureRoster: devRoster });
if (devRoster) console.info(`[pb] development roster: ${devRoster.length} families (${params.get('stress') === '12' ? '12-creature stress' : 'seven-family'})`);
(window as unknown as Record<string, unknown>).pb = { world };

// An unreadable save never blocks play: the world started fresh, keep a copy of what could not be parsed.
if (world.saveCorrupt) {
  const raw = api ? JSON.stringify(init.save) : localStorage.getItem('pb.desktop.save');
  if (raw) localStorage.setItem(`pb.desktop.save.corrupt-${Date.now()}`, raw);
  toast('Your save could not be read. A copy was kept and a fresh start was made.', 8);
}

// ───────────────────────────────────────────── settings
const TIER_ORDER = ['eco', 'low', 'medium', 'high'];
let autoQuality = true;
let forcedPhase: Phase | null = null;

function applySettings(): void {
  const d = content.desktop;
  // The in-game quality setting (player save) wins over the shell profile default.
  const pq = world.ledger.state.settings?.quality;
  const playerQuality = pq ? ({ eco: 'eco', balanced: 'medium', high: 'high' } as const)[pq] : null;
  // A saved camera from an older framing default is reset once; later choices carry the revision.
  const mine = settings.cameraRev === d.camera.revision;
  world.rig.framing = (mine ? settings.framing : undefined) ?? d.camera.framing;
  world.rig.zoom = clamp((mine ? settings.zoom : undefined) ?? d.camera.zoom, d.camera.zoomRange[0], d.camera.zoomRange[1]);
  if (!mine) saveSettings({ cameraRev: d.camera.revision, framing: world.rig.framing, zoom: +world.rig.zoom.toFixed(3) });
  const q = playerQuality ?? settings.quality ?? d.quality.default;
  autoQuality = q === 'auto' || !d.quality.tiers[q];
  if (!autoQuality && world.tierId !== q) world.setQuality(q);
  const backdrop = settings.backdrop ?? 'transparent';
  if (world.backdropKey !== backdrop) world.setBackdrop(backdrop);
  world.clock.mode = settings.clock === 'local' ? 'local' : content.environment.clock.mode;
  updateBadge();
}

function updateBadge(): void {
  const unapproved = channel.active !== 'approved';
  $badge.textContent = channel.fallback ? 'approved set incomplete · showing working content' : unapproved ? 'candidate preview · not yet approved' : '';
  $badge.classList.toggle('show', !!$badge.textContent);
}

function saveSettings(patch: Settings): void {
  settings = { ...settings, ...patch };
  if (api) api.saveSettings(patch);
  else localStorage.setItem('pb.desktop.settings', JSON.stringify(settings));
}

applySettings();
world.resize(innerWidth, innerHeight);
world.snapCamera();
world.prewarm(); // every shader the day and night need, compiled now rather than at the first dusk
addEventListener('resize', () => world.resize(innerWidth, innerHeight));

// ───────────────────────────────────────────── points, save, offline accrual
function rateNow(): number {
  return world.ledger.rate || world.agents.reduce((s, a) => s + world.ledger.rateOf({ basePerMinute: content.creature.economy.basePointsPerMinute, rarity: variantRarity(content, a.species, a.variant), joy: a.brain.needs.joy, sleeping: false }), 0);
}

let hudUntil = 0;
function showHud(seconds = content.desktop.hud.fadeAfterSeconds): void {
  hudUntil = performance.now() + seconds * 1000;
}
function toast(text: string, seconds = 5): void {
  $toast.textContent = text;
  $toast.classList.add('show');
  clearTimeout((toast as unknown as { t?: number }).t);
  (toast as unknown as { t?: number }).t = window.setTimeout(() => $toast.classList.remove('show'), seconds * 1000);
}
function catchUp(): void {
  const off = world.ledger.offline(Date.now(), rateNow());
  if (off.minutes > 1 && off.points > 0) {
    world.ledger.grant(off.points);
    world.player.noteOffline(off.points, Math.round(off.minutes * 60));
    toast(`Welcome back! +${off.points} dew while you were away`, 7);
    showHud(8);
  }
  world.ledger.state.lastSeen = Date.now();
}
catchUp();
mountPlayerUi(world, playerApiFor(world));

function persist(): void {
  const s = world.ledger.state;
  s.surface = world.surface.snapshot();
  if (api) api.writeSave(s);
  else localStorage.setItem('pb.desktop.save', JSON.stringify(s));
}
setInterval(persist, 20000);
addEventListener('beforeunload', persist);
world.on('points', () => showHud());

// Player-driven progress (bought/hatched/placed/renamed/…) persists at once; point ticks ride the interval.
// Click-through / always-on-top are shell window flags, so their changes are forwarded to the shell settings.
let shellFlags = { clickThrough: world.player.view().settings.clickThrough, alwaysOnTop: world.player.view().settings.alwaysOnTop };
world.player.on((e) => {
  if (e.type !== 'points') persist();
  if (e.type === 'changed') {
    const s = world.player.view().settings;
    if (s.clickThrough !== shellFlags.clickThrough || s.alwaysOnTop !== shellFlags.alwaysOnTop) {
      shellFlags = { clickThrough: s.clickThrough, alwaysOnTop: s.alwaysOnTop };
      saveSettings({ clickThrough: s.clickThrough ? 'smart' : 'never', alwaysOnTop: s.alwaysOnTop });
    }
  }
});

// ───────────────────────────────────────────── live content reload (Studio saves → here)
let reloading: Promise<void> | null = null;
async function reloadContent(): Promise<void> {
  const res = await fetchContent(contentBase(), undefined, activeSceneId());
  if (!res.content) {
    console.warn('[pb] content invalid, keeping last good', res.issues);
    toast('Content has errors: keeping the last good version', 6);
    return;
  }
  const changed = SECTION_KEYS.filter((k) => JSON.stringify(res.raw[k]) !== JSON.stringify(lastRaw[k])) as SectionKey[];
  if (!changed.length) return;
  const t0 = performance.now();
  if (changed.includes('objects') || changed.includes('scene')) {
    try {
      await preloadPropModels(res.content, world.propFactory.representation);
    } catch (error) {
      console.warn('[pb] prop model could not load, keeping last good', error);
      toast('A prop model could not load: keeping the last good version', 6);
      return;
    }
  }
  content = res.content;
  lastRaw = res.raw;
  world.setContent(content, changed);
  applySettings();
  const ms = +(performance.now() - t0).toFixed(1);
  console.info(`[pb] content updated: ${changed.join(', ')} (${ms} ms)`);
  api?.reportApplied({ changed, ms });
}
function queueReload(): void {
  reloading = (reloading ?? Promise.resolve()).then(reloadContent).catch((e) => console.error(e)).finally(() => (reloading = null));
}
api?.onContentChanged((d) => {
  channel = d.channel;
  queueReload();
});
import.meta.hot?.on('pb:content-changed', (d: { channel: string }) => {
  if (d.channel === channel.active) queueReload();
});
api?.onSettings((s) => {
  const prevScene = settings.scene;
  settings = s;
  applySettings();
  if (s.scene !== prevScene) queueReload();
});

// ───────────────────────────────────────────── input: smart hit test, poke, pet, call, drag, zoom
let lastInteraction = performance.now();
let hit = false;
let hoverAgent: CreatureAgent | null = null;
let lastPick = 0;
let drag: { sx: number; sy: number; lx: number; ly: number; moved: boolean; id: number } | null = null;
const ndc = (e: PointerEvent | MouseEvent) => [(e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1] as const;

function setHit(v: boolean): void {
  if (v === hit) return;
  hit = v;
  api?.setHit(v);
  canvas.style.cursor = v ? (hoverAgent ? 'pointer' : 'grab') : 'default';
}

canvas.addEventListener('pointermove', (e) => {
  if (drag) {
    const dx = e.screenX - drag.lx, dy = e.screenY - drag.ly;
    drag.lx = e.screenX;
    drag.ly = e.screenY;
    if (!drag.moved && Math.hypot(e.screenX - drag.sx, e.screenY - drag.sy) > 5) drag.moved = true;
    if (drag.moved) {
      if (api) api.moveBy(dx, dy);
      else world.rig.yaw -= dx * 0.4; // browser preview: drag orbits instead of moving a window
      canvas.style.cursor = 'grabbing';
    }
    lastInteraction = performance.now();
    return;
  }
  const now = performance.now();
  if (now - lastPick < 33) return;
  lastPick = now;
  const [x, y] = ndc(e);
  const p = world.pick(x, y);
  hoverAgent = p.kind === 'creature' ? p.agent : null;
  setHit(p.kind !== 'none' || world.backdropKey !== 'transparent');
  canvas.style.cursor = hit ? (hoverAgent ? 'pointer' : 'grab') : 'default';
  if (hit) {
    lastInteraction = now;
    showHud(2);
  }
});
canvas.addEventListener('pointerleave', () => {
  if (drag) return;
  hoverAgent = null;
  setHit(false);
});
canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  // a fresh pick on the press: the creature may have walked under a cursor that has not moved since the last hover test
  const [x, y] = ndc(e);
  const p = world.pick(x, y);
  hoverAgent = p.kind === 'creature' ? p.agent : null;
  setHit(p.kind !== 'none' || world.backdropKey !== 'transparent');
  if (!hit) return;
  drag = { sx: e.screenX, sy: e.screenY, lx: e.screenX, ly: e.screenY, moved: false, id: e.pointerId };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointercancel', () => {
  // the OS took the pointer mid-gesture (alt-tab, touch hand-off): drop the drag, never dispatch a click from it
  drag = null;
});
canvas.addEventListener('pointerup', (e) => {
  const d = drag;
  drag = null;
  if (!d) return;
  if (canvas.hasPointerCapture(d.id)) canvas.releasePointerCapture(d.id);
  lastInteraction = performance.now();
  if (d.moved) return;
  const [x, y] = ndc(e);
  const p = world.pick(x, y);
  if (p.kind === 'creature') world.poke(p.agent);
  else if (p.kind === 'prop') {
    world.touchProp(p.prop, 1);
    world.call(p.point);
  } else if (p.kind === 'tile') world.call(p.point);
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  lastInteraction = performance.now();
  if (e.ctrlKey && api) {
    api.resizeBy(e.deltaY < 0 ? 1.06 : 1 / 1.06);
    return;
  }
  const r = content.desktop.camera.zoomRange;
  world.rig.zoom = clamp(world.rig.zoom * Math.exp(-e.deltaY * 0.0012), r[0], r[1]);
  saveSettings({ zoom: +world.rig.zoom.toFixed(3) });
}, { passive: false });
canvas.addEventListener('dblclick', () => {
  const order: Framing[] = ['diorama', 'cozy', 'creature'];
  const next = order[(order.indexOf(world.rig.framing) + 1) % order.length];
  world.rig.framing = next;
  const r = content.desktop.camera.zoomRange;
  world.rig.zoom = clamp(content.environment.camera.framings[next]?.zoom ?? world.rig.zoom, r[0], r[1]);
  saveSettings({ framing: next, zoom: +world.rig.zoom.toFixed(3) });
});
canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  api?.openMenu();
});

// ───────────────────────────────────────────── frame policy + adaptive quality
function phaseNow(now: number): Phase {
  if (forcedPhase) return forcedPhase;
  const idleAfter = content.desktop.adaptive.idleAfterSeconds * 1000;
  const since = now - lastInteraction;
  return since < idleAfter ? 'active' : since < idleAfter * 6 ? 'idle' : 'background';
}
function fpsFor(phase: Phase): number {
  const t = world.tier;
  return phase === 'active' ? t.fpsActive : phase === 'idle' ? t.fpsIdle : t.fpsBackground;
}

const win = { frames: 0, sim: 0, render: 0, start: performance.now(), calm: 0 };
const second = { frames: 0, sim: 0, render: 0, start: performance.now(), n: 0 };
/** CPU ms of each frame of the current second, for the p95 and the worst frame (frame-time stability, not just the mean). Reused: no allocation per frame. */
const frameTimes = new Float32Array(240);
let lastFrame = performance.now();
let phase: Phase = 'active';

function adapt(now: number): void {
  const a = content.desktop.adaptive;
  if (now - win.start < a.sampleSeconds * 1000) return;
  const frameMs = (win.sim + win.render) / Math.max(1, win.frames);
  const fps = (win.frames * 1000) / (now - win.start);
  const target = fpsFor(phase);
  if (autoQuality && a.enabled && !forcedPhase) {
    const i = TIER_ORDER.indexOf(world.tierId);
    if ((frameMs > a.downshiftFrameMs || fps < target * 0.75) && i > 0) {
      world.setQuality(TIER_ORDER[i - 1]);
      win.calm = 0;
      console.info(`[pb] quality ↓ ${TIER_ORDER[i - 1]} (frame ${frameMs.toFixed(1)} ms, ${fps.toFixed(0)}/${target} fps)`);
    } else if (frameMs < a.upshiftFrameMs && fps > target * 0.92 && i < TIER_ORDER.indexOf('medium')) {
      if (++win.calm >= 3) {
        world.setQuality(TIER_ORDER[i + 1]);
        win.calm = 0;
      }
    } else win.calm = 0;
  }
  win.frames = win.sim = win.render = 0;
  win.start = now;
}

function report(now: number): void {
  if (now - second.start < 1000) return;
  const frames = second.frames;
  const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
  const n = Math.min(second.n, frameTimes.length);
  const sorted = frameTimes.subarray(0, n).sort();
  const gpu = world.gpu.drain();
  const stats = {
    gpuMs: Number.isFinite(gpu.meanMs) ? +gpu.meanMs.toFixed(3) : null,
    gpuMaxMs: Number.isFinite(gpu.maxMs) ? +gpu.maxMs.toFixed(3) : null,
    frameP95Ms: n ? +sorted[Math.min(n - 1, Math.floor(n * 0.95))].toFixed(3) : 0,
    frameMaxMs: n ? +sorted[n - 1].toFixed(3) : 0,
    fps: +((frames * 1000) / (now - second.start)).toFixed(1),
    frameMs: +((second.sim + second.render) / Math.max(1, frames)).toFixed(3),
    simMs: +(second.sim / Math.max(1, frames)).toFixed(3),
    renderMs: +(second.render / Math.max(1, frames)).toFixed(3),
    calls: world.stats.calls,
    triangles: world.stats.triangles,
    heapMB: mem ? +(mem.usedJSHeapSize / 2 ** 20).toFixed(1) : 0,
    tier: world.tierId,
    phase,
    points: world.ledger.state.points,
    ...(init.selftest ? { surface: world.surface.summary(), surfaceEvents: world.surfaceEvents } : {}),
  };
  (window as unknown as Record<string, unknown>).pbStats = stats;
  api?.reportStats(stats);
  second.frames = second.sim = second.render = second.n = 0;
  second.start = now;
}

function updateHud(now: number): void {
  $points.textContent = String(world.ledger.state.points);
  const r = world.ledger.rate;
  $rate.textContent = r ? `+${r < 10 ? r.toFixed(1) : Math.round(r)}/min` : '';
  $pill.classList.toggle('show', content.desktop.hud.showPoints && (now < hudUntil || hit));
  $badge.classList.toggle('dim', !hit);
}

function frame(now: number): void {
  if (document.hidden) return; // the hidden-tick takes over
  requestAnimationFrame(frame);
  phase = phaseNow(now);
  const minDt = 1000 / fpsFor(phase);
  if (now - lastFrame < minDt - 1.5) return;
  const gap = now - lastFrame;
  lastFrame = now;
  if (gap > 60000) catchUp(); // laptop sleep etc.
  const t0 = performance.now();
  world.update(gap / 1000);
  world.hover(hoverAgent, gap / 1000);
  const t1 = performance.now();
  world.render();
  const t2 = performance.now();
  win.frames++;
  win.sim += t1 - t0;
  win.render += t2 - t1;
  second.frames++;
  second.sim += t1 - t0;
  second.render += t2 - t1;
  if (second.n < frameTimes.length) frameTimes[second.n++] = t2 - t0;
  adapt(now);
  report(now);
  updateHud(now);
}
requestAnimationFrame(frame);

// Hidden (tray-hidden, minimised, screen locked): no rendering, the world keeps living at hiddenSimHz.
setInterval(() => {
  if (!document.hidden) return;
  const hz = Math.max(0.5, content.desktop.adaptive.hiddenSimHz);
  const total = 1 / hz;
  for (let t = 0; t < total - 1e-6; t += 0.1) world.update(Math.min(0.1, total - t));
  lastFrame = performance.now();
}, 1000 / Math.max(0.5, content.desktop.adaptive.hiddenSimHz));
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    lastFrame = performance.now();
    requestAnimationFrame(frame);
  } else persist();
});

// ───────────────────────────────────────────── self-test hooks (electron . --selftest)
api?.onSelftest(({ tier, phase: ph, weather, framing, hour, yaw }) => {
  world.gpu.enable(true); // measurement runs time the GPU (timer query); the everyday window does not
  autoQuality = false;
  world.setQuality(tier);
  forcedPhase = ph;
  if (framing) {
    world.rig.framing = framing;
    world.rig.zoom = 1;
  }
  if (typeof yaw === 'number' && Number.isFinite(yaw)) world.rig.yaw = yaw;
  if (typeof hour === 'number' && Number.isFinite(hour)) {
    world.clock.mode = 'fixed';
    world.clock.fixedHour = hour;
    world.clock.hour = hour;
  }
  world.snapCamera();
  if (weather) {
    world.setSeasonPreview(weather === 'snow' ? 'winter' : weather === 'autumn' ? 'autumn' : 'summer');
    world.setWeatherPreview(weather === 'autumn' ? 'clear' : weather);
    // Establish deposits before sampling, without changing the measured frame or simulation rate.
    for (let i = 0; i < 430; i++) world.update(0.1);
  }
});
