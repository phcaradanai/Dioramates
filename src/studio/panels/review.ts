/**
 * Review workspace (approval workflow) and Bible workspace (docs, decisions, references, golden refs,
 * screenshots, reports, side-by-side comparison).
 *
 * Approval is a HUMAN action: the approve buttons here are the only UI path to /api/approve and
 * /api/candidates/:id/approve. Agents create candidates; they never approve (AGENTS.md rule 2).
 */
import { marked } from 'marked';
import type { StudioCtx, Workspace } from '../ctx.ts';
import { h, card, row, button, selectField, textField, checkbox, toast, ask, clear } from '../ui.ts';
import { api, type CandidateRecord, type SectionStatus } from '../api.ts';
import { SECTION_KEYS } from '../../core/content.ts';
import type { SectionKey } from '../../core/schema.ts';
import { HOURS, sceneShot, sceneShots, creatureShots, treeVariantShots, creatureTurntable, aoProbeShots, motionStrip, leafNoticeStrip, contactSheet, type Shot } from '../captures.ts';

const KINDS = ['scene', 'tiles', 'creature', 'animation', 'behavior', 'lighting', 'palette', 'objects', 'desktop', 'other'];

export const reviewWorkspace: Workspace = {
  id: 'review',
  label: 'Review & Approval',
  icon: '✓',
  hint: 'Candidates with screenshots, human approval, drift between working and approved',
  render(ctx) {
    const { store } = ctx;

    // ── status of every section ─────────────────────────────
    const statusBody = h('div', null, h('p', { class: 'muted' }, 'Loading…'));
    const loadStatus = async () => {
      try {
        const { sections, log } = await api.status();
        clear(statusBody,
          h('table', { class: 'tbl' },
            h('tr', null, ['section', 'status', 'v', 'approved', ''].map((x) => h('th', null, x))),
            sections.map((s: SectionStatus) =>
              h('tr', null,
                h('td', null, s.key, store.isDirty(s.key) ? h('b', { class: 'dirty-dot', title: 'unsaved edits in the Studio' }, ' •') : null),
                h('td', null, h('span', { class: `badge status-${s.status}` }, s.status)),
                h('td', null, String(s.version)),
                h('td', null, s.approvedAt ? h('span', { title: s.approvedAt }, s.drift ? h('b', { class: 'bad' }, 'drifted') : 'current') : h('span', { class: 'muted' }, 'never')),
                h('td', null, button('Approve…', () => approveSection(ctx, s.key, loadStatus), { kind: 'chip', title: 'Human decision: snapshot this section as the production standard', disabled: store.isDirty(s.key) || (s.status === 'approved' && !s.drift) })),
              ),
            ),
          ),
          log.length
            ? h('details', { class: 'group' }, h('summary', null, `Approval log (${log.length})`), [...log].reverse().map((l) => h('div', { class: 'small' }, `${l.at.slice(0, 16).replace('T', ' ')} · ${l.section} v${l.version} · ${l.by}: ${l.note}`)))
            : h('p', { class: 'muted small' }, 'Nothing has been approved yet: everything is a provisional candidate until a human approves it here.'),
        );
      } catch (e) {
        clear(statusBody, h('div', { class: 'issue error' }, `Status unavailable: ${(e as Error).message}`));
      }
    };

    // ── create a candidate ──────────────────────────────────
    let title = '';
    let kind = 'scene';
    let notes = '';
    const include = new Set<SectionKey>(store.dirtyKeys());
    const shots: { name: string; url: string }[] = [];
    const shotsEl = h('div', { class: 'shots' });
    const drawShots = () => clear(shotsEl, shots.map((s, i) => h('figure', null, h('img', { src: s.url }), h('figcaption', null, s.name, ' ', button('✕', () => { shots.splice(i, 1); drawShots(); }, { kind: 'chip' })))));
    const capture = (name: string) => {
      shots.push({ name, url: ctx.vp.captureClean() });
      drawShots();
    };
    const captureAt = (name: string, hour: number) => {
      shots.push(sceneShot(ctx.vp, name, hour));
      drawShots();
    };
    const addSet = (set: Shot[], extraNotes?: string) => {
      shots.push(...set);
      if (extraNotes) notes = notes ? `${notes}\n${extraNotes}` : extraNotes;
      drawShots();
      toast(`Added ${set.length} screenshot(s)`, 'ok');
    };
    /** A contact sheet of many frames as one attachment (a turntable, a motion strip, a sequence). */
    const addSheet = async (name: string, set: Shot[], cols: number, cell: [number, number], extraNotes?: string) => {
      shots.push({ name, url: await contactSheet(set, { cols, cell }) });
      if (extraNotes) notes = notes ? `${notes}\n${extraNotes}` : extraNotes;
      drawShots();
      toast(`Added ${name} (${set.length} frames)`, 'ok');
    };
    // before / after: pin the current view, change something, then add the pair as one side-by-side image
    let pinned: Shot | null = null;
    const pinnedLabel = h('span', { class: 'muted small' }, 'nothing pinned');
    const BA: [number, number] = [640, 400];
    const pinBefore = () => {
      pinned = { name: 'before', url: ctx.vp.captureSized(BA[0], BA[1]) };
      pinnedLabel.textContent = `pinned at ${new Date().toLocaleTimeString()}`;
    };
    const addBeforeAfter = async () => {
      if (!pinned) return toast('Pin “before” first', 'warn');
      const after = { name: 'after', url: ctx.vp.captureSized(BA[0], BA[1]) };
      await addSheet(`before-after-${shots.length + 1}`, [pinned, after], 2, BA);
    };
    const secBoxes = h('div', { class: 'chips' }, SECTION_KEYS.map((k) => checkbox(include.has(k), (v) => (v ? include.add(k) : include.delete(k)), k)));
    const createCard = card(
      'New candidate',
      h('p', { class: 'muted small' }, 'Bundle the current Studio state of chosen sections with screenshots for a human decision. Creating a candidate never changes the standard.'),
      row('Title', textField(title, (v) => (title = v), { placeholder: 'e.g. Golden forest glade, look-dev pass 2' })),
      row('Kind', selectField(KINDS, kind, (v) => (kind = v))),
      row('Notes', textField(notes, (v) => (notes = v), { multiline: true, placeholder: 'What changed and what to look at' })),
      row('Sections', secBoxes),
      row('Screens', h('div', { class: 'chips' },
        button('Capture view', () => capture(`view-${shots.length + 1}`), { kind: 'chip' }),
        button('Day', () => captureAt('day', HOURS.day), { kind: 'chip' }),
        button('Golden hour', () => captureAt('golden-hour', HOURS.goldenHour), { kind: 'chip' }),
        button('Night', () => captureAt('night', HOURS.night), { kind: 'chip' }),
      )),
      row('Sets', h('div', { class: 'chips' },
        button('Scene set', () => addSet(sceneShots(ctx.vp)), { kind: 'chip', title: 'Day, golden hour, night and the nav/seam validation overlay at 1280×800' }),
        button('Creature set', () => addSet(creatureShots(ctx.vp)), { kind: 'chip', title: 'Variant lineup, silhouette lineup, portrait day and night glow' }),
        button('Tree variants', () => { const r = treeVariantShots(ctx.vp, store); addSet(r.shots, r.notes); }, { kind: 'chip', title: 'The same slot in each tree variant, plus the nav-compatibility check' }),
        button('Turntable', () => void addSheet('turntable', creatureTurntable(ctx.vp, { size: [320, 240] }), 3, [320, 240]), { kind: 'chip', title: 'The creature from six fixed cameras (front, two three-quarters, side, back, top): the multi-angle check' }),
        button('AO probe', () => addSet(aoProbeShots(ctx.vp)), { kind: 'chip', title: 'The final frame next to the AO pass’s own buffers, halo forced on: the regression image for the rectangle artifact' }),
        button('Motion strip', () => {
          const m = motionStrip(ctx.vp);
          if (!m) return toast('No straight walkable run in this scene', 'warn');
          void addSheet('motion-strip', m.shots, 4, [340, 255], `Motion strip: ${m.note}. Planted-foot drift per frame ${m.plantedDriftMax.toFixed(4)} u against a body step of ${m.bodyStepMean.toFixed(4)} u (${((m.plantedDriftMax / Math.max(1e-9, m.bodyStepMean)) * 100).toFixed(0)} %); start delay ${m.startDelay.toFixed(2)} s.`);
        }, { kind: 'chip', title: 'A real start, walk and stop photographed from the side, with the planted-foot measurement' }),
        button('Leaf sequence', () => {
          const s = leafNoticeStrip(ctx.vp);
          if (!s) return toast('No creature in the scene', 'warn');
          void addSheet('leaf-sequence', s.shots, 4, [340, 255], `Leaf sequence (ring = where the leaf comes down): ${s.note}; landed at ${s.landedAt.toFixed(1)} s, faced it at ${s.facedAt.toFixed(1)} s.`);
        }, { kind: 'chip', title: 'A leaf is let go beside the creature: it lands, is noticed, and the creature walks over and sniffs it' }),
      )),
      row('Before / after', h('div', { class: 'chips' },
        button('Pin “before”', pinBefore, { kind: 'chip', title: 'Remember the current view' }),
        button('Add before/after', () => void addBeforeAfter(), { kind: 'chip', title: 'Photograph the same view now and attach the pair side by side' }),
        pinnedLabel,
      )),
      shotsEl,
      h('div', { class: 'actions' }, button('Create candidate', async () => {
        if (!title.trim()) return toast('Give the candidate a title', 'warn');
        if (!include.size && !shots.length) return toast('Include at least one section or screenshot', 'warn');
        const sections: Partial<Record<SectionKey, unknown>> = {};
        for (const k of include) sections[k] = store.content[k];
        try {
          const rec = await api.createCandidate({ title, kind, notes, sections, screenshots: Object.fromEntries(shots.map((s) => [s.name, s.url])) });
          toast(`Candidate ${rec.id} created`, 'ok');
          shots.length = 0;
          drawShots();
          loadCandidates();
        } catch (e) {
          toast((e as Error).message, 'error', 6000);
        }
      }, { kind: 'primary' })),
    );

    // ── candidates ──────────────────────────────────────────
    const candBody = h('div', null, h('p', { class: 'muted' }, 'Loading…'));
    let showDecided = false;
    const candView = (c: CandidateRecord, base: string, open: boolean) =>
      h('div', { class: `cand status-${c.status}` },
        h('div', { class: 'cand-head' }, h('b', null, c.title), h('span', { class: `badge status-${c.status}` }, c.status), h('small', { class: 'muted' }, ` ${c.kind} · ${c.createdAt.slice(0, 16).replace('T', ' ')} · ${c.createdBy}`)),
        c.notes ? h('p', { class: 'small' }, c.notes) : null,
        Object.keys(c.sections).length ? h('div', { class: 'chips' }, Object.keys(c.sections).map((k) => h('span', { class: 'badge' }, k))) : null,
        c.screenshots.length ? h('div', { class: 'shots' }, c.screenshots.map((s) => h('figure', { onclick: () => ctx.compare(`/${base}/${c.id}/${s}`, `${c.title} · ${s}`), title: 'Compare with the live viewport' }, h('img', { src: `/${base}/${c.id}/${s}`, loading: 'lazy' }), h('figcaption', null, s)))) : null,
        c.reason ? h('p', { class: 'small muted' }, `${c.status === 'rejected' ? 'Reason' : 'Note'}: ${c.reason}`) : null,
        open
          ? h('div', { class: 'actions' },
              button('Load into Studio', () => loadIntoStudio(ctx, c), { kind: 'ghost', title: 'Apply its sections to the working copy (unsaved; undoable)' }),
              button('Reject…', async () => {
                const reason = await ask(`Reject "${c.title}"? Reason:`, { multiline: true, confirm: 'Reject', danger: true });
                if (reason === null) return;
                try {
                  await api.rejectCandidate(c.id, reason || 'no reason given');
                  toast('Rejected', 'ok');
                  loadCandidates();
                } catch (e) {
                  toast((e as Error).message, 'error');
                }
              }, { kind: 'danger' }),
              button('Approve…', async () => {
                const note = await ask(`Approve "${c.title}" as the production standard? Its sections become approved and its screenshots become Golden References. Note:`, { multiline: true, confirm: 'Approve (human decision)' });
                if (note === null) return;
                try {
                  await api.approveCandidate(c.id, note || 'approved');
                  toast('Approved: now a production standard', 'ok');
                  loadCandidates();
                  loadStatus();
                } catch (e) {
                  toast((e as Error).message, 'error', 6000);
                }
              }, { kind: 'primary', title: 'Human decision only' }),
            )
          : null,
      );
    const loadCandidates = async () => {
      try {
        const l = await api.candidates();
        clear(candBody,
          l.candidates.length ? l.candidates.map((c) => candView(c, 'candidates', true)) : h('p', { class: 'muted' }, 'No open candidates.'),
          h('div', { class: 'actions' }, checkbox(showDecided, (v) => { showDecided = v; loadCandidates(); }, `show decided (${l.approved.length} approved, ${l.rejected.length} rejected)`)),
          showDecided ? [...l.approved.map((c) => candView(c, 'approved/candidates', false)), ...l.rejected.map((c) => candView(c, 'rejected', false))] : null,
        );
      } catch (e) {
        clear(candBody, h('div', { class: 'issue error' }, (e as Error).message));
      }
    };

    loadStatus();
    loadCandidates();
    ctx.watch((e) => {
      if (e.type === 'saved') loadStatus();
    });
    return h('div', null, card('Open candidates', candBody), createCard, card('Sections: working vs approved', statusBody));
  },
};

async function approveSection(ctx: StudioCtx, key: SectionKey, after: () => void): Promise<void> {
  const note = await ask(`Approve the saved working copy of "${key}" as the production standard? This is a human decision. Note:`, { multiline: true, confirm: 'Approve (human decision)' });
  if (note === null) return;
  try {
    await api.approveSection(key, note || 'approved');
    toast(`${key} approved`, 'ok');
    after();
  } catch (e) {
    toast((e as Error).message, 'error', 6000);
  }
}

function loadIntoStudio(ctx: StudioCtx, c: CandidateRecord): void {
  let n = 0;
  for (const [k, v] of Object.entries(c.sections)) {
    const r = ctx.store.replace(k as SectionKey, v, { label: `Load ${k} from candidate` });
    if (r.ok) n++;
    else toast(`${k}: ${r.error}`, 'error');
  }
  toast(`Loaded ${n} section(s) from "${c.title}": review, then Save or Undo`, 'ok', 5000);
}

// ───────────────────────────────────────────────────────────── bible & references

export const bibleWorkspace: Workspace = {
  id: 'bible',
  label: 'Bible & References',
  icon: '❖',
  hint: 'The Master Bible, decisions (ADRs), reference images and side-by-side comparison',
  wide: true,
  render(ctx) {
    const listBody = h('div', null, h('p', { class: 'muted' }, 'Loading library…'));
    const docBody = h('article', { class: 'doc' });
    const openDoc = async (path: string) => {
      try {
        const md = await api.file(path);
        docBody.innerHTML = await marked.parse(md);
        docBody.prepend(h('p', { class: 'muted small' }, path));
        // in-doc links to other Bible files open here
        docBody.querySelectorAll('a[href$=".md"]').forEach((a) =>
          a.addEventListener('click', (e) => {
            e.preventDefault();
            const href = (a as HTMLAnchorElement).getAttribute('href')!;
            const base = path.split('/').slice(0, -1);
            for (const part of href.split('/')) {
              if (part === '..') base.pop();
              else if (part !== '.') base.push(part);
            }
            openDoc(base.join('/'));
          }),
        );
        docBody.scrollIntoView({ block: 'start', behavior: 'smooth' });
      } catch (e) {
        docBody.textContent = (e as Error).message;
      }
    };
    api.library().then((lib) => {
      const thumbs = (dir: string, files: string[], empty: string) =>
        files.length ? h('div', { class: 'shots' }, files.map((f) => h('figure', { onclick: () => ctx.compare(`/${dir}/${f}`, f), title: 'Compare beside the live viewport' }, h('img', { src: `/${dir}/${f}`, loading: 'lazy' }), h('figcaption', null, f)))) : h('p', { class: 'muted small' }, empty);
      clear(listBody,
        card('Master Bible', lib.bible.length ? h('div', { class: 'doclist' }, lib.bible.map((f) => button(f.replace(/\.md$/, ''), () => openDoc(`bible/${f}`), { kind: 'chip' }))) : h('p', { class: 'muted' }, 'No Bible chapters yet.')),
        card('Decisions (ADRs)', lib.decisions.length ? h('div', { class: 'doclist' }, lib.decisions.map((f) => button(f.replace(/\.md$/, ''), () => openDoc(`bible/decisions/${f}`), { kind: 'chip' }))) : h('p', { class: 'muted' }, 'No decisions recorded yet.')),
        card('Mood references (third-party: qualities only, never designs)', thumbs('assets/references', lib.references, 'No references.')),
        card('Golden References (approved)', thumbs('assets/golden', lib.golden, 'None yet: approving a candidate with screenshots creates them.')),
        card('Screenshots', thumbs('reports/screenshots', lib.screenshots, 'No screenshots yet.')),
        card('Reports', h('div', { class: 'doclist' }, lib.reports.map((f) => button(f, async () => {
          const txt = await api.file(`reports/${f}`);
          clear(docBody, h('p', { class: 'muted small' }, `reports/${f}`), h('pre', { class: 'raw' }, txt));
          docBody.scrollIntoView({ block: 'start', behavior: 'smooth' });
        }, { kind: 'chip' })))),
      );
      const first = lib.bible.find((f) => f.toLowerCase() === 'readme.md') ?? lib.bible[0];
      if (first) openDoc(`bible/${first}`);
    }).catch((e) => clear(listBody, h('div', { class: 'issue error' }, (e as Error).message)));
    return h('div', null, listBody, docBody);
  },
};
