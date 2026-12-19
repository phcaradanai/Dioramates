/** Fixed window presets (V02 layout correction): fitting, stepping down, placement inside the work area, legacy map. */
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { loadContent } from './helpers.ts';

const require = createRequire(import.meta.url);
const wp = require('../electron/window-presets.cjs') as {
  presetList(def: unknown): { id: string; label: string; size: [number, number] }[];
  legacyPresetId(settings: unknown, presets: { id: string }[], fallback: string): string;
  fitPreset(presets: { id: string; size: [number, number] }[], id: string, wa: { width: number; height: number } | null): { preset: { id: string }; fitted: boolean };
  placePreset(prev: unknown, size: [number, number], wa: { x: number; y: number; width: number; height: number } | null, corner?: string): { x: number; y: number; width: number; height: number };
};
const c = loadContent();
const presets = wp.presetList(c.desktop.window);

describe('window presets', () => {
  it('content defines Mini, Standard and Max, smallest first, and the default exists', () => {
    expect(presets.map((p) => [p.id, p.size])).toEqual([['mini', [480, 460]], ['standard', [640, 600]], ['max', [960, 720]]]);
    expect(presets.map((p) => p.id)).toContain(c.desktop.window.defaultPreset);
    expect(c.desktop.window.width).toBe(640);
  });
  it('a preset that fits is used as is; one that does not steps down to the largest that fits', () => {
    expect(wp.fitPreset(presets, 'max', { width: 1920, height: 1040 })).toMatchObject({ preset: { id: 'max' }, fitted: true });
    expect(wp.fitPreset(presets, 'max', { width: 1280, height: 680 })).toMatchObject({ preset: { id: 'standard' }, fitted: false });
    expect(wp.fitPreset(presets, 'standard', { width: 600, height: 500 })).toMatchObject({ preset: { id: 'mini' }, fitted: false });
  });
  it('placement keeps the bottom-right corner and never leaves the visible work area', () => {
    const wa = { x: 0, y: 0, width: 1920, height: 1040 };
    expect(wp.placePreset({ x: 1422, y: 562, width: 480, height: 460 }, [960, 720], wa, 'bottom-right')).toEqual({ x: 942, y: 302, width: 960, height: 720 });
    expect(wp.placePreset({ x: -500, y: 900, width: 480, height: 460 }, [640, 600], wa, 'bottom-right')).toEqual({ x: 0, y: 440, width: 640, height: 600 });
    const second = { x: 1920, y: 0, width: 1280, height: 984 };
    const b = wp.placePreset({ x: 2600, y: 400, width: 480, height: 460 }, [960, 720], second, 'bottom-right');
    expect(b.x).toBeGreaterThanOrEqual(1920); expect(b.x + b.width).toBeLessThanOrEqual(3200); expect(b.y + b.height).toBeLessThanOrEqual(984);
  });
  it('older free-size settings map onto a preset', () => {
    expect(wp.legacyPresetId({ size: 'large' }, presets, 'standard')).toBe('standard');
    expect(wp.legacyPresetId({ size: 'small' }, presets, 'standard')).toBe('mini');
    expect(wp.legacyPresetId({ windowPreset: 'max' }, presets, 'standard')).toBe('max');
    expect(wp.legacyPresetId({ windowPreset: 'huge' }, presets, 'standard')).toBe('standard');
    expect(wp.legacyPresetId({}, presets, 'standard')).toBe('standard');
  });
});
