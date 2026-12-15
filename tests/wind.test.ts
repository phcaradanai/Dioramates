import { describe, expect, it } from 'vitest';
import { WindField, makeWindSample } from '../src/core/wind.ts';
import { loadContent, fresh } from './helpers.ts';

const SEED = 11;

function run(seed: number, seconds: number, cfg = loadContent().environment.wind): WindField {
  const w = new WindField();
  w.configure(cfg, seed);
  for (let t = 0; t < seconds; t += 1 / 60) w.step(1 / 60);
  return w;
}

describe('WindField', () => {
  it('is deterministic: same seed and steps give identical samples, a different seed gives a different gust schedule', () => {
    const a = run(SEED, 40), b = run(SEED, 40), c = run(SEED + 1, 40);
    const sa = makeWindSample(), sb = makeWindSample();
    for (const [x, z] of [[0, 0], [1.3, -2.2], [4, 4], [-7.5, 3.1]]) {
      a.sample(x, z, sa);
      b.sample(x, z, sb);
      expect(sa).toEqual(sb);
    }
    // the gust events differ between seeds: the envelope histories over a minute are not the same curve
    const history = (seed: number) => {
      const w = new WindField();
      w.configure(loadContent().environment.wind, seed);
      const out: number[] = [];
      for (let i = 0; i < 3600; i++) {
        w.step(1 / 60);
        if (i % 30 === 0) out.push(w.envelope);
      }
      return out;
    };
    expect(history(SEED)).toEqual(history(SEED));
    expect(history(SEED)).not.toEqual(history(SEED + 1));
    expect(c.values.base).toBeGreaterThan(0);
  });

  it('gust envelope rises over `rise`, peaks at 1 and is gone after rise + fall', () => {
    const cfg = fresh().environment.wind;
    cfg.gustEvery = [1000, 1000];
    const w = new WindField();
    w.configure(cfg, SEED);
    // the scheduler's first gust fires at 5 s and is over by 10 s; after that nothing else is due
    for (let i = 0; i < 12 * 60; i++) w.step(1 / 60);
    expect(w.envelope).toBe(0);
    w.triggerGust();
    let peak = 0, peakAt = 0, t = 0;
    for (; t < cfg.envelope.rise + cfg.envelope.fall + 0.5; t += 1 / 60) {
      w.step(1 / 60);
      if (w.envelope > peak) {
        peak = w.envelope;
        peakAt = t;
      }
    }
    expect(peak).toBeGreaterThan(0.99);
    expect(Math.abs(peakAt - cfg.envelope.rise)).toBeLessThan(0.1);
    expect(w.envelope).toBe(0);
  });

  it('the gust front travels along the wind direction at the authored speed', () => {
    const cfg = fresh().environment.wind;
    cfg.gustEvery = [1000, 1000];
    const w = new WindField();
    w.configure(cfg, SEED);
    w.triggerGust();
    // advance to the peak of the envelope so the band is fully on
    for (let t = 0; t < cfg.envelope.rise; t += 1 / 60) w.step(1 / 60);
    const lambda = cfg.front.wavelengthM;
    const { dirX, dirZ } = w.values;
    const s = makeWindSample();
    const crest = () => {
      let best = -1, at = 0;
      for (let d = 0; d < lambda; d += 0.01) {
        w.sample(dirX * d, dirZ * d, s);
        if (s.gust > best) {
          best = s.gust;
          at = d;
        }
      }
      return at;
    };
    const before = crest();
    for (let i = 0; i < 30; i++) w.step(1 / 60);
    const travelled = (((crest() - before) % lambda) + lambda) % lambda;
    // half a second: speedMps × 0.5, and the envelope stays near its peak while we measure
    expect(travelled).toBeCloseTo(cfg.front.speedMps * 0.5, 1);
    // crests are bands across the wind: the same distance along the wind has the same gust at any cross-wind offset
    const a = makeWindSample(), b = makeWindSample();
    w.sample(dirX * 3 + 5 * dirZ, dirZ * 3 - 5 * dirX, a);
    w.sample(dirX * 3, dirZ * 3, b);
    expect(a.gust).toBeCloseTo(b.gust, 6);
  });

  it('keeps every shader phase wrapped to [0, 1) cycles after days of uptime, so float precision never degrades', () => {
    const w = new WindField();
    w.configure(loadContent().environment.wind, SEED);
    for (let t = 0; t < 3 * 86400; t += 1) w.step(1);
    const v = w.values;
    for (const p of [v.frontPhase, v.turbPhase1, v.turbPhase2]) {
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThan(1);
    }
    const s = makeWindSample();
    w.sample(2, 3, s);
    expect(Math.abs(s.turb)).toBeLessThanOrEqual(1);
    expect(s.gust).toBeGreaterThanOrEqual(0);
    expect(s.gust).toBeLessThanOrEqual(1);
  });
});
