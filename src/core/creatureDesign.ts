import type { Content, CreatureDefT } from './schema.ts';

/** Cube root of the core's bounding volume, excluding appendages. */
export function coreVolumeRoot(core: readonly number[]): number {
  return Math.cbrt(core[0] * core[1] * core[2]);
}

/** Uniform scaling keeps each family's silhouette and depth intact. */
export function creatureDesignScale(c: Pick<Content, 'families'>, species: string): number {
  const f = c.families.families[species] ?? c.families.families.curlet;
  return f ? c.families.design.coreVolumeRoot / coreVolumeRoot(f.design.core) : 1;
}

/** The procedural Curlet has a different authored core from the native models. */
export function proceduralCurletDesignScale(d: Pick<CreatureDefT, 'body' | 'scale'>, target: number): number {
  const core = [d.body.width * d.scale, d.body.height * d.scale, d.body.depth * d.scale];
  return target / coreVolumeRoot(core);
}

/** Convert the shared proportions into the analytic Curlet rig's surface coordinates. */
export function designedCurlet(c: Pick<Content, 'families' | 'creature'>): CreatureDefT {
  const d = c.creature, f = c.families.families.curlet.design, s = c.families.design.face;
  const angle = (ratio: number) => Math.asin(Math.min(1, ratio)) * 180 / Math.PI;
  return { ...d, face: { ...d.face,
    eyeLine: f.eyeLine, eyeSpacingDeg: angle(s.eyeSpacing),
    eyeSize: [d.body.width * s.eyeWidth / 1.2, d.body.height * s.eyeHeight / 1.2],
    cheekLine: f.eyeLine - s.cheekDrop, cheekSpacingDeg: angle(s.cheekSpacing),
    cheekSize: [d.body.width * s.cheekWidth, d.body.height * s.cheekHeight],
    mouthLine: f.eyeLine - (f.mouthDrop ?? s.mouthDrop), mouthSize: d.body.width * s.mouthWidth / 2,
  } };
}
