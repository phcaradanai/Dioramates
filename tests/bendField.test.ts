import { describe, expect, it } from 'vitest';
import { BendField, makePusher } from '../src/core/bendField.ts';
import { loadContent } from './helpers.ts';

const spring = () => loadContent().environment.grass.spring;
const dt = 1 / 60;

function field(): BendField {
  const f = new BendField(spring());
  f.setBounds(0, 0, 4, 4);
  return f;
}

describe('BendField', () => {
  it('leans grass away from a pusher and settles back within 2 s with at most one overshoot', () => {
    const f = field();
    const g = loadContent().environment.grass;
    const p = makePusher();
    p.x = 2;
    p.z = 2;
    p.radius = g.pushRadius;
    p.strength = g.pushStrength * g.sway;
    const out = { x: 0, z: 0 };
    for (let t = 0; t < 1.5; t += dt) f.step(dt, [p], 1);
    f.sample(2.15, 2.05, out);
    expect(out.x).toBeGreaterThan(0.1);
    // pushed east of the pusher leans east; west of it leans west
    const west = { x: 0, z: 0 };
    f.sample(1.85, 2.05, west);
    expect(west.x).toBeLessThan(-0.1);
    // nothing leans outside the radius
    const far = { x: 0, z: 0 };
    f.sample(3.5, 3.5, far);
    expect(far.x).toBe(0);
    expect(far.z).toBe(0);

    const peak = out.x;
    let sign = 1, crossings = 0, settledAt = -1;
    for (let t = 0; t < 4; t += dt) {
      f.step(dt, [], 0);
      f.sample(2.15, 2.05, out);
      // an overshoot only counts once it is visible (over 2% of the original lean)
      if (Math.abs(out.x) > 0.02 * peak && Math.sign(out.x) !== sign) {
        sign = Math.sign(out.x);
        crossings++;
      }
      if (settledAt < 0 && Math.abs(out.x) < 0.02 * peak) settledAt = t;
      if (settledAt >= 0 && Math.abs(out.x) > 0.02 * peak && sign === Math.sign(out.x) && t - settledAt > 0.2) settledAt = -1;
    }
    expect(crossings).toBeLessThanOrEqual(2);
    expect(crossings).toBeGreaterThanOrEqual(1); // it does overshoot (spring-like), once
    expect(settledAt).toBeGreaterThanOrEqual(0);
    expect(settledAt).toBeLessThanOrEqual(2);
    // fully at rest afterwards: nothing left to upload, texture bytes are exactly upright
    expect(f.active).toBe(false);
    expect(Array.from(f.data).every((v, i) => (i % 4 === 3 ? v === 255 : i % 4 === 2 ? v === 0 : v === 128))).toBe(true);
  });

  it('leans along the movement direction while walking, not radially out', () => {
    const f = field();
    const g = loadContent().environment.grass;
    const p = makePusher();
    p.x = 2;
    p.z = 2;
    p.radius = g.pushRadius;
    p.strength = g.pushStrength * g.sway;
    p.vx = 0.5;
    p.move = 1;
    for (let t = 0; t < 1.5; t += dt) f.step(dt, [p], 1);
    const out = { x: 0, z: 0 };
    // east of the path leans east...
    f.sample(2.35, 2.05, out);
    expect(out.x).toBeGreaterThan(0.1);
    // ...and west of it too: the wake runs along the movement, no radial flip at the sides
    f.sample(1.65, 2.05, out);
    expect(out.x).toBeGreaterThan(0.1);
    // a standing body (move 0) still parts the grass: west of it leans west
    const f2 = field();
    const q = makePusher();
    q.x = 2;
    q.z = 2;
    q.radius = g.pushRadius;
    q.strength = g.pushStrength * g.sway;
    for (let t = 0; t < 1.5; t += dt) f2.step(dt, [q], 1);
    f2.sample(1.65, 2.05, out);
    expect(out.x).toBeLessThan(-0.1);
  });

  it('stays within the cell budget and ignores pushers outside its footprint', () => {
    const f = new BendField(spring());
    f.setBounds(-50, -50, 50, 50);
    expect(f.cols).toBeLessThanOrEqual(spring().window);
    expect(f.rows).toBeLessThanOrEqual(spring().window);
    const p = makePusher();
    p.x = 500;
    p.z = 500;
    p.strength = 1;
    expect(f.step(0.1, [p], 1)).toBe(false);
  });

  it('keeps stepping bounded after a long stall (no spiral)', () => {
    const f = field();
    const p = makePusher();
    p.x = 2;
    p.z = 2;
    p.strength = 0.7;
    expect(() => f.step(30, [p], 1)).not.toThrow();
    const out = { x: 0, z: 0 };
    f.sample(2.15, 2.05, out);
    expect(Number.isFinite(out.x)).toBe(true);
    expect(Math.abs(out.x)).toBeLessThanOrEqual(1.5);
  });
});
