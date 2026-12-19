/**
 * Desktop living-world page (Bible 09). Runs in the Electron corner window (pb://app/desktop.html) and
 * also in a normal browser (http://localhost:5173/desktop.html) for development and review.
 * Same PocketWorld as the Studio; this file only adds the desktop policy: frame limiting, adaptive
 * quality, smart click-through hit testing, gentle input, the dewdrop HUD and live content reload.
 */
import { fetchContent, fetchWorldContent, SECTION_KEYS } from '../core/content.ts';
import type { Content, SectionKey } from '../core/schema.ts';
import type { SaveState } from '../core/economy.ts';
import { clamp } from '../core/rng.ts';
import { variantRarity } from '../core/families.ts';
import { PocketWorld, type Framing } from '../world/world.ts';
import type { CreatureAgent } from '../world/agent.ts';
import { initPhysics } from '../world/characterPhysics.ts';
import { preloadPropModels } from '../render/propModels.ts';
import { applyTrialIncome, buildTrialGachaConfig, buildTrialEvents, buildTrialJournal, buildTrialPersonalities, buildTrialCelebrations, buildTrialProgression, legacyAcquisitionRetired, loadTrialProfile } from '../core/trialProfile.ts';
import { mountPlayerUi, playerApiFor } from './player/index.ts';
import { t as tr, setLocale, getLocale, getLocaleDefinition, resolveInitialLocale, subscribeLocale, formatNumber } from '../i18n/index.ts';
import './player/localization.css';
import { planHiddenReconcile } from '../core/runtimePolicy.ts';
import { PerformanceRuntime } from '../world/performanceRuntime.ts';
import {
  migratePerformanceSettings, type GraphicsQuality, type PerformanceDefs, type PerformancePresetId, type PerformanceSettings,
} from '../core/performanceSettings.ts';
import { parseCameraState } from '../core/worldCameraMath.ts';
import type { WorldViewProfile } from '../core/worldCameraMath.ts';

type Phase = 'active' | 'unfocused' | 'hidden' | 'minimized' | 'legacy-ambient' | 'legacy-eco';
type WeatherScenario = 'clear' | 'rain' | 'autumn' | 'snow';
interface Channel { requested: string; active: 'working' | 'approved'; fallback: boolean }
interface Settings { framing?: Framing; zoom?: number; cameraRev?: number; cameraState?: unknown; quality?: string; frameCap?: string | number; performance?: Partial<PerformanceSettings>; backdrop?: string; clock?: 'accelerated' | 'local'; scene?: string; [k: string]: unknown }
interface SaveRecoveryInfo {
  status: 'none' | 'ok' | 'missing' | 'recovered-from-backup' | 'unreadable' | 'io-error' | 'newer-schema' | 'migration-failed' | string;
  quarantined?: string | null;
  backupStatus?: string;
  error?: string;
  backupFile?: string | null;
  foundVersion?: number;
  supportedVersion?: number;
  migrated?: { fromVersion: number; toVersion: number; steps?: string[]; backupFile?: string | null };
}
interface Init { trial?: string; settings: Settings; save: SaveState | null; saveRecovery?: SaveRecoveryInfo; channel: Channel; selftest: number; platform: string; version: string }
interface DesktopApi {
  init(): Promise<Init>;
  setHit(hit: boolean): void;
  moveBy(dx: number, dy: number): void;
  resizeBy(factor: number): void;
  saveSettings(patch: Settings): void;
  writeSave(state: SaveState): void;
  writeSaveSync?(state: SaveState): { ok: boolean; error?: string };
  rejectSave?(): Promise<{ status: string; quarantined?: string | null; error?: string }>;
  snapshotSave?(tag: string): { ok: boolean; name?: string; reason?: string };
  onSaveStatus?(cb: (s: { ok: boolean; error?: string }) => void): () => void;
  reportStats(stats: Record<string, unknown>): void;
  reportApplied(d: { changed: string[]; ms: number }): void;
  openMenu(): void;
  onContentChanged(cb: (d: { files: string[]; channel: Channel }) => void): () => void;
  onSettings(cb: (s: Settings) => void): () => void;
  onWindowHidden?(cb: (hidden: boolean) => void): () => void;
  onWindowActivity?(cb: (a: { hidden: boolean; focused: boolean }) => void): () => void;
  onFlushRequest?(cb: (request: { id: string; reason?: string }) => void): () => void;
  ackFlush?(id: string, result: { ok: boolean; error?: string; skipped?: boolean }): void;
  onSelftest(cb: (d: { tier: string; phase: string; weather?: WeatherScenario; framing?: Framing; hour?: number; yaw?: number; view?: string; focus?: string; fpsCap?: string; cameraTour?: boolean; performance?: Partial<PerformanceSettings> & { persist?: boolean; reset?: boolean }; [k: string]: unknown }) => void): () => void;
}

const api = (window as unknown as { pbDesktop?: DesktopApi }).pbDesktop;
window.addEventListener('error', (ev) => {
  const err = (ev as ErrorEvent).error as Error | undefined;
  console.error('[page-error]', (ev as ErrorEvent).message, err?.stack ?? '');
});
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
/** Browser fallback only: a `?trial=gacha` page keeps its own save slot so trial dew/slots/Stardust never touch a normal browser-preview save. */
const SAVE_KEY = params.get('trial') === 'gacha' ? 'pb.desktop.save.trial' : 'pb.desktop.save';
const init: Init = api
  ? await api.init()
  : {
      settings: local<Settings>('pb.desktop.settings', {}),
      save: local<SaveState | null>(SAVE_KEY, null),
      channel: { requested: params.get('channel') ?? 'working', active: params.get('channel') === 'approved' ? 'approved' : 'working', fallback: false },
      selftest: 0,
      platform: 'web',
      version: 'dev',
    };
let settings: Settings = init.settings ?? {};
// First launch: saved shell preference → system language (Thai systems get Thai, everything else
// falls back to English). This happens before any copy is painted; the world is built once below.
const initialLocale = resolveInitialLocale(settings.language, typeof navigator !== 'undefined' ? navigator.languages : undefined);
setLocale(initialLocale);
document.documentElement.lang = initialLocale;
document.documentElement.dir = getLocaleDefinition(initialLocale).direction;
if (settings.language !== initialLocale) saveSettings({ language: initialLocale });
let channel = init.channel;
const contentBase = () => (location.protocol === 'pb:' ? 'pb://app/content/' : channel.active === 'approved' ? '/approved/' : '/content/');

const activeSceneId = () => params.get('scene') ?? (typeof settings.scene === 'string' ? settings.scene : undefined);
/** `?world=lab` (or `--world=lab` in the packaged shell) loads the four-habitat, 36-tile connected stress world. */
const worldMode = params.get('world') === 'lab' || params.get('world') === '4' || params.get('world') === 'stress';
const first = worldMode ? await fetchWorldContent(contentBase()) : await fetchContent(contentBase(), undefined, activeSceneId());
if (!first.content) {
  $badge.textContent = tr('shell.host.content_invalid_initial', { details: first.issues.map((i) => `${i.section}: ${i.message}`).join(' · ') });
  $badge.classList.add('show', 'error');
  throw new Error('content invalid');
}
// Isolated trial profile (candidate economy + gacha machines). Never the shipping default: it needs --trial=gacha / ?trial=gacha.
const trialProfile = (params.get('trial') ?? init.trial) === 'gacha' ? loadTrialProfile() : null;
const asTrial = (c: Content): Content => (trialProfile ? applyTrialIncome(c, trialProfile) : c);
let content: Content = asTrial(first.content);
let lastRaw = first.raw;
const worldComposition = 'composition' in first ? first.composition ?? null : null;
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
const world = new PocketWorld({ canvas, content, mode: 'desktop', transparent: true, tier: 'medium', save: init.save ?? undefined, devCreatureRoster: devRoster, ...(trialProfile ? { gacha: buildTrialGachaConfig(content, trialProfile), progression: buildTrialProgression(trialProfile), journal: buildTrialJournal(trialProfile), events: buildTrialEvents(trialProfile), personalities: buildTrialPersonalities(trialProfile), celebrations: buildTrialCelebrations(trialProfile), retireLegacy: legacyAcquisitionRetired(trialProfile) } : {}) });
if (devRoster) console.info(`[pb] development roster: ${devRoster.length} families (${params.get('stress') === '12' ? '12-creature stress' : 'seven-family'})`);
if (params.get('treeDisplay') === 'light') void world.setLighterTreeDisplay(true); // candidate, reversible (ADR 0048)
(window as unknown as Record<string, unknown>).pb = { world, worldMode, worldComposition, trial: trialProfile ? trialProfile.id : null, runtime: { power: null as unknown, adaptive: null as unknown } };

// ── user-controlled graphics, frame rate & desktop power (ADR 0040) ─────────────────────────────────────────────
// One persisted PerformanceSettings object lives in the shell's settings.json (`performance`). A player who only has
// the old quality/frameCap preferences is migrated once; the legacy fields stay in the save for back-compat but no
// longer drive rendering. PerformanceRuntime is the shared policy engine also used by the Studio World Lab.
const perfDefs = content.desktop.performance as unknown as PerformanceDefs;
const storedPerformance = settings.performance;
const initialPerformance = migratePerformanceSettings(storedPerformance, {
  playerQuality: world.ledger.state.settings?.quality,
  shellQuality: settings.quality,
  frameCap: settings.frameCap,
}, perfDefs);
const perf = new PerformanceRuntime(world, content, initialPerformance, { hiddenSimHz: content.desktop.power.hiddenSimHz });
world.gpu.enable(true); // GPU timer queries power diagnostics/Adaptive Graphics wherever the driver supports them
if (!storedPerformance) saveSettings({ performance: perf.settings });
const performanceBridge = {
  get: () => perf.playerSnapshot(),
  update: (patch: Partial<PerformanceSettings>) => {
    const d = perf.updateSettings(patch);
    saveSettings({ performance: perf.settings });
    return d;
  },
  reset: () => {
    const d = perf.resetDefaults();
    saveSettings({ performance: perf.settings });
    return d;
  },
  /** Selftest harness hook: discard warm-up statistics and restart the adaptive window at a clean boundary. */
  restartMeasurement: () => { perf.restartMeasurement(performance.now()); return true; },
  subscribe: (cb: (d: unknown) => void) => perf.subscribe((d) => cb(d)),
};
(window as unknown as { pb: { performance?: typeof performanceBridge } }).pb.performance = performanceBridge;

// Save recovery: restore quietly when the shell found a verified backup; hold every write behind an explicit
// gate when the shell reports an I/O error, a damaged primary, or the renderer rejects a primary. A fresh start
// is offered only after the shell confirms a byte-verified quarantine copy exists.
let saveRecovery: SaveRecoveryInfo = { ...(init.saveRecovery ?? { status: 'none' }) };
if (world.saveCorrupt && api?.rejectSave) {
  try {
    const rejected = await api.rejectSave();
    if (rejected.status === 'recovered-from-backup') {
      // The shell durably restored the previous good backup over the rejected primary; reboot from it.
      window.location.reload();
      await new Promise<never>(() => {});
    }
    saveRecovery = {
      status: rejected.status === 'io-error' ? 'io-error' : 'unreadable',
      quarantined: rejected.quarantined ?? null,
      error: rejected.error,
    };
  } catch (err) {
    console.warn('[pb] could not check rejected save:', err);
    saveRecovery = { status: 'io-error', quarantined: null, error: 'save recovery check failed' };
  }
} else if (world.saveCorrupt) {
  // Browser / localStorage development fallback only.
  const raw = localStorage.getItem(SAVE_KEY);
  let copied = false;
  if (raw) { try { localStorage.setItem(SAVE_KEY + '.corrupt-' + Date.now(), raw); copied = true; } catch { copied = false; } }
  saveRecovery = { status: 'unreadable', quarantined: copied ? 'browser-local-copy' : null };
}
const newerSchema = saveRecovery.status === 'newer-schema';
const migrationFailed = saveRecovery.status === 'migration-failed';
const recoveryGate = saveRecovery.status === 'unreadable' || saveRecovery.status === 'io-error' || newerSchema || migrationFailed;
// A fresh profile may only be created when the player confirms and a byte-verified quarantine copy exists. Newer-schema
// and failed-migration primaries are never offered a fresh overwrite here: update/retry or return to the old version.
const canStartFresh = saveRecovery.status === 'unreadable' && !!saveRecovery.quarantined;
let saveReady = !recoveryGate && !world.saveCorrupt;

// ───────────────────────────────────────────── settings
let forcedPhase: 'legacy-ambient' | 'legacy-eco' | null = null;
/** Selftest-only target override (legacy fps-cap flags); normal runtime always uses the user policy. */
let forcedTargetFps: number | null = null;
/** Real window activity: updated from Electron focus/blur/hide/minimize signals and browser focus/visibility. */
let windowFocused = typeof document !== 'undefined' ? document.hasFocus() : true;
let cameraBooted = false;
let lastCamRev = -1;
let lastCamSaveAt = 0;

function applySettings(): void {
  const d = content.desktop;
  const backdrop = settings.backdrop ?? 'transparent';
  if (world.backdropKey !== backdrop) world.setBackdrop(backdrop);
  world.clock.mode = settings.clock ?? content.environment.clock.mode;
  world.clock.update(0);
  world.applyLighting();
  updateBadge();
}

/** Camera framing presets are now World Camera focus targets: diorama → habitat view, cozy → closer habitat, creature → follow. */
function cameraForFraming(f: Framing | undefined): void {
  const wc = world.worldCamera;
  if (f === 'creature' && world.agents[0]) wc.focusCreature(world.agents[0].id, true, true);
  else if (f === 'cozy') { wc.reset(true); wc.zoomTo(wc.habitatHeight * 0.68, true); }
  else wc.reset(true);
  world.rig.framing = f ?? 'diorama';
  world.rig.zoom = wc.zoom;
}

/**
 * Restore the saved World Camera state (Bible 16 §4 save/restore) or open at the approved default framing. A saved
 * state from an older camera revision is dropped once; the orthographic revision therefore invalidates perspective
 * framing/zoom values from before this milestone.
 */
function bootCamera(): void {
  const d = content.desktop;
  const mine = settings.cameraRev === d.camera.revision;
  const saved = mine ? parseCameraState(settings.cameraState) : null;
  if (saved) {
    world.worldCamera.restoreState(saved, true);
    world.rig.framing = (mine ? settings.framing : undefined) ?? d.camera.framing;
  } else {
    cameraForFraming((mine ? settings.framing : undefined) ?? d.camera.framing);
    saveSettings({ cameraRev: d.camera.revision, framing: world.rig.framing, zoom: +world.worldCamera.zoom.toFixed(3), cameraState: world.worldCamera.saveState() });
  }
  cameraBooted = true;
  lastCamRev = world.worldCamera.revision;
}

function persistCameraIfChanged(now: number): void {
  if (!cameraBooted) return;
  const wc = world.worldCamera;
  if (wc.revision === lastCamRev || now - lastCamSaveAt < 160) return;
  lastCamRev = wc.revision;
  lastCamSaveAt = now;
  saveSettings({ cameraRev: content.desktop.camera.revision, cameraState: wc.saveState(), zoom: +wc.zoom.toFixed(3) });
  const pb = (window as unknown as { pb?: { runtime?: { camera?: unknown } } }).pb;
  if (pb?.runtime) pb.runtime.camera = wc.probe();
}

function updateBadge(): void {
  // Content-channel / approval status belongs in the tray and Studio, never over the player's world or dock.
  $badge.textContent = '';
  $badge.classList.remove('show', 'dim');
}

function saveSettings(patch: Settings): void {
  settings = { ...settings, ...patch };
  if (api) api.saveSettings(patch);
  else localStorage.setItem('pb.desktop.settings', JSON.stringify(settings));
}

// Language switches are reactive: only copy and <html lang/dir> change. The world, save, camera,
// renderer, audio and simulation are untouched. The shell/tray receive the same preference.
subscribeLocale((locale) => {
  document.documentElement.lang = locale;
  document.documentElement.dir = getLocaleDefinition(locale).direction;
  settings = { ...settings, language: locale };
  saveSettings({ language: locale });
  if (document.getElementById('pb-recovery-gate')) renderRecoveryGate();
});

applySettings();
world.resize(innerWidth, innerHeight);
bootCamera();
// Presentation preset is a property of the same save/world. Restore Companion AFTER bootCamera(): restoring a saved
// diorama camera state clears followId, which would otherwise leave the calm card over a static wide camera.
if (!devRoster && world.player.view().settings.presentation === 'companion') world.setPresentation('companion');
world.prewarm(); // every shader the day and night need, compiled now rather than at the first dusk
addEventListener('resize', () => world.resize(innerWidth, innerHeight));

// ───────────────────────────────────────────── points, save, offline accrual
function rateNow(): number {
  // The same earners the live tick counts: awake friends inside the usable awake-slot cap (no surplus income).
  return world.passiveRatePerMinute();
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
// True only while a committed command is synchronously flushing its buffered events; those events must not rotate a redundant backup.
let committingSyncEvents = false;

/** Synchronous durable save used by the command boundary and offline grant. Returns only after shell acknowledgement. */
function writeStateSync(state: SaveState): { ok: boolean; error?: string } {
  if (!saveReady) return { ok: false, error: 'save recovery gate active' };
  state.surface = world.surface.snapshot();
  if (api) {
    if (!api.writeSaveSync) return { ok: false, error: 'save bridge unavailable' };
    try {
      return api.writeSaveSync(state) ?? { ok: false, error: 'no save acknowledgement' };
    } catch (err) { return { ok: false, error: String(err) }; }
  }
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); return { ok: true }; }
  catch (err) { return { ok: false, error: String(err) }; }
}

// Authoritative world repair (2026-12-19): invalid legacy placements return to tile inventory and excess awake
// monsters are recalled before anyone spawns. Keep a byte-verified copy of the original save first, then persist the
// reconciled state once. Idempotent: a reconciled save changes nothing on the next launch.
{
  const repair = world.player.capacityRepairAtBoot;
  const landRepair = world.player.landRepairAtBoot;
  if ((repair || landRepair) && saveReady) {
    const returnedCount = landRepair?.returnedTileIds.length ?? 0;
    const restedCount = repair?.rested.length ?? 0;
    const tag = restedCount > 0 ? 'capacity-repair' : 'land-repair';
    let backed = false;
    if (api?.snapshotSave) {
      try { const r = api.snapshotSave(tag); backed = r.ok || r.reason === 'missing'; if (!r.ok) console.warn('[pb] world repair backup not made:', r.reason); } catch (err) { console.warn('[pb] world repair backup failed:', err); }
    } else {
      const raw = localStorage.getItem(SAVE_KEY);
      try { if (raw) localStorage.setItem(`${SAVE_KEY}.pre-${tag}-${Date.now()}`, raw); backed = true; } catch { backed = false; }
    }
    // Without a verified copy the repair stays in memory (the shell's rotating backup still holds the previous file).
    if (backed) { const w = writeStateSync(world.ledger.state); if (!w.ok) console.warn('[pb] world repair save failed:', w.error); }
    if (restedCount > 0 && returnedCount > 0) toast(tr('shell.host.toast.world_reconciled', { rested: restedCount, tiles: returnedCount, capacity: repair!.capacity }), 10);
    else if (restedCount > 0) toast(tr('shell.host.toast.capacity_rested', { count: restedCount, capacity: repair!.capacity }), 9);
    else toast(tr('shell.host.toast.land_reconciled', { count: returnedCount }), 9);
    console.info(`[pb] world repair: ${restedCount} friend(s) resting, ${returnedCount} invalid placement(s) returned to inventory, capacity ${repair?.capacity ?? landRepair?.unlockedLandSlots}${backed ? ', original save backed up' : ''}`);
  }
}

function catchUp(): void {
  // Credit every real elapsed gap once (including 30–60 s absences), preserving a future watermark if the OS clock
  // stepped backwards. Only longer returns get the welcome-back report; short ones are credited silently.
  const off = world.ledger.reconcileOffline(Date.now(), rateNow());
  // A backwards system clock never re-opens offline income; tell the player plainly why offline dew is resting.
  if (off.clockRollbackSeconds && off.clockRollbackSeconds >= 2) toast(tr('shell.host.toast.clock_rollback'), 8);
  // Offline dew is value: write balance + advanced watermark synchronously before announcing it. If the write is
  // temporarily unavailable, KEEP the grant in memory and let the existing periodic persist retry it. If the process
  // dies first, disk still has the old watermark, so the next launch regrants instead of forfeiting the welcome-back dew.
  let savePending = false;
  const away = off.minutes > 1 && off.points > 0;
  // Record the honest text memory first so the durable write below carries balance, watermark AND the journal line together.
  if (away) world.player.noteOffline(off.points, Math.round(off.minutes * 60));
  if (off.points > 0 && saveReady) savePending = !writeStateSync(world.ledger.state).ok;
  if (away) {
    toast(savePending ? tr('shell.host.toast.welcome_back_saving', { points: formatNumber(off.points, { maximumFractionDigits: 0 }) }) : tr('shell.host.toast.welcome_back', { points: formatNumber(off.points, { maximumFractionDigits: 0 }) }), 7);
    showHud(8);
  } else if (savePending) toast(tr('shell.host.toast.saving_delayed'), 7);
}
catchUp();
// Commit-before-success boundary: value-bearing player commands block until the shell durably saves state + receipt.
world.player.setCommitHook((state) => {
  const ack = writeStateSync(state);
  if (ack.ok) {
    // The synchronous commit carries the latest state; pending debounced non-critical work is now durable too.
    if (persistTimer !== null) { clearTimeout(persistTimer); persistTimer = null; }
    saveDirty = false;
    // runCommand flushes its buffered events synchronously before returning; clear right after this stack/task.
    committingSyncEvents = true;
    queueMicrotask(() => { committingSyncEvents = false; });
  }
  return ack;
});
const ui = mountPlayerUi(world, playerApiFor(world));

/** Non-critical changes are coalesced briefly; value commands and exit/update/export paths still commit synchronously. */
let persistTimer: number | null = null;
let saveDirty = false;
const PERSIST_DEBOUNCE_MS = 450;
function persist(): void {
  if (!saveReady) return; // never overwrite an unreadable/newer primary before recovery or an explicit fresh start
  if (persistTimer !== null) { clearTimeout(persistTimer); persistTimer = null; }
  saveDirty = false;
  const s = world.ledger.state;
  s.surface = world.surface.snapshot();
  if (api) api.writeSave(s);
  else try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch { saveDirty = true; }
}
function schedulePersist(): void {
  if (!saveReady) return;
  saveDirty = true;
  if (persistTimer !== null) return;
  persistTimer = window.setTimeout(() => { persistTimer = null; persist(); }, PERSIST_DEBOUNCE_MS);
}
/**
 * Force a synchronous durable commit of pending renderer state (used by quit, update, export/import and hide).
 * Returns the shell acknowledgement so the main process never closes/installs/exports over unsaved progression.
 */
function flushSaveNow(force = false): { ok: boolean; error?: string; skipped?: boolean } {
  if (persistTimer !== null) { clearTimeout(persistTimer); persistTimer = null; }
  if (!saveReady) return { ok: false, error: 'save recovery gate active' };
  if (!force && !saveDirty) return { ok: true, skipped: true };
  if (api) {
    const res = writeStateSync(world.ledger.state);
    if (res.ok) saveDirty = false;
    return res;
  }
  try {
    const s = world.ledger.state;
    s.surface = world.surface.snapshot();
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
    saveDirty = false;
    return { ok: true };
  } catch (err) { return { ok: false, error: String(err) }; }
}

function openFreshGarden(): void {
  saveReady = true;
  document.getElementById('pb-recovery-gate')?.remove();
  document.getElementById('pb-ui')?.removeAttribute('inert');
  persist();
  ui.refresh();
  ui.toast(tr('shell.host.toast.fresh_garden_ready'), 8);
}

function renderRecoveryGate(): void {
  document.getElementById('pb-recovery-gate')?.remove();
  const ioError = saveRecovery.status === 'io-error';
  const gate = document.createElement('div');
  gate.id = 'pb-recovery-gate';
  gate.className = 'pb-recovery-gate pb-panel';
  gate.setAttribute('role', 'alertdialog');
  gate.setAttribute('aria-modal', 'true');
  gate.setAttribute('aria-labelledby', 'pb-recovery-title');
  gate.setAttribute('aria-describedby', 'pb-recovery-body');
  gate.setAttribute('data-recovery-status', saveRecovery.status);
  const panel = document.createElement('div');
  panel.className = 'pb-recovery-card';
  const kicker = document.createElement('span');
  kicker.className = 'pb-recovery-kicker';
  kicker.textContent = ioError ? tr('shell.recovery.kicker.io') : newerSchema ? tr('shell.recovery.kicker.newer') : migrationFailed ? tr('shell.recovery.kicker.migration') : tr('shell.recovery.kicker.generic');
  const title = document.createElement('h2');
  title.id = 'pb-recovery-title';
  title.textContent = ioError ? tr('shell.recovery.title.io') : newerSchema ? tr('shell.recovery.title.newer') : migrationFailed ? tr('shell.recovery.title.migration') : canStartFresh ? tr('shell.recovery.title.safe') : tr('shell.recovery.title.unchanged');
  const body = document.createElement('p');
  body.id = 'pb-recovery-body';
  body.textContent = ioError
    ? tr('shell.recovery.body.io')
    : newerSchema
      ? tr('shell.recovery.body.newer', { found: saveRecovery.foundVersion ?? '?', supported: saveRecovery.supportedVersion ?? '?' })
      : migrationFailed
        ? tr('shell.recovery.body.migration')
        : canStartFresh ? tr('shell.recovery.body.safe') : tr('shell.recovery.body.unchanged');
  const note = document.createElement('small');
  note.textContent = ioError ? tr('shell.recovery.note.io') : newerSchema ? tr('shell.recovery.note.newer') : migrationFailed ? tr('shell.recovery.note.migration') : canStartFresh ? tr('shell.recovery.note.safe') : tr('shell.recovery.note.unchanged');
  const action = document.createElement('button');
  action.className = 'pb-recovery-start';
  action.type = 'button';
  if (canStartFresh) {
    action.textContent = tr('shell.recovery.action.fresh');
    action.addEventListener('click', openFreshGarden);
  } else {
    action.textContent = tr('shell.recovery.action.retry');
    action.addEventListener('click', () => window.location.reload());
  }
  panel.append(kicker, title, body, note, action);
  gate.append(panel);
  document.body.append(gate);
  document.getElementById('pb-ui')?.setAttribute('inert', '');
  action.focus();
}

if (!saveReady) {
  renderRecoveryGate();
} else if (saveRecovery.status === 'recovered-from-backup') {
  ui.toast(tr('shell.host.toast.restored_backup'), 9);
  showHud(8);
}
if (saveReady && saveRecovery.migrated) {
  ui.toast(tr('shell.host.toast.save_migrated'), 8);
}
api?.onSaveStatus?.((status) => {
  if (!status.ok) { saveDirty = true; ui.toast(tr('shell.host.toast.save_failed'), 7); }
});
setInterval(persist, 20000);
// A graceful exit/reload checkpoints the current state even when the last value command already committed it; this
// rotates the previous primary into last-good and refreshes recent checkpoint coverage.
addEventListener('beforeunload', () => { flushSaveNow(true); });
addEventListener('pagehide', () => { flushSaveNow(true); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushSaveNow(); });
// The shell asks the renderer to commit pending state before quit, update installation, export/import, or closing.
api?.onFlushRequest?.((request) => {
  let result: { ok: boolean; error?: string; skipped?: boolean };
  try { result = flushSaveNow(request?.reason === 'quit'); } catch (err) { result = { ok: false, error: String(err) }; }
  api?.ackFlush?.(request.id, result);
});
world.on('points', () => showHud());

// Player-driven progress (bought/hatched/placed/renamed/…) persists at once; point ticks ride the interval.
// Click-through / always-on-top are shell window flags, so their changes are forwarded to the shell settings.
let shellFlags = { clickThrough: world.player.view().settings.clickThrough, alwaysOnTop: world.player.view().settings.alwaysOnTop };
world.player.on((e) => {
  // Transaction events fire just after their synchronous commit; that state is already on disk.
  if (e.type !== 'points' && !committingSyncEvents) schedulePersist();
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
    toast(tr('shell.host.toast.content_errors'), 6);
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
      toast(tr('shell.host.toast.prop_model_failed'), 6);
      return;
    }
  }
  content = asTrial(res.content);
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
  if (typeof s.language === 'string' && s.language !== getLocale()) setLocale(s.language);
  applySettings();
  if (s.scene !== prevScene) queueReload();
});

// ───────────────────────────────────────────── input: smart hit test, poke, pet, call, drag, zoom
let lastInteraction = performance.now();
let hit = false;
let hoverAgent: CreatureAgent | null = null;
let lastPick = 0;
let drag: { sx: number; sy: number; lx: number; ly: number; moved: boolean; id: number; button: number; windowDrag: boolean } | null = null;
let suppressContextMenuUntil = 0;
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
      // Free world pan with the fixed World Camera. Moving the companion window stays available on Alt+drag (and on
      // the HUD grip) so panning the world never fights window placement. There is no rotation gesture.
      if (drag.windowDrag) { if (api) api.moveBy(dx, dy); }
      else world.worldCamera.panByPixels(dx, dy);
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
  world.setCursor(p.kind === 'none' ? null : p.point);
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
  world.setCursor(null);
  setHit(false);
});
canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 && e.button !== 2) return;
  // a fresh pick on the press: the creature may have walked under a cursor that has not moved since the last hover test
  const [x, y] = ndc(e);
  const p = world.pick(x, y);
  hoverAgent = p.kind === 'creature' ? p.agent : null;
  setHit(p.kind !== 'none' || world.backdropKey !== 'transparent');
  if (!hit) return;
  // Left drag pans the world; Alt+left drag moves the desktop window; right drag also pans (menu opens on right click).
  drag = { sx: e.screenX, sy: e.screenY, lx: e.screenX, ly: e.screenY, moved: false, id: e.pointerId, button: e.button, windowDrag: e.button === 0 && !!api && e.altKey };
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
  if (d.moved) { if (d.button === 2) suppressContextMenuUntil = performance.now() + 300; return; }
  if (d.button !== 0) return;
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
  // Ctrl + mouse wheel resizes the window (existing behaviour, works while the window is unfocused: no key tracking).
  // A trackpad pinch also arrives as a ctrlKey wheel but with small fractional deltas; notched wheels send ~100/120.
  // Discriminate by magnitude so pinch = camera zoom and Ctrl+wheel = window resize (BL-0038 trade-off recorded).
  if (e.ctrlKey && Math.abs(e.deltaY) >= 50 && api) {
    api.resizeBy(e.deltaY < 0 ? 1.06 : 1 / 1.06);
    return;
  }
  const [nx, ny] = ndc(e);
  // Cursor-centred orthographic zoom: the world point under the pointer stays under the pointer. Wheel line/page modes
  // are normalised so a notched mouse wheel and a precision trackpad feel the same.
  const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
  const k = e.ctrlKey ? 0.01 : 0.0012; // pinch deltas are small
  world.worldCamera.zoomBy(Math.exp(Math.max(-400, Math.min(400, e.deltaY * unit)) * k), nx, ny);
}, { passive: false });
canvas.addEventListener('dblclick', () => {
  lastInteraction = performance.now();
  cameraForFraming('diorama');
});
canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (performance.now() < suppressContextMenuUntil) return;
  api?.openMenu();
});

// Keyboard navigation: Home/0 reset, 1 close-up, 2 habitat view, 3 world overview, Tab/Shift+Tab focus creatures,
// arrows or WASD pan. No key or gesture rotates or tilts the camera.
addEventListener('keydown', (e) => {
  const t = e.target as HTMLElement | null;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
  const wc = world.worldCamera;
  const k = e.key.toLowerCase();
  const step = Math.max(26, Math.min(innerWidth, innerHeight) * 0.08);
  let handled = true;
  if (k === 'home' || k === '0') wc.reset();
  else if (k === '1') wc.setProfile('close');
  else if (k === '2') wc.setProfile('habitat');
  else if (k === '3' || k === 'w' && e.shiftKey) wc.setProfile('world');
  else if (k === 'tab' && world.agents.length) {
    const ids = world.agents.map((a) => a.id);
    const i = wc.followId ? ids.indexOf(wc.followId) : -1;
    const next = ids[(i + (e.shiftKey ? -1 + ids.length : 1)) % ids.length];
    wc.focusCreature(next, true); world.rig.framing = 'creature';
  } else if (k === 'arrowleft' || k === 'a') wc.panByPixels(step, 0);
  else if (k === 'arrowright' || k === 'd') wc.panByPixels(-step, 0);
  else if (k === 'arrowup' || k === 'w') wc.panByPixels(0, step);
  else if (k === 'arrowdown' || k === 's') wc.panByPixels(0, -step);
  else handled = false;
  if (handled) { lastInteraction = performance.now(); e.preventDefault(); showHud(1.5); }
});

// ───────────────────────────────────────── user-controlled frame policy, activity & statistics (ADR 0040)
let phase: Phase = 'active';
// lastInteraction is declared with the input handlers above; frame rate is now governed only by PerformanceSettings + activity.
const second = { frames: 0, sim: 0, render: 0, start: performance.now(), n: 0 };
/** CPU ms of each frame of the current second, for p95 and worst-frame stability. Reused: no allocation per frame. */
const frameTimes = new Float32Array(240);
let lastFrameTime = performance.now();
let cameraTour: { active: boolean; start: number; minVisible: number; moved: number; startTarget: [number, number]; range: { minX: number; maxX: number; minZ: number; maxZ: number } } = {
  active: false, start: 0, minVisible: 999, moved: 0, startTarget: [0, 0], range: { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity },
};

function activeTargetFps(): number | null {
  if (isHidden() || hiddenActive) return null;
  if (forcedTargetFps !== null) return forcedTargetFps;
  if (forcedPhase === 'legacy-ambient') return 30;
  if (forcedPhase === 'legacy-eco') return 15;
  return perf.policy.effectiveFps || null;
}

/** Optional camera tour for acceptance evidence: a continuous ground-target orbit at the current overview height. */
function stepCameraTour(now: number): void {
  if (!cameraTour.active) return;
  const wc = world.worldCamera;
  const t = (now - cameraTour.start) / 1000;
  const centerX = cameraTour.startTarget[0], centerZ = cameraTour.startTarget[1];
  const dx = Math.sin(t * 1.55) * 0.48;
  const dz = Math.sin(t * 1.05 + 0.8) * 0.34 - Math.sin(0.8) * 0.34;
  wc.setDesiredTarget(centerX + dx, centerZ + dz);
  cameraTour.range.minX = Math.min(cameraTour.range.minX, wc.target.x);
  cameraTour.range.maxX = Math.max(cameraTour.range.maxX, wc.target.x);
  cameraTour.range.minZ = Math.min(cameraTour.range.minZ, wc.target.z);
  cameraTour.range.maxZ = Math.max(cameraTour.range.maxZ, wc.target.z);
  cameraTour.moved = Math.max(cameraTour.moved, Math.hypot(wc.target.x - centerX, wc.target.z - centerZ));
}

function report(now: number): void {
  if (now - second.start < 1000) return;
  const frames = second.frames;
  const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
  const n = Math.min(second.n, frameTimes.length);
  const sorted = frameTimes.subarray(0, n).sort();
  const gpu = world.gpu.drain();
  perf.setGpuSample(Number.isFinite(gpu.meanMs) ? gpu.meanMs : null);
  const diag = perf.diagnostics(now);
  const policy = perf.policy;
  const camera = world.worldCamera.probe();
  const probe = world.runtimeProbe();
  const stats = {
    gpuMs: Number.isFinite(gpu.meanMs) ? +gpu.meanMs.toFixed(3) : null,
    gpuMaxMs: Number.isFinite(gpu.maxMs) ? +gpu.maxMs.toFixed(3) : null,
    frameP50Ms: n ? +sorted[Math.min(n - 1, Math.floor(n * 0.5))].toFixed(3) : 0,
    frameP95Ms: n ? +sorted[Math.min(n - 1, Math.floor(n * 0.95))].toFixed(3) : 0,
    frameP99Ms: n ? +sorted[Math.min(n - 1, Math.floor(n * 0.99))].toFixed(3) : 0,
    frameMaxMs: n ? +sorted[n - 1].toFixed(3) : 0,
    fps: +((frames * 1000) / (now - second.start)).toFixed(1),
    frameMs: +((second.sim + second.render) / Math.max(1, frames)).toFixed(3),
    simMs: +(second.sim / Math.max(1, frames)).toFixed(3),
    renderMs: +(second.render / Math.max(1, frames)).toFixed(3),
    calls: world.stats.calls,
    triangles: world.stats.triangles,
    heapMB: mem ? +(mem.usedJSHeapSize / 2 ** 20).toFixed(1) : 0,
    tier: world.tierId,
    graphicsQuality: world.graphicsQuality,
    phase,
    powerMode: policy.mode,
    powerTargetFps: policy.effectiveFps,
    frameCap: diag.effectiveFpsCap,
    viewport: [innerWidth, innerHeight],
    dpr: window.devicePixelRatio || 1,
    camera,
    adaptive: probe.adaptive,
    performance: diag,
    logical: world.logicalProbe(),
    world: { mode: worldMode ? 'connected-4-habitat' : 'solo', habitats: world.habitats.length, tiles: world.chunks.length, creatures: world.agents.length, visibleChunks: (probe.adaptive as { visibleChunks?: number })?.visibleChunks ?? null, wildlife: (world.runtimeProbe() as { wildlife?: unknown }).wildlife ?? null },
    hiddenPlan: lastHiddenPlan,
    hiddenState: { pageHidden: document.hidden, windowHidden, active: hiddenActive, timerRunning: hiddenTimer !== null, focused: windowFocused },
    tour: cameraTour.active ? { active: true, elapsedSeconds: +((now - cameraTour.start) / 1000).toFixed(2), movedMetres: +cameraTour.moved.toFixed(3), minVisible: cameraTour.minVisible, rangeX: [+cameraTour.range.minX.toFixed(3), +cameraTour.range.maxX.toFixed(3)], rangeZ: [+cameraTour.range.minZ.toFixed(3), +cameraTour.range.maxZ.toFixed(3)] } : { active: false },
    points: world.ledger.state.points,
    lastInteractionAgoMs: +(now - lastInteraction).toFixed(0),
    ...(init.selftest ? { surface: world.surface.summary(), surfaceEvents: world.surfaceEvents } : {}),
  };
  (window as unknown as Record<string, unknown>).pbStats = stats;
  const pb = (window as unknown as { pb?: { runtime?: Record<string, unknown> } }).pb;
  if (pb?.runtime) {
    pb.runtime.camera = camera;
    pb.runtime.adaptive = probe.adaptive;
    pb.runtime.power = { mode: policy.mode, fps: policy.effectiveFps, frameCap: diag.effectiveFpsCap, viewport: stats.viewport, dpr: stats.dpr, backgroundPolicy: policy.backgroundPolicy, hidden: policy.hidden, focused: policy.focused };
    pb.runtime.performance = diag;
    pb.runtime.hiddenPlan = lastHiddenPlan;
  }
  api?.reportStats(stats);
  second.frames = second.sim = second.render = second.n = 0;
  second.start = now;
}

function updateHud(now: number): void {
  $points.textContent = String(world.ledger.state.points);
  const r = world.ledger.rate;
  $rate.textContent = r ? tr('format.rate.per_minute', { rate: formatNumber(r < 10 ? r : Math.round(r), { minimumFractionDigits: r < 10 ? 1 : 0, maximumFractionDigits: r < 10 ? 1 : 0 }) }) : '';
  $pill.classList.toggle('show', content.desktop.hud.showPoints && (now < hudUntil || hit));
}

function frame(now: number): void {
  if (isHidden() || hiddenActive) return; // the hidden-tick takes over
  requestAnimationFrame(frame);
  const target = activeTargetFps();
  const tick = perf.tick(now, target);
  if (!tick.render || target === null) return;
  const rawGap = now - lastFrameTime;
  lastFrameTime = now;
  if (rawGap > 250) catchUp(); // any abnormal visible-frame gap (>250 ms; normal 15 fps frame ≈67 ms) is reconciled once instead of dropping sub-second suspension dew
  phase = forcedPhase ?? (perf.policy.mode === 'unfocused' ? 'unfocused' : perf.policy.mode === 'hidden' ? 'active' : 'active');
  stepCameraTour(now);
  const dtSec = Math.max(0.0001, Math.min(0.1, tick.simDtMs / 1000));
  const t0 = performance.now();
  world.update(dtSec);
  world.hover(hoverAgent, dtSec);
  const t1 = performance.now();
  world.render();
  const t2 = performance.now();
  if (cameraTour.active) cameraTour.minVisible = Math.min(cameraTour.minVisible, world.adaptive.probe().visibleChunks);
  // Adaptive Graphics sees the real CPU work of this frame and the current effective target; hidden frames never arrive.
  perf.observeFrame({ at: now, cpuMs: t2 - t0, targetFps: target });
  second.frames++;
  second.sim += t1 - t0;
  second.render += t2 - t1;
  if (second.n < frameTimes.length) frameTimes[second.n++] = t2 - t0;
  report(now);
  updateHud(now);
  persistCameraIfChanged(now);
}
requestAnimationFrame(frame);

/**
 * Hidden / minimised: rendering is suspended and no rAF loop runs. Logical simulation continues at
 * `desktop.power.hiddenSimHz` through world.update(step, { presentation: false }) — authoritative time, weather,
 * surface accumulation, physics, AI, rewards and player progression advance, while visual animation evaluation,
 * particles, precipitation, water/mist visuals, ambience and emotes are skipped (world.work.logicOnlySteps counts
 * these steps; presentationSteps, animEvaluations and particleUpdates stay frozen).
 *
 * On restoration the hidden time already simulated is counted; any missed wall time is replayed in bounded logical
 * steps up to maxCatchUpSeconds (planHiddenReconcile). Rewards are never doubled: ledger ticks happen only during the
 * hidden updates and normal frames advance by the elapsed time since the last rendered frame. The frame scheduler
 * resumes with no catch-up burst. Unfocused-but-visible is a different state: rendering and logical updates continue
 * at the configured background FPS limit (Adaptive or Constant) using real Electron focus/blur signals.
 */
let hiddenTimer: number | null = null;
let hiddenStartedAt = 0;
let hiddenSimulated = 0;
let lastHiddenPlan: ReturnType<typeof planHiddenReconcile> | null = null;
/**
 * Hidden is signalled by the page (`document.hidden`) and/or by the Electron shell (`win.on('hide'|'minimize')`).
 * The shell sets `backgroundThrottling: false` so the world can keep living while unfocused, which means a hidden
 * BrowserWindow does NOT flip document.hidden. The explicit window-state signal is therefore required for tray-hide
 * and minimise to stop rendering and run the hidden tick; in a normal browser only document.hidden fires.
 */
let windowHidden = false;
let hiddenActive = false;
function isHidden(): boolean {
  return document.hidden || windowHidden;
}

function advanceSimulation(seconds: number, presentation = false): void {
  let left = Math.max(0, seconds);
  while (left > 1e-6) {
    const step = Math.min(0.1, left);
    world.update(step, { presentation });
    left -= step;
  }
}
function hiddenTick(): void {
  if (!isHidden()) return;
  const hz = Math.max(0.5, content.desktop.power.hiddenSimHz);
  const dt = 1 / hz;
  advanceSimulation(dt, false);
  hiddenSimulated += dt;
}
function startHiddenSim(): void {
  hiddenStartedAt = performance.now();
  hiddenSimulated = 0;
  lastHiddenPlan = null;
  if (hiddenTimer !== null) clearInterval(hiddenTimer);
  hiddenTimer = window.setInterval(hiddenTick, 1000 / Math.max(0.5, content.desktop.power.hiddenSimHz));
  hiddenTimer = Number(hiddenTimer);
}
function stopHiddenSim(): ReturnType<typeof planHiddenReconcile> {
  if (hiddenTimer !== null) { clearInterval(hiddenTimer); hiddenTimer = null; }
  const gap = (performance.now() - hiddenStartedAt) / 1000;
  const plan = planHiddenReconcile(gap, hiddenSimulated, content.desktop.power);
  // Bounded reconciliation: replay at most plan.reconcileSeconds in small fixed logical steps, no visual spike.
  if (plan.reconcileSeconds > 0) advanceSimulation(plan.reconcileSeconds, false);
  lastHiddenPlan = plan;
  return plan;
}
function publishHiddenState(): void {
  const pb = (window as unknown as { pb?: { runtime?: Record<string, unknown> } }).pb;
  if (pb?.runtime) pb.runtime.hiddenState = { pageHidden: document.hidden, windowHidden, active: hiddenActive, timerRunning: hiddenTimer !== null, focused: windowFocused };
}
function publishActivity(): void {
  perf.setActivity({ hidden: isHidden(), focused: windowFocused });
  publishHiddenState();
}
function onWindowFocus(focused: boolean): void {
  if (windowFocused === focused) return;
  windowFocused = focused;
  // Real focus/blur: the effective target changes immediately without touching simulation speed or the scheduler's
  // hidden path. Unfocused stays visible and keeps rendering at the configured background limit.
  perf.setActivity({ hidden: isHidden(), focused: windowFocused });
  publishActivity();
}
function syncHiddenState(): void {
  const want = isHidden();
  if (want && !hiddenActive) {
    hiddenActive = true;
    perf.scheduler.reset();
    startHiddenSim();
    publishActivity();
    if (document.hidden) persist();
  } else if (!want && hiddenActive) {
    hiddenActive = false;
    stopHiddenSim();
    const t = performance.now();
    perf.resumeAfterHidden(t);
    lastFrameTime = t;
    lastInteraction = t;
    publishActivity();
    requestAnimationFrame(frame);
  }
  publishHiddenState();
}
window.addEventListener('focus', () => onWindowFocus(true));
window.addEventListener('blur', () => onWindowFocus(false));
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) windowFocused = document.hasFocus();
  syncHiddenState();
});
api?.onWindowHidden?.((h) => { windowHidden = !!h; syncHiddenState(); });
api?.onWindowActivity?.((a) => {
  windowHidden = !!a.hidden;
  windowFocused = !!a.focused;
  perf.setActivity({ hidden: isHidden(), focused: windowFocused });
  syncHiddenState();
});
window.addEventListener('pagehide', () => { if (hiddenActive) { hiddenActive = false; stopHiddenSim(); } });
publishActivity();

// ───────────────────────────────────────────── self-test hooks (electron . --selftest)
api?.onSelftest((d) => {
  world.gpu.enable(true); // diagnostics measure GPU via timer queries; adaptive graphics uses them when measurable
  const { tier, phase: ph, weather, framing, hour, yaw, view, focus, fpsCap } = d as typeof d & { performance?: Partial<PerformanceSettings> & { persist?: boolean; reset?: boolean }; cameraTour?: boolean; phases?: string[] };
  forcedPhase = null;
  forcedTargetFps = null;
  const perfPayload = d.performance;
  // Stress scenario: repeatedly change the performance preset (and its graphics ceiling) to detect stale GPU resources.
  const anyWin = window as unknown as { pb: { __presetCycle?: { at: number; preset: string; quality: string; heapMB: number | null; calls: number; programs: number }[]; __presetCycleTimer?: number } };
  if (anyWin.pb.__presetCycleTimer !== undefined) { clearInterval(anyWin.pb.__presetCycleTimer); anyWin.pb.__presetCycleTimer = undefined; }
  anyWin.pb.__presetCycle = [];
  if (d.presetCycle) {
    const seq = ['eco', 'balanced', 'beautiful', 'performance'] as const;
    const started = performance.now();
    let i = 0;
    anyWin.pb.__presetCycleTimer = window.setInterval(() => {
      const id = seq[i++ % seq.length];
      const def = perf.defs.presets[id];
      perf.updateSettings({ graphicsQuality: def.graphicsQuality, focusedFps: def.focusedFps, unfocusedFps: def.unfocusedFps, backgroundPolicy: def.backgroundPolicy, adaptiveGraphics: def.adaptiveGraphics });
      saveSettings({ performance: perf.settings });
      const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
      anyWin.pb.__presetCycle!.push({ at: Math.round(performance.now() - started), preset: id, quality: perf.adaptive.effective, heapMB: mem ? +(mem.usedJSHeapSize / 2 ** 20).toFixed(1) : null, calls: world.stats.calls, programs: world.renderer.info.programs?.length ?? 0 });
    }, 1100);
  }
  if (perfPayload) {
    // New user-controlled performance matrix: apply the requested settings as a real runtime user change.
    const { persist, reset, ...patch } = perfPayload;
    if (reset) perf.resetDefaults();
    else perf.updateSettings(patch);
    if (persist) saveSettings({ performance: perf.settings });
  } else if (tier !== 'user') {
    // Legacy tier/phase selftest flags map onto the nearest new user settings (kept so old evidence scripts still run).
    const map: Record<string, Partial<PerformanceSettings>> = {
      eco: { graphicsQuality: 'low', focusedFps: 30, unfocusedFps: 30, backgroundPolicy: 'constant', adaptiveGraphics: false },
      low: { graphicsQuality: 'low', focusedFps: 30, unfocusedFps: 30, backgroundPolicy: 'constant', adaptiveGraphics: false },
      medium: { graphicsQuality: 'medium', focusedFps: 60, unfocusedFps: 60, backgroundPolicy: 'constant', adaptiveGraphics: false },
      high: { graphicsQuality: 'high', focusedFps: 60, unfocusedFps: 60, backgroundPolicy: 'constant', adaptiveGraphics: false },
    };
    const legacy = map[tier];
    if (legacy) perf.updateSettings(legacy);
    if (ph === 'ambient' || ph === 'idle') forcedPhase = 'legacy-ambient';
    else if (ph === 'eco' || ph === 'background') forcedPhase = 'legacy-eco';
  }
  // Selftest-only numeric target override (legacy --fps-cap); normal runtime always uses the real activity policy.
  if (fpsCap !== undefined && fpsCap !== 'auto') {
    const n = Number(fpsCap);
    if ([15, 22, 30, 60].includes(n)) forcedTargetFps = n;
  }
  if (framing) cameraForFraming(framing);
  // World Camera inspection targets for benchmarks: close / habitat / world / creature (follows the first or named
  // creature). Only focus + zoom change; yaw/pitch remain the fixed content angles in every case.
  if (view === 'creature') {
    const id = focus && focus.startsWith('creature:') ? focus.slice(9) : focus ?? world.agents[0]?.id;
    if (id) world.worldCamera.focusCreature(id, true, true);
  } else if (view === 'world') world.worldCamera.focusWorld(true);
  else if (view === 'close' || view === 'habitat') {
    const id = focus && !focus.startsWith('creature:') ? focus : world.worldCamera.activeHabitatId ?? world.habitats[0]?.id;
    if (id) world.worldCamera.focusHabitat(id, true);
    world.worldCamera.setProfile(view, true);
  } else if (worldMode) world.worldCamera.focusWorld(true);
  // The orthographic World Camera has fixed yaw/pitch; the legacy --yaw selftest flag is intentionally ignored so a
  // benchmark can never exercise a perspective/orbit state that players do not have.
  void yaw;
  if (typeof hour === 'number' && Number.isFinite(hour)) {
    world.clock.mode = 'fixed';
    world.clock.fixedHour = hour;
    world.clock.hour = hour;
  }
  world.snapCamera();
  const wc = world.worldCamera;
  if (d.cameraTour) {
    cameraTour = { active: true, start: performance.now(), minVisible: 999, moved: 0, startTarget: [wc.target.x, wc.target.z], range: { minX: wc.target.x, maxX: wc.target.x, minZ: wc.target.z, maxZ: wc.target.z } };
  } else {
    cameraTour = { active: false, start: 0, minVisible: 999, moved: 0, startTarget: [wc.target.x, wc.target.z], range: { minX: wc.target.x, maxX: wc.target.x, minZ: wc.target.z, maxZ: wc.target.z } };
  }
  if (weather) {
    world.setSeasonPreview(weather === 'snow' ? 'winter' : weather === 'autumn' ? 'autumn' : 'summer');
    world.setWeatherPreview(weather === 'autumn' ? 'clear' : weather);
    // Legacy weather/tier benchmarks establish deposits before sampling; new user-performance scenarios start clean
    // and let weather accumulate during the measured window (no blocking warm-up loop, no stale GPU/measurement samples).
    if (!perfPayload) for (let i = 0; i < 430; i++) world.update(0.1);
  }
  if (perfPayload) perf.restartMeasurement(performance.now());
});
