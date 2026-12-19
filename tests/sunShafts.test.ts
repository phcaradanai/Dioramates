import { describe, expect, it } from 'vitest';
import { composeWorldContent } from '../src/core/worldLayout.ts';
import { AtmosphericSunlightSchema, SceneSchema } from '../src/core/schema.ts';
import { dirFromAzEl, type LightState } from '../src/render/lighting.ts';
import { atmosphereStrength } from '../src/render/sunScattering.ts';
import { loadContent } from './helpers.ts';

const content = loadContent();
const cfg = AtmosphericSunlightSchema.parse(content.environment.atmosphericSunlight);

const light = (elevation: number, night = 0) => ({
  sunDir: dirFromAzEl(240, elevation), sunIntensity: 2, night,
}) as LightState;

describe('atmospheric sunlight', () => {
  it('keeps the Low path disabled and bounds the per-pixel work of the active tiers', () => {
    expect(cfg.tiers.low.steps).toBe(0);
    expect(cfg.tiers.low.particles).toBe(0);
    expect(cfg.tiers.medium.steps).toBeLessThan(cfg.tiers.high.steps);
    expect(cfg.tiers.medium.resolution).toBeLessThan(cfg.tiers.high.resolution);
    expect(cfg.tiers.high.steps).toBeLessThanOrEqual(32);
    expect(cfg.tiers.high.resolution).toBeLessThan(1);
  });

  it('favours low daylight, fades across overcast and suppresses daylight in rain and at night', () => {
    const profile = cfg.profiles['forest-glade'];
    const golden = atmosphereStrength(light(16), 0, profile, cfg);
    expect(golden).toBeGreaterThan(atmosphereStrength(light(54), 0, profile, cfg));
    expect(atmosphereStrength(light(16), 0.5, profile, cfg)).toBeLessThan(golden);
    expect(atmosphereStrength(light(16), cfg.weatherCutoff, profile, cfg)).toBe(0);
    expect(atmosphereStrength(light(36, 1), 0, profile, cfg)).toBe(0);
    expect(atmosphereStrength(light(-4), 0, profile, cfg)).toBe(0);
  });

  it('keeps cavern sunlight off and permits a subdued moonlit hollow', () => {
    const cavern = cfg.profiles['crystal-cavern'];
    const hollow = cfg.profiles['forgotten-hollow'];
    expect(atmosphereStrength(light(36), 0, cavern, cfg)).toBe(0);
    expect(atmosphereStrength(light(36, 1), 0, cavern, cfg)).toBe(0);
    const moonlit = atmosphereStrength(light(36, 1), 0, hollow, cfg);
    expect(moonlit).toBeGreaterThan(0);
    expect(moonlit).toBeLessThan(atmosphereStrength(light(16), 0, cfg.profiles['forest-glade'], cfg));
  });

  it('preserves each composed habitat’s source ID through the content parser for atmosphere lookup', () => {
    const instance = {
      id: 'south-plot', sceneId: content.scene.meta.id, label: content.scene.label, origin: [0, 0] as [number, number],
      scene: content.scene,
    };
    const { composition } = composeWorldContent(content, [instance]);
    expect(SceneSchema.parse(composition.scene).sceneByHabitat?.[instance.id]).toBe(instance.sceneId);
  });
});
