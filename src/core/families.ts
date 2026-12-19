/**
 * Body families (Bible 05): the per-species data the shared FamilyRig reads, and what the rest of the game needs of a
 * species without a rig: its motion scales and its physical capsule. Pure logic (no THREE, no fs), so the world, the
 * physics, the CLI validator and the tests all read the same numbers.
 */
import type { Content, FamilyDefT } from './schema.ts';
import { physicalMotion } from './physical.ts';
import { restPose, sampleClip, type Pose } from './anim.ts';
import { footReach, gaitReach } from './gait.ts';
import { creatureDesignScale } from './creatureDesign.ts';

/** The preview states every family can be posed in without the Animator (Studio preview, review sheets). */
export const PREVIEW_STATES = ['idle', 'walk', 'turn', 'hop', 'sleep', 'interact', 'happy'] as const;
export type PreviewState = (typeof PREVIEW_STATES)[number];

/** The family of a species; an unknown species falls back to the curlet entry. */
export function familyDef(c: Pick<Content, 'families'>, species: string): FamilyDefT {
  return c.families.families[species] ?? c.families.families.curlet;
}

export interface FamilyMotion {
  /** creature.motion.walkSpeed × the family walk scale (u/s) */
  walkSpeed: number;
  /** creature.motion.hopHeight × the family hop scale (u) */
  hopHeight: number;
  /** creature.motion.turnRate × the family turn scale (rad/s) */
  turnRate: number;
  /** physical capsule radius (m, world) */
  radius: number;
  /** physical capsule height (m, world) */
  height: number;
}

/** The shared creature motion numbers scaled by the species, plus its capsule: what steering and Rapier should use. */
export function familyMotion(c: Pick<Content, 'families' | 'creature'>, species: string): FamilyMotion {
  const f = familyDef(c, species);
  const m = c.creature.motion;
  const scale = creatureDesignScale(c, species);
  return {
    walkSpeed: m.walkSpeed * f.speed.walk,
    hopHeight: m.hopHeight * f.speed.hop,
    turnRate: m.turnRate * f.speed.turn,
    radius: f.collider.radius * scale,
    height: f.collider.height * scale,
  };
}

/** The fields an egg/colour roll needs of a variant: the native registry and the legacy procedural set both have them. */
export interface VariantPoolEntry {
  rarity: string;
  label: string;
  /** only native registry variants carry it; the legacy procedural set has no approval column */
  approval?: 'approved' | 'provisional';
}

/**
 * The variant pool a Creature Egg or a colour gacha draws from, single-sourced from content/creatures/families.json:
 * a species with native variants rolls only those; the legacy procedural creature (its `variants`) is the fallback
 * for a species without a registry entry. Old saves may still name a legacy colour id: it stays in the save and
 * renders through the procedural rig; `variantRarity` keeps resolving it.
 */
export function variantPool(c: Pick<Content, 'families' | 'creature'>, species: string): Record<string, VariantPoolEntry> {
  const native = c.families.families[species]?.variants;
  return native && Object.keys(native).length ? native : c.creature.variants;
}

/** An owned variant's rarity: the native registry first, then a legacy procedural variant, then `fallback`. */
export function variantRarity(c: Pick<Content, 'families' | 'creature'>, species: string, variant: string, fallback = 'common'): string {
  return c.families.families[species]?.variants?.[variant]?.rarity ?? c.creature.variants[variant]?.rarity ?? fallback;
}

/**
 * The eligibility filter for `rollColor`: eggs and colour rolls hatch human-approved native variants only.
 * A pool without an approval column (legacy procedural) or with no approved entry at all (a species whose native
 * set is still provisional) keeps its whole pool - `rollColor` already ignores a filter that would empty it, so
 * existing egg behaviour for those species is unchanged.
 */
/**
 * Paid-pool filter: ALWAYS returns a predicate (never undefined), so a family with only provisional variants
 * yields an empty eligible pool instead of falling back to its full artwork set. Use for eggs, hatching and
 * paid colour rolls; legacy display helpers may keep using approvedVariantFilter with fallback.
 */
export function strictApprovedVariantFilter(pool: Record<string, { approval?: 'approved' | 'provisional' }>): (id: string) => boolean {
  return (id) => pool[id]?.approval === 'approved';
}

export function approvedVariantFilter(pool: Record<string, { approval?: 'approved' | 'provisional' }>): ((id: string) => boolean) | undefined {
  const entries = Object.entries(pool);
  if (!entries.some(([, v]) => v.approval !== undefined)) return undefined;
  const approved = new Set(entries.filter(([, v]) => v.approval === 'approved').map(([id]) => id));
  if (!approved.size) return undefined;
  return (id) => approved.has(id);
}

/** What a prep report (public/assets/creature/<id>/<id>.prep.json) carries that the content has to agree with. */
export interface FamilyPrep {
  id: string;
  height: number;
  sockets: Record<string, number[]>;
  colliderRadius: number;
  colliderHeight: number;
  meshes: string[];
  materialSlots: string[];
}

export interface FamilyIssue {
  severity: 'error' | 'warning';
  area: string;
  message: string;
}

const EPS = 1e-4;

/** Does the GLB carry this node? A node is a mesh, or a group whose meshes are named `<group>_<n>`. */
export function hasNode(meshes: readonly string[], node: string): boolean {
  return meshes.includes(node) || meshes.some((m) => m.startsWith(node + '_'));
}

/** Content-only checks: references between the family data, the Curlet content and the height cap. */
export function familyIssues(c: Content): FamilyIssue[] {
  const out: FamilyIssue[] = [];
  const err = (area: string, message: string) => out.push({ severity: 'error', area: `families.${area}`, message });
  const warn = (area: string, message: string) => out.push({ severity: 'warning', area: `families.${area}`, message });
  const fam = c.families.families;
  const cap = c.standards.scale.creature.maxHeight * c.standards.scale.metersPerUnit;
  for (const id of Object.keys(c.collection.bodies)) if (!fam[id]) err(id, 'collection.bodies has this family but families.json does not');
  for (const id of Object.keys(fam)) if (!c.collection.bodies[id]) warn(id, 'not a collection body family');
  const pm = physicalMotion(c);
  const cur = fam.curlet;
  if (!cur) err('curlet', 'the curlet entry is required');
  else {
    if (cur.kind !== 'curlet') err('curlet', 'kind must be "curlet"');
    if (Math.abs(cur.collider.radius - pm.radius) > 1e-3 || Math.abs(cur.collider.height - pm.height) > 1e-3)
      err('curlet.collider', `${cur.collider.radius} × ${cur.collider.height} m must equal physicalMotion() ${pm.radius.toFixed(4)} × ${pm.height.toFixed(4)} m`);
  }
  for (const [id, f] of Object.entries(fam)) {
    const area = id;
    if (f.collider.height < 2 * f.collider.radius) warn(`${area}.collider`, `capsule height ${f.collider.height} m is shorter than its diameter ${(2 * f.collider.radius).toFixed(3)} m: the physics capsule needs its cylinder part clamped to zero`);
    if (f.collider.height > cap + EPS) err(`${area}.collider`, `capsule height ${f.collider.height} m exceeds the creature cap ${cap} m`);
    if (f.kind === 'curlet') continue;
    if (!f.model) err(area, 'a glb family needs model {glb, prep}');
    else if (!f.model.glb.startsWith(`assets/creature/${id}/`) || !f.model.prep.startsWith(`assets/creature/${id}/`))
      err(`${area}.model`, `model files must live under assets/creature/${id}/`);
    if (!f.meshes) err(area, 'a glb family needs meshes {body, feet}');
    if (!f.face) err(area, 'a glb family needs face {eyes, cheeks, ...}');
    if (!f.gait) err(area, 'a glb family needs gait');
    if (!f.squash) err(area, 'a glb family needs squash limits');
    if (f.leanMax === undefined) err(area, 'a glb family needs leanMax');
    if (!f.ao) err(area, 'a glb family needs ao');
    for (const need of ['socket_face_center', 'socket_head_top']) if (!f.sockets.includes(need)) err(`${area}.sockets`, `${need} is required`);
    if (f.meshes) {
      const gaits = new Set(f.meshes.feet.map((x) => x.gait));
      if (f.meshes.feet.length < 2 || !gaits.has(0) || !gaits.has(1)) err(`${area}.meshes.feet`, 'needs at least two feet, covering both gaits (0 and 1)');
    }
    for (const p of f.parts) if (!f.sockets.includes(p.pivot)) err(`${area}.parts.${p.node}`, `pivot ${p.pivot} is not in the family sockets`);
    const nodes = [
      ...(f.meshes ? [f.meshes.body, ...f.meshes.feet.map((x) => x.node)] : []),
      ...(f.face ? [...f.face.eyes, ...f.face.cheeks, ...(f.face.mouth ? [f.face.mouth] : [])] : []),
      ...f.parts.map((p) => p.node),
    ];
    const seen = new Set<string>();
    for (const n of nodes) {
      if (seen.has(n)) err(area, `node ${n} is used by two roles`);
      seen.add(n);
    }
    for (const n of nodes) if (!n.startsWith(`${id}_`)) warn(area, `node ${n} does not carry the family prefix ${id}_`);
  }
  return out;
}

/** Checks of the content against a family's prep report. Called with the parsed report by the CLI and the tests. */
export function familyPrepIssues(c: Content, id: string, prep: FamilyPrep): FamilyIssue[] {
  const out: FamilyIssue[] = [];
  const err = (area: string, message: string) => out.push({ severity: 'error', area: `families.${id}.${area}`, message });
  const f = c.families.families[id];
  if (!f || f.kind !== 'glb') return [{ severity: 'error', area: `families.${id}`, message: 'a prep report exists for a family that is not a glb family' }];
  if (prep.id !== id) err('prep', `report is for "${prep.id}"`);
  if (Math.abs(prep.colliderRadius - f.collider.radius) > EPS) err('collider', `radius ${f.collider.radius} must equal the prep report's ${prep.colliderRadius}`);
  if (Math.abs(prep.colliderHeight - f.collider.height) > EPS) err('collider', `height ${f.collider.height} must equal the prep report's ${prep.colliderHeight}`);
  for (const s of f.sockets) if (!prep.sockets[s] && !prep.sockets[s.replace(/^socket_/, '')]) err('sockets', `${s} is missing from the prep report`);
  const nodes = [
    ...(f.meshes ? [f.meshes.body, ...f.meshes.feet.map((x) => x.node)] : []),
    ...(f.face ? [...f.face.eyes, ...f.face.cheeks, ...(f.face.mouth ? [f.face.mouth] : [])] : []),
    ...f.parts.map((p) => p.node),
  ];
  for (const n of nodes) if (!hasNode(prep.meshes, n)) err('meshes', `${n} is not a mesh of the model`);
  return out;
}

/** What `previewPose` returns: the channels to show and each foot's gait reach (world units). */
export interface PreviewPose {
  pose: Pose;
  reach: [number, number];
}

/**
 * A deterministic, stateless pose for a preview state at time `t` (s), without running the Animator: the clip named
 * in families[species].preview is sampled looped from the rest pose; `turn` is procedural (a slow ±45° swing of the
 * body with the eyes leading it and the tail trailing). `walk` also returns the planted-foot reach of the gait.
 */
export function previewPose(c: Pick<Content, 'families' | 'animation' | 'creature'>, species: string, name: PreviewState, t: number): PreviewPose {
  const f = familyDef(c, species);
  const a = c.animation;
  const pose = restPose(a);
  const clipName = name === 'turn' ? (f.preview?.idle ?? 'idle') : (f.preview?.[name] ?? name);
  const clip = a.clips[clipName] ?? a.clips.idle;
  const local = ((t % clip.duration) + clip.duration) % clip.duration;
  sampleClip(clip, local, pose);
  const reach: [number, number] = [0, 0];
  if (name === 'turn') {
    const w = (2 * Math.PI * t) / 2.4;
    pose.spin = 0.125 * Math.sin(w);
    pose.lookX = Math.sin(w - 0.6);
    pose.tailWag = 0.6 * Math.sin(w - 1.2);
  } else if (name === 'walk') {
    const g = a.procedural.gait;
    const speed = c.creature.motion.walkSpeed * f.speed.walk;
    const r = gaitReach(g, speed, clip.duration);
    const phase = local / clip.duration;
    for (let i = 0; i < 2; i++) reach[i] = footReach(phase, g.swing[i] ?? g.swing[0], r);
  }
  return { pose, reach };
}
