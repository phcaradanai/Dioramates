/**
 * Player UI overlay (WP-B): the DOM layer over the transparent desktop canvas. `mountPlayerUi` builds
 * it once from a `PlayerApi`; `playerApiFor` picks WP-A's `world.player` when it exists and otherwise
 * the fake stub (dev preview + tests).
 *
 * Technique adaptations (C:/Users/phcar/game-learning/technic — MP4s without transcripts and no
 * ffmpeg in this environment, so segments could not be watched; each maps the technique family named
 * in the video title):
 *   egg progress bars ..... video 2 (health bar) + 9/12 (level-up): eased fill, label matches the bar.
 *   hatch sequence ....... video 28 (spawn presentation): anticipation (wobble) before the burst;
 *                          video 18 (reward reveal): egg → name → rarity badge reading order.
 *   rare flourish ........ video 5 (entrance presentation): an earned ring + shine for rarity ≥ rare.
 *   shop copy ............ video 13 (IAP feel worth it): what you get, no timers, no scarcity.
 *   emote lines .......... video 16 (living dialogue): one short line reacting to the moment.
 *   panel/button motion .. animation-systems skill: 120–260 ms ease-out, transform+opacity only,
 *                          prefers-reduced-motion collapses to instant state.
 *   audio ................ build-game-audio-feedback skill: one small cue per confirmed action,
 *                          unlock-on-gesture, mute setting, capped simultaneous voices.
 */
import * as THREE from 'three';
import type { CreatureEntry, OnboardingStep, OwnedRewardView, PlayerApi, PlayerEvent, PlayerResult, PlayerSettings, PlayerView } from '../../core/playerApi.ts';
import type { PocketWorld } from '../../world/world.ts';
import { createFakeApi, type FakePlayerApi } from './fakeApi.ts';
import {
  DOCK, type PanelId, affordState, collectionStats, eggProgress, eggSummary, emoteLine, fmtClock, fmtOffline,
  fmtPoints, fmtRate, frameLimitChoices, hatchCard, namedGreeting, onboardingCard, placementCellKey, qualityChoices, rarityRank,
  shopSections, sortCollectionSlots,
} from './viewModel.ts';
import './ui.css';

interface DesktopBridge {
  setHit(hit: boolean): void;
  saveSettings(patch: Record<string, unknown>): void;
  onSettings(cb: (s: Record<string, unknown>) => void): () => void;
  onUiOpen(cb: (d: { panel: string }) => void): () => void;
}

/** The shipped API is WP-A's `PocketWorld.player`; the fake stub stays for dev preview and tests. */
export function playerApiFor(world: PocketWorld): PlayerApi {
  if (world.player) return world.player;
  const speed = Number(new URLSearchParams(location.search).get('speed')) || 1;
  const fake = createFakeApi(world.content, { speed });
  // dev/test hook: `window.pbFakeApi.view()` / `.stageOffline(...)` / `.advance(...)` from the console
  (window as unknown as { pbFakeApi?: FakePlayerApi }).pbFakeApi = fake;
  return fake;
}

const DEW_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5C6 4.4 3.6 6.9 3.6 9.8a4.4 4.4 0 0 0 8.8 0C12.4 6.9 10 4.4 8 1.5z"/></svg>';
const REDUCED = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = ''): HTMLElementTagNameMap[K] => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  return n;
};

// ───────────────────────────────────────────── audio: one soft cue per confirmed action
let audio: AudioContext | null = null;
let voices = 0;
document.addEventListener('pointerdown', () => {
  if (!audio) {
    try {
      audio = new AudioContext();
    } catch {
      audio = null;
    }
  }
  audio?.resume().catch(() => {});
}, { once: true });

function tone(freq: number, at: number, dur = 0.12, type: OscillatorType = 'sine', gain = 0.045): void {
  if (!audio || voices >= 6) return;
  const t = audio.currentTime + at;
  const osc = audio.createOscillator();
  const env = audio.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(gain, t + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  osc.connect(env).connect(audio.destination);
  osc.addEventListener('ended', () => (voices--));
  voices++;
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

// ───────────────────────────────────────────── mount
export function mountPlayerUi(world: PocketWorld, api: PlayerApi): void {
  const desktop = (window as unknown as { pbDesktop?: DesktopBridge }).pbDesktop ?? null;
  const content = world.content;
  const rarities = content.economy.rarities;
  const rarityOrders: Record<string, number> = Object.fromEntries(Object.entries(rarities).map(([k, r]) => [k, r.order]));

  // ── static DOM
  const root = el('div', '');
  root.id = 'pb-ui';
  for (const [k, r] of Object.entries(rarities)) {
    const hex = content.palette.colors[`rarity_${k}`]?.hex;
    if (hex) root.style.setProperty(`--pb-r-${k}`, hex);
  }
  root.style.setProperty('--pb-dew', content.palette.colors.dew?.hex ?? '#8fd8f0');

  const pill = el('div', 'pb-pill pb-panel');
  pill.setAttribute('role', 'status');
  pill.innerHTML = `${DEW_ICON}<b>0</b><small></small><span class="pb-eggbars"></span>`;
  const $points = pill.querySelector('b')!;
  const $rate = pill.querySelector('small')!;
  const $eggBars = pill.querySelector('.pb-eggbars')!;

  const dock = el('div', 'pb-dock pb-panel');
  dock.setAttribute('role', 'toolbar');
  dock.setAttribute('aria-label', 'Pocket Biomes panels');
  const dockButtons = new Map<PanelId, HTMLButtonElement>();
  for (const d of DOCK) {
    const b = el('button');
    b.textContent = d.label;
    b.setAttribute('aria-label', d.label); // badge dots must not change the button's name
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => togglePanel(d.id));
    dock.appendChild(b);
    dockButtons.set(d.id, b);
  }

  const sheet = el('div', 'pb-sheet pb-panel');
  sheet.setAttribute('role', 'dialog');
  const markers = el('div', '');
  const hint = el('div', 'pb-hint pb-panel');
  const toast = el('div', 'pb-toast pb-panel');
  toast.setAttribute('aria-live', 'polite');
  const card = el('div', 'pb-card pb-card-surface pb-panel');
  const reveal = el('div', 'pb-reveal pb-panel');
  reveal.style.display = 'none';
  root.append(pill, dock, sheet, markers, hint, toast, card, reveal);
  document.body.appendChild(root);

  // ── state
  let panel: PanelId | null = null;
  let placing: { id: string; label: string } | null = null;
  let lastReward: { item: OwnedRewardView; duplicate: boolean } | null = null;
  let markerTimer = 0;
  let lastHatched: CreatureEntry | null = null;
  let resetArmed = false;
  let emoteSeed = Math.floor(Math.random() * 6);
  let offlineShown = false;
  let soundOn = api.view().settings.sound;

  const project = new THREE.Vector3();
  const tileSize = content.standards.tile.size;

  // ── toast
  let toastTimer = 0;
  function showToast(text: string, seconds = 4, onDismiss?: () => void): void {
    toast.textContent = '';
    toast.append(text);
    if (onDismiss) {
      const x = el('button');
      x.textContent = 'dismiss';
      x.addEventListener('click', () => {
        hideToast();
        onDismiss();
      });
      toast.append(x);
    }
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast.classList.remove('show');
      if (onDismiss) onDismiss();
    }, seconds * 1000);
  }
  function hideToast(): void {
    toast.classList.remove('show');
    clearTimeout(toastTimer);
  }

  function resultText(r: PlayerResult, cost = 0, pointsNow = 0): string {
    if (r.ok) return '';
    switch (r.reason) {
      case 'poor': return `A little more dew first — ${fmtPoints(cost - pointsNow)} to go.`;
      case 'full': return 'All available slots are in use.';
      case 'owned': return 'Already yours.';
      case 'locked': return 'Not yet — it needs something first.';
      case 'busy': return 'Not quite ready.';
      case 'blocked': return 'That move would leave an invalid placement or route.';
      default: return 'Hmm, that did not work.';
    }
  }

  // ── pill + dock
  function refreshPill(v: PlayerView): void {
    $points.textContent = fmtPoints(v.points);
    $rate.textContent = fmtRate(v.ratePerMinute);
    $eggBars.textContent = '';
    for (const egg of v.eggs.slice(0, 3)) {
      const p = eggProgress(egg);
      const bar = el('span', `pb-eggbar${egg.ready ? ' ready' : ''}`);
      bar.title = `${egg.label} · ${p.label}`;
      const fill = el('i');
      fill.style.width = `${p.pct}%`;
      bar.appendChild(fill);
      $eggBars.appendChild(bar);
    }
    if (!v.eggs.length) {
      const empty = el('span', 'pb-eggbar');
      empty.title = eggSummary(v.eggs, v.incubatorSlots);
      $eggBars.appendChild(empty);
    }
  }

  function refreshDock(v: PlayerView): void {
    const eggsReady = v.eggs.filter((e) => e.ready).length;
    const news = v.creatures.filter((c) => c.isNew).length;
    for (const [id, b] of dockButtons) {
      b.setAttribute('aria-pressed', panel === id ? 'true' : 'false');
      const old = b.querySelector('.pb-dot');
      old?.remove();
      const n = id === 'eggs' ? eggsReady : id === 'collection' ? news : 0;
      if (n > 0) {
        const dot = el('span', 'pb-dot');
        dot.textContent = String(n);
        dot.setAttribute('aria-hidden', 'true');
        b.appendChild(dot);
      }
    }
  }

  // ── sheet panels
  function focusFirst(): void {
    (sheet.querySelector<HTMLElement>('button, input, select') ?? sheet).focus({ preventScroll: true });
  }

  function sheetTitle(title: string, extra = ''): void {
    const h = el('h3');
    h.textContent = title;
    if (extra) {
      const s = el('small');
      s.textContent = extra;
      h.appendChild(s);
    }
    sheet.appendChild(h);
  }

  function renderEggs(v: PlayerView): void {
    sheetTitle('Incubator', `${v.eggs.length}/${v.incubatorSlots}`);
    if (!v.eggs.length) {
      const p = el('p', 'pb-empty');
      p.textContent = 'No eggs yet — the shop sells Meadow Eggs.';
      sheet.appendChild(p);
    }
    for (const egg of v.eggs) {
      const p = eggProgress(egg);
      const row = el('div', 'pb-row');
      row.dataset.slot = String(egg.slot);
      const mini = el('span', `pb-eggmini${egg.ready ? ' ready' : ''}`);
      const grow = el('div', 'pb-grow');
      const b = el('b');
      b.textContent = egg.label;
      const bar = el('div', 'pb-bar');
      const fill = el('i');
      fill.style.width = `${p.pct}%`;
      bar.appendChild(fill);
      const time = el('small');
      time.textContent = p.label;
      time.className = 'pb-time';
      grow.append(b, bar, time);
      row.append(mini, grow);
      if (egg.ready) {
        const btn = el('button', 'pb-primary');
        btn.textContent = 'Tap to hatch';
        btn.addEventListener('click', () => {
          const r = api.hatch(egg.slot);
          if (!r.ok) showToast(resultText(r, 0, v.points));
        });
        row.appendChild(btn);
      }
      sheet.appendChild(row);
    }
    for (const item of v.shop.filter((i) => i.kind === 'egg')) {
      const row = el('div', 'pb-row');
      const grow = el('div', 'pb-grow');
      const b = el('b');
      b.textContent = `Buy ${item.label}`;
      grow.appendChild(b);
      if (item.locked && item.lockedReason) {
        const s = el('small');
        s.textContent = item.lockedReason;
        grow.appendChild(s);
      }
      const btn = el('button', 'pb-buy');
      btn.textContent = `${fmtPoints(item.cost)} dew`;
      btn.disabled = !item.affordable;
      btn.addEventListener('click', () => {
        const r = api.buy(item.key);
        if (r.ok) {
          tone(520, 0); tone(780, 0.09);
          showToast(`${item.label} is incubating — about ${fmtClock((eggMinutes(item) ?? 30) * 60)}.`);
        } else showToast(resultText(r, item.cost, v.points));
      });
      row.append(grow, btn);
      sheet.appendChild(row);
    }
  }

  function eggMinutes(item: { key: string }): number | null {
    const def = content.economy.eggs[item.key.slice('egg:'.length)];
    return def?.hatchMinutes ?? null;
  }

  function action(label: string, run: () => PlayerResult, success: string): HTMLButtonElement {
    const button = el('button', 'pb-buy');
    button.textContent = label;
    button.addEventListener('click', () => {
      const result = run();
      showToast(result.ok ? success : resultText(result));
    });
    return button;
  }

  function heading(label: string): void {
    const section = el('div', 'pb-section');
    section.textContent = label;
    sheet.append(section);
  }

  function itemRow(label: string, detail: string, rarity?: string): HTMLDivElement {
    const row = el('div', 'pb-row');
    const grow = el('div', 'pb-grow');
    const title = el('b');
    title.textContent = label;
    const text = el('small');
    text.textContent = detail;
    grow.append(title, text);
    if (rarity) {
      const chip = el('span', 'pb-chip');
      chip.textContent = rarities[rarity]?.label ?? rarity;
      chip.style.setProperty('--pb-r', `var(--pb-r-${rarity})`);
      grow.append(chip);
    }
    row.append(grow);
    return row;
  }

  function chooser(label: string, choices: readonly { value: string; label: string }[], selected: string, choose: (id: string) => PlayerResult): HTMLSelectElement {
    const select = el('select');
    select.setAttribute('aria-label', label);
    for (const choice of choices) select.add(new Option(choice.label, choice.value));
    select.value = selected;
    select.addEventListener('change', () => {
      const result = choose(select.value);
      if (!result.ok) {
        select.value = selected;
        showToast(resultText(result));
      }
    });
    return select;
  }

  function duplicates(item: OwnedRewardView | CreatureEntry): HTMLButtonElement {
    return action('Exchange duplicate', () => api.exchange(item.id), 'Duplicate exchanged for dew.');
  }

  function renderCollection(v: PlayerView): void {
    const stats = collectionStats(v.collection);
    sheetTitle('Collection', `${v.capacity.active}/${v.capacity.creatures} active`);
    const skins = v.inventory.filter((item) => item.kind === 'skin');
    heading('Your creatures');
    for (const creature of v.creatures) {
      const row = itemRow(creature.name, creature.active ? fmtRate(creature.ratePerMinute) : 'Resting in collection', creature.rarity);
      row.dataset.creatureId = creature.id;
      const controls = el('div', 'pb-chips');
      const active = action(creature.active ? 'Set inactive' : 'Set active', () => api.setActive(creature.id, !creature.active), creature.active ? 'Creature resting in collection.' : 'Creature joined the world.');
      active.disabled = !creature.active && v.capacity.active >= v.capacity.creatures;
      controls.append(active);
      const compatible = skins.filter((skin) => skin.id === creature.skinId || (!skin.equippedTo && skin.compatibleWith?.includes(creature.species)));
      if (compatible.length) controls.append(chooser(`Style for ${creature.name}`, [
        { value: '', label: 'Original look' },
        ...compatible.map((skin) => ({ value: skin.id, label: `${skin.label} · ${skin.id}` })),
      ], creature.skinId ?? '', (id) => api.equipSkin(creature.id, id || null)));
      if (creature.exchangeable) controls.append(duplicates(creature));
      row.append(controls);
      sheet.append(row);
    }
    heading('Owned styles');
    if (!skins.length) sheet.append(itemRow('No styles yet', 'Open a Style Capsule to discover a new look.'));
    for (const skin of skins) {
      const row = itemRow(skin.label, skin.equippedTo ? `Worn by ${v.creatures.find((c) => c.id === skin.equippedTo)?.name ?? skin.equippedTo}` : `In inventory · ${skin.id}`, skin.rarity);
      row.dataset.ownedId = skin.id;
      row.dataset.definition = skin.definition;
      if (skin.exchangeable) row.append(duplicates(skin));
      sheet.append(row);
    }
    heading(`${stats.discovered}/${stats.total} genetic looks found`);
    const grid = el('div', 'pb-grid');
    for (const slot of sortCollectionSlots(v.collection, rarityOrders)) {
      const cell = el('div', `pb-cell${slot.discovered ? '' : ' undiscovered'}`);
      const sw = el('span', 'pb-swatch');
      if (slot.discovered) {
        const hex = content.creature.variants[slot.variant]?.colors.body;
        const resolved = hex ? content.palette.colors[hex]?.hex : undefined;
        if (resolved) sw.style.setProperty('--pb-sw', resolved);
      } else sw.textContent = '?';
      const b = el('b');
      b.textContent = slot.discovered ? slot.label : '???';
      const chip = el('span', 'pb-chip');
      chip.textContent = slot.discovered ? rarities[slot.rarity]?.label ?? slot.rarity : '—';
      const rc = content.palette.colors[`rarity_${slot.rarity}`]?.hex;
      if (rc) chip.style.setProperty('--pb-r', rc);
      cell.append(sw, b, chip);
      if (slot.count > 1) {
        const c = el('span', 'pb-count');
        c.textContent = `×${slot.count}`;
        cell.appendChild(c);
      }
      if (v.creatures.some((c) => c.isNew && c.variant === slot.variant)) cell.appendChild(el('span', 'pb-new')).textContent = 'new';
      grid.appendChild(cell);
    }
    sheet.appendChild(grid);
  }

  function renderShop(v: PlayerView): void {
    sheetTitle('Shop', `${fmtPoints(v.points)} dew`);
    if (lastReward) {
      const { item, duplicate } = lastReward;
      const drop = itemRow(item.label, duplicate ? 'Latest reward · duplicate kept' : 'Latest reward · added to inventory', item.rarity);
      drop.dataset.rewardId = item.id;
      sheet.append(drop);
    }
    for (const section of shopSections(v.shop)) {
      const h = el('div', 'pb-section');
      h.textContent = section.title;
      sheet.appendChild(h);
      for (const item of section.items) {
        const state = affordState(item);
        const row = itemRow(item.label, item.description);
        row.dataset.shopKey = item.key;
        if (item.odds?.length) {
          const odds = el('small');
          odds.textContent = item.odds.map(({ rarity, percent }) => `${rarities[rarity]?.label ?? rarity} ${percent}%`).join(' · ');
          row.querySelector('.pb-grow')!.append(odds);
        }
        if (state === 'owned') {
          const own = el('span', 'pb-own');
          own.textContent = 'owned';
          row.appendChild(own);
        } else if (state === 'locked') {
          const s = el('small');
          s.textContent = item.lockedReason ?? 'locked';
          row.appendChild(s);
        } else {
          if (state === 'poor') {
            const s = el('small', 'pb-need');
            s.textContent = `${fmtPoints(item.cost - v.points)} more`;
            row.appendChild(s);
          }
          const btn = el('button', 'pb-buy');
          btn.textContent = `${fmtPoints(item.cost)} dew`;
          btn.disabled = state === 'poor';
          btn.addEventListener('click', () => {
            const r = api.buy(item.key);
            if (r.ok) {
              tone(520, 0); tone(780, 0.09);
              if (item.kind === 'capacity') {
                const { tiles, creatures } = api.view().capacity;
                showToast(`Capacity expanded: ${tiles} tiles · ${creatures} creatures. −${fmtPoints(item.cost)} dew.`);
              } else if (item.kind !== 'style' && item.kind !== 'habitat') showToast(`${item.label} — yours.`);
            } else showToast(resultText(r, item.cost, v.points));
          });
          row.appendChild(btn);
        }
        sheet.appendChild(row);
      }
    }
  }

  function renderHabitat(v: PlayerView): void {
    sheetTitle('Habitat', `${v.capacity.placed}/${v.capacity.tiles} tiles`);
    if (placing) {
      const cells = api.placementCells(placing.id);
      heading(`Place ${placing.label}`);
      const spots = el('div', 'pb-chips');
      for (const cell of cells) {
        const spot = el('button');
        spot.textContent = `${cell.col + 1}, ${cell.row + 1}`;
        spot.dataset.cell = placementCellKey(cell.col, cell.row);
        spot.setAttribute('aria-label', `Place at column ${cell.col + 1}, row ${cell.row + 1}`);
        spot.addEventListener('click', () => commitPlacement(cell));
        spots.append(spot);
      }
      const cancel = el('button');
      cancel.textContent = 'Cancel placing';
      cancel.addEventListener('click', () => { stopPlacement(); renderSheet(); });
      sheet.append(spots, cancel);
      return;
    }
    const tiles = v.inventory.filter((item) => item.kind === 'tile');
    heading('Owned tiles');
    for (const tile of tiles) {
      const placed = v.placedTiles.find((entry) => entry.id === tile.id);
      const detail = placed ? `Placed · ${placed.col + 1}, ${placed.row + 1}` : `In inventory · ${tile.id}`;
      const row = itemRow(tile.label, detail, tile.rarity);
      row.dataset.ownedId = tile.id;
      row.dataset.definition = tile.definition;
      const controls = el('div', 'pb-chips');
      if (placed) controls.append(action('Pick up', () => api.pickUpTile(tile.id), 'Tile returned to inventory.'));
      else {
        const button = el('button', 'pb-buy');
        button.textContent = 'Place';
        button.disabled = v.capacity.placed >= v.capacity.tiles;
        button.addEventListener('click', () => startPlacement(tile.id, tile.label));
        controls.append(button);
        if (tile.exchangeable) controls.append(duplicates(tile));
      }
      row.append(controls);
      sheet.append(row);
    }
    heading('Owned decorations');
    const slots = api.slots();
    const objects = v.inventory.filter((item) => item.kind === 'object');
    if (!objects.length) sheet.append(itemRow('No decorations yet', 'Habitat Capsules can contain decorations or tiles.'));
    for (const object of objects) {
      const row = itemRow(object.label, object.placedAt ?? `In inventory · ${object.id}`, object.rarity);
      row.dataset.ownedId = object.id;
      row.dataset.definition = object.definition;
      const compatible = slots.filter((slot) => slot.object === object.object && !objects.some((other) => other.id !== object.id && other.placedAt === slot.slotId));
      const controls = el('div', 'pb-chips');
      if (compatible.length || object.placedAt) controls.append(chooser(`Slot for ${object.label} ${object.id}`, [
        { value: '', label: 'In inventory' },
        ...compatible.map((slot) => ({ value: slot.slotId, label: slot.slotId.replace(':', ' · ').replaceAll('_', ' ') })),
      ], object.placedAt ?? '', (id) => api.placeObject(object.id, id || null)));
      else controls.textContent = 'No matching free slot';
      if (object.exchangeable) controls.append(duplicates(object));
      row.append(controls);
      sheet.append(row);
    }
    heading('Built-in decoration looks');
    for (const slot of slots) {
      if (slot.options.length < 2 || objects.some((object) => object.placedAt === slot.slotId)) continue;
      const label = content.objects.objects[slot.object]?.label ?? slot.object;
      const row = itemRow(label, slot.slotId.replace(':', ' · '));
      row.append(chooser(`Look for ${slot.slotId}`, slot.options.map((value) => ({
        value, label: content.objects.objects[slot.object]?.variants[value]?.label ?? value,
      })), slot.variant, (value) => api.setObjectVariant(slot.slotId, value)));
      sheet.append(row);
    }
  }

  function renderSettings(v: PlayerView): void {
    sheetTitle('Settings');
    const h = el('div', 'pb-section');
    h.textContent = 'Quality';
    sheet.appendChild(h);
    const row = el('div', 'pb-row');
    const chips = el('div', 'pb-chips');
    for (const q of qualityChoices()) {
      const c = el('button');
      c.textContent = q.label;
      c.title = q.hint;
      c.setAttribute('aria-pressed', v.settings.quality === q.value ? 'true' : 'false');
      c.addEventListener('click', () => setSetting('quality', q.value));
      chips.appendChild(c);
    }
    row.appendChild(chips);
    sheet.appendChild(row);
    const fh = el('div', 'pb-section');
    fh.textContent = 'Frame limit';
    sheet.appendChild(fh);
    const frow = el('div', 'pb-row');
    const fchips = el('div', 'pb-chips');
    const currentCap = v.settings.frameCap ?? 'auto';
    for (const f of frameLimitChoices()) {
      const c = el('button');
      c.textContent = f.label;
      c.title = f.hint;
      c.setAttribute('aria-pressed', currentCap === f.value ? 'true' : 'false');
      c.addEventListener('click', () => setSetting('frameCap', f.value));
      fchips.appendChild(c);
    }
    frow.appendChild(fchips);
    sheet.appendChild(frow);
    for (const [key, label] of [['sound', 'Sound'], ['clickThrough', 'Click-through'], ['alwaysOnTop', 'Always on top']] as const) {
      const r = el('div', 'pb-row');
      const grow = el('div', 'pb-grow');
      const b = el('b');
      b.textContent = label;
      grow.appendChild(b);
      const t = el('button', 'pb-toggle');
      t.setAttribute('role', 'switch');
      t.setAttribute('aria-pressed', v.settings[key] ? 'true' : 'false');
      t.addEventListener('click', () => setSetting(key, !v.settings[key]));
      r.append(grow, t);
      sheet.appendChild(r);
    }
    const resetRow = el('div', 'pb-row');
    const btn = el('button', resetArmed ? '' : 'pb-danger');
    btn.textContent = resetArmed ? 'Really reset? Tap again' : 'Reset progress';
    btn.addEventListener('click', () => {
      if (!resetArmed) {
        resetArmed = true;
        renderSettings(v);
        return;
      }
      resetArmed = false;
      lastReward = null;
      api.resetProgress();
      lastHatched = null;
      tone(300, 0, 0.15, 'triangle', 0.03);
      showToast('Fresh start — a clean corner of the world.');
    });
    resetRow.appendChild(btn);
    sheet.appendChild(resetRow);
    const ver = el('p', 'pb-empty');
    ver.textContent = `Pocket Biomes ${v.version}`;
    sheet.appendChild(ver);
  }

  function setSetting<K extends keyof PlayerSettings>(key: K, value: PlayerSettings[K]): void {
    api.setSetting(key, value);
    if (key === 'sound') soundOn = !!value;
    // shell-owned settings go straight to the tray store so the tray checkboxes agree (WP-B item 4)
    if (key === 'quality') desktop?.saveSettings({ quality: value === 'eco' ? 'eco' : value === 'high' ? 'high' : 'medium' });
    if (key === 'clickThrough') desktop?.saveSettings({ clickThrough: value ? 'smart' : 'never' });
    if (key === 'alwaysOnTop') desktop?.saveSettings({ alwaysOnTop: !!value });
    if (key === 'frameCap') desktop?.saveSettings({ frameCap: value });
    tone(660, 0, 0.06, 'triangle', 0.025);
  }

  function renderSheet(): void {
    if (!panel) return;
    const v = api.view();
    const scrollTop = sheet.scrollTop;
    const hadFocus = sheet.contains(document.activeElement);
    sheet.textContent = '';
    if (panel === 'eggs') renderEggs(v);
    else if (panel === 'collection') renderCollection(v);
    else if (panel === 'shop') renderShop(v);
    else if (panel === 'habitat') renderHabitat(v);
    else renderSettings(v);
    sheet.scrollTop = scrollTop;
    if (!hadFocus) focusFirst();
  }

  function togglePanel(id: PanelId): void {
    resetArmed = false;
    if (panel === id) {
      panel = null;
      sheet.style.display = 'none';
      if (id === 'collection') for (const c of api.view().creatures.filter((c2) => c2.isNew)) api.ackNew(c.id);
      refreshDock(api.view());
      refreshCard(api.view());
      return;
    }
    if (placing) stopPlacement();
    panel = id;
    sheet.style.display = '';
    sheet.scrollTop = 0;
    renderSheet();
    tone(660, 0, 0.05, 'triangle', 0.02);
    refreshDock(api.view());
    refreshCard(api.view());
  }

  // ── habitat placement markers
  function startPlacement(id: string, label: string): void {
    placing = { id, label };
    sheet.style.display = 'none';
    panel = null;
    refreshDock(api.view());
    renderHint();
    rebuildMarkers();
    markerTimer = window.setInterval(rebuildMarkers, 300); // the rig camera can still drift under a resize
  }

  function renderHint(): void {
    hint.textContent = '';
    if (!placing) return;
    hint.append(`Pick a spot for ${placing.label} `);
    const x = el('button');
    x.textContent = 'Cancel';
    x.addEventListener('click', stopPlacement);
    const list = el('button');
    list.textContent = 'List spots';
    list.addEventListener('click', () => {
      panel = 'habitat';
      sheet.style.display = '';
      markers.textContent = '';
      renderSheet();
      refreshDock(api.view());
    });
    hint.append(list, x);
  }

  function stopPlacement(): void {
    placing = null;
    clearInterval(markerTimer);
    markers.textContent = '';
    hint.textContent = '';
  }

  function commitPlacement(cell: { col: number; row: number }): void {
    if (!placing) return;
    const { id, label } = placing;
    const result = api.placeTile(id, cell.col, cell.row);
    if (result.ok) {
      tone(190, 0, 0.09, 'sine', 0.06);
      showToast(`${label} settled in. The world grows.`);
      stopPlacement();
      if (panel) renderSheet();
    } else showToast(resultText(result));
  }

  function rebuildMarkers(): void {
    markers.textContent = '';
    if (!placing || panel) return;
    for (const cell of api.placementCells(placing.id)) {
      project.set(cell.col * tileSize, 0.05, cell.row * tileSize).project(world.camera);
      const m = el('button', 'pb-marker pb-panel');
      m.style.left = `${((project.x + 1) / 2) * innerWidth}px`;
      m.style.top = `${((1 - project.y) / 2) * innerHeight}px`;
      m.dataset.cell = placementCellKey(cell.col, cell.row);
      m.setAttribute('aria-label', `Place at column ${cell.col + 1}, row ${cell.row + 1}`);
      m.addEventListener('click', () => commitPlacement(cell));
      markers.appendChild(m);
    }
  }

  // ── onboarding card
  function refreshCard(v: PlayerView): void {
    const def = onboardingCard(v.onboarding, v);
    card.textContent = '';
    // the card yields to whatever panel or reveal is open — it must never sit on top of a button
    const hidden = !!panel || reveal.style.display !== 'none';
    card.style.display = def && !hidden ? '' : 'none';
    if (!def || hidden) return;
    const h = el('h3');
    h.textContent = def.title;
    const p = el('p');
    p.textContent = def.body;
    card.append(h, p);
    if (def.id === 'meet') {
      const named = lastHatched ?? v.creatures.at(-1) ?? null;
      const input = el('input');
      input.maxLength = 24;
      input.value = named?.name ?? '';
      input.setAttribute('aria-label', 'Name your critter');
      const btn = el('button', 'pb-primary');
      btn.textContent = 'That is their name!';
      const commit = () => {
        if (!named) return;
        api.rename(named.id, input.value);
        emoteSeed++;
        showToast(namedGreeting(input.value, emoteSeed), 5);
        tone(740, 0); tone(988, 0.1);
        api.advanceOnboarding();
      };
      btn.addEventListener('click', commit);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') commit();
      });
      card.append(input, btn);
      input.focus();
      return;
    }
    if (def.cta) {
      const btn = el('button', 'pb-primary');
      btn.textContent = def.cta;
      btn.addEventListener('click', () => {
        if (def.id === 'hatching') togglePanel('eggs');
        else if (def.id === 'spend') togglePanel('shop');
        else {
          api.advanceOnboarding();
          tone(660, 0, 0.07, 'triangle', 0.03);
        }
      });
      card.appendChild(btn);
      btn.focus();
    }
  }

  // ── hatch reveal (video 28 anticipation → video 18 reading order → video 5 flourish)
  let revealCardShown = false;
  function showReveal(e: Extract<PlayerEvent, { type: 'hatched' }>): void {
    lastHatched = e.creature;
    revealCardShown = false;
    card.style.display = 'none'; // the reveal owns the moment; the onboarding card waits its turn
    reveal.textContent = '';
    reveal.style.display = '';
    const variantDef = content.creature.variants[e.creature.variant];
    const beat = hatchCard(e.creature, variantDef?.label ?? e.creature.variant, e.rarityRank, e.firstOfKind);
    const rc = content.palette.colors[`rarity_${beat.rarity}`]?.hex ?? '#f0a24e';
    reveal.style.setProperty('--pb-r', rc);

    const finish = () => {
      if (revealCardShown) return;
      revealCardShown = true;
      const eggStill = reveal.querySelector('.pb-egg');
      eggStill?.remove();
      const shards = reveal.querySelector('.pb-shards');
      shards?.remove();
      const hatch = el('div', `pb-hatchcard pb-card-surface${beat.flourish ? ' flourish' : ''}`);
      const chip = el('span', 'pb-chip');
      chip.textContent = rarities[beat.rarity]?.label ?? beat.rarity;
      chip.style.setProperty('--pb-r', rc);
      const name = el('h4');
      name.textContent = beat.creatureName;
      const sub = el('small');
      sub.textContent = `${beat.variantLabel}${beat.firstOfKind ? ' · first of its look' : ''}`;
      const em = el('em');
      emoteSeed++;
      em.textContent = emoteLine(emoteSeed);
      const btn = el('button', 'pb-primary');
      btn.textContent = 'Say hello';
      btn.addEventListener('click', closeReveal);
      hatch.append(chip, name, sub, em, btn);
      reveal.appendChild(hatch);
      btn.focus();
      tone(523, 0); tone(659, 0.1); tone(784, 0.2);
      if (beat.flourish) tone(1046, 0.34, 0.2, 'sine', 0.03);
    };

    const closeReveal = () => {
      reveal.style.display = 'none';
      reveal.textContent = '';
      refreshCard(api.view()); // the 'meet' card (or nothing) takes over
    };

    if (REDUCED()) {
      // prefers-reduced-motion: the reveal is the card itself, no wobble/crack/burst
      finish();
      return;
    }

    const egg = el('div', 'pb-egg wobble');
    for (let i = 0; i < 3; i++) egg.appendChild(el('span', 'pb-crackline'));
    const shardLayer = el('div', 'pb-shards');
    shardLayer.style.position = 'absolute';
    shardLayer.style.inset = '0';
    reveal.append(egg, shardLayer);
    tone(330, 0, 0.05, 'triangle', 0.03);
    setTimeout(() => egg.classList.add('crack'), 850);
    setTimeout(() => {
      egg.classList.remove('wobble');
      egg.classList.add('burst');
      for (let i = 0; i < 8; i++) {
        const shard = el('span', 'pb-shard');
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        shard.style.setProperty('--pb-dx', `${Math.cos(a) * 62}px`);
        shard.style.setProperty('--pb-dy', `${Math.sin(a) * 62 - 20}px`);
        shardLayer.appendChild(shard);
      }
      tone(392, 0, 0.1, 'triangle', 0.05);
    }, 1250);
    setTimeout(finish, 1450);
  }

  // ── offline report
  function maybeOffline(v: PlayerView): void {
    if (offlineShown || !v.offline) return;
    const text = fmtOffline(v.offline.points, v.offline.seconds);
    if (!text) {
      api.ackOffline();
      return;
    }
    offlineShown = true;
    tone(587, 0); tone(880, 0.12);
    showToast(text, 12, () => {
      api.ackOffline();
      offlineShown = false;
    });
  }

  // ── full refresh
  function refreshAll(): void {
    const v = api.view();
    soundOn = v.settings.sound;
    refreshPill(v);
    refreshDock(v);
    refreshCard(v);
    maybeOffline(v);
    if (panel) renderSheet();
    if (placing) rebuildMarkers();
  }

  // per-second: progress creeps along without events; the fake economy (if any) advances
  const tick = () => {
    const fake = api as Partial<FakePlayerApi>;
    if (typeof fake.advance === 'function') {
      const speed = Number(new URLSearchParams(location.search).get('speed')) || 1;
      fake.advance(speed);
    }
    const v = api.view();
    refreshPill(v);
    refreshDock(v);
    if (panel === 'eggs') {
      // targeted update only, so a re-render can never eat a click mid-press
      for (const row of sheet.querySelectorAll<HTMLElement>('.pb-row[data-slot]')) {
        const egg = v.eggs.find((x) => x.slot === Number(row.dataset.slot));
        if (!egg) continue;
        const p = eggProgress(egg);
        const bar = row.querySelector<HTMLElement>('.pb-bar i');
        if (bar) bar.style.width = `${p.pct}%`;
        const time = row.querySelector<HTMLElement>('.pb-time');
        if (time) time.textContent = p.label;
      }
    }
  };
  setInterval(tick, 1000);

  // ── events
  api.on((e: PlayerEvent) => {
    switch (e.type) {
      case 'points':
        refreshPill(api.view());
        break;
      case 'egg-bought':
        refreshAll();
        break;
      case 'egg-ready': {
        const v = api.view();
        refreshDock(v);
        refreshPill(v);
        tone(880, 0, 0.25, 'sine', 0.04);
        tone(1174, 0.14, 0.25, 'sine', 0.035);
        showToast('An egg is ready — tap it in the incubator.');
        if (panel === 'eggs') renderSheet();
        break;
      }
      case 'hatched':
        showReveal(e);
        if (panel === 'eggs') togglePanel('eggs'); // the moment belongs to the creature, not the empty incubator
        refreshDock(api.view());
        break;
      case 'reward':
        lastReward = { item: e.item, duplicate: e.duplicate };
        tone(587, 0); tone(880, 0.12);
        showToast(`${e.item.label} · ${rarities[e.item.rarity]?.label ?? e.item.rarity}${e.duplicate ? ' · duplicate kept' : ''}`);
        refreshAll();
        break;
      case 'bought':
      case 'tile-placed':
      case 'changed':
        refreshAll();
        break;
      case 'onboarding':
        refreshAll();
        break;
    }
  });

  // ── click-through cooperation: panels take the mouse, empty overlay areas stay pass-through.
  // The page's canvas pick keeps owning pass-through everywhere else; entering a panel forces the
  // window to accept the mouse, leaving one hands the decision back to a fresh pick.
  let uiHover = false;
  document.addEventListener('mousemove', (e) => {
    const on = !!(e.target as Element | null)?.closest?.('.pb-panel');
    if (on) {
      if (!uiHover) {
        uiHover = true;
        desktop?.setHit(true);
      }
      return;
    }
    if (uiHover) {
      uiHover = false;
      const [x, y] = [(e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1] as const;
      const picked = world.pick(x, y);
      desktop?.setHit(picked.kind !== 'none' || world.backdropKey !== 'transparent');
    }
  });

  // ── keyboard
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (reveal.style.display !== 'none') {
      reveal.style.display = 'none';
      reveal.textContent = '';
      refreshCard(api.view());
      return;
    }
    if (placing) {
      stopPlacement();
      if (panel) renderSheet();
      return;
    }
    if (panel) togglePanel(panel);
  });

  // tray / global shortcut → open the collection
  desktop?.onUiOpen?.(({ panel: p }) => {
    if (p === 'collection' && panel !== 'collection') togglePanel('collection');
  });
  desktop?.onSettings?.(() => {
    if (panel === 'settings') renderSheet();
  });

  // open the incubator from the pill (onboarding "tap to hatch" path)
  pill.addEventListener('click', () => togglePanel('eggs'));

  refreshAll();
}
