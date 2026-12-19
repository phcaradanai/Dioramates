/**
 * Whole-content validation beyond the schema: cross-references, tile standard, navigation,
 * palette limits. Pure — used by tools/validate.ts, the Studio and the tests.
 */
import { SKIN_GROUPS, type Content, type PartDefT, type StepT } from './schema.ts';
import { SECTION_BIBLE, SECTION_KEYS } from './content.ts';
import { resolveTiles, resolveSlots, checkConnections, validateTileType, rotateCells } from './tiles.ts';
import { NavGrid, computePois } from './nav.ts';
import { buildPhysicalLayout, physicalMotion } from './physical.ts';
import { auditPalette } from './color.ts';
import { placedObjectIds, variantSwapTest } from './invariants.ts';
import { skillIssues, skillStats } from './skills.ts';
import { scaleIssues, type CreatureMeasure } from './scale.ts';
import { approvedVariantFilter, familyIssues, variantPool } from './families.ts';
import { validateLayout, type SpatialReport } from './placement.ts';
import { capsuleSaleIssues } from './collection.ts';
import { artisticSunDirection, elevationOf } from './solar.ts';

/**
 * The spatial-integrity gate (ADR 0044) as validation issues: ground contact, overlap, clearance, navigation, density
 * and scale of every placed object of `c.scene`. Errors fail `npm run validate` while `standards.spatial.enforce` is
 * true (the working standard); setting it false is an explicit legacy mode that demotes spatial errors to warnings.
 */
export function spatialIssues(c: Content, report: SpatialReport = validateLayout(c)): Issue[] {
  const enforce = c.standards.spatial.enforce;
  return report.issues.map((i) => {
    const where = i.ref.slot ? `${i.ref.tileId}.${i.ref.slot}` : i.ref.tileId;
    const demoted = i.severity === 'error' && !enforce;
    return {
      severity: demoted ? 'warning' : i.severity,
      area: `spatial.${i.code}.${where}`,
      message: demoted ? `${i.message} (demoted: standards.spatial.enforce is off)` : i.message,
    };
  });
}

export type Severity = 'error' | 'warning' | 'info';
export interface Issue {
  severity: Severity;
  area: string;
  message: string;
}

export interface ValidationReport {
  issues: Issue[];
  stats: Record<string, number>;
}

/**
 * `opts.measure` is the built creature measured in metres (src/render/scale.ts). It needs the renderer's rig, so the
 * callers that can build one (the CLI, the Studio, the tests) pass it; without it the creature is checked by its declared body only.
 */
export function validateContent(c: Content, opts: { measure?: CreatureMeasure } = {}): ValidationReport {
  const issues: Issue[] = [];
  const err = (area: string, message: string) => issues.push({ severity: 'error', area, message });
  const warn = (area: string, message: string) => issues.push({ severity: 'warning', area, message });
  const stats: Record<string, number> = {};

  // ── meta ↔ Bible
  for (const key of SECTION_KEYS) {
    const meta = c[key].meta;
    if (meta.bible !== SECTION_BIBLE[key]) err('meta', `${key}: meta.bible "${meta.bible}" should be "${SECTION_BIBLE[key]}"`);
  }

  // ── palette references
  const pal = c.palette.colors;
  const colorRef = (area: string, ref: string | undefined) => {
    if (!ref) return;
    if (ref.startsWith('#')) warn(area, `literal colour ${ref} (use a palette key)`);
    else if (!pal[ref]) err(area, `unknown palette key "${ref}"`);
  };
  for (const [k, m] of Object.entries(c.materials.materials)) {
    colorRef(`materials.${k}`, m.color);
    colorRef(`materials.${k}`, m.emissive);
    colorRef(`materials.${k}`, m.sheenColor);
    colorRef(`materials.${k}.terrainFinish.shade`, m.terrainFinish?.shade);
    colorRef(`materials.${k}.terrainFinish.light`, m.terrainFinish?.light);
    colorRef(`materials.${k}.terrainFinish.shore`, m.terrainFinish?.shore?.color);
    if (m.extends && !c.materials.materials[m.extends]) err(`materials.${k}`, `extends unknown material "${m.extends}"`);
  }
  for (const [k, f] of Object.entries(c.materials.finishes)) colorRef(`finishes.${k}`, f.sheenColor);
  for (const [vk, v] of Object.entries(c.creature.variants)) {
    for (const ref of Object.values(v.colors)) colorRef(`creature.variants.${vk}`, ref);
    if (!c.materials.finishes[v.finish]) err(`creature.variants.${vk}`, `unknown finish "${v.finish}"`);
  }
  if (!c.creature.variants[c.creature.defaultVariant]) err('creature', `defaultVariant "${c.creature.defaultVariant}" missing`);
  for (const tk of c.environment.timeKeys) for (const ref of [tk.sunColor, tk.hemiSky, tk.hemiGround, tk.skyTop, tk.skyBottom]) colorRef(`environment.timeKeys@${tk.hour}`, ref);
  for (const ref of [c.environment.fill.color, c.environment.vfx.fireflies.color, c.environment.vfx.water.shallow, c.environment.vfx.water.deep, c.environment.vfx.water.foam])
    colorRef('environment', ref);
  for (const ref of [...c.environment.vfx.butterflies.colors, ...c.environment.vfx.birds.colors]) colorRef('environment.vfx', ref);
  if (c.environment.vfx.wildlife) for (const kind of ['dragonfly', 'frog', 'bee'] as const) for (const ref of c.environment.vfx.wildlife[kind].colors) colorRef(`environment.vfx.wildlife.${kind}`, ref);
  if (c.scene.wildlife && Object.values(c.scene.wildlife).some((n) => (n ?? 0) > 0) && !c.environment.vfx.wildlife) err('scene.wildlife', 'counts are set but environment.vfx.wildlife tuning is missing');
  for (const ref of [c.environment.weather.rainColor, c.environment.weather.snowColor, c.environment.weather.overcastColor]) colorRef('environment.weather', ref);
  for (const ref of c.tiles.scatter.flowerColors) colorRef('tiles.scatter', ref);
  const moonLight = c.environment.solar?.moon;
  for (const ref of [moonLight?.color, moonLight?.horizonColor]) colorRef('environment.solar.moon', ref);
  for (const ref of [c.scene.atmosphere?.moon?.color, c.scene.atmosphere?.moon?.horizonColor]) colorRef('scene.atmosphere.moon', ref);
  for (const r of Object.values(c.economy.rarities)) colorRef('economy.rarities', r.color);

  // ── palette limits (OKLCH)
  const audit = auditPalette(pal, c.standards.palette);
  for (const a of audit) if (!a.ok) warn(`palette.${a.key}`, a.problems.join('; '));
  stats.paletteColors = audit.length;
  stats.paletteOutOfLimits = audit.filter((a) => !a.ok).length;

  // ── materials used by tiles & objects
  const mat = (area: string, key: string) => {
    if (!c.materials.materials[key]) err(area, `unknown material "${key}"`);
  };
  for (const [tk, t] of Object.entries(c.tiles.types)) {
    mat(`tiles.${tk}`, t.cap);
    mat(`tiles.${tk}`, t.body);
    for (const m of validateTileType(tk, t.cells, c)) err('tiles', m);
    // every rotation must still satisfy the standard (sanity for the rotation code)
    for (let r = 1; r < 4; r++) for (const m of validateTileType(`${tk}@rot${r}`, rotateCells(t.cells, r), c)) err('tiles', m);
  }
  c.tiles.path.materials.forEach((m) => mat('tiles.path', m));
  for (const [id, garden] of Object.entries(c.materials.gardens ?? {})) {
    const area = 'materials.gardens.' + id;
    for (const ref of [...garden.grass, ...garden.flowers, garden.crown, garden.bark]) colorRef(area, ref);
    for (const [from, to] of Object.entries(garden.props)) {
      mat(area, from);
      mat(area, to);
    }
  }
  for (const [habitat, remaps] of Object.entries(c.materials.terrainByHabitat ?? {})) {
    for (const [from, to] of Object.entries(remaps)) {
      mat(`materials.terrainByHabitat.${habitat}`, from);
      mat(`materials.terrainByHabitat.${habitat}`, to);
    }
  }
  c.tiles.scatter.grassMaterials.forEach((m) => mat('tiles.scatter', m));
  const checkParts = (area: string, parts: PartDefT[]) => parts.forEach((p) => mat(area, p.material));
  for (const [ok, o] of Object.entries(c.objects.objects)) {
    checkParts(`objects.${ok}`, o.parts);
    for (const part of o.rotor?.parts ?? []) {
      if (o.parts.filter(p => p.id === part).length !== 1) err(`objects.${ok}.rotor`, `expected one part named ${part}`);
    }
    if (!o.variants[o.defaultVariant]) err(`objects.${ok}`, `defaultVariant "${o.defaultVariant}" missing`);
    for (const [vk, v] of Object.entries(o.variants)) {
      for (const [from, to] of Object.entries(v.materials ?? {})) {
        mat(`objects.${ok}.${vk}`, to);
        if (!o.parts.some((p) => p.material === from)) warn(`objects.${ok}.${vk}`, `remaps "${from}" which no base part uses`);
      }
      if (v.decor) checkParts(`objects.${ok}.${vk}.decor`, v.decor);
      v.particles?.colors.forEach((r) => colorRef(`objects.${ok}.${vk}.particles`, r));
    }
    o.particles?.colors.forEach((r) => colorRef(`objects.${ok}.particles`, r));
  }

  // ── scene: tiles, slots, connections, navigation
  const { tiles, byCoord, issues: tIssues } = resolveTiles(c);
  tIssues.forEach((m) => err('scene', m));
  const { slots, issues: sIssues } = resolveSlots(c, tiles);
  sIssues.forEach((m) => err('scene', m));
  const conns = checkConnections(c, tiles, byCoord);
  for (const e of conns) if (!e.ok) err('scene.connections', `${e.a} ↔ ${e.b} (${e.side}): ${e.reason}`);
  stats.tiles = tiles.length;
  stats.objects = slots.length;
  stats.connections = conns.length;
  stats.badConnections = conns.filter((e) => !e.ok).length;

  // ── world scale (metric heights; the creature is measured when the caller built the rig)
  const sc = scaleIssues(c, { slots, measure: opts.measure });
  for (const i of sc.issues) (i.severity === 'error' ? err : warn)(i.area, i.message);
  Object.assign(stats, sc.stats);

  // ── physical capsule and authored colliders (M04)
  const pm = physicalMotion(c);
  if (pm.height < 2 * pm.radius) err('creature.physical', `capsule height ${pm.height.toFixed(3)} m is shorter than its own diameter`);
  if (pm.height > c.standards.scale.creature.maxHeight * c.standards.scale.metersPerUnit)
    err('creature.physical', `capsule height ${pm.height.toFixed(3)} m exceeds the creature height cap (${c.standards.scale.creature.maxHeight} u)`);
  for (const i of familyIssues(c)) (i.severity === 'error' ? err : warn)(i.area, i.message);
  stats.families = Object.keys(c.families.families).length;
  for (const [ok, o] of Object.entries(c.objects.objects)) {
    const col = o.collider;
    if (col?.shape === 'box' && (col.size[0] <= 0 || col.size[1] <= 0 || col.size[2] <= 0))
      err(`objects.${ok}.collider`, 'box size must be positive on every axis');
  }
  const layout = buildPhysicalLayout(c, tiles, slots);
  stats.physicalColliders = layout.colliders.length;

  const nav = new NavGrid(c, tiles, slots, layout);
  const comps = nav.components();
  stats.walkableCells = nav.walkableCount();
  stats.navComponents = comps.length;
  if (comps.length > 1) warn('nav', `walkable area is split into ${comps.length} islands (sizes ${comps.map((x) => x.length).join(', ')})`);
  const { pois, issues: pIssues } = computePois(c, tiles, slots, nav);
  pIssues.forEach((m) => warn('nav', m));
  stats.pois = pois.length;
  for (const cr of c.scene.creatures) {
    const spawn = tiles.find((t) => t.id === cr.spawnTile);
    if (!spawn) {
      err('scene.creatures', `${cr.id}: unknown spawnTile "${cr.spawnTile}"`);
      continue;
    }
    if (!c.creature.variants[cr.variant]) err('scene.creatures', `${cr.id}: unknown variant "${cr.variant}"`);
    const start = nav.nearestWalkable(spawn.origin[0], spawn.origin[2], 2);
    if (!start) {
      err('nav', `${cr.id}: no walkable cell on spawn tile`);
      continue;
    }
    const reach = nav.reachable(start);
    const unreachable = pois.filter((p) => p.cell && !reach.has(p.cell));
    stats.reachablePois = pois.filter((p) => p.cell).length - unreachable.length;
    for (const p of unreachable) warn('nav', `${cr.id} cannot reach POI ${p.id}`);
    const tagsNeeded = new Set<string>();
    const collect = (steps: StepT[]) =>
      steps.forEach((s) => {
        if (s.do === 'goto' && s.target === 'poi' && s.tag) tagsNeeded.add(s.tag);
        if (s.do === 'chance') collect(s.then);
        if (s.do === 'pick') s.options.forEach(collect);
        if (s.do === 'signature' && s.else) collect(s.else);
      });
    Object.values(c.behavior.behaviors).forEach((b) => collect(b.steps));
    for (const tag of tagsNeeded)
      if (!pois.some((p) => p.tags.includes(tag) && p.cell && reach.has(p.cell))) warn('behavior', `no reachable POI tagged "${tag}" in the scene`);
  }

  // ── variants are cosmetic: swapping any variant must not change anchors, navigation or POIs (Bible 04)
  let swaps = 0;
  for (const id of placedObjectIds(c)) {
    const r = variantSwapTest(c, id);
    swaps += r.variants.length;
    if (!r.ok) err(`objects.${id}`, `a variant changes placement or navigation: ${r.detail.filter((d) => d.includes('CHANGED')).join('; ')}`);
  }
  stats.variantSwaps = swaps;

  // ── animation & behaviour cross-references
  const channels = c.animation.channels;
  for (const [ck, clip] of Object.entries(c.animation.clips)) {
    for (const [ch, keys] of Object.entries(clip.tracks)) {
      if (!channels[ch]) err(`animation.${ck}`, `unknown channel "${ch}"`);
      let last = -Infinity;
      for (const k of keys) {
        if (k[0] < last) err(`animation.${ck}.${ch}`, `keys not sorted at t=${k[0]}`);
        if (k[0] > clip.duration + 1e-6) warn(`animation.${ck}.${ch}`, `key t=${k[0]} beyond duration ${clip.duration}`);
        last = k[0];
        const ch0 = channels[ch];
        if (ch0 && (k[1] < ch0.min - 1e-6 || k[1] > ch0.max + 1e-6)) warn(`animation.${ck}.${ch}`, `value ${k[1]} outside [${ch0.min}, ${ch0.max}]`);
      }
    }
  }
  const clipRefs = (area: string, steps: StepT[]) =>
    steps.forEach((s) => {
      if (s.do === 'anim' && !c.animation.clips[s.clip]) err(area, `unknown clip "${s.clip}"`);
      if (s.do === 'chance') clipRefs(area, s.then);
      if (s.do === 'pick') s.options.forEach((o) => clipRefs(area, o));
      if (s.do === 'signature' && s.else) clipRefs(area, s.else);
    });
  const living = c.behavior.living;
  if (living?.company) {
    const { play, settle, playfulTouch, quietTouch, reply } = living.company;
    if (reply[1] < reply[0]) err('behavior.living.company', 'reply interval is reversed');
    for (const steps of [play.lead, play.answer, settle.lead, settle.answer, playfulTouch, quietTouch])
      clipRefs('behavior.living.company', steps);
  }
  for (const [id, visit] of Object.entries(living?.discoveries ?? {}))
    clipRefs(`behavior.living.discoveries.${id}`, visit.steps);
  for (const [fam, sig] of Object.entries(c.behavior.signatures ?? {})) {
    if (!Object.hasOwn(c.families.families, fam)) err(`behavior.signatures.${fam}`, `unknown body form "${fam}"`);
    if (sig.steps.some((s) => s.do === 'signature')) err(`behavior.signatures.${fam}`, 'a signature cannot play itself');
    clipRefs(`behavior.signatures.${fam}`, sig.steps);
  }
  for (const [bk, b] of Object.entries(c.behavior.behaviors)) clipRefs(`behavior.${bk}`, b.steps);
  for (const [rk, r] of Object.entries(c.behavior.reactions)) {
    clipRefs(`reaction.${rk}`, r.steps);
    if (r.sleeping) clipRefs(`reaction.${rk}`, r.sleeping);
    for (const id of r.trigger?.interrupts ?? []) if (!c.behavior.behaviors[id]) err(`reaction.${rk}.trigger`, `interrupts unknown behaviour "${id}"`);
    if (r.trigger && r.trigger.radius > 3) warn(`reaction.${rk}.trigger`, `radius ${r.trigger.radius} is wider than the whole play area: the creature would notice everything`);
  }
  for (const need of ['energy', 'curiosity', 'joy']) if (!c.behavior.needs[need]) err('behavior.needs', `missing need "${need}"`);

  // ── economy references and probability tables
  const rarities = c.economy.rarities;
  const weightTotal = (weights: Record<string, number>) => Object.values(weights).reduce((sum, w) => sum + w, 0);
  if (Math.abs(Object.values(rarities).reduce((sum, tier) => sum + tier.weight, 0) - 100) > 1e-9)
    err('economy.rarities', 'rarity weights must sum to 100 percent');
  for (const [ek, egg] of Object.entries(c.economy.eggs)) {
    const total = weightTotal(egg.rarityWeights);
    if (Math.abs(total - 100) > 1e-9) err(`economy.eggs.${ek}`, `rarityWeights sum to ${total}, expected exactly 100`);
    for (const r of Object.keys(egg.rarityWeights)) if (!rarities[r]) err(`economy.eggs.${ek}`, `unknown rarity "${r}"`);
    for (const p of egg.pool) {
      if (!c.families.families[p.species] && p.species !== c.creature.species)
        err(`economy.eggs.${ek}`, `pool species "${p.species}" has no creature definition`);
    }
    // Hatchable variants only: the pool is families.json, filtered to human-approved native variants where the
    // family has any (see approvedVariantFilter); a family whose native set is still provisional keeps its pool.
    const pooledVariants: { rarity: string }[] = egg.pool.flatMap((p) => {
      const pool = variantPool(c, p.species);
      const eligible = approvedVariantFilter(pool);
      return Object.entries(pool)
        .filter(([id]) => !eligible || eligible(id))
        .map(([, v]) => ({ rarity: v.rarity }));
    });
    for (const [r, w] of Object.entries(egg.rarityWeights)) {
      if (w > 0 && !pooledVariants.some((v) => v.rarity === r))
        err(`economy.eggs.${ek}`, `no creature variant of rarity "${r}" to hatch`);
    }
  }
  // Native variant registry: unique ids across every family, runtime and source paths under the family, and the
  // human-approved sets the Creature Egg pool must be able to hatch (Curlet Q4 10, Pipkin Q4 9, Puddlim Q4 9).
  const APPROVED_NATIVE_COUNTS: Record<string, number> = { curlet: 10, pipkin: 9, puddlim: 9, cinderpuff: 8, nimbus: 8, noctule: 8 };
  const seenVariantIds = new Map<string, string>();
  const approvedCounts = new Map<string, number>();
  for (const [fk, fam] of Object.entries(c.families.families)) {
    for (const [vk, v] of Object.entries(fam.variants ?? {}) as [string, NonNullable<typeof fam.variants>[string]][]) {
      const area = `families.${fk}.variants.${vk}`;
      if (v.id !== vk) err(area, `id "${v.id}" must match key "${vk}"`);
      if (!rarities[v.rarity]) err(area, `rarity "${v.rarity}" is not in economy.rarities`);
      if (!v.glb.startsWith(`assets/creature/variants/${fk}/`))
        err(area, `runtime glb "${v.glb}" must live under assets/creature/variants/${fk}/`);
      if (!v.sourceGlb.startsWith(`assets/creature/variants/${fk}/`))
        err(area, `sourceGlb "${v.sourceGlb}" must live under assets/creature/variants/${fk}/`);
      if (v.sourceBlend && !v.sourceBlend.startsWith(`assets/creature/variants/${fk}/`))
        warn(area, `sourceBlend "${v.sourceBlend}" is outside assets/creature/variants/${fk}/`);
      const owner = seenVariantIds.get(v.id);
      if (owner) err(area, `variant id "${v.id}" is already used by ${owner}`);
      else seenVariantIds.set(v.id, area);
      if (v.approval === 'approved') approvedCounts.set(fk, (approvedCounts.get(fk) ?? 0) + 1);
    }
  }
  for (const [fk, expected] of Object.entries(APPROVED_NATIVE_COUNTS)) {
    const got = approvedCounts.get(fk) ?? 0;
    if (got !== expected) err(`families.${fk}.variants`, `${got} approved native variants; the approved set ships ${expected}`);
  }
  const pip009 = c.families.families.pipkin?.variants?.['PIP-009'];
  if (pip009 && pip009.materialPreset !== 'aurora_opal_gem')
    err('families.pipkin.variants.PIP-009', `materialPreset "${pip009.materialPreset ?? 'none'}" must be "aurora_opal_gem": PIP-009 renders through the celestip optics`);
  stats.nativeVariants = seenVariantIds.size;
  stats.nativeApproved = [...approvedCounts.values()].reduce((a, b) => a + b, 0);
  for (const [vk, v] of Object.entries(c.creature.variants)) if (!rarities[v.rarity]) err(`creature.variants.${vk}`, `rarity "${v.rarity}" is not in economy.rarities`);
  for (const u of c.economy.objectVariants) {
    const o = c.objects.objects[u.object];
    if (!o) err('economy.objectVariants', `unknown object "${u.object}"`);
    else if (!o.variants[u.variant]) err('economy.objectVariants', `object "${u.object}" has no variant "${u.variant}"`);
  }
  for (const u of c.economy.tileUnlocks) if (!c.tiles.types[u.type]) err('economy.tileUnlocks', `${u.id}: unknown tile type "${u.type}"`);
  if (!c.economy.eggs[c.economy.onboarding.firstEgg]) err('economy.onboarding', `firstEgg "${c.economy.onboarding.firstEgg}" is not in economy.eggs`);
  if (c.economy.incubator.startSlots > c.economy.incubator.maxSlots) err('economy.incubator', 'startSlots must not exceed maxSlots');
  for (const [ek, egg] of Object.entries(c.economy.eggs)) if (egg.cost < 0) err(`economy.eggs.${ek}`, 'cost must not be negative');

  // ── collection catalog (Content & Collection V1.0): statuses, bindings, capsule odds, capacities, sockets
  const cat = c.collection;
  for (const [ok, o] of Object.entries(c.objects.objects))
    for (const habitat of o.habitatThemes?.habitats ?? [])
      if (!cat.habitats[habitat]) err(`objects.${ok}.habitatThemes`, `unknown habitat "${habitat}"`);
  if (Object.keys(cat.habitats).length !== 18) err('collection.habitats', 'V1.0 requires 18 habitat themes');
  if (Object.keys(cat.bodies).length !== 7) err('collection.bodies', 'V1.0 requires seven body families');
  if (Object.keys(cat.skins).length !== 60) err('collection.skins', 'V1.0 requires 60 designs');
  for (const group of SKIN_GROUPS) {
    if (Object.values(cat.skins).filter((skin) => skin.family === group).length !== 5)
      err('collection.skins', `V1.0 requires five designs in the "${group}" family`);
  }
  if (!cat.bodies.curlet) err('collection.bodies', 'the Curlet body family "curlet" is missing');
  for (const [bk, b] of Object.entries(cat.bodies)) {
    const area = `collection.bodies.${bk}`;
    for (const [slot, opts] of Object.entries(b.anatomy)) if (!opts.length) err(area, `anatomy slot "${slot}" lists no options`);
    if (!Object.keys(b.sockets).length) err(area, 'defines no attachment sockets');
    const allOptions = new Set(Object.values(b.anatomy).flat());
    for (const [sk, sock] of Object.entries(b.sockets))
      for (const opt of sock.allow)
        if (!allOptions.has(opt)) err(`${area}.sockets.${sk}`, `allows "${opt}" which is not an anatomy option of this family`);
    if (!Object.values(cat.skins).some((s) => s.bodies.includes(bk))) warn(area, 'no skin is designed for this body family yet');
  }
  for (const [hk, h] of Object.entries(cat.habitats)) {
    const area = `collection.habitats.${hk}`;
    if (!rarities[h.rarity]) err(area, `rarity "${h.rarity}" is not in economy.rarities`);
    for (const m of h.materials) mat(area, m);
    const bound = h.tiles.filter((t) => t.tile).length;
    if (h.status !== 'planned' && bound !== h.tiles.length) err(area, `a ${h.status} habitat must bind all ${h.tiles.length} tiles to registry tile types (${bound} bound)`);
    if (h.status === 'planned' && bound) err(area, 'a planned habitat must not bind registry tiles (a binding would make it real)');
    for (const t of h.tiles) if (t.tile && !c.tiles.types[t.tile]) err(area, `tile "${t.id}" binds unknown tile type "${t.tile}"`);
  }
  for (const [rk, r] of Object.entries(cat.tileRewards)) {
    const area = `collection.tileRewards.${rk}`;
    if (!rarities[r.rarity]) err(area, `rarity "${r.rarity}" is not in economy.rarities`);
    if (!c.tiles.types[r.tile]) err(area, `unknown tile type "${r.tile}"`);
    if (r.status === 'planned') err(area, 'a bound tile reward must not be planned; use provisional so it can roll');
    const h = cat.habitats[r.habitat];
    if (!h) err(area, `unknown habitat "${r.habitat}"`);
    else {
      if (h.status === 'planned') err(area, `habitat "${r.habitat}" is planned, so this reward can never occur`);
      const logical = h.tiles.find((t) => t.id === rk);
      if (!logical) err(area, `no logical tile "${rk}" in habitat "${r.habitat}" (tile reward ids must match a habitat tile id)`);
      else if (logical.tile !== r.tile) err(area, `tile binding "${r.tile}" disagrees with habitat tile "${r.habitat}/${rk}" (bound to "${logical.tile}")`);
      const t = c.tiles.types[r.tile];
      for (const [from, to] of Object.entries(r.materials ?? {})) {
        if (!c.materials.materials[to]) err(area, `material remap to unknown material "${to}"`);
        if (t && from !== t.cap && from !== t.body) warn(area, `remaps "${from}" which the tile type "${r.tile}" does not use`);
      }
    }
  }
  for (const [rk, r] of Object.entries(cat.objectRewards)) {
    const area = `collection.objectRewards.${rk}`;
    if (!rarities[r.rarity]) err(area, `rarity "${r.rarity}" is not in economy.rarities`);
    const o = c.objects.objects[r.object];
    if (!o) err(area, `unknown object "${r.object}"`);
    else {
      const variant = o.variants[r.variant];
      if (!variant) err(area, `object "${r.object}" has no variant "${r.variant}"`);
      else if (!variant.rarity) err(area, `object "${r.object}" variant "${r.variant}" has no assigned rarity and cannot be rolled or priced`);
    }
    if (r.status === 'planned') err(area, 'a bound object reward must not be planned; use provisional so it can roll');
  }
  const boundPatterns = new Set<string>();
  for (const [sk, s] of Object.entries(cat.skins)) {
    const area = `collection.skins.${sk}`;
    if (!rarities[s.rarity]) err(area, `rarity "${s.rarity}" is not in economy.rarities`);
    for (const b of s.bodies) if (!cat.bodies[b]) err(area, `unknown body family "${b}"`);
    for (const ref of Object.values(s.presentation.colors)) colorRef(area, ref);
    if (!c.materials.finishes[s.presentation.finish]) err(area, `unknown finish "${s.presentation.finish}"`);
    for (const a of s.attachments ?? []) {
      for (const b of s.bodies) {
        const fam = cat.bodies[b];
        if (!fam) continue;
        const sock = fam.sockets[a.socket];
        if (!sock) err(area, `attachment socket "${a.socket}" does not exist on body "${b}"`);
        else if (!sock.allow.includes(a.option)) err(area, `attachment "${a.option}" is not allowed at socket "${a.socket}" on body "${b}"`);
      }
    }
    if (s.status === 'planned') {
      if (s.binding) err(area, 'a planned skin must not carry a binding (planned skins are never acquirable)');
    } else {
      if (!s.binding) err(area, `a ${s.status} skin must carry a binding (only bound skins are acquirable)`);
      else {
        if (s.binding.species !== c.creature.species) err(area, `binding species "${s.binding.species}" has no creature definition`);
        const v = c.creature.variants[s.binding.variant];
        if (!v) err(area, `binding variant "${s.binding.variant}" does not exist`);
        else {
          if (v.rarity !== s.rarity) err(area, `rarity "${s.rarity}" does not match the bound variant's rarity "${v.rarity}"`);
          if (s.presentation.finish !== v.finish) err(area, `finish "${s.presentation.finish}" drifts from the bound variant's "${v.finish}"`);
          for (const slot of Object.keys(s.presentation.colors) as (keyof typeof v.colors)[])
            if (s.presentation.colors[slot] !== v.colors[slot]) err(area, `color slot "${slot}" drifts from the bound variant`);
        }
      }
      if (!s.presentation.pattern) err(area, `a ${s.status} skin must carry a coat pattern (styles are identities, not recolors)`);
      else if (boundPatterns.has(s.presentation.pattern)) err(area, `coat pattern "${s.presentation.pattern}" is already bound to another style`);
      else boundPatterns.add(s.presentation.pattern);
      if (s.attachments?.length) err(area, 'a bound skin renders its variant plus a surface pattern only: accessory attachments would intersect or float');
    }
  }
  const acquirableSkins = (r: string) => Object.values(cat.skins).filter((x) => x.status !== 'planned' && x.rarity === r).length;
  const acquirableHabitatRewards = (r: string) =>
    [...Object.values(cat.tileRewards), ...Object.values(cat.objectRewards)].some((x) => x.status !== 'planned' && x.rarity === r);
  for (const [ck, cap] of Object.entries(cat.capsules)) {
    const area = `collection.capsules.${ck}`;
    const total = weightTotal(cap.rarityWeights);
    if (Math.abs(total - 100) > 1e-9) err(area, `rarityWeights sum to ${total}, expected exactly 100`);
    const skins = ck === 'style';
    for (const [r, w] of Object.entries(cap.rarityWeights)) {
      if (!rarities[r]) err(area, `unknown rarity "${r}"`);
      if (w > 0 && !(skins ? acquirableSkins(r) : acquirableHabitatRewards(r)))
        err(area, `rarity "${r}" has weight but no acquirable ${skins ? 'skin' : 'tile or decoration'}`);
    }
    // Paid random pools are fail-closed: offering a capsule for sale requires complete explicit human-approved rewards.
    if (cap.saleEnabled === true) {
      for (const issue of capsuleSaleIssues(c, ck as 'habitat' | 'style')) err(area, `saleEnabled true but ${issue}`);
    }
  }
  const themes = new Set(Object.values(cat.tileRewards).filter((r) => r.status !== 'planned').map((r) => r.habitat));
  if (themes.size < 2) err('collection.capsules.habitat', `only ${themes.size} habitat theme(s) can occur in the habitat capsule; more than one is required`);
  for (let i = 0; i < cat.capacities.length; i++) {
    const t = cat.capacities[i];
    if (i === 0 && t.tiles !== cat.habitatCapacity.tilesPerHabitat) err('collection.capacities', `starter tier must unlock exactly one capacity group (${cat.habitatCapacity.tilesPerHabitat}) of land slots`);
    if (i > 0 && t.tiles <= cat.capacities[i - 1]!.tiles) err('collection.capacities', `tier ${i} must unlock more land slots than tier ${i - 1}`);
    if ((i === 0 && t.cost !== 0) || (i > 0 && t.cost <= 0)) err('collection.capacities', 'the first tier must cost 0 and every later tier more than 0');
  }
  if (cat.capacities[0] && cat.capacities[0].tiles < c.scene.tiles.length)
    warn('collection.capacities', `base capacity ${cat.capacities[0].tiles} tiles does not cover the current scene (${c.scene.tiles.length} placed tiles)`);
  for (const r of Object.keys(rarities)) if (cat.exchangeDew[r] === undefined) err('collection.exchangeDew', `missing exchange value for rarity "${r}"`);
  stats.collectionHabitats = Object.keys(cat.habitats).length;
  stats.collectionBodies = Object.keys(cat.bodies).length;
  stats.collectionSkins = Object.keys(cat.skins).length;
  stats.collectionSkinsAcquirable = Object.values(cat.skins).filter((s) => s.status !== 'planned').length;
  stats.collectionTileRewards = Object.keys(cat.tileRewards).length;
  stats.collectionObjectRewards = Object.keys(cat.objectRewards).length;

  // ── environment & desktop
  const hours = c.environment.timeKeys.map((k) => k.hour);
  if (hours[0] !== 0 || hours[hours.length - 1] !== 24) err('environment.timeKeys', 'time keys must start at 0 and end at 24');
  if (hours.some((h, i) => i && h <= hours[i - 1])) err('environment.timeKeys', 'time keys must be strictly increasing');
  const arc = c.environment.solar?.artisticArc;
  if (arc) {
    if (arc.palette && arc.palette.sunset <= arc.palette.sunrise) err('environment.solar.artisticArc.palette', 'sunset must be after sunrise');
    if (arc.sunsetHour <= arc.sunriseHour) err('environment.solar.artisticArc', 'sunsetHour must be after sunriseHour');
    else for (const [hour, target] of arc.reference) {
      const elevation = elevationOf(artisticSunDirection(arc, hour));
      if (Math.abs(elevation - target) > arc.tolerance) {
        err('environment.solar.artisticArc', `the sun is at ${elevation.toFixed(1)}° at ${hour} h, not within ${arc.tolerance}° of the ${target}° reference`);
      }
    }
  }
  if (!c.environment.camera.presets[c.environment.camera.default]) err('environment.camera', `default preset "${c.environment.camera.default}" missing`);
  if (c.desktop.quality.default !== 'auto' && !c.desktop.quality.tiers[c.desktop.quality.default])
    err('desktop.quality', `default tier "${c.desktop.quality.default}" missing`);

  // ── Technique Library: a technique may only be called "validated" with the evidence future agents need to reuse it
  const techs = Object.entries(c.techniques.techniques);
  for (const [id, t] of techs) {
    const area = `techniques.${id}`;
    if (t.status === 'validated') {
      if (!t.implementation?.files.length) err(area, 'validated needs implementation.files (future agents must reuse the code, not rewrite it)');
      if (!t.evidence.length) err(area, 'validated needs at least one visual example in evidence');
      if (!t.limitations.length) err(area, 'validated needs stated limitations');
      if (!t.sources.length) err(area, 'validated needs a reference source (first-party counts)');
      if (!t.measured.length) warn(area, 'validated without a measurement: add one, or say in limitations why none applies');
    }
    for (const s of t.sources) {
      if (s.use === 'adapted' && (s.license === 'educational-only' || s.license === 'unknown')) err(area, `source "${s.name}" is ${s.license}: it may be studied but never adapted`);
      if (s.use === 'first-party' && s.license !== 'n/a') warn(area, `first-party source "${s.name}" should use license "n/a"`);
    }
    if (t.sources.every((s) => s.use === 'not-reviewed') && t.sources.length) warn(area, 'every source is not-reviewed: nothing here is grounded in a read reference');
  }
  // ── Specialist skill registry (ADR 0021): an outside skill is installed only with a source, a pinned commit, a licence,
  //    an inspection record and, for anything called used or validated, the evidence of the task it served
  for (const i of skillIssues(c.skills, c.techniques)) (i.severity === 'error' ? err : warn)(i.area, i.message);
  const sk = skillStats(c.skills);
  stats.skillSources = sk.sources;
  stats.skills = sk.skills;
  stats.skillsUsed = sk.used;
  stats.skillsValidated = sk.byStatus.validated;
  stats.techniques = techs.length;
  stats.researchSources = Object.keys(c.techniques.research).length;
  stats.techniquesValidated = techs.filter(([, t]) => t.status === 'validated').length;
  stats.techniqueCategoriesValidated = new Set(techs.filter(([, t]) => t.status === 'validated').map(([, t]) => t.category)).size;

  stats.errors = issues.filter((i) => i.severity === 'error').length;
  stats.warnings = issues.filter((i) => i.severity === 'warning').length;
  return { issues, stats };
}
