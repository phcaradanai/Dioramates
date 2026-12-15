import type { SurfaceDebug, SurfaceSeed } from '../../core/surfaces.ts';
import type { Season, WeatherMode } from '../../core/weather.ts';
import type { CreatureAgent } from '../../world/agent.ts';
import type { Workspace } from '../ctx.ts';
import { inspectorCard } from '../inspector.ts';
import { button, card, checkbox, h, numberField, row, selectField, toast } from '../ui.ts';

const channels: [SurfaceDebug, string][] = [
  ['off', 'Off'], ['wetness', 'Wetness'], ['water', 'Puddles'], ['snow', 'Snow depth'],
  ['leaves', 'Litter density'], ['deformation', 'Ground compression'], ['shelter', 'Shelter'],
];

export const weatherWorkspace: Workspace = {
  id: 'weather',
  label: 'Weather & Surfaces',
  icon: '☂',
  hint: 'Preview seasons, place deposits and walk Curlet through them',
  render(ctx) {
    const { vp, store } = ctx;
    const world = vp.world;
    let intensity = world.weather.previewIntensity, amount = 0.8;
    let authored = false;
    let action: 'none' | 'walk' | SurfaceSeed = 'none';
    let forced: { agent: CreatureAgent; paused: boolean } | null = null;
    const status = h('p', { class: 'muted small', role: 'status' }, 'Select a ground action, then click the scene.');
    const readings = h('p', { class: 'small' });
    const stopWalk = () => {
      if (forced) forced.agent.brain.paused = forced.paused;
      forced = null;
    };
    const mode = selectField([['cycle', 'World cycle'], ['clear', 'Clear'], ['rain', 'Rain'], ['snow', 'Snow']], world.weather.previewMode ?? 'cycle', () => applyWeather()) as HTMLSelectElement;
    const season = selectField([['cycle', 'World cycle'], ['spring', 'Spring'], ['summer', 'Summer'], ['autumn', 'Autumn'], ['winter', 'Winter']], world.weather.previewSeasonName ?? 'cycle', (v) => world.setSeasonPreview(v === 'cycle' ? null : v as Season));
    const applyWeather = () => world.setWeatherPreview(mode.value === 'cycle' ? null : mode.value as WeatherMode, intensity);
    const groundAction = selectField([['none', 'Inspect'], ['walk', 'Walk Curlet here'], ['puddle', 'Place puddle'], ['leaves', 'Place leaf pile'], ['snow', 'Place snow']], 'none', (v) => {
      action = v as typeof action;
      vp.onGroundAction = action === 'none' ? null : (point) => {
        if (action === 'walk') {
          const agent = world.agents[0];
          const target = world.nav.cellAt(point.x, point.z);
          if (!agent || !target?.walkable) { status.textContent = 'Pick walkable ground.'; return; }
          stopWalk();
          world.playerTarget = point;
          if (!agent.goto({ do: 'goto', target: 'player' })) { status.textContent = 'No walkable route to that point.'; return; }
          forced = { agent, paused: agent.brain.paused };
          agent.brain.paused = true;
          status.textContent = vp.paused ? 'Walk queued. Resume the simulation to see it.' : 'Walking along the live navigation path.';
          return;
        }
        if (action === 'none') return;
        const cell = world.surface.at(point.x, point.z);
        if (!cell || !world.seedSurface(action, point.x, point.z, amount)) { status.textContent = 'Pick exposed or sheltered ground, not pond water.'; return; }
        if (authored) {
          const tile = cell.terrain.tile.id;
          const initial = store.content.environment.surfaces.initial.filter((p) => p.tile !== tile || p.cell !== cell.canonicalIndex || p.kind !== action);
          if (amount > 0) initial.push({ tile, cell: cell.canonicalIndex, kind: action, amount });
          const result = store.set('environment', ['surfaces', 'initial'], initial, { label: 'Starting surface deposits' });
          if (!result.ok) { toast(result.error, 'error'); return; }
        }
        status.textContent = `${action} at ${cell.x.toFixed(2)} m, ${cell.z.toFixed(2)} m${authored ? ' · starting deposit edited; Save to keep it' : ' · preview only'}`;
      };
    });
    ctx.own(() => { vp.onGroundAction = null; world.setSurfaceDebug('off'); stopWalk(); });
    let elapsed = 1;
    ctx.frame((dt) => {
      if (forced && !forced.agent.moving()) stopWalk();
      elapsed += dt;
      if (elapsed < 0.25) return;
      elapsed = 0;
      const s = world.surface.summary();
      const p = (v: number) => `${Math.round(100 * v)}%`;
      const e = world.surfaceEvents;
      readings.textContent = `${world.weather.season} · rain ${p(world.weather.rain)} · snow ${p(world.weather.snow)} · wet ${p(s.wetness)} · pooled ${p(s.water)} · packed ${p(s.snow)} · litter ${p(s.leaves)} · ${e.step} steps`;
    });
    return h('div', null,
      card('Weather preview', row('Weather', mode), row('Season', season),
        row('Intensity', numberField({ value: intensity, min: 0, max: 1, step: 0.05, onInput: (v) => { intensity = v; applyWeather(); } })),
        row('Surface clock', selectField(['1', '2', '4', '8'].map((s): [string, string] => [s, `${s}×`]), String(world.surfaceSpeed), (v) => { world.surfaceSpeed = Number(v); })),
        row('Surface map', selectField(channels, 'off', (v) => world.setSurfaceDebug(v as SurfaceDebug))), readings),
      card('Contact test', row('Click action', groundAction),
        row('Coverage', numberField({ value: amount, min: 0, max: 1, step: 0.05, onInput: (v) => { amount = v; } })),
        checkbox(false, (v) => { authored = v; }, 'Edit starting deposits (new surface saves)'), status,
        button('Open live profiling', () => ctx.go('perf'), { kind: 'ghost' })),
      inspectorCard(store, 'environment', ['weather']),
      inspectorCard(store, 'environment', ['surfaces']),
    );
  },
};
