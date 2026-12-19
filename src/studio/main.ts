/**
 * Pocket Biomes Studio — production tool around the one shared runtime.
 * Layout: top bar (save/undo/status) · workspace rail · live viewport (+ reference compare) · panel.
 * Content flows: content/*.json → Store (validated, undoable) → PocketWorld (live) → Save → content/
 * → desktop window hot-reloads. Approval is a human action in the Review workspace.
 */
import { fetchContent, SECTION_KEYS } from '../core/content.ts';
import type { SectionKey } from '../core/schema.ts';
import { Store } from './store.ts';
import { Viewport } from './viewport.ts';
import { api } from './api.ts';
import { h, button, toast, clear, selectField } from './ui.ts';
import type { StudioCtx, Workspace } from './ctx.ts';
import * as ops from './sceneOps.ts';
import * as captures from './captures.ts';
import { runSoak } from '../world/soak.ts';
import { initPhysics } from '../world/characterPhysics.ts';
import { preloadPropModels } from '../render/propModels.ts';
import { sceneWorkspace } from './panels/scene.ts';
import { creatureWorkspace, animationWorkspace } from './panels/creature.ts';
import { creatureStandardsWorkspace } from './panels/creatureStandards.ts';
import { behaviorWorkspace } from './panels/behavior.ts';
import { lightingWorkspace, lookWorkspace, objectsWorkspace } from './panels/world.ts';
import { perfWorkspace, desktopWorkspace, dataWorkspace } from './panels/system.ts';
import { reviewWorkspace, bibleWorkspace } from './panels/review.ts';
import { techniquesWorkspace } from './panels/techniques.ts';
import { weatherWorkspace } from './panels/weather.ts';
import { hybridWorkspace } from './panels/hybrid.ts';
import { productionWorkspace } from './panels/production.ts';
import { collectionLibraryWorkspace } from './panels/collectionLibrary.ts';
import { worldLabWorkspace } from './panels/worldLab.ts';

const WORKSPACES: Workspace[] = [bibleWorkspace, sceneWorkspace, collectionLibraryWorkspace, objectsWorkspace, creatureWorkspace, creatureStandardsWorkspace, animationWorkspace, behaviorWorkspace, lightingWorkspace, weatherWorkspace, lookWorkspace, worldLabWorkspace, perfWorkspace, hybridWorkspace, desktopWorkspace, techniquesWorkspace, reviewWorkspace, dataWorkspace, ...(import.meta.env.DEV ? [productionWorkspace] : [])];

async function boot(): Promise<void> {
  const app = document.getElementById('app')!;
  const sceneParam = new URLSearchParams(location.search).get('scene');
  const { content, issues } = await fetchContent('/content/', undefined, sceneParam);
  if (!content) {
    clear(app, h('div', { class: 'fatal' }, h('h2', null, 'Content does not validate'), h('p', null, 'Fix these in content/*.json (npm run validate):'), issues.map((i) => h('pre', null, `${i.section}: ${JSON.stringify(i)}`))));
    return;
  }
  await Promise.all([initPhysics(), preloadPropModels(content)]);

  // ── shell ─────────────────────────────────────────────────
  const vpHost = h('div', { class: 'vp-host' });
  const compareImg = h('img', { alt: '' }) as HTMLImageElement;
  const compareTitle = h('span');
  const overlayImg = h('img', { class: 'vp-overlay-img', alt: '', hidden: true }) as HTMLImageElement;
  const comparePane = h('div', { class: 'compare', hidden: true });
  const panel = h('aside', { class: 'panel' });
  const rail = h('nav', { class: 'rail' });
  const wsTitle = h('div', { class: 'ws-title' });
  const dirtyEl = h('span', { class: 'dirty' });
  const statusPill = h('span', { class: 'pill' });
  const conflictBar = h('div', { class: 'conflicts', hidden: true });
  const hud = h('div', { class: 'vp-hud' });
  const toolbar = h('div', { class: 'vp-toolbar' });
  vpHost.append(overlayImg, toolbar, hud);

  let vp!: Viewport;
  let applyRevision = 0;
  const pendingKeys = new Set<SectionKey>();
  const store = new Store(content, (c, keys) => {
    for (const key of keys) pendingKeys.add(key);
    const revision = ++applyRevision;
    const apply = () => {
      if (revision !== applyRevision) return;
      vp.world.setContent(c, [...pendingKeys]);
      pendingKeys.clear();
    };
    const loading = pendingKeys.has('objects') || pendingKeys.has('scene')
      ? preloadPropModels(c, vp.world.propFactory.representation)
      : undefined;
    if (loading) void loading.then(apply).catch((error: Error) => {
      if (revision === applyRevision) toast(error.message);
    });
    else apply();
  });
  const stage = h('main', { class: 'stage' }, vpHost, comparePane);
  const undoBtn = button('↶', () => store.undo(), { kind: 'ghost', title: 'Undo (Ctrl+Z)' });
  const redoBtn = button('↷', () => store.redo(), { kind: 'ghost', title: 'Redo (Ctrl+Shift+Z)' });
  const saveBtn = button('Save', () => save(), { kind: 'primary', title: 'Save changed sections to content/ (Ctrl+S): the desktop window updates live' });
  const top = h('header', { class: 'top' },
    h('div', { class: 'brand' }, h('span', { class: 'logo' }), h('b', null, 'Dioramates'), h('small', null, 'Studio')),
    wsTitle,
    h('div', { class: 'top-actions' }, undoBtn, redoBtn, dirtyEl, saveBtn),
    h('div', { class: 'top-meta' }, statusPill, h('a', { class: 'btn ghost', href: sceneParam ? `/desktop.html?scene=${encodeURIComponent(sceneParam)}` : '/desktop.html', target: '_blank', title: 'The desktop runtime page (same world, same content)' }, 'Desktop ↗')),
  );
  const shell = h('div', { class: 'studio' }, top, rail, stage, panel, conflictBar);
  app.replaceChildren(shell);
  vp = new Viewport(vpHost, store);
  const world = vp.world;
  let presenting = false;
  let wasInk = false;
  let wasCutaway = false;
  const exitPresentation = button('Exit presentation', () => present(false), { kind: 'ghost' });
  exitPresentation.classList.add('presentation-exit');
  stage.append(exitPresentation);
  function present(on: boolean): void {
    if (on) {
      wasInk = world.silhouette;
      wasCutaway = world.cutaway;
    }
    world.silhouette = on ? false : wasInk;
    world.cutaway = on ? false : wasCutaway;
    world.setSurfaceDebug('off');
    presenting = on;
    shell.classList.toggle('presenting', on);
    vp.setPresentation(on);
    if (on) exitPresentation.focus();
    else if (current) go(current.ws.id);
  }

  // ── workspaces ────────────────────────────────────────────
  let current: { ws: Workspace; disposers: (() => void)[] } | null = null;
  const go = (id: string): void => {
    const ws = WORKSPACES.find((w) => w.id === id) ?? WORKSPACES[1];
    if (current) for (const d of current.disposers.splice(0)) d();
    const disposers: (() => void)[] = [];
    current = { ws, disposers };
    const ctx: StudioCtx = {
      store,
      vp,
      own: (d) => disposers.push(d),
      frame: (fn) => {
        vp.frameHooks.add(fn);
        disposers.push(() => vp.frameHooks.delete(fn));
      },
      watch: (fn) => disposers.push(store.on(fn)),
      rerender: () => go(ws.id),
      go,
      compare: showCompare,
    };
    const library = ws === collectionLibraryWorkspace;
    shell.classList.toggle('collection-workspace', library);
    panel.classList.toggle('wide', !!ws.wide && !library);
    if (stage.hidden !== library) {
      stage.hidden = library;
      if (library) vp.stop();
      else {
        vp.resize();
        vp.start();
      }
    }
    try {
      panel.replaceChildren(ws.render(ctx));
    } catch (e) {
      console.error(e);
      panel.replaceChildren(h('div', { class: 'issue error' }, `Panel failed: ${(e as Error).message}`));
    }
    panel.scrollTop = 0;
    clear(wsTitle, h('b', null, ws.label), h('small', null, ws.hint));
    for (const b of rail.querySelectorAll('button')) {
      const active = b.dataset.ws === ws.id;
      b.classList.toggle('active', active);
      if (active) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    }
    if (location.hash !== `#${ws.id}`) history.replaceState(null, '', `#${ws.id}`);
  };
  for (const ws of WORKSPACES) rail.append(h('button', { 'data-ws': ws.id, title: `${ws.label}: ${ws.hint}`, onclick: () => go(ws.id) }, h('span', { class: 'ico' }, ws.icon), h('span', { class: 'lbl' }, ws.label)));

  // click anything in the viewport to edit it
  vp.onPick = (r) => {
    if (vp.interact !== 'edit' || !current) return;
    const id = current.ws.id;
    if ((r.kind === 'tile' || r.kind === 'prop') && !['scene', 'objects'].includes(id)) go('scene');
    if (r.kind === 'creature' && !['creature', 'animation', 'behavior'].includes(id)) go('creature');
  };

  // ── reference compare ─────────────────────────────────────
  let compareMode: 'side' | 'overlay' = 'side';
  let overlayOpacity = 0.5;
  function showCompare(src: string | null, title = ''): void {
    if (!src) {
      comparePane.hidden = true;
      overlayImg.hidden = true;
      overlayImg.removeAttribute('src');
      return;
    }
    compareImg.src = src;
    overlayImg.src = src;
    compareTitle.textContent = title;
    drawCompare();
  }
  const drawCompare = (): void => {
    const opacity = h('input', { type: 'range', min: '0.05', max: '1', step: '0.05', value: String(overlayOpacity) }) as HTMLInputElement;
    opacity.addEventListener('input', () => {
      overlayOpacity = parseFloat(opacity.value);
      overlayImg.style.opacity = String(overlayOpacity);
    });
    clear(comparePane,
      h('header', null, compareTitle,
        h('span', { class: 'chips' },
          button('Side by side', () => { compareMode = 'side'; drawCompare(); }, { kind: 'chip', active: compareMode === 'side' }),
          button('Overlay', () => { compareMode = 'overlay'; drawCompare(); }, { kind: 'chip', active: compareMode === 'overlay' }),
          compareMode === 'overlay' ? opacity : null,
          button('✕', () => showCompare(null), { kind: 'chip', title: 'Close' }),
        ),
      ),
      compareMode === 'side' ? compareImg : h('p', { class: 'muted small' }, 'The reference is drawn over the viewport. Orbit the camera to line it up.'),
    );
    comparePane.hidden = false;
    comparePane.classList.toggle('slim', compareMode === 'overlay');
    overlayImg.hidden = compareMode !== 'overlay';
    overlayImg.style.opacity = String(overlayOpacity);
  };

  // ── toolbar & HUD ─────────────────────────────────────────
  const drawToolbar = (): void => {
    const env = store.content.environment;
    clear(toolbar,
      h('div', { class: 'tb-group' },
        button('Edit', () => { vp.interact = 'edit'; drawToolbar(); }, { kind: 'chip', active: vp.interact === 'edit', title: 'Click selects; gizmo edits objects' }),
        button('Play', () => { vp.interact = 'play'; store.select(null); drawToolbar(); }, { kind: 'chip', active: vp.interact === 'play', title: 'Interact like the desktop: poke, pet (hover), call (click ground)' }),
      ),
      h('div', { class: 'tb-group' },
        button(vp.paused ? '▶' : '❚❚', () => { vp.paused = !vp.paused; drawToolbar(); }, { kind: 'chip', title: 'Pause / resume the simulation (Space)' }),
        selectField(['0.25', '0.5', '1', '2', '4', '8'].map((s) => [s, `${s}×`] as [string, string]), String(vp.speed), (v) => (vp.speed = parseFloat(v))),
      ),
      h('div', { class: 'tb-group' },
        selectField([['', 'Camera…'], ...Object.entries(env.camera.presets).map(([k, p]) => [k, p.label] as [string, string])], '', (v) => { if (v) vp.applyPreset(v); drawToolbar(); }),
        button('Fit', () => vp.applyPreset(env.camera.default), { kind: 'chip', title: 'Default framing' }),
      ),
      h('div', { class: 'tb-group' },
        button('Seams', () => { vp.setOverlay('edges', !vp.overlays.edges); drawToolbar(); }, { kind: 'chip', active: vp.overlays.edges }),
        button('Nav', () => { vp.setOverlay('nav', !vp.overlays.nav); drawToolbar(); }, { kind: 'chip', active: vp.overlays.nav }),
        button('Ink', () => { world.silhouette = !world.silhouette; drawToolbar(); }, { kind: 'chip', active: world.silhouette, title: 'Silhouette test' }),
        button('Scale', () => { vp.scale.setOn(!vp.scale.on); drawToolbar(); }, { kind: 'chip', active: vp.scale.on, title: 'Scale Reference Mode: metric ruler and grid, the 175 cm human, bounding dimensions' }),
        button('Cutaway', () => { world.cutaway = !world.cutaway; drawToolbar(); }, { kind: 'chip', active: world.cutaway, title: 'See the creature through foliage (a dithered hole in the crowns). Switch it off to judge a tree or a capture with whole crowns' }),
      ),
      h('div', { class: 'tb-group' },
        button('Shot', async () => {
          try {
            const r = await api.screenshot(`studio-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}`, vp.captureClean());
            toast(`Saved ${r.file}`, 'ok');
          } catch (e) {
            toast((e as Error).message, 'error');
          }
        }, { kind: 'chip', title: 'Save a clean screenshot to reports/screenshots' }),
        button('Present', () => present(true), { kind: 'chip', title: 'Clean scene; press Escape to return' }),
      ),
    );
  };
  drawToolbar();
  let hudAcc = 0;
  vp.frameHooks.add((dt) => {
    hudAcc += dt;
    if (hudAcc < 0.25) return;
    hudAcc = 0;
    const s = world.stats;
    const a = world.agents[0];
    const sel = store.selection;
    clear(hud,
      h('span', null, `${s.fps.toFixed(0)} fps · ${s.frameMs.toFixed(1)} ms · ${s.calls} calls · ${(s.triangles / 1e6).toFixed(2)}M tris`),
      h('span', null, `${world.clock.hour.toFixed(1)}h ${world.night > 0.5 ? '☾' : '☀'}`),
      a ? h('span', null, `${a.name}: ${a.brain.current?.id ?? (a.brain.sleeping ? 'asleep' : 'idle')}`) : null,
      sel ? h('span', { class: 'sel' }, sel.kind === 'creature' ? `◕ ${sel.id}` : sel.kind === 'tile' ? `▦ ${sel.tile}` : `✿ ${sel.tile}.${sel.slot}`) : null,
      vp.interact === 'play' ? h('span', { class: 'play' }, 'PLAY') : null,
    );
  });

  // ── save / dirty / status ─────────────────────────────────
  async function save(): Promise<void> {
    const dirty = store.dirtyKeys();
    if (!dirty.length) return toast('Nothing to save');
    const r = await store.save(dirty);
    if (r.errors.length) toast(`Save failed: ${r.errors.join(' | ')}`, 'error', 8000);
    else toast(`Saved ${r.saved.join(', ')} to content/: the desktop window updates live`, 'ok', 4000);
  }
  const drawDirty = (): void => {
    const d = store.dirtyKeys();
    dirtyEl.textContent = d.length ? `${d.length} unsaved: ${d.join(', ')}` : 'all saved';
    dirtyEl.classList.toggle('has', d.length > 0);
    saveBtn.disabled = !d.length;
    undoBtn.disabled = !store.canUndo;
    redoBtn.disabled = !store.canRedo;
    undoBtn.title = store.canUndo ? `Undo ${store.lastLabel} (Ctrl+Z)` : 'Undo (Ctrl+Z)';
    const approved = SECTION_KEYS.filter((k) => store.content[k].meta.status === 'approved').length;
    statusPill.textContent = approved ? `${approved}/${SECTION_KEYS.length} sections approved` : 'all content is provisional · nothing approved yet';
    statusPill.className = `pill ${approved === SECTION_KEYS.length ? 'ok' : 'candidate'}`;
  };
  const drawConflicts = (): void => {
    const keys = [...store.conflicts];
    conflictBar.hidden = !keys.length;
    clear(conflictBar, keys.map((k) => h('div', null, h('b', null, k), ' changed on disk (another editor or an agent) while you have unsaved edits here. ',
      button('Use disk version', async () => { await store.takeDisk(k); drawConflicts(); }, { kind: 'chip' }),
      button('Keep mine (Save overwrites)', () => { store.conflicts.delete(k); drawConflicts(); }, { kind: 'chip' }),
    )));
  };
  store.on((e) => {
    if (e.type === 'change' || e.type === 'saved' || e.type === 'history') drawDirty();
    if (e.type === 'conflict' || e.type === 'saved') drawConflicts();
    if (e.type === 'change' && e.key === 'environment' && e.origin !== 'inspector') drawToolbar();
    if (e.type === 'change' && e.source === 'disk') toast(`${e.key} reloaded from disk`, 'info');
  });
  drawDirty();
  window.addEventListener('beforeunload', (e) => {
    if (store.dirtyKeys().length) e.preventDefault();
  });

  // files edited outside the Studio (text editor, agent, git) flow in live
  if (import.meta.hot) {
    import.meta.hot.on('pb:content-changed', async (d: { key: SectionKey; channel: string }) => {
      if (d.channel !== 'working') {
        if (current?.ws.id === 'review') go('review');
        return;
      }
      try {
        const { sections } = await api.content('working');
        store.diskChanged(d.key, sections[d.key]);
        drawConflicts();
      } catch (err) {
        console.warn('[studio] reload failed', err);
      }
    });
  }

  // ── keyboard ──────────────────────────────────────────────
  window.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement;
    const typing = t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable;
    if (presenting && e.key === 'Escape') {
      present(false);
      return;
    }
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    if (mod && k === 's') {
      e.preventDefault();
      save();
      return;
    }
    if (typing) return;
    if (mod && k === 'z') {
      e.preventDefault();
      if (e.shiftKey) store.redo();
      else store.undo();
      return;
    }
    if (mod && k === 'y') {
      e.preventDefault();
      store.redo();
      return;
    }
    if (mod || e.altKey || current?.ws === collectionLibraryWorkspace) return;
    const sel = store.selection;
    const tile = sel && sel.kind !== 'creature' ? sel.tile : null;
    const arrows: Record<string, [number, number]> = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
    if (arrows[k]) {
      e.preventDefault();
      const [dx, dz] = arrows[k];
      if (sel?.kind === 'slot') vp.nudge(dx * 0.05, dz * 0.05);
      else if (tile) ops.moveTile(store, tile, dx, dz);
      return;
    }
    switch (k) {
      case 'escape':
        if (vp.pathTestOn) vp.setPathTest(false);
        else store.select(null);
        break;
      case 'w':
        vp.setGizmoMode('translate');
        break;
      case 'e':
        vp.setGizmoMode('rotate');
        break;
      case 'r':
        if (tile) ops.rotateTile(store, tile, e.shiftKey ? -1 : 1);
        break;
      case 'pageup':
        if (tile) ops.setLevel(store, tile, 1);
        break;
      case 'pagedown':
        if (tile) ops.setLevel(store, tile, -1);
        break;
      case 'delete':
      case 'backspace':
        if (sel?.kind === 'slot') ops.fillSlot(store, sel.tile, sel.slot, null);
        else if (sel?.kind === 'tile') ops.removeTile(store, sel.tile);
        break;
      case 'f':
        vp.frameSelection();
        break;
      case ' ':
        e.preventDefault();
        vp.paused = !vp.paused;
        drawToolbar();
        break;
      default:
        return;
    }
  });

  go(location.hash.slice(1) || 'scene');
  if (!stage.hidden) vp.start();
  if (issues.length) toast(`${issues.length} content issue(s) on load: see All Data`, 'warn', 6000);
  (window as unknown as { pb: unknown }).pb = { store, vp, world, api, runSoak, ops, go, captures };
}

boot().catch((e) => {
  console.error(e);
  document.getElementById('app')!.append(h('pre', { class: 'fatal' }, String((e as Error)?.stack ?? e)));
});
