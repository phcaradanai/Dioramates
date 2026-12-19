/**
 * Studio / dev preview parity for the isolated trial profile. Instead of re-implementing gacha, plots, journal,
 * celebrations or the earning cap, this thin host runs the REAL pure GamePlayer over the same trial builders with
 * an in-memory save and a 1x1 rendered-frame stand-in. There is no second rules engine and nothing here is live.
 */
import type { Content } from '../../core/schema.ts';
import { Ledger, newSave } from '../../core/economy.ts';
import { Rng } from '../../core/rng.ts';
import {
  applyTrialIncome, buildTrialCelebrations, buildTrialEvents, buildTrialGachaConfig, buildTrialJournal,
  buildTrialProgression, legacyAcquisitionRetired, loadTrialProfile,
} from '../../core/trialProfile.ts';
import { GamePlayer, type PlayerWorldHost } from '../../world/player.ts';
import type { FakePlayerApi } from './fakeApi.ts';

const TINY_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

export function createTrialFakeApi(content: Content, opts: { now?: () => number; seed?: number } = {}): FakePlayerApi {
  const profile = loadTrialProfile();
  const c = applyTrialIncome(content, profile);
  const now = opts.now ?? Date.now;
  const state = newSave(now());
  state.points = 60000; state.lifetime = 60000; state.onboarding = 'done';
  state.collection.tiles = c.scene.tiles.map((t, i) => ({ id: `t${i}`, defId: `starter:${t.type}`, type: t.type, rarity: 'common', starter: true, origin: { col: t.x, row: t.z, level: t.level, rot: t.rot }, placed: { col: t.x, row: t.z, level: t.level } }));
  state.creatures.push({ id: 'curlet-1', species: 'curlet', variant: c.creature.defaultVariant, rarity: 'common', name: 'Mossy', spawnTile: c.scene.tiles[0]?.id ?? '', isNew: false, active: true, skinId: null });
  const ledger = new Ledger(c.economy, state);
  const host: PlayerWorldHost = {
    content: c, ledger, agents: [], rebuildCreatures: () => {}, applyPlayerScene: () => {}, setCreatureVariant: () => {}, setQuality: () => {},
    gardenContext: () => ({ hour: 14, precipitating: false }),
    playCelebration: () => {},
    playGardenEffect: () => {},
    captureSceneSnapshot: () => ({ dataUrl: TINY_PNG, width: 1, height: 1 }), // preview stand-in; the desktop captures the real canvas
    setPresentation: () => ({ ok: true }),
  };
  const player = new GamePlayer({
    world: host, now, rng: new Rng(opts.seed ?? 2026), gacha: buildTrialGachaConfig(c, profile), progression: buildTrialProgression(profile),
    journal: buildTrialJournal(profile), events: buildTrialEvents(profile),
    celebrations: buildTrialCelebrations(profile), retireLegacy: legacyAcquisitionRetired(profile),
  });
  const api = player as unknown as FakePlayerApi & Record<string, unknown>;
  api.advance = (dt: number) => {
    const rate = player.view().ratePerMinute;
    if (rate > 0 && dt > 0) { ledger.state.points += (rate * dt) / 60; ledger.state.lifetime += (rate * dt) / 60; }
    player.tick();
  };
  api.stageOffline = (points: number, seconds: number) => { player.noteOffline(points, seconds); };
  return api as FakePlayerApi;
}
