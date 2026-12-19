/**
 * Journal, bonds and milestones (pure). Friendship is earned only through shared experience that really happened in
 * the live world (a creature does something, the player says hello, a creature hatches); nothing accrues while the
 * app is closed, nothing decays, nothing is a streak or a chore, and bonds never change income.
 * The rules (levels, points, texts, achievements) are supplied by the host: the trial profile today, never final balance.
 */
import {
  achievementEntryKey, celebrationKey, eventKey, friendshipLineKey, journalBlueprintMessageKey, journalBondLevelMessageKey, journalSnapshotMessageKey,
  JOURNAL_MESSAGE_HATCH_KEY, JOURNAL_MESSAGE_OFFLINE_KEY, JOURNAL_MESSAGE_PLOT_KEY, keySlug, momentLineKey,
} from '../i18n/content-keys.ts';

export const JOURNAL_VERSION = 1 as const;

/**
 * Structured localization reference emitted beside every generated English line: a stable catalog key plus plain
 * parameters (names, counts, ids — never pre-translated fragments). The English `text` stays byte-identical for legacy
 * saves/tests and for entries created before the catalogs existed; Thai (and any future language) renders `message`.
 */
/**
 * A structured message parameter is a plain data value. `names`/list values are raw strings (never pre-joined with an
 * English conjunction): the renderer joins them with the active locale's own grammar (`localizeMessageParams`), so
 * `{names}` in `celebration.*.line` reads naturally in Thai and English for one, two or many guests.
 */
export type LocalizedParamValue = string | number | readonly string[];
export interface LocalizedMessage {
  key: string;
  params?: Record<string, LocalizedParamValue>;
}

/** Bounds for persisted message refs, so a tampered save can never inflate the journal with arbitrary payloads. */
export const LOCALIZED_MESSAGE_LIMITS = { maxKey: 96, maxParams: 8, maxParamKey: 24, maxString: 240, maxListItems: 8 } as const;
const MESSAGE_KEY_RE = /^[a-z][A-Za-z0-9_]*(?:\.[a-z0-9][A-Za-z0-9_-]*)+$/;
const MESSAGE_PARAM_KEY_RE = /^[a-z][A-Za-z0-9]*$/;
const UNSAFE_PARAM_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Keep a structured message only when it is well formed and bounded. Malformed or tampered data is dropped entirely, so
 * the entry/snapshot falls back to its stored English `text`/`caption`; an old or hand-edited save never breaks.
 */
export function normalizeLocalizedMessage(raw: unknown): LocalizedMessage | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const r = raw as { key?: unknown; params?: unknown };
  if (typeof r.key !== 'string' || !r.key.length || r.key.length > LOCALIZED_MESSAGE_LIMITS.maxKey || !MESSAGE_KEY_RE.test(r.key)) return undefined;
  if (r.params === undefined) return { key: r.key };
  if (!r.params || typeof r.params !== 'object' || Array.isArray(r.params)) return undefined;
  const entries = Object.entries(r.params as Record<string, unknown>);
  if (entries.length > LOCALIZED_MESSAGE_LIMITS.maxParams) return undefined;
  const params: Record<string, LocalizedParamValue> = {};
  for (const [k, v] of entries) {
    if (!MESSAGE_PARAM_KEY_RE.test(k) || k.length > LOCALIZED_MESSAGE_LIMITS.maxParamKey || UNSAFE_PARAM_KEYS.has(k)) return undefined;
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) return undefined;
      params[k] = v;
    } else if (typeof v === 'string') {
      if (v.length > LOCALIZED_MESSAGE_LIMITS.maxString) return undefined;
      params[k] = v;
    } else if (Array.isArray(v)) {
      // Raw display-name lists only: bounded count/length, strings only. Each entry becomes a literal parameter, never
      // a key or code; arrays of objects/numbers/booleans are rejected so tampered saves fall back to the stored text.
      if (v.length > LOCALIZED_MESSAGE_LIMITS.maxListItems) return undefined;
      const items: string[] = [];
      for (const item of v) {
        if (typeof item !== 'string' || item.length > LOCALIZED_MESSAGE_LIMITS.maxString) return undefined;
        items.push(item);
      }
      params[k] = items;
    } else return undefined;
  }
  return { key: r.key, params };
}

export interface BondLevel { readonly id: string; readonly label: string; readonly at: number }
export interface MomentRule {
  /** Bond points when it happens (subject to cooldown). */
  readonly points: number;
  /** Seconds before the same kind can earn points again for one creature (default from rules). */
  readonly cooldownSeconds?: number;
  /** What it says about the creature when it keeps happening ("sniffing flowers"): moments sharing a phrase add up to a favourite thing. */
  readonly liking?: string;
  /** Biography line the first time; `{name}` is the creature's name. */
  readonly first: string;
  /** Biography line for the counts in `rules.repeatCounts`; `{name}` and `{n}` are filled in. */
  readonly again?: string;
}
export type AchievementWhen =
  | { readonly counter: string; readonly atLeast: number }
  | { readonly bondLevel: string; readonly creatures: number };
export interface AchievementRule { readonly id: string; readonly label: string; readonly description: string; readonly when: AchievementWhen }
export interface JournalRules {
  readonly levels: readonly BondLevel[];
  readonly defaultCooldownSeconds: number;
  readonly repeatCounts: readonly number[];
  /** Everyday (moment) biography lines per local day; first-times of a kind are never lost, only repeats are thinned. */
  readonly dailyMomentCap: number;
  readonly entryLimit: number;
  /** Bond points the hatch of a creature gives, and minutes of shared awake time per point. */
  readonly hatchPoints: number;
  readonly activeMinutesPerPoint: number;
  readonly moments: Readonly<Record<string, MomentRule>>;
  readonly achievements: readonly AchievementRule[];
  /** Friend-to-friend company: two awake friends who really spend time near each other (candidate wording and numbers). */
  readonly friendship?: FriendshipRule;
  /** Snapshot album bounds (candidate trial values). Manual images are never silently evicted; auto images are bounded. */
  readonly album?: AlbumRule;
}
export interface AlbumRule {
  /** Most manual snapshots kept; a manual snapshot beyond this is refused with a gentle reason, never overwritten. */
  readonly manualLimit: number;
  /** Most automatic snapshots kept; the oldest non-favourite auto snapshot makes room, favourites are protected. */
  readonly autoLimit: number;
  /** Largest accepted image data URL (characters). */
  readonly maxImageChars: number;
}
export interface FriendshipRule {
  /** Bond points each friend earns from a meeting (a small, slow extra on top of time with the player). */
  readonly points: number;
  /** How close (metres) two awake friends stay, and for how many seconds, to count as keeping each other company. */
  readonly rangeMeters: number;
  readonly dwellSeconds: number;
  /** Seconds before the same pair can have another recorded meeting. */
  readonly cooldownSeconds: number;
  /** Optional: at most one friendship biography line per this many seconds across all pairs (meetings, bond points and counters still count), so a big roster cannot bury the album. */
  readonly lineCooldownSeconds?: number;
  /** Biography lines; `{a}`, `{b}` are names, `{n}` the number of meetings. */
  readonly first: string;
  readonly again: string;
  /** Closeness of a pair by meetings, lowest first (at = meetings). */
  readonly levels: readonly { readonly label: string; readonly at: number }[];
  /** Hard bound on remembered friend-pairs. A full roster at the approved awake cap stays far below this. */
  readonly maxPairs?: number;
}

export type JournalEntryKind = 'moment' | 'hatch' | 'bond' | 'achievement' | 'plot' | 'event' | 'offline' | 'snapshot' | 'blueprint';
/** A rendered-scene memory: a real frame the player chose to keep (or opted into automatically). */
export interface SnapshotRecord {
  id: string;
  at: number;
  caption: string;
  /** Generated captions only: stable key + params (`snapshot.caption.*`); user-written captions have none. */
  captionMessage?: LocalizedMessage;
  /** data:image/(jpeg|png|webp);base64,... — the actual frame, bounded. */
  image: string;
  auto: boolean;
  favorite: boolean;
  width?: number;
  height?: number;
}
export interface JournalEntry {
  seq: number;
  at: number;
  kind: JournalEntryKind;
  creatureId?: string;
  text: string;
  /** Stable key + params for the same line as `text`; absent on legacy entries (the stored text is the memory). */
  message?: LocalizedMessage;
  favorite?: boolean;
  /** Snapshot entries only: the album image this line belongs to. Text stays if the image is let go. */
  snapshotId?: string;
}
export interface BondState { points: number; seen: Record<string, number>; last: Record<string, number> }
export interface JournalState {
  version: typeof JOURNAL_VERSION;
  nextSeq: number;
  entries: JournalEntry[];
  bonds: Record<string, BondState>;
  counters: Record<string, number>;
  achievements: Record<string, number>;
  /** Habitat theme id → time its blueprint was discovered (permanent; discovery is distinct from ownership). */
  discoveries: Record<string, number>;
  /** Bounded album of actual rendered frames. */
  snapshots: SnapshotRecord[];
}

export const newJournalState = (): JournalState => ({ version: JOURNAL_VERSION, nextSeq: 1, entries: [], bonds: {}, counters: {}, achievements: {}, discoveries: {}, snapshots: [] });

/** Fixed hard ceilings so a tampered save can never grow the journal without bound. */
export const JOURNAL_HARD_LIMITS = { maxBonds: 512, maxCounters: 8192, maxPairs: 512, maxSnapshots: 48, maxImageChars: 256000, maxCaption: 120 } as const;

const safeKey = (k: string) => k !== '__proto__' && k !== 'constructor' && k !== 'prototype';
const num = (n: unknown, d = 0) => (typeof n === 'number' && Number.isFinite(n) ? n : d);
const cleanMap = (raw: unknown, valid: (v: unknown) => boolean, map: (v: any) => any = (v) => v): Record<string, any> => {
  const out: Record<string, any> = Object.create(null);
  if (raw && typeof raw === 'object') for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (safeKey(k) && valid(v)) out[k] = map(v);
  return { ...out };
};

const ENTRY_KINDS = ['moment', 'hatch', 'bond', 'achievement', 'plot', 'event', 'offline', 'snapshot', 'blueprint'] as const;
const IMAGE_DATA_URL = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;

/** Keep snapshot images that are real, bounded raster data URLs; drop anything else without rejecting the save. */
export function normalizeSnapshots(raw: unknown, maxImageChars: number = JOURNAL_HARD_LIMITS.maxImageChars): SnapshotRecord[] {
  if (!Array.isArray(raw)) return [];
  const out: SnapshotRecord[] = [];
  const seen = new Set<string>();
  for (const s of raw) {
    const x = s as Partial<SnapshotRecord> | null;
    if (!x || typeof x.id !== 'string' || !safeKey(x.id) || seen.has(x.id)) continue;
    if (typeof x.image !== 'string' || x.image.length > Math.min(maxImageChars, JOURNAL_HARD_LIMITS.maxImageChars) || !IMAGE_DATA_URL.test(x.image)) continue;
    if (typeof x.at !== 'number' || !Number.isFinite(x.at)) continue;
    seen.add(x.id);
    const captionMessage = normalizeLocalizedMessage(x.captionMessage);
    out.push({
      id: x.id, at: x.at, caption: (typeof x.caption === 'string' ? x.caption : '').slice(0, JOURNAL_HARD_LIMITS.maxCaption), image: x.image, auto: x.auto === true, favorite: x.favorite === true,
      ...(captionMessage ? { captionMessage } : {}),
      ...(typeof x.width === 'number' && Number.isFinite(x.width) && x.width > 0 ? { width: Math.min(8192, Math.round(x.width)) } : {}),
      ...(typeof x.height === 'number' && Number.isFinite(x.height) && x.height > 0 ? { height: Math.min(8192, Math.round(x.height)) } : {}),
    });
  }
  return out.slice(-JOURNAL_HARD_LIMITS.maxSnapshots);
}

/** Drop the least-connected friend pairs once the remembered-pair bound is exceeded (ties: lexical, deterministic). */
export function pruneFriendPairs(state: JournalState, maxPairs: number = JOURNAL_HARD_LIMITS.maxPairs): number {
  const pairs = Object.keys(state.counters).filter((k) => k.startsWith('pair:')).sort((a, b) => num(state.counters[b]) - num(state.counters[a]) || a.localeCompare(b));
  if (pairs.length <= maxPairs) return 0;
  let removed = 0;
  for (const k of pairs.slice(maxPairs)) { delete state.counters[k]; removed++; }
  return removed;
}

/**
 * Enforce the active profile's album rules on a restored or tampered journal: oversized images are dropped, manual
 * snapshots never exceed manualLimit, auto snapshots never exceed autoLimit; favourites are kept first, then newest.
 */
export function applyAlbumRules(state: JournalState, album: AlbumRule): void {
  const maxChars = Math.min(album.maxImageChars, JOURNAL_HARD_LIMITS.maxImageChars);
  const pool = state.snapshots.filter((s) => typeof s.image === 'string' && s.image.length <= maxChars);
  const rank = (a: SnapshotRecord, b: SnapshotRecord) => Number(b.favorite) - Number(a.favorite) || b.at - a.at || a.id.localeCompare(b.id);
  const keep = new Set<string>([...pool.filter((s) => !s.auto).sort(rank).slice(0, album.manualLimit), ...pool.filter((s) => s.auto).sort(rank).slice(0, album.autoLimit)].map((s) => s.id));
  state.snapshots = state.snapshots.filter((s) => keep.has(s.id));
}

/** Bound the whole journal so a long-lived save stays small and a tampered one cannot blow up memory. */
export function boundJournalState(state: JournalState, maxPairs: number = JOURNAL_HARD_LIMITS.maxPairs, album?: AlbumRule): JournalState {
  pruneFriendPairs(state, Math.max(0, Math.min(maxPairs, JOURNAL_HARD_LIMITS.maxPairs)));
  const nonPair = Object.keys(state.counters).filter((k) => !k.startsWith('pair:'));
  let pairBudget = Math.max(0, JOURNAL_HARD_LIMITS.maxCounters - nonPair.length);
  if (pairBudget < maxPairs) pruneFriendPairs(state, pairBudget);
  else pruneFriendPairs(state, maxPairs);
  if (Object.keys(state.counters).length > JOURNAL_HARD_LIMITS.maxCounters) {
    // Extreme tampered non-pair counters: keep the most meaningful low-cardinality counters.
    const keep = Object.keys(state.counters).filter((k) => !k.startsWith('pair:')).sort((a, b) => num(state.counters[b]) - num(state.counters[a]) || a.localeCompare(b)).slice(0, JOURNAL_HARD_LIMITS.maxCounters);
    const kept: Record<string, number> = {};
    for (const k of keep) kept[k] = state.counters[k];
    state.counters = kept;
  }
  const bondKeys = Object.keys(state.bonds);
  if (bondKeys.length > JOURNAL_HARD_LIMITS.maxBonds) {
    const keep = bondKeys.sort((a, b) => num(state.bonds[b].points) - num(state.bonds[a].points) || a.localeCompare(b)).slice(0, JOURNAL_HARD_LIMITS.maxBonds);
    const kept: Record<string, BondState> = {};
    for (const k of keep) kept[k] = state.bonds[k];
    state.bonds = kept;
  }
  if (state.snapshots.length > JOURNAL_HARD_LIMITS.maxSnapshots) state.snapshots = state.snapshots.slice(-JOURNAL_HARD_LIMITS.maxSnapshots);
  if (album) applyAlbumRules(state, album);
  return state;
}

/** Corrupt optional journal data degrades to what can be trusted; it never rejects the core save. */
export function normalizeJournalState(raw: unknown, entryLimit = 300): JournalState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const entries: JournalEntry[] = Array.isArray(r.entries)
    ? r.entries.flatMap((e): JournalEntry[] => {
        const x = e as Partial<JournalEntry> | null;
        if (!x || typeof x.text !== 'string' || !Number.isSafeInteger(x.seq) || typeof x.at !== 'number') return [];
        const kind = ENTRY_KINDS.find((k) => k === x.kind);
        if (!kind) return [];
        const message = normalizeLocalizedMessage(x.message);
        return [{ seq: x.seq as number, at: x.at, kind, ...(typeof x.creatureId === 'string' ? { creatureId: x.creatureId } : {}), ...(typeof x.snapshotId === 'string' && safeKey(x.snapshotId) ? { snapshotId: x.snapshotId } : {}), text: x.text.slice(0, 240), ...(message ? { message } : {}), ...(x.favorite === true ? { favorite: true } : {}) }];
      })
    : [];
  entries.sort((a, b) => a.seq - b.seq);
  // Duplicate sequence numbers would make favourites ambiguous: keep the first, renumber later duplicates monotonically.
  const seenSeq = new Set<number>();
  let nextFree = entries.reduce((m, e) => Math.max(m, e.seq), 0) + 1;
  for (const e of entries) {
    if (seenSeq.has(e.seq)) e.seq = nextFree++; else seenSeq.add(e.seq);
  }
  entries.sort((a, b) => a.seq - b.seq);
  const trimmed = trimEntries(entries, Math.max(10, Math.min(entryLimit, 2000)));
  const bonds = cleanMap(r.bonds, (v) => !!v && typeof v === 'object', (v) => ({
    points: Math.max(0, num(v.points)),
    seen: cleanMap(v.seen, (n) => typeof n === 'number' && n >= 0),
    last: cleanMap(v.last, (n) => typeof n === 'number'),
  }));
  const counters = cleanMap(r.counters, (n) => typeof n === 'number' && n >= 0);
  const achievements = cleanMap(r.achievements, (n) => typeof n === 'number');
  const discoveriesRaw = cleanMap(r.discoveries, (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0);
  const discoveries: Record<string, number> = {};
  for (const k of Object.keys(discoveriesRaw).sort().slice(0, 256)) discoveries[k] = discoveriesRaw[k];
  const snapshots = normalizeSnapshots(r.snapshots);
  const maxSeq = trimmed.reduce((m, e) => Math.max(m, e.seq), 0);
  return boundJournalState({ version: JOURNAL_VERSION, nextSeq: Math.max(maxSeq + 1, Number.isSafeInteger(r.nextSeq) ? (r.nextSeq as number) : 1), entries: trimmed, bonds, counters, achievements, discoveries, snapshots });
}

/** Rules sanity: duplicate ids make milestones or levels ambiguous, so they are rejected outright (fail closed). */
export function validateJournalRules(rules: JournalRules): string[] {
  const errors: string[] = [];
  const levelIds = new Set<string>();
  let prevAt = -1;
  for (const l of rules.levels) {
    if (!l.id || !safeKey(l.id) || levelIds.has(l.id)) errors.push(`level id ${l.id || '(empty)'} is empty or duplicated`);
    levelIds.add(l.id);
    if (!(l.at >= 0) || l.at <= prevAt) errors.push(`levels must be strictly ascending by points (${l.id})`);
    prevAt = l.at;
  }
  if (!rules.levels.length || rules.levels[0].at !== 0) errors.push('levels must start at 0 points');
  const achIds = new Set<string>();
  for (const a of rules.achievements) {
    if (!a.id || !safeKey(a.id)) errors.push(`achievement id '${a.id}' is not allowed`);
    else if (achIds.has(a.id)) errors.push(`duplicate achievement id '${a.id}'`);
    achIds.add(a.id);
    if ('bondLevel' in a.when && !levelIds.has(a.when.bondLevel)) errors.push(`achievement '${a.id}' needs unknown bond level '${a.when.bondLevel}'`);
  }
  for (const k of Object.keys(rules.moments)) if (!safeKey(k)) errors.push(`moment kind '${k}' is not allowed`);
  if (rules.friendship) {
    const mp = rules.friendship.maxPairs;
    if (mp !== undefined && (!Number.isSafeInteger(mp) || mp < 1 || mp > JOURNAL_HARD_LIMITS.maxPairs)) errors.push('friendship maxPairs outside bounds');
  }
  if (rules.album) {
    const a = rules.album;
    for (const [k, v] of [['manualLimit', a.manualLimit], ['autoLimit', a.autoLimit], ['maxImageChars', a.maxImageChars]] as const) if (!Number.isSafeInteger(v) || v < 1) errors.push(`album.${k} outside bounds`);
    if (a.manualLimit + a.autoLimit > JOURNAL_HARD_LIMITS.maxSnapshots) errors.push('album limits exceed hard snapshot bound');
    if (a.maxImageChars > JOURNAL_HARD_LIMITS.maxImageChars) errors.push('album maxImageChars exceeds hard bound');
  }
  return errors;
}

/** Oldest non-favourite entries go first; favourites are never evicted by the bound. */
function trimEntries(entries: JournalEntry[], limit: number): JournalEntry[] {
  if (entries.length <= limit) return entries;
  const out = [...entries];
  for (let i = 0; i < out.length && out.length > limit; ) {
    if (!out[i].favorite) out.splice(i, 1);
    else i++;
  }
  return out;
}

const dayKey = (at: number) => new Date(at).toDateString();
const fill = (tpl: string, vars: Record<string, string | number>) => tpl.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));

export function bondLevelIndex(rules: JournalRules, points: number): number {
  let idx = 0;
  rules.levels.forEach((l, i) => { if (points >= l.at) idx = i; });
  return idx;
}

export interface JournalOutcome {
  entries: JournalEntry[];
  levelUp?: { creatureId: string; name: string; from: string; to: string; label: string };
  achievements: AchievementRule[];
}
const empty = (): JournalOutcome => ({ entries: [], achievements: [] });

function push(state: JournalState, rules: JournalRules, e: Omit<JournalEntry, 'seq'>): JournalEntry {
  const entry: JournalEntry = { seq: state.nextSeq++, ...e };
  state.entries.push(entry);
  state.entries = trimEntries(state.entries, rules.entryLimit);
  return entry;
}

function evaluateAchievements(state: JournalState, rules: JournalRules, at: number, out: JournalOutcome): void {
  for (const a of rules.achievements) {
    if (Object.hasOwn(state.achievements, a.id)) continue;
    let met = false;
    if ('counter' in a.when) met = num(state.counters[a.when.counter]) >= a.when.atLeast;
    else {
      const need = rules.levels.findIndex((l) => l.id === (a.when as { bondLevel: string }).bondLevel);
      if (need >= 0) met = Object.values(state.bonds).filter((b) => bondLevelIndex(rules, b.points) >= need).length >= (a.when as { creatures: number }).creatures;
    }
    if (!met) continue;
    state.achievements[a.id] = at;
    out.entries.push(push(state, rules, { at, kind: 'achievement', text: `${a.label} — ${a.description}`, message: { key: achievementEntryKey(a.id) } }));
    out.achievements.push(a);
  }
}

function addPoints(state: JournalState, rules: JournalRules, creatureId: string, name: string, points: number, at: number, out: JournalOutcome): void {
  if (points <= 0) return;
  const bond = (state.bonds[creatureId] ??= { points: 0, seen: {}, last: {} });
  const before = bondLevelIndex(rules, bond.points);
  bond.points += points;
  const after = bondLevelIndex(rules, bond.points);
  if (after > before) {
    const to = rules.levels[after];
    out.levelUp = { creatureId, name, from: rules.levels[before].id, to: to.id, label: to.label };
    out.entries.push(push(state, rules, { at, kind: 'bond', creatureId, text: `${name} and you are now ${to.label.toLowerCase()}.`, message: { key: journalBondLevelMessageKey(to.id), params: { name } } }));
  }
}

/** A real thing happened to a creature (a behaviour started, the player said hello). Unknown kinds are ignored. */
export function applyMoment(state: JournalState, rules: JournalRules, m: { creatureId: string; name: string; kind: string; at: number }): JournalOutcome {
  const rule = Object.hasOwn(rules.moments, m.kind) ? rules.moments[m.kind] : undefined;
  if (!rule || !safeKey(m.creatureId)) return empty();
  const out = empty();
  const bond = (state.bonds[m.creatureId] ??= { points: 0, seen: {}, last: {} });
  const cooldown = (rule.cooldownSeconds ?? rules.defaultCooldownSeconds) * 1000;
  const last = bond.last[m.kind];
  if (last !== undefined && m.at - last >= 0 && m.at - last < cooldown) return out; // too soon: neither points nor a repeated line
  bond.last[m.kind] = m.at;
  const n = (bond.seen[m.kind] = num(bond.seen[m.kind]) + 1);
  state.counters[m.kind] = num(state.counters[m.kind]) + 1;
  state.counters.moments = num(state.counters.moments) + 1;
  const first = n === 1;
  const repeat = !first && !!rule.again && rules.repeatCounts.includes(n);
  if (first || repeat) {
    const today = dayKey(m.at);
    const used = state.entries.filter((e) => e.kind === 'moment' && dayKey(e.at) === today).length;
    // The structured message carries the raw parameters; the English text above stays the byte-identical legacy rendering.
    const message: LocalizedMessage = first ? { key: momentLineKey(m.kind, 'first'), params: { name: m.name } } : { key: momentLineKey(m.kind, 'again'), params: { name: m.name, n } };
    if (first || used < rules.dailyMomentCap) out.entries.push(push(state, rules, { at: m.at, kind: 'moment', creatureId: m.creatureId, text: fill(first ? rule.first : rule.again!, { name: m.name, n }), message }));
  }
  addPoints(state, rules, m.creatureId, m.name, rule.points, m.at, out);
  evaluateAchievements(state, rules, m.at, out);
  return out;
}

const pairKey = (a: string, b: string) => 'pair:' + (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Two awake friends really spent a while side by side. Cooldown per pair; first meeting always writes a line, later ones only on the usual repeat counts. */
export function applyFriendMeeting(state: JournalState, rules: JournalRules, m: { aId: string; aName: string; bId: string; bName: string; at: number }): JournalOutcome {
  const f = rules.friendship;
  const out = empty();
  if (!f || m.aId === m.bId || !safeKey(m.aId) || !safeKey(m.bId)) return out;
  const key = pairKey(m.aId, m.bId);
  // Bounded friendship state: pairs already remembered keep deepening, but a full table never grows past its bound.
  const maxPairs = Math.max(1, Math.min(JOURNAL_HARD_LIMITS.maxPairs, f.maxPairs ?? JOURNAL_HARD_LIMITS.maxPairs));
  if (!Object.hasOwn(state.counters, key) && Object.keys(state.counters).filter((k) => k.startsWith('pair:')).length >= maxPairs) return out;
  // The pair's cooldown lives under the lower id, so swapping the caller's argument order can never bypass it.
  const owner = m.aId < m.bId ? m.aId : m.bId;
  const bondA = (state.bonds[owner] ??= { points: 0, seen: {}, last: {} });
  const last = bondA.last[key];
  if (last !== undefined && m.at - last >= 0 && m.at - last < f.cooldownSeconds * 1000) return out;
  bondA.last[key] = m.at;
  const n = (state.counters[key] = num(state.counters[key]) + 1);
  state.counters.meetings = num(state.counters.meetings) + 1;
  if (n === 1) state.counters.friendships = num(state.counters.friendships) + 1;
  const wanted = n === 1 || rules.repeatCounts.includes(n);
  const lineGap = (f.lineCooldownSeconds ?? 0) * 1000;
  const prev = num(state.counters.friendLineAt);
  if (wanted && (lineGap <= 0 || prev === 0 || m.at - prev < 0 || m.at - prev >= lineGap)) {
    state.counters.friendLineAt = m.at;
    const message: LocalizedMessage = n === 1 ? { key: friendshipLineKey('first'), params: { a: m.aName, b: m.bName } } : { key: friendshipLineKey('again'), params: { a: m.aName, b: m.bName, n } };
    out.entries.push(push(state, rules, { at: m.at, kind: 'moment', creatureId: m.aId, text: fill(n === 1 ? f.first : f.again, { a: m.aName, b: m.bName, n }), message }));
  }
  addPoints(state, rules, m.aId, m.aName, f.points, m.at, out);
  addPoints(state, rules, m.bId, m.bName, f.points, m.at, out);
  evaluateAchievements(state, rules, m.at, out);
  return out;
}

/** Who this friend keeps company with, closest first. */
export function companionsOf(state: JournalState, rules: JournalRules, creatureId: string, max = 2): { id: string; meetings: number; label: string }[] {
  const f = rules.friendship;
  if (!f || !safeKey(creatureId)) return [];
  const out: { id: string; meetings: number; label: string }[] = [];
  for (const [k, n] of Object.entries(state.counters)) {
    if (!k.startsWith('pair:')) continue;
    const [a, b] = k.slice(5).split('|');
    const other = a === creatureId ? b : b === creatureId ? a : undefined;
    if (!other) continue;
    let label = f.levels[0]?.label ?? '';
    for (const l of f.levels) if (n >= l.at) label = l.label;
    out.push({ id: other, meetings: n, label });
  }
  return out.sort((x, y) => y.meetings - x.meetings || x.id.localeCompare(y.id)).slice(0, max);
}

/** The things this creature keeps doing on its own, most often first (needs `minCount` occurrences so one chance moment is not a personality). */
export function favoriteThings(state: JournalState, rules: JournalRules, creatureId: string, max = 3, minCount = 2): string[] {
  if (!safeKey(creatureId)) return [];
  const seen = Object.hasOwn(state.bonds, creatureId) ? state.bonds[creatureId].seen : undefined;
  if (!seen) return [];
  const totals = new Map<string, number>();
  for (const [kind, rule] of Object.entries(rules.moments)) {
    if (!rule.liking || !Object.hasOwn(seen, kind)) continue;
    totals.set(rule.liking, (totals.get(rule.liking) ?? 0) + num(seen[kind]));
  }
  return [...totals].filter(([, n]) => n >= minCount).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, max).map(([t]) => t);
}

/** Stable ids for `favoriteThings` (same order): `dialogue.liking.<id>` catalogs each localized activity phrase. */
export function favoriteIds(state: JournalState, rules: JournalRules, creatureId: string, max = 3, minCount = 2): string[] {
  return favoriteThings(state, rules, creatureId, max, minCount).map(keySlug);
}

export function applyHatch(state: JournalState, rules: JournalRules, h: { creatureId: string; name: string; at: number }): JournalOutcome {
  const out = empty();
  if (!safeKey(h.creatureId)) return out;
  const bond = (state.bonds[h.creatureId] ??= { points: 0, seen: {}, last: {} });
  if (bond.seen.hatched) return out;
  bond.seen.hatched = 1;
  state.counters.hatched = num(state.counters.hatched) + 1;
  out.entries.push(push(state, rules, { at: h.at, kind: 'hatch', creatureId: h.creatureId, text: `${h.name} hatched and joined your garden.`, message: { key: JOURNAL_MESSAGE_HATCH_KEY, params: { name: h.name } } }));
  addPoints(state, rules, h.creatureId, h.name, rules.hatchPoints, h.at, out);
  evaluateAchievements(state, rules, h.at, out);
  return out;
}

/** A hosted celebration happened: one golden line, counters per kind and overall, and a little closer bond for every guest. */
export function applyCelebration(state: JournalState, rules: JournalRules, e: { id: string; text: string; at: number; guests: { id: string; name: string }[]; bondPoints: number }): JournalOutcome {
  const out = empty();
  if (!safeKey(e.id)) return out;
  const key = 'celebration:' + e.id;
  const n = (state.counters[key] = num(state.counters[key]) + 1);
  state.counters.celebrations = num(state.counters.celebrations) + 1;
  if (n === 1) state.counters.celebrationKinds = num(state.counters.celebrationKinds) + 1;
  // The journal line comes from the celebration rule; `{names}` carries the raw guest list, joined in the player's
  // language at render time (legacy `text` keeps the English joinNames() string for old saves and tests).
  out.entries.push(push(state, rules, { at: e.at, kind: 'event', text: e.text, message: { key: celebrationKey(e.id, 'line'), params: { names: e.guests.map((g) => g.name) } } }));
  for (const g of e.guests) if (safeKey(g.id)) addPoints(state, rules, g.id, g.name, e.bondPoints, e.at, out);
  evaluateAchievements(state, rules, e.at, out);
  return out;
}

/**
 * Raise a world counter to at least `value` (e.g. finished plots). Records a line when it first rises above `floor`.
 * Plot lines are composed by the host: it passes the English `text` and the matching structured `message`.
 */
export function raiseCounter(state: JournalState, rules: JournalRules, key: string, value: number, at: number, line?: { floor: number; text: string; message?: LocalizedMessage }): JournalOutcome {
  const out = empty();
  if (!safeKey(key)) return out;
  const prev = num(state.counters[key]);
  if (value <= prev) return out;
  state.counters[key] = value;
  if (line && prev >= line.floor) {
    const message = normalizeLocalizedMessage(line.message);
    out.entries.push(push(state, rules, { at, kind: 'plot', text: line.text, ...(message ? { message } : {}) }));
  }
  evaluateAchievements(state, rules, at, out);
  return out;
}

/** A garden visit happened (rain, a dew shower, a golden sunset). Counts per kind and overall; one warm line each time. */
export function applyGardenEvent(state: JournalState, rules: JournalRules, e: { id: string; text: string; at: number }): JournalOutcome {
  const out = empty();
  if (!safeKey(e.id)) return out;
  const key = 'event:' + e.id;
  const n = (state.counters[key] = num(state.counters[key]) + 1);
  state.counters.events = num(state.counters.events) + 1;
  if (n === 1) state.counters.eventKinds = num(state.counters.eventKinds) + 1;
  out.entries.push(push(state, rules, { at: e.at, kind: 'event', text: e.text, message: { key: eventKey(e.id, 'line') } }));
  evaluateAchievements(state, rules, e.at, out);
  return out;
}

/** Shared awake time: `minutes` of live time with an awake creature. Only whole points accrue; no entry unless a level is reached. */
export function applyTogether(state: JournalState, rules: JournalRules, t: { creatureId: string; name: string; minutes: number; at: number }): JournalOutcome {
  const out = empty();
  if (!safeKey(t.creatureId) || rules.activeMinutesPerPoint <= 0) return out;
  const bond = (state.bonds[t.creatureId] ??= { points: 0, seen: {}, last: {} });
  const total = num(bond.seen.together_minutes) + t.minutes;
  const whole = Math.floor(total / rules.activeMinutesPerPoint);
  bond.seen.together_minutes = total - whole * rules.activeMinutesPerPoint;
  if (whole > 0) { addPoints(state, rules, t.creatureId, t.name, whole, t.at, out); evaluateAchievements(state, rules, t.at, out); }
  return out;
}

export function toggleFavorite(state: JournalState, seq: number): boolean {
  const e = state.entries.find((x) => x.seq === seq);
  if (!e) return false;
  if (e.favorite) delete e.favorite; else e.favorite = true;
  if (e.snapshotId) {
    const snap = state.snapshots.find((s) => s.id === e.snapshotId);
    if (snap) snap.favorite = !!e.favorite;
  }
  return true;
}

// ───────────────────────────────────────────── honest offline text memories

/** Human-readable span for the away summary (no invented minutes: floor to the precision shown). */
export function formatAway(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d} day${d === 1 ? '' : 's'}${h > 0 ? ` ${h} h` : ''}`;
  if (h > 0) return `${h} h${m > 0 ? ` ${m} min` : ''}`;
  return `${Math.max(1, m)} min`;
}

/**
 * The player came back after a real absence. The offline reconciliation already simulated the dew; this records an
 * HONEST text memory of those facts only (time away, who was awake, dew gathered). Never a fake screenshot and never
 * written when nothing was simulated.
 */
export function applyOffline(state: JournalState, rules: JournalRules, m: { at: number; seconds: number; points: number; friends: readonly string[] }): JournalOutcome {
  const out = empty();
  if (!(m.seconds >= 60) || !(m.points > 0) || !Number.isFinite(m.at)) return out;
  const names = m.friends.filter((n) => typeof n === 'string' && n.trim().length > 0).slice(0, 4);
  const who = names.length > 3 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3 === 1 ? '1 more' : 'more friends'}` : names.length ? `${names.slice(0, -1).join(', ')}${names.length > 1 ? ' and ' : ''}${names[names.length - 1]}` : '';
  const away = formatAway(m.seconds);
  const dew = Math.floor(m.points);
  const text = who
    ? `While you were away for ${away}, ${who} kept the garden cosy — ${dew} dew gathered. It was quiet and safe.`
    : `While you were away for ${away}, the garden rested quietly — ${dew} dew gathered. It was safe.`;
  // Structured message: raw day/hour/minute counts + up to three guest names, so every language can format its own
  // duration and sentence (the English catalog reproduces `text` exactly; `dew` is a string so digits stay verbatim).
  const whole = Math.max(0, Math.floor(m.seconds));
  const days = Math.floor(whole / 86400), hours = Math.floor((whole % 86400) / 3600), minutes = Math.floor((whole % 3600) / 60);
  const message: LocalizedMessage = {
    key: JOURNAL_MESSAGE_OFFLINE_KEY,
    params: { days, hours, minutes, dew: String(dew), friendCount: names.length, a: names[0] ?? '', b: names[1] ?? '', c: names[2] ?? '' },
  };
  state.counters.offlineReturns = num(state.counters.offlineReturns) + 1;
  state.counters.offlineDew = num(state.counters.offlineDew) + dew;
  out.entries.push(push(state, rules, { at: m.at, kind: 'offline', text: text.slice(0, 240), message }));
  evaluateAchievements(state, rules, m.at, out);
  return out;
}

// ───────────────────────────────────────────── snapshot album (actual rendered frames only)

export interface SnapshotInput { id: string; at: number; caption: string; /** Generated captions only: stable key + params; omitted for user-written captions. */ captionMessage?: LocalizedMessage; image: string; auto: boolean; width?: number; height?: number }
export interface SnapshotOutcome { ok: boolean; reason?: 'full' | 'invalid'; outcome: JournalOutcome; removed: string[] }

/**
 * Add an actual rendered frame to the bounded album. Manual images are refused when full (never silently lost);
 * automatic images make room by letting the oldest non-favourite auto image go. Favourites are never evicted.
 * The memory line is the durable text: removing an image later keeps it.
 */
export function addSnapshot(state: JournalState, rules: JournalRules, s: SnapshotInput): SnapshotOutcome {
  const out = empty();
  const a = rules.album ?? { manualLimit: 18, autoLimit: 16, maxImageChars: 160000 };
  if (!safeKey(s.id) || !Number.isFinite(s.at) || typeof s.image !== 'string' || s.image.length > Math.min(a.maxImageChars, JOURNAL_HARD_LIMITS.maxImageChars) || !IMAGE_DATA_URL.test(s.image) || state.snapshots.some((x) => x.id === s.id)) return { ok: false, reason: 'invalid', outcome: out, removed: [] };
  const autoCount = state.snapshots.filter((x) => x.auto).length;
  const manualCount = state.snapshots.length - autoCount;
  const removed: string[] = [];
  if (s.auto) {
    if (autoCount >= a.autoLimit) {
      const victim = state.snapshots.find((x) => x.auto && !x.favorite);
      if (!victim) return { ok: false, reason: 'full', outcome: out, removed };
      state.snapshots = state.snapshots.filter((x) => x !== victim);
      removed.push(victim.id);
    }
  } else if (manualCount >= a.manualLimit) return { ok: false, reason: 'full', outcome: out, removed };
  const caption = (typeof s.caption === 'string' ? s.caption : '').replace(/\s+/g, ' ').trim().slice(0, JOURNAL_HARD_LIMITS.maxCaption) || 'A moment in the garden';
  const captionMessage = normalizeLocalizedMessage(s.captionMessage);
  const rec: SnapshotRecord = { id: s.id, at: s.at, caption, ...(captionMessage ? { captionMessage } : {}), image: s.image, auto: !!s.auto, favorite: false, ...(s.width && s.width > 0 ? { width: Math.min(8192, Math.round(s.width)) } : {}), ...(s.height && s.height > 0 ? { height: Math.min(8192, Math.round(s.height)) } : {}) };
  state.snapshots.push(rec);
  state.counters.snapshots = num(state.counters.snapshots) + 1;
  out.entries.push(push(state, rules, { at: s.at, kind: 'snapshot', snapshotId: s.id, text: `${s.auto ? 'A snapshot was kept automatically' : 'A snapshot was kept'} — ${caption}.`.slice(0, 240), message: { key: journalSnapshotMessageKey(!!s.auto), params: { caption } } }));
  evaluateAchievements(state, rules, s.at, out);
  return { ok: true, outcome: out, removed };
}

/** Let an album image go. The journal's text memory of the moment stays exactly where it was. */
export function removeSnapshot(state: JournalState, id: string): boolean {
  if (!safeKey(id)) return false;
  const before = state.snapshots.length;
  state.snapshots = state.snapshots.filter((x) => x.id !== id);
  return state.snapshots.length !== before;
}

// ───────────────────────────────────────────── habitat blueprint discovery (collecting all unique theme tiles)

export interface BlueprintTheme { habitatId: string; label: string; tiles: readonly string[] }

/** The themes and their unique authored tiles, read from the content collection (never invented here). */
export type BlueprintCollection = {
  tileRewards: Readonly<Record<string, { habitat: string; label: string; status?: string }>>;
  habitats: Readonly<Record<string, { label: string; status?: string; tiles?: readonly { id: string }[] }>>;
};
/**
 * Each non-planned habitat theme requires all nine of its authored catalog tiles (`collection.habitats[id].tiles`), not
 * merely the subset that currently has a bound capsule/shop reward. An authored tile with no offer yet remains an
 * unowned requirement, so a partial catalog can never complete a blueprint early. Planned habitats are not offered and
 * produce no blueprint. Legacy/synthetic collections without authored tile rows keep the bound non-planned reward list.
 */
export function blueprintThemes(collection: BlueprintCollection): BlueprintTheme[] {
  const by = new Map<string, string[]>();
  const habitats = collection.habitats && typeof collection.habitats === 'object' ? collection.habitats : {};
  for (const [habitatId, h] of Object.entries(habitats)) {
    if (!h || !safeKey(habitatId) || h.status === 'planned') continue;
    const authored = Array.isArray(h.tiles) ? h.tiles : [];
    const ids = [...new Set(authored.map((t) => t && t.id).filter((id): id is string => typeof id === 'string' && safeKey(id)))];
    if (ids.length) { by.set(habitatId, ids); continue; }
    const bound = Object.entries(collection.tileRewards ?? {}).filter(([, t]) => t && t.habitat === habitatId && t.status !== 'planned').map(([defId]) => defId).filter(safeKey);
    if (bound.length) by.set(habitatId, bound);
  }
  return [...by].map(([habitatId, tiles]) => ({ habitatId, label: habitats[habitatId]?.label ?? habitatId, tiles: tiles.slice().sort() })).sort((a, b) => a.habitatId.localeCompare(b.habitatId));
}

/**
 * Completing a theme (owning at least one copy of every unique tile in it) unlocks its blueprint ONCE. The blueprint
 * is discovery, not a second tile set and not ownership of missing tiles; it never locks again once found.
 */
export function applyBlueprintDiscovery(state: JournalState, rules: JournalRules, m: { at: number; theme: BlueprintTheme; ownedTileDefIds: ReadonlySet<string> }): { unlocked: boolean; outcome: JournalOutcome } {
  const out = empty();
  if (!m.theme.tiles.length || Object.hasOwn(state.discoveries, m.theme.habitatId)) return { unlocked: false, outcome: out };
  const have = m.theme.tiles.filter((id) => m.ownedTileDefIds.has(id)).length;
  if (have < m.theme.tiles.length) return { unlocked: false, outcome: out };
  state.discoveries[m.theme.habitatId] = m.at;
  state.counters.blueprints = num(state.counters.blueprints) + 1;
  out.entries.push(push(state, rules, { at: m.at, kind: 'blueprint', text: `${m.theme.label} blueprint discovered — all ${m.theme.tiles.length} of its tiles are in your collection.`.slice(0, 240), message: { key: journalBlueprintMessageKey(m.theme.habitatId), params: { tiles: m.theme.tiles.length } } }));
  evaluateAchievements(state, rules, m.at, out);
  return { unlocked: true, outcome: out };
}
