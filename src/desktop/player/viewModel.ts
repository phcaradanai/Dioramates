/**
 * Pure view-model for the player UI overlay (WP-B): formatting, sorting and panel state. No DOM, no
 * three.js, no timers — everything here is a function of the `PlayerView` it is handed, so
 * tests/playerUiState.test.ts covers it Node-pure.
 *
 * Localization: every player-facing sentence is produced here through the shared i18n service
 * (`t()` + locale-aware formatters). The default locale is English, so pure tests keep the original
 * English copy without any initialization. Content labels are resolved from stable IDs / catalog
 * keys with the legacy view text as fallback; localized text is never used as an identity key.
 *
 * Technique references (C:/Users/phcar/game-learning/technic): the referenced videos are MP4s without
 * transcripts and ffmpeg/ffprobe is not installed in this environment, so the segments could not be
 * watched; each adaptation below records the technique family named in the video title instead:
 *   - video 2  "the health bar is lying to you"  → progress bars show smoothed/lagged fill so tiny
 *     increments still read (fmtClock, eggProgress).
 *   - videos 9+12 "level up feel satisfying"     → the fill and its label change together, the label
 *     stays honest (eggProgress label from the same number as the bar).
 *   - video 13 "In-App purchases feel worth it" → shop rows describe what you get, no countdowns,
 *     no scarcity language (affordState, shopSections keep copy gentle).
 *   - video 16 "dialogue feel alive"             → creatures get one short emote line that reacts to
 *     the moment (emoteLines, namedGreeting).
 *   - video 18 "reward reveal"                   → the hatch card choreographs egg → name → rarity
 *     badge in that reading order (hatchCard).
 *   - video 28 "enemy spawns feel good"          → spawn has anticipation before the reveal
 *     (the wobble/crack steps live in index.ts; hatchCard provides the ordered beats).
 *   - video 5  "boss entrance feels epic"       → rare+ discoveries get an extra flourish
 *     (hatchCard.flourish).
 */
import type { CapacityView, CollectionSlot, EggView, OnboardingStep, OwnedRewardView, PlayerView, ShopItem } from '../../core/playerApi.ts';
import {
  formatCompactNumber, formatDateTime, formatDuration, formatNumber, formatPercent, formatRelativeDay, formatResource, localization, t,
  type MessageParams, type TranslationKey,
} from '../../i18n/index.ts';
import { localizeMessageParams } from '../../i18n/content.ts';

// ───────────────────────────────────────────── localization bridge (UI copy + content labels)

/** A structured message reference supplied by the player API/content layer for localized display. */
export interface LocalizedMessageRef {
  key: string;
  /** Raw data only. String-array values (e.g. celebration `{names}`) are joined with the active locale's grammar. */
  params?: Record<string, string | number | readonly string[]>;
}

/** True when the active locale or the English source catalog defines a message for a dynamic/content key. */
export function hasMessage(key: string): boolean {
  return localization.hasMessage(key) || localization.hasMessage(key, 'en-US');
}

/** Translate a dynamic/content key; fall back to supplied legacy text when neither catalog has the key. */
export function messageText(key: string, fallback: string, params: MessageParams = {}): string {
  return hasMessage(key) ? t(key as TranslationKey, params) : fallback;
}

/** Render a structured API message reference in the active locale, else the legacy fallback text. */
export function localizedMessage(ref: LocalizedMessageRef | null | undefined, fallback: string): string {
  if (ref && typeof ref.key === 'string' && ref.key && hasMessage(ref.key)) return t(ref.key as TranslationKey, localizeMessageParams(ref.params));
  return fallback;
}

/** Read an optional localization-key field from a view object (e.g. `nameKey`) and translate it, else fallback. */
export function keyedText(holder: unknown, prop: string, fallback: string, params: MessageParams = {}): string {
  const key = holder && typeof holder === 'object' ? (holder as Record<string, unknown>)[prop] : undefined;
  return typeof key === 'string' && key ? messageText(key, fallback, params) : fallback;
}

/** Read an optional structured `{ key, params }` message field from a view object and render it, else fallback. */
export function keyedMessage(holder: unknown, prop: string, fallback: string): string {
  const ref = holder && typeof holder === 'object' ? (holder as Record<string, unknown>)[prop] : undefined;
  return localizedMessage(ref as LocalizedMessageRef | null | undefined, fallback);
}

/** Localized rarity name from the stable rarity id (`common`, `rare`, …). */
export function rarityName(rarity: string, fallback?: string): string {
  return messageText(`rarity.${rarity}.name`, fallback ?? humanizeSlug(rarity));
}

/** Localized creature family name from the stable species id (`curlet`, `pipkin`, …). */
export function speciesName(species: string, fallback?: string): string {
  return messageText(`creature.${species}.name`, fallback ?? humanizeSlug(species));
}

/** Catalog key for an egg's display name; gacha-fixed eggs use their wish machine name. */
export function eggNameKey(eggId: string): string {
  return eggId.startsWith('gacha:') ? `wish.machine.${eggId.slice('gacha:'.length)}.name` : `egg.${eggId}.name`;
}

/** Localized egg name from the stable egg id, else the view's legacy label. */
export function eggName(eggId: string, fallback?: string): string {
  return messageText(eggNameKey(eggId), fallback ?? humanizeSlug(eggId.replace(/^gacha:/, '')));
}

/** Localized wish machine name (stable machine kind/id) or the view's legacy label. */
export function wishMachineName(machine: { kind?: string; label?: string; nameKey?: string } | null | undefined, fallback = ''): string {
  if (!machine) return fallback;
  const legacy = fallback || machine.label || '';
  const key = typeof machine.nameKey === 'string' && machine.nameKey ? machine.nameKey : `wish.machine.${machine.kind ?? 'creature'}.name`;
  return messageText(key, legacy);
}

/** Localized wish machine blurb, or the view's legacy blurb. */
export function wishMachineBlurb(machine: { kind?: string; blurb?: string; blurbKey?: string } | null | undefined, fallback = ''): string {
  if (!machine) return fallback;
  const legacy = fallback || machine.blurb || '';
  const key = typeof machine.blurbKey === 'string' && machine.blurbKey ? machine.blurbKey : `wish.machine.${machine.kind ?? 'creature'}.blurb`;
  return messageText(key, legacy);
}

/** Localized theme pool name (`wish.pool.<id>.name`), or the view's legacy label. */
export function wishPoolName(pool: { id?: string; label?: string; nameKey?: string } | null | undefined, fallback = ''): string {
  if (!pool) return fallback;
  const legacy = fallback || pool.label || '';
  if (typeof pool.nameKey === 'string' && pool.nameKey) return messageText(pool.nameKey, legacy);
  if (!pool.id || pool.id === 'default') return legacy;
  return messageText(`wish.pool.${pool.id}.name`, legacy);
}

/** Legacy Curlet colour-story variants are keyed by their own id; native variants use their slug. */
export function contentVariantKey(species: string, variant: string, slug?: string | null): string {
  return `creature.${species}.variant.${slug || variant}.name`;
}

/** Localized display name for a gacha reward identity (stable fields first, legacy label as fallback). */
export function gachaRewardName(
  reward: { nameKey?: string; rewardKind?: string; rewardDefId?: string; rewardId?: string; creature?: { species: string; variant: string; slug?: string }; label?: string } | null | undefined,
  fallback = '',
): string {
  if (!reward) return fallback;
  if (typeof reward.nameKey === 'string' && reward.nameKey) {
    const text = messageText(reward.nameKey, '');
    if (text) return text;
  }
  const legacy = fallback || reward.label || '';
  if (reward.rewardKind === 'creature' && reward.creature) {
    const sp = speciesName(reward.creature.species, '');
    const vk = contentVariantKey(reward.creature.species, reward.creature.variant, reward.creature.slug);
    const vr = hasMessage(vk) ? t(vk as TranslationKey) : '';
    if (sp && vr) return t('ui.wishes.rewardName', { species: sp, variant: vr });
    return legacy;
  }
  const defId = reward.rewardDefId || reward.rewardId || '';
  if (reward.rewardKind === 'tile' && defId) return messageText(`tile_reward.${defId}.name`, legacy);
  if (reward.rewardKind === 'decor' && defId) return messageText(`decor_reward.${defId}.name`, legacy);
  if (reward.rewardKind === 'skin' && defId) return messageText(`skin.${defId}.name`, legacy);
  return legacy;
}

// ───────────────────────────────────────────── formatting

export function fmtPoints(points: number): string {
  return formatCompactNumber(Math.max(0, Math.floor(points)));
}

/** '+8.4/min' for the pill; empty when nothing is producing. */
export function fmtRate(ratePerMinute: number): string {
  if (!(ratePerMinute > 0)) return '';
  const rate = ratePerMinute < 10
    ? formatNumber(ratePerMinute, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
    : formatNumber(Math.round(ratePerMinute));
  return t('format.rate.per_minute', { rate });
}

/** Compact countdown: '45s', '12m', '1h 05m'. Never negative. */
export function fmtClock(seconds: number): string {
  return formatDuration(seconds, 'compact');
}

/** Offline report copy: honest, no FOMO. */
export function fmtOffline(points: number, seconds: number): string {
  if (points <= 0 || seconds < 60) return '';
  return t('ui.hud.offline.welcomeBack', { points: formatNumber(Math.floor(points)), duration: fmtClock(seconds) });
}

/** Dew-pill game-feel cue: only a change the player can actually see in the pill bumps it. */
export type BalanceCue = 'gain' | 'spend' | null;

export interface BalanceSnapshot {
  /** the exact compact label the pill shows (fmtPoints) */
  shown: string;
  points: number;
}

export function balanceSnapshot(points: number): BalanceSnapshot {
  const safe = Number.isFinite(points) ? points : 0;
  return { shown: fmtPoints(safe), points: safe };
}

/**
 * 'gain' = gentle lift for dew coming in; 'spend' = a soft press/settle that confirms a purchase.
 * First paint and sub-display fractional accrual stay still, so the pill never fidgets every frame.
 */
export function balanceCue(previous: BalanceSnapshot | null, next: BalanceSnapshot): BalanceCue {
  if (!previous || previous.shown === next.shown) return null;
  if (next.points > previous.points) return 'gain';
  if (next.points < previous.points) return 'spend';
  return null;
}

// ───────────────────────────────────────────── eggs

export interface EggProgress {
  pct: number; // 0..100, clamped for the bar
  label: string; // same number the bar shows, so bar and label never disagree
  ready: boolean;
}

export function eggProgress(egg: EggView): EggProgress {
  const pct = Math.round(Math.min(1, Math.max(0, egg.progress)) * 100);
  return {
    pct,
    label: egg.ready ? t('ui.common.ready') : t('ui.incubator.egg.progress', { percent: formatPercent(pct / 100), time: fmtClock(egg.secondsLeft) }),
    ready: egg.ready,
  };
}

/** Pill sub-line: the next thing worth tapping. */
export function eggSummary(eggs: EggView[], slots: number): string {
  const ready = eggs.filter((e) => e.ready).length;
  if (ready) return t('ui.hud.eggSummary.ready', { count: ready });
  if (eggs.length) return t('ui.hud.eggSummary.next', { time: fmtClock(Math.min(...eggs.map((e) => e.secondsLeft))) });
  return t('ui.hud.eggSummary.none', { count: eggs.length, slots });
}

// ───────────────────────────────────────────── shop

export type AffordState = 'ok' | 'poor' | 'owned' | 'locked';

/** One word of state per row; the copy that goes with it stays gentle (video 13). */
export function affordState(item: ShopItem): AffordState {
  if (item.owned) return 'owned';
  if (item.locked) return 'locked';
  return item.affordable ? 'ok' : 'poor';
}

const SECTION_ORDER: { kind: ShopItem['kind']; titleKey: TranslationKey }[] = [
  { kind: 'egg', titleKey: 'ui.shop.section.egg' },
  { kind: 'habitat', titleKey: 'ui.shop.section.habitat' },
  { kind: 'style', titleKey: 'ui.shop.section.style' },
  { kind: 'capacity', titleKey: 'ui.shop.section.capacity' },
  { kind: 'tile', titleKey: 'ui.shop.section.tile' },
  { kind: 'object', titleKey: 'ui.shop.section.object' },
  { kind: 'color', titleKey: 'ui.shop.section.color' },
];

export function shopSections(items: ShopItem[]): { title: string; items: ShopItem[] }[] {
  return SECTION_ORDER.map(({ kind, titleKey }) => ({ title: t(titleKey), items: items.filter((i) => i.kind === kind) })).filter((s) => s.items.length);
}

/** Rarity tables are disclosed once per shopping section instead of repeating on every row. */
export interface ShopOddsGroup {
  /** canonical, order-insensitive key for the percentage table */
  signature: string;
  odds: readonly { rarity: string; percent: number }[];
  /** shop keys whose draw uses this table, in reading order */
  keys: string[];
  /** true when every odds-bearing item in the section shares this one table */
  allShare: boolean;
}

export function oddsSignature(odds: readonly { rarity: string; percent: number }[] | undefined): string {
  if (!odds?.length) return '';
  return odds.map((o) => `${o.rarity}:${Number.isFinite(o.percent) ? Math.round(o.percent * 1000) / 1000 : o.percent}`).sort().join('|');
}

export function shopOddsGroups(items: readonly ShopItem[]): ShopOddsGroup[] {
  const bySignature = new Map<string, { signature: string; odds: readonly { rarity: string; percent: number }[]; keys: string[] }>();
  let oddBearing = 0;
  for (const item of items) {
    const signature = oddsSignature(item.odds);
    if (!signature) continue;
    oddBearing++;
    const found = bySignature.get(signature);
    if (found) found.keys.push(item.key);
    else bySignature.set(signature, { signature, odds: [...(item.odds ?? [])], keys: [item.key] });
  }
  return [...bySignature.values()].map((group) => ({ ...group, allShare: group.keys.length === oddBearing }));
}

/** Gentle shortage copy shown under a row; the disabled price pill stays the only price state. */
export function shortageCopy(missing: number): string {
  if (!Number.isFinite(missing) || missing <= 0) return '';
  return t('ui.common.shortage', { amount: fmtPoints(Math.ceil(missing)) });
}

// ───────────────────────────────────────────── collection

export interface CollectionStats {
  discovered: number;
  total: number;
}

export function collectionStats(slots: CollectionSlot[]): CollectionStats {
  return { discovered: slots.filter((s) => s.discovered).length, total: slots.length };
}

/** Collection ladder heading without the old genetics jargon. */
export function collectionLooksLabel(stats: CollectionStats): string {
  return t('ui.collection.looksFound', { discovered: stats.discovered, total: stats.total });
}

/** Grid order: by rarity (as the economy file ranks it), undiscovered last within a rarity — the empty
 *  slots stay at the edges so the found ones cluster into a satisfying shape. */
export function sortCollectionSlots(slots: CollectionSlot[], rarityOrder: Record<string, number>): CollectionSlot[] {
  return [...slots].sort((a, b) => {
    const ra = a.discovered ? 0 : 1;
    const rb = b.discovered ? 0 : 1;
    if (ra !== rb) return ra - rb;
    const oa = rarityOrder[a.rarity] ?? 99;
    const ob = rarityOrder[b.rarity] ?? 99;
    if (oa !== ob) return oa - ob;
    return a.label.localeCompare(b.label);
  });
}

/** rarityRank('rare', {common:{order:0}, rare:{order:2}}) → 2; unknown → -1. */
export function rarityRank(rarity: string, orders: Record<string, number>): number {
  return orders[rarity] ?? -1;
}

// ───────────────────────────────────────────── onboarding

export interface OnboardingCard {
  id: OnboardingStep;
  title: string;
  body: string;
  cta: string | null;
  /** Stable destination for the card's action, so routing never depends on translated button text. */
  target?: 'eggs' | 'wishes' | 'shop';
}

/** One short card per step; `null` once the flow is done. Text stays short (460x430 window). */
export function onboardingCard(step: OnboardingStep, view: PlayerView): OnboardingCard | null {
  switch (step) {
    case 'welcome':
      return { id: 'welcome', title: t('ui.onboarding.welcome.title'), body: t('ui.onboarding.welcome.body'), cta: t('ui.onboarding.welcome.cta') };
    case 'first_egg':
      return { id: 'first_egg', title: t('ui.onboarding.firstEgg.title'), body: t('ui.onboarding.firstEgg.body', { eggName: eggName('meadow_egg') }), cta: t('ui.onboarding.firstEgg.cta') };
    case 'hatching':
      return {
        id: 'hatching',
        title: t('ui.onboarding.hatching.title'),
        body: view.eggs.length
          ? t('ui.onboarding.hatching.bodyWithEggs', { summary: eggSummary(view.eggs, view.incubatorSlots).toLowerCase() })
          : t('ui.onboarding.hatching.body'),
        cta: t('ui.onboarding.hatching.cta'),
        target: 'eggs',
      };
    case 'meet':
      return { id: 'meet', title: t('ui.onboarding.meet.title'), body: t('ui.onboarding.meet.body'), cta: null };
    case 'spend': {
      const ticket = view.gacha?.machines.find((m) => m.tickets > 0 && m.kind === 'creature');
      if (ticket) {
        return {
          id: 'spend',
          title: t('ui.onboarding.spend.titleWish'),
          body: t('ui.onboarding.spend.bodyWish', { machine: wishMachineName(ticket) }),
          cta: t('ui.onboarding.spend.ctaWish'),
          target: 'wishes',
        };
      }
      return { id: 'spend', title: t('ui.onboarding.spend.title'), body: t('ui.onboarding.spend.body'), cta: t('ui.onboarding.spend.cta'), target: 'shop' };
    }
    default:
      return null;
  }
}

// ───────────────────────────────────────────── creature personality (video 16)

const EMOTE_KEYS = [
  'ui.reveal.emote.0', 'ui.reveal.emote.1', 'ui.reveal.emote.2', 'ui.reveal.emote.3', 'ui.reveal.emote.4', 'ui.reveal.emote.5',
] as const;
export const EMOTE_LINE_COUNT = EMOTE_KEYS.length;

/**
 * Short emote lines for the hatch moment, in the active locale. Index cycles so it is testable: the
 * array keeps its stable length and numeric indexing (tests read `.length`, `.every` and `emoteLine`
 * directly), while each index resolves through the catalog at read time so a language switch is
 * picked up immediately.
 */
export const EMOTE_LINES: readonly string[] = new Proxy(Array.from({ length: EMOTE_LINE_COUNT }, () => ''), {
  get(target, prop, receiver) {
    if (typeof prop === 'string' && /^(?:0|[1-9]\d*)$/.test(prop)) {
      const i = Number(prop);
      if (i < EMOTE_LINE_COUNT) return t(EMOTE_KEYS[i]!);
    }
    return Reflect.get(target, prop, receiver);
  },
});

export function emoteLine(index: number): string {
  return EMOTE_LINES[Math.abs(index) % EMOTE_LINES.length]!;
}

/** The greeting shown right after naming: reacts to the name the player chose. */
export function namedGreeting(name: string, index: number): string {
  const n = name.trim() || t('ui.reveal.greeting.fallbackName');
  const emote = emoteLine(index + 1);
  return index % 2 === 0 ? t('ui.reveal.greeting.even', { name: n, emote }) : t('ui.reveal.greeting.odd', { name: n, emote });
}

// ───────────────────────────────────────────── hatch reveal (videos 18, 28, 5, 9/12)

export interface HatchBeat {
  creatureName: string;
  variantLabel: string;
  rarity: string;
  rarityRank: number;
  firstOfKind: boolean;
  /** extra flourish is earned by rarity (video 5), never random */
  flourish: boolean;
}

export function hatchCard(creature: { name: string; variant: string; rarity: string }, variantLabel: string, rank: number, firstOfKind: boolean): HatchBeat {
  return {
    creatureName: creature.name,
    variantLabel,
    rarity: creature.rarity,
    rarityRank: rank,
    firstOfKind,
    flourish: rank >= 2 || firstOfKind && rank >= 1,
  };
}

// ───────────────────────────────────────────── misc

export function placementCellKey(col: number, row: number): string {
  return `${col},${row}`;
}

/** Dock definition; ids are stable, labels are localized getters evaluated on every read. */
export const DOCK = [
  { id: 'eggs', get label(): string { return t('ui.nav.eggs'); } },
  { id: 'collection', get label(): string { return t('ui.nav.collection'); } },
  { id: 'shop', get label(): string { return t('ui.nav.shop'); } },
  { id: 'habitat', get label(): string { return t('ui.nav.habitat'); } },
  { id: 'settings', get label(): string { return t('ui.nav.settings'); } },
] as const;

/** Wishes (the gacha machines) join the dock only when a configured gacha runtime exists (isolated trial profile today). */
export const WISHES_DOCK = { id: 'wishes', get label(): string { return t('ui.nav.wishes'); } } as const;
export type PanelId = (typeof DOCK)[number]['id'] | typeof WISHES_DOCK.id;

/** Localized dock label for a stable destination id. */
export function dockLabel(id: 'home' | PanelId | 'journal'): string {
  switch (id) {
    case 'home': return t('ui.nav.home');
    case 'journal': return t('ui.nav.journal');
    case 'eggs': return t('ui.nav.eggs');
    case 'wishes': return t('ui.nav.wishes');
    case 'collection': return t('ui.nav.collection');
    case 'habitat': return t('ui.nav.habitat');
    case 'shop': return t('ui.nav.shop');
    case 'settings': return t('ui.nav.settings');
  }
}

/** One calm sentence for a pity counter: what is guaranteed and how close it is. */
export function pityCopy(rarityLabel: string, threshold: number, closeIn: number): string {
  if (closeIn <= 1) return t('ui.wishes.pity.next', { rarity: rarityLabel });
  return t('ui.wishes.pity.within', { rarity: rarityLabel, closeIn, threshold });
}

/** The result line the player reads after a draw. Honest about duplicates: kept copies stay, recycled ones pay Stardust. */
export function drawOutcomeCopy(r: { duplicate: boolean; kept: boolean; stardustReturned: number; guarantee: string | null }, kind: 'creature' | 'habitat' | 'style', rarityLabel: string): string {
  void rarityLabel;
  const parts: string[] = [];
  if (kind === 'creature') {
    parts.push(r.duplicate ? t('ui.wishes.outcome.creatureDuplicate') : t('ui.wishes.outcome.creatureNew'));
  } else if (!r.duplicate) parts.push(t('ui.wishes.outcome.newCollection'));
  else if (r.kept) parts.push(t('ui.wishes.outcome.spareKept'));
  else parts.push(t('ui.wishes.outcome.recycled', { amount: formatResource(r.stardustReturned, 'stardust') }));
  if (r.guarantee) {
    const label = rarityName(r.guarantee, r.guarantee);
    parts.push(t('ui.wishes.outcome.guarantee', { rarity: label.charAt(0).toUpperCase() + label.slice(1) }));
  }
  return parts.join(' ');
}

export function qualityChoices(): { value: 'eco' | 'balanced' | 'high'; label: string; hint: string }[] {
  return [
    { value: 'eco', label: t('ui.settings.qualityChoice.eco.label'), hint: t('ui.settings.qualityChoice.eco.hint') },
    { value: 'balanced', label: t('ui.settings.qualityChoice.balanced.label'), hint: t('ui.settings.qualityChoice.balanced.hint') },
    { value: 'high', label: t('ui.settings.qualityChoice.high.label'), hint: t('ui.settings.qualityChoice.high.hint') },
  ];
}

/** User-configurable frame caps (Bible 16 §8): auto follows the adaptive power policy; otherwise a hard ceiling. */
export function frameLimitChoices(): { value: 'auto' | '60' | '30' | '15'; label: string; hint: string }[] {
  return [
    { value: 'auto', label: t('ui.settings.frameLimit.auto.label'), hint: t('ui.settings.frameLimit.auto.hint') },
    { value: '60', label: '60', hint: t('ui.settings.frameLimit.60.hint') },
    { value: '30', label: '30', hint: t('ui.settings.frameLimit.30.hint') },
    { value: '15', label: '15', hint: t('ui.settings.frameLimit.15.hint') },
  ];
}

// ───────────────────────────────────────────── settings: calm, progressive disclosure

export const SETTINGS_TABS = [
  { id: 'graphics', get label(): string { return t('ui.settings.tab.graphics'); } },
  { id: 'framerate', get label(): string { return t('ui.settings.tab.framerate'); } },
  { id: 'window', get label(): string { return t('ui.settings.tab.window'); } },
  { id: 'language', get label(): string { return t('ui.settings.tab.language'); } },
] as const;

export type SettingsTabId = (typeof SETTINGS_TABS)[number]['id'];

export interface EffectiveStatusInput {
  mode: string;
  effectiveFps: number;
  presetLabel: string;
  graphicsLabel: string;
  eased?: boolean;
}

export interface EffectiveStatusCopy {
  mode: string;
  /** full mode phrase for assistive copy */
  modeLabel: string;
  /** compact visible phrase that fits the 260 px companion sheet */
  shortLabel: string;
  presetLabel: string;
  graphicsLabel: string;
  eased: boolean;
  /** " preset · graphics" facts that accompany the short mode label */
  facts: string;
  /** complete one-line status used as the accessible label and tooltip */
  full: string;
}

/** Plain-language effective state for the Settings status strip (keeps the original 'Now: …' wording accessible). */
export function effectiveStatus(input: EffectiveStatusInput): EffectiveStatusCopy {
  const eased = !!input.eased;
  const fps = input.effectiveFps;
  const modeLabel = input.mode === 'hidden'
    ? t('ui.settings.status.mode.hidden')
    : input.mode === 'unfocused'
      ? t('ui.settings.status.mode.unfocused', { fps })
      : t('ui.settings.status.mode.focused', { fps });
  const shortLabel = input.mode === 'hidden'
    ? t('ui.settings.status.short.hidden')
    : input.mode === 'unfocused'
      ? t('ui.settings.status.short.unfocused', { fps })
      : t('ui.settings.status.short.focused', { fps });
  const easedParam = eased ? 'yes' : 'no';
  const facts = t('ui.settings.status.facts', { preset: input.presetLabel, graphics: input.graphicsLabel, eased: easedParam });
  const full = t('ui.settings.status.full', { mode: modeLabel, preset: input.presetLabel, graphics: input.graphicsLabel, eased: easedParam });
  return { mode: input.mode, modeLabel, shortLabel, presetLabel: input.presetLabel, graphicsLabel: input.graphicsLabel, eased, facts, full };
}

/** One-line selected-quality summary; longer explanations sit behind a 'What changes?' disclosure. */
export function qualitySummary(quality: string): string {
  switch (quality) {
    case 'low': return t('ui.settings.quality.summary.low');
    case 'medium': return t('ui.settings.quality.summary.medium');
    case 'high': return t('ui.settings.quality.summary.high');
    default: return '';
  }
}

/** Feel of a focused frame cap, in words rather than a technical paragraph. */
export function fpsFeelLabel(fps: number): string {
  switch (fps) {
    case 15: return t('ui.settings.fpsFeel.15');
    case 22: return t('ui.settings.fpsFeel.22');
    case 30: return t('ui.settings.fpsFeel.30');
    case 60: return t('ui.settings.fpsFeel.60');
    default: return t('ui.common.fps', { fps: formatNumber(fps) });
  }
}

// ───────────────────────────────────────────── habitat: friendly names and calm grouping

export const COLLECTION_TABS = [
  { id: 'critters', get label(): string { return t('ui.nav.tab.critters'); } },
  { id: 'journal', get label(): string { return t('ui.nav.tab.journal'); } },
] as const;
export type CollectionTabId = (typeof COLLECTION_TABS)[number]['id'];

/** A journal date in everyday words: "Today, 9:12 AM", "Yesterday, 9:12 AM", or "Dec 3". */
export function journalWhen(at: number, now: number): string {
  return formatRelativeDay(at, now);
}

export const HABITAT_TABS = [
  { id: 'tiles', get label(): string { return t('ui.habitat.tab.tiles'); } },
  { id: 'decorations', get label(): string { return t('ui.habitat.tab.decorations'); } },
  { id: 'looks', get label(): string { return t('ui.habitat.tab.looks'); } },
] as const;

export type HabitatTabId = (typeof HABITAT_TABS)[number]['id'];

export interface ObjectLookDefinition {
  label?: string;
  variants?: Record<string, { label?: string }>;
}

/** Structural slice of content.objects.objects — keeps this module pure and easy to test. */
export type ObjectLookup = Record<string, ObjectLookDefinition | undefined>;

/** 'meadow_west' → 'Meadow West'. Used only for ids that have no authored label. */
export function humanizeSlug(raw: string | null | undefined): string {
  const text = String(raw ?? '').replace(/[:_\-.]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  return text.replace(/(^|\s)([a-z])/g, (_, lead: string, ch: string) => lead + ch.toUpperCase());
}

/** Authored labels pass through unchanged; slug-like ids are humanised and internal art codes are rejected. */
export function readableLabel(raw: string | null | undefined): string {
  const text = String(raw ?? '').trim();
  if (!text) return '';
  if (/^[A-Z]{2,}-\d+[a-z]?$/.test(text)) return '';
  if (/^[a-z][a-z0-9]*(?:[_:.\-][a-z0-9]+)*$/.test(text)) return humanizeSlug(text);
  return text;
}

const SLOT_DIRECTION_KEYS: Record<string, TranslationKey> = {
  n: 'ui.common.direction.n', ne: 'ui.common.direction.ne', e: 'ui.common.direction.e', se: 'ui.common.direction.se',
  s: 'ui.common.direction.s', sw: 'ui.common.direction.sw', w: 'ui.common.direction.w', nw: 'ui.common.direction.nw', c: 'ui.common.direction.c',
};

export function slotDirection(code: string): string {
  const key = String(code ?? '').trim().toLowerCase();
  const message = SLOT_DIRECTION_KEYS[key];
  return message ? t(message) : humanizeSlug(code);
}

/** Friendly place name for a prop-slot place id (scene tile id): catalog `place.<id>.name`, else humanised. */
export function placeName(placeId: string): string {
  const id = String(placeId ?? '').trim();
  if (!id) return '';
  return messageText(`place.${id}.name`, humanizeSlug(id));
}

/** 'meadow_west:nw' → 'Meadow West · North-west'. Never shows a raw tile:slot key to the player. */
export function slotLocationLabel(slotId: string, placeLookup: (id: string) => string = placeName): string {
  const raw = String(slotId ?? '').trim();
  if (!raw) return '';
  const cut = raw.lastIndexOf(':');
  if (cut <= 0 || cut === raw.length - 1) return placeLookup(raw);
  const place = placeLookup(raw.slice(0, cut));
  const where = slotDirection(raw.slice(cut + 1));
  return place ? t('ui.common.location', { place, direction: where }) : where;
}

export function tileSpotLabel(col: number, row: number): string {
  return t('ui.habitat.tiles.spot', { column: col + 1, row: row + 1 });
}

export interface TileGroupEntry {
  tile: OwnedRewardView;
  spot: { id: string; col: number; row: number } | null;
}

export interface TileGroup {
  key: string;
  label: string;
  entries: TileGroupEntry[];
  total: number;
  placedCount: number;
  inventoryCount: number;
  summary: string;
}

/** Localized display name for an owned tile: stable `nameKey` first, then the tile reward / unlock catalog, then legacy label. */
export function ownedTileLabel(tile: OwnedRewardView): string {
  const legacy = readableLabel(tile.label) || t('ui.habitat.tiles.fallback');
  const keyed = keyedText(tile, 'nameKey', '');
  if (keyed) return keyed;
  const byReward = messageText(`tile_reward.${tile.definition}.name`, '');
  if (byReward) return byReward;
  const byUnlock = messageText(`tile_unlock.${tile.definition}.name`, '');
  if (byUnlock) return byUnlock;
  return legacy;
}

/** Collapse repeated tile names into one calm row per kind, while every instance keeps its own placement state. */
export function groupOwnedTiles(tiles: readonly OwnedRewardView[], placedTiles: readonly { id: string; col: number; row: number }[]): TileGroup[] {
  const groups = new Map<string, TileGroup>();
  for (const tile of tiles) {
    if (tile.kind !== 'tile') continue;
    const label = ownedTileLabel(tile);
    // Stable fold identity: the first definition in this group (never the localized label).
    const stableKey = tile.definition || tile.id;
    let group = groups.get(label);
    if (!group) {
      group = { key: stableKey, label, entries: [], total: 0, placedCount: 0, inventoryCount: 0, summary: '' };
      groups.set(label, group);
    }
    const found = placedTiles.find((entry) => entry.id === tile.id);
    const spot = found ? { id: found.id, col: found.col, row: found.row } : null;
    group.entries.push({ tile, spot });
    group.total++;
    if (spot) group.placedCount++;
    else group.inventoryCount++;
  }
  for (const group of groups.values()) {
    group.summary = group.inventoryCount === 0
      ? t('ui.habitat.group.allPlaced')
      : group.placedCount === 0
        ? t('ui.habitat.group.inventory')
        : t('ui.habitat.group.mixed', { placed: group.placedCount, inventory: group.inventoryCount });
  }
  return [...groups.values()];
}

export interface SlotLookOption { slotId: string; object: string; variant: string; options: readonly string[]; }

export interface LookOption { value: string; label: string; }

export interface LookSpot {
  slotId: string;
  object: string;
  variant: string;
  variantLabel: string;
  /** friendly place + direction, e.g. 'Meadow West · North-west' */
  placeLabel: string;
  options: LookOption[];
}

export interface LookGroup {
  object: string;
  label: string;
  spots: LookSpot[];
  /** current looks at a glance, e.g. 'Leafy ×4' or 'Buttercup ×2 · Lilac ×1' */
  summary: string;
}

/** Group the restylable built-in decorations by object, with authored names for objects, variants and places. */
export function groupDecorationLooks(
  slots: readonly SlotLookOption[],
  objects: ObjectLookup,
  occupiedSlots: readonly string[] = [],
): LookGroup[] {
  const occupied = new Set(occupiedSlots);
  const groups = new Map<string, { object: string; label: string; spots: LookSpot[]; counts: Map<string, number> }>();
  for (const slot of slots) {
    if (slot.options.length < 2 || occupied.has(slot.slotId)) continue;
    const def = objects[slot.object];
    const objectLabel = messageText(`object.${slot.object}.name`, readableLabel(def?.label) || humanizeSlug(slot.object) || t('ui.habitat.looks.fallback'));
    let group = groups.get(slot.object);
    if (!group) {
      group = { object: slot.object, label: objectLabel, spots: [], counts: new Map() };
      groups.set(slot.object, group);
    }
    const variantLabel = messageText(
      `object.${slot.object}.variant.${slot.variant}.name`,
      readableLabel(def?.variants?.[slot.variant]?.label) || humanizeSlug(slot.variant) || t('ui.collection.skin.originalLook'),
    );
    const options: LookOption[] = slot.options.map((value) => ({
      value,
      label: messageText(`object.${slot.object}.variant.${value}.name`, readableLabel(def?.variants?.[value]?.label) || humanizeSlug(value) || value),
    }));
    group.spots.push({ slotId: slot.slotId, object: slot.object, variant: slot.variant, variantLabel, placeLabel: slotLocationLabel(slot.slotId), options });
    group.counts.set(variantLabel, (group.counts.get(variantLabel) ?? 0) + 1);
  }
  return [...groups.values()].map((group) => ({
    object: group.object,
    label: group.label,
    spots: group.spots,
    summary: [...group.counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([label, count]) => `${label} ×${count}`)
      .join(' · '),
  }));
}

export interface WorldStatusRow {
  id: 'unlocked' | 'occupied' | 'empty' | 'available' | 'active' | 'next';
  label: string;
  value: string;
}

/**
 * Player-facing world counters, one row per distinct concept: owned land, currently placed tiles, empty owned land,
 * owned-but-unplaced tiles, active monsters vs the tile-derived maximum, and the next capacity group.
 */
export function worldStatusRows(c: CapacityView): WorldStatusRow[] {
  return [
    { id: 'unlocked', label: t('ui.habitat.world.unlocked'), value: formatNumber(c.unlockedLandSlots) },
    { id: 'occupied', label: t('ui.habitat.world.occupied'), value: formatNumber(c.occupiedLandSlots) },
    { id: 'empty', label: t('ui.habitat.world.empty'), value: formatNumber(c.emptyLandSlots) },
    { id: 'available', label: t('ui.habitat.world.available'), value: formatNumber(c.availableInventoryTiles) },
    { id: 'active', label: t('ui.habitat.world.active'), value: t('ui.habitat.world.activeValue', { active: c.activeMonsters, max: c.maxActiveMonsters }) },
    { id: 'next', label: t('ui.habitat.world.next'), value: formatNumber(c.nextMonsterCapacity) },
  ];
}

/** The localized next-step guidance for the current land/inventory/capacity state. */
export function worldGuidance(c: CapacityView): string {
  return keyedMessage(c, 'fullMessageRef', c.fullMessage);
}

/** Label for the existing land-expansion action (slots only; never monster capacity by itself). */
export function expandLandLabel(offer: NonNullable<CapacityView['nextExpansion']>): string {
  return t('ui.habitat.world.expand', { amount: formatResource(offer.cost, 'dew', { compact: true }) });
}

// ───────────────────────────────────────────── V02 Premium Cozy Toybox: layout tiers, navigation, collection filters

/** Home (the living diorama, no panel) and Journal (the Collection journal page) join the dock beside the panels. */
export const HOME_DOCK = { id: 'home', get label(): string { return t('ui.nav.home'); } } as const;
export const JOURNAL_DOCK = { id: 'journal', get label(): string { return t('ui.nav.journal'); } } as const;

/** Each screen's accent identity and illustrated icon (Bible-free presentation data, used by the shared design system). */
export const PANEL_IDENTITY: Record<string, { icon: string; accent: 'peach' | 'pink' | 'sage' | 'blue' | 'lavender' | 'honey' | 'cocoa' }> = {
  home: { icon: 'home', accent: 'peach' },
  eggs: { icon: 'eggs', accent: 'peach' },
  wishes: { icon: 'wishes', accent: 'pink' },
  collection: { icon: 'collection', accent: 'lavender' },
  journal: { icon: 'journal', accent: 'cocoa' },
  habitat: { icon: 'habitat', accent: 'sage' },
  shop: { icon: 'shop', accent: 'honey' },
  settings: { icon: 'settings', accent: 'blue' },
};

export type LayoutTier = 'mini' | 'standard' | 'max';

/**
 * The layout that matches the window. The player picks fixed presets (Mini 480×460, Standard 640×600, Max 960×720);
 * each has its own designed layout. Sizes between presets (benchmarks, a display that forced a step-down) take the
 * nearest smaller layout so nothing is ever laid out for more room than it has.
 */
export function layoutTier(width: number, height: number): LayoutTier {
  if (width >= 900 && height >= 680) return 'max';
  if (width >= 600 && height >= 560) return 'standard';
  return 'mini';
}

/** The next preset when the window control is pressed (Mini → Standard → Max → Mini). */
export function nextPresetId(ids: readonly string[], active: string | null): string | null {
  if (!ids.length) return null;
  const at = active ? ids.indexOf(active) : -1;
  return ids[(at + 1) % ids.length] ?? ids[0]!;
}

export type CollectionFilter = 'all' | 'owned' | 'undiscovered' | 'awake' | 'resting' | `family:${string}` | `rarity:${string}`;

/** Does a catalog slot pass the filter? Awake/resting are about owned friends, so a slot passes when one of its friends does. */
export function slotMatches(slot: CollectionSlot, filter: CollectionFilter, friends: readonly { species: string; variant: string; active: boolean }[] = []): boolean {
  if (filter === 'all') return true;
  if (filter === 'owned') return slot.discovered;
  if (filter === 'undiscovered') return !slot.discovered;
  if (filter === 'awake' || filter === 'resting') return friends.some((f) => f.variant === slot.variant && f.species === slot.species && f.active === (filter === 'awake'));
  if (filter.startsWith('family:')) return slot.species === filter.slice(7);
  if (filter.startsWith('rarity:')) return slot.rarity === filter.slice(7);
  return true;
}

/** Does an owned friend pass the filter? Catalog-only filters (owned, undiscovered) keep every friend. */
export function friendMatches(friend: { species: string; rarity: string; active: boolean }, filter: CollectionFilter): boolean {
  if (filter === 'awake') return friend.active;
  if (filter === 'resting') return !friend.active;
  if (filter === 'undiscovered') return false;
  if (filter.startsWith('family:')) return friend.species === filter.slice(7);
  if (filter.startsWith('rarity:')) return friend.rarity === filter.slice(7);
  return true;
}

/** Families present in the catalog, in first-seen order, with found/total counts for the filter chips. */
export function familyCounts(slots: readonly CollectionSlot[]): { species: string; found: number; total: number }[] {
  const out = new Map<string, { species: string; found: number; total: number }>();
  for (const s of slots) {
    const f = out.get(s.species) ?? { species: s.species, found: 0, total: 0 };
    f.total++;
    if (s.discovered) f.found++;
    out.set(s.species, f);
  }
  return [...out.values()];
}

/** Rarity shown as 1–5 small stars by its economy order (common = 1). Unknown rarities read as one star. */
export function rarityStars(rarity: string, orders: Record<string, number>): number {
  const o = orders[rarity];
  return o === undefined ? 1 : Math.max(1, Math.min(5, o + 1));
}

// ───────────────────────────────────────────── About & Updates (Settings → Window)
//
// Pure data contracts for the optional desktop bridge (`window.pbDesktop`) and the tiny copy/formatting
// helpers the About section renders. The DOM and async flows live in index.ts; everything here is a pure
// function of its input + the active locale, so tests can cover every update state Node-pure.

/** Update states reported by the desktop shell. */
export type UpdateState = 'unconfigured' | 'idle' | 'checking' | 'up-to-date' | 'available' | 'downloading' | 'ready-to-install' | 'error' | 'unsupported';

/** Renderer-local action phases layered on top of the shell's `UpdateStatus`. */
export type AboutUpdatePhase = 'idle' | 'checking' | 'installing' | 'installed';

/** What the About section shows: the shell states plus the local in-flight/finished install phases. */
export type AboutUpdateVisualState = UpdateState | 'installing' | 'installed';

/** Installed app details from `window.pbDesktop.getAppInfo()`. */
export interface AppInfo {
  appName: string;
  version: string;
  /** e.g. 'stable' | 'local' | 'development' — shown only through localized channel copy. */
  channel: string;
  packaged: boolean;
  saveSchemaVersion: number;
  contentVersion: string;
  /** User-data folder for display only; never an identifier. */
  savePath?: string;
}

/** Update status from `checkForUpdates()` / `onUpdateStatus`. Raw `error` / `message` never enter the primary copy. */
export interface UpdateStatus {
  state: UpdateState;
  currentVersion: string;
  latestVersion?: string;
  releaseNotes?: string;
  /** 0..100 while downloading. */
  progress?: number;
  error?: string;
  /** Optional host-provided detail (kept out of the primary copy; the UI owns its localized states). */
  message?: string;
  checkedAt?: string;
}

/** What a save backup contains, as summarized by the shell before/after an import. */
export interface BackupSummary {
  appVersion?: string;
  saveSchemaVersion?: number;
  savedAt?: string;
  playerId?: string;
  points?: number;
  creatures?: number;
  tiles?: number;
  objects?: number;
  skins?: number;
}

const UPDATE_STATE_IDS: readonly UpdateState[] = ['unconfigured', 'idle', 'checking', 'up-to-date', 'available', 'downloading', 'ready-to-install', 'error', 'unsupported'];

/** Narrow an arbitrary value to a known shell update state. */
export function isUpdateState(value: unknown): value is UpdateState {
  return typeof value === 'string' && (UPDATE_STATE_IDS as readonly string[]).includes(value);
}

/** Trim/collapse untrusted single-line display text (versions, channels) to a bounded length; empty when not a string. */
export function aboutVersionText(value: unknown, max = 48): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

/** Localized version line: `Version 0.2.0` / `เวอร์ชัน 0.2.0`, or a localized "unavailable" fallback. */
export function aboutVersionLabel(version: unknown): string {
  const v = aboutVersionText(version);
  return v ? t('ui.settings.about.version', { version: v }) : t('ui.settings.about.versionUnknown');
}

/** Localized release-channel label; unknown/beta/local/dev ids never leak raw technical text into the cozy view. */
export function aboutChannelLabel(channel: unknown): string {
  const id = aboutVersionText(channel, 24).toLowerCase();
  if (!id) return '';
  if (id === 'stable') return t('ui.settings.about.channel.stable');
  if (id === 'beta') return t('ui.settings.about.channel.beta');
  if (id === 'local') return t('ui.settings.about.channel.local');
  if (id === 'development' || id === 'dev') return t('ui.settings.about.channel.development');
  return t('ui.settings.about.channel.other');
}

export interface AboutUpdateInput {
  /** Last status from the shell (resolved result or pushed event); null before any check. */
  status: UpdateStatus | null;
  /** Local action phase: a check or install is in flight / just finished. */
  phase?: AboutUpdatePhase;
  /** The last `installUpdate()` call failed (localized install-failure copy instead of a check failure). */
  installFailed?: boolean;
}

export interface AboutUpdateCopy {
  state: AboutUpdateVisualState;
  tone: 'neutral' | 'busy' | 'good' | 'attention' | 'error';
  /** Localized primary status line (the UI never renders raw `status.error` / `status.message` here). */
  text: string;
  /** Localized secondary guidance/reassurance, or '' when the primary line says it all. */
  hint: string;
  /** 0..100 while downloading with a known percentage; null otherwise (bar hidden or indeterminate). */
  progress: number | null;
  canCheck: boolean;
  /** Show the install action (available / ready / downloading / installing / retry after a failed install). */
  showInstall: boolean;
  /** Install action must be disabled (not offered, already downloading/installing, or done). */
  installDisabled: boolean;
  /** Localized install-button label for the current state. */
  installLabel: string;
  /** Localized release notes (available/ready/downloading/installing only), or ''. */
  releaseNotes: string;
  /** Localized "What's new…" heading, or '' when there are no notes. */
  releaseNotesTitle: string;
}

/**
 * Derive the whole About update block from the shell status + local phase. User-controlled: an available
 * update never installs itself, a failed check/install gets calm localized copy + retry, and no state
 * claims an update was installed before the shell reports success (`installed` is only entered after
 * `installUpdate()` resolves `{ ok: true }`).
 */
export function aboutUpdateCopy(input: AboutUpdateInput): AboutUpdateCopy {
  const status = input.status && typeof input.status === 'object' ? input.status : null;
  const phase: AboutUpdatePhase = input.phase === 'checking' || input.phase === 'installing' || input.phase === 'installed' ? input.phase : 'idle';
  const installFailed = !!input.installFailed;
  const bridgeState: UpdateState = status && isUpdateState(status.state) ? status.state : 'idle';

  let state: AboutUpdateVisualState;
  if (phase === 'installed') state = 'installed';
  else if (phase === 'installing') state = installFailed ? 'error' : bridgeState === 'downloading' ? 'downloading' : 'installing';
  else if (installFailed) state = 'error';
  else if (phase === 'checking' && (bridgeState === 'idle' || bridgeState === 'checking' || bridgeState === 'error' || bridgeState === 'unsupported' || bridgeState === 'unconfigured')) state = 'checking';
  else state = bridgeState;

  const latestVersion = aboutVersionText(status?.latestVersion);
  const rawProgress = state === 'downloading' && typeof status?.progress === 'number' && Number.isFinite(status.progress)
    ? Math.round(Math.max(0, Math.min(100, status.progress)))
    : null;
  const showsNotes = state === 'available' || state === 'ready-to-install' || state === 'downloading' || state === 'installing';
  const releaseNotes = showsNotes && typeof status?.releaseNotes === 'string'
    ? status.releaseNotes.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, 4000)
    : '';
  const releaseNotesTitle = releaseNotes
    ? latestVersion ? t('ui.settings.about.releaseNotes.titleVersion', { version: latestVersion }) : t('ui.settings.about.releaseNotes.title')
    : '';

  const tone: AboutUpdateCopy['tone'] = state === 'error'
    ? 'error'
    : state === 'up-to-date' || state === 'installed'
      ? 'good'
      : state === 'checking' || state === 'downloading' || state === 'installing'
        ? 'busy'
        : state === 'available' || state === 'ready-to-install'
          ? 'attention'
          : 'neutral';
  const offerInstall = bridgeState === 'available' || bridgeState === 'ready-to-install';
  const showInstall = state !== 'installed' && (offerInstall || state === 'downloading' || state === 'installing');
  const installDisabled = !offerInstall || state === 'downloading' || state === 'installing' || state === 'installed';
  const installLabel = state === 'downloading'
    ? t('ui.settings.about.action.downloading')
    : state === 'installing'
      ? t('ui.settings.about.action.installing')
      : t('ui.settings.about.action.install');

  let text: string;
  let hint = '';
  switch (state) {
    case 'checking':
      text = t('ui.settings.about.update.checking');
      break;
    case 'up-to-date':
      text = t('ui.settings.about.update.upToDate');
      break;
    case 'available':
      text = latestVersion ? t('ui.settings.about.update.available', { version: latestVersion }) : t('ui.settings.about.update.availableGeneric');
      hint = t('ui.settings.about.update.installHint');
      break;
    case 'ready-to-install':
      text = latestVersion ? t('ui.settings.about.update.ready', { version: latestVersion }) : t('ui.settings.about.update.readyGeneric');
      hint = t('ui.settings.about.update.installHint');
      break;
    case 'downloading':
      text = rawProgress !== null ? t('ui.settings.about.update.downloading', { percent: formatNumber(rawProgress) }) : t('ui.settings.about.update.downloadingGeneric');
      break;
    case 'installing':
      text = t('ui.settings.about.update.installing');
      break;
    case 'installed':
      text = t('ui.settings.about.update.installed');
      break;
    case 'error':
      text = installFailed ? t('ui.settings.about.update.installError') : t('ui.settings.about.update.error');
      hint = installFailed ? t('ui.settings.about.update.installErrorHint') : t('ui.settings.about.update.errorHint');
      break;
    case 'unconfigured':
      text = t('ui.settings.about.update.unconfigured');
      hint = t('ui.settings.about.update.unconfiguredHint');
      break;
    case 'unsupported':
      text = t('ui.settings.about.update.unsupported');
      hint = t('ui.settings.about.update.unsupportedHint');
      break;
    case 'idle':
    default:
      text = t('ui.settings.about.update.idle');
      break;
  }
  const canCheck = state !== 'checking' && state !== 'downloading' && state !== 'installing' && state !== 'installed';
  return { state, tone, text, hint, progress: rawProgress, canCheck, showInstall, installDisabled, installLabel, releaseNotes, releaseNotesTitle };
}

export interface AboutBackupRow {
  id: 'saved' | 'appVersion' | 'creatures' | 'dew' | 'schema';
  label: string;
  value: string;
}

/**
 * Localized rows for the import-confirmation summary. Only fields the shell actually provided are shown;
 * the order puts "when/what app" first, then the cozy garden totals (creatures, dew), then the save format.
 * Deliberately just these five so the confirmation (warning + summary + actions) fits the Mini 480×460 sheet.
 */
export function aboutBackupRows(summary: BackupSummary | null | undefined): AboutBackupRow[] {
  const s = summary && typeof summary === 'object' ? summary : {};
  const rows: AboutBackupRow[] = [];
  const savedRaw = typeof s.savedAt === 'string' ? s.savedAt.trim() : '';
  if (savedRaw) {
    const ms = Date.parse(savedRaw);
    if (Number.isFinite(ms)) {
      try {
        const when = formatDateTime(new Date(ms));
        if (when) rows.push({ id: 'saved', label: t('ui.settings.about.summary.saved'), value: when });
      } catch { /* an unparseable date is simply left out of the summary */ }
    }
  }
  const appVersion = aboutVersionText(s.appVersion, 32);
  if (appVersion) rows.push({ id: 'appVersion', label: t('ui.settings.about.summary.appVersion'), value: appVersion });
  const count = (value: unknown): string => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? formatNumber(Math.floor(value)) : '';
  const creatures = count(s.creatures);
  if (creatures) rows.push({ id: 'creatures', label: t('ui.settings.about.summary.creatures'), value: creatures });
  const dew = count(s.points);
  if (dew) rows.push({ id: 'dew', label: t('ui.settings.about.summary.dew'), value: dew });
  if (typeof s.saveSchemaVersion === 'number' && Number.isFinite(s.saveSchemaVersion)) {
    rows.push({ id: 'schema', label: t('ui.settings.about.summary.schema'), value: formatNumber(s.saveSchemaVersion) });
  }
  return rows;
}
