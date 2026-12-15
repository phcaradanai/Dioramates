/**
 * P03 water layers: the numbers behind the pond's wind waves, rain/contact ripples and floating debris
 * (content/environment.json -> vfx.water extras and vfx.floating). Every key has a default so a file that predates
 * the layers still loads. The runtime that reads them is src/core/waterLayers.ts (pure) and src/render/water.ts.
 */
import { z } from 'zod';

const ColorRef = z.string().min(1).describe('Palette key (preferred) or #rrggbb'); // same as schema.ts; not imported to avoid a cycle
const Pair = z.tuple([z.number(), z.number()]);

/** Storage per pond; the content caps below can be edited live up to these. */
export const RIPPLE_SLOTS = 48;
export const DEBRIS_SLOTS = 96;

/** Extra keys of `vfx.water` (the colours, opacity and wave speed/scale stay in schema.ts). */
export const WaterLayersSchema = z.object({
  rippleCap: z.number().int().min(4).max(RIPPLE_SLOTS).default(24).describe('Live ripple rings per pond (uniform array length; the oldest weakest ring is recycled for a stronger event, rain never evicts)'),
  rainRippleCapPerFrame: z.number().int().min(1).max(8).default(4).describe('Most real rain-impact rings one frame may start'),
  rainRippleReserve: z.number().int().min(0).max(24).default(6).describe('Ring slots rain may never take, kept for creature and landing rings'),
  rippleLife: Pair.default([1.1, 2.8]).describe('Seconds a ring lives: [smallest rain ring, strongest landing ring]'),
  ringSpeed: Pair.default([0.24, 0.4]).describe('Ring expansion speed (m/s): [smallest rain ring, strongest landing ring]'),
  ringWidth: Pair.default([0.075, 0.15]).describe('Ring crest half width (m): [smallest rain ring, strongest landing ring]'),
  strengthMax: z.number().min(0.2).max(3).default(1.5).describe('Ring strength is clamped to this'),
  bankReach: z.number().min(0).max(0.6).default(0.3).describe('A foot or landing this close to the bank (m, outside the open water) still rings the pond'),
  contact: z.object({
    step: z.number().min(0).max(3).default(1.05).describe('Ring strength of a foot step on the bank at full intensity'),
    land: z.number().min(0).max(3).default(1.5).describe('Ring strength of a landing on the bank at full intensity'),
    inset: z.number().min(0).max(0.5).default(0.14).describe('How far (m) into the open water the contact ring starts, so it clears the foam line'),
    rain: z.number().min(0).max(3).default(0.42).describe('Ring strength of one real raindrop impact on the open water (a +/-25% per-position jitter keeps no two drops identical)'),
  }).default({ step: 1.05, land: 1.5, inset: 0.14, rain: 0.42 }),
  windWaves: z.object({
    amp: z.number().min(0).max(4).default(1).describe('Overall wind-wave normal strength'),
    calm: z.number().min(0).max(1).default(0.12).describe('Share of the wave strength that stays at zero wind (glassy pond)'),
    windToAmp: z.number().min(0).max(4).default(1.6).describe('Wave strength gained per unit of normalised wind (base breeze + gust)'),
    windRef: z.number().min(0.001).default(0.07).describe('uWind z + w that counts as normalised wind 1'),
    choppiness: z.number().min(0).max(2).default(0.85).describe('How sharp the wind crests are (0 = rolling swell, 2 = short chop)'),
  }).default({ amp: 1, calm: 0.12, windToAmp: 1.6, windRef: 0.07, choppiness: 0.85 }),
  shore: z.object({
    swash: z.number().min(0).max(0.08).default(0.012).describe('How far (m) the foam line moves in and out at zero wind'),
    swashWind: z.number().min(0).max(0.12).default(0.03).describe('Extra swash (m) at full wind'),
  }).default({ swash: 0.012, swashWind: 0.03 }),
});
export type WaterLayers = z.infer<typeof WaterLayersSchema>;

/** `vfx.floating`: leaves and petals that land on a pond keep floating, drift and fade. */
export const FloatingSchema = z.object({
  cap: z.number().int().min(1).max(DEBRIS_SLOTS).default(48).describe('Pooled floating pieces per pond (one instanced draw call)'),
  ambientMax: z.number().int().min(0).max(32).default(10).describe('Most pieces the bank wind may add itself (landed leaves can use the rest of the cap)'),
  initial: z.number().int().min(0).max(16).default(5).describe('Pieces already floating on a pond when it first appears'),
  shoreRate: z.number().min(0).max(30).default(3.6).describe('Pieces per minute the wind blows from the upwind bank onto the water at full litter'),
  drag: z.number().min(0).max(1).default(0.55).describe('Share of the wind the water holds back: drift = current + wind x (1 - drag)'),
  windDrift: z.number().min(0).max(4).default(0.55).describe('World wind speed to surface drift speed'),
  current: z.object({
    speed: z.number().min(0).max(0.3).default(0.035).describe('Peak speed (m/s) of the slow surface current'),
    swirl: z.number().min(0).max(4).default(0.8).describe('How much the current turns around the pond instead of running straight'),
  }).default({ speed: 0.035, swirl: 0.8 }),
  shoreRepel: z.number().min(0).max(0.6).default(0.2).describe('Peak speed (m/s) the surface pushes pieces off the bank, so wind never pins them to it'),
  shoreRange: z.number().min(0.05).max(0.8).default(0.4).describe('Distance from the bank (m) over which that push fades in'),
  leeReturn: z.number().min(0).max(3).default(1.5).describe('How strongly the wind drift is cancelled near the lee bank (1 = none left there, >1 = a return flow), so pieces circulate'),
  spin: z.number().min(0).max(3).default(0.45).describe('Peak yaw rate (rad/s)'),
  bob: z.number().min(0).max(0.08).default(0.045).describe('Bob height (m); the piece never dips below the surface. 0.045 reads as 1-2 px at the 460x430 desktop scale (36 px/m)'),
  lifeOnWater: z.number().min(1).default(90).describe('Seconds a piece floats before it starts to fade'),
  fade: z.number().min(0.1).default(3).describe('Seconds the fade-out takes (it shrinks into the water)'),
  size: z.number().min(0.2).max(6).default(3.4).describe('Scale of a floating piece against a falling one; 3.4 keeps floaters legible next to vfx.leaves.size 3.4'),
  petalChance: z.number().min(0).max(1).default(0.35).describe('Chance a blown-on piece is a petal'),
  wetShade: z.number().min(0).max(1).default(0.55).describe('Wet look of a floating piece: darkening and desaturation against the dry airborne palette'),
  leafColors: z.array(ColorRef).min(1).default(['leaf_autumn_a', 'leaf_autumn_b', 'leaf_green_a', 'leaf_green_b']),
  petalColors: z.array(ColorRef).min(1).default(['leaf_sakura_a', 'leaf_sakura_b']),
});
export type Floating = z.infer<typeof FloatingSchema>;
