import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { restPose, sampleClip } from '../src/core/anim.ts';
import { newSave, parseSave, rollEgg, Ledger } from '../src/core/economy.ts';
import { familyMotion, previewPose } from '../src/core/families.ts';
import { creatureDesignScale } from '../src/core/creatureDesign.ts';
import { Rng } from '../src/core/rng.ts';
import { createCreatureRig } from '../src/render/creatureFactory.ts';
import { MaterialLibrary, createWorldUniforms } from '../src/render/materials.ts';
import { createBlobMaterial } from '../src/render/props.ts';
import { NativeVariantRig, registerVariantModel } from '../src/render/variantRig.ts';
import { GamePlayer, type PlayerWorldHost } from '../src/world/player.ts';
import { CreatureAgent, type AgentWorld } from '../src/world/agent.ts';
import { loadContent } from './helpers.ts';
import { physicsTestSuite } from './physicsHelpers.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const c = loadContent();
const suite = physicsTestSuite();
const approvedVariants = Object.entries(c.families.families).flatMap(([species, fam]) =>
  Object.values(fam.variants ?? {}).filter((v) => v.approval === 'approved').map((def) => ({ species, def })),
);
const lib = new MaterialLibrary(c, createWorldUniforms());
const blob = createBlobMaterial(0.3, 0.5);

describe('60 native creature variants runtime integration', () => {
  it('registers all 60 variants across 7 families with exact 52 approved and 8 provisional statuses', () => {
    const entries = Object.entries(c.families.families).flatMap(([species, fam]) =>
      Object.values(fam.variants ?? {}).map((v) => ({ species, ...v })),
    );
    expect(entries).toHaveLength(60);
    const approved = entries.filter((e) => e.approval === 'approved').map((e) => e.id).sort();
    const provisional = entries.filter((e) => e.approval === 'provisional');
    expect(approved).toEqual([
      'CIN-001', 'CIN-002', 'CIN-003', 'CIN-004', 'CIN-005', 'CIN-006', 'CIN-007', 'CIN-008',
      'CUR-001', 'CUR-002', 'CUR-003', 'CUR-004', 'CUR-005',
      'CUR-006', 'CUR-007', 'CUR-008', 'CUR-009', 'CUR-010',
      'NIM-001', 'NIM-002', 'NIM-003', 'NIM-004', 'NIM-005', 'NIM-006', 'NIM-007', 'NIM-008',
      'NOC-001', 'NOC-002', 'NOC-003', 'NOC-004', 'NOC-005', 'NOC-006', 'NOC-007', 'NOC-008',
      'PIP-001', 'PIP-002', 'PIP-003', 'PIP-004', 'PIP-005',
      'PIP-006', 'PIP-007', 'PIP-008', 'PIP-009',
      'PUD-001', 'PUD-002', 'PUD-003', 'PUD-004', 'PUD-005',
      'PUD-006', 'PUD-007', 'PUD-008', 'PUD-009',
    ]);
    expect(provisional).toHaveLength(8);
  });

  it('loads, spawns, bounds-checks (<= 1.0 m), and poses all 60 runtime GLBs', async () => {
    for (const [species, fam] of Object.entries(c.families.families)) {
      for (const v of Object.values(fam.variants ?? {})) {
        const glbPath = path.join(ROOT, 'public', v.glb);
        expect(fs.existsSync(glbPath), `Missing ${v.glb}`).toBe(true);
        const buf = fs.readFileSync(glbPath);
        expect(buf.subarray(0, 4).toString('ascii')).toBe('glTF');

        const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
        await registerVariantModel(v, ab);

        const rig = createCreatureRig(species, c, lib.creature(species, c.creature.defaultVariant), blob, undefined, v.id);
        expect(rig).toBeInstanceOf(NativeVariantRig);
        await (rig as NativeVariantRig).ready;
        expect(rig.pickables.length, v.id).toBeGreaterThan(0);
        expect(rig.worldHeight, v.id).toBeGreaterThan(0.2);
        expect(rig.worldHeight, v.id).toBeLessThanOrEqual(1.0);

        const pose = restPose(c.animation);
        rig.applyPose(pose, 0.2, [0.02, -0.02], 1 / 60);
        const restBox = rig.solidBounds(new THREE.Box3());
        expect(restBox.isEmpty(), v.id).toBe(false);
        expect(restBox.min.y, v.id).toBeGreaterThanOrEqual(-0.01);

        const walkPose = sampleClip(c.animation.clips.walk, 0.25, pose);
        rig.applyPose(walkPose, 0.0, [0.04, -0.04], 1 / 60);
        const walkBox = rig.solidBounds(new THREE.Box3());
        expect(walkBox.isEmpty(), v.id).toBe(false);
        expect(walkBox.min.y, v.id).toBeGreaterThanOrEqual(-0.10);
        rig.dispose();
      }
    }
  });

  it('rolls six eligible families through Creature Eggs and preserves legacy v3 saves', () => {
    const rng = new Rng(12345);
    const seenSpecies = new Set<string>();
    for (let i = 0; i < 120; i++) {
      const r = rollEgg(c.economy, 'meadow_egg', rng);
      expect(r).not.toBeNull();
      seenSpecies.add(r!.species);
    }
    expect(seenSpecies.size).toBe(6);
    expect(seenSpecies.has('grubbin')).toBe(false);

    // Legacy v3 save with procedural Curlet ('peach') + new native variants ('CUR-010', 'PIP-009')
    const save = newSave(1000);
    save.creatures = [
      { id: 'curlet-1', species: 'curlet', variant: 'peach', rarity: 'common', name: 'Sprig', spawnTile: 'forest_clearing', active: true, skinId: null },
      { id: 'curlet-2', species: 'curlet', variant: 'CUR-010', rarity: 'legendary', name: 'Aurora', spawnTile: 'forest_clearing', active: true, skinId: null },
      { id: 'pipkin-3', species: 'pipkin', variant: 'PIP-009', rarity: 'legendary', name: 'Celestia', spawnTile: 'forest_clearing', active: true, skinId: null },
    ];
    const parsed = parseSave(JSON.parse(JSON.stringify(save)), {
      sceneTiles: c.scene.tiles,
      tileUnlocks: c.economy.tileUnlocks,
      capacities: c.collection.capacities,
    })!;
    expect(parsed.creatures).toHaveLength(3);
    const ledger = new Ledger(c.economy, parsed);
    const host: PlayerWorldHost = {
      content: c,
      ledger,
      agents: [],
      rebuildCreatures: () => {},
      applyPlayerScene: () => {},
      setCreatureVariant: () => {},
      setQuality: () => {},
    };
    const player = new GamePlayer({ world: host, now: () => 2000 });
    const view = player.view();
    expect(view.collection).toHaveLength(60);
    expect(view.collection.find((s) => s.variant === 'CUR-010')?.discovered).toBe(true);
    expect(view.collection.find((s) => s.variant === 'PIP-009')?.discovered).toBe(true);
    expect(view.collection.find((s) => s.variant === 'CUR-010')?.approval).toBe('approved');
    expect(view.collection.find((s) => s.variant === 'PUD-009')?.approval).toBe('approved');
    expect(view.collection.find((s) => s.variant === 'CIN-008')?.approval).toBe('approved');
  });
});

describe('approved native variants in the Creature Egg -> desktop spawn path', () => {
  // Independent of test order: load the 52 approved GLBs from disk before any rig is built (the browser uses fetch).
  beforeAll(async () => {
    for (const { def } of approvedVariants) {
      const buf = fs.readFileSync(path.join(ROOT, 'public', def.glb));
      await registerVariantModel(def, buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
    }
  });
  it('is exactly the 10 Curlet + 9 Pipkin + 9 Puddlim + 8 Cinderpuff + 8 Nimbus + 8 Noctule human-approved set', () => {
    expect(approvedVariants.map((v) => v.def.id).sort()).toEqual([
      'CIN-001', 'CIN-002', 'CIN-003', 'CIN-004', 'CIN-005', 'CIN-006', 'CIN-007', 'CIN-008',
      'CUR-001', 'CUR-002', 'CUR-003', 'CUR-004', 'CUR-005', 'CUR-006', 'CUR-007', 'CUR-008', 'CUR-009', 'CUR-010',
      'NIM-001', 'NIM-002', 'NIM-003', 'NIM-004', 'NIM-005', 'NIM-006', 'NIM-007', 'NIM-008',
      'NOC-001', 'NOC-002', 'NOC-003', 'NOC-004', 'NOC-005', 'NOC-006', 'NOC-007', 'NOC-008',
      'PIP-001', 'PIP-002', 'PIP-003', 'PIP-004', 'PIP-005', 'PIP-006', 'PIP-007', 'PIP-008', 'PIP-009',
      'PUD-001', 'PUD-002', 'PUD-003', 'PUD-004', 'PUD-005', 'PUD-006', 'PUD-007', 'PUD-008', 'PUD-009',
    ]);
    expect(Object.values(c.families.families).flatMap((f) => Object.values(f.variants ?? {})).filter((v) => v.approval === 'approved')).toHaveLength(52);
  });

  it('spawns each of the 52 through CreatureAgent with the family clips, height cap and collider radius', async () => {
    const { nav, physical } = suite.scene(c);
    const agentWorld: AgentWorld = {
      nav, physical, pois: [], time: 0, night: 0, cameraPosition: new THREE.Vector3(0, 6, 10),
      isNight: () => false, nearestEntity: () => null, playerTarget: null, emote: () => {}, event: () => {},
    };
    const spawn = nav.nearestWalkable(0, 0, 6)!;
    const cap = c.standards.scale.creature.maxHeight * c.standards.scale.metersPerUnit;
    for (const { species, def } of approvedVariants) {
      const rig = createCreatureRig(species, c, lib.creature(species, c.creature.defaultVariant), blob, undefined, def.id);
      expect(rig, def.id).toBeInstanceOf(NativeVariantRig);
      await (rig as NativeVariantRig).ready;
      expect(rig.worldHeight, def.id).toBeLessThanOrEqual(Math.min(1.0, cap) + 1e-6);
      const agent = new CreatureAgent({ id: def.id, name: def.label, species, variant: def.id, rig, content: c, world: agentWorld, spawn, seed: 11 });
      expect(agent.variant, def.id).toBe(def.id);
      // collision capsule comes from families.json through familyMotion (agent.ts: motion -> createCharacter), not the GLB bounds
      const motion = familyMotion(c, species);
      const scale = creatureDesignScale(c, species);
      expect(motion.radius, `${def.id} motion radius`).toBeCloseTo(c.families.families[species].collider.radius * scale);
      expect(motion.height, `${def.id} motion height`).toBeCloseTo(c.families.families[species].collider.height * scale);
      expect(agent.physical.config.radius, `${def.id} capsule radius`).toBeCloseTo(motion.radius);
      expect(agent.physical.config.height, `${def.id} capsule height`).toBeCloseTo(motion.height);
      // the shared family animation profile maps every state to a real clip the native rig then consumes
      const profile = c.families.families[species].preview!;
      for (const state of ['idle', 'walk', 'turn', 'hop'] as const) {
        const clip = state === 'turn' ? (profile.idle ?? 'idle') : (profile[state] ?? state);
        expect(c.animation.clips[clip], `${def.id} ${state} -> ${clip}`).toBeDefined();
        const preview = previewPose(c, species, state, 0.4);
        rig.applyPose(preview.pose, 0, preview.reach, 1 / 60);
        expect(Number.isFinite(rig.worldHeight), `${def.id} ${state}`).toBe(true);
      }
      agent.physical.dispose();
      rig.dispose();
    }
  });

  it('keeps each variant id through a save round trip and falls back for legacy/unknown ids', () => {
    const save = newSave(0);
    save.creatures = approvedVariants.map(({ species, def }) => ({
      id: `saved-${def.id}`, species, variant: def.id, rarity: def.rarity, name: def.label, spawnTile: '', active: true, skinId: null,
    }));
    const back = parseSave(JSON.parse(JSON.stringify(save)))!;
    expect(back.creatures.map((x) => x.variant)).toEqual(approvedVariants.map((v) => v.def.id));
    expect(back.creatures.map((x) => x.rarity)).toEqual(approvedVariants.map((v) => v.def.rarity));
    const legacy = createCreatureRig('curlet', c, lib.creature('curlet', c.creature.defaultVariant), blob, undefined, 'peach');
    expect(legacy, 'legacy procedural colour id').not.toBeInstanceOf(NativeVariantRig);
    const unknown = createCreatureRig('curlet', c, lib.creature('curlet', c.creature.defaultVariant), blob, undefined, 'PRV-999');
    expect(unknown, 'unknown native id').not.toBeInstanceOf(NativeVariantRig);
  });

  it('binds PIP-009 to the celestip opal optics (preset + COLOR_1 pigment)', () => {
    const def = c.families.families.pipkin.variants?.['PIP-009']!;
    expect(def.materialPreset).toBe('aurora_opal_gem');
    const rig = createCreatureRig('pipkin', c, lib.creature('pipkin', c.creature.defaultVariant), blob, undefined, 'PIP-009');
    expect(rig).toBeInstanceOf(NativeVariantRig); // the preset is what selects applySatin/applyOpal in variantRig.ts
    rig.dispose();
    // Headless GLTFLoader can fall back to a bounds proxy when ImageBitmap is missing, so the pigment is checked on the
    // file itself; the shader wiring (celestip-opal-v1) is covered by tests/celestipOptics.test.ts.
    const bytes = fs.readFileSync(path.join(ROOT, 'public', def.glb));
    expect(bytes.subarray(0, 4).toString('ascii')).toBe('glTF');
    const jsonLength = bytes.readUInt32LE(12);
    const doc = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8')) as {
      meshes?: { name?: string; primitives?: { attributes?: Record<string, number> }[] }[];
    };
    const crystal = (doc.meshes ?? []).filter((m) => /_(bud_|ear_|tail_)/.test(m.name ?? ''));
    expect(crystal.length).toBeGreaterThan(0);
    for (const mesh of crystal) for (const prim of mesh.primitives ?? []) expect(prim.attributes?.COLOR_1).toBeDefined();
  });

  it('binds PUD-009 Pearlescent R03 and PUD-007 Jellydrop R02 runtime meshes cleanly', () => {
    const checkGlbMeshes = (id: string, regex: RegExp) => {
      const def = c.families.families.puddlim.variants?.[id]!;
      expect(def.approval).toBe('approved');
      const bytes = fs.readFileSync(path.join(ROOT, 'public', def.glb));
      const jsonLength = bytes.readUInt32LE(12);
      const doc = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8')) as {
        meshes?: { name?: string }[];
      };
      const matches = (doc.meshes ?? []).filter((m) => regex.test(m.name ?? ''));
      expect(matches.length, id).toBeGreaterThan(0);
    };
    checkGlbMeshes('PUD-009', /_(pearl_|tail|fin_)/);
    checkGlbMeshes('PUD-007', /_(tail|tail_core|fin_[lr]|fin_[lr]_core)$/);
  });
});
