import { describe, expect, it } from 'vitest';
import { eyeShape, mouthShape } from '../src/core/expression.ts';

const o = { blinkMin: 0.08 };

describe('faces follow the mood (V01)', () => {
  it('a rested neutral face is the delivered model: identity', () => {
    const e = eyeShape({}, -1, o);
    expect(e.sy).toBeCloseTo(1, 6);
    expect(e.sx).toBeCloseTo(1, 6);
    expect(e.tilt).toBeCloseTo(0, 6);
    const m = mouthShape({ mouthSmile: 0.4 });
    expect(m.sx).toBeCloseTo(1, 6);
    expect(m.sy).toBeCloseTo(1, 6);
  });

  it('a blink closes the eye to a sliver, never gone', () => {
    expect(eyeShape({ eyeOpen: 0 }, 1, o).sy).toBe(0.08);
  });

  it('startle opens the eyes wide and rounder than rest', () => {
    const e = eyeShape({ eyeOpen: 1.3 }, 1, o);
    expect(e.sy).toBeGreaterThan(1.25);
    expect(e.sx).toBeGreaterThan(1);
  });

  it('happy narrows and lifts the eyes; sleep closes them', () => {
    const h = eyeShape({ eyeHappy: 1 }, 1, o);
    expect(h.sy).toBeLessThan(0.2);
    expect(h.gy).toBeGreaterThan(0);
    expect(eyeShape({ eyeSleep: 1 }, 1, o).sy).toBe(0.08);
  });

  it('a low or tired friend tips its eyes down at the outer ends, mirrored', () => {
    const l = eyeShape({ mouthSmile: -0.4, eyeOpen: 0.7 }, -1, o);
    const r = eyeShape({ mouthSmile: -0.4, eyeOpen: 0.7 }, 1, o);
    expect(Math.abs(l.tilt)).toBeGreaterThan(0.05);
    expect(l.tilt).toBeCloseTo(-r.tilt, 6);
  });

  it('gaze moves the eyes; a closed-eye design keeps its shape and only looks', () => {
    const e = eyeShape({ lookX: 1, lookY: -1 }, 1, o);
    expect(e.gx).toBeGreaterThan(0);
    expect(e.gy).toBeLessThan(0);
    const c = eyeShape({ eyeOpen: 0, eyeHappy: 1, lookX: 0.5 }, 1, { ...o, closedDesign: true });
    expect(c.sy).toBe(1);
    expect(c.sx).toBe(1);
    expect(c.gx).toBeGreaterThan(0);
  });

  it('the mouth follows smile and open', () => {
    expect(mouthShape({ mouthSmile: 1 }).sy).toBeGreaterThan(1);
    expect(mouthShape({ mouthSmile: -1 }).sy).toBeLessThan(1);
    expect(mouthShape({ mouthOpen: 1 }, 1).sy).toBeGreaterThan(1.5);
  });
});
