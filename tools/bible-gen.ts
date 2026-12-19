/**
 * Bible generator: the machine-derived half of the Master Bible.
 *
 * Every number the Bible states about the game lives in content/*.json (validated by src/core/schema.ts).
 * Chapters in bible/ hold the prose (intent, rules, process) and mark spots where a generated block goes:
 *
 *     <!-- bible:begin tile-standard -->
 *     ...rewritten by `npm run bible:sync`...
 *     <!-- bible:end tile-standard -->
 *
 * `syncBible` is deterministic (no timestamps, absolute paths or locale formatting; LF line endings) and
 * strict (unparseable content, missing/unknown/duplicate markers or missing chapters are reported and
 * nothing is written). It is called by `tools/bible-sync.ts` (CLI, `--check` for CI), the Vite Studio API
 * after every content write or approval, and the tests, so docs and config cannot drift apart.
 */
import fs from 'node:fs';
import path from 'node:path';
import { CONTENT_FILES, SECTION_BIBLE, SECTION_KEYS, parseContent } from '../src/core/content.ts';
import { SECTION_SCHEMAS, type Content, type SectionKey } from '../src/core/schema.ts';
import type { StepT } from '../src/core/schema.ts';
import { edgesOf, resolveSlots, resolveTiles } from '../src/core/tiles.ts';
import { hexToOklch } from '../src/core/color.ts';
import { validateContent } from '../src/core/validate.ts';
import { creatureBodyWidth } from '../src/core/scale.ts';
import { measureCreature } from '../src/render/scale.ts';
import { physicalMotion, pondProfile } from '../src/core/physical.ts';
import { DIRS, readAllRaw } from './content-io.ts';

// ───────────────────────────────────────────────────────────── chapters

export const CHAPTERS: { file: string; title: string }[] = [
  { file: 'README.md', title: 'Master Bible: index and rules' },
  { file: '01-game-design.md', title: 'Game Design' },
  { file: '02-art-direction-visual-identity.md', title: 'Art Direction and Visual Identity' },
  { file: '03-geometry-material-color.md', title: 'Geometry, Material and Color' },
  { file: '04-tiles-objects.md', title: 'Modular Tile and Object' },
  { file: '05-creature-identity-behavior.md', title: 'Creature Identity and Behavior' },
  { file: '06-motion-animation-vfx.md', title: 'Motion, Animation and VFX' },
  { file: '07-lighting-camera-environment.md', title: 'Lighting, Camera and Environment' },
  { file: '08-economy-rarity-gacha.md', title: 'Economy, Rarity and Gacha' },
  { file: '09-ux-ui-desktop.md', title: 'UX/UI and Desktop' },
  { file: '10-performance-production-standards.md', title: 'Performance and Asset Production Standards' },
  { file: '11-technique-library.md', title: 'Technique Library' },
  { file: '12-world-scale.md', title: 'World Scale and Creature Size' },
  { file: '13-hybrid-pipeline-and-skills.md', title: 'Hybrid Asset Pipeline and Specialist Skills' },
  { file: '14-production-toolchain.md', title: 'Production Toolchain' },
  { file: '15-physical-world.md', title: 'Physical World' },
  { file: '16-world-architecture-camera-performance.md', title: 'World Architecture, Camera and Performance Philosophy' },
  { file: '17-visual-direction-living-diorama.md', title: 'Visual Direction: The Living Collectible Diorama' },
  { file: 'decisions/README.md', title: 'Decisions (ADRs)' },
];

// ───────────────────────────────────────────────────────────── formatting helpers (deterministic)

const esc = (v: unknown): string => String(v ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
const num = (v: number, d = 3): string => String(Number(v.toFixed(d)));
const vec = (v: readonly number[], d = 3): string => `[${v.map((x) => num(x, d)).join(', ')}]`;
const tick = (s: unknown): string => '`' + String(s) + '`';
const yes = (b: boolean | undefined): string => (b ? 'yes' : 'no');

function table(head: string[], rows: unknown[][]): string {
  if (!rows.length) return '_(none)_';
  return [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.map(esc).join(' | ')} |`)].join('\n');
}

function source(c: Content, ...keys: SectionKey[]): string {
  const parts = keys.map((k) => `${tick(`content/${CONTENT_FILES[k]}`)} (${c[k].meta.status}, v${c[k].meta.version})`);
  return `> Generated from ${parts.join(' and ')}. Edit the content (Studio or JSON), never this block; \`npm run bible:sync\` rewrites it.`;
}

// ── schema-aware "Meaning" column: descriptions come from the zod schema, so docs follow the schema
type ZodNode = { description?: string; _zod?: { def: Record<string, any> } };
const WRAPPERS = new Set(['optional', 'default', 'nullable', 'readonly', 'prefault', 'nonoptional']);

function childNode(node: ZodNode | undefined, key: string): ZodNode | undefined {
  let n = node;
  for (let i = 0; i < 8 && n?._zod; i++) {
    const def = n._zod.def;
    if (WRAPPERS.has(def.type)) n = def.innerType;
    else if (def.type === 'lazy') n = def.getter();
    else if (def.type === 'object') return def.shape?.[key];
    else if (def.type === 'record') return def.valueType;
    else if (def.type === 'array') return def.element;
    else if (def.type === 'tuple') return def.items?.[Number(key)];
    else return undefined;
  }
  return undefined;
}
function describeNode(node: ZodNode | undefined): string {
  let n = node;
  for (let i = 0; i < 8 && n?._zod; i++) {
    if (n.description) return n.description;
    const def = n._zod.def;
    if (WRAPPERS.has(def.type)) n = def.innerType;
    else if (def.type === 'lazy') n = def.getter();
    else return '';
  }
  return n?.description ?? '';
}
function meaning(key: SectionKey, p: string[]): string {
  let n: ZodNode | undefined = SECTION_SCHEMAS[key] as unknown as ZodNode;
  for (const part of p) n = childNode(n, part);
  return describeNode(n);
}

function fmtValue(v: unknown): string {
  if (typeof v === 'number') return num(v, 4);
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'string') return v;
  if (Array.isArray(v) && v.every((x) => typeof x === 'number')) return vec(v as number[], 4);
  if (Array.isArray(v) && v.every((x) => typeof x === 'string')) return (v as string[]).join(', ');
  return JSON.stringify(v);
}

/** Flatten an object into [dotted.path, value, meaning] rows (objects recurse; arrays/primitives are leaves). */
function flat(key: SectionKey, obj: unknown, base: string[] = []): unknown[][] {
  const out: unknown[][] = [];
  const walk = (v: unknown, p: string[]) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      for (const [k, x] of Object.entries(v as Record<string, unknown>)) walk(x, [...p, k]);
    } else out.push([tick(p.join('.')), fmtValue(v), meaning(key, p)]);
  };
  walk(obj, base);
  return out;
}
const kv = (key: SectionKey, obj: unknown, base: string[] = []): string => table(['Setting', 'Value', 'Meaning'], flat(key, obj, base));

function stepsSummary(steps: StepT[]): string {
  return steps
    .map((s) => {
      switch (s.do) {
        case 'goto': return `goto ${s.target}${s.tag ? '#' + s.tag : ''}`;
        case 'face': return `face ${s.target}`;
        case 'anim': return `anim ${s.clip}`;
        case 'wait': return `wait${s.idle ? ' (' + s.idle + ')' : ''}`;
        case 'emote': return `emote ${s.kind}`;
        case 'needs': return 'needs';
        case 'chance': return `${num(s.p, 2)}: (${stepsSummary(s.then)})`;
        case 'pick': return `pick(${s.options.length})`;
        case 'special': return `special ${s.name}`;
        case 'signature': return 'signature';
      }
    })
    .join(' → ');
}

function listDir(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => !f.startsWith('.')).sort();
}

// ───────────────────────────────────────────────────────────── blocks

export interface Block {
  id: string;
  file: string;
  build: (c: Content) => string;
}

export const BLOCKS: Block[] = [
  {
    id: 'creature-design-standard',
    file: '05-creature-identity-behavior.md',
    build: (c) => {
      const d = c.families.design;
      return `${source(c, 'families')}\n\nTarget core volume root: ${num(d.coreVolumeRoot)} m.\n\n${table(
        ['Family', 'Authored core W × H × D (m)', 'Eye line', 'Mouth drop'],
        Object.entries(c.families.families).map(([id, f]) => [tick(id), vec(f.design.core), num(f.design.eyeLine), num(f.design.mouthDrop ?? d.face.mouthDrop)]),
      )}\n\n${table(['Face proportion', 'Value'], Object.entries(d.face).map(([key, value]) => [tick(key), num(value)]))}\n\n${table(
        ['Review camera', 'Value'], Object.entries(d.review).map(([key, value]) => [tick(key), num(value)]),
      )}`;
    },
  },
  // ── README
  {
    id: 'status-table',
    file: 'README.md',
    build: (c) =>
      table(
        ['Section', 'File', 'Governing chapter', 'Status', 'Version'],
        SECTION_KEYS.map((k) => [tick(k), tick(`content/${CONTENT_FILES[k]}`), `[${SECTION_BIBLE[k]}](${SECTION_BIBLE[k]})`, c[k].meta.status, c[k].meta.version]),
      ),
  },

  // ── 01 game design
  {
    id: 'content-inventory',
    file: '01-game-design.md',
    build: (c) => {
      const objVariants = Object.values(c.objects.objects).reduce((n, o) => n + Object.keys(o.variants).length, 0);
      const byRarity = (r: string) => Object.values(c.creature.variants).filter((v) => v.rarity === r).length;
      const rows: unknown[][] = [
        ['Tile types', Object.keys(c.tiles.types).length, 'Modular, rotatable ground tiles'],
        ['Placed tiles (Golden Scene)', c.scene.tiles.length, c.scene.label],
        ['Objects', Object.keys(c.objects.objects).length, 'Trees, bushes, rocks, flowers, mushrooms, log, water, decor'],
        ['Object variants', objVariants, 'Cosmetic only (colour, finish, petals); never change footprint'],
        ['Creature species', 1, `${c.creature.name}, ${c.creature.epithet}`],
        ['Creature colour variants', Object.keys(c.creature.variants).length, Object.keys(c.economy.rarities).map((r) => `${r} ${byRarity(r)}`).join(', ')],
        ['Behaviours', Object.keys(c.behavior.behaviors).length, 'Needs-driven utility AI'],
        ['Player reactions', Object.keys(c.behavior.reactions).length, 'Gentle responses to the player'],
        ['Animation clips', Object.keys(c.animation.clips).length, 'Sparse keyframes over named pose channels'],
        ['Time-of-day keys', c.environment.timeKeys.length, `${c.environment.clock.cycleMinutes} minute accelerated day`],
        ['Camera presets', Object.keys(c.environment.camera.presets).length, 'Shared by Studio and desktop'],
        ['Quality tiers', Object.keys(c.desktop.quality.tiers).length, 'Plus adaptive "auto"'],
        ['Eggs (architecture only)', Object.keys(c.economy.eggs).length, 'Not live; data and pure roll functions'],
      ];
      return `${source(c, 'tiles', 'objects', 'scene', 'creature', 'behavior', 'animation', 'environment', 'desktop', 'economy')}\n\n${table(['What', 'Count', 'Note'], rows)}`;
    },
  },

  // ── 02 art direction
  {
    id: 'look-in-numbers',
    file: '02-art-direction-visual-identity.md',
    build: (c) => {
      const s = c.standards;
      const rows: unknown[][] = [
        ['Camera pitch / yaw / field of view', `${num(s.camera.pitchDeg)}° / ${num(s.camera.yawDeg)}° / ${num(s.camera.fov)}°`, 'The 3/4 diorama view every asset is designed to read in'],
        ['Minimum bevel ratio', num(s.geometry.minBevelRatio), 'Rounded parts: bevel radius ≥ ratio × the smallest dimension (no sharp low-poly)'],
        ['Crease angle', `${num(s.geometry.creaseAngleDeg)}°`, 'Smooth-shading threshold'],
        ['Palette chroma ceiling', `${num(s.palette.maxChroma)} (accent ${num(s.palette.accentMaxChroma)})`, 'OKLCH: no neon oversaturation'],
        ['Palette lightness window', `${num(s.palette.minLightness)} to ${num(s.palette.maxLightness)}`, 'OKLCH: no crushed blacks or blown whites'],
        ['Creature signature features (max)', s.creature.maxSignatureFeatures, 'Silhouette shapes a viewer should remember'],
        ['Creature detail features (max)', s.creature.maxDetailFeatures, 'Small features that must not change the silhouette'],
        ['Night grade strength', num(c.environment.nightGrade.strength), 'Moonlit tint; emissive light stays warm'],
      ];
      return `${source(c, 'standards', 'environment')}\n\n${table(['Rule', 'Value', 'Why'], rows)}`;
    },
  },
  {
    id: 'reference-images',
    file: '02-art-direction-visual-identity.md',
    build: () => {
      const files = listDir(DIRS.references).filter((f) => f !== 'REFERENCES.md');
      return `> Generated listing of \`assets/references/\` (third-party mood references; see \`REFERENCES.md\` there).\n\n${files.length ? files.map((f) => `- \`${f}\``).join('\n') : '_(none)_'}`;
    },
  },
  {
    id: 'golden-references',
    file: '02-art-direction-visual-identity.md',
    build: () => {
      const files = listDir(DIRS.golden);
      return `> Generated listing of \`assets/golden/\`. Files appear here only when a human approves a candidate in the Studio.\n\n${
        files.length ? files.map((f) => `- \`${f}\``).join('\n') : '_No Golden Reference is approved yet. Candidates are waiting for human review in the Studio (Review & Approval)._'
      }`;
    },
  },

  // ── 03 geometry, material, colour
  {
    id: 'units-geometry',
    file: '03-geometry-material-color.md',
    build: (c) => `${source(c, 'standards')}\n\n${kv('standards', { units: c.standards.units, geometry: c.standards.geometry, palette: c.standards.palette })}`,
  },
  {
    id: 'palette-table',
    file: '03-geometry-material-color.md',
    build: (c) => {
      const parts = [source(c, 'palette')];
      for (const [g, desc] of Object.entries(c.palette.groups)) {
        const rows = Object.entries(c.palette.colors)
          .filter(([, v]) => v.group === g)
          .map(([k, v]) => {
            const o = hexToOklch(v.hex);
            return [tick(k), tick(v.hex), `${num(o.L, 2)} / ${num(o.C, 3)} / ${num(o.h, 0)}`, v.role, v.accent ? 'accent' : ''];
          });
        parts.push(`#### ${g}\n\n${desc}\n\n${table(['Key', 'Hex', 'OKLCH L / C / h', 'Role', ''], rows)}`);
      }
      return parts.join('\n\n');
    },
  },
  {
    id: 'materials-table',
    file: '03-geometry-material-color.md',
    build: (c) => {
      const rows = Object.entries(c.materials.materials).map(([k, m]) => [
        tick(k), m.extends ?? '', m.type ?? '', m.color ?? '', m.roughness ?? '', m.metalness ?? '', m.sheen ?? '', m.clearcoat ?? '', m.emissive ? `${m.emissive} × ${m.emissiveIntensity ?? 1}` : '', m.wind ?? '', m.note ?? '',
      ]);
      return `${source(c, 'materials')}\n\n${table(['Material', 'Extends', 'Type', 'Colour', 'Roughness', 'Metalness', 'Sheen', 'Clearcoat', 'Emissive', 'Wind', 'Note'], rows)}`;
    },
  },
  {
    id: 'terrain-finishes',
    file: '03-geometry-material-color.md',
    build: (c) => {
      const recipes = Object.entries(c.materials.materials).flatMap(([id, material]) => {
        const f = material.terrainFinish;
        return f ? [[tick(id), f.shade, f.light, f.patchScale, f.grainScale, f.grain, f.roughness, f.vertex, f.strata ?? '', f.shore ? `${f.shore.color} × ${f.shore.strength}` : '']] : [];
      });
      const remaps = Object.entries(c.materials.terrainByHabitat ?? {}).map(([habitat, materials]) => [
        tick(habitat), Object.entries(materials).map(([from, to]) => `${from} → ${to}`).join(', '),
      ]);
      return [
        source(c, 'materials'),
        table(['Material', 'Shade', 'Light', 'Patch scale', 'Grain scale', 'Grain', 'Roughness', 'Vertex', 'Wall strata', 'Shore'], recipes),
        table(['Habitat', 'Terrain material remaps'], remaps),
        kv('materials', { terrainToneMix: c.materials.terrainToneMix, terrainShore: c.materials.terrainShore }),
      ].filter(Boolean).join('\n\n');
    },
  },
  {
    id: 'finishes-table',
    file: '03-geometry-material-color.md',
    build: (c) => {
      const rows = Object.entries(c.materials.finishes).map(([k, m]) => [
        tick(k), m.roughness ?? '', m.sheen ?? '', m.sheenColor ?? '', m.clearcoat ?? '', m.iridescence ?? '', m.emissive ? `${m.emissive} × ${m.emissiveIntensity ?? 1}` : '', m.note ?? '',
      ]);
      return `${source(c, 'materials')}\n\n${table(['Finish', 'Roughness', 'Sheen', 'Sheen colour', 'Clearcoat', 'Iridescence', 'Emissive', 'Note'], rows)}`;
    },
  },

  // ── 04 tiles & objects
  {
    id: 'tile-standard',
    file: '04-tiles-objects.md',
    build: (c) => {
      const { slots, ...rest } = c.standards.tile;
      const slotRows = Object.entries(slots).map(([k, v]) => [tick(k), vec(v)]);
      return `${source(c, 'standards')}\n\n${kv('standards', rest, ['tile'])}\n\n**Object slots** (tile-local x, z in u; origin at the tile centre)\n\n${table(['Slot', 'Position'], slotRows)}`;
    },
  },
  {
    id: 'surfaces',
    file: '04-tiles-objects.md',
    build: (c) => {
      const rows = Object.entries(c.tiles.surfaces).map(([code, s]) => [tick(code), s.id, s.label, yes(s.walkable), yes(s.ground), num(s.cost), `grass ${s.scatter.grass}, flowers ${s.scatter.flowers}, pebbles ${s.scatter.pebbles}`]);
      const compat = c.tiles.edgeCompat.map(([a, b]) => `${tick(a)} ↔ ${tick(b)}`).join(', ');
      return `${source(c, 'tiles')}\n\n${table(['Code', 'Id', 'Label', 'Walkable', 'Ground', 'Cost', 'Scatter per cell'], rows)}\n\n**Cell codes allowed to face each other across a tile edge:** ${compat}`;
    },
  },
  {
    id: 'tile-types',
    file: '04-tiles-objects.md',
    build: (c) => {
      const rows = Object.entries(c.tiles.types).map(([k, t]) => {
        const e = edgesOf(t.cells);
        return [tick(k), t.label, tick(t.cells.join('/')), `${e.n} ${e.e} ${e.s} ${e.w}`, (t.tags ?? []).join(', '), `${t.cap} / ${t.body}`, t.status ?? ''];
      });
      return `${source(c, 'tiles')}\n\nCells are listed north to south, rows separated by \`/\`; edges are read clockwise (N, E, S, W).\n\n${table(['Type', 'Label', 'Cells', 'Edges N E S W', 'Tags', 'Cap / body material', 'Status'], rows)}`;
    },
  },
  {
    id: 'objects-table',
    file: '04-tiles-objects.md',
    build: (c) => {
      const rows = Object.entries(c.objects.objects).map(([k, o]) => [
        tick(k), o.category, `r ${num(o.footprint.radius)}${o.footprint.blocks ? ', blocks' : ''}`, num(o.height), Object.keys(o.anchors ?? {}).join(', '),
        Object.keys(o.variants).map((v) => (v === o.defaultVariant ? `**${v}**` : v)).join(', '), o.status ?? '',
      ]);
      return `${source(c, 'objects')}\n\nThe default variant is bold.\n\n${table(['Object', 'Category', 'Footprint', 'Height', 'Anchors', 'Variants', 'Status'], rows)}`;
    },
  },
  {
    id: 'scene-layout',
    file: '04-tiles-objects.md',
    build: (c) => {
      const t = c.scene.tiles;
      const xs = t.map((p) => p.x), zs = t.map((p) => p.z);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
      const head = ['z \\ x', ...Array.from({ length: x1 - x0 + 1 }, (_, i) => String(x0 + i))];
      const rows: unknown[][] = [];
      for (let z = z0; z <= z1; z++) {
        const row: unknown[] = [String(z)];
        for (let x = x0; x <= x1; x++) {
          const p = t.find((q) => q.x === x && q.z === z);
          row.push(p ? `${p.id} (${p.type}, rot ${p.rot}, level ${p.level})` : '·');
        }
        rows.push(row);
      }
      const st = validateContent(c).stats;
      const m = (k: string) => (st[k] === undefined ? '–' : String(st[k]));
      const measured = [
        ['Tiles', m('tiles')], ['Placed objects', m('objects')], ['Seams checked', m('connections')], ['Broken seams', m('badConnections')],
        ['Walkable cells', m('walkableCells')], ['Navigation islands', m('navComponents')], ['Points of interest', m('pois')], ['Walk-to points reachable from spawn', m('reachablePois')],
        ['Variant swaps proven neutral', m('variantSwaps')], ['Palette colours / outside limits', `${m('paletteColors')} / ${m('paletteOutOfLimits')}`], ['Validator errors / warnings', `${m('errors')} / ${m('warnings')}`],
      ];
      return `${source(c, 'scene')}\n\n**${c.scene.label}** (seed ${c.scene.seed}), ${t.length} tiles\n\n${table(head, rows)}\n\n**Measured by the validator** (\`npm run validate\`)\n\n${table(['Check', 'Result'], measured)}`;
    },
  },

  // ── 05 creature identity & behaviour
  {
    id: 'creature-profile',
    file: '05-creature-identity-behavior.md',
    build: (c) => {
      const cr = c.creature, s = c.standards.creature;
      const within = (v: number, r: readonly number[]) => (v >= r[0] && v <= r[1] ? 'ok' : 'OUT OF RANGE');
      const checks = [
        ['Body height', num(cr.body.height), `${vec(s.heightRange)}`, within(cr.body.height, s.heightRange)],
        ['Body width', num(cr.body.width), `${vec(s.widthRange)}`, within(cr.body.width, s.widthRange)],
        ['Eye line (fraction of height)', num(cr.face.eyeLine), `${vec(s.eyeLineRange)}`, within(cr.face.eyeLine, s.eyeLineRange)],
        ['Signature features', cr.silhouette.signature.length, `≤ ${s.maxSignatureFeatures}`, cr.silhouette.signature.length <= s.maxSignatureFeatures ? 'ok' : 'TOO MANY'],
        ['Detail features', cr.silhouette.details.length, `≤ ${s.maxDetailFeatures}`, cr.silhouette.details.length <= s.maxDetailFeatures ? 'ok' : 'TOO MANY'],
      ];
      return [
        source(c, 'creature', 'standards'),
        `**${cr.name}**, ${cr.epithet}. Species id ${tick(cr.species)}.`,
        `> ${cr.concept}`,
        `**Personality:** ${cr.personality.summary}`,
        `- Traits: ${cr.personality.traits.join(', ')}\n- Likes: ${cr.personality.likes.join(', ')}\n- Quirks: ${cr.personality.quirks.join('; ')}`,
        `**Silhouette**\n\n- Signature: ${cr.silhouette.signature.join('; ')}\n- Details: ${cr.silhouette.details.join('; ')}`,
        `**Checked against the standards**\n\n${table(['Measure', 'Curlet', 'Standard', ''], checks)}`,
      ].join('\n\n');
    },
  },
  {
    id: 'creature-geometry',
    file: '05-creature-identity-behavior.md',
    build: (c) => {
      const { species: _s, name: _n, epithet: _e, concept: _c, personality: _p, silhouette: _si, variants: _v, defaultVariant: _d, meta: _m, $schema: _$, ...geo } = c.creature;
      return `${source(c, 'creature')}\n\n${kv('creature', geo)}`;
    },
  },
  {
    id: 'variants-table',
    file: '05-creature-identity-behavior.md',
    build: (c) => {
      const rows = Object.entries(c.creature.variants).map(([k, v]) => [
        tick(k), v.label, v.rarity, v.finish, Object.entries(v.colors).map(([part, ref]) => `${part} ${ref}`).join(', '), v.status ?? '', v.note ?? '',
      ]);
      return `${source(c, 'creature')}\n\nDefault variant: ${tick(c.creature.defaultVariant)}. Every variant must stay recognisable by silhouette alone.\n\n${table(['Variant', 'Label', 'Rarity', 'Finish', 'Colours (palette keys)', 'Status', 'Note'], rows)}`;
    },
  },
  {
    id: 'needs-selection',
    file: '05-creature-identity-behavior.md',
    build: (c) => {
      const needs = Object.entries(c.behavior.needs).map(([k, n]) => [tick(k), n.label, num(n.start), num(n.active), num(n.rest), num(n.sleep), num(n.play), num(n.night)]);
      return `${source(c, 'behavior')}\n\nNeed change per second while in each mode.\n\n${table(['Need', 'Label', 'Start', 'Active', 'Rest', 'Sleep', 'Play', 'Night'], needs)}\n\n${kv('behavior', c.behavior.selection, ['selection'])}`;
    },
  },
  {
    id: 'behaviors-table',
    file: '05-creature-identity-behavior.md',
    build: (c) => {
      const rows = Object.entries(c.behavior.behaviors).map(([k, b]) => [
        tick(k), b.label, b.mode, num(b.weight), `${num(b.cooldown[0])}–${num(b.cooldown[1])} s`,
        Object.entries(b.when ?? {}).map(([w, v]) => `${w}=${v}`).join(', '), Object.entries(b.score).map(([t, v]) => `${t} ${num(v as number)}`).join(', '), stepsSummary(b.steps),
      ]);
      return `${source(c, 'behavior')}\n\n${table(['Behaviour', 'Label', 'Mode', 'Weight', 'Cooldown', 'Allowed when', 'Score terms', 'Steps'], rows)}`;
    },
  },
  {
    id: 'reactions-table',
    file: '05-creature-identity-behavior.md',
    build: (c) => {
      const trig = (r: (typeof c.behavior.reactions)[string]) =>
        r.trigger
          ? `${r.trigger.stimuli.join(' / ')} landing within ${num(r.trigger.radius)} u (chance ${num(r.trigger.chance, 2)}, curiosity ×${num(r.trigger.curiosity, 2)}); interrupts ${r.trigger.interrupts.map(tick).join(', ')}`
          : 'the player';
      const rows = Object.entries(c.behavior.reactions).map(([k, r]) => [tick(k), r.description, trig(r), `${num(r.cooldown)} s`, r.priority, stepsSummary(r.steps), r.sleeping ? stepsSummary(r.sleeping) : '']);
      return `${source(c, 'behavior')}\n\n${table(['Reaction', 'Description', 'Set off by', 'Cooldown', 'Priority', 'Steps', 'Steps while asleep'], rows)}`;
    },
  },

  // ── 06 motion, animation, VFX
  {
    id: 'animation-channels',
    file: '06-motion-animation-vfx.md',
    build: (c) => {
      const rows = Object.entries(c.animation.channels).map(([k, ch]) => [tick(k), ch.label, num(ch.rest), num(ch.min), num(ch.max)]);
      return `${source(c, 'animation')}\n\n${table(['Channel', 'Label', 'Rest', 'Min', 'Max'], rows)}`;
    },
  },
  {
    id: 'procedural-motion',
    file: '06-motion-animation-vfx.md',
    build: (c) => `${source(c, 'animation')}\n\n${kv('animation', c.animation.procedural, ['procedural'])}`,
  },
  {
    id: 'clips-table',
    file: '06-motion-animation-vfx.md',
    build: (c) => {
      const rows = Object.entries(c.animation.clips).map(([k, cl]) => [
        tick(k), `${num(cl.duration)} s`, cl.loop ? 'loop' : 'one-shot', Object.keys(cl.tracks).join(', '), (cl.events ?? []).map((e) => `${e.name}@${num(e.t)}`).join(', '), cl.description ?? '',
      ]);
      return `${source(c, 'animation')}\n\n${table(['Clip', 'Duration', 'Type', 'Tracks', 'Events', 'Description'], rows)}`;
    },
  },
  {
    id: 'vfx-table',
    file: '06-motion-animation-vfx.md',
    build: (c) => `${source(c, 'environment')}\n\n${kv('environment', c.environment.vfx, ['vfx'])}`,
  },

  // ── 07 lighting, camera, environment
  {
    id: 'clock-time-keys',
    file: '07-lighting-camera-environment.md',
    build: (c) => {
      const keys = c.environment.timeKeys.map((k) => [num(k.hour, 2), k.label, `${num(k.sunAzimuth, 1)}° / ${num(k.sunElevation, 1)}°`, `${k.sunColor} × ${num(k.sunIntensity)}`, num(k.shadowIntensity), `${k.hemiSky} / ${k.hemiGround} × ${num(k.hemiIntensity)}`, `${k.skyTop} → ${k.skyBottom}`, num(k.envIntensity), num(k.exposure), num(k.night)]);
      return `${source(c, 'environment')}\n\n${kv('environment', c.environment.clock, ['clock'])}\n\n${table(['Hour', 'Label', 'Sun azimuth / elevation', 'Sun colour × intensity', 'Shadow', 'Hemisphere sky / ground × intensity', 'Sky top → bottom', 'Env', 'Exposure', 'Night'], keys)}`;
    },
  },
  {
    id: 'camera-presets',
    file: '07-lighting-camera-environment.md',
    build: (c) => {
      const rows = Object.entries(c.environment.camera.presets).map(([k, p]) => [tick(k) + (k === c.environment.camera.default ? ' (default)' : ''), p.label, `${num(p.yaw, 1)}°`, `${num(p.pitch, 1)}°`, `${num(p.fov, 1)}°`, num(p.zoom), vec(p.target)]);
      return `${source(c, 'environment')}\n\n${table(['Preset', 'Label', 'Yaw', 'Pitch', 'Fov', 'Zoom', 'Target'], rows)}`;
    },
  },
  {
    id: 'wind-grass-shadows',
    file: '07-lighting-camera-environment.md',
    build: (c) => `${source(c, 'environment')}\n\n${kv('environment', { toy: c.environment.toy, dayGrade: c.environment.dayGrade, wind: c.environment.wind, grass: c.environment.grass, shadows: c.environment.shadows, fill: c.environment.fill })}`,
  },
  {
    id: 'solar-orbit',
    file: '07-lighting-camera-environment.md',
    build: (c) => [source(c, 'environment'), c.environment.solar ? kv('environment', c.environment.solar, ['solar']) : ''].join('\n\n'),
  },
  {
    id: 'atmospheric-sunlight',
    file: '07-lighting-camera-environment.md',
    build: (c) => {
      const config = c.environment.atmosphericSunlight;
      if (!config) return source(c, 'environment');
      const { tiers, profiles, ...settings } = config;
      const tierRows = Object.entries(tiers).map(([id, tier]) => [tick(id), tier.steps, tier.resolution, tier.particles, tier.samples]);
      const profileRows = Object.entries(profiles).map(([id, p]) => [tick(id), p.strength, p.density, p.height, p.length, p.tint, p.particles, p.particleTint, p.moonlight ?? 0, p.directSky === false ? 'blocked' : 'open']);
      return [
        source(c, 'environment'),
        kv('environment', settings, ['atmosphericSunlight']),
        table(['Tier', 'Steps', 'Buffer scale', 'Particle fraction', 'Scene MSAA'], tierRows),
        table(['Scene', 'Strength', 'Density', 'Height (m)', 'Reach (m)', 'Tint', 'Motes', 'Mote tint', 'Moon', 'Direct sky'], profileRows),
      ].join('\n\n');
    },
  },

  {
    id: 'backdrops-grade',
    file: '07-lighting-camera-environment.md',
    build: (c) => {
      const rows = Object.entries(c.environment.backdrops).map(([k, b]) => [tick(k), b.label, b.mode, b.top ?? '', b.bottom ?? '']);
      return `${source(c, 'environment')}\n\n${table(['Backdrop', 'Label', 'Mode', 'Top', 'Bottom'], rows)}\n\n${kv('environment', c.environment.nightGrade, ['nightGrade'])}`;
    },
  },
  {
    id: 'reactive-surfaces',
    file: '07-lighting-camera-environment.md',
    build: (c) => {
      const { cycle, ...weather } = c.environment.weather;
      return `${source(c, 'environment')}\n\n${kv('environment', { weather: { ...weather, cycle }, surfaces: c.environment.surfaces })}`;
    },
  },

  // ── 08 economy, rarity, gacha
  {
    id: 'rarity-table',
    file: '08-economy-rarity-gacha.md',
    build: (c) => {
      const cv = (r: string) => Object.values(c.creature.variants).filter((v) => v.rarity === r).length;
      const ov = (r: string) => Object.values(c.objects.objects).reduce((n, o) => n + Object.values(o.variants).filter((v) => v.rarity === r).length, 0);
      const rows = Object.entries(c.economy.rarities)
        .sort((a, b) => a[1].order - b[1].order)
        .map(([k, r]) => [tick(k), r.label, r.color, num(r.weight), `× ${num(r.pointsMultiplier)}`, `${num(c.creature.economy.basePointsPerMinute * r.pointsMultiplier)} / min`, cv(k), ov(k)]);
      return `${source(c, 'economy', 'creature', 'objects')}\n\n${table(['Rarity', 'Label', 'Colour', 'Base weight', 'Points multiplier', `${c.economy.currency.plural} per minute (awake, base)`, 'Creature variants', 'Object variants'], rows)}`;
    },
  },
  {
    id: 'passive-rules',
    file: '08-economy-rarity-gacha.md',
    build: (c) =>
      `${source(c, 'economy', 'creature')}\n\nCurrency: **${c.economy.currency.name}** (${tick(c.economy.currency.id)}, plural ${c.economy.currency.plural}). Base generation is ${num(c.creature.economy.basePointsPerMinute)} per minute per creature, scaled by rarity.\n\n${kv('economy', c.economy.passive, ['passive'])}`,
  },
  {
    id: 'egg-odds',
    file: '08-economy-rarity-gacha.md',
    build: (c) => {
      const rows = Object.entries(c.economy.eggs).map(([k, e]) => {
        const total = Object.values(e.rarityWeights).reduce((a, b) => a + b, 0) || 1;
        const odds = Object.entries(e.rarityWeights).map(([r, w]) => `${r} ${num((100 * w) / total, 1)}%`).join(', ');
        return [tick(k), e.label, num(e.cost), `${num(e.hatchMinutes)} min`, e.pool.map((p) => `${p.species} ×${num(p.weight)}`).join(', '), odds, e.status];
      });
      return `${source(c, 'economy')}\n\nOdds are the egg's rarity weights normalised to percentages.\n\n${table(['Egg', 'Label', 'Cost', 'Hatch', 'Species pool', 'Rarity odds', 'Status'], rows)}`;
    },
  },
  {
    id: 'unlocks-table',
    file: '08-economy-rarity-gacha.md',
    build: (c) => {
      const ov = c.economy.objectVariants.map((o) => [tick(`${o.object}/${o.variant}`), num(o.cost), o.status]);
      const tu = c.economy.tileUnlocks.map((t) => [tick(t.id), t.label, t.type, num(t.cost), t.status]);
      return `${source(c, 'economy')}\n\n**Colour gacha**\n\n${kv('economy', c.economy.colorGacha, ['colorGacha'])}\n\n**Object variant unlocks**\n\n${table(['Object / variant', 'Cost', 'Status'], ov)}\n\n**Tile unlocks**\n\n${table(['Id', 'Label', 'Tile type', 'Cost', 'Status'], tu)}`;
    },
  },

  // ── 08 collection catalog (Content & Collection V1.0)
  {
    id: 'collection-capsules',
    file: '08-economy-rarity-gacha.md',
    build: (c) => {
      const capRows = Object.entries(c.collection.capsules).map(([k, x]) => {
        const total = Object.values(x.rarityWeights).reduce((a, b) => a + b, 0) || 1;
        const odds = Object.entries(x.rarityWeights).map(([r, w]) => `${r} ${num((100 * w) / total, 1)}%`).join(', ');
        return [tick(k), x.label, num(x.cost), odds, x.note ?? ''];
      });
      let previousSlots = 0;
      const tierRows = c.collection.capacities.map((t, i) => {
        const added = Math.max(0, t.tiles - previousSlots);
        previousSlots = Math.max(previousSlots, t.tiles);
        return [String(i), num(t.tiles), num(added), num(t.cost)];
      });
      const exRows = Object.entries(c.economy.rarities)
        .sort((a, b) => a[1].order - b[1].order)
        .map(([r]) => [tick(r), num(c.collection.exchangeDew[r] ?? 0)]);
      const reveal = c.collection.capsuleReveal;
      const revealTable = reveal ? `\n\n**Capsule reveal**\n\n${kv('collection', reveal, ['capsuleReveal'])}` : '';
      return `${source(c, 'collection', 'economy')}\n\n**Capsules** (roll a rarity tier by weights, then uniformly among that tier's acquirable entries)\n\n${table(['Capsule', 'Label', 'Cost', 'Rarity odds', 'Note'], capRows)}\n\n**Land expansion tiers** (purchased land ownership only; every tier unlocks empty land slots and never grants monsters, places tiles or adds monster capacity by itself)\n\n${table(['Tier', 'Unlocked land slots', 'Slots added', 'Cost'], tierRows)}\n\n**Duplicate exchange (dew)**\n\n${table(['Rarity', 'Dew'], exRows)}${revealTable}`;
    },
  },
  {
    id: 'collection-themes',
    file: '08-economy-rarity-gacha.md',
    build: (c) =>
      `${source(c, 'collection')}\n\n${table(
        ['Habitat', 'Label', 'Status', 'Capsule rarity', 'Tiles bound', 'Theme'],
        Object.entries(c.collection.habitats).map(([k, h]) => [tick(k), h.label, h.status, h.rarity, `${h.tiles.filter((t) => t.tile).length}/9`, h.theme]),
      )}`,
  },
  {
    id: 'collection-families',
    file: '08-economy-rarity-gacha.md',
    build: (c) =>
      `${source(c, 'collection')}\n\n${table(
        ['Family', 'Label', 'Status', 'Sockets', 'Skins', 'Concept'],
        Object.entries(c.collection.bodies).map(([k, b]) => [
          tick(k), b.label, b.status, Object.keys(b.sockets).join(', '), String(Object.values(c.collection.skins).filter((s) => s.bodies.includes(k)).length), b.concept,
        ]),
      )}`,
  },
  {
    id: 'collection-skins',
    file: '08-economy-rarity-gacha.md',
    build: (c) =>
      `${source(c, 'collection', 'creature')}\n\n${table(
        ['Skin', 'Label', 'Group', 'Rarity', 'Status', 'Bodies', 'Pattern', 'Acquired as'],
        Object.entries(c.collection.skins).map(([k, s]) => [tick(k), s.label, s.family, s.rarity, s.status, s.bodies.join(', '), s.presentation.pattern ?? '', s.binding ? `${s.binding.species}/${s.binding.variant}` : '']),
      )}`,
  },
  {
    id: 'collection-rewards',
    file: '08-economy-rarity-gacha.md',
    build: (c) => {
      const tr = Object.entries(c.collection.tileRewards).map(([k, r]) => [tick(k), r.label, r.rarity, r.status, `${r.habitat}/${r.tile}`, Object.entries(r.materials ?? {}).map(([f, t]) => `${f}→${t}`).join(', ')]);
      const or = Object.entries(c.collection.objectRewards).map(([k, r]) => [tick(k), r.label, r.rarity, r.status, `${r.object}/${r.variant}`]);
      return `${source(c, 'collection', 'tiles', 'objects')}\n\n**Tile rewards** (habitat capsule)\n\n${table(['Id', 'Label', 'Rarity', 'Status', 'Habitat / tile', 'Material remap'], tr)}\n\n**Object rewards** (bound object variants)\n\n${table(['Id', 'Label', 'Rarity', 'Status', 'Object / variant'], or)}`;
    },
  },

  // ── 09 UX/UI & desktop
  {
    id: 'desktop-window',
    file: '09-ux-ui-desktop.md',
    build: (c) => `${source(c, 'desktop')}\n\n${kv('desktop', { window: c.desktop.window, camera: c.desktop.camera, channel: c.desktop.channel })}`,
  },
  {
    id: 'quality-tiers',
    file: '09-ux-ui-desktop.md',
    build: (c) => {
      const rows = Object.entries(c.desktop.quality.tiers).map(([k, t]) => [
        tick(k) + (k === c.desktop.quality.default ? ' (default)' : ''), t.label, num(t.pixelRatio), yes(t.shadows) + (t.shadows ? ` ${t.shadowMapSize}px` : ''), yes(t.ao), yes(t.antialias), `${t.fpsActive} / ${t.fpsIdle} / ${t.fpsBackground}`, `${num(t.particleScale)} / ${num(t.grassScale)}`,
      ]);
      return `${source(c, 'desktop')}\n\n${table(['Tier', 'Label', 'Pixel ratio', 'Shadows', 'AO', 'Antialias', 'FPS active / idle / background', 'Particles / grass scale'], rows)}`;
    },
  },
  {
    id: 'adaptive-hud',
    file: '09-ux-ui-desktop.md',
    build: (c) => `${source(c, 'desktop')}\n\n${kv('desktop', { adaptive: c.desktop.adaptive, hud: c.desktop.hud })}`,
  },

  // ── decisions
  {
    id: 'adr-index',
    file: 'decisions/README.md',
    build: () => {
      const dir = path.join(DIRS.bible, 'decisions');
      const rows = listDir(dir)
        .filter((f) => /^\d{4}-.+\.md$/.test(f))
        .map((f) => {
          const text = norm(fs.readFileSync(path.join(dir, f), 'utf8'));
          const title = /^# (.+)$/m.exec(text)?.[1] ?? f;
          const status = /^Status: (.+)$/m.exec(text)?.[1] ?? '';
          return [`[${f.slice(0, 4)}](${f})`, title.replace(/^ADR \d+:\s*/, ''), status];
        });
      return table(['ADR', 'Decision', 'Status'], rows);
    },
  },

  // ── 11 technique library
  {
    id: 'technique-index',
    file: '11-technique-library.md',
    build: (c) => {
      const rows = Object.entries(c.techniques.techniques)
        .sort(([a, x], [b, y]) => x.category.localeCompare(y.category) || a.localeCompare(b))
        .map(([id, t]) => [tick(id), t.category, t.status, t.version, t.sources.map((s) => `${s.name} (${s.use})`).join('; ')]);
      return `${source(c, 'techniques')}\n\n${table(['Technique', 'Category', 'Status', 'v', 'Sources'], rows)}`;
    },
  },
  {
    id: 'research-log',
    file: '11-technique-library.md',
    build: (c) =>
      `${source(c, 'techniques')}\n\n${table(
        ['Source', 'Licence', 'Review', 'Installed', 'Outcome'],
        Object.values(c.techniques.research).map((r) => [r.url ? `[${r.name}](${r.url})` : r.name, r.license, r.review, yes(r.installed), r.outcome]),
      )}`,
  },
  {
    id: 'technique-validated',
    file: '11-technique-library.md',
    build: (c) => {
      const validated = Object.entries(c.techniques.techniques)
        .filter(([, t]) => t.status === 'validated')
        .sort(([a, x], [b, y]) => x.category.localeCompare(y.category) || a.localeCompare(b));
      if (!validated.length) return '_(none yet)_';
      const one = ([id, t]: [string, Content['techniques']['techniques'][string]]): string =>
        [
          `#### ${t.title} (${tick(id)}, v${t.version}, ${t.category})`,
          '',
          t.summary,
          '',
          `- **Code:** ${(t.implementation?.files ?? []).map(tick).join(', ')}`,
          `- **Use:** ${t.implementation?.usage ?? ''}`,
          ...(t.parameters.length ? ['- **Parameters:**', ...t.parameters.map((p) => `  - ${tick(p.name)} at ${tick(p.where)}: ${p.note}`)] : []),
          `- **Examples:** ${t.evidence.map((e) => `[${path.basename(e)}](../${e})`).join(', ')}`,
          ...(t.measured.length ? ['- **Measured:**', ...t.measured.map((m) => `  - ${m.metric}: ${m.before} → ${m.after} (${m.method})`)] : []),
          '- **Limitations:**',
          ...t.limitations.map((l) => `  - ${l}`),
        ].join('\n');
      return `${source(c, 'techniques')}\n\n${validated.map(one).join('\n\n')}`;
    },
  },

  // ── 12 world scale and creature size
  {
    id: 'world-scale-standard',
    file: '12-world-scale.md',
    build: (c) => {
      const s = c.standards.scale, t = c.standards.tile, m = s.metersPerUnit;
      const nav = t.size / (t.cellsPerSide * t.navSubdivision);
      const cm = (v: number) => `${num(v * 100, 0)} cm`;
      const rows: unknown[][] = [
        ['World unit', `1 u = ${num(m)} m`, 'Every distance in `content/` and in code is metres'],
        ['Tile', `${num(t.size * m)} m × ${num(t.size * m)} m`, 'The modular ground tile (`standards.tile.size`)'],
        ['Surface cell', `${num((t.size / t.cellsPerSide) * m)} m`, `${t.cellsPerSide} × ${t.cellsPerSide} per tile: surface type, scatter, the surface state grid`],
        ['Navigation cell', `${num(nav * m)} m`, `${t.navSubdivision} × ${t.navSubdivision} per surface cell: paths and blocking run here`],
        ['Elevation level', `${num(t.levelHeight * m)} m`, 'Height of one tile level'],
        ['Clearance beyond capsule', `${num((t.physicalClearance ?? 0.05) * m)} m`, 'Extra horizontal navigation spacing from a solid collider, beyond the capsule radius'],
        ['Calibration human', `${cm(s.human.height)} tall`, `shoulders ${cm(s.human.shoulderWidth)}, eyes ${cm(s.human.eyeHeight)}: the proposed calibration standard, drawn by Scale Reference Mode`],
        ['Creature limit', `≤ ${cm(s.creature.maxHeight)}`, `Standing or resting height, permanent features (curl, bud, leaf) included; the poses counted are ${s.creature.restClips.map(tick).join(', ')}`],
        ['Creature peak', `≤ ${cm(s.creature.maxPeakHeight)}`, 'Not even a leap or a stretch carries a creature above the human reference'],
        ['Trees against the creature', `≥ ${num(s.treeToCreatureMin, 1)} ×`, 'The smallest placed tree is at least this many times the creature, so creatures read visibly smaller than trees'],
        ['Rarity changes size', yes(s.creature.sizeFollowsRarity), 'Never: size belongs to the species'],
      ];
      const cats = Object.entries(s.categories).map(([k, v]) => [tick(k), `${cm(v.height[0])} to ${cm(v.height[1])}`, v.note]);
      return `${source(c, 'standards')}\n\n${table(['Quantity', 'Value', 'Meaning'], rows)}\n\n**Real-world height of a fully grown object, by category** (at placement scale 1)\n\n${table(['Category', 'Height', 'Note'], cats)}`;
    },
  },
  {
    id: 'creature-size-table',
    file: '12-world-scale.md',
    build: (c) => {
      const s = c.standards.scale;
      const m = measureCreature(c);
      const cm = (v: number) => `${num(v * 100, 1)} cm`;
      const head: unknown[][] = [
        ['Standing or resting height (limit)', cm(m.height), `≤ ${cm(s.creature.maxHeight)}`, m.height <= s.creature.maxHeight ? 'ok' : 'OVER'],
        ['Tallest of those poses', m.tallestClip, '', ''],
        ['Rest pose', cm(m.rest), `≤ ${cm(s.creature.maxHeight)}`, m.rest <= s.creature.maxHeight ? 'ok' : 'OVER'],
        ['Highest point of any clip', `${cm(m.peak)} (${m.peakClip})`, `≤ ${cm(s.creature.maxPeakHeight)}`, m.peak <= s.creature.maxPeakHeight ? 'ok' : 'OVER'],
        ['Body width / depth at rest', `${cm(m.width)} / ${cm(m.depth)}`, `body.width × scale = ${cm(creatureBodyWidth(c))}`, ''],
        ['Design size to metres', `body.height ${num(c.creature.body.height)} × scale ${num(c.creature.scale)} = ${cm(c.creature.body.height * c.creature.scale)} body`, 'the curl, bud and leaf add the rest', ''],
        ['Against the human', `${num((m.height / s.human.height) * 100, 0)} % of ${cm(s.human.height)}`, '', ''],
      ];
      const clips = Object.entries(m.byClip)
        .sort((a, b) => b[1] - a[1])
        .map(([k, v]) => [tick(k), cm(v), s.creature.restClips.includes(k) ? 'standing or resting: limited' : 'action: reported', s.creature.restClips.includes(k) ? (v <= s.creature.maxHeight ? 'ok' : 'OVER') : v <= s.creature.maxPeakHeight ? 'ok' : 'OVER PEAK']);
      return `> Measured from the built rig by \`measureCreature\` (\`src/render/scale.ts\`): every clip sampled, every visible mesh counted vertex by vertex, the contact blob and the night halo excluded.\n\n${table(['Measure', 'Value', 'Limit', ''], head)}\n\n**Tallest pose of every clip**\n\n${table(['Clip', 'Height', 'Counts as', ''], clips)}`;
    },
  },
  {
    id: 'object-scale-table',
    file: '12-world-scale.md',
    build: (c) => {
      const s = c.standards.scale;
      const { slots } = resolveSlots(c, resolveTiles(c).tiles);
      const cm = (v: number) => `${num(v * 100, 0)}`;
      const rows = Object.entries(c.objects.objects).map(([id, o]) => {
        const r = s.categories[o.category]?.height ?? [0, 0];
        const h = o.height * o.scale * s.metersPerUnit;
        const placed = slots.filter((p) => p.fill.object === id).map((p) => o.height * p.scale * s.metersPerUnit);
        const span = placed.length ? (Math.min(...placed) === Math.max(...placed) ? cm(placed[0]) : `${cm(Math.min(...placed))} to ${cm(Math.max(...placed))}`) : '–';
        return [tick(id), o.category, num(o.height), num(o.scale, 2), cm(h), `${cm(r[0])} to ${cm(r[1])}`, span, h >= r[0] && h <= r[1] ? 'ok' : 'OUT'];
      });
      return `${source(c, 'objects', 'standards')}\n\nHeights in centimetres. The real height of an object is its design \`height\` times its metric \`scale\` (and times the placement scale, which the scene may set per slot).\n\n${table(['Object', 'Category', 'Design height (u)', 'Scale', 'Height (cm)', 'Category range (cm)', 'As placed (cm)', ''], rows)}`;
    },
  },
  {
    id: 'framing-table',
    file: '12-world-scale.md',
    build: (c) => {
      const f = c.environment.camera.framings, d = c.desktop.camera;
      const rows = Object.entries(f).map(([k, v]) => [tick(k), num(v.zoom, 2), num(v.follow, 2), k === d.framing ? `desktop default (zoom ${num(d.zoom, 2)})` : '']);
      return `${source(c, 'environment', 'desktop')}\n\n${table(['Framing', 'Zoom (× the distance that fits the diorama)', 'Follow (0 = fixed, 1 = on the creature)', 'Used as'], rows)}\n\nThe desktop zoom range is ${vec(d.zoomRange, 2)}; its camera revision is ${d.revision} (a framing saved under an older revision is dropped once).`;
    },
  },
  {
    id: 'cutaway-settings',
    file: '12-world-scale.md',
    build: (c) => {
      const k = c.environment.camera.cutaway;
      const flagged = Object.entries(c.materials.materials).filter(([, d]) => d.cutaway).map(([id]) => tick(id));
      const rows: unknown[][] = [
        ['Enabled', yes(k.enabled), 'Switch off to see every crown whole (the Cutaway chip in the Studio toolbar does the same for the session)'],
        ['Hole radius', `${num(k.radius * 100, 0)} cm`, 'Around the line of sight from the camera to the creature'],
        ['Softness', num(k.softness, 2), `The outer ${num(k.softness * 100, 0)} % of the radius is dithered; the clear core is ${num(k.radius * (1 - k.softness) * 100, 0)} cm`],
        ['Fade-in distance', `${num(k.fadeDistance * 100, 0)} cm`, 'Foliage this far in front of the creature or nearer fades in, so nothing next to the creature pops'],
        ['Backing radius', `${num(k.backing * 100, 0)} cm`, 'Always cut: the creature itself is behind it. Further out the hole opens only where the view ray still ends on the tile footprint, so it never shows the backdrop (or the desktop) except in a thin ring around the creature at the very edge'],
        ['Materials that are cut', flagged.join(', ') || '–', 'Crowns only: bark, ground, props and the creature are never cut'],
      ];
      return `${source(c, 'environment', 'materials')}\n\n${table(['Setting', 'Value', 'Meaning'], rows)}`;
    },
  },

  // ── 13 hybrid pipeline and specialist skills
  {
    id: 'skill-sources',
    file: '13-hybrid-pipeline-and-skills.md',
    build: (c) => {
      const rows = Object.entries(c.skills.sources).map(([id, s]) => {
        const mine = Object.values(c.skills.skills).filter((k) => k.source === id);
        const bytes = mine.reduce((n, k) => n + (k.install?.bytes ?? 0), 0);
        return [`[${s.name}](${s.repo})`, s.group, s.licenseFiles.includes('NOTICE') ? `${s.license} + NOTICE` : s.license, tick(s.commit.slice(0, 10)), s.version, mine.length, `${num(bytes / 1000, 0)} kB`, s.requires];
      });
      return `${source(c, 'skills')}\n\n${table(['Source', 'Group', 'Licence', 'Commit', 'Version', 'Skills', 'Installed', 'Needs'], rows)}`;
    },
  },
  {
    id: 'skill-registry',
    file: '13-hybrid-pipeline-and-skills.md',
    build: (c) => {
      const order = Object.keys(c.skills.sources);
      const rows = Object.entries(c.skills.skills)
        .sort(([a, x], [b, y]) => order.indexOf(x.source) - order.indexOf(y.source) || a.localeCompare(b))
        .map(([id, k]) => [tick(id), k.role, k.source, k.status, k.loadedVia, k.inspection.bodyRead, `${k.inspection.scriptsRead.length}/${k.install?.scripts ?? 0}`, k.overlaps.map(tick).join(' ')]);
      return `${source(c, 'skills')}\n\n${table(['Skill', 'Role', 'Source', 'Status', 'Loaded via', 'Body', 'Scripts', 'Overlaps'], rows)}`;
    },
  },
  {
    id: 'skill-uses',
    file: '13-hybrid-pipeline-and-skills.md',
    build: (c) => {
      const rows = Object.entries(c.skills.skills).flatMap(([id, k]) =>
        k.uses.map((u) => [tick(id), u.task, u.implementation.map(tick).join(' '), u.evidence.map((e) => `[${path.basename(e)}](../${e})`).join(' '), u.result, k.benchmark ? `${k.benchmark.verdict}: ${k.benchmark.with}` : '']),
      );
      return `${source(c, 'skills')}\n\n${table(['Skill', 'Task', 'Files', 'Evidence', 'Result', 'With/without benchmark'], rows)}`;
    },
  },

  // ── 10 performance & production standards
  {
    id: 'budgets',
    file: '10-performance-production-standards.md',
    build: (c) => `${source(c, 'standards')}\n\n${kv('standards', c.standards.performance.budgets, ['performance', 'budgets'])}`,
  },
  {
    id: 'naming',
    file: '10-performance-production-standards.md',
    build: (c) => `${source(c, 'standards')}\n\n${table(['Kind', 'Convention'], Object.entries(c.standards.naming).map(([k, v]) => [tick(k), v]))}`,
  },
  {
    id: 'physical-settings',
    file: '15-physical-world.md',
    build: (c) => {
      const t = c.standards.tile, motion = physicalMotion(c);
      return `${source(c, 'standards')}\n\n${source(c, 'creature')}\n\n${table(['Setting', 'Value'], [
        ['Capsule height', `${num(motion.height)} m`],
        ['Capsule radius', `${num(motion.radius)} m`],
        ['Gravity', `${num(motion.gravity)} m/s²`],
        ['Water traversal', motion.water],
        ['Maximum tile step', `${num(t.levelHeight * t.maxStepLevels)} m`],
        ['Water surface below cap', `${num(t.waterDepth)} m`],
        ['Pond bed below cap', `${num(-pondProfile(t).bedTop)} m`],
      ])}`;
    },
  },
];

// ───────────────────────────────────────────────────────────── sync engine

export interface SyncResult {
  /** Reasons nothing could be generated (unparseable content, bad markers, missing chapters). */
  problems: string[];
  /** `file#block` entries whose text differs from what the content generates (check mode and write mode). */
  stale: string[];
  /** Files rewritten (write mode only). */
  written: string[];
  blocks: number;
  chapters: number;
}

const MARKER = /<!-- bible:(begin|end) ([a-z0-9-]+) -->/g;
const norm = (s: string): string => s.replace(/\r\n?/g, '\n');

export function syncBible(opts: { check: boolean; content?: Content; dir?: string }): SyncResult {
  const dir = opts.dir ?? DIRS.bible;
  const res: SyncResult = { problems: [], stale: [], written: [], blocks: BLOCKS.length, chapters: CHAPTERS.length };

  let content = opts.content;
  if (!content) {
    const parsed = parseContent(readAllRaw('working'));
    if (!parsed.content) {
      for (const i of parsed.issues) res.problems.push(`content does not parse: [${i.section}] ${i.message.split('\n')[0]}`);
      return res;
    }
    content = parsed.content;
  }

  // every chapter named by SECTION_BIBLE (and every chapter this tool knows) must exist
  const known = new Set(CHAPTERS.map((c) => c.file));
  for (const key of SECTION_KEYS) if (!known.has(SECTION_BIBLE[key])) res.problems.push(`SECTION_BIBLE.${key} names "${SECTION_BIBLE[key]}", which is not a registered chapter`);
  for (const ch of CHAPTERS) if (!fs.existsSync(path.join(dir, ch.file))) res.problems.push(`missing chapter bible/${ch.file}`);

  // scan markers
  const texts = new Map<string, string>();
  const seen = new Map<string, string[]>(); // block id → files it appears in
  for (const ch of CHAPTERS) {
    const file = path.join(dir, ch.file);
    if (!fs.existsSync(file)) continue;
    const text = norm(fs.readFileSync(file, 'utf8'));
    texts.set(ch.file, text);
    let open: string | null = null;
    for (const m of text.matchAll(MARKER)) {
      const [, kind, id] = m;
      if (kind === 'begin') {
        if (open) res.problems.push(`bible/${ch.file}: "${id}" begins inside "${open}"`);
        open = id;
        seen.set(id, [...(seen.get(id) ?? []), ch.file]);
      } else {
        if (open !== id) res.problems.push(`bible/${ch.file}: end of "${id}" without a matching begin`);
        open = null;
      }
    }
    if (open) res.problems.push(`bible/${ch.file}: "${open}" is never closed`);
  }
  const byId = new Map(BLOCKS.map((b) => [b.id, b]));
  for (const [id, files] of seen) {
    const b = byId.get(id);
    if (!b) res.problems.push(`unknown generated block "${id}" in bible/${files.join(', bible/')}`);
    else if (files.length > 1) res.problems.push(`generated block "${id}" appears ${files.length} times (${files.join(', ')})`);
    else if (files[0] !== b.file) res.problems.push(`generated block "${id}" belongs in bible/${b.file}, found in bible/${files[0]}`);
  }
  for (const b of BLOCKS) if (!seen.has(b.id)) res.problems.push(`bible/${b.file} is missing the marker for "${b.id}"`);
  if (res.problems.length) return res;

  // generate (all blocks first: a generator that throws must not leave half-written docs)
  const out = new Map<string, string>();
  for (const b of BLOCKS) {
    try {
      out.set(b.id, norm(b.build(content)).replace(/\s+$/, ''));
    } catch (e) {
      res.problems.push(`generator "${b.id}" failed: ${(e as Error).message}`);
    }
  }
  if (res.problems.length) return res;

  for (const [file, text] of texts) {
    let next = text;
    for (const b of BLOCKS.filter((x) => x.file === file)) {
      const re = new RegExp(`(<!-- bible:begin ${b.id} -->)[\\s\\S]*?(<!-- bible:end ${b.id} -->)`);
      const replacement = `$1\n${out.get(b.id)!.replace(/\$/g, '$$$$')}\n$2`;
      const after = next.replace(re, replacement);
      if (after !== next) res.stale.push(`${file}#${b.id}`);
      next = after;
    }
    if (next !== text && !opts.check) {
      fs.writeFileSync(path.join(dir, file), next);
      res.written.push(file);
    }
  }
  return res;
}
