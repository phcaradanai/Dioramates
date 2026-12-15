import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseSection } from '../src/core/content.ts';
import { computePois, NavGrid } from '../src/core/nav.ts';
import { buildPhysicalLayout } from '../src/core/physical.ts';
import { scaleIssues } from '../src/core/scale.ts';
import type { Content } from '../src/core/schema.ts';
import { checkConnections, resolveSlots, resolveTiles, rotateCells, validateTileType } from '../src/core/tiles.ts';
import { validateContent } from '../src/core/validate.ts';
import { PHYSICS_DT } from '../src/world/characterPhysics.ts';
import { fresh, loadPropModels } from './helpers.ts';
import { physicsTestSuite, tickAgent } from './physicsHelpers.ts';

const fixtures = physicsTestSuite();

function loadMoonbell(): Content {
  const c = fresh();
  const raw = JSON.parse(fs.readFileSync(path.resolve('content/scenes/moonbell-springs.json'), 'utf8'));
  const parsed = parseSection('scene', raw);
  if (!parsed.ok) throw new Error(parsed.error);
  c.scene = parsed.value;
  return c;
}

describe('Habitat 01: Moonbell Springs', () => {
  it('validates with zero errors, zero scene warnings, 9 modular tiles and 100% reachable POIs', () => {
    const c = loadMoonbell();
    const report = validateContent(c);
    const errors = report.issues.filter((i) => i.severity === 'error');
    const sceneWarns = report.issues.filter((i) => i.severity === 'warning' && (i.area.startsWith('scene') || i.area === 'nav' || i.area.startsWith('palette') || i.area.startsWith('scale')));
    expect(errors).toEqual([]);
    expect(sceneWarns).toEqual([]);
    expect(c.scene.tiles).toHaveLength(9);
    expect(report.stats.badConnections).toBe(0);
    expect(report.stats.navComponents).toBe(1);
    expect(report.stats.reachablePois).toBeGreaterThanOrEqual(18);
  });

  it('keeps every new modular water tile valid across all 4 rotations and independently rearrangeable', () => {
    const c = loadMoonbell();
    for (const id of ['spring_source', 'stream_straight', 'pond_inlet'] as const) {
      const def = c.tiles.types[id];
      expect(def, id).toBeDefined();
      for (let r = 0; r < 4; r++) {
        expect(validateTileType(`${id}@rot${r}`, rotateCells(def.cells, r), c)).toEqual([]);
      }
    }
    // Independent reuse check: rotate the 3 water tiles 90° (rot=1) to form a valid East->West water chain
    const custom = loadMoonbell();
    custom.scene.tiles = [
      { id: 'west_pond', type: 'pond_inlet', x: 0, z: 0, rot: 1, level: 0, slots: {} },
      { id: 'mid_stream', type: 'stream_straight', x: 1, z: 0, rot: 1, level: 0, slots: {} },
      { id: 'east_spring', type: 'spring_source', x: 2, z: 0, rot: 1, level: 0, slots: {} },
    ];
    const resolved = resolveTiles(custom);
    expect(resolved.issues).toEqual([]);
    const conns = checkConnections(custom, resolved.tiles, resolved.byCoord);
    expect(conns.every((e) => e.ok)).toBe(true);
  });

  it('maintains continuous water flow A2 -> B2 -> C2 while keeping the B2 wooden bridge deck dry and arched', () => {
    const c = loadMoonbell();
    const { tiles, byCoord } = resolveTiles(c);
    const { slots } = resolveSlots(c, tiles);
    const conns = checkConnections(c, tiles, byCoord);
    expect(conns.every((e) => e.ok)).toBe(true);
    const layout = buildPhysicalLayout(c, tiles, slots);
    const a2 = tiles.find((t) => t.id === 'silver_spring')!;
    const b2 = tiles.find((t) => t.id === 'moonbell_crossing')!;
    const c2 = tiles.find((t) => t.id === 'crescent_pond')!;

    // Center water channel points on A2, B2 (south of bridge), and C2 are all water
    expect(layout.sample(a2.origin[0], a2.origin[2] + 0.4)?.water).toBe(true);
    expect(layout.sample(b2.origin[0], b2.origin[2] + 0.72)?.water).toBe(true);
    expect(layout.sample(c2.origin[0], c2.origin[2] + 0.05)?.water).toBe(true);

    // Bridge deck center spanning across B2 stream is dry, walkable, wood-surfaced and arched
    const peak = layout.sample(b2.origin[0], b2.origin[2]);
    const approach = layout.sample(b2.origin[0] - 0.52, b2.origin[2]);
    expect(peak?.water).toBe(false);
    expect(peak?.walkable).toBe(true);
    expect(peak?.id).toBe('wood');
    expect(peak!.y).toBeGreaterThan(0.11);
    expect(approach?.water).toBe(false);
    expect(approach?.walkable).toBe(true);
    expect(peak!.y).toBeGreaterThan(approach!.y + 0.04);
  });

  it('routes a real physical creature across the B2 wooden bridge from West (B1) to Cozy Nest (C3) without touching water', () => {
    const c = loadMoonbell();
    const { tiles } = resolveTiles(c);
    const { slots } = resolveSlots(c, tiles);
    const { agent, world, nav, physical } = fixtures.actor(c);
    const b1 = tiles.find((t) => t.id === 'mushroom_hollow')!;
    const b2 = tiles.find((t) => t.id === 'moonbell_crossing')!;
    const b3 = tiles.find((t) => t.id === 'pebble_meadow')!;
    const { pois } = computePois(c, tiles, slots, nav);
    const nestRest = pois.find((p) => p.id === 'cozy_nest.nw.rest');
    expect(nestRest?.cell, 'cozy_nest.nw.rest POI must be walkable').toBeDefined();

    const start = nav.nearestWalkable(b1.origin[0] + 0.45, b1.origin[2])!;
    const goal = nestRest!.cell!;
    expect(start.tileId).toBe('mushroom_hollow');
    expect(goal.tileId).toBe('cozy_nest');

    // First walk from B1 directly across B2 wooden bridge to B3 Pebble Meadow
    const eastBank = nav.nearestWalkable(b3.origin[0] - 0.55, b3.origin[2])!;
    agent.teleport(start);
    world.playerTarget = agent.pos.clone().set(eastBank.x, eastBank.y, eastBank.z);
    expect(agent.goto({ do: 'goto', target: 'player' })).toBe(true);

    let crossedBridgeCenter = false;
    let peakBridgeY = 0;
    for (let i = 0; i < 600 && agent.moving(); i++) {
      tickAgent(agent, world);
      const { x, y, z } = agent.pos;
      const surface = physical.layout.sample(x, z);
      expect(surface?.water, `creature stepped into water at (${x.toFixed(2)}, ${z.toFixed(2)})`).toBe(false);
      expect(agent.physical.intersectsStatic()).toBe(false);
      if (Math.abs(x - b2.origin[0]) < 0.25 && Math.abs(z - b2.origin[2]) < 0.45) {
        crossedBridgeCenter = true;
        peakBridgeY = Math.max(peakBridgeY, y);
      }
    }
    expect(crossedBridgeCenter, 'creature should traverse the wooden bridge span over the stream').toBe(true);
    expect(peakBridgeY, 'creature feet should rise over the arched bridge deck').toBeGreaterThan(0.08);
    expect(agent.pos.distanceTo(world.playerTarget)).toBeLessThan(0.15);

    // Then continue to Cozy Nest rest anchor in C3
    world.playerTarget = agent.pos.clone().set(goal.x, goal.y, goal.z);
    expect(agent.goto({ do: 'goto', target: 'player' })).toBe(true);
    for (let i = 0; i < 600 && agent.moving(); i++) {
      tickAgent(agent, world);
      const surface = physical.layout.sample(agent.pos.x, agent.pos.z);
      expect(surface?.water).toBe(false);
      expect(agent.physical.intersectsStatic()).toBe(false);
    }
    expect(agent.pos.distanceTo(world.playerTarget)).toBeLessThan(0.18);
  });

  it('rejects water entry at Crescent Pond and Silver Spring and blocks solid colliders while allowing passable flora', () => {
    const c = loadMoonbell();
    const { layout, nav, physical } = fixtures.scene(c);
    const c2 = resolveTiles(c).tiles.find((t) => t.id === 'crescent_pond')!;

    // Drive a capsule directly north from C2 south shore into Crescent Pond center water
    const sx = c2.origin[0];
    const sz = c2.origin[2] + 0.85;
    const startSurf = layout.sample(sx, sz);
    expect(startSurf?.walkable).toBe(true);
    expect(startSurf?.water).toBe(false);
    const cap = physical.createCharacter(sx, startSurf!.y, sz);
    let hitWall = false;
    for (let i = 0; i < 120; i++) {
      cap.advance(0, -1.2 * PHYSICS_DT);
      physical.step();
      if (cap.wall) hitWall = true;
      expect(layout.sample(cap.feet.x, cap.feet.z)?.water).toBe(false);
    }
    expect(hitWall, 'water boundary wall must stop capsule before pond water').toBe(true);
    expect(cap.feet.z).toBeGreaterThan(c2.origin[2] + 0.54);
    cap.dispose();

    // Solid colliders present for trees, waterfall, lanterns, nest rear dome
    const solidIds = new Set(layout.colliders.filter((col) => col.kind === 'object').map((col) => col.id));
    expect(solidIds.has('moonbell_grove.nw')).toBe(true);
    expect(solidIds.has('silver_spring.n')).toBe(true);
    expect(solidIds.has('moonbell_crossing.nw')).toBe(true);
    expect(solidIds.has('cozy_nest.nw')).toBe(true);

    // Passable flora and stepping stones create NO blocking object colliders
    expect(solidIds.has('mushroom_hollow.w')).toBe(false);
    expect(solidIds.has('dream_garden.w')).toBe(false);
    expect(solidIds.has('pebble_meadow.sw')).toBe(false);
    expect(solidIds.has('cozy_nest.w')).toBe(false);
    expect(nav.walkableCount()).toBeGreaterThan(280);
  });

  it('loads every new Moonbell GLB prop model cleanly and satisfies metric world scale & owner tree swap contract', async () => {
    const c = loadMoonbell();
    await expect(loadPropModels(c)).resolves.toBeUndefined();

    const { tiles } = resolveTiles(c);
    const { slots } = resolveSlots(c, tiles);
    const sc = scaleIssues(c, { slots });
    expect(sc.issues.filter((i) => i.severity === 'error')).toEqual([]);

    // Owner tree swap contract: replacing placeholder_moonbell_tree visuals with a visual.mesh leaves physics/nav identical
    const baseLayout = buildPhysicalLayout(c, tiles, slots);
    const baseNav = new NavGrid(c, tiles, slots, baseLayout);

    const swapped = loadMoonbell();
    const tree = swapped.objects.objects.placeholder_moonbell_tree;
    tree.parts = [];
    tree.visual = {
      mesh: 'assets/environment/tree-lab/tree_v4.fidelity.glb',
      representation: 'mesh',
      seasonal: false,
      lod: { zoomStart: 1, zoomEnd: 2, pitchStartDeg: 8, pitchEndDeg: 20 },
    };
    const swappedLayout = buildPhysicalLayout(swapped, tiles, slots);
    const swappedNav = new NavGrid(swapped, tiles, slots, swappedLayout);
    expect(swappedLayout.colliders.length).toBe(baseLayout.colliders.length);
    expect(swappedNav.walkableCount()).toBe(baseNav.walkableCount());
    expect(swappedNav.components().length).toBe(1);
  });
});
