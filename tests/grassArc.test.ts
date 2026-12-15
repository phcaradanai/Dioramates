import { describe, expect, it } from 'vitest';
import { BendField, makePusher } from '../src/core/bendField.ts';
import { loadContent } from './helpers.ts';

/**
 * TS mirror of the grass bend branch in `src/render/materials.ts` (`pbRootRotate` plus the bend branch of
 * `pbWindOffset`): the deterministic length check for the root-pinned rotation. The GLSL comment names this
 * file - transcribe any change to that branch here in the same edit. The mirror includes the RGBA8
 * encode/decode the real shader samples (bend x 0.5 + 0.5, 128 = upright), so quantisation is part of the
 * measurement. Float64 here; the GPU runs float32, where the same identities hold to ~1e-6.
 */

type V3 = [number, number, number];

const angle = () => (loadContent().environment.grass.spring.angleDeg * Math.PI) / 180;
const dt = 1 / 60;

function rootRotate(v: V3, ax: V3, ang: number): V3 {
  const s = Math.sin(ang);
  const c = Math.cos(ang);
  const cr: V3 = [ax[1] * v[2] - ax[2] * v[1], ax[2] * v[0] - ax[0] * v[2], ax[0] * v[1] - ax[1] * v[0]];
  const d = (ax[0] * v[0] + ax[1] * v[1] + ax[2] * v[2]) * (1 - c);
  return [v[0] * c + cr[0] * s + ax[0] * d, v[1] * c + cr[1] * s + ax[1] * d, v[2] * c + cr[2] * s + ax[2] * d];
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** The bend branch: `off` is the wind offset accumulated so far, `bend` the decoded field vector, `w` the sway weight. */
function bendBranch(wp: V3, origin: V3, h: number, off: V3, bend: [number, number], low: number, maxAngle: number, w: number): V3 {
  const v: V3 = [wp[0] - origin[0], wp[1] - origin[1], wp[2] - origin[2]];
  // the shader gates this by class (mix(1, w, smoothstep(.45,.75,grassK))); the mirror covers the grass
  // class, where the fold divides by w * |v| and the angle is blade-constant
  const foldW = w;
  const hs = Math.max(foldW * Math.hypot(v[0], v[1], v[2]), 1e-4);
  const kv: [number, number] = [off[0] / hs, off[2] / hs];
  const push = Math.hypot(kv[0], kv[1]);
  const windTilt = Math.asin(Math.min(Math.max(push, 0), 0.999));
  const bmag = Math.hypot(bend[0], bend[1]);
  const theta = Math.min(maxAngle * Math.min(bmag, 1) * low, Math.max(maxAngle - windTilt, 0));
  let p = v;
  if (windTilt > 0) {
    const wd: [number, number] = [kv[0] / Math.max(push, 1e-5), kv[1] / Math.max(push, 1e-5)];
    p = rootRotate(p, [wd[1], 0, -wd[0]], windTilt);
  }
  if (theta > 0) {
    const bd: [number, number] = [bend[0] / Math.max(bmag, 1e-5), bend[1] / Math.max(bmag, 1e-5)];
    p = rootRotate(p, [bd[1], 0, -bd[0]], theta);
  }
  return [p[0] - v[0], off[1] + (p[1] - v[1]), p[2] - v[2]];
}

/** The shader's class-gated height fade at grassK = 1: grass skips it (rigid bend at every height);
 *  flower heads (grassK ~0.28) keep `grassK * (1 - smoothstep(0.25, 0.6, h))`. */
const lowOf = (h: number) => 1;

/** One blade of the scatter table: 5 verts, 0.30 m, leaned like the authored 8-degree tilt. */
function blade(): { wp: V3[]; origin: V3 } {
  const origin: V3 = [2, 0, 2.05];
  const tilt = (8 * Math.PI) / 180;
  const wp: V3[] = [];
  for (let i = 0; i <= 4; i++) {
    const y = (0.3 * i) / 4;
    wp.push([origin[0] + Math.sin(tilt) * y, origin[1] + Math.cos(tilt) * y, origin[2]]);
  }
  return { wp, origin };
}

/** The field texture as the shader decodes it: byte -> (v - 0.501961) * 2. */
const quant = (b: number) => (Math.round(128 + 127 * Math.min(1, Math.max(-1, b))) / 255 - 0.501961) * 2;

const seg = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('grass bend arc (shader mirror)', () => {
  it('preserves blade length exactly for pure creature bend, at every field magnitude', () => {
    const a = angle();
    const { wp, origin } = blade();
    for (let b = 0; b <= 20; b++) {
      const mag = b / 20;
      for (const dir of [[1, 0], [0, 1], [-0.7, 0.7], [0.3, -0.95]] as [number, number][]) {
        for (let i = 1; i < wp.length; i++) {
          const h = wp[i][1] - origin[1];
          const off = bendBranch(wp[i], origin, h, [0, 0, 0], [dir[0] * mag, dir[1] * mag], lowOf(h), a, h / 0.3);
          // the displaced point is wp + off (origin + v + off), and its distance from the root is |v| exactly
          const ratio = seg([wp[i][0] + off[0], wp[i][1] + off[1], wp[i][2] + off[2]], origin) / seg(wp[i], origin);
          expect(ratio).toBeCloseTo(1, 12);
        }
      }
    }
  });

  it('keeps the length change under 2% for any wind lean combined with a full corridor bend', () => {
    const a = angle();
    const { wp, origin } = blade();
    let worst = 0;
    let worstTilt = 0;
    for (const k of [0.084, 0.25, 0.9]) {
      // ambient, strong gust, and far beyond anything the field produces
      for (const wdir of [0, 0.7, 2.4]) {
        for (const mag of [0, 0.5, 1]) {
          for (const bdir of [0.4, 3.75]) {
            const pts: V3[] = [wp[0]];
            for (let i = 1; i < wp.length; i++) {
              const h = wp[i][1] - origin[1];
              const amt = k * (h / 0.3) * h; // the authored sway weight is the height fraction
              const off = bendBranch(wp[i], origin, h, [amt * Math.cos(wdir), 0, amt * Math.sin(wdir)],
                [Math.cos(bdir) * mag, Math.sin(bdir) * mag], lowOf(h), a, h / 0.3);
              pts.push([wp[i][0] + off[0], wp[i][1] + off[1], wp[i][2] + off[2]]);
            }
            for (let i = 1; i < pts.length; i++) worst = Math.max(worst, Math.abs(seg(pts[i], pts[i - 1]) / seg(wp[i], wp[i - 1]) - 1));
            // the clamp is on the rotation from REST, so measure the bend against the rest tip vector
            const tip = pts[pts.length - 1];
            const restTip = wp[wp.length - 1];
            const dot = (tip[0] - origin[0]) * (restTip[0] - origin[0]) + (tip[1] - origin[1]) * (restTip[1] - origin[1]) + (tip[2] - origin[2]) * (restTip[2] - origin[2]);
            worstTilt = Math.max(worstTilt, Math.acos(Math.min(1, dot / (seg(tip, origin) * seg(restTip, origin)))));
          }
        }
      }
    }
    expect(worst).toBeLessThan(0.02);
    expect(worstTilt).toBeLessThanOrEqual(a + 1e-9);
  });

  it('folds the wind into one rigid lean that keeps the old tip displacement', () => {
    const a = angle();
    const { wp, origin } = blade();
    // kv = off / (w * |v|) and off = k * w * h, so the fold angle is k * cos(rest tilt) for the whole blade
    const cosTilt = (wp[4][1] - origin[1]) / seg(wp[4], origin);
    for (const k of [0.084, 0.25, 0.9]) {
      for (const wdir of [0.7, 2.4]) {
        const lean = Math.asin(k * cosTilt);
        const pts: V3[] = [wp[0]];
        for (let i = 1; i < wp.length; i++) {
          const h = wp[i][1] - origin[1];
          const amt = k * (h / 0.3) * h; // the old additive offset at this vertex
          const off = bendBranch(wp[i], origin, h, [amt * Math.cos(wdir), 0, amt * Math.sin(wdir)], [0, 0], lowOf(h), a, h / 0.3);
          const v: V3 = [wp[i][0] - origin[0], wp[i][1] - origin[1], wp[i][2] - origin[2]];
          // every vertex keeps its exact distance from the root
          expect(Math.hypot(v[0] + off[0], v[1] + off[1], v[2] + off[2])).toBeCloseTo(Math.hypot(...v), 12);
          // the horizontal displacement follows the rigid-lean profile h * sin(lean); the rest tilt
          // couples in a (1 - cos) term, so at authored wind levels the old tip displacement holds
          // within 4%. The 0.9 stress point is beyond any real gust: claim rigidity only there.
          if (k <= 0.25) expect(Math.abs(Math.hypot(off[0], off[2]) / (h * Math.sin(lean)) - 1)).toBeLessThan(0.04);
          expect(Math.atan2(off[2], off[0])).toBeCloseTo(wdir, 1);
          pts.push([wp[i][0] + off[0], wp[i][1] + off[1], wp[i][2] + off[2]]);
        }
        // rigid: ONE rotation for the whole blade, so every pairwise vertex distance survives exactly
        for (let i = 1; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
          expect(seg(pts[i], pts[j])).toBeCloseTo(seg(wp[i], wp[j]), 12);
        }
      }
    }
  });

  it('pins the root and leans the tip exactly along the field direction', () => {
    const a = angle();
    const { wp, origin } = blade();
    // a vertex at the root is the zero vector: no rotation moves it
    const o0 = bendBranch(origin, origin, 0, [0, 0, 0], [1, 0], 1, a, 0);
    expect(Math.hypot(o0[0], o0[1], o0[2])).toBe(0);
    const tip = wp[wp.length - 1];
    const h = tip[1] - origin[1];
    const o = bendBranch(tip, origin, h, [0, 0, 0], [0.8, 0.6], lowOf(h), a, h / 0.3);
    expect(o[0]).toBeGreaterThan(0);
    // lean exactly along the field vector (0.8, 0.6), never sideways
    expect(Math.abs(o[2] * 0.8 - o[0] * 0.6)).toBeLessThan(1e-12);
    // and down by cos: a bend lowers the tip, it never stretches it
    expect(o[1]).toBeLessThan(0);
  });

  it('stays under 2% through a real walking pass and its recovery (field-driven)', () => {
    const g = loadContent().environment.grass;
    const a = angle();
    const f = new BendField(g.spring);
    f.setBounds(0, 0, 4, 4);
    const p = makePusher();
    p.radius = g.pushRadius;
    p.strength = g.pushStrength * g.sway;
    p.vx = 0.5;
    p.move = 1;
    const { wp, origin } = blade();
    const out = { x: 0, z: 0 };
    let worst = 0;
    let worstTilt = 0;
    let peakBend = 0;
    // the creature crosses the blade's cell, then the spring recovers it
    for (let t = 0; t < 9; t += dt) {
      p.x = 1.0 + t * 0.5;
      p.z = 2.05;
      f.step(dt, [p], 1);
      f.sample(wp[4][0], wp[4][2], out);
      peakBend = Math.max(peakBend, Math.hypot(out.x, out.z));
      const bend: [number, number] = [quant(out.x), quant(out.z)];
      const pts: V3[] = [wp[0]];
      for (let i = 1; i < wp.length; i++) {
        const h = wp[i][1] - origin[1];
        const amt = 0.25 * (h / 0.3) * h; // strong-gust wind lean through the whole pass
        const off = bendBranch(wp[i], origin, h, [amt, 0, 0], bend, lowOf(h), a, h / 0.3);
        pts.push([wp[i][0] + off[0], wp[i][1] + off[1], wp[i][2] + off[2]]);
      }
      for (let i = 1; i < pts.length; i++) worst = Math.max(worst, Math.abs(seg(pts[i], pts[i - 1]) / seg(wp[i], wp[i - 1]) - 1));
      // rotation from rest, not from vertical (an 8 deg tilted blade bent 65 deg sits 73 deg from vertical)
      const tip = pts[pts.length - 1];
      const restTip = wp[wp.length - 1];
      const dot = (tip[0] - origin[0]) * (restTip[0] - origin[0]) + (tip[1] - origin[1]) * (restTip[1] - origin[1]) + (tip[2] - origin[2]) * (restTip[2] - origin[2]);
      worstTilt = Math.max(worstTilt, Math.acos(Math.min(1, dot / (seg(tip, origin) * seg(restTip, origin)))));
    }
    expect(peakBend).toBeGreaterThan(0.2); // the pass actually bent the blade's cell
    expect(worst).toBeLessThan(0.02);
    expect(worstTilt).toBeLessThanOrEqual(a + 1e-9);
  });
});
