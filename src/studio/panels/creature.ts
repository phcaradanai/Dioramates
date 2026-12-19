/**
 * Creature workspace (identity, proportions, variants, silhouette check) and Animation workspace
 * (clip timeline: scrub / play a clip on the live creature, edit keys, then try it in the world).
 */
import type { StudioCtx, Workspace } from '../ctx.ts';
import { h, card, row, button, selectField, numberField, checkbox, toast, fmt, clear } from '../ui.ts';
import { inspectorCard } from '../inspector.ts';
import { restPose, sampleClip, EASES, type Pose } from '../../core/anim.ts';
import type { ClipDefT } from '../../core/schema.ts';
import type { CreatureAgent } from '../../world/agent.ts';
import { scaleCard } from './scale.ts';
import { creatureLabCard } from '../creatureLab.ts';

function swatch(ctx: StudioCtx, ref: string, title?: string): HTMLElement {
  const pal = ctx.store.content.palette.colors;
  const hex = ref.startsWith('#') ? ref : (pal[ref]?.hex ?? '#ff00ff');
  return h('i', { class: 'sw', style: { background: hex }, title: title ? `${title}: ${ref}` : ref });
}

export const creatureWorkspace: Workspace = {
  id: 'creature',
  label: 'Creature',
  icon: '◕',
  hint: 'Curlet: proportions, face, curl, colour variants and the silhouette test',
  render(ctx) {
    const { store, vp } = ctx;
    const w = vp.world;
    let focus: (string | number)[] = [];
    const agent = (): CreatureAgent | undefined => w.agents[0];

    const viewCard = [
      card(
        'Review views',
        button('Compare body and facial standards', () => ctx.go('creature-standards'), { kind: 'chip' }),
        h('div', { class: 'chips' },
          checkbox(vp.lineupOn, (v) => vp.setLineup(v), 'Variant lineup'),
          checkbox(w.silhouette, (v) => (w.silhouette = v), 'Silhouette (flat ink)'),
          button('Close-up', () => { vp.setLineup(false); vp.setFraming('creature'); }, { kind: 'chip', title: 'Camera follows the creature' }),
          button('Diorama', () => { vp.setLineup(false); vp.setFraming('diorama'); }, { kind: 'chip' }),
        ),
        h('p', { class: 'muted small' }, 'A good silhouette reads as Curlet in flat ink at widget size: pear body, crook curl with its bud, two feet.'),
      ),
      creatureLabCard(ctx),
    ];

    const varBody = h('div');
    const drawVariants = () => {
      const c = store.content.creature;
      const a = agent();
      clear(
        varBody,
        Object.entries(c.variants).map(([id, v]) =>
          h('div', { class: `variant-row ${a?.variant === id ? 'live' : ''}` },
            h('div', { class: 'sws' }, (['body', 'belly', 'feet', 'curl', 'bud', 'cheek', 'eye'] as const).map((k) => swatch(ctx, v.colors[k], k))),
            h('div', { class: 'vname' }, h('b', null, v.label), h('span', { class: `badge rarity-${v.rarity}` }, v.rarity), h('small', { class: 'muted' }, ` ${v.finish}`)),
            h('div', { class: 'vact' },
              button('Show', () => { const ag = agent(); if (ag) w.setCreatureVariant(ag, id); drawVariants(); }, { kind: 'chip', title: 'Preview on the live creature (not saved)' }),
              button('Edit', () => { focus = ['variants', id]; drawInspector(); }, { kind: 'chip' }),
            ),
          ),
        ),
        h('div', { class: 'actions' },
          button('Use shown variant in scene', () => {
            const ag = agent();
            if (!ag) return;
            store.update('scene', `Scene creature → ${ag.variant}`, (d) => {
              const s = d as typeof store.content.scene;
              if (s.creatures[0]) s.creatures[0].variant = ag.variant;
            });
          }, { kind: 'ghost' }),
        ),
      );
    };

    const stdBody = h('div');
    const drawStandards = () => {
      const c = store.content;
      const s = c.standards.creature;
      const b = c.creature.body;
      const sig = c.creature.silhouette;
      const check = (label: string, v: number, [lo, hi]: [number, number]) => h('div', { class: `issue ${v >= lo && v <= hi ? 'ok' : 'error'}` }, `${label} ${fmt(v, 2)}u (standard ${lo}–${hi})`);
      clear(stdBody,
        check('Height', b.height, s.heightRange),
        check('Width', b.width, s.widthRange),
        check('Eye line', c.creature.face.eyeLine, s.eyeLineRange),
        h('div', { class: `issue ${sig.signature.length <= s.maxSignatureFeatures ? 'ok' : 'error'}` }, `Signature features ${sig.signature.length}/${s.maxSignatureFeatures}: ${sig.signature.join(', ')}`),
        h('div', { class: `issue ${sig.details.length <= s.maxDetailFeatures ? 'ok' : 'error'}` }, `Detail features ${sig.details.length}/${s.maxDetailFeatures}`),
      );
    };

    const inspHost = h('div');
    const drawInspector = () => {
      const focusOpts: [string, string][] = [['', 'Whole creature'], ['body', 'Body'], ['face', 'Face'], ['curl', 'Curl'], ['feet', 'Feet'], ['motion', 'Motion'], ['personality', 'Personality'], ...Object.keys(store.content.creature.variants).map((v) => [`variants.${v}`, `Variant: ${v}`] as [string, string])];
      clear(inspHost,
        row('Focus', selectField(focusOpts, focus.join('.'), (v) => { focus = v ? v.split('.') : []; drawInspector(); })),
        inspectorCard(store, 'creature', focus),
      );
    };

    drawVariants();
    drawStandards();
    drawInspector();
    ctx.watch((e) => {
      if (e.type === 'change' && (e.key === 'creature' || e.key === 'palette' || e.key === 'scene')) {
        drawVariants();
        drawStandards();
      }
      if (e.type === 'change' && e.key === 'standards') drawStandards();
    });
    ctx.own(() => (w.silhouette = false));
    return h('div', null, viewCard, scaleCard(ctx), card('Colour variants', varBody), card('Proportion standards', stdBody), inspHost);
  },
};

// ───────────────────────────────────────────────────────────── animation

export const animationWorkspace: Workspace = {
  id: 'animation',
  label: 'Animation',
  icon: '◷',
  hint: 'Clip timelines: scrub, play and edit keys on the live creature',
  render(ctx) {
    const { store, vp } = ctx;
    const w = vp.world;
    const clips = () => store.content.animation.clips;
    let clipId = Object.keys(clips()).includes('wave') ? 'wave' : Object.keys(clips())[0];
    let t = 0;
    let playing = true;
    let rate = 1;
    let preview = true;
    let selKey: { ch: string; i: number } | null = null;
    /** private copy of the clip while a key is being dragged (the store is only written on release) */
    let workClip: ClipDefT | null = null;
    const agent = () => w.agents[0];
    const curClip = (): ClipDefT | undefined => workClip ?? clips()[clipId];

    const setPreview = (on: boolean) => {
      preview = on;
      const a = agent();
      if (!a) return;
      a.paused = on;
      if (on) a.stop();
      else a.poseOverride = null;
    };

    // timeline canvas
    const cv = h('canvas', { class: 'timeline', height: 10 }) as HTMLCanvasElement;
    const LABEL = 128, ROW = 17, TOP = 18;
    const geom = () => {
      const clip = curClip();
      const chans = clip ? Object.keys(clip.tracks) : [];
      const width = cv.clientWidth || 360;
      return { clip, chans, width, x: (tt: number) => LABEL + (tt / (clip?.duration || 1)) * (width - LABEL - 8) };
    };
    const drawTimeline = () => {
      const { clip, chans, width, x } = geom();
      const dpr = window.devicePixelRatio || 1;
      const height = TOP + chans.length * ROW + 6;
      cv.width = width * dpr;
      cv.height = height * dpr;
      cv.style.height = `${height}px`;
      const g = cv.getContext('2d')!;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, width, height);
      if (!clip) return;
      g.font = '11px ui-sans-serif, system-ui';
      // ruler
      g.fillStyle = '#8a8195';
      const step = clip.duration > 3 ? 0.5 : 0.25;
      for (let s = 0; s <= clip.duration + 1e-6; s += step) {
        g.fillRect(x(s), TOP - 6, 1, 5);
        g.fillText(s.toFixed(2).replace(/0$/, ''), x(s) + 2, TOP - 8);
      }
      chans.forEach((ch, r) => {
        const y = TOP + r * ROW;
        g.fillStyle = r % 2 ? '#f6f1ea' : '#efe8de';
        g.fillRect(0, y, width, ROW);
        g.fillStyle = '#4a4256';
        g.fillText(store.content.animation.channels[ch]?.label ?? ch, 6, y + 12);
        const keys = clip.tracks[ch];
        // curve preview (normalised to the channel range)
        const chDef = store.content.animation.channels[ch];
        const lo = chDef?.min ?? -1, hi = chDef?.max ?? 1;
        g.strokeStyle = 'rgba(120,96,180,0.45)';
        g.beginPath();
        for (let px = LABEL; px <= width - 8; px += 3) {
          const tt = ((px - LABEL) / (width - LABEL - 8)) * clip.duration;
          const v = sampleClip({ ...clip, tracks: { [ch]: keys } }, tt)[ch];
          const yy = y + ROW - 3 - ((v - lo) / (hi - lo || 1)) * (ROW - 6);
          if (px === LABEL) g.moveTo(px, yy);
          else g.lineTo(px, yy);
        }
        g.stroke();
        keys.forEach((k, i) => {
          const kx = x(k[0]);
          const isSel = selKey?.ch === ch && selKey.i === i;
          g.fillStyle = isSel ? '#ff8a3d' : '#6a4fc2';
          g.beginPath();
          g.moveTo(kx, y + 3);
          g.lineTo(kx + 5, y + ROW / 2);
          g.lineTo(kx, y + ROW - 3);
          g.lineTo(kx - 5, y + ROW / 2);
          g.fill();
        });
      });
      // events
      for (const ev of clip.events ?? []) {
        g.fillStyle = '#e0457b';
        g.fillRect(x(ev.t) - 1, TOP - 2, 2, chans.length * ROW + 4);
      }
      // playhead
      g.fillStyle = '#ff8a3d';
      g.fillRect(x(t) - 1, 0, 2, height);
    };
    const hitKey = (mx: number, my: number) => {
      const { clip, chans, x } = geom();
      if (!clip) return null;
      const r = Math.floor((my - TOP) / ROW);
      const ch = chans[r];
      if (!ch) return null;
      const keys = clip.tracks[ch];
      let best = -1, bd = 7;
      keys.forEach((k, i) => {
        const d = Math.abs(x(k[0]) - mx);
        if (d < bd) { bd = d; best = i; }
      });
      return best >= 0 ? { ch, i: best } : null;
    };
    let dragKey: { ch: string; i: number; moved: boolean } | null = null;
    cv.addEventListener('pointerdown', (e) => {
      const r = cv.getBoundingClientRect();
      const mx = e.clientX - r.left, my = e.clientY - r.top;
      const k = hitKey(mx, my);
      const { clip, width } = geom();
      if (k) {
        selKey = k;
        dragKey = { ...k, moved: false };
        workClip = structuredClone(clips()[clipId]);
        cv.setPointerCapture(e.pointerId);
        drawKeyEditor();
      } else if (clip) {
        t = Math.max(0, Math.min(clip.duration, ((mx - LABEL) / (width - LABEL - 8)) * clip.duration));
        playing = false;
        drawControls();
      }
      drawTimeline();
    });
    cv.addEventListener('pointermove', (e) => {
      if (!dragKey || !workClip) return;
      const { width } = geom();
      const clip = workClip;
      const r = cv.getBoundingClientRect();
      const nt = Math.max(0, Math.min(clip.duration, ((e.clientX - r.left - LABEL) / (width - LABEL - 8)) * clip.duration));
      dragKey.moved = true;
      const keys = clip.tracks[dragKey.ch];
      keys[dragKey.i] = [Math.round(nt * 100) / 100, ...keys[dragKey.i].slice(1)] as (typeof keys)[number];
      t = nt;
      drawTimeline();
    });
    cv.addEventListener('pointerup', () => {
      if (!dragKey) return;
      const d = dragKey;
      const work = workClip;
      dragKey = null;
      workClip = null;
      if (!d.moved || !work) return drawTimeline();
      const keys = [...work.tracks[d.ch]].sort((a, b) => a[0] - b[0]);
      const r = store.set('animation', ['clips', clipId, 'tracks', d.ch], keys, { label: `Move key ${d.ch}` });
      if (!r.ok) toast(r.error, 'error');
      selKey = null;
      drawKeyEditor();
      drawTimeline();
    });

    const keyBody = h('div');
    const drawKeyEditor = () => {
      const clip = clips()[clipId];
      const k = selKey && clip?.tracks[selKey.ch]?.[selKey.i];
      if (!selKey || !k) return void clear(keyBody, h('p', { class: 'muted small' }, 'Click a key (◆) to edit it; drag it to retime. Click the timeline to scrub.'));
      const { ch, i } = selKey;
      const chDef = store.content.animation.channels[ch];
      const commitKey = (nk: (number | string)[]) => {
        const r = store.set('animation', ['clips', clipId, 'tracks', ch, i], nk, { label: `Key ${ch}[${i}]` });
        if (!r.ok) toast(r.error, 'error');
      };
      clear(keyBody,
        row('Channel', h('b', null, chDef?.label ?? ch), h('small', { class: 'muted' }, ` key ${i + 1}/${clip.tracks[ch].length}`)),
        row('Time s', numberField({ value: k[0], min: 0, max: clip.duration, step: 0.01, onInput: (v, final) => final && commitKey([v, k[1], ...(k[2] ? [k[2]] : [])]) })),
        row('Value', numberField({ value: k[1], min: chDef?.min, max: chDef?.max, step: 0.01, onInput: (v, final) => final && commitKey([k[0], v, ...(k[2] ? [k[2]] : [])]) })),
        row('Ease in', selectField(Object.keys(EASES), (k[2] as string) ?? 'linear', (v) => commitKey(v === 'linear' ? [k[0], k[1]] : [k[0], k[1], v]))),
        h('div', { class: 'actions' },
          button('Add key at playhead', () => {
            const keys = [...clip.tracks[ch], [Math.round(t * 100) / 100, sampleClip(clip, t)[ch]] as [number, number]].sort((a, b) => a[0] - b[0]);
            store.set('animation', ['clips', clipId, 'tracks', ch], keys, { label: `Add key ${ch}` });
          }, { kind: 'ghost' }),
          button('Delete key', () => {
            if (clip.tracks[ch].length <= 1) return toast('A track needs at least one key', 'warn');
            store.set('animation', ['clips', clipId, 'tracks', ch], clip.tracks[ch].filter((_, j) => j !== i), { label: `Delete key ${ch}` });
            selKey = null;
          }, { kind: 'danger' }),
        ),
      );
    };

    const ctlBody = h('div');
    const drawControls = () => {
      const clip = clips()[clipId];
      clear(ctlBody,
        row('Clip', selectField(Object.keys(clips()), clipId, (v) => { clipId = v; t = 0; selKey = null; playing = true; drawAll(); })),
        clip?.description ? h('p', { class: 'muted small' }, clip.description) : null,
        row('Playback',
          button(playing ? '❚❚' : '▶', () => { playing = !playing; drawControls(); }, { kind: 'chip', title: 'Play / pause the preview' }),
          button('⏮', () => { t = 0; drawTimeline(); }, { kind: 'chip' }),
          h('code', { class: 'val' }, `${t.toFixed(2)} / ${clip?.duration.toFixed(2)}s${clip?.loop ? ' ⟳' : ''}`),
        ),
        row('Speed', numberField({ value: rate, min: 0.1, max: 2, step: 0.05, onInput: (v) => (rate = v) })),
        row('Preview', checkbox(preview, (v) => setPreview(v), 'Pose the creature from this clip (brain paused)')),
        h('div', { class: 'actions' }, button('Play in world (blended)', () => { setPreview(false); drawControls(); agent()?.anim.play(clipId); }, { kind: 'primary', title: 'Hand the clip to the runtime animator with blending and procedural layers' })),
      );
    };

    const inspHost = h('div');
    const drawInspector = () => clear(inspHost, inspectorCard(store, 'animation', ['clips', clipId], `Clip · ${clipId}`), inspectorCard(store, 'animation', ['procedural'], 'Procedural layers (breath, blink, springs)'));

    const drawAll = () => {
      drawControls();
      drawTimeline();
      drawKeyEditor();
      drawInspector();
    };

    let uiAcc = 0;
    ctx.frame((dt) => {
      const clip = curClip();
      const a = agent();
      if (!clip || !a) return;
      if (playing && !dragKey) {
        t += dt * rate;
        if (t > clip.duration) t = clip.loop ? t % clip.duration : (playing = false, clip.duration);
      }
      if (preview) {
        const pose: Pose = restPose(store.content.animation);
        sampleClip(clip, t, pose);
        a.poseOverride = pose;
        if (vp.paused) a.rig.applyPose(pose, w.night);
      }
      uiAcc += dt;
      if (uiAcc > 1 / 30) {
        uiAcc = 0;
        drawTimeline();
        const code = ctlBody.querySelector('code.val');
        if (code) code.textContent = `${t.toFixed(2)} / ${clip.duration.toFixed(2)}s${clip.loop ? ' ⟳' : ''}`;
      }
    });
    ctx.watch((e) => {
      if (e.type === 'change' && e.key === 'animation' && e.origin !== 'inspector') {
        drawTimeline();
        drawKeyEditor();
      }
    });
    ctx.own(() => {
      const a = agent();
      if (a) {
        a.poseOverride = null;
        a.paused = false;
      }
    });
    setPreview(true);
    vp.setFraming('creature');
    queueMicrotask(drawAll);
    return h('div', null, card('Clip', ctlBody), card('Timeline', cv, keyBody), inspHost);
  },
};
