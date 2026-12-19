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
import type { CapacityView, CreatureEntry, GachaHistoryView, GachaMachineView, GachaPoolView, GachaReceiptDetail, OnboardingStep, OwnedRewardView, PlayerApi, PlayerEvent, PlayerResult, PlayerSettings, PlayerView, JournalView, JournalEntryView, SnapshotView, ShopItem } from '../../core/playerApi.ts';
import type { PocketWorld } from '../../world/world.ts';
import type { GraphicsBudgetT } from '../../core/schema.ts';
import type { FramePolicy } from '../../core/performancePolicy.ts';
import type { GraphicsQuality, PerformancePresetId, PerformanceSettings, RenderFPS } from '../../core/performanceSettings.ts';
import { createFakeApi, type FakePlayerApi } from './fakeApi.ts';
import {
  DOCK, WISHES_DOCK, HABITAT_TABS, COLLECTION_TABS, journalWhen, type CollectionTabId, SETTINGS_TABS, drawOutcomeCopy, pityCopy, worldStatusRows, worldGuidance, expandLandLabel, type HabitatTabId, type PanelId, type SettingsTabId,
  affordState, balanceCue, balanceSnapshot, type BalanceSnapshot, collectionLooksLabel, collectionStats, effectiveStatus, eggProgress, eggSummary, emoteLine, fmtClock, fmtOffline,
  fmtPoints, fmtRate, fpsFeelLabel, groupDecorationLooks, groupOwnedTiles, hatchCard, namedGreeting, onboardingCard, placementCellKey,
  qualitySummary, readableLabel, shopOddsGroups, shopSections, shortageCopy, slotLocationLabel, sortCollectionSlots, tileSpotLabel,
  HOME_DOCK, JOURNAL_DOCK, PANEL_IDENTITY, layoutTier, nextPresetId, slotMatches, friendMatches, familyCounts, rarityStars, type CollectionFilter,
  messageText, localizedMessage, keyedText, keyedMessage, rarityName, speciesName, eggName, eggNameKey, wishMachineName, wishMachineBlurb, wishPoolName, gachaRewardName, ownedTileLabel,
  contentVariantKey, dockLabel, placeName, type LocalizedMessageRef,
  aboutBackupRows, aboutChannelLabel, aboutUpdateCopy, aboutVersionLabel, aboutVersionText, isUpdateState,
  type AboutUpdatePhase, type AppInfo, type BackupSummary, type UpdateStatus,
} from './viewModel.ts';
import { t, getLocale, setLocale, subscribeLocale, formatResource, formatNumber, formatPercent, formatList, SUPPORTED_LOCALES, type LocaleId, type TranslationKey } from '../../i18n/index.ts';
import { legacySnapshotCaptionMessage } from '../../i18n/content.ts';
import { ensureIconDefs, icon, iconSvg, type IconName } from './icons.ts';
import './ui.css';
import './toybox.css';
import './wishReveal.css';

interface WindowPresetState { presets: { id: string; label: string; size: [number, number] }[]; requested: string | null; active: string | null; fitted: boolean }
interface DesktopBridge {
  setWindowPreset?(id: string): void;
  getWindowPreset?(): Promise<WindowPresetState>;
  onWindowPreset?(cb: (s: WindowPresetState) => void): () => void;
  setHit(hit: boolean): void;
  saveSettings(patch: Record<string, unknown>): void;
  onSettings(cb: (s: Record<string, unknown>) => void): () => void;
  onUiOpen(cb: (d: { panel: string }) => void): () => void;
  /** Tray/menu commands routed to the player UI (e.g. `{ command: 'check-updates' }`, `{ command: 'open-settings' }`). */
  onUiCommand?(cb: (command: { command?: string } | string) => void): () => void;
  // About & Updates + save backups: every method is optional and feature-detected so browser previews and older shells keep working.
  getAppInfo?(): Promise<AppInfo>;
  checkForUpdates?(): Promise<UpdateStatus>;
  installUpdate?(): Promise<{ ok: boolean; error?: string; status?: string }>;
  onUpdateStatus?(cb: (status: UpdateStatus) => void): () => void;
  exportSaveBackup?(): Promise<{ ok: boolean; canceled?: boolean; fileName?: string; bytes?: number; error?: string }>;
  pickSaveBackup?(): Promise<{ ok: boolean; canceled?: boolean; token?: string; summary?: BackupSummary; incompatible?: boolean; foundVersion?: number; supportedVersion?: number; error?: string }>;
  applySaveBackup?(token: string): Promise<{ ok: boolean; error?: string; backupName?: string; summary?: BackupSummary }>;
  discardSaveBackup?(token: string): Promise<{ ok: boolean }>;
  openSaveFolder?(): Promise<{ ok: boolean; error?: string }>;
}

/** Validate/sanitize an update status coming from the shell before it reaches the UI state (unknown shapes are ignored). */
function cleanUpdateStatus(raw: unknown): UpdateStatus | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!isUpdateState(r.state)) return null;
  const status: UpdateStatus = { state: r.state, currentVersion: aboutVersionText(r.currentVersion) };
  const latest = aboutVersionText(r.latestVersion);
  if (latest) status.latestVersion = latest;
  if (typeof r.releaseNotes === 'string') status.releaseNotes = r.releaseNotes;
  if (typeof r.progress === 'number' && Number.isFinite(r.progress)) status.progress = r.progress;
  if (typeof r.error === 'string') status.error = r.error;
  if (typeof r.message === 'string') status.message = r.message;
  if (typeof r.checkedAt === 'string') status.checkedAt = r.checkedAt;
  return status;
}

/** Stable identity fields a gacha reward/choice/history row may carry (all optional; legacy labels stay as fallback). */
interface RewardArtIdentity {
  rewardKind?: string;
  rewardDefId?: string;
  rewardId?: string;
  nameKey?: string;
  label?: string;
  creature?: { species: string; variant: string; slug?: string };
}

/** Read/write surface for the shared PerformanceRuntime (window.pb.performance); it is a view, not a second store. */
interface PlayerPerformanceSnapshot {
  settings: PerformanceSettings;
  defaults: PerformanceSettings;
  presetId: PerformancePresetId;
  presetLabel: string;
  presets: { id: string; label: string; summary: string }[];
  presetSettings: Record<'eco' | 'balanced' | 'beautiful' | 'performance', PerformanceSettings>;
  graphics: Record<GraphicsQuality, GraphicsBudgetT>;
  policy: FramePolicy;
  effectiveQuality: GraphicsQuality;
  adaptiveChanges: number;
}
interface PlayerPerformanceBridge {
  get(): PlayerPerformanceSnapshot;
  update(patch: Partial<PerformanceSettings>): unknown;
  reset(): unknown;
  subscribe(cb: () => void): () => void;
}
const playerPerf = (): PlayerPerformanceBridge | null => {
  const p = (window as unknown as { pb?: { performance?: PlayerPerformanceBridge } }).pb?.performance;
  return p ?? null;
};

/** The shipped API is WP-A's `PocketWorld.player`; the fake stub stays for dev preview and tests. */
export function playerApiFor(world: PocketWorld): PlayerApi {
  if (world.player) return world.player;
  const speed = Number(new URLSearchParams(location.search).get('speed')) || 1;
  // Studio/dev preview opened with ?trial=gacha mirrors the isolated trial surfaces through the real Player rules.
  const trial = new URLSearchParams(location.search).get('trial') === 'gacha';
  const fake = createFakeApi(world.content, { speed, ...(trial ? { trial: true } : {}) });
  // dev/test hook: `window.pbFakeApi.view()` / `.stageOffline(...)` / `.advance(...)` from the console
  (window as unknown as { pbFakeApi?: FakePlayerApi }).pbFakeApi = fake;
  return fake;
}

const DEW_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5C6 4.4 3.6 6.9 3.6 9.8a4.4 4.4 0 0 0 8.8 0C12.4 6.9 10 4.4 8 1.5z"/></svg>';
const REDUCED = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Small host-facing handle for shell notices (save recovery, write failures). */
export interface PlayerUiHandle {
  toast(text: string, seconds?: number): void;
  refresh(): void;
}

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

/** Dock glyphs (20px, currentColor): one visual language, rounded strokes, decorative only (the button keeps its name). */
const DOCK_ICON: Record<string, string> = {
  eggs: '<path d="M10 2.5c-3 0-5.6 4.6-5.6 8.2 0 3.3 2.5 5.3 5.6 5.3s5.6-2 5.6-5.3c0-3.6-2.6-8.2-5.6-8.2z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M6.2 11.2c1.2-.9 2.4-.9 3.8 0s2.6.9 3.8 0" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>',
  collection: '<rect x="3" y="3.2" width="6" height="6" rx="1.8" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="11" y="3.2" width="6" height="6" rx="1.8" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="3" y="11" width="6" height="6" rx="1.8" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="11" y="11" width="6" height="6" rx="1.8" fill="currentColor" opacity=".35" stroke="currentColor" stroke-width="1.6"/>',
  shop: '<path d="M4 7.2h12l-.9 8.2a1.6 1.6 0 0 1-1.6 1.4H6.5a1.6 1.6 0 0 1-1.6-1.4z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M7.2 7.2V6a2.8 2.8 0 0 1 5.6 0v1.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  wishes: '<path d="M10 2.8l1.9 4.4 4.7.4-3.6 3.1 1.1 4.6L10 12.8l-4.1 2.5 1.1-4.6L3.4 7.6l4.7-.4z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
  habitat: '<path d="M10 3.6l6.4 3.2L10 10 3.6 6.8z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M3.6 10.2L10 13.4l6.4-3.2M3.6 13.4L10 16.6l6.4-3.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  settings: '<circle cx="10" cy="10" r="2.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10 2.8v2M10 15.2v2M2.8 10h2M15.2 10h2M4.9 4.9l1.4 1.4M13.7 13.7l1.4 1.4M4.9 15.1l1.4-1.4M13.7 6.3l1.4-1.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
};

// ───────────────────────────────────────────── mount
export function mountPlayerUi(world: PocketWorld, api: PlayerApi): PlayerUiHandle {
  const desktop = (window as unknown as { pbDesktop?: DesktopBridge }).pbDesktop ?? null;
  const content = world.content;
  const rarities = content.economy.rarities;
  const rarityOrders: Record<string, number> = Object.fromEntries(Object.entries(rarities).map(([k, r]) => [k, r.order]));

  // ── localization: stable ids → catalog text; legacy view text stays only as the English fallback.
  // Nothing below ever uses translated text as an identity key or lookup value.
  const rarityLabel = (rarity: string, fallback = ''): string => rarityName(rarity, fallback || rarities[rarity]?.label || readableLabel(rarity));
  const familyLabel = (species: string, fallback = ''): string => speciesName(species, fallback || content.families.families[species]?.label || readableLabel(species));
  const rawVariantLabel = (species: string, variant: string): string => {
    const raw = content.families.families[species]?.variants?.[variant]?.label ?? content.creature.variants[variant]?.label ?? '';
    return raw && raw !== variant && !/^[A-Z]{3}-\d+$/.test(raw) ? raw : '';
  };
  /** Localized native/legacy look name; never an internal art code. */
  const variantLabelFor = (species: string, variant: string, fallback = ''): string => {
    const slug = content.families.families[species]?.variants?.[variant]?.slug;
    return messageText(contentVariantKey(species, variant, slug), fallback || rawVariantLabel(species, variant));
  };
  const eggLabel = (egg: { eggId?: string; label?: string; nameKey?: string; slot?: number }): string => {
    const id = egg.eggId ?? '';
    return keyedText(egg, 'nameKey', eggName(id, egg.label ?? ''));
  };
  const skinLabel = (skin: OwnedRewardView): string => keyedText(skin, 'nameKey', messageText(`skin.${skin.definition}.name`, readableLabel(skin.label) || t('ui.collection.skin.fallback')));
  const decorLabel = (item: OwnedRewardView): string => {
    const def = item.object ? content.objects.objects[item.object] : undefined;
    return keyedText(item, 'nameKey', messageText(`decor_reward.${item.definition}.name`, readableLabel(item.label) || readableLabel(def?.label) || t('ui.habitat.decor.fallback')));
  };
  /** Localized label for any owned reward (legacy paths: readable label). */
  const ownedLabel = (item: OwnedRewardView): string => item.kind === 'skin' ? skinLabel(item) : item.kind === 'object' ? decorLabel(item) : item.kind === 'tile' ? ownedTileLabel(item) : readableLabel(item.label);
  /** Localized shop row label: structured `labelMessage`, else stable offer-kind resolution, else the view's label. */
  const shopLabel = (item: ShopItem): string => {
    const keyed = keyedMessage(item, 'labelMessage', '');
    if (keyed) return keyed;
    const k = item.key;
    if (k.startsWith('egg:')) return eggName(k.slice(4), item.label);
    if (k.startsWith('capsule:')) return messageText(`capsule.${k.slice(8)}.name`, item.label);
    if (k === 'incubator:slot') return messageText('shop.incubator.label', item.label);
    if (k.startsWith('capacity:') || k.startsWith('land:')) return messageText('shop.capacity.label', item.label);
    if (k.startsWith('tile:')) return messageText(`tile_unlock.${k.slice(5)}.name`, item.label);
    return readableLabel(item.label) || item.label;
  };
  /** Localized shop row description: structured `descriptionMessage`, else stable offer-kind resolution, else the view's text. */
  const shopDescription = (item: ShopItem): string => {
    const keyed = keyedMessage(item, 'descriptionMessage', '');
    if (keyed) return keyed;
    const k = item.key;
    if (k.startsWith('egg:')) return messageText('shop.egg.description', item.description);
    if (k === 'incubator:slot') return messageText('shop.incubator.description', item.description, { maxSlots: content.economy.incubator.maxSlots });
    if (k.startsWith('capsule:')) return messageText(`shop.capsule.${k.slice(8)}.description`, item.description);
    if (k.startsWith('capacity:') || k.startsWith('land:')) return item.description;
    if (k.startsWith('tile:')) return messageText('shop.tile.description', item.description);
    if (k.startsWith('color:')) return messageText('shop.color.description', item.description);
    if (k.startsWith('object:')) return messageText('shop.object.description', item.description);
    return item.description;
  };
  /** Localized locked-reason for a shop row (structured message first, then stable offer-kind keys, then legacy text). */
  const shopLockedReason = (item: ShopItem, fallback = ''): string => {
    const keyed = keyedMessage(item, 'lockedReasonMessage', '');
    if (keyed) return keyed;
    const legacy = item.lockedReason ?? '';
    if (!legacy) return fallback;
    if (item.key.startsWith('egg:')) return /incubator/i.test(legacy) ? messageText('shop.egg.locked.incubator_full', legacy) : messageText('shop.egg.locked.unavailable', legacy);
    if (item.key.startsWith('capsule:')) return messageText('shop.capsule.locked', legacy);
    return legacy;
  };
  /** Bond level label from its stable level id/key, else the view's level label. */
  const bondLevel = (b: { levelId?: string; levelLabel?: string; levelKey?: string } | null | undefined): string => {
    if (!b) return '';
    const legacy = b.levelLabel ?? '';
    const key = b.levelKey || (b.levelId ? `journal.bond_level.${b.levelId}.label` : '');
    return key ? messageText(key, legacy) : legacy;
  };
  /** Localized favourite things ("loves") from `loveIds`, else legacy names (same order). */
  const bondLoves = (b: { loves?: string[]; loveIds?: string[] }): string[] => {
    const loves = b.loves ?? [];
    const ids = b.loveIds ?? [];
    return loves.map((legacy, i) => (ids[i] ? messageText(`dialogue.liking.${ids[i]}`, legacy) : legacy));
  };
  /** Localized snapshot caption: structured generated-caption ref first, then legacy generated caption recognition, then the caption as written. */
  const snapshotCaption = (s: Pick<SnapshotView, 'caption'> & { captionMessage?: LocalizedMessageRef }): string => {
    const ref = s.captionMessage ?? legacySnapshotCaptionMessage(s.caption);
    return localizedMessage(ref, s.caption);
  };
  /** Journal entry text: structured localized message (with localized snapshot caption) else legacy text. */
  const journalEntryText = (e: JournalEntryView, j?: JournalView): string => {
    const ref = e.message as LocalizedMessageRef | undefined;
    if (!ref || typeof ref.key !== 'string') return e.text;
    if (e.kind === 'snapshot') {
      const snap = j?.snapshots.find((s) => s.id === e.snapshotId);
      if (snap) {
        const params = { ...(ref.params ?? {}) } as Record<string, string | number>;
        if (typeof params.caption === 'string') params.caption = snapshotCaption(snap as SnapshotView & { captionMessage?: LocalizedMessageRef });
        return localizedMessage({ key: ref.key, params }, e.text);
      }
    }
    return localizedMessage(ref, e.text);
  };
  /** Localized trial label for notes/banners (structured key first, then the generic trial label). */
  const trialLabel = (holder: { trial?: string; trialKey?: string; labelKey?: string } | null | undefined, fallback = ''): string => {
    const raw = holder?.trial ?? fallback;
    const key = holder?.trialKey || holder?.labelKey || '';
    if (key) return messageText(key, raw);
    if (raw && hasStableKey('trial.label')) return messageText('trial.label', raw);
    return raw;
  };
  function hasStableKey(key: string): boolean {
    return messageText(key, '\u0000') !== '\u0000';
  }
  /** Localized garden-event/celebration name from its stable id, else legacy label. */
  const eventName = (kind: 'event' | 'celebration', id: string, legacy: string): string => messageText(`${kind}.${id}.name`, legacy);
  /** Localized machine name/blurb for a gacha machine view. */
  const machineName = (m: GachaMachineView): string => wishMachineName(m);
  const machineBlurb = (m: GachaMachineView): string => wishMachineBlurb(m);
  const poolName = (p: GachaPoolView | undefined | null, machine?: GachaMachineView): string => {
    if (!p) return '';
    if (p.id === 'default') return '';
    return wishPoolName(p, p.label || '');
  };
  /** Localized gacha reward label from structured identity fields, else the view's legacy label. */
  const historyRewardLabel = (h: GachaHistoryView): string => gachaRewardName(h as unknown as Parameters<typeof gachaRewardName>[0], h.rewardLabel);
  const historyMachineLabel = (h: GachaHistoryView, machines: readonly GachaMachineView[]): string => {
    const m = machines.find((x) => x.id === h.machineId);
    const key = (h as unknown as { machineNameKey?: string }).machineNameKey;
    if (key) return messageText(key, h.machineLabel);
    if (m) return machineName(m);
    return h.machineLabel;
  };
  const historyPoolLabel = (h: GachaHistoryView): string => {
    const key = (h as unknown as { poolNameKey?: string }).poolNameKey;
    if (key) return messageText(key, h.poolLabel);
    if (h.poolId && h.poolId !== 'default') return messageText(`wish.pool.${h.poolId}.name`, h.poolLabel);
    return '';
  };
  /** Localized reward name for a wish reveal (from the freshly written history row's structured identity). */
  const wishRewardName = (record: GachaReceiptDetail & { kind: 'draw' }, hist: GachaHistoryView | undefined, fallback: string): string => {
    if (hist) return gachaRewardName(hist as unknown as Parameters<typeof gachaRewardName>[0], fallback);
    // No history row yet: at least localize known legacy prefixes through the catalog when possible.
    return fallback;
  };

  // ── static DOM
  const root = el('div', '');
  root.id = 'pb-ui';
  for (const [k, r] of Object.entries(rarities)) {
    const hex = content.palette.colors[`rarity_${k}`]?.hex;
    if (hex) root.style.setProperty(`--pb-r-${k}`, hex);
  }
  root.style.setProperty('--pb-dew', content.palette.colors.dew?.hex ?? '#8fd8f0');

  ensureIconDefs();
  // ── resource HUD: one Dewdrops counter (with the incubator eggs), plus Stardust/tickets only when wishes exist.
  const hud = el('div', 'pb-hud');
  const pill = el('button', 'pb-pill pb-panel');
  pill.type = 'button';
  pill.setAttribute('aria-label', t('ui.hud.dewPill.aria'));
  pill.innerHTML = `<span class="pb-ico-wrap pb-res-ico" aria-hidden="true">${iconSvg('dew')}</span><b>0</b><small></small><span class="pb-eggbars"></span>`;
  const $points = pill.querySelector('b')!;
  const $rate = pill.querySelector('small')!;
  const $eggBars = pill.querySelector('.pb-eggbars')!;
  const resStardust = el('span', 'pb-res');
  resStardust.hidden = true;
  resStardust.setAttribute('aria-label', t('resource.stardust.name'));
  resStardust.append(icon('stardust'), el('b'));
  const resTickets = el('span', 'pb-res');
  resTickets.hidden = true;
  resTickets.setAttribute('aria-label', t('resource.ticket.plural'));
  resTickets.append(icon('ticket'), el('b'));
  // Window size control: one tap steps Mini → Standard → Max (the shell keeps the window on screen).
  const winBtn = el('button', 'pb-winbtn pb-panel');
  winBtn.type = 'button';
  winBtn.hidden = true;
  winBtn.append(icon('window'), el('span', 'pb-winbtn-label'));
  hud.append(pill, resStardust, resTickets, winBtn);
  let winPreset: WindowPresetState | null = null;
  /** Window preset label: shell catalog name for the stable preset id (Mini/Standard/Max), else the shell's label. */
  const presetLabel = (id: string | null): string => {
    const raw = winPreset?.presets.find((p) => p.id === id)?.label ?? id ?? '';
    return id ? messageText(`shell.window.${id}.label`, raw) : raw;
  };
  function refreshWinBtn(): void {
    if (!winPreset || !desktop?.setWindowPreset) { winBtn.hidden = true; return; }
    winBtn.hidden = false;
    const next = nextPresetId(winPreset.presets.map((p) => p.id), winPreset.active);
    (winBtn.querySelector('.pb-winbtn-label') as HTMLElement).textContent = presetLabel(winPreset.active);
    const text = t('ui.hud.window.title', { current: presetLabel(winPreset.active), next: presetLabel(next) });
    winBtn.title = text;
    winBtn.setAttribute('aria-label', text);
  }
  winBtn.addEventListener('click', () => {
    if (!winPreset) return;
    const next = nextPresetId(winPreset.presets.map((p) => p.id), winPreset.active);
    if (next) desktop?.setWindowPreset?.(next);
  });
  function onPresetState(st: WindowPresetState, announce: boolean): void {
    winPreset = st;
    refreshWinBtn();
    if (announce && !st.fitted && st.requested && st.active && st.requested !== st.active) showToast(() => t('ui.hud.window.doesNotFit', { requested: presetLabel(st.requested), active: presetLabel(st.active) }), 6);
    if (panel === 'settings') renderSheet();
  }

  const dock = el('div', 'pb-dock pb-panel');
  dock.setAttribute('role', 'toolbar');
  dock.setAttribute('aria-label', t('ui.nav.dock.aria'));
  type DockId = PanelId | 'home' | 'journal';
  const dockButtons = new Map<DockId, HTMLButtonElement>();
  // Home (the living diorama) · Eggs · Wishes · Collection · Habitat · Journal · Shop · Settings
  const byId = (id: string) => [...DOCK, WISHES_DOCK].find((d) => d.id === id)!;
  const dockDefs: { id: DockId }[] = [HOME_DOCK, byId('eggs'), WISHES_DOCK, byId('collection'), byId('habitat'), JOURNAL_DOCK, byId('shop'), byId('settings')];
  for (const d of dockDefs) {
    const b = el('button');
    b.type = 'button';
    b.dataset.dock = d.id;
    const label = dockLabel(d.id);
    b.innerHTML = `${iconSvg(PANEL_IDENTITY[d.id]?.icon ?? 'sparkle', 'pb-ico pb-dock-ico')}<span class="pb-dock-label"></span>`;
    b.querySelector('.pb-dock-label')!.textContent = label;
    b.title = label;
    b.setAttribute('aria-label', label); // badge dots must not change the button's name
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => dockClick(d.id));
    if (d.id === 'wishes' || d.id === 'journal') b.hidden = true; // appear only while their runtime exists
    dock.appendChild(b);
    dockButtons.set(d.id, b);
  }

  const sheet = el('div', 'pb-sheet pb-panel');
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-labelledby', 'pb-sheet-title');
  const markers = el('div', '');
  const hint = el('div', 'pb-hint pb-panel');
  const toast = el('div', 'pb-toast pb-panel');
  toast.setAttribute('aria-live', 'polite');
  const card = el('div', 'pb-card pb-card-surface pb-panel');
  const reveal = el('div', 'pb-reveal pb-panel');
  reveal.style.display = 'none';
  // Desktop Companion presentation: the same living world framed close on one friend, with calm minimal chrome.
  const companion = el('div', 'pb-companion pb-panel');
  companion.hidden = true;
  const compKicker = el('small', 'pb-companion-kicker'); compKicker.textContent = t('ui.hud.companion.kicker');
  const compName = el('b', 'pb-companion-name');
  const compLine = el('small', 'pb-companion-line');
  const compDew = el('small', 'pb-companion-dew');
  const compBack = el('button', 'pb-companion-back');
  compBack.type = 'button';
  compBack.textContent = t('ui.hud.companion.fullGarden');
  compBack.setAttribute('aria-label', t('ui.hud.companion.fullGardenAria'));
  compBack.addEventListener('click', () => setSetting('presentation', 'diorama'));
  companion.append(compKicker, compName, compLine, compDew, compBack);
  // ── World Camera controls: the same persistent WorldCamera as wheel / drag / keys, reachable by mouse, trackpad and keyboard.
  const camBar = el('div', 'pb-cambar pb-panel');
  camBar.setAttribute('role', 'toolbar');
  camBar.setAttribute('aria-label', t('ui.hud.camera.aria'));
  const CAM_ICON = {
    in: iconSvg('zoomIn'),
    out: iconSvg('zoomOut'),
    fit: iconSvg('fit'),
    reset: iconSvg('reset'),
    follow: iconSvg('follow'),
    back: iconSvg('back'),
  };
  const camBtn = (cls: string, icon: string, label: string): HTMLButtonElement => {
    const b = el('button', `pb-cambtn ${cls}`);
    b.type = 'button';
    b.title = label;
    b.setAttribute('aria-label', label);
    b.innerHTML = icon;
    camBar.appendChild(b);
    return b;
  };
  const camIn = camBtn('pb-cam-in', CAM_ICON.in, t('ui.hud.camera.zoomIn'));
  const camOut = camBtn('pb-cam-out', CAM_ICON.out, t('ui.hud.camera.zoomOut'));
  const camFit = camBtn('pb-cam-fit', CAM_ICON.fit, t('ui.hud.camera.fitWorld'));
  const camHabitat = camBtn('pb-cam-habitat', iconSvg('habitat'), t('ui.hud.camera.focusHabitat'));
  camBar.appendChild(el('span', 'pb-cam-sep'));
  const camReset = camBtn('pb-cam-reset', CAM_ICON.reset, t('ui.hud.camera.reset'));
  const camFollow = camBtn('pb-cam-follow', CAM_ICON.follow, t('ui.hud.camera.follow'));
  const camResume = camBtn('pb-cam-resume', CAM_ICON.back, t('ui.hud.camera.resume'));
  // Hold a zoom button for continuous, damped zoom; a single tap is one comfortable step (the camera interpolates).
  const holdZoom = (b: HTMLButtonElement, factor: number): void => {
    let timer = 0;
    const stop = (): void => { if (timer) { clearInterval(timer); timer = 0; } };
    b.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      world.worldCamera.zoomBy(factor);
      stop();
      timer = window.setInterval(() => world.worldCamera.zoomBy(Math.pow(factor, 0.2)), 60);
    });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) b.addEventListener(ev, stop);
    // keyboard: Enter/Space fire click with detail 0 → one step
    b.addEventListener('click', (e) => { if (e.detail === 0) world.worldCamera.zoomBy(factor); });
  };
  holdZoom(camIn, 0.8);
  holdZoom(camOut, 1.25);
  camFit.addEventListener('click', () => { world.rig.framing = 'diorama'; world.worldCamera.focusWorld(false); });
  camReset.addEventListener('click', () => { world.rig.framing = 'diorama'; world.worldCamera.reset(false); });
  camHabitat.addEventListener('click', () => { world.rig.framing = 'diorama'; world.worldCamera.setProfile('habitat', false); });
  camFollow.addEventListener('click', () => {
    const wc = world.worldCamera;
    if (wc.followId) { wc.stopFollow(); return; }
    const info = world.presentationInfo();
    const target = (info.companionId && world.agents.find((a) => a.id === info.companionId)) || world.agents[0];
    if (target && wc.focusCreature(target.id, true, false)) world.rig.framing = 'creature';
  });
  camResume.addEventListener('click', () => {
    // Inside Companion this is exactly "Full garden": one presentation switch that also hands the manual view back.
    if (document.body.dataset.pbPresentation === 'companion') { setSetting('presentation', 'diorama'); return; }
    world.worldCamera.resumeManualView(false);
    world.rig.framing = 'diorama';
  });
  const refreshCamBar = (): void => {
    const wc = world.worldCamera;
    const following = !!wc.followId;
    // Titles/aria are re-applied here so a language switch refreshes the camera bar with the rest of the chrome.
    const labelCam = (b: HTMLButtonElement, label: string): void => { b.title = label; b.setAttribute('aria-label', label); };
    labelCam(camIn, t('ui.hud.camera.zoomIn'));
    labelCam(camOut, t('ui.hud.camera.zoomOut'));
    labelCam(camFit, t('ui.hud.camera.fitWorld'));
    labelCam(camHabitat, t('ui.hud.camera.focusHabitat'));
    labelCam(camReset, t('ui.hud.camera.reset'));
    labelCam(camResume, t('ui.hud.camera.resume'));
    camResume.hidden = !(following && wc.canResumeManualView);
    camFollow.classList.toggle('on', following);
    camFollow.title = following ? t('ui.hud.camera.following') : t('ui.hud.camera.follow');
    camFollow.setAttribute('aria-label', following ? t('ui.hud.camera.stopFollowing') : t('ui.hud.camera.follow'));
    camFollow.setAttribute('aria-pressed', following ? 'true' : 'false');
    camFollow.hidden = world.agents.length === 0;
    // Narrow windows: an open sheet spans the full width, so the camera bar steps aside until it closes (wheel/pinch still zoom).
    const sheetOpen = sheet.style.display !== 'none' && sheet.style.visibility !== 'hidden' && sheet.childElementCount > 0;
    camBar.style.visibility = sheetOpen && window.innerWidth < 400 ? 'hidden' : '';
    const h = wc.desiredViewHeight;
    camIn.disabled = h <= wc.minHeight + 1e-3;
    camOut.disabled = h >= wc.maxHeight - 1e-3;
  };
  window.setInterval(refreshCamBar, 250);
  refreshCamBar();
  root.append(hud, dock, sheet, markers, hint, toast, card, reveal, companion, camBar);
  document.body.appendChild(root);

  // ── state
  let panel: PanelId | null = null;
  let placing: { id: string; label: string } | null = null;
  /** Inline Habitat dialogs: full-land choice, replacement target chooser, or the mandatory removal warning. */
  type LandDialog =
    | { kind: 'full'; tileId: string; tileName: string }
    | { kind: 'replace'; tileId: string; tileName: string }
    | { kind: 'remove'; tileId: string; tileName: string; impact: ReturnType<PlayerApi['removalImpact']> };
  let landDialog: LandDialog | null = null;
  let lastReward: { item: OwnedRewardView; duplicate: boolean } | null = null;
  let markerTimer = 0;
  let lastHatched: CreatureEntry | null = null;
  let resetArmed = false;
  let emoteSeed = Math.floor(Math.random() * 6);
  let offlineShown = false;
  let soundOn = api.view().settings.sound;
  let lastBalance: BalanceSnapshot | null = null;
  let pillCueTimer = 0;
  // Information architecture: panels open on their calmest primary view; disclosures remember their state per session.
  let settingsTab: SettingsTabId = 'graphics';
  let habitatTab: HabitatTabId = 'tiles';
  let collectionTab: CollectionTabId = 'critters';
  /** Collection: the friend whose profile is open (null = the catalog grid), and the active filter chip. */
  let profileId: string | null = null;
  let collFilter: CollectionFilter = 'all';
  let collMoreFilters = false;
  let renaming = false;
  let wishMachine = 'creature';
  const wishPool: Record<string, string> = {};
  /** "Just drawn" card: resolved on every render so a language switch re-renders it in the new locale. */
  let lastWish: { render: () => { text: string; title: string; rarity: string; kept: boolean; detail: string } } | null = null;
  /** Re-opens the currently shown reveal in the active locale when the language changes underneath it. */
  let activeReveal: (() => void) | null = null;
  const openFolds = new Set<string>();
  let pendingFocusKey: string | null = null;

  const project = new THREE.Vector3();
  const tileSize = content.standards.tile.size;

  // ── toast: floating above the dock while playing; inline at the top of the open sheet so it never covers chrome or controls.
  // Messages are passed as strings (host notices) or as thunks that translate on read, so a language switch can
  // re-render a toast that is still on screen without ever keeping stale copy around.
  type LocalizedText = string | (() => string);
  const resolveText = (text: LocalizedText): string => (typeof text === 'function' ? text() : text);
  let toastTimer = 0;
  let inlineToast: { text: string; onDismiss?: () => void } | null = null;
  let liveToast: { text: LocalizedText; seconds: number; onDismiss?: () => void; mode: 'floating' | 'inline' } | null = null;
  function showToast(text: LocalizedText, seconds = 4, onDismiss?: () => void): void {
    clearTimeout(toastTimer);
    const resolved = resolveText(text);
    if (panel) {
      liveToast = { text, seconds, onDismiss, mode: 'inline' };
      inlineToast = { text: resolved, onDismiss };
      toast.classList.remove('show');
      toast.textContent = '';
      renderSheet();
      toastTimer = window.setTimeout(() => {
        inlineToast = null;
        liveToast = null;
        if (panel) renderSheet();
        if (onDismiss) onDismiss();
      }, seconds * 1000);
      return;
    }
    inlineToast = null;
    liveToast = { text, seconds, onDismiss, mode: 'floating' };
    toast.textContent = '';
    toast.append(icon('sparkle', 'pb-ico-wrap pb-toast-ico'), resolved);
    if (onDismiss) {
      const x = el('button');
      x.textContent = t('ui.common.dismiss');
      x.addEventListener('click', () => {
        hideToast();
        onDismiss();
      });
      toast.append(x);
    }
    toast.classList.add('show');
    toastTimer = window.setTimeout(() => {
      toast.classList.remove('show');
      liveToast = null;
      if (onDismiss) onDismiss();
    }, seconds * 1000);
  }
  function hideToast(): void {
    toast.classList.remove('show');
    liveToast = null;
    clearTimeout(toastTimer);
  }
  function dismissInlineToast(): void {
    const cb = inlineToast?.onDismiss;
    inlineToast = null;
    liveToast = null;
    clearTimeout(toastTimer);
    if (panel) { renderSheet(); focusFirst(); }
    cb?.();
  }

  function resultText(r: PlayerResult, cost = 0, pointsNow = 0): string {
    if (r.ok) return '';
    switch (r.reason) {
      case 'poor': return t('ui.common.error.poor', { amount: fmtPoints(cost - pointsNow) });
      case 'full': return t('ui.common.error.full');
      case 'owned': return t('ui.common.error.owned');
      case 'locked': return t('ui.common.error.locked');
      case 'busy': return t('ui.common.error.busy');
      case 'blocked': return t('ui.common.error.blocked');
      case 'storage': return t('ui.common.error.storage');
      case 'conflict': return t('ui.common.error.conflict');
      default: return t('ui.common.error.unknown');
    }
  }

  // ── pill + dock
  /** V4 reward feel: the dew pill lifts a little when shown dew grows, and settles softly when a purchase spends it. */
  let spendCueUntil = 0;
  function playPillCue(cue: 'gain' | 'spend'): void {
    // a purchase's settle is the moment that matters: a passive dew tick right after it never cuts it short
    if (cue === 'gain' && performance.now() < spendCueUntil) return;
    if (cue === 'spend') spendCueUntil = performance.now() + 640;
    window.clearTimeout(pillCueTimer);
    pill.classList.remove('is-gain', 'is-spend');
    pill.removeAttribute('data-balance-cue');
    if (REDUCED()) return; // CSS also removes the animation; no class churn when motion is unwanted
    void pill.offsetWidth; // restart the one-shot even when two gains arrive back to back
    pill.dataset.balanceCue = cue;
    pill.classList.add(cue === 'gain' ? 'is-gain' : 'is-spend');
    pillCueTimer = window.setTimeout(() => {
      pill.classList.remove('is-gain', 'is-spend');
      pill.removeAttribute('data-balance-cue');
    }, cue === 'gain' ? 700 : 640);
  }

  /** Decorative, aria-hidden CSS-only soft shapes. They never add copy, focus stops or hit targets. */
  function sparkleLayer(count: number, variant: 'reward' | 'discovery' | 'hatch'): HTMLSpanElement {
    const layer = el('span', `pb-sparkles pb-sparkles--${variant}`);
    layer.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < count; i++) layer.appendChild(el('i'));
    return layer;
  }

  function refreshPill(v: PlayerView): void {
    const balance = balanceSnapshot(v.points);
    const cue = balanceCue(lastBalance, balance);
    lastBalance = balance;
    if (cue) playPillCue(cue);
    $points.textContent = fmtPoints(v.points);
    $rate.textContent = fmtRate(v.ratePerMinute);
    $eggBars.textContent = '';
    for (const egg of v.eggs.slice(0, 3)) {
      const p = eggProgress(egg);
      const name = eggLabel(egg);
      const bar = el('span', `pb-eggbar${egg.ready ? ' ready' : ''}`);
      bar.title = t('ui.hud.eggBar.title', { name, progress: p.label });
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-label', name);
      bar.setAttribute('aria-valuemin', '0');
      bar.setAttribute('aria-valuemax', '100');
      bar.setAttribute('aria-valuenow', String(p.pct));
      bar.setAttribute('aria-valuetext', p.label);
      const fill = el('i');
      fill.style.width = `${p.pct}%`;
      bar.style.setProperty('--pb-egg-fill', `${p.pct}%`);
      bar.appendChild(fill);
      $eggBars.appendChild(bar);
    }
    if (!v.eggs.length) {
      const empty = el('span', 'pb-eggbar');
      empty.title = eggSummary(v.eggs, v.incubatorSlots);
      $eggBars.appendChild(empty);
    }
    // Stardust and tickets are wishing currencies: shown only while the wishing machines exist, never a second dew counter.
    const g = v.gacha;
    resStardust.hidden = !g;
    resTickets.hidden = !g || !g.machines.some((m) => m.tickets > 0);
    if (g) {
      resStardust.querySelector('b')!.textContent = fmtPoints(g.stardust);
      resStardust.title = formatResource(g.stardust, 'stardust');
      const tickets = g.machines.reduce((n, m) => n + m.tickets, 0);
      resTickets.querySelector('b')!.textContent = String(tickets);
      resTickets.title = formatResource(tickets, 'ticket');
    }
  }

  /** Which dock entry is lit: Home when no panel is open; Journal while Collection shows its journal page. */
  function activeDock(): DockId {
    if (!panel) return 'home';
    if (panel === 'collection' && collectionTab === 'journal') return 'journal';
    return panel;
  }
  function refreshDock(v: PlayerView): void {
    document.body.dataset.pbPanel = panel ?? '';
    syncViewInset();
    const eggsReady = v.eggs.filter((e) => e.ready).length;
    const news = v.creatures.filter((c) => c.isNew).length;
    const wishesBtn = dockButtons.get('wishes');
    if (wishesBtn) wishesBtn.hidden = !v.gacha;
    const journalBtn = dockButtons.get('journal');
    if (journalBtn) journalBtn.hidden = !v.journal;
    const lit = activeDock();
    for (const [id, b] of dockButtons) {
      // Re-label here too, so a language switch updates every dock button immediately (id stays the stable key).
      const label = dockLabel(id);
      const labelEl = b.querySelector('.pb-dock-label');
      if (labelEl) labelEl.textContent = label;
      b.title = label;
      b.setAttribute('aria-label', label);
      b.setAttribute('aria-pressed', lit === id ? 'true' : 'false');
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

  /** Dock routing: Home closes whatever is open; Journal is the Collection journal page (one destination, two doors). */
  function dockClick(id: DockId): void {
    if (id === 'home') {
      if (placing) stopPlacement();
      if (panel) togglePanel(panel);
      refreshDock(api.view());
      return;
    }
    if (id === 'journal') {
      if (panel === 'collection' && collectionTab === 'journal') { togglePanel('collection'); return; }
      collectionTab = 'journal';
      profileId = null;
      if (panel === 'collection') { sheet.scrollTop = 0; renderSheet(); refreshDock(api.view()); return; }
      togglePanel('collection');
      return;
    }
    if (id === 'collection' && panel !== 'collection') { collectionTab = 'critters'; profileId = null; }
    if (id === 'collection' && panel === 'collection' && collectionTab === 'journal') {
      collectionTab = 'critters';
      sheet.scrollTop = 0;
      renderSheet();
      refreshDock(api.view());
      return;
    }
    togglePanel(id);
  }

  // ── sheet panels
  function focusFirst(): void {
    (sheet.querySelector<HTMLElement>('button, input, select') ?? sheet).focus({ preventScroll: true });
  }

  /**
   * The sheet header: the screen's illustrated badge, its title (with an optional quiet subtitle), a count chip and a
   * close button. Sticky, so the player always knows where they are and how to leave.
   */
  function sheetTitle(title: string, extra = '', count = '', under?: HTMLElement): void {
    const id = panel === 'collection' && collectionTab === 'journal' ? 'journal' : panel ?? 'home';
    const head = el('div', 'pb-sheet-head');
    const badge = el('span', 'pb-sheet-badge');
    badge.appendChild(icon(PANEL_IDENTITY[id]?.icon ?? 'sparkle'));
    const h = el('h3');
    h.id = 'pb-sheet-title';
    h.textContent = title;
    if (extra) {
      const s = el('small');
      s.textContent = extra;
      h.appendChild(s);
    }
    const titles = el('div', 'pb-sheet-titles');
    titles.appendChild(h);
    if (under) titles.appendChild(under);
    head.append(badge, titles);
    if (count) {
      const c = el('span', 'pb-sheet-count');
      c.textContent = count;
      head.appendChild(c);
    }
    const close = el('button', 'pb-sheet-close');
    close.type = 'button';
    close.title = t('ui.common.close', { title });
    close.setAttribute('aria-label', t('ui.common.close', { title }));
    close.dataset.focusKey = 'sheet-close';
    close.appendChild(icon('close'));
    close.addEventListener('click', () => { if (panel) togglePanel(panel); });
    head.appendChild(close);
    sheet.appendChild(head);
  }

  /**
   * Compact trial indicator in the sheet header: a small "Trial" tag that opens to the full disclosure. The disclosure
   * stays in the DOM (screen readers and the honest-copy checks read it); it just no longer takes a banner's room.
   */
  function trialIndicator(text: string): void {
    const head = sheet.querySelector('.pb-sheet-head');
    const d = el('details', 'pb-trial-banner') as HTMLDetailsElement;
    d.setAttribute('role', 'note');
    const sum = el('summary');
    sum.setAttribute('aria-label', t('ui.common.trial.aria', { text }));
    sum.append(icon('info'), el('span'));
    (sum.lastChild as HTMLElement).textContent = t('ui.common.trial.badge');
    const body = el('p');
    body.textContent = text;
    d.append(sum, body);
    const close = head?.querySelector('.pb-sheet-close');
    if (head && close) head.insertBefore(d, close);
    else sheet.appendChild(d);
  }

  /** A section heading with an optional right-aligned count. */
  function sectionHead(label: string, parent: HTMLElement, count = ''): HTMLElement {
    const section = el('div', 'pb-section');
    const t = el('span');
    t.textContent = label;
    section.appendChild(t);
    if (count) { const c = el('span', 'pb-section-count'); c.textContent = count; section.appendChild(c); }
    parent.appendChild(section);
    return section;
  }

  /** Rarity as a soft pill with small stars (number of stars follows the economy's rarity order). */
  function rarityBadge(rarity: string): HTMLElement {
    const chip = el('span', 'pb-chip');
    chip.style.setProperty('--pb-r', `var(--pb-r-${rarity}, #b7a79d)`);
    const stars = el('span', 'pb-stars');
    for (let i = 0; i < rarityStars(rarity, rarityOrders); i++) stars.appendChild(icon('star'));
    const t = el('span');
    t.textContent = rarityLabel(rarity);
    chip.append(stars, t);
    return chip;
  }

  /** A price pill with the dew drop. */
  function priceLabel(cost: number, unit: 'dew' | 'stardust' = 'dew'): DocumentFragment {
    const f = document.createDocumentFragment();
    f.append(icon(unit === 'dew' ? 'dew' : 'stardust'));
    const t = el('span');
    t.textContent = formatResource(cost, unit, unit === 'dew' ? { compact: true } : {});
    f.append(t);
    return f;
  }

  function renderEggs(v: PlayerView): void {
    sheetTitle(t('ui.incubator.title'), t('ui.incubator.subtitle'), `${v.eggs.length}/${v.incubatorSlots}`);
    const list = el('div', 'pb-list');
    if (!v.eggs.length) emptyState(sheet, t('ui.incubator.empty.title'), v.gacha ? t('ui.incubator.empty.bodyGacha') : t('ui.incubator.empty.body'), 'egg');
    for (const egg of v.eggs) {
      const p = eggProgress(egg);
      const name = eggLabel(egg);
      const row = el('div', `pb-row pb-tcard pb-eggcard${egg.ready ? ' is-ready' : ''}`);
      row.dataset.slot = String(egg.slot);
      const art = el('span', `pb-eggart pb-eggmini${egg.ready ? ' ready' : ''}`);
      art.appendChild(icon('egg'));
      const b = el('b');
      b.textContent = name;
      const bar = el('div', 'pb-bar');
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-label', t('ui.incubator.egg.incubationAria', { name }));
      bar.setAttribute('aria-valuemin', '0');
      bar.setAttribute('aria-valuemax', '100');
      bar.setAttribute('aria-valuenow', String(p.pct));
      const fill = el('i');
      fill.style.width = `${p.pct}%`;
      bar.appendChild(fill);
      const time = el('small');
      time.textContent = p.label;
      time.className = 'pb-time';
      const actions = el('div', 'pb-egg-actions');
      if (egg.ready) {
        const btn = el('button', 'pb-primary');
        btn.type = 'button';
        btn.append(icon('sparkle'));
        btn.append(t('ui.incubator.egg.hatch'));
        btn.setAttribute('aria-label', t('ui.incubator.egg.hatch'));
        btn.addEventListener('click', () => {
          const r = api.hatch(egg.slot);
          if (!r.ok) showToast(() => resultText(r, 0, api.view().points));
        });
        actions.appendChild(btn);
      }
      if (egg.machine?.duplicate && api.gacha) {
        const trade = el('button', 'pb-secondary pb-egg-trade');
        trade.type = 'button';
        trade.dataset.action = 'trade-egg';
        trade.append(icon('stardust'), t('ui.incubator.egg.trade', { amount: formatResource(egg.machine.stardust, 'stardust') }));
        trade.title = t('ui.incubator.egg.tradeTitle');
        trade.addEventListener('click', () => {
          const r = api.gacha!.exchangeEgg(egg.slot);
          showToast(() => (r.ok ? t('ui.incubator.egg.traded', { amount: formatResource(egg.machine!.stardust, 'stardust') }) : resultText(r, 0, api.view().points)));
        });
        actions.appendChild(trade);
      }
      row.append(art, b, bar, time);
      if (actions.childElementCount) row.appendChild(actions);
      list.appendChild(row);
    }
    if (list.childElementCount) sheet.appendChild(list);
    const eggOffers = v.shop.filter((i) => i.kind === 'egg');
    if (eggOffers.length) {
      sectionHead(t('ui.incubator.findAnother'), sheet);
      const offers = el('div', 'pb-list');
      for (const item of eggOffers) {
        const label = shopLabel(item);
        const row = el('div', 'pb-row pb-tcard');
        row.dataset.shopKey = item.key;
        const ico = icon('egg');
        ico.style.width = '34px';
        ico.style.height = '34px';
        const grow = el('div', 'pb-grow');
        const b = el('b');
        b.textContent = t('ui.incubator.buy', { name: label });
        grow.appendChild(b);
        if (item.locked && item.lockedReason) {
          const sm = el('small');
          sm.textContent = shopLockedReason(item);
          grow.appendChild(sm);
        }
        const btn = el('button', 'pb-buy');
        btn.type = 'button';
        btn.append(priceLabel(item.cost));
        btn.setAttribute('aria-label', t('ui.incubator.buyAria', { name: label, amount: formatResource(item.cost, 'dew', { compact: true }) }));
        btn.disabled = !item.affordable;
        btn.addEventListener('click', () => {
          const r = api.buy(item.key);
          if (r.ok) {
            tone(520, 0); tone(780, 0.09);
            showToast(() => t('ui.incubator.egg.incubating', { name: label, time: fmtClock((eggMinutes(item) ?? 30) * 60) }));
          } else showToast(() => resultText(r, item.cost, api.view().points));
        });
        row.append(ico, grow, btn);
        offers.appendChild(row);
      }
      sheet.appendChild(offers);
    }
  }

  function eggMinutes(item: { key: string }): number | null {
    const def = content.economy.eggs[item.key.slice('egg:'.length)];
    return def?.hatchMinutes ?? null;
  }

  function action(label: string, run: () => PlayerResult, success: LocalizedText): HTMLButtonElement {
    const button = el('button', 'pb-buy');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', () => {
      const result = run();
      showToast(result.ok ? success : resultText(result));
    });
    return button;
  }

  function heading(label: string, parent: HTMLElement = sheet): void {
    const section = el('div', 'pb-section');
    section.textContent = label;
     parent.append(section);
  }

  /** Native <details> needs only a tiny state memory so re-rendering a sheet never snaps an open disclosure shut. */
  function setupFold(node: HTMLDetailsElement, key: string): HTMLDetailsElement {
    if (openFolds.has(key)) node.open = true;
    node.addEventListener('toggle', () => {
      if (node.open) openFolds.add(key);
      else openFolds.delete(key);
    });
    return node;
  }

  interface TabDef { id: string; label: string; count?: number; icon?: string; kind?: string }

  /** Accessible segmented tabs (roving tabindex, arrow/Home/End keys) shared by Settings and Habitat. */
  function buildTabs(scope: 'settings' | 'habitat' | 'wishes' | 'collection', tabs: readonly TabDef[], active: string, onSelect: (id: string) => void, ariaLabel: string): HTMLDivElement {
    const list = el('div', 'pb-tabs');
    list.setAttribute('role', 'tablist');
    list.setAttribute('aria-label', ariaLabel);
    for (const tab of tabs) {
      const b = el('button');
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.id = `pb-${scope}-tab-${tab.id}`;
      b.setAttribute('aria-controls', `pb-${scope}-panel`);
      const selected = tab.id === active;
      b.setAttribute('aria-selected', selected ? 'true' : 'false');
      b.tabIndex = selected ? 0 : -1;
      b.dataset.tab = tab.id;
      b.dataset.focusKey = `${scope}-tab:${tab.id}`;
      if (tab.icon) b.appendChild(icon(tab.icon));
      if (tab.kind) b.dataset.kind = tab.kind;
      const label = el('span');
      label.textContent = tab.label;
      b.appendChild(label);
      if (tab.count !== undefined) {
        const count = el('span', 'pb-tab-count');
        count.textContent = String(tab.count);
        b.appendChild(count);
      }
      b.addEventListener('click', () => {
        if (tab.id !== active) onSelect(tab.id);
        else b.focus({ preventScroll: true });
      });
      b.addEventListener('keydown', (e) => {
        if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
        e.preventDefault();
        const index = tabs.findIndex((entry) => entry.id === tab.id);
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (index + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
        if (next !== index) onSelect(tabs[next].id);
      });
      list.appendChild(b);
    }
    return list;
  }

  /** Warm, calm empty state with a floating illustrated emblem. */
  function emptyState(parent: HTMLElement, titleText: string, body: string, art = 'sparkle'): void {
    const box = el('div', 'pb-empty-state');
    const emblem = el('span', 'pb-empty-art');
    emblem.setAttribute('aria-hidden', 'true');
    emblem.appendChild(icon(art));
    const copy = el('div', 'pb-grow');
    const b = el('b');
    b.textContent = titleText;
    const small = el('small');
    small.textContent = body;
    copy.append(b, small);
    box.append(emblem, copy);
    parent.appendChild(box);
  }

  /** One compact, expandable rarity table. Collapsed it reads as a quiet pill; open it shows a proportion bar and named percentages. */
  function oddsFold(key: string, odds: readonly { rarity: string; percent: number }[], contextLabel = ''): HTMLDetailsElement {
    const fold = el('details', 'pb-odds');
    fold.dataset.odds = key;
    setupFold(fold, `odds:${key}`);
    const summary = el('summary');
    summary.dataset.focusKey = `odds:${key}`;
    summary.title = t('ui.wishes.odds.title');
    if (contextLabel) summary.setAttribute('aria-label', t('ui.wishes.odds.aria', { context: contextLabel }));
    const summaryText = el('span');
    summaryText.textContent = t('ui.wishes.odds.label');
    summary.appendChild(summaryText);
    fold.appendChild(summary);
    const body = el('div', 'pb-odds-body');
    const bar = el('div', 'pb-odds-bar');
    bar.setAttribute('aria-hidden', 'true');
    const legend = el('div', 'pb-odds-legend');
    for (const entry of odds) {
      const tone = `var(--pb-r-${entry.rarity}, #b7a79d)`;
      const seg = el('i');
      seg.style.setProperty('--pb-r', tone);
      seg.style.flexGrow = String(Math.max(0, entry.percent));
      if (entry.percent <= 0) seg.style.display = 'none';
      bar.appendChild(seg);
      const item = el('span', 'pb-odds-item');
      const dot = el('i');
      dot.style.setProperty('--pb-r', tone);
      const text = el('span');
      const pctDigits = Number.isInteger(entry.percent) ? 0 : 1;
      text.textContent = `${rarityLabel(entry.rarity)} ${formatPercent(entry.percent / 100, pctDigits)}`;
      item.append(dot, text);
      legend.appendChild(item);
    }
    body.append(bar, legend);
    fold.appendChild(body);
    return fold;
  }

  /**
   * A creature face for lists: the real rig drawn once by the shared renderer (cached). The element is returned at once
   * with the variant's body colour behind it; the picture arrives on the next frame so a panel never waits for WebGL.
   */
  // Portraits are drawn one at a time, never several in one frame (ADR 0018: no first-use hitches), and the roster's
  // are drawn quietly shortly after start so opening Collection finds them ready.
  const portraitQueue: Array<() => void> = [];
  let portraitPumping = false;
  const pumpPortraits = (): void => {
    const job = portraitQueue.shift();
    if (!job) { portraitPumping = false; return; }
    job();
    window.setTimeout(pumpPortraits, 60);
  };
  const enqueuePortrait = (job: () => void): void => {
    portraitQueue.push(job);
    if (!portraitPumping) { portraitPumping = true; window.setTimeout(pumpPortraits, 30); }
  };
  /** Which friend wears a look in its preview: its first wearer, else the first species it fits. */
  const skinPreview = (skin: OwnedRewardView, creatures: readonly { id: string; species: string; variant: string }[]): { sp: string; vr: string } | null => {
    const wearer = (skin.wornBy ?? []).map((id) => creatures.find((c) => c.id === id)).find(Boolean);
    const sp = wearer?.species ?? skin.compatibleWith?.[0];
    const vr = wearer?.variant ?? (sp ? Object.keys(content.families.families[sp]?.variants ?? {})[0] : undefined);
    return sp && vr ? { sp, vr } : null;
  };
  window.setTimeout(() => {
    const view = api.view();
    for (const cr of view.creatures) {
      for (const px of [176, 120]) enqueuePortrait(() => { void world.creaturePortraitAsync(cr.species, cr.variant, cr.skinId ?? null, px); });
    }
    for (const skin of view.inventory.filter((item) => item.kind === 'skin')) {
      const pv = skinPreview(skin, view.creatures);
      if (pv) enqueuePortrait(() => { void world.creaturePortraitAsync(pv.sp, pv.vr, skin.definition, 176); });
    }
  }, 4000);

  // Grid portraits load only when their card scrolls into view, so a 60-card catalog never queues 60 renders at once.
  const lazyJobs = new WeakMap<Element, () => void>();
  const lazyObserver = typeof IntersectionObserver === 'function' ? new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const job = lazyJobs.get(e.target);
      lazyObserver?.unobserve(e.target);
      lazyJobs.delete(e.target);
      if (job) enqueuePortrait(job);
    }
  }, { root: sheet, rootMargin: '96px' }) : null; // the sheet is the scroller: cards below its fold wait
  function portrait(species: string, variant: string, size: 'sm' | 'md' | 'lg' = 'md', skinId?: string | null, lazy = false): HTMLSpanElement {
    const frame = el('span', `pb-portrait pb-portrait-${size}`);
    frame.setAttribute('aria-hidden', 'true');
    const hex = content.families.families[species]?.variants?.[variant]
      ? undefined
      : content.palette.colors[content.creature.variants[variant]?.colors.body ?? '']?.hex;
    if (hex) frame.style.setProperty('--pb-sw', hex);
    const px = size === 'sm' ? 120 : size === 'lg' ? 256 : 176;
    // Models and sculpts load asynchronously: a not-yet-ready creature reports null, so try again a few times.
    const attempt = (n: number): void => {
      void world.creaturePortraitAsync(species, variant, skinId ?? null, px).then((url) => {
        if (!url) {
          if (n < 5) window.setTimeout(() => enqueuePortrait(() => attempt(n + 1)), 400 * (n + 1));
          return;
        }
        show(url);
      });
    };
    const show = (url: string): void => {
      const img = new Image();
      img.alt = '';
      img.decoding = 'async';
      img.src = url;
      frame.appendChild(img);
      frame.classList.add('ready');
    };
    if (lazy && lazyObserver) { lazyJobs.set(frame, () => attempt(0)); lazyObserver.observe(frame); }
    else enqueuePortrait(() => attempt(0));
    return frame;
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
      chip.textContent = rarityLabel(rarity);
      chip.style.setProperty('--pb-r', `var(--pb-r-${rarity})`);
      grow.append(chip);
    }
    row.append(grow);
    return row;
  }

  /**
   * Pick one of a few things without a dropdown (V01): a short list is a row of chips you tap; a longer one is a
   * stepper (‹ current ›) that cycles. Same contract as before: choose() returns the result, a refusal puts the old
   * choice back and says why.
   */
  function chooser(label: string, choices: readonly { value: string; label: string }[], selected: string, choose: (id: string) => PlayerResult): HTMLElement {
    const group = el('div', 'pb-choice');
    group.setAttribute('role', 'radiogroup');
    group.setAttribute('aria-label', label);
    let current = selected;
    const apply = (value: string): void => {
      if (value === current) return;
      const result = choose(value);
      if (!result.ok) { showToast(resultText(result)); return; }
      current = value;
      paint();
    };
    let paint = (): void => {};
    if (choices.length <= 4) {
      const buttons = choices.map((choice) => {
        const b = el('button', 'pb-choice-chip');
        b.type = 'button';
        b.setAttribute('role', 'radio');
        b.textContent = choice.label;
        b.addEventListener('click', () => apply(choice.value));
        b.addEventListener('keydown', (ev) => {
          if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
          ev.preventDefault();
          const at = choices.findIndex((c) => c.value === current);
          const next = choices[(at + (ev.key === 'ArrowRight' ? 1 : choices.length - 1)) % choices.length]!;
          apply(next.value);
          group.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
        });
        group.appendChild(b);
        return { b, value: choice.value };
      });
      paint = () => { for (const { b, value } of buttons) { b.setAttribute('aria-checked', String(value === current)); b.tabIndex = value === current ? 0 : -1; } };
    } else {
      group.classList.add('pb-choice-step');
      const prev = el('button', 'pb-choice-arrow'); prev.type = 'button'; prev.textContent = '‹'; prev.setAttribute('aria-label', `Previous: ${label}`);
      const next = el('button', 'pb-choice-arrow'); next.type = 'button'; next.textContent = '›'; next.setAttribute('aria-label', `Next: ${label}`);
      const name = el('span', 'pb-choice-name');
      name.setAttribute('role', 'radio');
      name.setAttribute('aria-checked', 'true');
      const step = (d: number): void => {
        const at = Math.max(0, choices.findIndex((c) => c.value === current));
        apply(choices[(at + d + choices.length) % choices.length]!.value);
      };
      prev.addEventListener('click', () => step(-1));
      next.addEventListener('click', () => step(1));
      paint = () => { const at = choices.find((c) => c.value === current); name.textContent = at?.label ?? choices[0]?.label ?? ''; };
      group.append(prev, name, next);
    }
    paint();
    return group;
  }

  function duplicates(item: OwnedRewardView | CreatureEntry): HTMLButtonElement {
    return action(t('ui.common.exchangeDuplicate'), () => api.exchange(item.id), () => t('ui.common.exchangeDuplicateToast'));
  }

  /** Journal: friendships, the memory album (biography lines, keepsakes) and one-time milestones. */
  function renderJournal(j: JournalView): void {
    const panelEl = el('div', 'pb-tabpanel');
    panelEl.id = 'pb-collection-panel';
    panelEl.setAttribute('role', 'tabpanel');
    panelEl.setAttribute('aria-labelledby', `pb-collection-tab-${collectionTab}`);
    panelEl.dataset.tabPanel = 'journal';
    sheet.appendChild(panelEl);
    if (j.trial) trialIndicator(t('ui.journal.trialNote', { trial: trialLabel(j as unknown as { trial?: string; trialKey?: string }, j.trial) }));
    const now = Date.now();
    // ── real rendered-scene memories: manual snapshots always; automatic only when the player opted in.
    sectionHead(t('ui.journal.snapshot.title'), panelEl, j.snapshots.length ? String(j.snapshots.length) : '');
    const snapNote = el('small', 'pb-muted-note');
    snapNote.textContent = t('ui.journal.snapshot.note');
    panelEl.appendChild(snapNote);
    if (typeof api.takeSnapshot === 'function') {
      const take = el('button', 'pb-action pb-secondary pb-snap-take');
      take.type = 'button';
      take.append(icon('camera'), t('ui.journal.snapshot.take'));
      take.dataset.focusKey = 'snapshot-take';
      take.setAttribute('aria-label', t('ui.journal.snapshot.takeAria'));
      take.addEventListener('click', () => {
        const r = api.takeSnapshot?.();
        if (r && !r.ok) showToast(() => (r.reason === 'full' ? t('ui.journal.snapshot.full') : r.reason === 'blocked' ? t('ui.journal.snapshot.nothing') : resultText(r)));
        else if (r?.ok) { tone(740, 0, 0.14, 'sine', 0.035); showToast(() => t('ui.journal.snapshot.kept')); }
      });
      panelEl.appendChild(take);
    }
    if (!j.snapshots.length) {
      // no tall empty block: one quiet line under the snapshot action
      const none = el('small', 'pb-muted-note pb-empty-state pb-snap-none');
      none.textContent = t('ui.journal.snapshot.empty');
      panelEl.appendChild(none);
    }
    else {
      const grid = el('div', 'pb-snap-grid');
      for (const s of [...j.snapshots].reverse()) {
        const caption = snapshotCaption(s as SnapshotView & { captionMessage?: LocalizedMessageRef });
        const card = el('figure', 'pb-snap');
        card.dataset.snapshot = s.id;
        const img = el('img', 'pb-snap-img');
        img.src = s.image;
        img.alt = caption;
        img.loading = 'lazy';
        img.decoding = 'async';
        img.draggable = false;
        if (s.width) img.width = s.width;
        if (s.height) img.height = s.height;
        const cap = el('figcaption', 'pb-snap-cap');
        const title = el('b'); title.textContent = caption;
        const when = journalWhen(s.at, now);
        const meta = el('small'); meta.textContent = s.auto ? t('ui.journal.snapshot.metaAuto', { when }) : t('ui.journal.snapshot.metaManual', { when });
        cap.append(title, meta);
        const letGo = el('button', 'pb-snap-remove');
        letGo.type = 'button';
        letGo.textContent = t('ui.journal.snapshot.letGo');
        letGo.dataset.focusKey = `snapshot-remove:${s.id}`;
        letGo.setAttribute('aria-label', t('ui.journal.snapshot.letGoAria', { caption }));
        letGo.addEventListener('click', () => {
          const r = api.removeSnapshot?.(s.id);
          if (r && !r.ok) showToast(() => resultText(r));
          else if (r?.ok) showToast(() => t('ui.journal.snapshot.letGoToast'));
        });
        card.append(img, cap, letGo);
        grid.appendChild(card);
      }
      panelEl.appendChild(grid);
    }
    sectionHead(t('ui.journal.friends.title'), panelEl, j.bonds.length ? String(j.bonds.length) : '');
    if (!j.bonds.length) emptyState(panelEl, t('ui.journal.friends.empty.title'), t('ui.journal.friends.empty.body'), 'friends');
    const roster = new Map(api.view().creatures.map((c) => [c.id, c] as const));
    const bondGrid = el('div', 'pb-grid-cards pb-bond-grid');
    if (j.bonds.length) panelEl.appendChild(bondGrid);
    for (const b of j.bonds) {
      const level = bondLevel(b);
      const row = el('div', 'pb-row pb-tcard pb-bond-card');
      row.dataset.bond = b.creatureId;
      row.dataset.bondLevel = b.levelId;
      const who = roster.get(b.creatureId);
      if (who) row.appendChild(portrait(who.species, who.variant, 'md', who.skinId, true));
      else { const ph = el('span', 'pb-portrait'); ph.appendChild(icon('heart')); row.appendChild(ph); }
      const meta = el('div', 'pb-grow');
      const nm = el('b'); nm.textContent = b.name;
      const lvl = el('small', 'pb-bond-level');
      lvl.textContent = b.nextAt === null ? t('ui.journal.bond.top', { level }) : t('ui.journal.bond.progress', { level, points: b.points, nextAt: b.nextAt });
      meta.append(nm, lvl);
      const bar = el('div', 'pb-bar');
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-valuemin', '0');
      bar.setAttribute('aria-valuemax', '100');
      bar.setAttribute('aria-valuenow', String(Math.round(b.progress * 100)));
      bar.setAttribute('aria-label', t('ui.common.friendship.progressAria', { name: b.name }));
      const fill = el('i');
      fill.style.width = `${Math.round(b.progress * 100)}%`;
      bar.appendChild(fill);
      meta.appendChild(bar);
      if (b.talent) {
        const talent = el('small', 'pb-talent');
        talent.textContent = keyedText(b, 'talentKey', b.talent);
        talent.dataset.talent = b.talent;
        meta.appendChild(talent);
      }
      if (b.loves.length) {
        const loves = el('small', 'pb-loves');
        loves.textContent = t('ui.common.loves', { loves: bondLoves(b).join(', ') });
        meta.appendChild(loves);
      }
      if (b.about) {
        const about = el('small', 'pb-about');
        about.textContent = keyedText(b, 'aboutKey', b.about);
        meta.appendChild(about);
      }
      if (b.companions?.length) {
        const pals = el('small', 'pb-companions');
        pals.textContent = b.companions.map((c) => t('ui.collection.profile.pal', { name: c.name, role: keyedText(c, 'levelKey', c.label) })).join(' · ');
        meta.appendChild(pals);
      }
      if (b.quirk) {
        const quirk = el('small', 'pb-quirk');
        quirk.textContent = keyedText(b, 'quirkKey', b.quirk);
        meta.appendChild(quirk);
      }
      row.appendChild(meta);
      bondGrid.appendChild(row);
    }
    sectionHead(t('ui.journal.album.title'), panelEl, j.entries.length ? String(j.entries.length) : '');
    if (!j.entries.length) emptyState(panelEl, t('ui.journal.album.empty.title'), t('ui.journal.album.empty.body'), 'memory');
    const memList = el('div', 'pb-memory-list');
    if (j.entries.length) panelEl.appendChild(memList);
    const MEM_ICON: Record<string, IconName> = { hatch: 'egg', offline: 'moon', blueprint: 'blueprint', achievement: 'milestone', event: 'party', moment: 'sparkle', plot: 'plot', bond: 'heart', snapshot: 'camera' };
    for (const e of j.entries) {
      const row = el('div', 'pb-row pb-memory');
      row.dataset.memory = String(e.seq);
      row.dataset.kind = e.kind;
      const ico = el('span', 'pb-memory-ico');
      ico.appendChild(icon(MEM_ICON[e.kind] ?? 'memory'));
      const grow = el('div', 'pb-grow');
      const text = el('b');
      text.textContent = journalEntryText(e, j);
      const when = el('small');
      when.textContent = journalWhen(e.at, now);
      grow.append(text, when);
      const keep = el('button', 'pb-keep');
      keep.type = 'button';
      keep.appendChild(icon(e.favorite ? 'star' : 'starEmpty'));
      keep.setAttribute('aria-pressed', e.favorite ? 'true' : 'false');
      keep.setAttribute('aria-label', e.favorite ? t('ui.journal.album.keepAria') : t('ui.journal.album.keep'));
      keep.dataset.focusKey = `memory-keep:${e.seq}`;
      keep.addEventListener('click', () => {
        const r = api.toggleFavorite?.(e.seq);
        if (r && !r.ok) showToast(() => resultText(r));
      });
      row.append(ico, grow, keep);
      memList.appendChild(row);
    }
    sectionHead(t('ui.journal.blueprints.title'), panelEl, t('ui.common.ofTotal', { current: j.stats.blueprints, total: j.blueprints.length }));
    const bpNote = el('small', 'pb-muted-note');
    bpNote.textContent = t('ui.journal.blueprints.note');
    panelEl.appendChild(bpNote);
    const bpGrid = el('div', 'pb-grid-cards pb-badge-grid');
    if (j.blueprints.length) panelEl.appendChild(bpGrid);
    for (const bp of j.blueprints) {
      const name = keyedText(bp, 'nameKey', bp.label);
      bpGrid.appendChild(badgeCard('blueprint', t('ui.journal.blueprint.title', { name }), bp.discovered ? t('ui.journal.blueprint.discovered', { tiles: bp.tiles }) : t('ui.journal.blueprint.progress', { owned: bp.owned, tiles: bp.tiles }), bp.discovered, bp.discovered ? 1 : bp.tiles ? bp.owned / bp.tiles : 0, (row) => {
        row.dataset.blueprint = bp.habitatId;
        row.dataset.discovered = bp.discovered ? 'true' : 'false';
        if (bp.discovered) row.classList.add('is-discovered');
      }));
    }
    sectionHead(t('ui.journal.milestones.title'), panelEl, t('ui.common.ofTotal', { current: j.stats.achievementsDone, total: j.stats.achievementsTotal }));
    const msGrid = el('div', 'pb-grid-cards pb-badge-grid');
    if (j.achievements.length) panelEl.appendChild(msGrid);
    for (const a of j.achievements) {
      const title = keyedText(a, 'titleKey', a.label);
      const desc = keyedText(a, 'descriptionKey', a.description);
      msGrid.appendChild(badgeCard(a.done ? 'milestone' : 'lock', title, a.done ? desc : t('ui.journal.achievement.notYet', { description: desc }), a.done, null, (row) => {
        row.dataset.milestone = a.id;
        row.dataset.done = a.done ? 'true' : 'false';
      }));
    }
  }

  /** A journal badge: an illustrated medallion, a title and one honest line (optionally a progress bar). */
  function badgeCard(art: IconName, title: string, line: string, done: boolean, progress: number | null, tag: (row: HTMLElement) => void): HTMLElement {
    const row = el('div', 'pb-row pb-tcard pb-badge');
    tag(row);
    if (done) row.classList.add('is-done');
    const medal = el('span', 'pb-badge-art');
    medal.appendChild(icon(art));
    const titleEl = el('b'); titleEl.textContent = title;
    const l = el('small'); l.textContent = line;
    row.append(medal, titleEl, l);
    if (progress !== null && !done) {
      const bar = el('div', 'pb-bar');
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-valuemin', '0');
      bar.setAttribute('aria-valuemax', '100');
      bar.setAttribute('aria-valuenow', String(Math.round(progress * 100)));
      bar.setAttribute('aria-label', t('ui.common.progress', { title }));
      const fill = el('i'); fill.style.width = `${Math.round(progress * 100)}%`;
      bar.appendChild(fill);
      row.appendChild(bar);
    }
    return row;
  }

  /** The approved native-variant name, never an internal art code (CUR-001 etc). */
  const variantName = (species: string, variant: string): string => variantLabelFor(species, variant, content.families.families[species]?.variants?.[variant]?.label ?? '') || t('ui.collection.variant.nativeLook');

  /** Camera hand-off from a panel: in Expanded the panel stays beside the world; elsewhere it steps aside so you can see. */
  function cameraToFriend(id: string, follow: boolean): void {
    const wc = world.worldCamera;
    if (!wc.focusCreature(id, follow, false)) { showToast(() => t('ui.collection.friend.restingToast')); return; }
    world.rig.framing = 'creature';
    if (document.body.dataset.pbLayout !== 'max' && panel) togglePanel(panel);
  }

  function friendCard(c: CreatureEntry): HTMLButtonElement {
    const card = el('button', `pb-tcard pb-ccard${c.active ? '' : ' is-resting'}`);
    card.type = 'button';
    card.dataset.creatureId = c.id;
    card.style.setProperty('--pb-r', `var(--pb-r-${c.rarity}, #f3d9c6)`);
    const art = el('span', 'pb-ccard-art');
    art.appendChild(portrait(c.species, c.variant, 'md', c.skinId, true));
    const fam = keyedText(c, 'speciesNameKey', familyLabel(c.species, content.families.families[c.species]?.label ?? ''));
    // The roster's compact bond carries only a legacy label; the journal's bond view has the stable level key/id.
    const journalBond = c.bond ? api.view().journal?.bonds.find((b) => b.creatureId === c.id) : undefined;
    const bond = c.bond ? (journalBond ? bondLevel(journalBond) : bondLevel(c.bond as { levelId?: string; levelLabel?: string; levelKey?: string })) : '';
    const state = el('span', 'pb-state');
    state.appendChild(icon(c.active ? 'awake' : 'rest'));
    state.title = c.active ? (c.earning ? t('ui.common.state.awakeEarning') : t('ui.common.state.awake')) : t('ui.common.state.resting');
    art.appendChild(state);
    if (c.isNew) { const n = el('span', 'pb-new'); n.textContent = t('ui.common.badge.new'); art.appendChild(n); }
    const name = el('b');
    name.textContent = c.name;
    const sub = el('span', 'pb-ccard-sub');
    const stateWord = !c.active ? t('ui.common.state.resting') : c.earning ? fmtRate(c.ratePerMinute) : t('ui.common.state.awake');
    const subText = t('ui.collection.friend.sub', { family: fam, state: stateWord });
    if (getLocale().toLowerCase().startsWith('th') && stateWord && subText.endsWith(stateWord)) {
      // Thai font metrics make the English single-line "family · state" subtitle wider than a four-across card.
      // Keep each half unbroken and let the line break only at the template's separator instead of mid-word
      // ("พัก/ผ่อนอยู่") or between a number and its unit ("+5.0/" + "นาที"). The visible text is still exactly the
      // catalog template; English and other locales keep the original single-node ellipsis layout.
      const lead = el('span', 'pb-card-sub-lead');
      lead.textContent = subText.slice(0, subText.length - stateWord.length).trimEnd();
      const tail = el('span', 'pb-card-sub-state');
      tail.textContent = stateWord;
      sub.append(lead, ' ', tail);
    } else {
      sub.textContent = subText;
    }
    const stars = el('span', 'pb-stars');
    for (let i = 0; i < rarityStars(c.rarity, rarityOrders); i++) stars.appendChild(icon('star'));
    card.append(art, name, sub);
    if (c.bond) {
      const bondEl = el('span', 'pb-ccard-bond');
      bondEl.append(icon('heart'), el('span'));
      (bondEl.lastChild as HTMLElement).textContent = bond;
      card.appendChild(bondEl);
    }
    card.appendChild(stars);
    card.setAttribute('aria-label', t('ui.collection.friend.aria', { name: c.name, family: fam, rarity: rarityLabel(c.rarity), bond: c.bond ? bond : 'none', state: c.active ? 'awake' : 'resting' }));
    card.dataset.focusKey = `friend:${c.id}`;
    card.addEventListener('click', () => {
      profileId = c.id;
      renaming = false;
      if (c.isNew) api.ackNew(c.id);
      sheet.scrollTop = 0;
      pendingFocusKey = 'profile-back';
      renderSheet();
    });
    return card;
  }

  function renderCollection(v: PlayerView): void {
    const stats = collectionStats(v.collection);
    const journalOpen = !!v.journal && collectionTab === 'journal';
    const profile = !journalOpen && profileId ? v.creatures.find((c) => c.id === profileId) ?? null : null;
    if (!profile) profileId = null;
    if (journalOpen) sheetTitle(t('ui.journal.title'), t('ui.journal.subtitle'), v.journal!.stats.entries ? t('ui.journal.memoriesCount', { count: v.journal!.stats.entries }) : '');
    else sheetTitle(t('ui.collection.title'), t('ui.collection.subtitle', { active: v.capacity.active, creatures: v.capacity.creatures }), `${stats.discovered} / ${stats.total}`);
    if (v.journal) {
      sheet.appendChild(buildTabs('collection', COLLECTION_TABS.map((tab) => ({ id: tab.id, label: tab.label, count: tab.id === 'journal' ? v.journal!.stats.entries : undefined, icon: tab.id === 'journal' ? 'journal' : 'collection' })), collectionTab, (id) => {
        collectionTab = id as CollectionTabId;
        profileId = null;
        pendingFocusKey = `collection-tab:${id}`;
        sheet.scrollTop = 0;
        renderSheet();
        refreshDock(api.view());
      }, t('ui.nav.collection.tabsAria')));
      if (journalOpen) { renderJournal(v.journal!); return; }
    }
    if (profile) { renderProfile(v, profile); return; }

    // progress: how much of the catalog has been found
    const prog = el('div', 'pb-progress');
    const pTitle = el('b');
    pTitle.textContent = collectionLooksLabel(stats);
    const pN = el('span', 'pb-progress-n');
    pN.textContent = `${Math.round((stats.discovered / Math.max(1, stats.total)) * 100)}%`;
    const pBar = el('div', 'pb-bar');
    pBar.setAttribute('role', 'progressbar');
    pBar.setAttribute('aria-label', t('ui.collection.progress.aria'));
    pBar.setAttribute('aria-valuemin', '0');
    pBar.setAttribute('aria-valuemax', String(stats.total));
    pBar.setAttribute('aria-valuenow', String(stats.discovered));
    const pFill = el('i');
    pFill.style.width = `${(stats.discovered / Math.max(1, stats.total)) * 100}%`;
    pBar.appendChild(pFill);
    prog.append(icon('collection'), pTitle, pN, pBar);
    sheet.appendChild(prog);
    // plain-language capacity line (existing feature, kept): one quiet sentence under the progress bar
    const capacityFull = worldGuidance(v.capacity);
    const capacityDetail = v.capacity.active >= v.capacity.creatures ? t('ui.collection.capacityNote', { active: v.capacity.active, creatures: v.capacity.creatures, message: capacityFull }) : '';
    if (capacityDetail) {
      const note = el('small', 'pb-muted-note');
      note.textContent = capacityDetail;
      sheet.appendChild(note);
    }

    // filters: everything · found · not yet · awake · resting · each family · each rarity
    const filters = el('div', 'pb-filters');
    filters.setAttribute('role', 'group');
    filters.setAttribute('aria-label', t('ui.collection.filters.aria'));
    const more = el('div', 'pb-filters pb-filters-more');
    more.setAttribute('role', 'group');
    more.setAttribute('aria-label', t('ui.collection.filters.moreAria'));
    const addFilter = (id: CollectionFilter, label: string, n?: string, face?: { species: string; variant: string }, into: HTMLElement = filters): void => {
      const b = el('button');
      b.type = 'button';
      b.dataset.filter = id;
      b.dataset.focusKey = `filter:${id}`;
      b.setAttribute('aria-pressed', collFilter === id ? 'true' : 'false');
      if (face) { const f = el('span', 'pb-filter-face'); f.appendChild(portrait(face.species, face.variant, 'sm', null, true)); b.appendChild(f); }
      const t = el('span');
      t.textContent = label;
      b.appendChild(t);
      if (n) { const c = el('span', 'pb-filter-n'); c.textContent = n; b.appendChild(c); }
      b.addEventListener('click', () => { collFilter = id; pendingFocusKey = `filter:${id}`; renderSheet(); });
      into.appendChild(b);
    };
    addFilter('all', t('ui.collection.filter.all'), String(stats.total));
    addFilter('owned', t('ui.collection.filter.owned'), String(stats.discovered));
    addFilter('undiscovered', t('ui.collection.filter.undiscovered'), String(stats.total - stats.discovered));
    if (v.creatures.length) { addFilter('awake', t('ui.collection.filter.awake')); addFilter('resting', t('ui.collection.filter.resting')); }
    for (const fam of familyCounts(v.collection)) {
      const firstFound = v.collection.find((sl) => sl.species === fam.species && sl.discovered) ?? v.collection.find((sl) => sl.species === fam.species);
      addFilter(`family:${fam.species}`, familyLabel(fam.species), `${fam.found}/${fam.total}`, firstFound && firstFound.discovered ? { species: firstFound.species, variant: firstFound.variant } : undefined, more);
    }
    for (const r of Object.keys(rarities).sort((a, b) => (rarityOrders[a] ?? 0) - (rarityOrders[b] ?? 0))) {
      if (v.collection.some((sl) => sl.rarity === r)) addFilter(`rarity:${r}`, rarityLabel(r), undefined, undefined, more);
    }
    // family and rarity filters are secondary: one toggle shows them (open by itself while one of them is chosen)
    const moreOpen = collMoreFilters || collFilter.startsWith('family:') || collFilter.startsWith('rarity:');
    const toggle = el('button', 'pb-filter-more');
    toggle.type = 'button';
    toggle.dataset.focusKey = 'filter:more';
    toggle.setAttribute('aria-expanded', moreOpen ? 'true' : 'false');
    toggle.textContent = moreOpen ? t('ui.collection.filter.fewer') : t('ui.collection.filter.more');
    toggle.addEventListener('click', () => { collMoreFilters = !moreOpen; if (moreOpen && collFilter !== 'all' && !['owned', 'undiscovered', 'awake', 'resting'].includes(collFilter)) collFilter = 'all'; pendingFocusKey = 'filter:more'; renderSheet(); });
    filters.appendChild(toggle);
    sheet.appendChild(filters);
    if (moreOpen) sheet.appendChild(more);

    // your friends (individual creatures with their own names)
    const friends = v.creatures.filter((c) => friendMatches(c, collFilter));
    if (collFilter !== 'undiscovered') {
      sectionHead(t('ui.collection.friends.title'), sheet, `${friends.length}`);
      if (!v.creatures.length) emptyState(sheet, t('ui.collection.friends.empty.title'), t('ui.collection.friends.empty.body'), 'egg');
      else if (!friends.length) emptyState(sheet, t('ui.collection.friends.none.title'), t('ui.collection.friends.none.body'), 'friends');
      else {
        const grid = el('div', 'pb-grid-cards pb-coll-friends');
        for (const c of friends) grid.appendChild(friendCard(c));
        sheet.appendChild(grid);
      }
    }

    // the native-look catalog: found looks in full colour, the rest as soft silhouettes
    const slots = sortCollectionSlots(v.collection, rarityOrders).filter((sl) => slotMatches(sl, collFilter, v.creatures));
    sectionHead(t('ui.collection.nativeLooks.title'), sheet, t('ui.common.ofTotal', { current: slots.filter((sl) => sl.discovered).length, total: slots.length }));
    if (!slots.length) emptyState(sheet, t('ui.collection.nativeLooks.empty.title'), t('ui.collection.nativeLooks.empty.body'), 'collection');
    else {
      const grid = el('div', 'pb-grid-cards pb-coll-catalog pb-grid');
      for (const slot of slots) {
        const slotName = keyedText(slot, 'nameKey', readableLabel(slot.label) || t('ui.collection.slot.fallbackNew'));
        const slotFamily = familyLabel(slot.species);
        const cell = el('div', `pb-tcard pb-ccard pb-cell${slot.discovered ? '' : ' is-silhouette undiscovered'}`);
        cell.dataset.variant = slot.variant;
        cell.style.setProperty('--pb-r', `var(--pb-r-${slot.rarity}, #f3d9c6)`);
        const art = el('span', 'pb-ccard-art');
        art.appendChild(portrait(slot.species, slot.variant, 'sm', null, true));
        if (slot.count > 1) { const c = el('span', 'pb-count'); c.textContent = `×${slot.count}`; art.appendChild(c); }
        if (v.creatures.some((c) => c.isNew && c.variant === slot.variant)) {
          const fresh = el('span', 'pb-new');
          fresh.textContent = t('ui.common.badge.new');
          fresh.append(sparkleLayer(5, 'discovery'));
          art.appendChild(fresh);
        }
        const b = el('b');
        b.textContent = slot.discovered ? slotName : t('ui.collection.slot.unknown');
        const sub = el('span', 'pb-ccard-sub');
        sub.textContent = slot.discovered ? slotFamily : t('ui.collection.slot.notFound');
        cell.append(art, b, sub);
        if (slot.discovered) {
          const stars = el('span', 'pb-stars');
          for (let i = 0; i < rarityStars(slot.rarity, rarityOrders); i++) stars.appendChild(icon('star'));
          cell.appendChild(stars);
        }
        cell.setAttribute('role', 'img');
        cell.setAttribute('aria-label', slot.discovered ? t('ui.collection.slot.aria', { name: slotName, family: slotFamily, rarity: rarityLabel(slot.rarity), count: slot.count }) : t('ui.collection.slot.silhouetteAria', { family: slotFamily }));
        grid.appendChild(cell);
      }
      sheet.appendChild(grid);
    }

    // owned styles, shown on a friend
    const skins = v.inventory.filter((item) => item.kind === 'skin');
    if (collFilter === 'all' || collFilter === 'owned') {
      sectionHead(t('ui.collection.styles.title'), sheet, String(skins.length));
      if (!skins.length) emptyState(sheet, t('ui.collection.styles.empty.title'), t('ui.collection.styles.empty.body'), 'bow');
      else {
        const grid = el('div', 'pb-grid-cards pb-style-grid');
        for (const skin of skins) {
          const wearers = (skin.wornBy ?? []).map((id) => v.creatures.find((c) => c.id === id)?.name ?? t('ui.collection.skin.unknownWearer'));
          const card = el('div', 'pb-tcard pb-ccard');
          card.dataset.ownedId = skin.id;
          card.dataset.definition = skin.definition;
          card.style.setProperty('--pb-r', `var(--pb-r-${skin.rarity}, #e6dcfa)`);
          const art = el('span', 'pb-ccard-art');
          const pv = skinPreview(skin, v.creatures);
          if (pv) art.appendChild(portrait(pv.sp, pv.vr, 'md', skin.definition, true));
          else art.appendChild(icon('bow'));
          const b = el('b');
          b.textContent = skinLabel(skin);
          const sub = el('span', 'pb-ccard-sub');
          const wornNames = wearers.length > 2 ? `${wearers.slice(0, 2).join(', ')} +${wearers.length - 2}` : wearers.join(', ');
          sub.textContent = wearers.length ? t('ui.collection.skin.wornBy', { names: wornNames }) : t('ui.collection.skin.readyToShare');
          card.append(art, b, sub, rarityBadge(skin.rarity));
          if (skin.exchangeable) card.append(duplicates(skin));
          grid.appendChild(card);
        }
        sheet.appendChild(grid);
      }
    }
  }

  /** A friend's own page: meeting a friend, not reading a record. Only real data: identity, bond, personality, memories. */
  function renderProfile(v: PlayerView, c: CreatureEntry): void {
    const wrap = el('div', 'pb-profile');
    wrap.dataset.profile = c.id;
    const back = el('button', 'pb-btn pb-profile-back');
    back.type = 'button';
    back.dataset.focusKey = 'profile-back';
    back.append(icon('back'), t('ui.collection.profile.allFriends'));
    back.addEventListener('click', () => { profileId = null; renaming = false; pendingFocusKey = `friend:${c.id}`; renderSheet(); });
    wrap.appendChild(back);

    const hero = el('section', 'pb-profile-hero');
    hero.style.setProperty('--pb-r', `var(--pb-r-${c.rarity}, #f3c9a8)`);
    hero.appendChild(portrait(c.species, c.variant, 'lg', c.skinId));
    const nameRow = el('div', 'pb-profile-name');
    if (renaming) {
      const input = el('input');
      input.maxLength = 24;
      input.value = c.name;
      input.setAttribute('aria-label', t('ui.collection.profile.newNameAria', { name: c.name }));
      const save = el('button', 'pb-btn');
      save.type = 'button';
      save.textContent = t('ui.common.save');
      const commit = (): void => {
        const name = input.value.trim();
        if (name) api.rename(c.id, name);
        renaming = false;
        pendingFocusKey = 'profile-rename';
        renderSheet();
        if (name && name !== c.name) showToast(namedGreeting(name, ++emoteSeed), 4);
      };
      save.addEventListener('click', commit);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { e.stopPropagation(); renaming = false; renderSheet(); } });
      nameRow.append(input, save);
      window.setTimeout(() => input.focus(), 0);
    } else {
      const b = el('b');
      b.textContent = c.name;
      const pencil = el('button');
      pencil.type = 'button';
      pencil.dataset.focusKey = 'profile-rename';
      pencil.title = t('ui.collection.profile.rename', { name: c.name });
      pencil.setAttribute('aria-label', t('ui.collection.profile.rename', { name: c.name }));
      pencil.appendChild(icon('pencil'));
      pencil.addEventListener('click', () => { renaming = true; renderSheet(); });
      nameRow.append(b, pencil);
    }
    const sub = el('div', 'pb-profile-sub');
    sub.textContent = `${variantName(c.species, c.variant)} · ${familyLabel(c.species)}`;
    const tags = el('div', 'pb-profile-tags');
    tags.appendChild(rarityBadge(c.rarity));
    const st = el('span', 'pb-tag');
    st.append(icon(c.active ? 'awake' : 'rest'), c.active ? t('ui.collection.profile.stateAwakeRate', { rate: fmtRate(c.ratePerMinute) }) : t('ui.common.state.resting'));
    tags.appendChild(st);
    const bond = v.journal?.bonds.find((b) => b.creatureId === c.id);
    if (bond?.talent) { const talentTag = el('span', 'pb-tag pb-talent'); talentTag.dataset.talent = bond.talent; talentTag.append(icon('sparkle'), keyedText(bond, 'talentKey', bond.talent)); tags.appendChild(talentTag); }
    hero.append(nameRow, sub, tags);
    const actions = el('div', 'pb-profile-actions');
    const focusBtn = el('button', 'pb-btn');
    focusBtn.type = 'button';
    focusBtn.append(icon('focus'), t('ui.collection.profile.focus'));
    focusBtn.title = t('ui.collection.profile.focusTitle', { name: c.name });
    focusBtn.disabled = !c.active;
    focusBtn.addEventListener('click', () => cameraToFriend(c.id, false));
    const followBtn = el('button', 'pb-btn');
    followBtn.type = 'button';
    followBtn.append(icon('follow'), t('ui.collection.profile.follow'));
    followBtn.title = t('ui.collection.profile.followTitle', { name: c.name });
    followBtn.disabled = !c.active;
    followBtn.addEventListener('click', () => cameraToFriend(c.id, true));
    const full = !c.active && v.capacity.active >= v.capacity.creatures;
    const wake = action(c.active ? t('ui.collection.profile.rest') : t('ui.collection.profile.wake'), () => api.setActive(c.id, !c.active), () => (c.active ? t('ui.collection.profile.restingToast', { name: c.name }) : t('ui.collection.profile.wakingToast', { name: c.name })));
    if (full) wake.title = v.capacity.fullMessage;
    wake.className = 'pb-btn';
    wake.prepend(icon(c.active ? 'rest' : 'awake'));
    wake.dataset.action = 'toggle-active';
    wake.disabled = full;
    if (full) { const why = el('small', 'pb-muted-note pb-capacity-why'); why.textContent = t('ui.collection.capacityNote', { active: v.capacity.active, creatures: v.capacity.creatures, message: worldGuidance(v.capacity) }); hero.appendChild(why); }
    actions.append(focusBtn, followBtn, wake);
    if (c.exchangeable) actions.append(duplicates(c));
    hero.appendChild(actions);
    wrap.appendChild(hero);

    // looks this friend can wear (shared owned styles)
    const skins = v.inventory.filter((item) => item.kind === 'skin');
    const compatible = skins.filter((skin) => skin.id === c.skinId || skin.compatibleWith?.includes(c.species));
    const styleCard = el('section', 'pb-profile-card');
    const sh = el('h4');
    sh.append(icon('bow'), t('ui.collection.profile.styleTitle'));
    styleCard.appendChild(sh);
    if (compatible.length) {
      const chooseStyle = chooser(t('ui.collection.profile.styleChooser', { name: c.name }), [
        { value: '', label: t('ui.collection.skin.originalLook') },
        ...compatible.map((skin) => ({ value: skin.id, label: skinLabel(skin) })),
      ], c.skinId ?? '', (id) => api.equipSkin(c.id, id || null));
      chooseStyle.dataset.focusKey = `collection-skin:${c.id}`;
      chooseStyle.classList.add('pb-chips');
      styleCard.appendChild(chooseStyle);
    } else {
      const p = el('p');
      p.textContent = t('ui.collection.profile.noStyles');
      styleCard.appendChild(p);
    }
    wrap.appendChild(styleCard);

    if (bond) {
      const bondLvl = bondLevel(bond);
      const bc = el('section', 'pb-profile-card');
      bc.dataset.bond = c.id;
      const h = el('h4');
      h.append(icon('heart'), t('ui.collection.profile.bondTitle', { level: bondLvl }));
      const bar = el('div', 'pb-bar');
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-label', t('ui.common.friendship.progressAria', { name: c.name }));
      bar.setAttribute('aria-valuemin', '0');
      bar.setAttribute('aria-valuemax', '100');
      bar.setAttribute('aria-valuenow', String(Math.round(bond.progress * 100)));
      const fill = el('i');
      fill.style.width = `${Math.round(bond.progress * 100)}%`;
      fill.style.background = 'linear-gradient(90deg, #ffb3c3, #e8617a)';
      bar.appendChild(fill);
      const p = el('p');
      p.textContent = bond.nextAt === null ? t('ui.collection.profile.bondTop') : t('ui.collection.profile.bondNext', { points: bond.points, nextAt: bond.nextAt });
      bc.append(h, bar, p);
      wrap.appendChild(bc);
      if (bond.about || bond.quirk || bond.loves.length) {
        const pc = el('section', 'pb-profile-card');
        const ph = el('h4');
        ph.append(icon('companion'), t('ui.collection.profile.personality'));
        pc.appendChild(ph);
        if (bond.about) { const p2 = el('p', 'pb-about'); p2.textContent = keyedText(bond, 'aboutKey', bond.about); pc.appendChild(p2); }
        if (bond.quirk) { const p3 = el('p', 'pb-quirk'); p3.textContent = keyedText(bond, 'quirkKey', bond.quirk); pc.appendChild(p3); }
        if (bond.loves.length) { const p4 = el('p', 'pb-loves'); p4.textContent = t('ui.common.loves', { loves: bondLoves(bond).join(', ') }); pc.appendChild(p4); }
        wrap.appendChild(pc);
      }
      if (bond.companions?.length) {
        const fc = el('section', 'pb-profile-card');
        const fh = el('h4');
        fh.append(icon('friends'), t('ui.collection.profile.friends'));
        const pals = el('div', 'pb-pals pb-companions');
        for (const pal of bond.companions) {
          const chip = el('span', 'pb-pal');
          const other = v.creatures.find((x) => x.name === pal.name);
          if (other) chip.appendChild(portrait(other.species, other.variant, 'sm', other.skinId));
          const t = el('span');
          t.textContent = messageText('ui.collection.profile.pal', `${pal.name} · ${pal.label}`, { name: pal.name, role: keyedText(pal, 'levelKey', pal.label) });
          chip.appendChild(t);
          pals.appendChild(chip);
        }
        fc.append(fh, pals);
        wrap.appendChild(fc);
      }
    }
    const memories = v.journal?.entries.filter((e) => e.creatureId === c.id).slice(0, 4) ?? [];
    if (memories.length) {
      const mc = el('section', 'pb-profile-card');
      const mh = el('h4');
      mh.append(icon('memory'), t('ui.collection.profile.memories'));
      mc.appendChild(mh);
      const now = Date.now();
      for (const m of memories) {
        const p = el('p');
        p.textContent = t('ui.collection.profile.memoryLine', { text: journalEntryText(m, v.journal), when: journalWhen(m.at, now) });
        mc.appendChild(p);
      }
      wrap.appendChild(mc);
    }
    sheet.appendChild(wrap);
  }

  /** One small friendly picture per shop item kind (inline, theme-neutral strokes on a soft tint). */
  const SHOP_ICON: Record<string, { tint: string; svg: string }> = {
    egg: { tint: '#fde7cf', svg: '<ellipse cx="12" cy="13.5" rx="6.2" ry="7.6" fill="#fff6e8" stroke="#c99a6a" stroke-width="1.6"/><path d="M8.6 12.2c.7-1.6 2-2.4 3.4-2.4" fill="none" stroke="#e9c79b" stroke-width="1.4" stroke-linecap="round"/>' },
    capacity: { tint: '#dcefd5', svg: '<path d="M12 4.5l7 3.8-7 3.8-7-3.8z" fill="#bfe3a6" stroke="#6f9b57" stroke-width="1.5" stroke-linejoin="round"/><path d="M5 8.3v6.2l7 3.9 7-3.9V8.3" fill="none" stroke="#6f9b57" stroke-width="1.5" stroke-linejoin="round"/><path d="M12 12.1v6.3" stroke="#6f9b57" stroke-width="1.5"/>' },
    tile: { tint: '#dcefd5', svg: '<path d="M12 5l7.5 4.2L12 13.4 4.5 9.2z" fill="#bfe3a6" stroke="#6f9b57" stroke-width="1.5" stroke-linejoin="round"/><path d="M4.5 9.2v3.6l7.5 4.2 7.5-4.2V9.2" fill="#c89a72" stroke="#9c7350" stroke-width="1.5" stroke-linejoin="round"/>' },
    habitat: { tint: '#d9ecf2', svg: '<path d="M12 5l7.5 4.2L12 13.4 4.5 9.2z" fill="#bfe3a6" stroke="#6f9b57" stroke-width="1.5" stroke-linejoin="round"/><path d="M4.5 9.2v3.6l7.5 4.2 7.5-4.2V9.2" fill="#a9d5e6" stroke="#5b97ad" stroke-width="1.5" stroke-linejoin="round"/>' },
    object: { tint: '#f6e2e6', svg: '<circle cx="12" cy="9.4" r="4.6" fill="#f3b3bf" stroke="#cf7f8f" stroke-width="1.5"/><path d="M12 14v5.2M12 16.6c-1.8 0-3-.8-3.6-2M12 17.4c1.8 0 3-.8 3.6-2" fill="none" stroke="#6f9b57" stroke-width="1.5" stroke-linecap="round"/>' },
    style: { tint: '#ece2f6', svg: '<path d="M12 4.6l1.9 4.5 4.8.4-3.7 3.1 1.2 4.7-4.2-2.6-4.2 2.6 1.2-4.7-3.7-3.1 4.8-.4z" fill="#d8c3f0" stroke="#9a78c4" stroke-width="1.5" stroke-linejoin="round"/>' },
    color: { tint: '#ece2f6', svg: '<path d="M12 4.6l1.9 4.5 4.8.4-3.7 3.1 1.2 4.7-4.2-2.6-4.2 2.6 1.2-4.7-3.7-3.1 4.8-.4z" fill="#f8d9a8" stroke="#c99a52" stroke-width="1.5" stroke-linejoin="round"/>' },
  };
  /** One illustrated picture per shop item kind, on a soft tint that tells the kind apart at a glance. */
  const SHOP_ART: Record<string, { icon: string; tint: string }> = {
    egg: { icon: 'egg', tint: 'var(--tb-peach-t)' },
    capacity: { icon: 'plot', tint: 'var(--tb-sage-t)' },
    tile: { icon: 'tile', tint: 'var(--tb-sage-t)' },
    habitat: { icon: 'capsule', tint: 'var(--tb-sage-t)' },
    object: { icon: 'decor', tint: 'var(--tb-pink-t)' },
    style: { icon: 'styleCapsule', tint: 'var(--tb-lav-t)' },
    color: { icon: 'bow', tint: 'var(--tb-lav-t)' },
  };
  function shopIcon(kind: string): HTMLElement | null {
    const d = SHOP_ART[kind] ?? { icon: 'sparkle', tint: 'var(--tb-honey-t)' };
    const i = el('span', 'pb-shop-art');
    i.style.setProperty('--tb-shop-tint', d.tint);
    i.appendChild(icon(d.icon));
    return i;
  }

  function renderShop(v: PlayerView): void {
    sheetTitle(t('ui.shop.title'), t('ui.shop.subtitle'));
    if (lastReward) {
      const { item, duplicate } = lastReward;
      const latest = el('section', 'pb-latest');
      latest.dataset.latestReward = 'true';
      latest.setAttribute('aria-label', t('ui.shop.justArrived'));
      const eyebrow = el('div', 'pb-section');
      eyebrow.textContent = t('ui.shop.justArrived');
      const drop = itemRow(ownedLabel(item) || t('ui.shop.latest.newTreasure'), duplicate ? (item.kind === 'skin' ? t('ui.shop.latest.duplicateSkin') : t('ui.shop.latest.duplicateKept')) : t('ui.shop.latest.added'), item.rarity);
      drop.classList.add('pb-tcard');
      drop.dataset.rewardId = item.id;
      latest.append(eyebrow, drop, sparkleLayer(7, 'reward')); // acquisition sparkles, hidden from assistive tech and clicks
      sheet.append(latest);
    }
    for (const section of shopSections(v.shop)) {
      // One calm group per shopping section: heading (with a shared odds pill when every draw matches), then a card grid.
      const block = el('section', 'pb-shop-section');
      block.dataset.shopSection = section.title;
      const head = el('div', 'pb-shop-head');
      const h = el('div', 'pb-section');
      h.textContent = section.title;
      head.appendChild(h);
      const groups = shopOddsGroups(section.items);
      const shared = groups.length === 1 && groups[0].allShare ? groups[0] : null;
      if (shared) head.appendChild(oddsFold(`section:${section.title}`, shared.odds, section.title));
      block.appendChild(head);
      const grid = el('div', 'pb-shop-grid');
      for (const item of section.items) {
        const state = affordState(item);
        const label = shopLabel(item);
        const row = itemRow(label || t('ui.shop.item.surprise'), shopDescription(item));
        row.dataset.shopKey = item.key;
        row.dataset.state = state;
        const ico = shopIcon(item.kind);
        if (ico) { row.classList.add('has-ico'); row.prepend(ico); }
        const grow = row.querySelector<HTMLElement>('.pb-grow')!;
        // Only mixed sections fall back to a per-card odds pill; the shared case lives once above the grid.
        if (!shared && item.odds?.length) grow.appendChild(oddsFold(`item:${item.key}`, item.odds, label));
        if (state === 'poor') {
          const short = shortageCopy(item.cost - v.points);
          if (short) {
            const need = el('small', 'pb-need pb-shortage');
            need.textContent = short;
            grow.appendChild(need);
          }
        }
        if (state === 'owned') {
          const own = el('span', 'pb-own');
          own.append(icon('check'), t('ui.common.owned'));
          row.appendChild(own);
        } else if (state === 'locked') {
          const why = el('small', 'pb-locked-reason');
          why.textContent = shopLockedReason(item, t('ui.shop.notAvailable'));
          grow.appendChild(why);
          const pill = el('span', 'pb-state-pill');
          pill.append(icon('lock'), t('ui.common.locked'));
          row.appendChild(pill);
        } else {
          // Affordability is carried by one disabled price pill plus the gentle line above — never a second competing 'N more' state.
          const btn = el('button', 'pb-buy');
          btn.type = 'button';
          btn.append(priceLabel(item.cost));
          btn.setAttribute('aria-label', t('ui.shop.buyAria', { name: label || t('ui.shop.item.surprise'), amount: formatResource(item.cost, 'dew', { compact: true }) }));
          btn.disabled = state === 'poor';
          btn.dataset.focusKey = `shop-buy:${item.key}`;
          btn.addEventListener('click', () => {
            const r = api.buy(item.key);
            if (r.ok) {
              if (!item.key.startsWith('capsule:')) { tone(520, 0); tone(780, 0.09); }
              if (item.kind === 'capacity') {
                const { unlockedLandSlots, emptyLandSlots } = api.view().capacity;
                showToast(() => t('ui.shop.toast.capacity', { unlocked: unlockedLandSlots, empty: emptyLandSlots, amount: formatResource(item.cost, 'dew', { compact: true }) }));
              } else if (item.kind !== 'style' && item.kind !== 'habitat') showToast(() => t('ui.shop.toast.purchased', { name: shopLabel(item) }));
            } else showToast(() => resultText(r, item.cost, api.view().points));
          });
          row.appendChild(btn);
        }
        grid.appendChild(row);
      }
      block.appendChild(grid);
      sheet.appendChild(block);
    }
    if (v.celebrations?.length) renderCelebrations(v);
  }

  /** Each gathering gets its own atmosphere: an illustrated emblem on its own tint. */
  const CELEBRATION_ART: Record<string, { icon: string; tint: string }> = {
    picnic: { icon: 'flower', tint: 'linear-gradient(135deg, #fff1c7, #ffe0ea)' },
    garden_party: { icon: 'party', tint: 'linear-gradient(135deg, #ffe0ea, #fff1c7)' },
    birthday: { icon: 'heart', tint: 'linear-gradient(135deg, #ffe0ea, #eee6ff)' },
    blossom: { icon: 'flower', tint: 'linear-gradient(135deg, #ffe0ea, #e3f2d3)' },
    lantern: { icon: 'lamp', tint: 'linear-gradient(135deg, #fff1c7, #ffd9b8)' },
    stargazing: { icon: 'moon', tint: 'linear-gradient(135deg, #d9dcf7, #eee6ff)' },
    grand_festival: { icon: 'sparkle', tint: 'linear-gradient(135deg, #eee6ff, #fff1c7)' },
  };
  function celebrationIcon(id: string): HTMLElement | null {
    const d = CELEBRATION_ART[id] ?? CELEBRATION_ART.grand_festival!;
    const i = el('span', 'pb-shop-art');
    i.style.background = d.tint;
    i.appendChild(icon(d.icon));
    return i;
  }

  /** The optional Experience Economy: dew for a memory with friends. Event cards: the moment first, then the details. */
  function renderCelebrations(v: PlayerView): void {
    const block = el('section', 'pb-shop-section');
    block.dataset.shopSection = 'Celebrations';
    const h = el('div', 'pb-section');
    h.textContent = t('ui.shop.celebrations.title');
    const head = el('div', 'pb-shop-head');
    head.appendChild(h);
    block.appendChild(head);
    const note = el('small', 'pb-muted-note');
    note.textContent = t('ui.shop.celebrations.note');
    block.appendChild(note);
    const hourLabel = (hours: [number, number]) => t('ui.shop.celebrations.hours', { from: hours[0] % 24, to: hours[1] % 24 });
    const awake = v.creatures.filter((c) => c.active);
    const grid = el('div', 'pb-shop-grid');
    grid.style.marginTop = '8px';
    for (const c of v.celebrations!) {
      const name = keyedText(c, 'nameKey', messageText(`celebration.${c.id}.name`, c.label));
      const blurb = keyedText(c, 'blurbKey', messageText(`celebration.${c.id}.blurb`, c.blurb));
      const row = itemRow(name, blurb);
      row.classList.add('pb-event-card');
      row.dataset.celebration = c.id;
      { const ico = celebrationIcon(c.id); if (ico) { row.classList.add('has-ico'); row.prepend(ico); } }
      row.dataset.state = c.block ?? 'ready';
      const grow = row.querySelector<HTMLElement>('.pb-grow')!;
      const meta = el('div', 'pb-event-meta');
      const who = el('span');
      who.append(icon('friends'), awake.length ? t('ui.shop.celebrations.friends', { count: awake.length }) : t('ui.shop.celebrations.nobody'));
      const dur = el('span');
      dur.append(icon('history'), c.seconds >= 60 ? t('ui.shop.celebrations.minutes', { minutes: Math.round(c.seconds / 60) }) : t('ui.shop.celebrations.seconds', { seconds: c.seconds }));
      const mem = el('span');
      mem.append(icon('memory'), t('ui.shop.celebrations.memory'));
      meta.append(who, dur, mem);
      if (c.hours) { const hr = el('span'); hr.append(icon('moon'), hourLabel(c.hours)); meta.appendChild(hr); }
      grow.appendChild(meta);
      const why = c.block === 'hour' && c.hours ? t('ui.shop.celebrations.waitsFor', { hours: hourLabel(c.hours) }) : c.block === 'nobody' ? t('ui.shop.celebrations.wakeFriend') : c.block === 'busy' ? t('ui.shop.celebrations.busy') : '';
      if (why) { const small = el('small', 'pb-locked-reason'); small.textContent = why; grow.appendChild(small); }
      const btn = el('button', 'pb-buy');
      btn.type = 'button';
      btn.append(priceLabel(c.cost));
      btn.disabled = c.block !== null;
      btn.dataset.focusKey = `celebrate:${c.id}`;
      btn.setAttribute('aria-label', t('ui.shop.celebrations.hostAria', { name, amount: formatResource(c.cost, 'dew', { compact: true }), why: why || 'none' }));
      btn.addEventListener('click', () => {
        const r = api.celebrate?.(c.id);
        if (r && !r.ok) showToast(() => resultText(r, c.cost, api.view().points));
      });
      row.appendChild(btn);
      grid.appendChild(row);
    }
    block.appendChild(grid);
    sheet.appendChild(block);
  }

  // ── wishes: the three gacha machines (Creature Egg, Habitat Capsule, Style Capsule), pity, tickets, Stardust, history
  /** Short machine tab title from the stable machine kind (never by stripping a translated suffix). */
  const wishTitle = (machine: GachaMachineView): string => t(`ui.wishes.machineTab.${machine.kind}` as TranslationKey);

  function wishDrawResult(detail: GachaReceiptDetail, machine: GachaMachineView, pool: GachaPoolView | undefined): void {
    if (detail.kind !== 'draw') return;
    const hist = api.view().gacha?.history.find((h) => h.seq === detail.record.seq);
    const rarity = detail.record.rarity;
    // Computed on every read so a language switch re-renders the "Just drawn" card and a repeat reveal in the new locale.
    const compute = () => {
      const rLabel = rarityLabel(rarity);
      const rewardName = wishRewardName(detail, hist, hist?.rewardLabel ?? t('ui.wishes.newTreasure'));
      const title = machine.kind === 'creature' ? t('ui.wishes.reveal.eggTitle', { machine: machineName(machine) }) : rewardName;
      const text = drawOutcomeCopy({ duplicate: detail.record.duplicate, kept: detail.record.kept === true, stardustReturned: detail.record.stardustReturned, guarantee: detail.record.guarantee }, machine.kind, rLabel);
      const pLabel = poolName(pool, machine);
      return { title, text, rarity: machine.kind === 'creature' ? '' : rarity, kept: detail.record.kept === true, detail: [pLabel, text].filter(Boolean).join(' · ') };
    };
    lastWish = { render: compute };
    const view = compute();
    activeReveal = () => wishDrawResult(detail, machine, pool);
    showWishReveal(machine.kind, machineName(machine), view.title, rarity, view.detail, rewardArt(hist as unknown as RewardArtIdentity | undefined, machine.kind, 'lg', hist?.rewardLabel ?? ''));
  }

  /** Open only after the player API has committed the reward. Eggs keep their rarity secret until hatch. */
  function showWishReveal(kind: GachaMachineView['kind'], machineLabel: string, title: string, rarity: string, text: string, rewardArtEl: HTMLElement | null = null): void {
    cancelRevealMotion();
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusKey = opener?.dataset.focusKey;
    const showRarity = kind !== 'creature';
    const tier = showRarity && (rarity === 'rare' || rarity === 'epic' || rarity === 'legendary') ? rarity : 'standard';
    const rc = content.palette.colors[showRarity ? `rarity_${rarity}` : 'rarity_common']?.hex ?? '#e7ad69';
    const recipe = content.collection.capsuleReveal;
    let settled = false;
    let stage: HTMLElement | undefined;
    let skip: HTMLButtonElement | undefined;
    const timers: number[] = [];
    const schedule = (ms: number, effect: () => void) => timers.push(window.setTimeout(effect, ms));
    cancelRevealMotion = () => {
      for (const timer of timers) clearTimeout(timer);
      stage?.remove();
      skip?.remove();
    };
    const cue = (freq: number, at = 0, dur = 0.12) => { if (soundOn) tone(freq, at, dur); };
    const art = (showRarity ? rewardArtEl : null) ?? machineHero(kind);
    art.classList.add('pb-moment-art');
    if (art.classList.contains('pb-portrait')) art.append(icon('bow', 'pb-wish-preview'));

    card.style.display = 'none';
    reveal.replaceChildren();
    reveal.style.display = '';
    sheet.style.visibility = 'hidden';
    reveal.setAttribute('role', 'dialog');
    reveal.setAttribute('aria-modal', 'true');
    reveal.setAttribute('aria-busy', 'true');
    reveal.setAttribute('aria-label', t('ui.wishes.reveal.opening', { machine: machineLabel }));
    reveal.removeAttribute('aria-labelledby');
    reveal.removeAttribute('aria-describedby');
    reveal.style.setProperty('--pb-r', rc);

    const finish = (instant: boolean): void => {
      if (settled) return;
      settled = true;
      if (instant) cancelRevealMotion();
      else skip?.remove();

      const wish = el('div', `pb-hatchcard pb-moment pb-wishcard${instant ? ' is-instant' : ''}`);
      wish.dataset.kind = kind;
      wish.dataset.tier = tier;
      const label = el('div', 'pb-moment-label');
      if (showRarity) {
        const chip = el('span', 'pb-chip');
        chip.textContent = rarityLabel(rarity);
        label.appendChild(chip);
      }
      const name = el('h4');
      name.id = 'pb-wish-name';
      name.textContent = title;
      const sub = el('small');
      sub.id = 'pb-wish-detail';
      sub.textContent = text;
      label.append(name, sub);
      const btn = el('button', 'pb-primary');
      btn.type = 'button';
      btn.textContent = t('ui.wishes.reveal.lovely');
      btn.addEventListener('click', closeReveal);
      wish.append(art, label, btn);
      reveal.appendChild(wish);
      reveal.removeAttribute('aria-busy');
      reveal.removeAttribute('aria-label');
      reveal.setAttribute('aria-labelledby', name.id);
      reveal.setAttribute('aria-describedby', sub.id);
      btn.focus();
      cue(523); cue(659, 0.1); cue(784, 0.2);
      if (tier !== 'standard') cue(1046, 0.32, 0.2);
    };
    closeReveal = () => {
      activeReveal = null;
      cancelRevealMotion();
      reveal.style.display = 'none';
      reveal.replaceChildren();
      sheet.style.visibility = '';
      for (const attr of ['role', 'aria-modal', 'aria-busy', 'aria-label', 'aria-labelledby', 'aria-describedby']) reveal.removeAttribute(attr);
      refreshCard(api.view());
      if (panel === 'wishes' || panel === 'shop') renderSheet();
      const buttons = [...sheet.querySelectorAll<HTMLButtonElement>('button[data-focus-key]:enabled')];
      const replacement = buttons.find((button) => button.dataset.focusKey === focusKey)
        ?? (panel === 'wishes' ? buttons.find((button) => button.dataset.focusKey === 'wish-draw') : null);
      const next = opener?.isConnected && opener.getClientRects().length ? opener : replacement;
      (next ?? root.querySelector<HTMLElement>('.pb-dock button:not(:disabled)'))?.focus();
    };

    if (!recipe || REDUCED() || matchMedia('(forced-colors: active)').matches) { finish(true); return; }
    const riseMs = recipe[showRarity ? tier : 'egg'];
    const fx = el('div', 'pb-wish-fx');
    stage = fx;
    fx.dataset.tier = tier;
    fx.dataset.phase = 'rise';
    fx.setAttribute('aria-hidden', 'true');
    fx.style.setProperty('--wish-rise', `${riseMs}ms`);
    fx.style.setProperty('--wish-hold', `${recipe.holdMs}ms`);
    fx.style.setProperty('--wish-settle', `${recipe.settleMs}ms`);
    const capsule = el('div', `pb-wish-shell ${kind}`);
    capsule.append(el('i', 'pb-wish-half top'), el('i', 'pb-wish-half bottom'), el('i', 'pb-wish-seam'), el('i', 'pb-wish-stamp'));
    fx.append(el('i', 'pb-wish-halo'), el('i', 'pb-wish-orbit'), capsule);
    skip = el('button', 'pb-reveal-skip');
    skip.type = 'button';
    skip.textContent = t('ui.common.skip');
    skip.setAttribute('aria-label', t('ui.wishes.reveal.skipAria'));
    skip.addEventListener('click', () => finish(true));
    reveal.append(stage, skip);
    skip.focus();
    cue(330, 0, 0.05);

    schedule(riseMs, () => {
      fx.dataset.phase = 'hold';
      cue(440, 0, 0.06);
    });
    schedule(riseMs + recipe.holdMs, () => {
      fx.dataset.phase = 'open';
      const count = recipe.shards[tier];
      for (let i = 0; i < count; i++) {
        const shard = el('i', 'pb-shard');
        const a = ((i + 0.5) / count) * Math.PI * 2;
        const radius = 66 + (i % 3) * 17;
        shard.style.setProperty('--pb-dx', `${Math.cos(a) * radius}px`);
        shard.style.setProperty('--pb-dy', `${Math.sin(a) * radius - 24}px`);
        shard.style.setProperty('--pb-rot', `${(i % 2 ? 1 : -1) * (110 + i * 14)}deg`);
        fx.appendChild(shard);
      }
    });
    schedule(riseMs + recipe.holdMs + recipe.openMs, () => finish(false));
    schedule(riseMs + recipe.holdMs + recipe.settleMs, () => stage?.remove());
  }

  function wishError(machine: GachaMachineView, reason: string, v: PlayerView): string {
    if (reason === 'full') return t('ui.wishes.error.full');
    if (reason === 'poor') return machine.price !== null ? t('ui.common.error.poor', { amount: fmtPoints(machine.price - v.points) }) : t('ui.wishes.error.poorFixed');
    if (reason === 'locked') return t('ui.wishes.error.locked');
    if (reason === 'storage') return t('ui.common.error.storage');
    if (reason === 'conflict') return t('ui.wishes.error.conflict');
    return t('ui.wishes.error.unknown');
  }

  /** Three machines, three identities: a speckled egg, an isometric habitat tile, a two-tone style capsule. Decorative art only. */
  const MACHINE_ART: Record<'creature' | 'habitat' | 'style', string> = (() => {
    const O = '#7a5140';
    const sw = `stroke="${O}" stroke-width="2" stroke-linejoin="round"`;
    const base = (body: string, top: string) => `<svg viewBox="0 0 120 112" aria-hidden="true"><ellipse cx="60" cy="106" rx="34" ry="4.5" fill="${O}" opacity=".16"/><path d="M30 78h60l5 20a5 5 0 0 1-5 6H30a5 5 0 0 1-5-6z" fill="url(#pbg-${body})" ${sw}/><rect x="52" y="86" width="16" height="10" rx="3" fill="url(#pbg-cocoa)" ${sw}/><circle cx="60" cy="91" r="2.2" fill="url(#pbg-honey)"/><rect x="34" y="72" width="52" height="9" rx="4.5" fill="url(#pbg-${top})" ${sw}/><circle cx="60" cy="42" r="32" fill="url(#pbg-glass)" ${sw} opacity=".96"/>`;
    const shine = `<path d="M38 30c4-9 11-14 19-16" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".9"/><path d="M100 14l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="url(#pbg-honey)" stroke="${O}" stroke-width="1.2"/><path d="M14 40l1.5 3.6 3.6 1.5-3.6 1.5-1.5 3.6-1.5-3.6-3.6-1.5 3.6-1.5z" fill="#fff" stroke="${O}" stroke-width="1"/>`;
    return {
      creature: base('pink', 'honey') + `<path d="M60 22c-9 0-15.5 13-15.5 22.5 0 9.5 7 15.5 15.5 15.5s15.5-6 15.5-15.5C75.5 35 69 22 60 22z" fill="url(#pbg-cream)" ${sw}/><path d="M45 47c3.6-2.6 7.2-2.6 10.6 0s7.2 2.6 10.8 0 7-2.6 9.4 0" fill="none" stroke="#f2a47a" stroke-width="2.6" stroke-linecap="round"/><circle cx="54" cy="35" r="2.4" fill="#f2a47a"/><circle cx="66" cy="40" r="2" fill="#ef93b0"/><path d="M38 64c4-3 8-3 11 1M82 64c-4-3-8-3-11 1" fill="none" stroke="#6fb35a" stroke-width="3" stroke-linecap="round"/><ellipse cx="60" cy="66" rx="20" ry="4" fill="url(#pbg-sage)" opacity=".9"/>` + shine + '</svg>',
      habitat: base('sage', 'honey') + `<path d="M60 44 82 55 60 66 38 55z" fill="url(#pbg-sage)" ${sw}/><path d="M38 55v6l22 11v-6zM82 55v6L60 72v-6z" fill="url(#pbg-soil)" ${sw}/><path d="M64 52v-8" stroke="${O}" stroke-width="2.4" stroke-linecap="round"/><circle cx="64" cy="38" r="9" fill="url(#pbg-pink)" ${sw}/><circle cx="50" cy="52" r="4.5" fill="url(#pbg-leaf)" stroke="${O}" stroke-width="1.5"/><path d="M68 59c3-1.6 6-1.6 8 .4" fill="none" stroke="#5fb8e6" stroke-width="2.6" stroke-linecap="round"/>` + shine + '</svg>',
      style: base('lavender', 'pink') + `<path d="M60 44c-7-9-19-12-21-6-2 6.5 9.5 13 21 6zM60 44c7-9 19-12 21-6 2 6.5-9.5 13-21 6z" fill="url(#pbg-pink)" ${sw}/><path d="M56 47l-6 15 5-2 3 4 2.4-16M64 47l6 15-5-2-3 4-2.4-16" fill="url(#pbg-lavender)" ${sw}/><circle cx="60" cy="44" r="5" fill="url(#pbg-pink)" ${sw}/><path d="M60 14v6M54 20h12" stroke="${O}" stroke-width="2" stroke-linecap="round"/>` + shine + '</svg>',
    };
  })();
  /** A small isometric slab drawn from the tile's own 4x4 surface cells and palette (same data the world builds from). */
  function tileThumb(tile: { tileType?: string; definition: string }): HTMLElement | null {
    const type = tile.tileType ?? content.collection.tileRewards[tile.definition]?.tile ?? tile.definition;
    const def = content.tiles.types[type];
    if (!def || def.cells.length !== 4) return null;
    const CODE: Record<string, string> = { g: 'grass_top', p: 'path_stone', s: 'sand', w: 'water_shallow', a: 'sand', n: 'frost_snow_top', d: 'sun_sand_top' };
    const hex = (k: string): string => content.palette.colors[k]?.hex ?? '#cccccc';
    const W = 7.5, H = 4.4, ox = 36, oy = 6, depth = 7;
    const pt = (i: number, j: number): string => `${(ox + (i - j) * W).toFixed(1)},${(oy + (i + j) * H).toFixed(1)}`;
    let svg = `<svg viewBox="0 0 72 56" aria-hidden="true" focusable="false">`;
    const left = `${pt(0, 4)} ${pt(4, 4)} ${(ox + (4 - 4) * W).toFixed(1)},${(oy + 8 * H + depth).toFixed(1)} ${(ox - 4 * W).toFixed(1)},${(oy + 4 * H + depth).toFixed(1)}`;
    const right = `${pt(4, 4)} ${pt(4, 0)} ${(ox + 4 * W).toFixed(1)},${(oy + 4 * H + depth).toFixed(1)} ${(ox).toFixed(1)},${(oy + 8 * H + depth).toFixed(1)}`;
    svg += `<polygon points="${left}" fill="${hex('soil')}"/><polygon points="${right}" fill="${hex('soil_dark')}"/>`;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const ch = def.cells[j]![i] ?? 'g';
      svg += `<polygon points="${pt(i, j)} ${pt(i + 1, j)} ${pt(i + 1, j + 1)} ${pt(i, j + 1)}" fill="${hex(CODE[ch] ?? 'grass_top')}" stroke="${hex('soil')}" stroke-opacity="0.16" stroke-width="0.3"/>`;
    }
    svg += '</svg>';
    const t = el('span', 'pb-tilethumb');
    t.innerHTML = svg;
    return t;
  }

  function machineHero(kind: 'creature' | 'habitat' | 'style'): HTMLElement {
    const hero = el('div', `pb-machine-hero pb-machine-hero--${kind}`);
    hero.innerHTML = MACHINE_ART[kind];
    return hero;
  }

  /**
   * A reward picture from real content: a creature's rendered portrait, a tile's own slab, a look on a friend.
   * Identity comes from stable reward fields (kind + definition/creature), never from localized labels; the legacy
   * English label is consulted only while a view does not carry those fields yet.
   */
  function rewardArt(reward: RewardArtIdentity | undefined | null, kind: 'creature' | 'habitat' | 'style', size: 'sm' | 'md' | 'lg' = 'sm', legacyLabel = ''): HTMLElement | null {
    const rk = reward?.rewardKind ?? (kind === 'creature' ? 'creature' : kind === 'style' ? 'skin' : '');
    if (rk === 'creature' && reward?.creature) return portrait(reward.creature.species, reward.creature.variant, size, null, size === 'sm');
    if (rk === 'tile') {
      const defId = reward?.rewardDefId ?? reward?.rewardId ?? '';
      if (content.collection.tileRewards[defId]) return tileThumb({ definition: defId });
    }
    if (rk === 'skin') {
      const defId = reward?.rewardDefId ?? reward?.rewardId ?? '';
      const sk = content.collection.skins[defId];
      const sp = (sk as { bodies?: string[] } | undefined)?.bodies?.[0];
      const vr = sp ? Object.keys(content.families.families[sp]?.variants ?? {})[0] : undefined;
      if (sk && sp && vr) return portrait(sp, vr, size, defId, size === 'sm');
    }
    if (!reward?.rewardKind && legacyLabel) {
      if (kind === 'creature') {
        const [famLabel, varLabel] = legacyLabel.split(' — ');
        for (const [sp, fam] of Object.entries(content.families.families)) {
          if (fam.label !== famLabel) continue;
          for (const [vid, vr] of Object.entries(fam.variants ?? {})) if (vr.label === varLabel) return portrait(sp, vid, size, null, size === 'sm');
        }
        return null;
      }
      if (kind === 'habitat') {
        for (const [defId, tr] of Object.entries(content.collection.tileRewards)) if (tr.label === legacyLabel) return tileThumb({ definition: defId });
        return null;
      }
      for (const [defId, sk] of Object.entries(content.collection.skins)) {
        if (sk.label !== legacyLabel) continue;
        const sp = (sk as { bodies?: string[] }).bodies?.[0];
        const vr = sp ? Object.keys(content.families.families[sp]?.variants ?? {})[0] : undefined;
        if (sp && vr) return portrait(sp, vr, size, defId, size === 'sm');
      }
    }
    return null;
  }

  function choiceArt(choice: RewardArtIdentity | undefined | null, kind: 'creature' | 'habitat' | 'style', legacyLabel = ''): HTMLElement {
    const real = rewardArt(choice, kind, 'sm', legacyLabel);
    if (real) return real;
    if (choice?.rewardKind === 'decor') return icon('decor');
    if (!choice?.rewardKind && legacyLabel) {
      if (kind === 'habitat') for (const o of Object.values(content.collection.objectRewards)) if (o.label === legacyLabel) return icon('decor');
      if (kind === 'creature') for (const [sp, fam] of Object.entries(content.families.families)) for (const [vid, vr] of Object.entries(fam.variants ?? {})) if (vr.label === legacyLabel.split(' — ')[1] && fam.label === legacyLabel.split(' — ')[0]) return portrait(sp, vid, 'sm', null, true);
    }
    return icon(kind === 'creature' ? 'egg' : kind === 'habitat' ? 'tile' : 'bow');
  }

  function renderWishes(v: PlayerView): void {
    const g = v.gacha;
    sheetTitle(t('ui.wishes.title'), t('ui.wishes.subtitle'));
    if (!g) {
      emptyState(sheet, t('ui.wishes.empty.title'), t('ui.wishes.empty.bodyClosed'), 'wishes');
      return;
    }
    if (g.trial) trialIndicator(messageText((g.trial as { bannerKey?: string }).bannerKey || 'trial.banner', g.trial.banner));
    const machine = g.machines.find((m) => m.id === wishMachine) ?? g.machines[0];
    if (!machine) { emptyState(sheet, t('ui.wishes.empty.title'), t('ui.wishes.empty.bodyNothing'), 'wishes'); return; }
    wishMachine = machine.id;
    // The HUD already shows Stardust and tickets; the wallet stays as an accessible summary, not a second visible counter.
    const wallet = el('div', 'pb-wallet pb-sr');
    wallet.setAttribute('aria-label', t('ui.wishes.wallet.aria'));
    const star = el('span', 'pb-wallet-chip');
    star.dataset.wallet = 'stardust';
    star.append(icon('stardust'), formatResource(g.stardust, 'stardust'));
    const tix = el('span', 'pb-wallet-chip');
    tix.dataset.wallet = 'tickets';
    tix.append(icon('ticket'), formatResource(machine.tickets, 'ticket'));
    wallet.append(star, tix);
    sheet.appendChild(wallet);
    const machineIcon = (k: string) => (k === 'creature' ? 'egg' : k === 'habitat' ? 'capsule' : 'styleCapsule');
    const tabs = buildTabs('wishes', g.machines.map((m) => ({ id: m.id, label: wishTitle(m), icon: machineIcon(m.kind), kind: m.kind })), machine.id, (id) => {
      wishMachine = id;
      lastWish = null;
      pendingFocusKey = `wishes-tab:${id}`;
      renderSheet();
    }, t('ui.wishes.tabs.aria'));
    tabs.classList.add('pb-machine-tabs');
    sheet.appendChild(tabs);

    const poolId = machine.pools.some((p) => p.id === wishPool[machine.id]) ? wishPool[machine.id] : (machine.pools.find((p) => p.available) ?? machine.pools[0])?.id;
    const pool = machine.pools.find((p) => p.id === poolId);
    const panelEl = el('section', 'pb-machine');
    panelEl.id = 'pb-wishes-panel';
    panelEl.setAttribute('role', 'tabpanel');
    panelEl.setAttribute('aria-labelledby', `pb-wishes-tab-${machine.id}`);
    panelEl.dataset.machine = machine.id;
    panelEl.dataset.kind = machine.kind;
    const stage = el('div', 'pb-machine-stage');
    stage.appendChild(machineHero(machine.kind));
    const titleBox = el('div', 'pb-machine-title');
    const mt = el('b');
    mt.textContent = machineName(machine);
    const blurb = el('small', 'pb-machine-blurb');
    blurb.textContent = machineBlurb(machine);
    titleBox.append(mt, blurb);
    stage.appendChild(titleBox);
    // Real reward previews for this machine (and theme): found ones in colour with a check, the rest as soft shapes.
    const previews = g.exchange.flatMap((tier) => tier.choices.filter((c) => c.machineId === machine.id && (machine.pools.length < 2 || c.poolId === pool?.id)).map((c) => ({ c, rarity: tier.rarity })));
    if (previews.length) {
      const strip = el('div', 'pb-machine-preview');
      strip.setAttribute('aria-label', t('ui.wishes.preview.aria', { found: previews.filter((p) => p.c.owned).length, total: previews.length }));
      strip.setAttribute('role', 'img');
      const ordered = [...previews].sort((a, b) => (rarityOrders[b.rarity] ?? 0) - (rarityOrders[a.rarity] ?? 0)).slice(0, 10);
      for (const { c, rarity } of ordered) {
        const cell = el('span', c.owned ? 'is-owned' : 'is-missing');
        cell.title = t(c.owned ? 'ui.wishes.preview.cellFound' : 'ui.wishes.preview.cell', { name: gachaRewardName(c as unknown as RewardArtIdentity, c.label), rarity: rarityLabel(rarity) });
        cell.style.boxShadow = `0 0 0 2px color-mix(in srgb, var(--pb-r-${rarity}, #ddd) 60%, #fff) inset, 0 2px 4px rgba(87,52,36,.12)`;
        cell.appendChild(choiceArt(c as unknown as RewardArtIdentity, machine.kind, c.label));
        strip.appendChild(cell);
      }
      stage.appendChild(strip);
    }
    panelEl.appendChild(stage);
    const body = el('div', 'pb-machine-body');
    panelEl.appendChild(body);

    if (machine.pools.length > 1) {
      const row = el('div', 'pb-chips pb-themes');
      row.setAttribute('role', 'group');
      row.setAttribute('aria-label', t('ui.wishes.theme.aria'));
      for (const p of machine.pools) {
        const b = el('button');
        b.type = 'button';
        b.dataset.value = p.id;
        b.dataset.pool = p.id;
        b.setAttribute('aria-pressed', p.id === poolId ? 'true' : 'false');
        b.textContent = t('ui.wishes.pool.chip', { name: poolName(p, machine), owned: p.owned, total: p.total });
        b.addEventListener('click', () => { wishPool[machine.id] = p.id; lastWish = null; renderSheet(); });
        row.appendChild(b);
      }
      body.appendChild(row);
    }

    const pityBlock = el('div', 'pb-pity-block');
    if (pool) {
      const summary = el('div', 'pb-machine-summary');
      const found = el('small', 'pb-machine-found');
      found.textContent = t('ui.wishes.found', { owned: pool.owned, total: pool.total });
      summary.appendChild(found);
      const poolDisplay = poolName(pool, machine);
      const oddsContext = poolDisplay ? `${machineName(machine)} — ${poolDisplay}` : machineName(machine);
      summary.appendChild(oddsFold(`wish:${machine.id}:${pool.id}`, pool.odds, oddsContext));
      body.appendChild(summary);
      for (const p of pool.pity) {
        const line = el('div', 'pb-pity');
        line.dataset.pity = p.rarity;
        const label = el('small');
        label.textContent = pityCopy(rarityLabel(p.rarity), p.threshold, p.closeIn);
        const bar = el('div', 'pb-bar');
        bar.setAttribute('role', 'progressbar');
        bar.setAttribute('aria-valuemin', '0');
        bar.setAttribute('aria-valuemax', String(p.threshold));
        bar.setAttribute('aria-valuenow', String(p.since));
        bar.setAttribute('aria-label', t('ui.wishes.pity.aria', { rarity: rarityLabel(p.rarity) }));
        const fill = el('i');
        fill.style.width = `${Math.min(100, (p.since / p.threshold) * 100)}%`;
        fill.style.setProperty('--pb-r', `var(--pb-r-${p.rarity})`);
        bar.appendChild(fill);
        line.append(label, bar);
        pityBlock.appendChild(line);
      }
      const notes = el('small', 'pb-machine-notes');
      notes.textContent = t(pool.newFirst
        ? (machine.duplicate === 'keep' ? 'ui.wishes.notes.newFirstKeep' : 'ui.wishes.notes.newFirstRecycle')
        : (machine.duplicate === 'keep' ? 'ui.wishes.notes.keep' : 'ui.wishes.notes.recycle'));
      pityBlock.appendChild(notes);
    }

    const locked = !pool?.available;
    const blocked = machine.blockedReason;
    const buttons = el('div', 'pb-draw-row');
    const draw = el('button', 'pb-primary pb-draw');
    draw.dataset.focusKey = 'wish-draw';
    draw.type = 'button';
    draw.dataset.action = 'draw';
    draw.dataset.focusKey = `wish-draw:${machine.id}`;
    if (locked) draw.textContent = t('ui.wishes.draw.notOnSale');
    else if (machine.price === null) draw.textContent = t('ui.wishes.draw.notPriced');
    else { draw.append(icon('sparkle')); draw.append(t('ui.wishes.draw.label', { amount: formatResource(machine.price, 'dew', { compact: true }) })); }
    draw.setAttribute('aria-label', locked ? t('ui.wishes.draw.notOnSale') : machine.price === null ? t('ui.wishes.draw.notPriced') : t('ui.wishes.draw.aria', { amount: formatResource(machine.price, 'dew', { compact: true }) }));
    draw.disabled = locked || machine.price === null || !machine.affordable || !!blocked;
    draw.addEventListener('click', () => doDraw(false));
    buttons.appendChild(draw);
    if (machine.tickets > 0) {
      const ticket = el('button', 'pb-secondary pb-draw-ticket');
      ticket.dataset.focusKey = 'wish-ticket';
      ticket.type = 'button';
      ticket.dataset.action = 'draw-ticket';
      ticket.append(icon('ticket'), t('ui.wishes.ticket.use', { count: machine.tickets }));
      ticket.disabled = locked || !!blocked;
      ticket.addEventListener('click', () => doDraw(true));
      buttons.appendChild(ticket);
    }
    body.appendChild(buttons);
    const lockedText = pool
      ? (pool.lockedMessage ? localizedMessage(pool.lockedMessage, pool.lockedReason ?? '') : messageText('wish.pool.locked', pool.lockedReason ?? t('ui.wishes.draw.notOnSaleReason')))
      : t('ui.wishes.draw.notOnSaleReason');
    const blockedText = blocked
      ? (machine.blockedMessage ? localizedMessage(machine.blockedMessage, blocked) : /incubator/i.test(blocked) ? messageText('wish.machine.creature.blocked.incubator_full', blocked) : blocked)
      : '';
    const why = locked ? lockedText : blockedText || (machine.price !== null && !machine.affordable ? shortageCopy(machine.price - v.points) : '');
    if (why) {
      const reason = el('small', 'pb-need pb-shortage');
      reason.dataset.reason = 'draw';
      reason.textContent = why;
      body.appendChild(reason);
    }
    if (pityBlock.childElementCount) body.appendChild(pityBlock);
    function doDraw(useTicket: boolean): void {
      if (!api.gacha || !pool) return;
      const r = api.gacha.draw(machine.id, pool.id, undefined, useTicket);
      if (!r.ok) { showToast(() => wishError(machine, r.reason, api.view())); return; }
      wishDrawResult(r.detail, machine, pool);
    }
    sheet.appendChild(panelEl);

    if (lastWish) {
      const lw = lastWish.render();
      const latest = el('section', 'pb-latest');
      latest.dataset.latestWish = 'true';
      latest.setAttribute('aria-label', t('ui.wishes.justDrawn'));
      const eyebrow = el('div', 'pb-section');
      eyebrow.textContent = t('ui.wishes.justDrawn');
      const lr = itemRow(lw.title, lw.text, lw.rarity || undefined);
      lr.classList.add('pb-tcard');
      latest.append(eyebrow, lr);
      sheet.appendChild(latest);
    }

    // Stardust exchange: choose a missing reward directly. Collapsed by default; one tier per row.
    const exFold = el('details', 'pb-fold pb-wish-fold');
    exFold.dataset.fold = 'stardust';
    setupFold(exFold, 'wish:stardust');
    const exSum = el('summary');
    exSum.dataset.focusKey = 'wish-fold:stardust';
    exSum.innerHTML = `<span class="pb-fold-title">${iconSvg('stardust', 'pb-ico pb-fold-ico')}<b>${t('ui.wishes.exchange.title')}</b></span>`;
    exFold.appendChild(exSum);
    for (const tier of g.exchange) {
      const choices = tier.choices.filter((c) => c.machineId === machine.id && (machine.pools.length < 2 || c.poolId === pool?.id));
      const missing = choices.filter((c) => !c.owned);
      if (!choices.length) continue;
      const row = el('div', 'pb-row pb-exchange-row');
      row.dataset.tier = tier.rarity;
      const grow = el('div', 'pb-grow');
      const head = el('b');
      head.textContent = t('ui.wishes.exchange.tier', { rarity: rarityLabel(tier.rarity), amount: formatResource(tier.cost, 'stardust') });
      grow.appendChild(head);
      if (!missing.length) {
        const done = el('small');
        done.textContent = t('ui.wishes.exchange.allFound');
        grow.appendChild(done);
        row.appendChild(grow);
      } else {
        const select = el('select');
        select.setAttribute('aria-label', t('ui.wishes.exchange.chooseAria', { rarity: rarityLabel(tier.rarity) }));
        for (const c of missing) select.add(new Option(gachaRewardName(c as unknown as RewardArtIdentity, c.label), c.id));
        grow.appendChild(select);
        const btn = el('button', 'pb-buy');
        btn.type = 'button';
        btn.dataset.action = `exchange-${tier.rarity}`;
        btn.append(icon('stardust'), `${tier.cost}`);
        btn.setAttribute('aria-label', t('ui.wishes.exchange.aria', { amount: formatResource(tier.cost, 'stardust') }));
        btn.disabled = !tier.affordable;
        btn.addEventListener('click', () => {
          const pick = missing.find((c) => c.id === select.value) ?? missing[0];
          const r = api.gacha?.exchange(tier.rarity, pick.id, pick.poolId);
          if (r?.ok) { tone(520, 0); tone(780, 0.09); showToast(() => t('ui.wishes.exchange.toast', { name: gachaRewardName(pick as unknown as RewardArtIdentity, pick.label) })); }
          else showToast(() => (r ? wishError(machine, r.reason, api.view()) : t('ui.wishes.notAvailable')));
        });
        row.append(grow, btn);
      }
      exFold.appendChild(row);
    }
    sheet.appendChild(exFold);

    // History: the last draws, newest first, so nothing about a result is ever hidden.
    const hist = el('details', 'pb-fold pb-wish-fold');
    hist.dataset.fold = 'history';
    setupFold(hist, 'wish:history');
    const hSum = el('summary');
    hSum.dataset.focusKey = 'wish-fold:history';
    hSum.innerHTML = `<span class="pb-fold-title">${iconSvg('history', 'pb-ico pb-fold-ico')}<b>${t('ui.wishes.history.title')}</b><span class="pb-fold-count">${g.history.length}</span></span>`;
    hist.appendChild(hSum);
    if (!g.history.length) {
      const empty = el('small', 'pb-empty');
      empty.textContent = t('ui.wishes.history.empty');
      hist.appendChild(empty);
    }
    for (const h of g.history) {
      const detail = t('ui.wishes.history.detail', {
        machine: historyMachineLabel(h, g.machines),
        pool: historyPoolLabel(h) || 'none',
        cost: h.ticketUsed ? t('ui.wishes.history.ticket') : formatResource(h.dewSpent, 'dew', { compact: true }),
        duplicate: !h.duplicate ? 'new' : h.kept ? 'kept' : 'recycled',
        stardust: formatResource(h.stardustReturned, 'stardust'),
        guarantee: h.guarantee ? 'yes' : 'no',
      });
      const row = itemRow(historyRewardLabel(h), detail, h.rarity);
      row.dataset.historySeq = String(h.seq);
      hist.appendChild(row);
    }
    sheet.appendChild(hist);
  }

  /** The authoritative world counters: owned land, occupancy, inventory tiles, active monsters and next capacity. */
  function worldStatusCard(c: CapacityView): HTMLElement {
    const card = el('div', 'pb-plots pb-world-status');
    card.dataset.worldStatus = 'true';
    card.appendChild(icon('plot'));
    const head = el('b', 'pb-plots-head');
    head.textContent = t('ui.habitat.world.title');
    card.appendChild(head);
    const grid = el('dl', 'pb-world-grid');
    grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(152px,1fr));gap:4px 12px;margin:6px 0;';
    for (const row of worldStatusRows(c)) {
      const line = el('div', 'pb-world-row');
      line.dataset.worldMetric = row.id;
      line.style.cssText = 'display:flex;justify-content:space-between;gap:8px;align-items:baseline;min-width:0;';
      const dt = el('dt');
      dt.textContent = row.label;
      dt.style.cssText = 'font-size:11.5px;font-weight:650;color:var(--tb-ink-soft);line-height:1.45;min-width:0;';
      const dd = el('dd');
      dd.textContent = row.value;
      dd.style.cssText = 'margin:0;font-size:12px;font-weight:800;color:var(--tb-ink);line-height:1.45;white-space:nowrap;';
      line.append(dt, dd);
      grid.appendChild(line);
    }
    card.appendChild(grid);
    const detail = el('small', 'pb-plots-detail');
    detail.dataset.worldGuidance = 'true';
    detail.textContent = worldGuidance(c);
    card.appendChild(detail);
    if (c.nextExpansion) {
      const offer = c.nextExpansion;
      const amount = formatResource(offer.cost, 'dew', { compact: true });
      const buy = el('button', 'pb-buy pb-secondary');
      buy.type = 'button';
      buy.dataset.action = 'buy-land';
      buy.append(icon('dew'), expandLandLabel(offer));
      buy.setAttribute('aria-label', t('ui.habitat.world.expandAria', { amount, slots: offer.slotsAdded }));
      buy.disabled = !offer.affordable;
      buy.addEventListener('click', () => {
        const r = api.buy(offer.key);
        if (r.ok) {
          const now = api.view().capacity;
          showToast(() => t('ui.habitat.world.expandSuccess', { unlocked: now.unlockedLandSlots, empty: now.emptyLandSlots, amount }));
        } else showToast(() => resultText(r, offer.cost, api.view().points));
        renderSheet();
      });
      card.appendChild(buy);
    } else {
      const done = el('small', 'pb-muted-note');
      done.textContent = t('ui.habitat.world.expandUnavailable');
      card.appendChild(done);
    }
    return card;
  }

  /** Inline choice / replacement / removal-warning dialog for the authoritative land and tile rules. */
  function landDialogCard(v: PlayerView, d: LandDialog): HTMLElement {
    const dlg = el('div', 'pb-danger-zone pb-world-dialog');
    dlg.dataset.landDialog = d.kind;
    dlg.dataset.focusKey = 'world-dialog';
    dlg.tabIndex = -1;
    dlg.setAttribute('role', 'alertdialog');
    dlg.style.cssText = 'display:block;min-width:0;max-width:100%;margin-top:8px;padding:9px 11px;border-radius:14px;overflow-wrap:anywhere;';
    const title = el('b');
    title.id = 'pb-world-dialog-title';
    title.style.cssText = 'display:block;font-size:12.5px;font-weight:850;line-height:1.45;color:#5f2c2c;overflow-wrap:anywhere;';
    const body = el('p');
    body.id = 'pb-world-dialog-body';
    body.style.cssText = 'margin:3px 0 0;font-size:11.5px;font-weight:600;line-height:1.55;color:var(--tb-ink);overflow-wrap:anywhere;';
    dlg.setAttribute('aria-labelledby', title.id);
    dlg.setAttribute('aria-describedby', body.id);
    const actions = el('div');
    actions.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:8px;min-width:0;max-width:100%;';
    const mkBtn = (actionName: string, label: string, primary: boolean): HTMLButtonElement => {
      const b = el('button', primary ? 'pb-buy pb-danger' : 'pb-secondary');
      b.type = 'button';
      b.dataset.action = actionName;
      b.textContent = label;
      return b;
    };
    const cancel = mkBtn('dialog-cancel', t('ui.common.cancel'), false);
    cancel.addEventListener('click', () => { landDialog = null; pendingFocusKey = null; renderSheet(); });
    if (d.kind === 'full') {
      title.textContent = t('ui.habitat.world.fullTitle');
      body.textContent = t('ui.habitat.world.fullBody');
      const offer = v.capacity.nextExpansion;
      if (offer) {
        const amount = formatResource(offer.cost, 'dew', { compact: true });
        const expand = mkBtn('dialog-expand-land', expandLandLabel(offer), true);
        expand.disabled = !offer.affordable;
        expand.setAttribute('aria-label', t('ui.habitat.world.expandAria', { amount, slots: offer.slotsAdded }));
        expand.addEventListener('click', () => {
          const r = api.buy(offer.key);
          if (r.ok) {
            const now = api.view().capacity;
            showToast(() => t('ui.habitat.world.expandSuccess', { unlocked: now.unlockedLandSlots, empty: now.emptyLandSlots, amount }));
            landDialog = null;
            startPlacement(d.tileId, d.tileName);
          } else { showToast(() => resultText(r, offer.cost, api.view().points)); renderSheet(); }
        });
        actions.appendChild(expand);
      } else {
        const noLand = el('small', 'pb-muted-note');
        noLand.textContent = t('ui.habitat.world.expandUnavailable');
        dlg.appendChild(noLand);
      }
      const replace = mkBtn('dialog-replace-tile', t('ui.habitat.world.replaceAction'), false);
      replace.addEventListener('click', () => { landDialog = { kind: 'replace', tileId: d.tileId, tileName: d.tileName }; renderSheet(); });
      actions.appendChild(replace);
    } else if (d.kind === 'replace') {
      title.textContent = t('ui.habitat.world.replaceTitle', { name: d.tileName });
      body.textContent = t('ui.habitat.world.replaceBody');
      const chips = el('div', 'pb-chips');
      chips.dataset.replaceTargets = 'true';
      chips.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;';
      for (const target of v.placedTiles) {
        const oldLabel = keyedText(target, 'nameKey', readableLabel(target.label) || target.label);
        const chip = el('button', 'pb-chip');
        chip.type = 'button';
        chip.dataset.replaceTarget = target.id;
        chip.textContent = `${oldLabel} · ${tileSpotLabel(target.col, target.row)}`;
        chip.setAttribute('aria-label', t('ui.common.placeAt', { column: target.col + 1, row: target.row + 1 }));
        chip.addEventListener('click', () => {
          const r = api.replaceTile(target.id, d.tileId);
          if (r.ok) {
            showToast(() => t('ui.habitat.world.replacedToast', { old: oldLabel, new: d.tileName }));
            landDialog = null;
          } else showToast(() => resultText(r));
          renderSheet();
        });
        chips.appendChild(chip);
      }
      dlg.appendChild(chips);
    } else {
      const impact = d.impact;
      title.textContent = t('ui.habitat.world.removeTitle', { name: d.tileName });
      body.textContent = t('ui.habitat.world.removeBody', { before: impact.capacityBefore, after: impact.capacityAfter, count: impact.monstersToRecall });
      const confirm = mkBtn('confirm-remove-tile', t('ui.habitat.world.removeConfirm'), true);
      confirm.addEventListener('click', () => {
        const r = api.pickUpTile(d.tileId);
        if (r.ok) {
          showToast(() => impact.monstersToRecall > 0
            ? t('ui.habitat.world.removedWithRecall', { name: d.tileName, count: impact.monstersToRecall })
            : t('ui.habitat.tiles.pickedUp'));
          landDialog = null;
        } else showToast(() => resultText(r));
        renderSheet();
      });
      actions.appendChild(confirm);
    }
    actions.appendChild(cancel);
    dlg.append(title, body, actions);
    return dlg;
  }

  function renderHabitat(v: PlayerView): void {
    sheetTitle(t('ui.habitat.title'), t('ui.habitat.subtitle', { placed: v.capacity.occupiedLandSlots, tiles: v.capacity.unlockedLandSlots }));
    sheet.appendChild(worldStatusCard(v.capacity));
    if (placing) {
      const cells = api.placementCells(placing.id);
      sectionHead(t('ui.habitat.placement.heading', { name: placing.label }), sheet, t('ui.habitat.placement.free', { count: cells.length }));
      const spots = el('div', 'pb-chips pb-spots');
      for (const cell of cells) {
        const spot = el('button');
        spot.append(`${cell.col + 1}, ${cell.row + 1}`);
        spot.dataset.cell = placementCellKey(cell.col, cell.row);
        spot.setAttribute('aria-label', t('ui.common.placeAt', { column: cell.col + 1, row: cell.row + 1 }));
        spot.addEventListener('click', () => commitPlacement(cell));
        spots.append(spot);
      }
      const cancel = el('button', 'pb-secondary');
      cancel.type = 'button';
      cancel.textContent = t('ui.habitat.placement.cancel');
      cancel.addEventListener('click', () => { stopPlacement(); renderSheet(); });
      sheet.append(spots, cancel);
      return;
    }
    if (landDialog) {
      sheet.appendChild(landDialogCard(v, landDialog));
      return;
    }
    const tiles = v.inventory.filter((item) => item.kind === 'tile');
    const objects = v.inventory.filter((item) => item.kind === 'object');
    const slots = api.slots();
    const tileGroups = groupOwnedTiles(tiles, v.placedTiles);
    // Only restylable built-in slots that are not borrowed by an owned decoration instance belong in Looks.
    const lookGroups = groupDecorationLooks(slots, content.objects.objects, objects.flatMap((object) => object.placedAt ? [object.placedAt] : []));
    const counts: Record<HabitatTabId, number> = {
      tiles: tiles.length,
      decorations: objects.length,
      looks: lookGroups.reduce((total, group) => total + group.spots.length, 0),
    };
    const HAB_ICON: Record<HabitatTabId, IconName> = { tiles: 'tile', decorations: 'decor', looks: 'looks' };
    sheet.appendChild(buildTabs('habitat', HABITAT_TABS.map((tab) => ({ id: tab.id, label: tab.label, count: counts[tab.id], icon: HAB_ICON[tab.id] })), habitatTab, (id) => {
      habitatTab = id as HabitatTabId;
      pendingFocusKey = `habitat-tab:${id}`;
      sheet.scrollTop = 0;
      renderSheet();
    }, t('ui.habitat.tabsAria')));
    const panel = el('div', 'pb-tabpanel');
    panel.id = 'pb-habitat-panel';
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', `pb-habitat-tab-${habitatTab}`);
    panel.dataset.tabPanel = 'habitat';
    sheet.appendChild(panel);

    if (habitatTab === 'tiles') {
      sectionHead(t('ui.habitat.tiles.title'), panel, String(tiles.length));
      if (!tileGroups.length) emptyState(panel, t('ui.habitat.tiles.empty.title'), t('ui.habitat.tiles.empty.body'), 'tile');
      const tileGrid = el('div', 'pb-grid-cards pb-tile-grid');
      if (tileGroups.length) panel.appendChild(tileGrid);
      for (const group of tileGroups) {
        const key = `tile:${group.key}`;
        const fold = el('details', 'pb-fold');
        fold.dataset.fold = key;
        setupFold(fold, key);
        const summary = el('summary', 'pb-fold-summary');
        summary.dataset.focusKey = `fold:${key}`;
        const title = el('span', 'pb-fold-title');
        const titleText = el('b');
        titleText.textContent = group.label;
        const count = el('span', 'pb-fold-count');
        count.textContent = String(group.total);
        title.append(titleText, count);
        const sub = el('small');
        sub.textContent = group.summary;
        const thumb = tileThumb(group.entries[0]!.tile);
        const text = el('span', 'pb-fold-text');
        text.append(title, sub);
        if (thumb) summary.classList.add('has-thumb');
        summary.append(...(thumb ? [thumb, text] : [title, sub]));
        fold.appendChild(summary);
        const body = el('div', 'pb-fold-body');
        for (const entry of group.entries) {
          const tile = entry.tile;
          const spot = entry.spot;
          const tileName = ownedTileLabel(tile);
          const row = itemRow(spot ? tileSpotLabel(spot.col, spot.row) : tileName, spot ? t('ui.habitat.tiles.placedHere') : t('ui.habitat.tiles.waiting'), tile.rarity);
          row.dataset.ownedId = tile.id;
          row.dataset.definition = tile.definition;
          row.dataset.tileState = spot ? 'placed' : 'inventory';
          const controls = el('div', 'pb-chips pb-row-actions');
          if (spot) {
            const pickUp = el('button', 'pb-buy pb-secondary');
            pickUp.type = 'button';
            pickUp.dataset.action = 'pick-up-tile';
            pickUp.textContent = t('ui.habitat.tiles.pickUp');
            pickUp.addEventListener('click', () => {
              const impact = api.removalImpact(tile.id);
              if (impact.monstersToRecall > 0) {
                // Mandatory warning before confirming a removal that lowers tile-derived capacity.
                landDialog = { kind: 'remove', tileId: tile.id, tileName, impact };
                pendingFocusKey = 'world-dialog';
                renderSheet();
                return;
              }
              const r = api.pickUpTile(tile.id);
              showToast(() => (r.ok ? t('ui.habitat.tiles.pickedUp') : resultText(r)));
              renderSheet();
            });
            controls.append(pickUp);
          }
          else {
            const place = el('button', 'pb-buy');
            place.type = 'button';
            place.dataset.action = 'place-tile';
            place.textContent = t('ui.habitat.tiles.place');
            place.addEventListener('click', () => {
              if (v.capacity.emptyLandSlots <= 0) {
                // World full: offer the appropriate existing actions Expand Land / Replace Tile / Cancel.
                landDialog = { kind: 'full', tileId: tile.id, tileName };
                pendingFocusKey = 'world-dialog';
                renderSheet();
                return;
              }
              startPlacement(tile.id, tileName);
            });
            controls.append(place);
            if (v.placedTiles.length) {
              const replace = el('button', 'pb-secondary');
              replace.type = 'button';
              replace.dataset.action = 'replace-tile';
              replace.textContent = t('ui.habitat.world.replaceAction');
              replace.addEventListener('click', () => {
                landDialog = { kind: 'replace', tileId: tile.id, tileName };
                pendingFocusKey = 'world-dialog';
                renderSheet();
              });
              controls.append(replace);
            }
            if (tile.exchangeable) controls.append(duplicates(tile));
          }
          row.append(controls);
          body.appendChild(row);
        }
        fold.appendChild(body);
        tileGrid.appendChild(fold);
      }
      return;
    }

    if (habitatTab === 'decorations') {
      sectionHead(t('ui.habitat.decor.title'), panel, String(objects.length));
      if (!objects.length) emptyState(panel, t('ui.habitat.decor.empty.title'), t('ui.habitat.decor.empty.body'), 'decor');
      const decorationSlotLabel = (slotId: string) => slotLocationLabel(slotId, (id) => {
        const tile = v.placedTiles.find((item) => item.id === id);
        if (tile) return messageText(`place.${id}.name`, tileSpotLabel(tile.col, tile.row));
        const parked = v.unplacedTiles.find((item) => item.id === id);
        return parked ? keyedText(parked, 'nameKey', readableLabel(parked.label)) : placeName(id);
      });
      for (const object of objects) {
        const def = object.object ? content.objects.objects[object.object] : undefined;
        const label = decorLabel(object) || readableLabel(def?.label) || t('ui.habitat.decor.fallback');
        const placedAt = object.placedAt;
        const detail = placedAt ? t('ui.habitat.decor.placedAt', { place: decorationSlotLabel(placedAt) || t('ui.habitat.decor.home') }) : t('ui.habitat.decor.inInventory');
        const row = itemRow(label, detail, object.rarity);
        row.dataset.ownedId = object.id;
        row.dataset.definition = object.definition;
        row.dataset.ownedKind = 'object';
        const controls = el('div', 'pb-chips pb-row-actions');
        const compatible = api.slots(object.object).filter((slot) => !objects.some((other) => other.id !== object.id && other.placedAt === slot.slotId));
        if (compatible.length || placedAt) {
          // Values stay as slot ids for the API; the chooser shows friendly place names only.
          const where = chooser(t('ui.habitat.decor.chooser', { name: label }), [
            { value: '', label: t('ui.habitat.decor.inventoryOption') },
            ...(placedAt && !compatible.some((slot) => slot.slotId === placedAt) ? [{ value: placedAt, label: decorationSlotLabel(placedAt) }] : []),
            ...compatible.map((slot) => ({ value: slot.slotId, label: decorationSlotLabel(slot.slotId) })),
          ], placedAt ?? '', (id) => api.placeObject(object.id, id || null));
          where.dataset.focusKey = `decor-place:${object.id}`;
          controls.append(where);
        } else {
          const none = el('small', 'pb-muted-note');
          none.textContent = t('ui.habitat.decor.noFreeSpot');
          controls.append(none);
        }
        if (object.exchangeable) controls.append(duplicates(object));
        row.append(controls);
        panel.appendChild(row);
      }
      return;
    }

    sectionHead(t('ui.habitat.looks.title'), panel, String(counts.looks));
    if (!lookGroups.length) emptyState(panel, t('ui.habitat.looks.empty.title'), t('ui.habitat.looks.empty.body'), 'looks');
    for (const group of lookGroups) {
      const key = `look:${group.object}`;
      const fold = el('details', 'pb-fold');
      fold.dataset.fold = key;
      setupFold(fold, key);
      const summary = el('summary', 'pb-fold-summary');
      summary.dataset.focusKey = `fold:${key}`;
      const title = el('span', 'pb-fold-title');
      const titleText = el('b');
      titleText.textContent = group.label;
      const count = el('span', 'pb-fold-count');
      count.textContent = String(group.spots.length);
      title.append(titleText, count);
      const sub = el('small');
      sub.textContent = group.summary;
      summary.append(title, sub);
      fold.appendChild(summary);
      const body = el('div', 'pb-fold-body');
      for (const spot of group.spots) {
        const row = el('div', 'pb-row pb-look-row');
        row.dataset.lookObject = group.object;
        const grow = el('div', 'pb-grow');
        const titleText = el('b');
        titleText.textContent = spot.placeLabel;
        grow.appendChild(titleText);
        row.appendChild(grow);
        const chooseLook = chooser(t('ui.habitat.looks.chooser', { object: group.label, place: spot.placeLabel }), spot.options, spot.variant, (value) => api.setObjectVariant(spot.slotId, value));
        chooseLook.dataset.focusKey = `look-select:${spot.slotId}`;
        row.appendChild(chooseLook);
        body.appendChild(row);
      }
      fold.appendChild(body);
      panel.appendChild(fold);
    }
  }

  // ── About & Updates: app details, update status/progress and save backups live at the bottom of the Window tab.
  // Every shell method is optional and feature-detected: browser previews and older shells keep working with a quiet note.
  let aboutInfo: AppInfo | null = null;
  let aboutInfoState: 'idle' | 'loading' | 'ready' | 'error' = 'idle';
  let aboutUpdate: UpdateStatus | null = null;
  let aboutUpdatePhase: AboutUpdatePhase = 'idle';
  let aboutInstallFailed = false;
  let aboutCheckInFlight = false;
  /** Last technical failure, shown only inside the collapsed Technical details fold (never in the cozy primary copy). */
  let aboutTechIssue: { context: 'update' | 'backup' | 'folder'; text: string } | null = null;
  let aboutExporting = false;
  let aboutPicking = false;
  let aboutFolderBusy = false;
  /** Token + summary of a picked backup awaiting explicit confirmation; null when no dialog is open. */
  let aboutImport: { token: string; summary: BackupSummary } | null = null;
  let aboutApplying = false;
  let aboutImported = false;
  let aboutImportNotice: { kind: 'incompatible'; foundVersion?: number; supportedVersion?: number } | { kind: 'pick-error' } | { kind: 'apply-error' } | null = null;

  /** Collapse shell/error text to one bounded diagnostic line (always rendered with textContent, never HTML). */
  function cleanAboutText(value: unknown, max = 240): string {
    if (typeof value !== 'string') return '';
    return value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  }
  function noteAboutIssue(context: 'update' | 'backup' | 'folder', detail: unknown): void {
    const text = cleanAboutText(detail, 240);
    if (text) aboutTechIssue = { context, text };
  }
  function clearAboutIssue(context: 'update' | 'backup' | 'folder'): void {
    if (aboutTechIssue?.context === context) aboutTechIssue = null;
  }
  function aboutWindowOpen(): boolean {
    return panel === 'settings' && settingsTab === 'window';
  }
  /** Read the About action phase through a call so control-flow narrowing from before an `await` cannot go stale. */
  function currentAboutPhase(): AboutUpdatePhase {
    return aboutUpdatePhase;
  }
  function renderAboutIfOpen(): void {
    if (aboutWindowOpen()) renderSheet();
  }
  /** Aim keyboard focus at a stable About control, but only while the Window tab is actually on screen. */
  function focusAbout(key: string): void {
    if (aboutWindowOpen()) pendingFocusKey = key;
  }

  /** Bring a region of the (possibly long) About section into view, immediately and once after layout. */
  function revealScroll(target: Element | null, block: 'start' | 'nearest'): void {
    if (!(target instanceof HTMLElement)) return;
    const run = (): void => {
      try { target.scrollIntoView({ block, inline: 'nearest' }); } catch { /* layout engines without scrollIntoView */ }
    };
    run();
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run);
  }
  function revealAboutSection(): void {
    revealScroll(sheet.querySelector<HTMLElement>('[data-control="about"]'), 'start');
  }
  function revealImportDialog(): void {
    revealScroll(sheet.querySelector<HTMLElement>('[data-import-dialog]'), 'nearest');
  }
  /** While the shell applies a backup the dialog grows by its busy note; keep the disabled actions (and that note) in view. */
  function revealImportActions(): void {
    revealScroll(sheet.querySelector<HTMLElement>('[data-import-actions]'), 'nearest');
  }
  /** Persistent backup notices (incompatible / unreadable / failed import) sit just below the actions; make sure they are seen. */
  function revealImportNotice(): void {
    revealScroll(sheet.querySelector<HTMLElement>('[data-about-notice]'), 'nearest');
  }
  /** Terminal update results (installed / install failed) replace a status line that may have scrolled above a long notes block. */
  function revealAboutStatus(): void {
    revealScroll(sheet.querySelector<HTMLElement>('[data-about-status]'), 'nearest');
  }

  /** Fetch installed app details once per UI session (cached to avoid flicker; retried only after an explicit reopen/tray command). */
  function ensureAboutInfo(): void {
    const getInfo = desktop?.getAppInfo;
    if (!desktop || typeof getInfo !== 'function' || aboutInfoState !== 'idle') return;
    aboutInfoState = 'loading';
    let pending: Promise<AppInfo>;
    try {
      pending = Promise.resolve(getInfo.call(desktop));
    } catch (err) {
      aboutInfoState = 'error';
      noteAboutIssue('update', err instanceof Error ? err.message : err);
      return;
    }
    void pending.then((raw) => {
      if (!raw || typeof raw !== 'object') {
        aboutInfoState = 'error';
        noteAboutIssue('update', 'getAppInfo returned no details');
        renderAboutIfOpen();
        return;
      }
      aboutInfo = {
        appName: 'DIORAMATES',
        version: aboutVersionText(raw.version),
        channel: cleanAboutText(raw.channel, 32).toLowerCase(),
        packaged: !!raw.packaged,
        saveSchemaVersion: typeof raw.saveSchemaVersion === 'number' && Number.isFinite(raw.saveSchemaVersion) ? raw.saveSchemaVersion : 0,
        contentVersion: cleanAboutText(raw.contentVersion, 80),
        savePath: cleanAboutText(raw.savePath, 600),
      };
      aboutInfoState = 'ready';
      renderAboutIfOpen();
    }).catch((err) => {
      aboutInfoState = 'error';
      noteAboutIssue('update', err instanceof Error ? err.message : err);
      renderAboutIfOpen();
    });
  }

  /** Live update status pushed by the shell while the Window tab is open (tray checks, download progress, install results). */
  function receiveUpdateStatus(raw: unknown): void {
    const status = cleanUpdateStatus(raw);
    if (!status) return;
    // Only our own check shows the transient "checking" state; a stray heartbeat must never leave the button spinning.
    if (status.state === 'checking' && !aboutCheckInFlight) return;
    aboutUpdate = status;
    if (aboutUpdatePhase === 'checking' && status.state !== 'checking' && status.state !== 'idle') aboutUpdatePhase = 'idle';
    if (status.state === 'error') {
      noteAboutIssue('update', status.error || status.message || '');
    } else if (status.state !== 'checking' && status.state !== 'idle') {
      clearAboutIssue('update');
      if (status.state === 'available' || status.state === 'ready-to-install' || status.state === 'up-to-date') aboutInstallFailed = false;
    }
    renderAboutIfOpen();
  }

  /** User-initiated update check. Never runs on its own (no auto-network): the button and the tray command call this. */
  async function runCheckUpdates(): Promise<void> {
    const check = desktop?.checkForUpdates;
    if (!desktop || typeof check !== 'function' || aboutCheckInFlight || aboutUpdatePhase === 'installing' || aboutUpdatePhase === 'installed' || aboutImported || aboutApplying || aboutImport) return;
    aboutUpdatePhase = 'checking';
    aboutCheckInFlight = true;
    aboutInstallFailed = false;
    clearAboutIssue('update');
    renderAboutIfOpen();
    let raw: unknown;
    let failure: string | null = null;
    try {
      raw = await check.call(desktop);
    } catch (err) {
      failure = cleanAboutText(err instanceof Error ? err.message : err, 240) || 'checkForUpdates failed';
    }
    aboutCheckInFlight = false;
    const phaseAfter = currentAboutPhase();
    if (phaseAfter === 'installing' || phaseAfter === 'installed') return; // an install took over while the check settled
    if (phaseAfter === 'checking') aboutUpdatePhase = 'idle';
    if (failure) {
      aboutInstallFailed = false;
      aboutUpdate = { state: 'error', currentVersion: aboutInfo?.version ?? '', error: failure };
      noteAboutIssue('update', failure);
    } else {
      const status = cleanUpdateStatus(raw);
      if (!status) {
        // The bridge resolved without a usable status: show a calm retry instead of spinning forever.
        aboutInstallFailed = false;
        aboutUpdate = { state: 'error', currentVersion: aboutInfo?.version ?? '', error: 'checkForUpdates returned no status' };
        noteAboutIssue('update', 'checkForUpdates returned no status');
      } else if (status.state === 'idle' || status.state === 'checking') {
        aboutInstallFailed = false;
        aboutUpdate = { state: 'error', currentVersion: status.currentVersion || aboutInfo?.version || '', error: `checkForUpdates resolved with state ${status.state}` };
        noteAboutIssue('update', aboutUpdate.error);
      } else {
        aboutUpdate = status;
        if (status.state === 'error') {
          aboutInstallFailed = false;
          noteAboutIssue('update', status.error || status.message || 'checkForUpdates reported an error');
        } else {
          clearAboutIssue('update');
        }
      }
    }
    renderAboutIfOpen();
  }

  /** User-controlled install: only offered for available / ready-to-install; progress arrives through onUpdateStatus. */
  async function runInstallUpdate(): Promise<void> {
    const install = desktop?.installUpdate;
    if (!desktop || typeof install !== 'function' || aboutCheckInFlight || aboutUpdatePhase === 'installing' || aboutUpdatePhase === 'installed' || aboutImported || aboutApplying || aboutImport) return;
    const current = aboutUpdateCopy({ status: aboutUpdate, phase: aboutUpdatePhase, installFailed: aboutInstallFailed });
    if (!current.showInstall || current.installDisabled) return;
    aboutUpdatePhase = 'installing';
    aboutInstallFailed = false;
    clearAboutIssue('update');
    renderAboutIfOpen();
    let raw: unknown;
    try {
      raw = await install.call(desktop);
    } catch (err) {
      raw = { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
    const res = raw && typeof raw === 'object' ? raw as { ok?: boolean; error?: string; status?: string } : null;
    if (res && res.ok) {
      // Shell success only. The app now closes to finish installing; if it stays open we say what will happen — never "updated" on a guess.
      aboutUpdatePhase = 'installed';
      aboutInstallFailed = false;
      clearAboutIssue('update');
      renderAboutIfOpen();
      revealAboutStatus();
      return;
    }
    aboutUpdatePhase = 'idle';
    aboutInstallFailed = true;
    const detail = (res && typeof res.error === 'string' && res.error.trim())
      || aboutUpdate?.error
      || aboutUpdate?.message
      || `installUpdate returned ${res && typeof res.status === 'string' ? cleanAboutText(res.status, 40) : 'no result'}`;
    noteAboutIssue('update', detail);
    renderAboutIfOpen();
    revealAboutStatus();
  }

  /** Export a backup through the shell's save dialog (it flushes and writes; we only report the outcome inline). */
  async function runExportBackup(): Promise<void> {
    const exportBackup = desktop?.exportSaveBackup;
    if (!desktop || typeof exportBackup !== 'function' || aboutExporting || aboutImport || aboutImported || aboutApplying || aboutUpdatePhase === 'installing' || aboutUpdatePhase === 'installed') return;
    aboutExporting = true;
    clearAboutIssue('backup');
    renderAboutIfOpen();
    let raw: unknown;
    try {
      raw = await exportBackup.call(desktop);
    } catch (err) {
      raw = { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
    aboutExporting = false;
    const res = raw && typeof raw === 'object' ? raw as { ok?: boolean; canceled?: boolean; fileName?: string; error?: string } : null;
    focusAbout('export-save');
    if (res && res.canceled) { renderAboutIfOpen(); return; }
    if (res && res.ok) {
      clearAboutIssue('backup');
      const fileName = cleanAboutText(res.fileName, 140);
      showToast(() => (fileName ? t('ui.settings.about.backup.exported', { fileName }) : t('ui.settings.about.backup.exportedGeneric')));
      return;
    }
    noteAboutIssue('backup', (res && typeof res.error === 'string' && res.error.trim()) || 'exportSaveBackup did not complete');
    showToast(() => t('ui.settings.about.backup.exportFailed'), 6);
  }

  /** Open the user-data folder for diagnostics; quiet on success, gentle localized toast + technical detail on failure. */
  async function runOpenSaveFolder(): Promise<void> {
    const openFolder = desktop?.openSaveFolder;
    if (!desktop || typeof openFolder !== 'function' || aboutFolderBusy || aboutImport || aboutImported || aboutApplying || aboutUpdatePhase === 'installing' || aboutUpdatePhase === 'installed') return;
    aboutFolderBusy = true;
    renderAboutIfOpen();
    let raw: unknown;
    try {
      raw = await openFolder.call(desktop);
    } catch (err) {
      raw = { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
    aboutFolderBusy = false;
    const res = raw && typeof raw === 'object' ? raw as { ok?: boolean; error?: string } : null;
    focusAbout('open-save-folder');
    if (res && res.ok) { clearAboutIssue('folder'); renderAboutIfOpen(); return; }
    noteAboutIssue('folder', (res && typeof res.error === 'string' && res.error.trim()) || 'openSaveFolder did not complete');
    showToast(() => t('ui.settings.about.backup.folderFailed'), 6);
  }

  function discardImportToken(token: string): void {
    const discard = desktop?.discardSaveBackup;
    if (!desktop || typeof discard !== 'function' || !token) return;
    try {
      void Promise.resolve(discard.call(desktop, token)).catch(() => { /* cleanup is best-effort; the shell also expires tokens on its own */ });
    } catch { /* cleanup is best-effort */ }
  }
  /** Close the inline confirmation and release its token. Never discards a token the shell is currently applying. */
  function cancelPendingImport(returnFocus = false): void {
    if (aboutApplying) return;
    const pending = aboutImport;
    aboutImport = null;
    if (pending) discardImportToken(pending.token);
    if (returnFocus && pending) {
      focusAbout('import-save');
      renderAboutIfOpen();
    }
  }

  /** Pick a backup file (native open dialog). Nothing is touched until the user confirms the inline alertdialog. */
  async function runImportPick(): Promise<void> {
    const pick = desktop?.pickSaveBackup;
    const apply = desktop?.applySaveBackup;
    if (!desktop || typeof pick !== 'function' || typeof apply !== 'function' || aboutPicking || aboutImport || aboutImported || aboutApplying || aboutUpdatePhase === 'installing' || aboutUpdatePhase === 'installed') return;
    aboutPicking = true;
    aboutImportNotice = null;
    renderAboutIfOpen();
    let raw: unknown;
    let thrown: string | null = null;
    try {
      raw = await pick.call(desktop);
    } catch (err) {
      thrown = err instanceof Error ? err.message : String(err);
      raw = null;
    }
    aboutPicking = false;
    const res = raw && typeof raw === 'object' ? raw as { ok?: boolean; canceled?: boolean; token?: string; summary?: BackupSummary; incompatible?: boolean; foundVersion?: number; supportedVersion?: number; error?: string } : null;
    const token = res && typeof res.token === 'string' ? res.token : '';
    if (thrown || !res) {
      if (token) discardImportToken(token);
      aboutImportNotice = { kind: 'pick-error' };
      noteAboutIssue('backup', thrown || 'pickSaveBackup returned no result');
      focusAbout('import-save');
      renderAboutIfOpen();
      revealImportNotice();
      return;
    }
    if (res.canceled) { focusAbout('import-save'); renderAboutIfOpen(); return; }
    if (res.incompatible) {
      if (token) discardImportToken(token);
      aboutImportNotice = {
        kind: 'incompatible',
        ...(typeof res.foundVersion === 'number' && Number.isFinite(res.foundVersion) ? { foundVersion: res.foundVersion } : {}),
        ...(typeof res.supportedVersion === 'number' && Number.isFinite(res.supportedVersion) ? { supportedVersion: res.supportedVersion } : {}),
      };
      focusAbout('import-save');
      renderAboutIfOpen();
      revealImportNotice();
      return;
    }
    if (!res.ok || !token) {
      if (token) discardImportToken(token);
      aboutImportNotice = { kind: 'pick-error' };
      noteAboutIssue('backup', (res.error && res.error.trim()) || 'pickSaveBackup returned no token');
      focusAbout('import-save');
      renderAboutIfOpen();
      revealImportNotice();
      return;
    }
    aboutImport = { token, summary: res.summary && typeof res.summary === 'object' ? res.summary : {} };
    aboutImportNotice = null;
    pendingFocusKey = 'import-cancel'; // safe default in the alertdialog; Tab reaches Confirm
    renderAboutIfOpen();
    revealImportDialog();
  }

  /** Apply the confirmed backup. On shell success the save is already replaced on disk → inline feedback, then reload to pick it up. */
  async function runApplyImport(): Promise<void> {
    const pending = aboutImport;
    const apply = desktop?.applySaveBackup;
    if (!desktop || !pending || typeof apply !== 'function' || aboutApplying || aboutImported) return;
    aboutApplying = true;
    pendingFocusKey = 'import-dialog';
    renderAboutIfOpen();
    revealImportActions();
    let raw: unknown;
    let thrown: string | null = null;
    try {
      raw = await apply.call(desktop, pending.token);
    } catch (err) {
      thrown = err instanceof Error ? err.message : String(err);
      raw = null;
    }
    const res = raw && typeof raw === 'object' ? raw as { ok?: boolean; error?: string } : null;
    if (!thrown && res && res.ok) {
      aboutApplying = false;
      aboutImport = null;
      aboutImportNotice = null;
      aboutImported = true;
      clearAboutIssue('backup');
      pendingFocusKey = 'about-section';
      renderAboutIfOpen();
      // The shell does not reload the page for us: let the inline confirmation paint, then reload so the imported garden is loaded.
      window.setTimeout(() => {
        try { window.location.reload(); } catch { /* a host or test harness may reload instead */ }
      }, 500);
      return;
    }
    aboutApplying = false;
    // The shell's import token is one-time and consumed by the attempt: close the confirmation, keep the current garden,
    // and show a calm localized failure notice (a retry needs a fresh pick + confirmation). Technical detail stays in diagnostics.
    aboutImport = null;
    aboutImportNotice = { kind: 'apply-error' };
    noteAboutIssue('backup', thrown || (res && typeof res.error === 'string' && res.error.trim()) || 'applySaveBackup did not complete');
    pendingFocusKey = 'import-save';
    renderAboutIfOpen();
    revealImportNotice();
  }

  /** Tray Settings / tray Check for Updates: open Settings → Window, bring About & Updates into view, optionally run the same check. */
  function openAboutFromShell(autoCheck: boolean): void {
    if (aboutApplying || aboutImported) return;
    // Tray "Check for Updates" is an explicit new intent: an unconfirmed replace dialog is released (its token discarded) first.
    if (autoCheck && aboutImport) { cancelPendingImport(); aboutImportNotice = null; }
    if (aboutInfoState === 'error') aboutInfoState = 'idle';
    if (panel !== 'settings') {
      togglePanel('settings'); // clears transient toasts, stops placement and opens on Graphics
      settingsTab = 'window';
      resetArmed = false;
      pendingFocusKey = autoCheck ? 'check-updates' : 'about-section';
      renderSheet();
    } else if (settingsTab !== 'window') {
      cancelPendingImport();
      aboutImportNotice = null;
      settingsTab = 'window';
      resetArmed = false;
      pendingFocusKey = autoCheck ? 'check-updates' : 'about-section';
      renderSheet();
    } else {
      pendingFocusKey = autoCheck ? 'check-updates' : 'about-section';
      renderSheet();
    }
    revealAboutSection();
    if (autoCheck) void runCheckUpdates();
  }

  /**
   * About & Updates content, appended at the very bottom of the Window tab (after presentation, switches, reset and the
   * existing product line) so the verified first-view geometry and copy stay untouched. All buttons meet the 40 px
   * comfort target; text uses textContent + natural wrapping for English and Thai.
   */
  function renderAbout(parent: HTMLElement): void {
    ensureAboutInfo();
    const root = el('div', 'pb-set-about');
    root.dataset.control = 'about';
    root.dataset.aboutRoot = 'true';
    root.dataset.focusKey = 'about-section';
    root.tabIndex = -1;
    root.setAttribute('role', 'region');
    root.setAttribute('aria-labelledby', 'pb-about-title');
    root.style.cssText = 'min-width:0;max-width:100%;';
    const head = sectionHead(t('ui.settings.about.title'), root);
    head.id = 'pb-about-title';
    if (!desktop) {
      const unavailable = el('p', 'pb-empty pb-set-about-note');
      unavailable.style.cssText = 'margin:0;overflow-wrap:anywhere;';
      unavailable.textContent = t('ui.settings.about.desktopOnly');
      root.appendChild(unavailable);
      parent.appendChild(root);
      return;
    }
    const b = desktop;
    if (typeof b.getAppInfo !== 'function') {
      const unavailable = el('p', 'pb-empty pb-set-about-note');
      unavailable.style.cssText = 'margin:0;overflow-wrap:anywhere;';
      unavailable.textContent = t('ui.settings.about.bridgeUnavailable');
      root.appendChild(unavailable);
      parent.appendChild(root);
      return;
    }

    const canCheckBridge = typeof b.checkForUpdates === 'function';
    const canInstallBridge = typeof b.installUpdate === 'function';
    const canExportBridge = typeof b.exportSaveBackup === 'function';
    const canImportBridge = typeof b.pickSaveBackup === 'function' && typeof b.applySaveBackup === 'function';
    const canFolderBridge = typeof b.openSaveFolder === 'function';
    const anyMissingTool = !canCheckBridge || !canInstallBridge || !canExportBridge || !canImportBridge || !canFolderBridge;
    // Backup actions also wait while an update is downloading/installing/just installed (the app is about to close to its installer).
    const lockAbout = aboutImported || aboutApplying || aboutUpdatePhase === 'installing' || aboutUpdatePhase === 'installed';

    /** Soft pill action; disabled state stays readable (flat warm beige with a muted ink label instead of faded 50% text). */
    const aboutButton = (action: string, label: string, primary: boolean, run: () => void, disabled = false): HTMLButtonElement => {
      const btn = el('button', primary ? 'pb-primary' : 'pb-secondary');
      btn.type = 'button';
      btn.dataset.action = action;
      btn.dataset.focusKey = action;
      btn.textContent = label;
      btn.style.maxWidth = '100%';
      btn.style.minHeight = '40px';
      btn.style.whiteSpace = 'normal';
      btn.style.textAlign = 'center';
      btn.style.lineHeight = '1.35';
      if (disabled) {
        btn.disabled = true;
        btn.style.color = 'var(--tb-ink-soft)';
        btn.style.opacity = '1';
      }
      btn.addEventListener('click', run);
      return btn;
    };
    const actionsRow = (ariaLabel: string): HTMLDivElement => {
      const row = el('div', 'pb-set-about-actions');
      row.setAttribute('role', 'group');
      row.setAttribute('aria-label', ariaLabel);
      row.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:8px 0 0;min-width:0;max-width:100%;';
      return row;
    };

    // App identity: canonical brand, localized version line and release channel (only when the shell reports one).
    const info = aboutInfo;
    const hero = el('div', 'pb-set-about-hero');
    hero.style.cssText = 'display:flex;align-items:center;gap:10px;flex-wrap:wrap;min-width:0;max-width:100%;padding:10px 12px;margin:0 0 8px;border-radius:16px;background:linear-gradient(180deg,#fff,var(--tb-blue-t));box-shadow:var(--tb-shadow-card);';
    const art = el('span', 'pb-set-about-art');
    art.setAttribute('aria-hidden', 'true');
    art.style.cssText = 'display:grid;place-items:center;flex:none;width:38px;height:38px;border-radius:50%;background:#fff;box-shadow:0 0 0 1.5px rgba(46,116,163,0.2) inset;';
    const infoIcon = icon('info');
    infoIcon.style.width = '26px';
    infoIcon.style.height = '26px';
    art.appendChild(infoIcon);
    const who = el('div');
    who.style.cssText = 'flex:1 1 170px;min-width:0;';
    const appName = el('b');
    appName.dataset.aboutApp = 'true';
    appName.textContent = 'DIORAMATES';
    appName.style.cssText = 'display:block;font-size:15px;font-weight:900;letter-spacing:0.045em;line-height:1.4;color:var(--tb-ink);overflow-wrap:anywhere;';
    const meta = el('span', 'pb-empty pb-set-about-meta');
    meta.style.cssText = 'display:block;margin:1px 0 0;font-size:11.5px;font-weight:650;line-height:1.5;color:var(--tb-ink-soft);overflow-wrap:anywhere;';
    const versionEl = el('span');
    versionEl.dataset.aboutVersion = 'true';
    versionEl.textContent = info
      ? aboutVersionLabel(info.version)
      : aboutInfoState === 'error'
        ? t('ui.settings.about.versionUnknown')
        : t('ui.settings.about.loading');
    meta.appendChild(versionEl);
    const channelText = info ? aboutChannelLabel(info.channel) : '';
    if (channelText) {
      const sep = el('span');
      sep.setAttribute('aria-hidden', 'true');
      sep.textContent = ' · ';
      const channelEl = el('span');
      channelEl.dataset.aboutChannel = 'true';
      channelEl.textContent = channelText;
      meta.append(sep, channelEl);
    }
    who.append(appName, meta);
    hero.append(art, who);
    root.appendChild(hero);
    if (aboutInfoState === 'error') {
      const infoNote = el('p', 'pb-empty pb-set-about-note');
      infoNote.style.cssText = 'margin:0 0 8px;overflow-wrap:anywhere;';
      infoNote.setAttribute('role', 'status');
      infoNote.textContent = t('ui.settings.about.infoUnavailable');
      root.appendChild(infoNote);
    }

    // ── Updates: calm status line + working hint + progress + release notes + user-controlled actions.
    const copy = aboutUpdateCopy({ status: aboutUpdate, phase: aboutUpdatePhase, installFailed: aboutInstallFailed });
    const displayState = canCheckBridge ? copy.state : 'unavailable';
    const toneColor: Record<typeof copy.tone, string> = {
      neutral: 'var(--tb-ink-soft)', busy: 'var(--tb-blue-x)', good: 'var(--tb-sage-x)', attention: 'var(--tb-blue-x)', error: '#8f2626',
    };
    const updateBox = el('div', 'pb-set-about-update');
    updateBox.dataset.aboutUpdate = 'true';
    updateBox.setAttribute('role', 'group');
    updateBox.setAttribute('aria-label', t('ui.settings.about.update.aria'));
    updateBox.style.cssText = 'min-width:0;max-width:100%;';
    const statusLine = el('p', 'pb-empty pb-set-about-status');
    statusLine.dataset.aboutStatus = 'true';
    statusLine.dataset.state = displayState;
    statusLine.setAttribute('role', 'status');
    statusLine.setAttribute('aria-live', 'polite');
    statusLine.textContent = canCheckBridge ? copy.text : t('ui.settings.about.update.notAvailable');
    statusLine.style.cssText = `margin:0;font-size:12px;font-weight:750;line-height:1.5;color:${canCheckBridge ? toneColor[copy.tone] : 'var(--tb-ink-soft)'};overflow-wrap:anywhere;`;
    updateBox.appendChild(statusLine);
    const statusHint = canCheckBridge ? copy.hint : '';
    if (statusHint) {
      const hintEl = el('p', 'pb-empty pb-set-about-hint');
      hintEl.dataset.aboutHint = 'true';
      hintEl.textContent = statusHint;
      hintEl.style.cssText = 'margin:2px 0 0;font-size:11.5px;line-height:1.5;font-weight:600;color:var(--tb-ink-soft);overflow-wrap:anywhere;';
      updateBox.appendChild(hintEl);
    }
    if (canCheckBridge && copy.progress !== null) {
      const bar = el('div', 'pb-bar pb-set-about-progress');
      bar.dataset.aboutProgress = 'true';
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-label', t('ui.settings.about.update.progressAria'));
      bar.setAttribute('aria-valuemin', '0');
      bar.setAttribute('aria-valuemax', '100');
      bar.setAttribute('aria-valuenow', String(copy.progress));
      bar.setAttribute('aria-valuetext', `${formatNumber(copy.progress)}%`);
      bar.style.cssText = 'width:100%;margin:6px 0 0;';
      const fill = el('i');
      fill.style.width = `${copy.progress}%`;
      bar.appendChild(fill);
      updateBox.appendChild(bar);
    }
    if (canCheckBridge && copy.releaseNotes) {
      const notes = el('div', 'pb-set-about-notes');
      notes.dataset.aboutReleaseNotes = 'true';
      notes.style.cssText = 'margin:6px 0 0;padding:8px 10px;border-radius:12px;background:rgba(46,116,163,0.07);min-width:0;max-width:100%;';
      const notesTitle = el('b');
      notesTitle.style.cssText = 'display:block;font-size:11.5px;font-weight:800;line-height:1.5;color:var(--tb-ink);overflow-wrap:anywhere;';
      notesTitle.textContent = copy.releaseNotesTitle;
      const notesBody = el('p');
      notesBody.style.cssText = 'margin:3px 0 0;font-size:11.5px;font-weight:600;line-height:1.6;color:var(--tb-ink-soft);white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;';
      notesBody.textContent = copy.releaseNotes;
      notes.append(notesTitle, notesBody);
      updateBox.appendChild(notes);
    }
    const updateActions = actionsRow(t('ui.settings.about.update.aria'));
    updateActions.dataset.aboutUpdateActions = 'true';
    const checkLabel = displayState === 'checking' ? t('ui.settings.about.action.checking') : t('ui.settings.about.action.check');
    // While the replace confirmation is open, only Confirm/Cancel are active in About (a dismiss re-enables the rest).
    const checkDisabled = !canCheckBridge || !copy.canCheck || lockAbout || !!aboutImport;
    updateActions.appendChild(aboutButton('check-updates', checkLabel, false, () => { void runCheckUpdates(); }, checkDisabled));
    if (canCheckBridge && copy.showInstall) {
      // An open import confirmation takes precedence: no installing underneath a pending replace dialog.
      const installDisabled = copy.installDisabled || aboutCheckInFlight || lockAbout || !canInstallBridge || !!aboutImport;
      updateActions.appendChild(aboutButton('install-update', copy.installLabel, true, () => { void runInstallUpdate(); }, installDisabled));
    }
    updateBox.appendChild(updateActions);
    root.appendChild(updateBox);

    // ── Save backups: export / import (with inline confirmation) / open folder.
    sectionHead(t('ui.settings.about.backup.title'), root);
    const backupNote = el('p', 'pb-empty pb-set-about-backup-note');
    backupNote.style.cssText = 'margin:0 0 2px;font-size:11.5px;line-height:1.5;overflow-wrap:anywhere;';
    backupNote.textContent = t('ui.settings.about.backup.note');
    root.appendChild(backupNote);
    const backupActions = actionsRow(t('ui.settings.about.backup.title'));
    backupActions.dataset.aboutBackupActions = 'true';
    const backupLocked = lockAbout || !!aboutImport;
    const exportDisabled = backupLocked || aboutExporting || !canExportBridge;
    backupActions.appendChild(aboutButton('export-save', aboutExporting ? t('ui.settings.about.action.exporting') : t('ui.settings.about.action.export'), false, () => { void runExportBackup(); }, exportDisabled));
    const importDisabled = backupLocked || aboutPicking || !canImportBridge;
    backupActions.appendChild(aboutButton('import-save', aboutPicking ? t('ui.settings.about.action.opening') : t('ui.settings.about.action.import'), false, () => { void runImportPick(); }, importDisabled));
    const folderDisabled = backupLocked || aboutFolderBusy || !canFolderBridge;
    backupActions.appendChild(aboutButton('open-save-folder', aboutFolderBusy ? t('ui.settings.about.action.opening') : t('ui.settings.about.action.openFolder'), false, () => { void runOpenSaveFolder(); }, folderDisabled));
    root.appendChild(backupActions);

    // Inline confirmation (not a second overlay): explicit warning, summary of what is inside, safe default focus on Cancel.
    if (aboutImport && !aboutImported) {
      const pending = aboutImport;
      const dlg = el('div', 'pb-danger-zone pb-set-about-import');
      dlg.dataset.importDialog = 'true';
      dlg.dataset.focusKey = 'import-dialog';
      dlg.tabIndex = -1;
      dlg.setAttribute('role', 'alertdialog');
      dlg.setAttribute('aria-labelledby', 'pb-about-import-title');
      dlg.setAttribute('aria-describedby', 'pb-about-import-body');
      if (aboutApplying) dlg.setAttribute('aria-busy', 'true');
      dlg.style.cssText = 'display:block;min-width:0;max-width:100%;margin-top:8px;padding:9px 11px;border-radius:14px;overflow-wrap:anywhere;';
      const dlgTitle = el('b');
      dlgTitle.id = 'pb-about-import-title';
      dlgTitle.style.cssText = 'display:block;font-size:12.5px;font-weight:850;line-height:1.45;color:#5f2c2c;overflow-wrap:anywhere;';
      dlgTitle.textContent = t('ui.settings.about.import.title');
      const dlgBody = el('p');
      dlgBody.id = 'pb-about-import-body';
      dlgBody.style.cssText = 'margin:3px 0 0;font-size:11.5px;font-weight:600;line-height:1.55;color:var(--tb-ink);overflow-wrap:anywhere;';
      dlgBody.textContent = t('ui.settings.about.import.body');
      dlg.append(dlgTitle, dlgBody);
      const rows = aboutBackupRows(pending.summary);
      if (rows.length) {
        const grid = el('div', 'pb-set-about-summary');
        grid.dataset.importSummary = 'true';
        grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(112px,1fr));gap:4px 10px;margin:6px 0 0;min-width:0;max-width:100%;';
        for (const row of rows) {
          const cell = el('div');
          cell.dataset.summary = row.id;
          cell.style.cssText = 'min-width:0;';
          const lab = el('span');
          lab.style.cssText = 'display:block;font-size:11.5px;font-weight:650;line-height:1.4;color:var(--tb-ink-soft);overflow-wrap:anywhere;';
          lab.textContent = row.label;
          const val = el('b');
          val.style.cssText = 'display:block;font-size:12px;font-weight:800;line-height:1.45;color:var(--tb-ink);overflow-wrap:anywhere;';
          val.textContent = row.value;
          cell.append(lab, val);
          grid.appendChild(cell);
        }
        dlg.appendChild(grid);
      }
      if (aboutApplying) {
        const busyNote = el('p', 'pb-empty pb-set-about-applying');
        busyNote.dataset.importBusy = 'true';
        busyNote.setAttribute('role', 'status');
        busyNote.setAttribute('aria-live', 'polite');
        busyNote.style.cssText = 'margin:6px 0 0;font-size:11.5px;font-weight:700;line-height:1.5;color:var(--tb-blue-x);overflow-wrap:anywhere;';
        busyNote.textContent = t('ui.settings.about.import.applyingNote');
        dlg.appendChild(busyNote);
      }
      const dlgActions = el('div');
      dlgActions.dataset.importActions = 'true';
      dlgActions.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:8px;min-width:0;max-width:100%;';
      const confirm = aboutButton('import-confirm', aboutApplying ? t('ui.settings.about.import.applying') : t('ui.settings.about.import.confirm'), true, () => { void runApplyImport(); }, aboutApplying);
      confirm.dataset.importConfirm = 'true';
      confirm.setAttribute('aria-describedby', 'pb-about-import-body');
      const cancel = aboutButton('import-cancel', t('ui.common.cancel'), false, () => { cancelPendingImport(true); }, aboutApplying);
      cancel.dataset.importCancel = 'true';
      dlgActions.append(confirm, cancel);
      dlg.appendChild(dlgActions);
      root.appendChild(dlg);
    }

    if (aboutImported) {
      const done = el('p', 'pb-set-about-notice');
      done.dataset.aboutNotice = 'imported';
      done.setAttribute('role', 'status');
      done.setAttribute('aria-live', 'polite');
      done.style.cssText = 'margin:10px 0 0;padding:9px 11px;border-radius:13px;background:var(--tb-sage-t);box-shadow:0 0 0 1.5px var(--tb-sage) inset;color:var(--tb-sage-x);font-size:12px;font-weight:750;line-height:1.6;overflow-wrap:anywhere;';
      done.textContent = t('ui.settings.about.import.reloading');
      root.appendChild(done);
    } else if (aboutImportNotice) {
      const notice = el('p', 'pb-empty pb-set-about-notice');
      notice.dataset.aboutNotice = aboutImportNotice.kind;
      notice.setAttribute('role', 'alert');
      notice.style.cssText = 'margin:10px 0 0;padding:9px 11px;border-radius:13px;font-size:11.5px;font-weight:650;line-height:1.6;overflow-wrap:anywhere;';
      if (aboutImportNotice.kind === 'incompatible') {
        const found = typeof aboutImportNotice.foundVersion === 'number' && Number.isFinite(aboutImportNotice.foundVersion) ? formatNumber(aboutImportNotice.foundVersion) : '';
        const supported = typeof aboutImportNotice.supportedVersion === 'number' && Number.isFinite(aboutImportNotice.supportedVersion) ? formatNumber(aboutImportNotice.supportedVersion) : '';
        notice.style.background = 'var(--tb-honey-t)';
        notice.style.boxShadow = '0 0 0 1.5px rgba(184, 128, 15, 0.35) inset';
        notice.style.color = 'var(--tb-honey-x)';
        notice.textContent = found && supported
          ? t('ui.settings.about.backup.incompatible', { found, supported })
          : t('ui.settings.about.backup.incompatibleGeneric');
      } else {
        notice.style.background = 'rgba(199, 68, 88, 0.065)';
        notice.style.boxShadow = '0 0 0 1.5px rgba(199, 68, 88, 0.22) inset';
        notice.style.color = '#8f2626';
        notice.textContent = aboutImportNotice.kind === 'apply-error' ? t('ui.settings.about.import.failed') : t('ui.settings.about.backup.pickFailed');
      }
      root.appendChild(notice);
    }

    if (anyMissingTool) {
      const toolsNote = el('p', 'pb-empty pb-set-about-tools');
      toolsNote.dataset.aboutToolsNote = 'true';
      toolsNote.style.cssText = 'margin:8px 0 0;font-size:11.5px;line-height:1.5;overflow-wrap:anywhere;';
      toolsNote.textContent = t('ui.settings.about.toolsUnavailable');
      root.appendChild(toolsNote);
    }

    // ── Technical details: collapsed by default; raw diagnostics only ever go through textContent here.
    const details = el('details', 'pb-why pb-set-about-details');
    details.dataset.aboutDetails = 'true';
    setupFold(details, 'about-details');
    details.style.cssText = 'margin-top:10px;min-width:0;max-width:100%;';
    const summary = el('summary');
    summary.dataset.focusKey = 'about-details';
    summary.style.cssText = 'min-height:40px;padding:8px 0;font-size:11.5px;';
    summary.textContent = t('ui.settings.about.details.summary');
    details.appendChild(summary);
    const diag = el('div');
    diag.dataset.aboutDiagnostics = 'true';
    diag.style.cssText = 'display:grid;grid-template-columns:minmax(0,1fr);gap:3px;margin:0 1px 6px;font-size:11.5px;font-weight:600;line-height:1.6;color:var(--tb-ink-soft);overflow-wrap:anywhere;word-break:break-word;min-width:0;max-width:100%;';
    const emptyValue = '—';
    const diagRow = (key: string, label: string, value: string): void => {
      const row = el('div');
      row.dataset.aboutDetail = key;
      row.style.cssText = 'min-width:0;max-width:100%;overflow-wrap:anywhere;word-break:break-word;';
      const lab = el('b');
      lab.style.cssText = 'font-weight:800;color:var(--tb-ink);';
      lab.textContent = `${label}: `;
      const val = el('span');
      val.style.cssText = 'overflow-wrap:anywhere;word-break:break-word;';
      val.textContent = value;
      row.append(lab, val);
      diag.appendChild(row);
    };
    diagRow('build', t('ui.settings.about.details.build'), info ? (info.packaged ? t('ui.settings.about.details.packaged') : t('ui.settings.about.details.development')) : emptyValue);
    diagRow('channel', t('ui.settings.about.details.channel'), info ? (aboutChannelLabel(info.channel) || emptyValue) : emptyValue);
    diagRow('schema', t('ui.settings.about.details.schema'), info && info.saveSchemaVersion > 0 ? formatNumber(info.saveSchemaVersion) : emptyValue);
    diagRow('content', t('ui.settings.about.details.content'), info?.contentVersion || emptyValue);
    diagRow('savePath', t('ui.settings.about.details.savePath'), info?.savePath || emptyValue);
    if (aboutTechIssue) diagRow('lastIssue', t('ui.settings.about.details.lastIssue'), aboutTechIssue.text);
    details.appendChild(diag);
    root.appendChild(details);
    parent.appendChild(root);
  }

  function renderSettings(v: PlayerView): void {
    const bridge = playerPerf();
    const statusSlot = el('div', 'pb-status-slot');
    sheetTitle(t('ui.nav.settings'), settingsTab === 'language' ? t('ui.settings.language.subtitle') : '', '', bridge ? statusSlot : undefined);
    const appendSection = (parent: HTMLElement, title: string) => { sectionHead(title, parent); };
    /** Stable tab routing for Settings (ids never depend on translated labels; Language is its own tab so the Graphics fold is untouched). */
    const onSettingsTab = (id: string): void => {
      // While a confirmed import is being applied, keep the dialog (and its busy state) on screen instead of swapping tabs mid-write.
      if (aboutApplying) { pendingFocusKey = `settings-tab:${settingsTab}`; renderSheet(); return; }
      if (settingsTab === 'window' && id !== 'window') {
        cancelPendingImport();
        aboutImportNotice = null;
      }
      if (id === 'window' && aboutInfoState === 'error') aboutInfoState = 'idle';
      settingsTab = id as SettingsTabId;
      resetArmed = false;
      pendingFocusKey = `settings-tab:${id}`;
      sheet.scrollTop = 0;
      renderSheet();
    };
    const settingsTabs = SETTINGS_TABS.map((tab) => ({ id: tab.id, label: tab.label }));

    // Window, sound, reset and version: everything that changes how the app sits on your desktop, in one calm place.
    const renderWindowTab = (parent: HTMLElement): void => {
      if (winPreset && desktop?.setWindowPreset) {
        appendSection(parent, t('ui.settings.window.size'));
        const row = el('div', 'pb-option-row');
        const chips = el('div', 'pb-chips pb-size-chips');
        chips.dataset.control = 'windowPreset';
        chips.setAttribute('role', 'group');
        chips.setAttribute('aria-label', t('ui.settings.window.size'));
        for (const p of winPreset.presets) {
          const b = el('button');
          b.type = 'button';
          b.dataset.value = p.id;
          const lab = el('b'); lab.textContent = presetLabel(p.id);
          const dim = el('small'); dim.textContent = `${p.size[0]} × ${p.size[1]}`;
          b.append(lab, dim);
          b.setAttribute('aria-pressed', winPreset.active === p.id ? 'true' : 'false');
          b.setAttribute('aria-label', t('ui.settings.window.chipAria', { preset: presetLabel(p.id), width: p.size[0], height: p.size[1] }));
          b.addEventListener('click', () => desktop?.setWindowPreset?.(p.id));
          chips.appendChild(b);
        }
        row.appendChild(chips);
        parent.appendChild(row);
        const sizeNote = el('small', 'pb-muted-note');
        sizeNote.textContent = !winPreset.fitted && winPreset.requested !== winPreset.active
          ? t('ui.settings.window.noteStepDown', { requested: presetLabel(winPreset.requested), active: presetLabel(winPreset.active) })
          : t('ui.settings.window.note');
        parent.appendChild(sizeNote);
      }
      appendSection(parent, t('ui.settings.window.systemTitle'));
      const switches = [
        ['sound', t('ui.settings.sound.label'), t('ui.settings.sound.help'), 'sound'],
        ['clickThrough', t('ui.settings.clickThrough.label'), t('ui.settings.clickThrough.help'), 'window'],
        ['alwaysOnTop', t('ui.settings.alwaysOnTop.label'), t('ui.settings.alwaysOnTop.help'), 'window'],
        ['autoSnapshots', t('ui.settings.autoSnapshots.label'), t('ui.settings.autoSnapshots.help'), 'camera'],
      ] as const;
      for (const [key, label, help, art] of switches) {
        const r = el('div', 'pb-row pb-switch-row');
        r.appendChild(icon(art, 'pb-ico-wrap pb-set-ico'));
        const grow = el('div', 'pb-grow');
        const b = el('b');
        b.textContent = label;
        const s = el('small');
        s.textContent = help;
        grow.append(b, s);
        const toggle = el('button', 'pb-toggle');
        toggle.type = 'button';
        toggle.dataset.setting = key;
        toggle.setAttribute('role', 'switch');
        toggle.setAttribute('aria-checked', v.settings[key] ? 'true' : 'false');
        toggle.setAttribute('aria-label', label);
        toggle.addEventListener('click', () => setSetting(key, !v.settings[key]));
        r.append(grow, toggle);
        parent.appendChild(r);
      }
      // Presentation preset: Diorama (default) or Companion — both the very same world, save and economy.
      appendSection(parent, t('ui.settings.presentation.title'));
      const presRow = el('div', 'pb-option-row');
      const presChips = el('div', 'pb-chips');
      presChips.dataset.control = 'presentation';
      presChips.setAttribute('role', 'group');
      presChips.setAttribute('aria-label', t('ui.settings.presentation.aria'));
      const currentPres = v.settings.presentation === 'companion' ? 'companion' : 'diorama';
      const presChoices = [
        { value: 'diorama', label: t('ui.settings.presentation.diorama.label'), title: t('ui.settings.presentation.diorama.title') },
        { value: 'companion', label: t('ui.settings.presentation.companion.label'), title: t('ui.settings.presentation.companion.title') },
      ] as const;
      for (const c of presChoices) {
        const b = el('button');
        b.type = 'button';
        b.textContent = c.label;
        b.dataset.value = c.value;
        b.title = c.title;
        b.setAttribute('aria-pressed', c.value === currentPres ? 'true' : 'false');
        b.setAttribute('aria-label', t('ui.settings.presentation.buttonAria', { label: c.label }));
        b.addEventListener('click', () => setSetting('presentation', c.value));
        b.addEventListener('keydown', (e) => {
          if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
          e.preventDefault();
          const buttons = [...presChips.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
          const at = buttons.indexOf(b);
          const next = e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1 : e.key === 'ArrowRight' ? (at + 1) % buttons.length : (at - 1 + buttons.length) % buttons.length;
          buttons[next]?.focus();
          buttons[next]?.click();
        });
        presChips.appendChild(b);
      }
      presRow.appendChild(presChips);
      parent.appendChild(presRow);
      const presNote = el('small', 'pb-muted-note pb-presentation-note');
      presNote.textContent = t('ui.settings.presentation.note');
      parent.appendChild(presNote);
      // Camera: the same camera actions as the on-screen camera bar, explained once, never a separate camera system.
      appendSection(parent, t('ui.settings.camera.title'));
      const guide = el('div', 'pb-cam-guide');
      const guideText = el('small', 'pb-muted-note');
      guideText.textContent = t('ui.settings.camera.guide');
      guide.appendChild(guideText);
      const camRow = el('div', 'pb-chips pb-cam-guide-actions');
      const camAct = (label: string, art: IconName, run: () => void, key: string): void => {
        const b = el('button', 'pb-secondary');
        b.type = 'button';
        b.dataset.action = key;
        b.dataset.focusKey = key;
        b.append(icon(art), label);
        b.addEventListener('click', run);
        camRow.appendChild(b);
      };
      camAct(t('ui.settings.camera.fit'), 'fit', () => camFit.click(), 'camera-fit');
      camAct(t('ui.settings.camera.habitat'), 'habitat', () => camHabitat.click(), 'camera-habitat');
      camAct(t('ui.settings.camera.reset'), 'reset', () => camReset.click(), 'camera-reset');
      guide.appendChild(camRow);
      parent.appendChild(guide);
      const danger = el('div', 'pb-danger-zone');
      const copy = el('div', 'pb-grow');
      const copyTitle = el('b');
      copyTitle.textContent = t('ui.settings.danger.title');
      const copyText = el('small');
      copyText.textContent = t('ui.settings.danger.body');
      copy.append(copyTitle, copyText);
      const btn = el('button', resetArmed ? 'pb-danger is-armed' : 'pb-danger');
      btn.type = 'button';
      btn.dataset.focusKey = 'reset-progress';
      btn.dataset.action = 'reset-progress';
      btn.textContent = resetArmed ? t('ui.settings.danger.really') : t('ui.settings.danger.reset');
      btn.addEventListener('click', () => {
        if (!resetArmed) {
          resetArmed = true;
          pendingFocusKey = 'reset-progress';
          renderSheet();
          return;
        }
        resetArmed = false;
        lastReward = null;
        lastHatched = null;
        openFolds.clear();
        api.resetProgress();
        tone(300, 0, 0.15, 'triangle', 0.03);
        showToast(() => t('ui.settings.danger.toast'));
      });
      danger.append(copy, btn);
      parent.appendChild(danger);
      const ver = el('p', 'pb-empty pb-version');
      ver.textContent = t('ui.settings.version');
      parent.appendChild(ver);
      // About & Updates sits below the existing Window content so the verified first view and r07b copy/geometry stay untouched.
      renderAbout(parent);
    };

    /**
     * Switch language in place: setLocale() notifies every subscriber synchronously so all chrome, the onboarding card,
     * any open reveal and the current sheet re-render in the new language. The world, renderer and save are never touched.
     * The preference lives in shell settings (`language`); main.ts also persists it (including the browser fallback).
     */
    const applyLanguage = (id: LocaleId): void => {
      if (id === getLocale()) return;
      pendingFocusKey = `language:${id}`;
      setLocale(id);
      desktop?.saveSettings({ language: id });
      if (!desktop) {
        try {
          const raw = localStorage.getItem('pb.desktop.settings');
          const stored = raw ? JSON.parse(raw) as Record<string, unknown> : {};
          localStorage.setItem('pb.desktop.settings', JSON.stringify({ ...stored, language: id }));
        } catch { /* storage unavailable: the locale still applies for this session */ }
      }
    };
    /** Language tab: native names are always ภาษาไทย / English, whatever the active language is. */
    const renderLanguageTab = (parent: HTMLElement): void => {
      const current = getLocale();
      sectionHead(t('ui.settings.language.title'), parent);
      const group = el('div', 'pb-chips pb-language');
      group.dataset.control = 'language';
      group.setAttribute('role', 'radiogroup');
      group.setAttribute('aria-label', t('ui.settings.language.aria'));
      const buttons: { b: HTMLButtonElement; id: LocaleId }[] = [];
      for (const locale of SUPPORTED_LOCALES) {
        const id = locale.id as LocaleId;
        const b = el('button');
        b.type = 'button';
        b.dataset.value = id;
        b.dataset.focusKey = `language:${id}`;
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', id === current ? 'true' : 'false');
        b.tabIndex = id === current ? 0 : -1;
        b.lang = locale.intlLocale;
        b.textContent = locale.nativeName;
        b.addEventListener('click', () => {
          if (id !== getLocale()) applyLanguage(id);
          else b.focus({ preventScroll: true });
        });
        b.addEventListener('keydown', (ev) => {
          if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(ev.key)) return;
          ev.preventDefault();
          const at = Math.max(0, buttons.findIndex((entry) => entry.id === getLocale()));
          const nextAt = ev.key === 'Home' ? 0 : ev.key === 'End' ? buttons.length - 1 : (at + (ev.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
          const target = buttons[nextAt];
          if (!target) return;
          if (target.id !== getLocale()) applyLanguage(target.id);
          else target.b.focus({ preventScroll: true });
        });
        buttons.push({ b, id });
        group.appendChild(b);
      }
      parent.appendChild(group);
      const note = el('p', 'pb-empty pb-perf-hint pb-language-note');
      note.textContent = t('ui.settings.language.note');
      parent.appendChild(note);
    };

    sheet.appendChild(buildTabs('settings', settingsTabs, settingsTab, onSettingsTab, t('ui.settings.tabsAria')));

    if (!bridge) {
      const panel = el('div', 'pb-tabpanel');
      panel.id = 'pb-settings-panel';
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', `pb-settings-tab-${settingsTab}`);
      panel.dataset.tabPanel = 'settings';
      sheet.appendChild(panel);
      if (settingsTab === 'language') { renderLanguageTab(panel); return; }
      const note = el('p', 'pb-empty pb-perf-hint');
      note.textContent = t('ui.settings.desktopOnly');
      panel.appendChild(note);
      renderWindowTab(panel);
      return;
    }

    const panel = el('div', 'pb-tabpanel');
    panel.id = 'pb-settings-panel';
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', `pb-settings-tab-${settingsTab}`);
    panel.dataset.tabPanel = 'settings';
    sheet.appendChild(panel);

    if (settingsTab === 'language') { renderLanguageTab(panel); return; }

    const perf = bridge.get();
    const s = perf.settings;
    const apply = (patch: Partial<typeof s>) => {
      bridge.update(patch);
      tone(660, 0, 0.05, 'triangle', 0.022);
    };
    /** Preset / graphics names are localized from stable ids; runtime labels stay as fallback. */
    const presetDisplayLabel = (id: string, fallback: string): string => messageText(`ui.settings.preset.${id}.label`, fallback);
    const presetDisplaySummary = (id: string, fallback: string): string => messageText(`ui.settings.preset.${id}.summary`, fallback);
    const graphicsDisplayLabel = (id: string, fallback = ''): string => messageText(`ui.settings.quality.${id}.label`, fallback || readableLabel(id));

    // Effective state is visible on every tab: a quiet live strip, never a paragraph to hunt for.
    const statusCopy = effectiveStatus({
      mode: perf.policy.mode,
      effectiveFps: perf.policy.effectiveFps,
      presetLabel: presetDisplayLabel(perf.presetId, perf.presetLabel),
      graphicsLabel: graphicsDisplayLabel(perf.effectiveQuality, perf.graphics[perf.effectiveQuality].label),
      eased: perf.effectiveQuality !== s.graphicsQuality,
    });
    const status = el('div', 'pb-status');
    status.dataset.perfStatus = 'true';
    status.dataset.mode = statusCopy.mode;
    status.setAttribute('role', 'status');
    status.setAttribute('aria-label', statusCopy.full);
    status.title = statusCopy.full;
    const statusDot = el('i', 'pb-status-dot');
    statusDot.setAttribute('aria-hidden', 'true');
    const statusMode = el('strong', 'pb-status-mode');
    statusMode.textContent = statusCopy.shortLabel;
    const statusFacts = el('span', 'pb-status-facts');
    statusFacts.textContent = statusCopy.facts;
    status.append(statusDot, statusMode, statusFacts);
    // The live status rides in the sticky header: always in view, never pushing the controls down.
    statusSlot.appendChild(status);

    const section = (title: string) => appendSection(panel, title);
    const options = (name: string, ariaName: string, choices: { value: string; label: string; title?: string; active: boolean; disabled?: boolean; art?: IconName }[], pick: (value: string) => void, extraClass = '') => {
      const row = el('div', 'pb-option-row');
      const chips = el('div', `pb-chips${extraClass ? ` ${extraClass}` : ''}`);
      chips.dataset.control = name;
      chips.setAttribute('role', 'group');
      chips.setAttribute('aria-label', ariaName);
      for (const c of choices) {
        const b = el('button');
        b.type = 'button';
        if (c.art) { b.appendChild(icon(c.art)); const lab = el('span', 'pb-preset-label'); lab.textContent = c.label; b.appendChild(lab); }
        else b.textContent = c.label;
        b.dataset.value = c.value;
        if (c.title) { b.title = c.title; b.setAttribute('aria-label', t('ui.settings.option.aria', { name: ariaName, label: c.label, disabled: c.disabled ? 'yes' : 'no' })); }
        b.setAttribute('aria-pressed', c.active ? 'true' : 'false');
        if (c.disabled) { b.disabled = true; b.classList.add('is-disabled'); }
        b.addEventListener('click', () => { if (!c.disabled) pick(c.value); });
        // Roving arrow selection across enabled choices; Home/End jump to the first/last available option.
        b.addEventListener('keydown', (e) => {
          if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
          const buttons = [...chips.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
          const at = buttons.indexOf(b);
          if (at < 0) return;
          e.preventDefault();
          const next = e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1 : (at + (e.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
          if (buttons[next] && buttons[next] !== b) { buttons[next].focus({ preventScroll: true }); buttons[next].click(); }
        });
        chips.appendChild(b);
      }
      row.appendChild(chips);
      panel.appendChild(row);
    };
    const note = (text: string, cls = 'pb-empty pb-perf-hint') => {
      const p = el('p', cls);
      p.textContent = text;
      panel.appendChild(p);
    };
    const why = (key: string, title: string, detail: string) => {
      const fold = el('details', 'pb-why');
      setupFold(fold, `why:${key}`);
      const summary = el('summary');
      summary.textContent = title;
      summary.dataset.focusKey = `why:${key}`;
      const detailText = el('p', 'pb-perf-hint');
      detailText.textContent = detail;
      fold.append(summary, detailText);
      panel.appendChild(fold);
      return fold;
    };

    if (settingsTab === 'graphics') {
      // Combined performance preset. Selecting one writes all five underlying settings; the label is derived, never stored as a sixth field.
      section(t('ui.settings.presets.title'));
      const PRESET_ICON: Record<string, IconName> = { eco: 'eco', balanced: 'balanced', beautiful: 'beautiful', performance: 'performance', custom: 'custom' };
      const presetChoices: { value: string; label: string; title: string; active: boolean; disabled?: boolean; art?: IconName }[] = perf.presets.map((p) => ({ value: p.id, label: presetDisplayLabel(p.id, p.label), title: presetDisplaySummary(p.id, p.summary), active: perf.presetId === p.id, art: PRESET_ICON[p.id] }));
      if (perf.presetId === 'custom') presetChoices.push({ value: 'custom', label: t('ui.settings.preset.custom.label'), title: t('ui.settings.preset.custom.title'), active: true, disabled: true, art: 'custom' });
      options('performancePreset', t('ui.settings.presets.title'), presetChoices, (id) => {
        const p = perf.presetSettings[id as keyof typeof perf.presetSettings];
        if (!p) return;
        apply(p);
      }, 'pb-preset-grid');
      const activePreset = perf.presets.find((p) => p.id === perf.presetId);
      note(activePreset
        ? presetDisplaySummary(activePreset.id, activePreset.summary)
        : t('ui.settings.preset.custom.blend'), 'pb-empty pb-perf-hint pb-preset-note');

      // Graphics quality (Low / Medium / High), independent of frame-rate limits. The selected one-liner answers "what do I get?";
      // the longer explanation stays one gentle click away.
      section(t('ui.settings.quality.title'));
      options('graphicsQuality', t('ui.settings.quality.title'), [
        { value: 'low', label: t('ui.settings.quality.low.label'), title: t('ui.settings.quality.low.title'), active: s.graphicsQuality === 'low' },
        { value: 'medium', label: t('ui.settings.quality.medium.label'), title: t('ui.settings.quality.medium.title'), active: s.graphicsQuality === 'medium' },
        { value: 'high', label: t('ui.settings.quality.high.label'), title: t('ui.settings.quality.high.title'), active: s.graphicsQuality === 'high' },
      ], (value) => apply({ graphicsQuality: value as typeof s.graphicsQuality }));
      note(qualitySummary(s.graphicsQuality), 'pb-empty pb-perf-hint pb-selected-note');
      const qualityWhyKey: TranslationKey = s.graphicsQuality === 'high' ? 'ui.settings.quality.why.high' : s.graphicsQuality === 'medium' ? 'ui.settings.quality.why.medium' : 'ui.settings.quality.why.low';
      why('quality', t('ui.settings.quality.why.title'), t(qualityWhyKey));

      // Optional Adaptive Graphics: the current behaviour is the visible note, the long explanation is expandable.
      section(t('ui.settings.adaptive.title'));
      options('adaptiveGraphics', t('ui.settings.adaptive.title'), [
        { value: 'on', label: t('ui.settings.adaptive.on.label'), title: t('ui.settings.adaptive.on.title'), active: s.adaptiveGraphics },
        { value: 'off', label: t('ui.settings.adaptive.off.label'), title: t('ui.settings.adaptive.off.title'), active: !s.adaptiveGraphics },
      ], (value) => apply({ adaptiveGraphics: value === 'on' }));
      note(s.adaptiveGraphics
        ? t('ui.settings.adaptive.on.note', { graphics: graphicsDisplayLabel(s.graphicsQuality, perf.graphics[s.graphicsQuality].label), low: s.graphicsQuality === 'low' ? 'yes' : 'no', changes: perf.adaptiveChanges })
        : t('ui.settings.adaptive.off.note'), 'pb-empty pb-perf-hint pb-adaptive-note');
      why('adaptive', t('ui.settings.adaptive.why.title'), t('ui.settings.adaptive.why.body'));

      // Restore Defaults lives explicitly at the end of the Graphics & performance tab.
      const restoreRow = el('div', 'pb-restore-row');
      const restore = el('button', 'pb-restore');
      restore.type = 'button';
      restore.dataset.action = 'restore-defaults';
      restore.dataset.focusKey = 'restore-defaults';
      restore.textContent = t('ui.settings.restore.label');
      restore.title = t('ui.settings.restore.title');
      restore.addEventListener('click', () => {
        bridge.reset();
        tone(660, 0, 0.06, 'triangle', 0.025);
        showToast(() => t('ui.settings.restore.toast'));
      });
      restoreRow.appendChild(restore);
      panel.appendChild(restoreRow);
    } else if (settingsTab === 'framerate') {
      // Independent foreground render limit.
      section(t('ui.settings.framerate.title'));
      options('focusedFps', t('ui.settings.framerate.title'), [
        { value: '15', label: '15', title: t('ui.settings.fpsTitle.15'), active: s.focusedFps === 15 },
        { value: '22', label: '22', title: t('ui.settings.fpsTitle.22'), active: s.focusedFps === 22 },
        { value: '30', label: '30', title: t('ui.settings.fpsTitle.30'), active: s.focusedFps === 30 },
        { value: '60', label: '60', title: t('ui.settings.fpsTitle.60'), active: s.focusedFps === 60 },
      ], (value) => apply({ focusedFps: Number(value) as RenderFPS }));
      note(t('ui.settings.framerate.note', { feel: fpsFeelLabel(s.focusedFps) }), 'pb-empty pb-perf-hint pb-selected-note');
      why('framerate', t('ui.settings.framerate.why.title'), t('ui.settings.framerate.why.body'));

      // Background policy: Adaptive or Constant. Unfocused is not hidden.
      const constant = s.backgroundPolicy === 'constant';
      section(t('ui.settings.background.title'));
      options('backgroundPolicy', t('ui.settings.background.title'), [
        { value: 'adaptive', label: t('ui.settings.background.adaptive.label'), title: t('ui.settings.background.adaptive.title'), active: s.backgroundPolicy === 'adaptive' },
        { value: 'constant', label: t('ui.settings.background.constant.label'), title: t('ui.settings.background.constant.title'), active: s.backgroundPolicy === 'constant' },
      ], (value) => apply({ backgroundPolicy: value as typeof s.backgroundPolicy }));
      note(constant
        ? t('ui.settings.background.constant.note')
        : t('ui.settings.background.adaptive.note'), 'pb-empty pb-perf-hint pb-background-note');
      why('background', t('ui.settings.background.why.title'), t('ui.settings.background.why.body'));

      // Unfocused limit (disabled under Constant). Clamped to never exceed the focused limit.
      section(t('ui.settings.unfocused.title'));
      options('unfocusedFps', t('ui.settings.unfocused.title'), [15, 22, 30, 60].map((fps) => ({
        value: String(fps), label: String(fps), title: t(`ui.settings.fpsTitle.${fps}` as TranslationKey),
        active: !constant && s.unfocusedFps === fps, disabled: constant,
      })), (value) => apply({ unfocusedFps: Number(value) as RenderFPS }));
      if (constant) note(t('ui.settings.unfocused.constant.note', { fps: s.focusedFps }), 'pb-empty pb-perf-hint pb-perf-callout');
      else if (s.unfocusedFps > s.focusedFps) note(t('ui.settings.unfocused.exceeds.note', { unfocused: s.unfocusedFps, focused: s.focusedFps }), 'pb-empty pb-perf-hint pb-perf-callout');
      else note(t('ui.settings.unfocused.normal.note', { focused: s.focusedFps, unfocused: s.unfocusedFps }));
    } else {
      renderWindowTab(panel);
    }
  }

  function setSetting<K extends keyof PlayerSettings>(key: K, value: PlayerSettings[K]): void {
    api.setSetting(key, value);
    if (key === 'sound') soundOn = !!value;
    if (key === 'presentation' && value === 'companion') {
      // Companion view is a calm close-up: close any open sheet/markers so only the world and its small name card remain.
      if (placing) stopPlacement();
      panel = null;
      sheet.style.display = 'none';
      pendingFocusKey = null;
    }
    // shell-owned settings go straight to the tray store so the tray checkboxes agree (WP-B item 4)
    if (key === 'quality') desktop?.saveSettings({ quality: value === 'eco' ? 'eco' : value === 'high' ? 'high' : 'medium' });
    if (key === 'clickThrough') desktop?.saveSettings({ clickThrough: value ? 'smart' : 'never' });
    if (key === 'alwaysOnTop') desktop?.saveSettings({ alwaysOnTop: !!value });
    if (key === 'frameCap') desktop?.saveSettings({ frameCap: value });
    tone(660, 0, 0.06, 'triangle', 0.025);
  }

  /**
   * Put focus on a control that survives a sheet re-render. A control that just became disabled (e.g. "Check for
   * updates" while checking, "Import" while the native picker is open) cannot hold focus: rest on the nearest stable
   * region (the import alertdialog or the About section) instead of dropping focus to the page.
   */
  function focusSheetTarget(target: HTMLElement | null, fallbackFirst: boolean): void {
    if (!target) {
      if (fallbackFirst) focusFirst();
      return;
    }
    if (!(target as HTMLButtonElement).disabled) {
      target.focus({ preventScroll: true });
      return;
    }
    const region = target.closest<HTMLElement>('[data-import-dialog]')
      ?? target.closest<HTMLElement>('[data-about-root]')
      ?? sheet.querySelector<HTMLElement>('[data-about-root]');
    if (region) region.focus({ preventScroll: true });
    else if (fallbackFirst) focusFirst();
  }

  function renderSheet(): void {
    if (!panel) return;
    const v = api.view();
    const scrollTop = sheet.scrollTop;
    const hadFocus = sheet.contains(document.activeElement);
    const active = hadFocus && document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusRef = active ? {
      control: active.closest<HTMLElement>('.pb-chips')?.dataset.control ?? null,
      value: active.dataset.value ?? null,
      action: active.dataset.action ?? null,
      setting: active.dataset.setting ?? null,
      key: active.dataset.focusKey ?? null,
    } : null;
    sheet.textContent = '';
    if (inlineToast) {
      const note = el('div', 'pb-inline-toast');
      note.setAttribute('role', 'status');
      note.appendChild(icon('sparkle', 'pb-ico-wrap pb-toast-ico'));
      const copy = el('span');
      copy.textContent = inlineToast.text;
      note.append(copy);
      if (inlineToast.onDismiss) {
        const x = el('button');
        x.type = 'button';
        x.textContent = t('ui.common.dismiss');
        x.addEventListener('click', dismissInlineToast);
        note.append(x);
      }
      sheet.appendChild(note);
    }
    if (panel === 'eggs') renderEggs(v);
    else if (panel === 'collection') renderCollection(v);
    else if (panel === 'shop') renderShop(v);
    else if (panel === 'wishes') renderWishes(v);
    else if (panel === 'habitat') renderHabitat(v);
    else renderSettings(v);
    const ident = PANEL_IDENTITY[activeDock()];
    sheet.dataset.accent = ident?.accent ?? 'peach';
    sheet.dataset.panel = activeDock();
    // V02: panels scroll naturally (directive: no empty pagination pages). The V01 carousel stays behind PAGED_SHEETS.
    // inline feedback rides in the sticky header so it is visible wherever the panel is scrolled
    const headEl = sheet.querySelector<HTMLElement>(':scope > .pb-sheet-head');
    const noteEl = sheet.querySelector<HTMLElement>(':scope > .pb-inline-toast');
    if (headEl && noteEl) headEl.appendChild(noteEl);
    if (PAGED_SHEETS) paginateSheet();
    sheet.scrollTop = scrollTop;
    if (!hadFocus) {
      // Focus may have been outside the sheet (e.g. returning from the native backup picker): honour an explicit target first.
      const wanted = pendingFocusKey;
      pendingFocusKey = null;
      const pendingTarget = wanted ? Array.from(sheet.querySelectorAll<HTMLElement>('[data-focus-key]')).find((node) => node.dataset.focusKey === wanted) ?? null : null;
      focusSheetTarget(pendingTarget, true);
      return;
    }
    // Re-rendering the sheet replaces its buttons; put keyboard focus back on the equivalent control.
    // Tabs, selects and disclosures carry a stable data-focus-key; older controls keep their control/action/setting lookup.
    const wantedKey = pendingFocusKey ?? focusRef?.key ?? null;
    pendingFocusKey = null;
    let target: HTMLElement | null = null;
    if (wantedKey) target = Array.from(sheet.querySelectorAll<HTMLElement>('[data-focus-key]')).find((node) => node.dataset.focusKey === wantedKey) ?? null;
    if (!target && focusRef?.control && focusRef.value !== null) target = sheet.querySelector<HTMLElement>(`.pb-chips[data-control="${focusRef.control}"] button[data-value="${focusRef.value}"]`);
    else if (!target && focusRef?.action) target = sheet.querySelector<HTMLElement>(`[data-action="${focusRef.action}"]`);
    else if (!target && focusRef?.setting) target = sheet.querySelector<HTMLElement>(`[data-setting="${focusRef.setting}"]`);
    focusSheetTarget(target, false);
    if (target) { const pg = target.closest<HTMLElement>('.pb-page'); const pagerEl = pg?.parentElement; if (pg && pagerEl) pagerEl.scrollLeft = pg.offsetLeft; }
  }

  // ── Pages instead of scrolling (V01): a panel taller than its sheet becomes a carousel. The header (title, tabs) stays
  // put; the body is dealt into pages that slide sideways (swipe, wheel, arrows, dots) with a little parallax.
  const PAGED_SHEETS = false;
  const pageMemory = new Map<string, number>();
  const pageKey = (): string => `${panel ?? ''}:${collectionTab}`;
  function paginateSheet(): void {
    sheet.classList.remove('is-paged');
    sheet.style.height = '';
    if (sheet.scrollHeight <= sheet.clientHeight + 2) return;
    const full = sheet.clientHeight;
    const kids = Array.from(sheet.children) as HTMLElement[];
    const tabsAt = kids.findIndex((k) => k.getAttribute('role') === 'tablist' || k.querySelector(':scope > [role="tablist"]'));
    const lastHeadAt = Math.max(tabsAt, kids.findIndex((k) => k.id === 'pb-sheet-title'));
    // anything before the first real body element is the header; the rest is dealt into pages
    let headEnd = lastHeadAt + 1;
    while (headEnd < kids.length && (kids[headEnd]!.classList.contains('pb-inline-toast') || kids[headEnd]!.classList.contains('pb-trial-banner'))) headEnd++;
    const head = kids.slice(0, headEnd);
    let body = kids.slice(headEnd);
    const wrapper = body.length === 1 && body[0]!.classList.contains('pb-tabpanel') ? body[0]! : null;
    const units: HTMLElement[] = wrapper ? (Array.from(wrapper.children) as HTMLElement[]) : body;
    if (!units.length) return;
    const cs = getComputedStyle(sheet);
    const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    const headH = head.reduce((n, h) => { const m = getComputedStyle(h); return n + h.getBoundingClientRect().height + parseFloat(m.marginTop) + parseFloat(m.marginBottom); }, 0);
    const DOTS = 34;
    const room = Math.max(80, full - pad - headH - DOTS);
    const heightOf = (u: HTMLElement): number => { const m = getComputedStyle(u); return u.getBoundingClientRect().height + parseFloat(m.marginTop) + parseFloat(m.marginBottom); };
    const pages: HTMLElement[][] = [[]];
    let used = 0;
    for (const u of units) {
      const h = heightOf(u);
      const cur = pages[pages.length - 1]!;
      if (cur.length && used + h > room) { pages.push([]); used = 0; }
      pages[pages.length - 1]!.push(u);
      used += h;
    }
    if (pages.length < 2 && !pages[0]!.some((u) => heightOf(u) > room)) return; // it fits after all
    const pager = el('div', 'pb-pager');
    pager.setAttribute('role', 'group');
    pager.setAttribute('aria-roledescription', t('ui.common.pager.role.carousel'));
    pager.style.height = `${room}px`;
    const pageEls = pages.map((group, i) => {
      const pg = el('div', 'pb-page');
      pg.setAttribute('role', 'group');
      pg.setAttribute('aria-roledescription', t('ui.common.pager.role.page'));
      pg.setAttribute('aria-label', t('ui.common.pager.page', { page: i + 1, total: pages.length }));
      const inner = el('div', 'pb-page-in');
      for (const u of group) inner.appendChild(u);
      pg.appendChild(inner);
      pager.appendChild(pg);
      return pg;
    });
    if (wrapper) wrapper.remove();
    sheet.appendChild(pager);
    const nav = el('div', 'pb-pagenav');
    const prev = el('button', 'pb-pagearrow'); prev.type = 'button'; prev.textContent = '‹'; prev.setAttribute('aria-label', t('ui.common.pager.previous'));
    const next = el('button', 'pb-pagearrow'); next.type = 'button'; next.textContent = '›'; next.setAttribute('aria-label', t('ui.common.pager.next'));
    const dots = el('div', 'pb-dots');
    const dotEls = pageEls.map((_, i) => { const d = el('button', 'pb-dot'); d.type = 'button'; d.setAttribute('aria-label', t('ui.common.pager.page', { page: i + 1, total: pageEls.length })); d.addEventListener('click', () => go(i)); dots.appendChild(d); return d; });
    nav.append(prev, dots, next);
    sheet.appendChild(nav);
    sheet.classList.add('is-paged');
    sheet.style.height = `${full}px`;
    let at = Math.min(pageMemory.get(pageKey()) ?? 0, pageEls.length - 1);
    const width = (): number => pager.clientWidth || 1;
    function go(i: number, smooth = true): void {
      at = Math.max(0, Math.min(pageEls.length - 1, i));
      pageMemory.set(pageKey(), at);
      pager.scrollTo({ left: at * width(), behavior: smooth && !REDUCED() ? 'smooth' : 'auto' });
      paint();
    }
    function paint(): void {
      dotEls.forEach((d, i) => { if (i === at) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); });
      prev.disabled = at === 0; next.disabled = at === pageEls.length - 1;
    }
    prev.addEventListener('click', () => go(at - 1));
    next.addEventListener('click', () => go(at + 1));
    // parallax: the page content drifts a little against the slide, and fades toward the edges
    const parallax = (): void => {
      const w = width();
      pageEls.forEach((pg, i) => {
        const off = (i * w - pager.scrollLeft) / w; // -1..1 around the visible page
        const inner = pg.firstElementChild as HTMLElement;
        if (REDUCED() || Math.abs(off) > 1.2) { inner.style.transform = ''; inner.style.opacity = ''; return; }
        inner.style.transform = `translateX(${(off * -22).toFixed(1)}px)`;
        inner.style.opacity = String(1 - Math.min(1, Math.abs(off)) * 0.55);
      });
      const nearest = Math.round(pager.scrollLeft / w);
      if (nearest !== at && nearest >= 0 && nearest < pageEls.length) { at = nearest; pageMemory.set(pageKey(), at); paint(); }
    };
    pager.addEventListener('scroll', parallax, { passive: true });
    // wheel over the sheet turns pages (and never zooms the world behind it)
    let wheelLock = 0;
    pager.addEventListener('wheel', (ev) => {
      const page = pageEls[at]!;
      const canScroll = page.scrollHeight > page.clientHeight + 2;
      const down = ev.deltaY > 0 || ev.deltaX > 0;
      if (canScroll && ((down && page.scrollTop + page.clientHeight < page.scrollHeight - 1) || (!down && page.scrollTop > 0))) return;
      ev.preventDefault();
      const now = performance.now();
      if (now < wheelLock || Math.abs(ev.deltaY) + Math.abs(ev.deltaX) < 8) return;
      wheelLock = now + 380;
      go(at + (down ? 1 : -1));
    }, { passive: false });
    // mouse drag (touch swipes natively through scroll-snap)
    let dragX: number | null = null, dragStart = 0, dragged = false;
    pager.addEventListener('pointerdown', (ev) => { if (ev.pointerType !== 'mouse' || (ev.target as HTMLElement).closest('button, a, input, summary, select')) return; dragX = ev.clientX; dragStart = pager.scrollLeft; dragged = false; });
    window.addEventListener('pointermove', (ev) => { if (dragX === null) return; const dx = ev.clientX - dragX; if (Math.abs(dx) > 6) dragged = true; if (dragged) { pager.style.scrollSnapType = 'none'; pager.scrollLeft = dragStart - dx; } });
    window.addEventListener('pointerup', (ev) => { if (dragX === null) return; const dx = ev.clientX - dragX; dragX = null; pager.style.scrollSnapType = ''; if (dragged) go(Math.abs(dx) > width() * 0.18 ? at + (dx < 0 ? 1 : -1) : at); });
    // keyboard: a focused control on another page brings its page into view
    pager.addEventListener('focusin', (ev) => { const i = pageEls.findIndex((pg) => pg.contains(ev.target as Node)); if (i >= 0 && i !== at) go(i, false); });
    pager.addEventListener('keydown', (ev) => { if (ev.altKey && ev.key === 'ArrowRight') { ev.preventDefault(); go(at + 1); } else if (ev.altKey && ev.key === 'ArrowLeft') { ev.preventDefault(); go(at - 1); } });
    go(at, false);
    parallax();
  }

  /** Compact / standard / expanded layouts follow the window (V02 responsive tiers). */
  function applyLayoutTier(): void {
    document.body.dataset.pbLayout = layoutTier(window.innerWidth, window.innerHeight);
    syncViewInset();
  }
  /** Max layout: the side panel covers the right of the window, so the world's view centre slides into the free area. */
  function syncViewInset(): void {
    const wc = (world as unknown as { worldCamera?: { setViewInsetRight?(px: number): void } }).worldCamera;
    if (!wc?.setViewInsetRight) return;
    if (document.body.dataset.pbLayout !== 'max' || !panel || sheet.style.display === 'none') { wc.setViewInsetRight(0); return; }
    const r = sheet.getBoundingClientRect();
    wc.setViewInsetRight(r.width > 0 ? window.innerWidth - r.left : 0);
  }
  applyLayoutTier();
  // the layout follows the window
  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => { applyLayoutTier(); pageMemory.clear(); if (panel) renderSheet(); }, 120);
  });

  function togglePanel(id: PanelId): void {
    // While a confirmed import is being written, keep the confirmation (and its busy state) on screen; dock/close/Escape wait a moment.
    if (aboutApplying) return;
    // Leaving Settings releases any picked-but-unconfirmed backup token, and old About notices do not linger on the next visit.
    if (aboutImport) cancelPendingImport();
    if (panel === 'settings') aboutImportNotice = null;
    resetArmed = false;
    pageMemory.clear();
    if (inlineToast) { inlineToast = null; clearTimeout(toastTimer); }
    if (panel === id) {
      panel = null;
      landDialog = null;
      sheet.style.display = 'none';
      if (id === 'collection') for (const c of api.view().creatures.filter((c2) => c2.isNew)) api.ackNew(c.id);
      refreshDock(api.view());
      refreshCard(api.view());
      dockButtons.get(id)?.focus({ preventScroll: true });
      return;
    }
    if (placing) stopPlacement();
    panel = id;
    landDialog = null;
    // Each panel opens on its primary, calmest view; in-panel tabs remember nothing stale from a previous visit.
    if (id === 'settings') { settingsTab = 'graphics'; resetArmed = false; }
    if (id === 'habitat') habitatTab = 'tiles';
    if (id === 'wishes') lastWish = null;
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
    landDialog = null;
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
    hint.append(t('ui.hud.placement.hint', { name: placing.label }));
    hint.append(' ');
    const x = el('button');
    x.textContent = t('ui.common.cancel');
    x.addEventListener('click', stopPlacement);
    const list = el('button');
    list.textContent = t('ui.hud.placement.listSpots');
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

  /** Journal milestones raised by the placement being committed, folded into its one message instead of being overwritten. */
  let placementNotes: string[] = [];

  function commitPlacement(cell: { col: number; row: number }): void {
    if (!placing) return;
    const { id, label } = placing;
    placementNotes = [];
    const result = api.placeTile(id, cell.col, cell.row);
    if (result.ok) {
      tone(190, 0, 0.09, 'sine', 0.06);
      const after = api.view().capacity;
      showToast(() => {
        const base = t('ui.hud.toast.tileSettled', { name: label, placed: after.occupiedLandSlots, max: after.maxActiveMonsters });
        return [base, ...placementNotes].join(' ');
      });
      stopPlacement();
      if (panel) renderSheet();
    } else showToast(() => resultText(result));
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
      m.setAttribute('aria-label', t('ui.common.placeAt', { column: cell.col + 1, row: cell.row + 1 }));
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
      input.setAttribute('aria-label', t('ui.onboarding.meet.nameAria'));
      const btn = el('button', 'pb-primary');
      btn.textContent = t('ui.onboarding.meet.nameCta');
      const commit = () => {
        if (!named) return;
        api.rename(named.id, input.value);
        emoteSeed++;
        showToast(() => namedGreeting(input.value, emoteSeed), 5);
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
        else if (def.id === 'spend') togglePanel(def.target === 'wishes' ? 'wishes' : 'shop');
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
  let cancelRevealMotion = (): void => {};
  let closeReveal = (): void => {};
  function showReveal(e: Extract<PlayerEvent, { type: 'hatched' }>): void {
    lastHatched = e.creature;
    activeReveal = () => showReveal(e);
    cancelRevealMotion();
    let revealCardShown = false;
    card.style.display = 'none'; // the reveal owns the moment; the onboarding card waits its turn
    reveal.textContent = '';
    reveal.style.display = '';
    // Announce progress without exposing the decorative egg or shards as content. Focus enters the named dialog when the creature appears.
    reveal.setAttribute('role', 'dialog');
    reveal.setAttribute('aria-modal', 'true');
    reveal.setAttribute('aria-busy', 'true');
    reveal.setAttribute('aria-label', t('ui.reveal.hatch.aria'));
    reveal.removeAttribute('aria-labelledby');
    reveal.removeAttribute('aria-describedby');
    const legacyDef = content.creature.variants[e.creature.variant];
    const nativeFamily = (content.families.families as Record<string, { variants?: Record<string, { label?: string }> }>)[e.creature.species];
    const nativeLabel = nativeFamily?.variants?.[e.creature.variant]?.label;
    const rawLabel = nativeLabel ?? legacyDef?.label ?? '';
    // Never put an internal art code such as CIN-006 on the player's hatch card.
    const localizedVariant = variantLabelFor(e.creature.species, e.creature.variant, '');
    const friendlyLabel = localizedVariant || (rawLabel && rawLabel !== e.creature.variant && !/^[A-Z]{3}-\d+$/.test(rawLabel) ? rawLabel : t('ui.reveal.hatch.newLook'));
    const beat = hatchCard(e.creature, friendlyLabel, e.rarityRank, e.firstOfKind);
    const rc = content.palette.colors[`rarity_${beat.rarity}`]?.hex ?? '#f0a24e';
    reveal.style.setProperty('--pb-r', rc);

    const beatTimers: number[] = [];
    cancelRevealMotion = () => { for (const timer of beatTimers) clearTimeout(timer); };
    const finish = () => {
      if (revealCardShown) return;
      revealCardShown = true;
      cancelRevealMotion();
      reveal.querySelector('.pb-reveal-skip')?.remove();
      const eggStill = reveal.querySelector('.pb-egg');
      eggStill?.remove();
      const shards = reveal.querySelector('.pb-shards');
      shards?.remove();
      if (!reveal.querySelector('.pb-rays')) reveal.prepend(el('div', 'pb-rays'));
      const hatch = el('div', `pb-hatchcard pb-moment${beat.flourish ? ' flourish' : ''}`);
      hatch.appendChild(el('div', 'pb-glow'));
      if (beat.firstOfKind) { const ribbon = el('span', 'pb-ribbon'); ribbon.textContent = t('ui.reveal.hatch.newFriend'); hatch.appendChild(ribbon); }
      const chip = el('span', 'pb-chip');
      chip.textContent = rarityLabel(beat.rarity);
      chip.style.setProperty('--pb-r', rc);
      const name = el('h4');
      name.id = 'pb-hatch-name';
      name.textContent = beat.creatureName;
      const sub = el('small');
      sub.id = 'pb-hatch-detail';
      sub.textContent = t('ui.reveal.hatch.detail', { variant: beat.variantLabel, first: beat.firstOfKind ? 'yes' : 'no' });
      const em = el('em');
      emoteSeed++;
      em.textContent = emoteLine(emoteSeed);
      const btn = el('button', 'pb-primary');
      btn.textContent = t('ui.reveal.hatch.hello');
      btn.addEventListener('click', closeReveal);
      const label = el('div', 'pb-moment-label');
      label.append(chip, name, sub, em);
      hatch.append(portrait(e.creature.species, e.creature.variant, 'lg', e.creature.skinId), label);
      if (e.creature.active === false) {
        // No free awake spot: the friend is kept safely in the collection and wakes the moment there is room.
        const rest = el('small', 'pb-muted-note');
        rest.textContent = t('ui.reveal.hatch.resting', { name: beat.creatureName });
        hatch.appendChild(rest);
      }
      hatch.appendChild(btn);
      if (beat.flourish) hatch.appendChild(sparkleLayer(10, 'hatch')); // rare / first-look celebration: soft CSS shapes only
      reveal.appendChild(hatch);
      reveal.removeAttribute('aria-busy');
      reveal.removeAttribute('aria-label');
      reveal.setAttribute('aria-labelledby', name.id);
      reveal.setAttribute('aria-describedby', sub.id);
      btn.focus();
      tone(523, 0); tone(659, 0.1); tone(784, 0.2);
      if (beat.flourish) tone(1046, 0.34, 0.2, 'sine', 0.03);
    };

    const capturedFocus = document.activeElement;
    const opener = capturedFocus instanceof HTMLElement && capturedFocus !== document.body && capturedFocus !== document.documentElement ? capturedFocus : null;
    closeReveal = () => {
      activeReveal = null;
      cancelRevealMotion();
      reveal.style.display = 'none';
      reveal.textContent = '';
      sheet.style.visibility = '';
      for (const attr of ['role', 'aria-modal', 'aria-busy', 'aria-label', 'aria-labelledby', 'aria-describedby']) reveal.removeAttribute(attr);
      refreshCard(api.view()); // the 'meet' card (or nothing) takes over
      // Return keyboard users to their opener when it still exists, otherwise to the next onboarding action or the dock. Never leave focus on a removed dialog button.
      const next = opener?.isConnected && opener.getClientRects().length ? opener : card.style.display !== 'none' ? card.querySelector<HTMLElement>('button:not(:disabled)') : null;
      (next ?? root.querySelector<HTMLElement>('.pb-dock button:not(:disabled)'))?.focus();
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
    const skip = el('button', 'pb-reveal-skip');
    skip.type = 'button';
    skip.textContent = t('ui.common.skip');
    skip.setAttribute('aria-label', t('ui.reveal.hatch.skipAria'));
    skip.addEventListener('click', finish);
    reveal.append(egg, shardLayer, skip);
    tone(330, 0, 0.05, 'triangle', 0.03);
    // directed, not a flat tween (technique V26): three wobbles each bigger, a crack that lets the light out,
    // a held breath, a stretching pop with the shell flying on arcs, then the look at the friend
    beatTimers.push(window.setTimeout(() => { egg.classList.add('crack'); tone(440, 0, 0.04, 'triangle', 0.025); }, 780));
    beatTimers.push(window.setTimeout(() => { egg.classList.remove('wobble'); egg.classList.add('hold'); }, 1150));
    beatTimers.push(window.setTimeout(() => {
      egg.classList.remove('hold');
      egg.classList.add('burst');
      for (let i = 0; i < 10; i++) {
        const shard = el('span', 'pb-shard');
        const a = (i / 10) * Math.PI * 2 + Math.PI / 10;
        shard.style.setProperty('--pb-dx', `${Math.cos(a) * (58 + (i % 3) * 12)}px`);
        shard.style.setProperty('--pb-dy', `${Math.sin(a) * 58 - 34}px`);
        shard.style.setProperty('--pb-rot', `${(i % 2 ? 1 : -1) * (160 + i * 22)}deg`);
        shardLayer.appendChild(shard);
      }
      tone(392, 0, 0.1, 'triangle', 0.05);
    }, 1450));
    beatTimers.push(window.setTimeout(finish, 1620));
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
  function refreshCompanion(v: PlayerView): void {
    const on = v.settings.presentation === 'companion';
    document.body.dataset.pbPresentation = on ? 'companion' : 'diorama';
    companion.hidden = !on; // always reachable: it holds the "Full garden" exit while the camera is free
    if (!on) return;
    // Follow the first friend who is awake and earning — the same one the world camera frames close.
    const c = v.creatures.find((x) => x.active && x.earning) ?? v.creatures.find((x) => x.active) ?? v.creatures[0];
    compKicker.textContent = t('ui.hud.companion.kicker');
    compBack.textContent = t('ui.hud.companion.fullGarden');
    compBack.setAttribute('aria-label', t('ui.hud.companion.fullGardenAria'));
    compName.textContent = c ? c.name : t('ui.hud.companion.quietGarden');
    const journalBond = c?.bond ? v.journal?.bonds.find((b) => b.creatureId === c.id) : undefined;
    const bond = c?.bond ? (journalBond ? bondLevel(journalBond) : bondLevel(c.bond as { levelId?: string; levelLabel?: string; levelKey?: string })) : 'none';
    compLine.textContent = c
      ? t('ui.hud.companion.line', { rarity: rarityLabel(c.rarity), bond, earning: c.earning ? 'yes' : 'no', rate: fmtRate(c.ratePerMinute) })
      : t('ui.hud.companion.emptyLine');
    compDew.textContent = t('ui.hud.companion.dew', { amount: fmtPoints(v.points) });
  }
  /**
   * Language switch: re-derive every visible label/tooltip/aria label, the onboarding card, an open reveal, any
   * in-flight toast and the current sheet in the new locale. The world, renderer, camera, save and API state are untouched.
   */
  function refreshLocaleCopy(): void {
    const v = api.view();
    pill.setAttribute('aria-label', t('ui.hud.dewPill.aria'));
    resStardust.setAttribute('aria-label', t('resource.stardust.name'));
    resTickets.setAttribute('aria-label', t('resource.ticket.plural'));
    dock.setAttribute('aria-label', t('ui.nav.dock.aria'));
    camBar.setAttribute('aria-label', t('ui.hud.camera.aria'));
    refreshWinBtn();
    refreshCamBar();
    if (placing) {
      const tile = v.inventory.find((item) => item.id === placing!.id);
      if (tile) placing.label = ownedTileLabel(tile);
      renderHint();
      rebuildMarkers();
    }
    // A toast still on screen is shown again in the new language (its text thunk reads the active locale).
    if (liveToast) {
      if (liveToast.mode === 'inline' && panel) inlineToast = { text: resolveText(liveToast.text), onDismiss: liveToast.onDismiss };
      else if (liveToast.mode === 'floating') showToast(liveToast.text, liveToast.seconds, liveToast.onDismiss);
    }
    refreshCompanion(v);
    refreshPill(v);
    refreshDock(v);
    refreshCard(v);
    if (panel) renderSheet();
    if (reveal.style.display !== 'none' && activeReveal) activeReveal();
  }
  function refreshAll(): void {
    const v = api.view();
    soundOn = v.settings.sound;
    refreshCompanion(v);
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
    refreshCompanion(v); // in Companion the pill is hidden, so the name card carries the live dew counter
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
        { const pv = api.view(); refreshPill(pv); refreshCompanion(pv); }
        break;
      case 'egg-bought':
      case 'gacha-result':
        refreshAll();
        break;
      case 'egg-ready': {
        const v = api.view();
        refreshDock(v);
        refreshPill(v);
        tone(880, 0, 0.25, 'sine', 0.04);
        tone(1174, 0.14, 0.25, 'sine', 0.035);
        showToast(() => t('ui.hud.toast.eggReady'));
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
        if (e.source === 'capsule') {
          const kind = e.item.kind === 'skin' ? 'style' : 'habitat';
          // The reveal text/art is rebuilt from the reward identity on every read, so a language switch never leaves stale copy.
          const showCapsuleReward = (): void => {
            const exchangeDew = content.collection.exchangeDew[e.item.rarity] ?? 0;
            const detail = !e.duplicate
              ? t('ui.shop.capsuleReward.added')
              : kind === 'style'
                ? t('ui.shop.capsuleReward.styleDuplicate', { amount: formatResource(exchangeDew, 'dew', { compact: true }) })
                : t('ui.shop.capsuleReward.spareKept');
            const capsuleLabel = messageText(`capsule.${kind}.name`, content.collection.capsules[kind].label);
            const identity: RewardArtIdentity = { rewardKind: e.item.kind === 'skin' ? 'skin' : e.item.kind === 'tile' ? 'tile' : 'decor', rewardDefId: e.item.definition, rewardId: e.item.id, label: e.item.label };
            showWishReveal(kind, capsuleLabel, ownedLabel(e.item), e.item.rarity, detail, rewardArt(identity, kind, 'lg', e.item.label));
          };
          activeReveal = showCapsuleReward;
          showCapsuleReward();
        } else {
          const item = e.item;
          showToast(() => (e.duplicate
            ? t('ui.hud.toast.rewardDuplicate', { name: ownedLabel(item), rarity: rarityLabel(item.rarity) })
            : t('ui.hud.toast.reward', { name: ownedLabel(item), rarity: rarityLabel(item.rarity) })));
        }
        refreshAll();
        break;
      case 'garden-event': {
        tone(700, 0); tone(880, 0.12); tone(1040, 0.24);
        const label = eventName('event', e.id, e.label);
        const text = localizedMessage((e as { message?: LocalizedMessageRef }).message, e.text);
        const dew = e.dew;
        showToast(() => (dew > 0 ? t('ui.hud.toast.gardenEventDew', { label, text, dew }) : t('ui.hud.toast.gardenEvent', { label, text })), 6);
        refreshAll();
        break;
      }
      case 'celebration': {
        tone(660, 0); tone(880, 0.1); tone(990, 0.2); tone(1320, 0.34, 0.2, 'sine', 0.03);
        const label = eventName('celebration', e.id, e.label);
        const text = localizedMessage((e as { message?: LocalizedMessageRef }).message, e.text);
        showToast(() => t('ui.hud.toast.celebration', { label, text }), 7);
        refreshAll();
        break;
      }
      case 'journal': {
        tone(520, 0); tone(780, 0.1);
        const messageRef = (e as { message?: LocalizedMessageRef }).message;
        const entryText = (): string => localizedMessage(messageRef, e.text);
        if (placing) placementNotes.push(e.kind === 'achievement' ? t('ui.hud.toast.milestone', { text: entryText() }) : entryText());
        else showToast(() => (e.kind === 'achievement' ? t('ui.hud.toast.milestone', { text: entryText() }) : entryText()), e.kind === 'blueprint' ? 7 : 4);
        refreshAll();
        break;
      }
      case 'bought':
      case 'tile-placed':
      case 'tile-replaced':
      case 'tile-removed':
      case 'land-expanded':
      case 'capacity-rested':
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
    if (e.key === 'Tab' && reveal.querySelector('.pb-wishcard, .pb-wish-fx')) {
      e.preventDefault();
      reveal.querySelector<HTMLElement>('button')?.focus();
      return;
    }
    if (e.key !== 'Escape') return;
    if (reveal.style.display !== 'none') {
      closeReveal();
      return;
    }
    if (aboutImport) {
      // Escape cancels the inline import confirmation (and releases its token) before it can close the whole sheet.
      // While the shell is applying the backup, Escape is a quiet no-op so it never races the write.
      e.preventDefault();
      if (!aboutApplying) cancelPendingImport(true);
      return;
    }
    if (placing) {
      stopPlacement();
      if (panel) renderSheet();
      return;
    }
    if (landDialog && panel) {
      landDialog = null;
      renderSheet();
      return;
    }
    if (panel) togglePanel(panel);
  });

  // tray / global shortcut → open the collection
  desktop?.onUiOpen?.(({ panel: p }) => {
    if (p === 'collection' && panel !== 'collection') togglePanel('collection');
  });
  // About & Updates: live updater status (progress, results) and tray/menu commands routed to the player UI.
  desktop?.onUpdateStatus?.((status) => receiveUpdateStatus(status));
  desktop?.onUiCommand?.((payload) => {
    const command = typeof payload === 'string' ? payload : payload && typeof payload === 'object' ? (payload as { command?: unknown }).command : null;
    if (command === 'check-updates') openAboutFromShell(true);
    else if (command === 'open-settings') openAboutFromShell(false);
  });
  desktop?.onSettings?.(() => {
    if (panel === 'settings') renderSheet();
  });
  void desktop?.getWindowPreset?.().then((st) => { if (st) onPresetState(st, true); }).catch(() => {});
  desktop?.onWindowPreset?.((st) => onPresetState(st, true));
  // Shared PerformanceRuntime changes (manual controls, preset clicks, Adaptive Graphics) refresh the open sheet.
  playerPerf()?.subscribe(() => {
    if (panel === 'settings') renderSheet();
  });

  // open the incubator from the pill (onboarding "tap to hatch" path)
  pill.addEventListener('click', () => togglePanel('eggs'));

  // Language changes (Settings tab, or the tray/shell later) re-render copy in place — never the world or save.
  subscribeLocale(() => refreshLocaleCopy());

  refreshAll();
  return {
    toast: (text, seconds = 4) => showToast(text, seconds),
    refresh: refreshAll,
  };
}
