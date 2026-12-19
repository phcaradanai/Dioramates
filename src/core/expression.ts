/**
 * Faces that follow the mood (V01). A creature does not wear one pair of eyes all day: they open wide when it is
 * startled or curious, narrow and lift when it is happy, droop and tilt when it is tired or low, close when it sleeps,
 * and look where it is looking. Pure: it turns the animator's face channels into transforms for an eye or the mouth;
 * every rig (Curlet, family, native variant) draws them its own way.
 */
export type Face = Readonly<Record<string, number | undefined>>;

export interface EyeShape {
  /** vertical scale: 1 open, near 0 closed */
  sy: number;
  /** horizontal scale */
  sx: number;
  /** roll (rad): + tips the outer end down (sad/tired), − up (cheeky) */
  tilt: number;
  /** gaze offset, in eye widths (x) and eye heights (y) */
  gx: number;
  gy: number;
}

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export interface EyeOptions {
  /** the least an eye closes to while blinking (a sliver, never gone) */
  blinkMin: number;
  /** a closed-eye design (^ ^, a sleeping curve) keeps its shape: only gaze applies */
  closedDesign?: boolean;
}

/** side: -1 for the left eye, +1 for the right. `peek` reads as the left eye in the existing rigs. */
export function eyeShape(face: Face, side: -1 | 1, opt: EyeOptions): EyeShape {
  const g = (k: string, d = 0): number => face[k] ?? d;
  const gx = g('lookX') * 0.22, gy = g('lookY') * 0.14;
  if (opt.closedDesign) return { sy: 1, sx: 1, tilt: 0, gx, gy };
  const happy = g('eyeHappy') * (side < 0 ? 1 - g('peek') : 1);
  const sleep = g('eyeSleep');
  let open = g('eyeOpen', 1) * (1 - sleep) * (1 - g('eyeHappy'));
  if (side < 0 && g('peek') > 0) open = Math.max(open, g('peek') * 1.05);
  const sy = clamp(open, opt.blinkMin, 1.3);
  // wide-eyed (startle, wonder) is rounder; happy is a touch wider and lifted; a tired or low friend tips its eyes down at the outer end
  const wide = clamp((g('eyeOpen', 1) - 1) / 0.3, 0, 1);
  const smile = g('mouthSmile', 0.4);
  const low = clamp((0.25 - smile) / 0.8, 0, 1);
  const droop = clamp(1 - g('eyeOpen', 1), 0, 1) * (1 - happy) * (1 - sleep) * 0.5;
  const tilt = side * (low * 0.22 + droop * 0.18) * -1 + side * happy * 0.06;
  return { sx: 1 + happy * 0.12 + wide * 0.08, sy, tilt, gx, gy: gy + happy * 0.2 };
}

export interface MouthShape { sx: number; sy: number }

export function mouthShape(face: Face, gain = 1): MouthShape {
  const g = (k: string, d = 0): number => face[k] ?? d;
  const open = clamp(g('mouthOpen'), 0, 1);
  const smile = clamp(g('mouthSmile', 0.4), -1, 1);
  return { sx: 1 + open * 0.15 + (smile - 0.4) * 0.08, sy: clamp(1 + (smile - 0.4) * 0.5 + open * gain, 0.6, 2.4) };
}
