import { describe, expect, it } from 'vitest';
import { loadContent } from './helpers.ts';

const { quality, adaptive, window: win } = loadContent().desktop;
const order = Object.keys(quality.tiers);
const tiers = order.map((id) => quality.tiers[id]);

describe('desktop quality tiers (Bible 09)', () => {
  it('are listed from cheapest to richest, because the adaptive governor steps along this order', () => {
    expect(order).toEqual(['eco', 'low', 'medium', 'high']);
    const knobs = ['pixelRatio', 'shadowMapSize', 'fpsActive', 'fpsIdle', 'fpsBackground', 'particleScale', 'grassScale'] as const;
    for (const knob of knobs)
      for (let i = 1; i < tiers.length; i++) expect(tiers[i][knob], `${knob}: ${order[i]} is at least ${order[i - 1]}`).toBeGreaterThanOrEqual(tiers[i - 1][knob]);
  });

  it('never turn on at a lower tier what a higher tier leaves off', () => {
    for (const flag of ['shadows', 'ao'] as const)
      for (let i = 1; i < tiers.length; i++) if (tiers[i - 1][flag]) expect(tiers[i][flag], `${flag} at ${order[i]}`).toBe(true);
  });

  it('draw less when idle and less again in the background', () => {
    for (const [i, t] of tiers.entries()) {
      expect(t.fpsActive, order[i]).toBeGreaterThanOrEqual(t.fpsIdle);
      expect(t.fpsIdle, order[i]).toBeGreaterThanOrEqual(t.fpsBackground);
      expect(t.fpsBackground, order[i]).toBeGreaterThan(0);
    }
  });

  it('default to auto or to a tier that exists', () => {
    expect(['auto', ...order]).toContain(quality.default);
  });
});

describe('adaptive quality and the window', () => {
  it('only steps down faster than it steps up, and never on a hair trigger', () => {
    expect(adaptive.upshiftFrameMs).toBeLessThan(adaptive.downshiftFrameMs);
    expect(adaptive.sampleSeconds).toBeGreaterThanOrEqual(2);
    expect(adaptive.hiddenSimHz).toBeGreaterThan(0);
  });

  it('opens at a size inside its own limits', () => {
    expect(win.width).toBeGreaterThanOrEqual(win.minSize[0]);
    expect(win.height).toBeGreaterThanOrEqual(win.minSize[1]);
    expect(win.width).toBeLessThanOrEqual(win.maxSize[0]);
    expect(win.height).toBeLessThanOrEqual(win.maxSize[1]);
    expect(win.alwaysOnTop).toBe(true);
  });
});
