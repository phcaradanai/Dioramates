/**
 * Studio → World Scalability Lab (Bible 16 §11). An interactive development/testing tool on the one shared
 * PocketWorld: load one habitat or the four connected production habitats (36 tiles), drive the World Camera through
 * close/habitat/world views and focus targets, inspect chunk/LOD/simulation overlays, stress weather, compare quality
 * tiers, capture PNGs and export a reproducible benchmark JSON. It never edits content, save data or approvals.
 */
import * as THREE from 'three';
import type { Workspace, StudioCtx } from '../ctx.ts';
import { h, button, card } from '../ui.ts';
import { fetchWorldContent } from '../../core/content.ts';
import { preloadPropModels } from '../../render/propModels.ts';
import type { WorldViewProfile } from '../../core/worldCameraMath.ts';

type LabWeather = 'clear' | 'autumn' | 'rain' | 'snow';
interface Sample { t: number; fps: number; frameMs: number; gpuMs: number | null; calls: number; tris: number; profile: WorldViewProfile; visible: number; powerMode: string }
interface TierSample { tier: string; fps: number; frameP50Ms: number; frameP95Ms: number; frameP99Ms: number; frameMaxMs: number; calls: number; triangles: number; gpuMs: number | null; memMB: number; gpuEstimateMB: number; profile: string; visibleChunks: number; lod0: number; lod1: number; lod2: number; particleScale: number; scatterDensity: number }
interface LabState {
  four: boolean;
  weather: LabWeather;
  overlay: { chunks: boolean; lod: boolean; ai: boolean };
  savedCamera: ReturnType<StudioCtx['vp']['world']['worldCamera']['saveState']> | null;
  lastProbe: Record<string, unknown> | null;
  lastTierSamples: TierSample[];
  captureA: string | null;
  captureB: string | null;
  keepWorldOnDispose: boolean;
}
const state: LabState = {
  four: false, weather: 'autumn', overlay: { chunks: true, lod: true, ai: true }, savedCamera: null,
  lastProbe: null, lastTierSamples: [], captureA: null, captureB: null, keepWorldOnDispose: false,
};
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const pct = (arr: number[], p: number): number => {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * p))];
};
function download(name: string, data: string, mime: string): void {
  const a = document.createElement('a');
  a.href = data.startsWith('data:') ? data : URL.createObjectURL(new Blob([data], { type: mime }));
  a.download = name;
  a.style.display = 'none';
  document.body.append(a);
  a.click();
  setTimeout(() => { a.remove(); if (!data.startsWith('data:')) URL.revokeObjectURL(a.href); }, 1000);
}
function applyWeather(ctx: StudioCtx, w: LabWeather): void {
  const world = ctx.vp.world;
  state.weather = w;
  if (w === 'autumn') { world.setSeasonPreview('autumn'); world.setWeatherPreview('clear'); }
  else if (w === 'rain') { world.setSeasonPreview('summer'); world.setWeatherPreview('rain', 0.8); }
  else if (w === 'snow') { world.setSeasonPreview('winter'); world.setWeatherPreview('snow', 0.8); }
  else { world.setSeasonPreview('summer'); world.setWeatherPreview('clear'); }
}

export const worldLabWorkspace: Workspace = {
  id: 'world-lab', label: 'World Lab', icon: '◎', hint: 'Camera, chunks, LOD, simulation and 4-habitat scalability lab', wide: true,
  render(ctx) {
    const vp = ctx.vp;
    const world = vp.world;
    const saveDisposers: (() => void)[] = [];
    ctx.own(() => {
      for (const d of saveDisposers.splice(0)) d();
      overlay.remove();
      if (state.four && !state.keepWorldOnDispose) {
        state.four = false;
        world.setContent(ctx.store.content, ['scene']);
        world.cameraMode = 'rig';
        if (vp.controls) vp.controls.enabled = false;
        world.worldCamera.resetAuthoringAngles();
        world.worldCamera.reset(true);
      }
      state.keepWorldOnDispose = false;
    });

    // ── overlay canvas over the shared viewport (pointer-events none; camera/pointer input unaffected) ──
    const overlay = document.createElement('canvas');
    overlay.className = 'world-lab-overlay';
    overlay.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:25';
    vp.host.append(overlay);
    const octx = overlay.getContext('2d')!;
    const v = new THREE.Vector3();
    const proj = (x: number, y: number, z: number, w: number, hgt: number): [number, number] => {
      v.set(x, y, z).project(world.camera);
      return [(v.x * 0.5 + 0.5) * w, (1 - (v.y * 0.5 + 0.5)) * hgt];
    };

    // ── rolling history ──
    const samples: Sample[] = [];
    const MAX = 360;
    const frameHistory: { fps: number; frameMs: number; gpuMs: number | null; calls: number; tris: number }[] = [];
    let lastDom = 0;
    let lastStats: ReturnType<typeof summarize> | null = null;
    const spark = document.createElement('canvas');
    spark.width = 280; spark.height = 54; spark.style.cssText = 'width:100%;height:54px;display:block;background:#111827;border-radius:6px';

    function summarize() {
      const pr = world.runtimeProbe() as Record<string, any>;
      const last = samples.at(-1);
      const recent = samples.slice(-120);
      const fpsArr = recent.map((s) => s.fps);
      const frameArr = recent.map((s) => s.frameMs);
      const gpuArr = recent.map((s) => s.gpuMs).filter((x): x is number => typeof x === 'number');
      return {
        pr,
        fps: recent.length ? +(fpsArr.reduce((a, b) => a + b, 0) / fpsArr.length).toFixed(1) : 0,
        frameP50Ms: +pct(frameArr, 0.5).toFixed(2), frameP95Ms: +pct(frameArr, 0.95).toFixed(2), frameP99Ms: +pct(frameArr, 0.99).toFixed(2), frameMaxMs: +Math.max(0, ...frameArr).toFixed(2),
        gpuMs: gpuArr.length ? +(gpuArr.reduce((a, b) => a + b, 0) / gpuArr.length).toFixed(2) : null,
        calls: last ? Math.round(last.calls) : 0, tris: last ? Math.round(last.tris) : 0,
        samples: recent.length,
      };
    }

    ctx.frame((dt) => {
      // overlay is drawn from the live camera/chunks/props each frame
      const rect = vp.host.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = Math.max(1, Math.round(rect.width * dpr)), chh = Math.max(1, Math.round(rect.height * dpr));
      if (overlay.width !== cw || overlay.height !== chh) { overlay.width = cw; overlay.height = chh; }
      octx.setTransform(dpr, 0, 0, dpr, 0, 0);
      octx.clearRect(0, 0, rect.width, rect.height);
      const cam = world.worldCamera;
      if (state.overlay.chunks) {
        octx.lineWidth = 1.2;
        octx.font = '10px ui-monospace, SFMono-Regular, Consolas, monospace';
        for (const c of world.chunks) {
          const b = c.bounds;
          const xs = [b.min.x, b.max.x], ys = [b.max.y, b.max.y], zs = [b.min.z, b.max.z];
          // top rectangle (y = bounds max) + four vertical edges: enough to read the chunk footprint at any zoom
          const top = [[xs[0], ys[0], zs[0]], [xs[1], ys[0], zs[0]], [xs[1], ys[0], zs[1]], [xs[0], ys[0], zs[1]]] as [number, number, number][];
          octx.beginPath();
          for (let i = 0; i < 4; i++) {
            const [ax, ay] = proj(...top[i], rect.width, rect.height);
            const [bx, by] = proj(...top[(i + 1) % 4], rect.width, rect.height);
            octx.moveTo(ax, ay); octx.lineTo(bx, by);
          }
          for (const p of top) {
            const [ax, ay] = proj(...p, rect.width, rect.height);
            const [bx, by] = proj(p[0], p[1] - (b.max.y - b.min.y), p[2], rect.width, rect.height);
            octx.moveTo(ax, ay); octx.lineTo(bx, by);
          }
          octx.strokeStyle = c.visible ? 'rgba(34,197,94,.88)' : 'rgba(100,116,139,.55)';
          octx.setLineDash(c.visible ? [] : [4, 4]);
          octx.stroke();
          octx.setLineDash([]);
          if (c.visible) {
            const [lx, ly] = proj(c.origin[0], b.max.y + 0.05, c.origin[2], rect.width, rect.height);
            const tag = `${c.habitatId.split('-')[0]}·${c.localId}`;
            octx.lineWidth = 3; octx.strokeStyle = 'rgba(10,15,20,.72)'; octx.strokeText(tag, lx + 3, ly - 4);
            octx.lineWidth = 1; octx.fillStyle = '#bbf7d0'; octx.fillText(tag, lx + 3, ly - 4);
          }
        }
      }
      if (state.overlay.lod) {
        const props = world.adaptive.snapshotProps();
        for (const p of props) {
          if (p.lod === 0 && p.visible) continue;
          const [x, y] = proj(p.x, p.y + (p.lod === 2 ? 0.25 : 0.12), p.z, rect.width, rect.height);
          octx.beginPath();
          if (p.lod === 1) {
            octx.arc(x, y, 3, 0, Math.PI * 2); octx.fillStyle = 'rgba(251,191,36,.95)';
          } else {
            octx.moveTo(x - 3, y - 3); octx.lineTo(x + 3, y + 3); octx.moveTo(x + 3, y - 3); octx.lineTo(x - 3, y + 3);
            octx.strokeStyle = 'rgba(248,113,113,.95)'; octx.lineWidth = 1.6; octx.stroke();
            continue;
          }
          octx.fill();
        }
      }
      if (state.overlay.ai) {
        octx.font = '11px ui-monospace, SFMono-Regular, Consolas, monospace';
        for (const a of world.agents) {
          const lvl = world.adaptive.probe().agents.find((x) => x.id === a.id)?.level ?? a.simLevel;
          const [x, y] = proj(a.pos.x, a.pos.y + a.rig.worldHeight + 0.35, a.pos.z, rect.width, rect.height);
          const col = lvl === 'high' ? '#22c55e' : lvl === 'reduced' ? '#fbbf24' : '#94a3b8';
          octx.beginPath(); octx.arc(x, y, 5, 0, Math.PI * 2); octx.fillStyle = col; octx.fill();
          octx.lineWidth = 2; octx.strokeStyle = 'rgba(10,15,20,.8)'; octx.stroke();
          const tag = `${a.name} · ${lvl}`;
          octx.strokeStyle = 'rgba(10,15,20,.8)'; octx.lineWidth = 3; octx.strokeText(tag, x + 8, y + 4);
          octx.fillStyle = col; octx.lineWidth = 1; octx.fillText(tag, x + 8, y + 4);
        }
      }

      // samples are taken from the live world stats each frame (even while the Studio simulation is paused)
      if (samples.length === 0 || performance.now() - (samples.at(-1)?.t ?? 0) > 90) {
        const ad = world.adaptive.probe();
        const s: Sample = { t: performance.now(), fps: world.stats.fps, frameMs: world.stats.frameMs, gpuMs: Number.isFinite(world.stats.gpuMs) ? world.stats.gpuMs : null, calls: world.stats.calls, tris: world.stats.triangles, profile: cam.profile, visible: ad.visibleChunks, powerMode: 'studio' };
        samples.push(s); if (samples.length > MAX) samples.shift();
        frameHistory.push({ fps: s.fps, frameMs: s.frameMs, gpuMs: s.gpuMs, calls: s.calls, tris: s.tris }); if (frameHistory.length > MAX) frameHistory.shift();
      }
      const now = performance.now();
      if (now - lastDom < 180) return;
      lastDom = now;
      const sum = summarize();
      lastStats = sum; state.lastProbe = sum.pr;
      if (readout) readout.textContent = formatReadout(sum);
      if (sparkCtx) {
        sparkCtx.clearRect(0, 0, spark.width, spark.height);
        const hist = frameHistory.slice(-280);
        if (hist.length > 1) {
          const maxMs = Math.max(12, ...hist.map((x) => x.frameMs), ...hist.map((x) => x.gpuMs ?? 0));
          sparkCtx.beginPath();
          for (let i = 0; i < hist.length; i++) { const x = (i / (hist.length - 1)) * spark.width; const y = spark.height - (hist[i].frameMs / maxMs) * (spark.height - 4) - 2; if (i === 0) sparkCtx.moveTo(x, y); else sparkCtx.lineTo(x, y); }
          sparkCtx.strokeStyle = '#6ee7b7'; sparkCtx.lineWidth = 1.3; sparkCtx.stroke();
          sparkCtx.beginPath();
          for (let i = 0; i < hist.length; i++) { const x = (i / (hist.length - 1)) * spark.width; const y = spark.height - ((hist[i].gpuMs ?? 0) / maxMs) * (spark.height - 4) - 2; if (i === 0) sparkCtx.moveTo(x, y); else sparkCtx.lineTo(x, y); }
          sparkCtx.strokeStyle = '#fbbf24'; sparkCtx.lineWidth = 1.1; sparkCtx.stroke();
        }
      }
    });

    // ── DOM ──
    let readout: HTMLElement | null = null;
    const sparkCtx = spark.getContext('2d');
    const statusLine = h('p', { class: 'muted small', style: { margin: '4px 0 0' } });
    const tierTable = h('div', { class: 'muted small' });
    const cameraLine = h('pre', { class: 'muted small', style: { whiteSpace: 'pre-wrap', margin: '4px 0 0', fontSize: '11px' } });
    const worldStatus = h('p', { class: 'small', style: { margin: '4px 0 0' } });
    const refreshStatus = (): void => {
      const four = world.chunks.length > 9 || world.habitats.length > 1;
      worldStatus.textContent = `${four ? '4 connected habitats' : 'one habitat'} · ${world.habitats.length} habitat(s) · ${world.chunks.length} tiles · ${world.props.length} props · ${world.agents.length} creature(s) · camera ${world.worldCamera.profile} · yaw ${world.worldCamera.yawDeg}° pitch ${world.worldCamera.pitchDeg}°`;
      cameraLine.textContent = `camera state ${JSON.stringify(world.worldCamera.saveState())}\n${state.savedCamera ? 'saved ' + JSON.stringify(state.savedCamera) : 'no saved state yet'}`;
    };

    function formatReadout(sum: NonNullable<typeof lastStats>): string {
      const pr = sum.pr as any;
      const ad = pr.adaptive, cam = pr.camera, gpu = pr.gpuEstimate, work = pr.workload;
      return [
        `camera   ${cam.projection} · yaw ${cam.yawDeg}° pitch ${cam.pitchDeg}° fixed · profile ${cam.profile} · viewH ${cam.viewHeight}m · target (${cam.target[0].toFixed(2)}, ${cam.target[2].toFixed(2)})`,
        `chunks   ${ad.visibleChunks}/${ad.totalChunks} visible tiles · ${ad.visibleHabitats}/${ad.totalHabitats} habitats · ${ad.culledChunks} culled · active habitat ${ad.activeHabitatId ?? '—'} · overview budget ${ad.overviewActive ? 'ON (' + ad.overviewReason + ')' : 'off'}`,
        `render   ${sum.calls} calls · ${(sum.tris / 1e6).toFixed(2)}M tris · ${sum.fps.toFixed(1)} fps · CPU frame p50/p95/p99/max ${sum.frameP50Ms}/${sum.frameP95Ms}/${sum.frameP99Ms}/${sum.frameMaxMs} ms · GPU ${sum.gpuMs ?? 'n/a'} ms`,
        `LOD      ${ad.lod0} × LOD0 · ${ad.lod1} × LOD1 (no shadow) · ${ad.lod2} × LOD2 (culled) · shadows ${ad.shadowsAllowed ? 'on' : 'off'} · post ${ad.postEnabled ? 'on' : 'off'} · ground scatter ×${ad.vegetationScale} · particles ×${ad.particleScale}`,
        `sim      high ${ad.simulation.high} · reduced ${ad.simulation.reduced} · dormant ${ad.simulation.dormant} · physics ${work.physicalColliders} colliders @ ${work.physicsHz} Hz · agents ${work.agents}`,
        `agents   ${ad.agents.map((a: any) => `${a.name}:${a.level}${a.visible ? '' : '(off)'}@${a.aiInterval}s`).join('  ') || '—'}`,
        `memory   JS heap ${(performance as any).memory?.usedJSHeapSize ? ((performance as any).memory.usedJSHeapSize / 1048576).toFixed(1) : 'n/a'} MB · GPU resource ESTIMATE ${gpu.estimatedMB} MB (geometry ${gpu.geometryMB} + instances ${gpu.instanceMB} + textures ${gpu.textureMB} + env ${gpu.envMB} + shadow ${gpu.shadowMB}; JS-side, not VRAM query)`,
      ].join('\n');
    }

    async function benchmarkTiers(): Promise<void> {
      const w = world;
      const original = w.tierId;
      const rows: TierSample[] = [];
      try {
      for (const tier of ['eco', 'low', 'medium', 'high']) {
        w.setQuality(tier);
        await sleep(900);
        const acc: { fps: number[]; f: number[]; gpu: number[]; calls: number[]; tris: number[]; mem: number[]; probe: any } = { fps: [], f: [], gpu: [], calls: [], tris: [], mem: [], probe: null };
        const t0 = performance.now();
        while (performance.now() - t0 < 1000) {
          await sleep(100);
          const p = w.runtimeProbe() as any;
          acc.fps.push(p.renderer.fps); acc.f.push(p.renderer.frameMs); if (typeof p.renderer.gpuMs === 'number') acc.gpu.push(p.renderer.gpuMs);
          acc.calls.push(p.renderer.calls); acc.tris.push(p.renderer.triangles); acc.mem.push((performance as any).memory?.usedJSHeapSize ? (performance as any).memory.usedJSHeapSize / 1048576 : 0);
          acc.probe = p;
        }
        const a = acc.probe;
        rows.push({
          tier, fps: +(acc.fps.reduce((x, y) => x + y, 0) / Math.max(1, acc.fps.length)).toFixed(1), frameP50Ms: +pct(acc.f, 0.5).toFixed(2), frameP95Ms: +pct(acc.f, 0.95).toFixed(2), frameP99Ms: +pct(acc.f, 0.99).toFixed(2), frameMaxMs: +Math.max(...acc.f).toFixed(2),
          calls: Math.round(acc.calls.reduce((x, y) => x + y, 0) / Math.max(1, acc.calls.length)), triangles: Math.round(acc.tris.reduce((x, y) => x + y, 0) / Math.max(1, acc.tris.length)), gpuMs: acc.gpu.length ? +(acc.gpu.reduce((x, y) => x + y, 0) / acc.gpu.length).toFixed(2) : null,
          memMB: +(acc.mem.reduce((x, y) => x + y, 0) / Math.max(1, acc.mem.length)).toFixed(1), gpuEstimateMB: a.gpuEstimate.estimatedMB, profile: a.camera.profile, visibleChunks: a.adaptive.visibleChunks, lod0: a.adaptive.lod0, lod1: a.adaptive.lod1, lod2: a.adaptive.lod2, particleScale: a.adaptive.particleScale, scatterDensity: a.adaptive.vegetationScale,
        });
      }
      w.setQuality(original);
      state.lastTierSamples = rows;
      tierTable.replaceChildren(h('div', { style: { overflowX: 'auto' } }, h('table', { style: { width: '100%', borderCollapse: 'collapse', fontSize: '10.5px' } },
        h('thead', null, h('tr', null, ['tier', 'fps', 'p50', 'p95', 'p99', 'calls', 'tris', 'gpuEst', 'memMB'].map((t) => h('th', { style: { textAlign: 'left', padding: '2px 4px' } }, t)))),
        h('tbody', null, rows.map((r) => h('tr', null, [`${r.tier}·${r.profile}`, r.fps, r.frameP50Ms, r.frameP95Ms, r.frameP99Ms, r.calls, Math.round(r.triangles / 1000) + 'k', r.gpuEstimateMB + 'MB', r.memMB].map((c) => h('td', { style: { padding: '2px 4px' } }, String(c)))))))));
      } catch (e) {
        w.setQuality(original);
        tierTable.textContent = `tier benchmark failed: ${(e as Error).message}`;
      }
    }

    async function loadWorld(four: boolean): Promise<void> {
      worldStatus.textContent = four ? 'loading 4 connected habitats…' : 'loading one habitat…';
      try {
        if (four) {
          const res = await fetchWorldContent('/content/');
          if (!res.content) throw new Error(res.issues.map((i) => i.message).join('; ') || 'world content invalid');
          // Other habitats use GLBs the solo Studio session has not fetched yet. Preload them (same helper as the
          // desktop boot and content hot-reload) before setContent builds all 36 tiles' props.
          await preloadPropModels(res.content, world.propFactory.representation);
          world.setContent(res.content, ['scene']);
          vp.controls.enabled = false; world.cameraMode = 'rig';
          world.worldCamera.resetAuthoringAngles();
          world.worldCamera.focusWorld(true);
          state.four = true;
        } else {
          world.setContent(ctx.store.content, ['scene']);
          vp.controls.enabled = false; world.cameraMode = 'rig';
          world.worldCamera.resetAuthoringAngles();
          world.worldCamera.reset(true);
          state.four = false;
        }
        applyWeather(ctx, state.weather);
        // allow pop-in for the few frames of scatter/creature rebuild; then rerender the panel for new focus buttons
        await sleep(80);
        state.keepWorldOnDispose = true;
        ctx.rerender();
      } catch (e) {
        worldStatus.textContent = `load failed: ${(e as Error).message}`;
        state.keepWorldOnDispose = false;
      }
    }

    applyWeather(ctx, state.weather);
    refreshStatus();

    const worldCard = card('World & view profiles',
      h('p', { class: 'muted small' }, 'One shared PocketWorld. The four-habitat fixture composes the four registered production habitats (forest-glade, moonbell-springs, sakura-retreat, autumn-hollow) into a 2×2 group inside the 6×6 tile world. Camera yaw/pitch are fixed; use the viewport to drag-pan and wheel-zoom (cursor-centred), or these controls.'),
      h('div', { class: 'actions' }, button('One habitat (solo)', () => void loadWorld(false)), button('4 connected habitats · 36 tiles', () => void loadWorld(true), { kind: 'primary' })), worldStatus,
      h('div', { class: 'actions', style: { marginTop: '8px' } },
        button('Close-up', () => { vp.controls.enabled = false; world.cameraMode = 'rig'; world.worldCamera.setProfile('close'); }),
        button('Habitat view', () => { vp.controls.enabled = false; world.cameraMode = 'rig'; world.worldCamera.setProfile('habitat'); }),
        button('World overview', () => { vp.controls.enabled = false; world.cameraMode = 'rig'; world.worldCamera.setProfile('world'); }),
        button('Reset', () => { vp.controls.enabled = false; world.cameraMode = 'rig'; world.worldCamera.reset(); })),
      h('div', { class: 'actions', style: { marginTop: '6px' } }, world.habitats.map((hab) => button(`Focus ${hab.label}`, () => { world.cameraMode = 'rig'; vp.controls.enabled = false; world.worldCamera.focusHabitat(hab.id); }))),
      h('div', { class: 'actions', style: { marginTop: '6px' } }, world.agents.map((a) => button(`Focus ${a.name}`, () => { world.cameraMode = 'rig'; vp.controls.enabled = false; world.worldCamera.focusCreature(a.id, true); }))),
      cameraLine,
      h('div', { class: 'actions', style: { marginTop: '6px' } },
        button('Save camera state', () => { state.savedCamera = world.worldCamera.saveState(); refreshStatus(); }),
        button('Restore saved', () => { if (state.savedCamera) { world.worldCamera.restoreState(state.savedCamera); world.rig.framing = 'diorama'; } refreshStatus(); }),
        button('Export benchmark JSON', () => {
          const s = summarize();
          const payload = {
            schema: 'dioramates-world-scalability-lab/v1', at: new Date().toISOString(), url: location.href, userAgent: navigator.userAgent, viewport: [innerWidth, innerHeight], dpr: window.devicePixelRatio || 1,
            world: state.four ? 'four-connected-production-habitats' : 'solo', weather: state.weather, overlay: state.overlay, quality: world.tierId,
            camera: s.pr.camera, adaptive: s.pr.adaptive, renderer: s.pr.renderer, workload: s.pr.workload, gpuEstimate: s.pr.gpuEstimate, gpuEstimateNote: 'JS-side estimate only; not a measured VRAM value',
            window: { fpsMean: s.fps, frameP50Ms: s.frameP50Ms, frameP95Ms: s.frameP95Ms, frameP99Ms: s.frameP99Ms, frameMaxMs: s.frameMaxMs, gpuMs: s.gpuMs, samples: s.samples },
            rawLastProbe: s.pr, tierSamples: state.lastTierSamples, history: samples.slice(-240), savedCamera: state.savedCamera,
            captures: { a: state.captureA ? 'data-url-stored' : null, b: state.captureB ? 'data-url-stored' : null },
          };
          (window as unknown as Record<string, unknown>).__worldLabBenchmark = payload;
          download(`world-scalability-lab-${state.four ? '4hab' : 'solo'}-${Date.now()}.json`, JSON.stringify(payload, null, 2), 'application/json');
        }, { kind: 'primary' })),
      spark,
      h('p', { class: 'muted small', style: { margin: '3px 0 0' } }, 'Frame history: green = CPU frame ms (update+render), amber = GPU timer ms when enabled (Studio Performance panel / selftest).'));

    const weatherNote = (): string => `Weather preview: ${state.weather}. Authoritative surface/weather state advances in the shared PocketWorld; only rendered particle/vegetation budgets scale with view/LOD.`;
    const weatherLine = h('p', { class: 'muted small' }, weatherNote());
    const overlayCard = card('Overlays & stress',
      h('div', { class: 'actions' },
        button('Chunks: on/off', () => { state.overlay.chunks = !state.overlay.chunks; }),
        button('LOD: on/off', () => { state.overlay.lod = !state.overlay.lod; }),
        button('AI levels: on/off', () => { state.overlay.ai = !state.overlay.ai; })),
      h('p', { class: 'muted small' }, 'Green chunk box = visible, dashed grey = culled. Amber dot = LOD1 (cheaper tier, no shadow), red ✕ = LOD2 culled. Creature ring: green high · amber reduced · grey dormant.'),
      h('div', { class: 'actions' },
        button('Clear', () => { applyWeather(ctx, 'clear'); weatherLine.textContent = weatherNote(); }),
        button('Autumn clear', () => { applyWeather(ctx, 'autumn'); weatherLine.textContent = weatherNote(); }),
        button('Rain 80%', () => { applyWeather(ctx, 'rain'); weatherLine.textContent = weatherNote(); }),
        button('Snow 80%', () => { applyWeather(ctx, 'snow'); weatherLine.textContent = weatherNote(); })),
      weatherLine,
      h('div', { class: 'actions' }, button('Benchmark tiers (1 s each)', () => void benchmarkTiers())), tierTable,
      h('div', { class: 'actions', style: { marginTop: '8px' } },
        button('Capture A (before)', () => { state.captureA = world.capture(); download(`world-lab-A-${state.four ? '4hab' : 'solo'}-${Date.now()}.png`, state.captureA, 'image/png'); }),
        button('Capture B (after)', () => { state.captureB = world.capture(); download(`world-lab-B-${state.four ? '4hab' : 'solo'}-${Date.now()}.png`, state.captureB, 'image/png'); }),
        button('Capture current PNG', () => download(`world-lab-${state.four ? '4hab' : 'solo'}-${Date.now()}.png`, world.capture(), 'image/png'))),
      h('p', { class: 'muted small' }, 'Captures are real frames from the shared viewport at the current camera/profile; A/B PNGs and the benchmark JSON download from the Studio page (also available for automation as window.__worldLabBenchmark).')
    );

    readout = h('pre', { class: 'muted small', style: { whiteSpace: 'pre-wrap', margin: '0', fontSize: '11px', lineHeight: '1.45' } });
    const metricsCard = card('Live metrics — camera, chunks, LOD, simulation, resources', readout, h('p', { class: 'muted small', style: { margin: '6px 0 0' } }, 'All readouts come from window.pb.world probes on the one shared runtime. GPU ms is only populated when the GPU timer is enabled (Studio Performance panel or a selftest). GPU resource memory is an explicitly labelled JS-side estimate, not a driver VRAM query.'));
    return h('div', { class: 'world-lab' }, worldCard, overlayCard, metricsCard);
  },
};
