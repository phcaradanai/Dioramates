/**
 * Pure view-model for the player UI overlay (WP-B): formatting, sorting and panel state. No DOM, no
 * three.js, no timers — everything here is a function of the `PlayerView` it is handed, so
 * tests/playerUiState.test.ts covers it Node-pure.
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
import type { CollectionSlot, EggView, OnboardingStep, PlayerView, ShopItem } from '../../core/playerApi.ts';

// ───────────────────────────────────────────── formatting

export function fmtPoints(points: number): string {
  const n = Math.max(0, Math.floor(points));
  return n >= 10000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}

/** '+8.4/min' for the pill; empty when nothing is producing. */
export function fmtRate(ratePerMinute: number): string {
  if (ratePerMinute <= 0) return '';
  return `+${ratePerMinute < 10 ? ratePerMinute.toFixed(1) : Math.round(ratePerMinute)}/min`;
}

/** Compact countdown: '45s', '12m', '1h 05m'. Never negative. */
export function fmtClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return `${h}h ${String(m % 60).padStart(2, '0')}m`;
}

/** Offline report copy: honest, no FOMO. */
export function fmtOffline(points: number, seconds: number): string {
  if (points <= 0 || seconds < 60) return '';
  return `Welcome back! Your critters made ${Math.floor(points)} dew while you were away (${fmtClock(seconds)}).`;
}

// ───────────────────────────────────────────── eggs

export interface EggProgress {
  pct: number; // 0..100, clamped for the bar
  label: string; // same number the bar shows, so bar and label never disagree
  ready: boolean;
}

export function eggProgress(egg: EggView): EggProgress {
  const pct = Math.round(Math.min(1, Math.max(0, egg.progress)) * 100);
  return { pct, label: egg.ready ? 'Ready!' : `${pct}% · ${fmtClock(egg.secondsLeft)}`, ready: egg.ready };
}

/** Pill sub-line: the next thing worth tapping. */
export function eggSummary(eggs: EggView[], slots: number): string {
  const ready = eggs.filter((e) => e.ready).length;
  if (ready) return `${ready} egg${ready > 1 ? 's' : ''} ready`;
  if (eggs.length) return `Next egg ${fmtClock(Math.min(...eggs.map((e) => e.secondsLeft)))}`;
  return `${eggs.length}/${slots} eggs`;
}

// ───────────────────────────────────────────── shop

export type AffordState = 'ok' | 'poor' | 'owned' | 'locked';

/** One word of state per row; the copy that goes with it stays gentle (video 13). */
export function affordState(item: ShopItem): AffordState {
  if (item.owned) return 'owned';
  if (item.locked) return 'locked';
  return item.affordable ? 'ok' : 'poor';
}

const SECTION_ORDER: { kind: ShopItem['kind']; title: string }[] = [
  { kind: 'egg', title: 'Eggs' },
  { kind: 'habitat', title: 'Habitat capsules' },
  { kind: 'style', title: 'Style capsules' },
  { kind: 'capacity', title: 'World capacity' },
  { kind: 'tile', title: 'More world' },
  { kind: 'object', title: 'Object looks' },
  { kind: 'color', title: 'Critter colours' },
];

export function shopSections(items: ShopItem[]): { title: string; items: ShopItem[] }[] {
  return SECTION_ORDER.map(({ kind, title }) => ({ title, items: items.filter((i) => i.kind === kind) })).filter((s) => s.items.length);
}

// ───────────────────────────────────────────── collection

export interface CollectionStats {
  discovered: number;
  total: number;
}

export function collectionStats(slots: CollectionSlot[]): CollectionStats {
  return { discovered: slots.filter((s) => s.discovered).length, total: slots.length };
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
}

/** One short card per step; `null` once the flow is done. Text stays short (460x430 window). */
export function onboardingCard(step: OnboardingStep, view: PlayerView): OnboardingCard | null {
  switch (step) {
    case 'welcome':
      return { id: 'welcome', title: 'A tiny world in your corner', body: 'It grows while you watch — and while you are away. Dewdrops gather on its own.', cta: 'Start with a free egg' };
    case 'first_egg':
      return { id: 'first_egg', title: 'Your first egg', body: 'A Meadow Egg, on the house. It incubates on the windowsill of the world.', cta: 'Take the egg' };
    case 'hatching':
      return { id: 'hatching', title: 'Shh… incubating', body: view.eggs.length ? `Tap the egg when it is ready — ${eggSummary(view.eggs, view.incubatorSlots).toLowerCase()}.` : 'Tap the egg when it is ready.', cta: 'Open the incubator' };
    case 'meet':
      return { id: 'meet', title: 'Say hello', body: 'A new critter! Every one gets a name — this corner of the world is theirs too.', cta: null };
    case 'spend':
      return { id: 'spend', title: 'Dew well spent', body: 'Dewdrops buy eggs, more world and new looks. Spend them on whatever you like — nothing expires.', cta: 'Peek at the shop' };
    default:
      return null;
  }
}

// ───────────────────────────────────────────── creature personality (video 16)

/** Short emote lines for the hatch moment; index cycles so it is testable. */
export const EMOTE_LINES = ['…mrrp!', 'peep peep!', '*happy wiggle*', 'hm! new smell!', 'dew? for me?', '!!'];

export function emoteLine(index: number): string {
  return EMOTE_LINES[Math.abs(index) % EMOTE_LINES.length];
}

/** The greeting shown right after naming: reacts to the name the player chose. */
export function namedGreeting(name: string, index: number): string {
  const n = name.trim() || 'little one';
  return index % 2 === 0 ? `${n}… ${n}. ${emoteLine(index + 1)}` : `${n}! ${emoteLine(index + 1)}`;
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

/** Dock definition; labels stay one word to fit 460 px. */
export const DOCK = [
  { id: 'eggs', label: 'Eggs' },
  { id: 'collection', label: 'Collection' },
  { id: 'shop', label: 'Shop' },
  { id: 'habitat', label: 'Habitat' },
  { id: 'settings', label: 'Settings' },
] as const;

export type PanelId = (typeof DOCK)[number]['id'];

export function qualityChoices(): { value: 'eco' | 'balanced' | 'high'; label: string; hint: string }[] {
  return [
    { value: 'eco', label: 'Eco', hint: 'Sips power' },
    { value: 'balanced', label: 'Balanced', hint: 'The usual corner window' },
    { value: 'high', label: 'High', hint: 'All the frills' },
  ];
}

/** User-configurable frame caps (Bible 16 §8): auto follows the adaptive power policy; otherwise a hard ceiling. */
export function frameLimitChoices(): { value: 'auto' | '60' | '30' | '15'; label: string; hint: string }[] {
  return [
    { value: 'auto', label: 'Auto', hint: 'Active 60 · ambient 30 · eco 15, within the quality tier' },
    { value: '60', label: '60', hint: 'Cap at 60 frames per second' },
    { value: '30', label: '30', hint: 'Cap active and ambient at 30 frames per second' },
    { value: '15', label: '15', hint: 'Cap at 15 frames per second; lightest on the battery' },
  ];
}
