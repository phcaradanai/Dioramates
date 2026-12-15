/**
 * Performance (live stats vs budgets, quality tiers, behaviour soak runner, desktop perf report),
 * Desktop & economy (window/quality config, passive points, gacha architecture preview) and Data
 * (every content section through the schema inspector).
 */
import type { Workspace } from '../ctx.ts';
import { h, card, row, button, selectField, numberField, toast, fmt, clear } from '../ui.ts';
import { inspectorCard } from '../inspector.ts';
import { api } from '../api.ts';
import { runSoak, type SoakReport } from '../../world/soak.ts';
import { rollEgg, rollColor } from '../../core/economy.ts';
import { Rng } from '../../core/rng.ts';
import { SECTION_KEYS, CONTENT_FILES, SECTION_BIBLE, toFileJSON } from '../../core/content.ts';
import type { SectionKey } from '../../core/schema.ts';

export const perfWorkspace: Workspace = {
  id: 'perf',
  label: 'Performance',
  icon: '⚑',
  hint: 'Live frame cost vs budgets, quality tiers, soak tests, desktop perf reports',
  render(ctx) {
    const { store, vp } = ctx;
    const w = vp.world;
    // the GPU timer query costs a little, so it only runs while this panel is open
    w.gpu.enable(true);
    ctx.own(() => w.gpu.enable(false));
    const gpuHist: number[] = [];
    const hist: number[] = [];
    const spark = h('canvas', { class: 'spark', height: 60 }) as HTMLCanvasElement;
    const liveBody = h('div');
    const drawLive = () => {
      const s = w.stats;
      const info = w.info();
      const b = store.content.standards.performance.budgets;
      const heap = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize;
      const sortedHist = [...hist].sort((a, b) => a - b);
      const p95 = sortedHist.length ? sortedHist[Math.min(sortedHist.length - 1, Math.floor(sortedHist.length * 0.95))] : 0;
      const worst = sortedHist.length ? sortedHist[sortedHist.length - 1] : 0;
      const gpuMean = gpuHist.length ? gpuHist.reduce((a, b) => a + b, 0) / gpuHist.length : NaN;
      const gpuWorst = gpuHist.length ? Math.max(...gpuHist) : NaN;
      const budget = (label: string, v: number, max: number, unit = '') => h('div', { class: `budget ${v <= max ? 'ok' : 'over'}` }, h('span', null, label), h('b', null, `${fmt(v, unit === 'MB' ? 1 : 0)}${unit}`), h('small', null, ` / ${max}${unit}`), h('div', { class: 'track' }, h('i', { style: { width: `${Math.min(100, (v / max) * 100)}%` } })));
      clear(liveBody,
        h('div', { class: 'kv' },
          [['FPS', fmt(s.fps, 0)], ['Frame', `${fmt(s.frameMs, 2)} ms`], ['Frame p95 / worst (last 240)', `${fmt(p95, 2)} / ${fmt(worst, 2)} ms`], ['Sim', `${fmt(s.simMs, 2)} ms`], ['Render (CPU)', `${fmt(s.renderMs, 2)} ms`], ['GPU (timer query)', w.gpu.supported ? `${fmt(gpuMean, 2)} ms · worst ${fmt(gpuWorst, 2)} (last 240)` : 'not available on this driver'], ['Tier', w.tierId], ['AO', w.tier.ao && !w.transparent ? 'on' : 'off']].map(([k, v]) => h('div', null, h('span', null, k), h('b', null, v))),
        ),
        budget('Triangles', s.triangles, b.sceneTriangles),
        budget('Draw calls', s.calls, b.drawCalls),
        heap ? budget('JS heap', heap / 1048576, b.jsHeapMB, 'MB') : null,
        h('div', { class: 'kv small' }, Object.entries(info).map(([k, v]) => h('div', null, h('span', null, k), h('b', null, String(v))))),
      );
    };
    const drawSpark = () => {
      const width = spark.clientWidth || 360;
      spark.width = width;
      const g = spark.getContext('2d')!;
      g.clearRect(0, 0, width, 60);
      const max = Math.max(20, ...hist);
      g.fillStyle = 'rgba(79,199,122,.18)';
      g.fillRect(0, 60 - (16.7 / max) * 60, width, 1);
      g.strokeStyle = '#6a4fc2';
      g.beginPath();
      hist.forEach((v, i) => {
        const x = (i / 239) * width, y = 60 - (v / max) * 58;
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      });
      g.stroke();
      g.fillStyle = '#8a8195';
      g.font = '10px ui-sans-serif';
      g.fillText(`frame ms (max ${max.toFixed(1)}) · line = 16.7 ms`, 4, 10);
    };

    const tierRow = row('Quality tier', selectField(Object.entries(store.content.desktop.quality.tiers).map(([k, t]) => [k, t.label] as [string, string]), w.tierId, (v) => { w.setQuality(v); toast(`Studio preview tier: ${v}`); }), h('small', { class: 'muted' }, ' preview; the desktop default is in Desktop'));

    // soak runner
    let minutes = 30;
    let startHour = 8;
    const soakOut = h('div');
    const showSoak = (r: SoakReport, file?: string) => {
      const share = Object.entries(r.modeShare).map(([k, v]) => `${k} ${(v * 100).toFixed(0)}%`).join(' · ');
      const ok = r.nanPositions === 0 && r.offNavSamples === 0 && r.neverFired.length === 0;
      clear(soakOut,
        h('div', { class: `issue ${ok ? 'ok' : 'warn'}` }, `${ok ? '✔' : '⚠'} ${r.simMinutes} sim-min (${fmt(r.days, 2)} days) in ${fmt(r.wallMs / 1000, 2)} s wall`),
        h('div', { class: 'kv small' },
          [['Mode share', share], ['Night asleep', `${(r.nightSleepShare * 100).toFixed(0)}%`], ['New behaviour every', `${fmt(r.dayBehaviourEverySec, 1)} s (day)`], ['Face readable while idle', `${(r.facing.readableShare * 100).toFixed(0)}% of ${fmt(r.facing.idleSeconds, 0)} s (${r.facing.settles} settles)`], ['Leaves landed / near it / noticed / walked over', `${r.causal.leavesLanded} / ${r.causal.nearCreature} / ${r.causal.noticed} / ${r.causal.walkedOver}`], ['Sips / ripples', `${r.causal.sips} / ${r.causal.sipRipples}`], ['NaN / off-nav', `${r.nanPositions} / ${r.offNavSamples}`], ['Max particles', r.maxParticles], ['Update ms (max/mean)', `${fmt(r.maxUpdateMs, 2)} / ${fmt(r.meanUpdateMs, 3)}`], ['Never fired', r.neverFired.join(', ') || '—']].map(([k, v]) => h('div', null, h('span', null, String(k)), h('b', null, String(v)))),
        ),
        h('div', { class: 'chips' }, Object.entries(r.counts).sort((a, b) => b[1] - a[1]).map(([k, n]) => h('span', { class: 'badge' }, `${k} ×${n}`))),
        file ? h('p', { class: 'muted small' }, `Saved ${file}`) : null,
      );
    };
    const soakCard = card(
      'Behaviour soak test',
      h('p', { class: 'muted small' }, 'Runs the live world headless-fast (no rendering) and records what the creature did. Use it after behaviour or tile changes.'),
      row('Sim minutes', numberField({ value: minutes, min: 1, max: 240, int: true, onInput: (v) => (minutes = v) })),
      row('Start hour', numberField({ value: startHour, min: 0, max: 24, step: 0.5, onInput: (v) => (startHour = v) })),
      h('div', { class: 'actions' }, button('Run soak', () => {
        clear(soakOut, h('div', { class: 'issue' }, 'Running…'));
        setTimeout(async () => {
          const r = runSoak(w, minutes * 60, { startHour });
          let file: string | undefined;
          try {
            file = (await api.report(`soak-studio-${minutes}min`, r)).file;
          } catch (e) {
            toast(`Report not saved: ${(e as Error).message}`, 'warn');
          }
          showSoak(r, file);
        }, 30);
      }, { kind: 'primary' })),
      soakOut,
    );

    // where the triangles go: counted from the buffers, so it needs no GPU and no frames
    const diagBody = h('div', { class: 'small' });
    const showDiag = () => {
      const d = w.diagnostics();
      const top = Math.max(1, ...d.groups.map((g) => g.triangles));
      clear(diagBody,
        h('table', { class: 'tbl' },
          h('tr', null, ['part of the scene', 'meshes', 'draw calls', 'triangles (k)', 'again in the shadow pass (k)', ''].map((x) => h('th', null, x))),
          d.groups.map((g) => h('tr', null, h('td', null, g.label), h('td', null, String(g.meshes)), h('td', null, String(g.drawCalls)), h('td', null, fmt(g.triangles / 1000, 1)), h('td', null, fmt(g.shadowTriangles / 1000, 1)), h('td', null, h('div', { class: 'track' }, h('i', { style: { width: `${(g.triangles / top) * 100}%` } }))))),
          h('tr', null, h('td', null, h('b', null, 'total')), h('td', null, String(d.total.meshes)), h('td', null, String(d.total.drawCalls)), h('td', null, fmt(d.total.triangles / 1000, 1)), h('td', null, fmt(d.total.shadowTriangles / 1000, 1)), h('td', null, '')),
        ),
        h('p', { class: 'muted' }, `The main pass draws ${fmt(d.total.triangles / 1000, 0)} k triangles${w.tier.shadows ? `; the shadow pass draws ${fmt(d.total.shadowTriangles / 1000, 0)} k more` : ' (shadows are off in this tier)'}${w.tier.ao && !w.transparent ? '; the AO pre-pass redraws every solid occluder once more (ground scatter is flagged out)' : ''}.`),
      );
    };
    showDiag();
    const diagCard = card('Scene diagnostics: where the triangles go', diagBody, h('div', { class: 'actions' }, button('Refresh', showDiag)));

    // desktop perf report (from npm run perf:desktop)
    const deskOut = h('div', { class: 'small' }, h('span', { class: 'muted' }, 'Loading reports/perf-desktop.json…'));
    api.file('reports/perf-desktop.json').then((txt) => {
      const rep = JSON.parse(txt) as { at?: string; machine?: { cpuModel?: string; electron?: string }; window?: { width: number; height: number }; results: { tier: string; phase: string; fps: number; frameMs?: number; frameP95Ms?: number; frameMaxMs?: number; gpuMs?: number | null; cpuPercent?: number; memMB?: number; calls?: number }[] };
      clear(deskOut,
        h('p', { class: 'muted' }, `${rep.at?.slice(0, 16).replace('T', ' ') ?? ''} · ${rep.machine?.cpuModel?.trim() ?? ''} · Electron ${rep.machine?.electron ?? '?'} · window ${rep.window?.width}×${rep.window?.height}`),
        h('table', { class: 'tbl' },
          h('tr', null, ['tier', 'phase', 'fps', 'frame ms', 'p95 ms', 'worst ms', 'GPU ms', 'CPU % (1 core)', 'mem MB', 'calls'].map((x) => h('th', null, x))),
          rep.results.map((r) => h('tr', null, h('td', null, r.tier), h('td', null, r.phase), h('td', null, fmt(r.fps, 1)), h('td', null, fmt(r.frameMs ?? NaN, 2)), h('td', null, fmt(r.frameP95Ms ?? NaN, 2)), h('td', null, fmt(r.frameMaxMs ?? NaN, 2)), h('td', null, fmt(r.gpuMs ?? NaN, 2)), h('td', null, fmt(r.cpuPercent ?? NaN, 2)), h('td', null, fmt(r.memMB ?? NaN, 0)), h('td', null, String(r.calls ?? '–')))),
        ),
      );
    }).catch(() => clear(deskOut, h('span', { class: 'muted' }, 'No desktop report yet: run npm run perf:desktop')));

    let acc = 0;
    ctx.frame((dt) => {
      hist.push(w.stats.frameMs);
      if (hist.length > 240) hist.shift();
      if (Number.isFinite(w.stats.gpuMs)) {
        gpuHist.push(w.stats.gpuMs);
        if (gpuHist.length > 240) gpuHist.shift();
      }
      acc += dt;
      if (acc > 0.25) {
        acc = 0;
        drawLive();
        drawSpark();
      }
    });
    drawLive();
    return h('div', null, card('Live (Studio viewport)', spark, liveBody, tierRow), diagCard, soakCard, card('Desktop window report', deskOut));
  },
};

export const desktopWorkspace: Workspace = {
  id: 'desktop',
  label: 'Desktop & Economy',
  icon: '▭',
  hint: 'Corner-window settings, quality tiers, passive points and the gacha architecture',
  render(ctx) {
    const { store, vp } = ctx;
    const w = vp.world;
    const ledgerBody = h('div');
    const drawLedger = () => {
      const st = w.ledger.state;
      clear(ledgerBody, h('div', { class: 'kv' }, [['Dew points', fmt(st.points, 1)], ['Lifetime', fmt(st.lifetime, 1)], ['Rate / min', fmt(w.ledger.rate, 2)], ['Creatures', st.creatures.length]].map(([k, v]) => h('div', null, h('span', null, String(k)), h('b', null, String(v))))));
    };
    const rollOut = h('div', { class: 'small' });
    const egg = Object.keys(store.content.economy.eggs)[0];
    const rollCard = card(
      'Gacha preview (architecture only)',
      h('p', { class: 'muted small' }, 'Eggs, rarity and colour rolls are data-driven and testable now; the shop/hatch UI comes later.'),
      h('div', { class: 'actions' }, button(`Roll 1000 × ${egg}`, () => {
        const rng = new Rng(Date.now() & 0xffff);
        const rar: Record<string, number> = {};
        const col: Record<string, number> = {};
        for (let i = 0; i < 1000; i++) {
          const r = rollEgg(store.content.economy, egg, rng);
          if (!r) return toast(`Egg "${egg}" has an empty pool`, 'warn');
          rar[r.rarity] = (rar[r.rarity] ?? 0) + 1;
          const c = rollColor(store.content.creature.variants, r.rarity, rng);
          col[c] = (col[c] ?? 0) + 1;
        }
        clear(rollOut, h('div', null, h('b', null, 'Rarity: '), Object.entries(rar).map(([k, n]) => h('span', { class: `badge rarity-${k}` }, `${k} ${(n / 10).toFixed(1)}%`))), h('div', null, h('b', null, 'Colour: '), Object.entries(col).map(([k, n]) => h('span', { class: 'badge' }, `${k} ${(n / 10).toFixed(1)}%`))));
      }, { kind: 'ghost' })),
      rollOut,
    );
    let acc = 0;
    ctx.frame((dt) => {
      acc += dt;
      if (acc > 0.5) {
        acc = 0;
        drawLedger();
      }
    });
    drawLedger();
    return h('div', null,
      card('Desktop preview',
        h('p', { class: 'small' }, 'The desktop window runs the same world from the same content, live-reloading on every save.'),
        h('div', { class: 'actions' },
          h('a', { class: 'btn primary', href: '/desktop.html', target: '_blank' }, 'Open desktop page ↗'),
          h('code', { class: 'cmd' }, 'npm run desktop'),
        ),
        h('p', { class: 'muted small' }, 'npm run desktop opens the real transparent always-on-top corner window (Electron), which reads content/ live from disk.'),
      ),
      card('Passive points (live)', ledgerBody),
      rollCard,
      inspectorCard(store, 'desktop', [], 'desktop.json · window, camera, quality tiers, adaptive frame rate'),
      inspectorCard(store, 'economy', [], 'economy.json · currency, rarities, passive, eggs'),
    );
  },
};

export const dataWorkspace: Workspace = {
  id: 'data',
  label: 'All Data',
  icon: '≡',
  hint: 'Every content section through the schema inspector, with raw JSON',
  render(ctx) {
    const { store } = ctx;
    let key: SectionKey = 'standards';
    const host = h('div');
    const draw = () => {
      const dirty = store.isDirty(key);
      const raw = h('pre', { class: 'raw' }, toFileJSON(store.content[key]));
      clear(host,
        row('Section', selectField(SECTION_KEYS.map((k) => [k, `${k}${store.isDirty(k) ? ' •' : ''}`] as [string, string]), key, (v) => { key = v as SectionKey; draw(); })),
        h('p', { class: 'muted small' }, `content/${CONTENT_FILES[key]} · Bible: ${SECTION_BIBLE[key]} · status ${store.content[key].meta.status} v${store.content[key].meta.version}`),
        dirty ? h('div', { class: 'actions' }, button('Revert unsaved changes', () => { store.revert(key); draw(); }, { kind: 'danger' })) : null,
        inspectorCard(store, key),
        h('details', { class: 'group' }, h('summary', null, 'Canonical JSON (what Save writes)'), raw),
      );
    };
    draw();
    ctx.watch((e) => {
      if ((e.type === 'saved' || (e.type === 'change' && e.origin !== 'inspector' && e.origin !== 'inspector-final')) && host.isConnected) draw();
    });
    return host;
  },
};
