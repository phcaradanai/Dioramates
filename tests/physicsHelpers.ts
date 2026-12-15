import * as THREE from 'three';
import { afterEach, beforeAll } from 'vitest';
import { NavGrid } from '../src/core/nav.ts';
import { buildPhysicalLayout } from '../src/core/physical.ts';
import type { Content } from '../src/core/schema.ts';
import { resolveSlots, resolveTiles } from '../src/core/tiles.ts';
import { CurletRig } from '../src/render/creature.ts';
import { createCreatureRig } from '../src/render/creatureFactory.ts';
import { MaterialLibrary, createWorldUniforms } from '../src/render/materials.ts';
import { createBlobMaterial } from '../src/render/props.ts';
import { CreatureAgent, type AgentWorld } from '../src/world/agent.ts';
import { initPhysics, PHYSICS_DT } from '../src/world/characterPhysics.ts';
import { PhysicalWorld } from '../src/world/physicalWorld.ts';

export function physicsTestSuite() {
  const cleanups: (() => void)[] = [];
  const actors: (() => void)[] = [];
  beforeAll(initPhysics);
  afterEach(() => {
    while (actors.length) actors.pop()!();
    while (cleanups.length) cleanups.pop()!();
  });

  function scene(c: Content) {
    const { tiles } = resolveTiles(c);
    const { slots } = resolveSlots(c, tiles);
    const layout = buildPhysicalLayout(c, tiles, slots);
    const physical = new PhysicalWorld(layout, c);
    cleanups.push(() => physical.dispose());
    return { tiles, slots, layout, physical, nav: new NavGrid(c, tiles, slots, layout) };
  }

  function actor(c: Content, options?: Partial<AgentWorld>, species = 'curlet') {
    const setup = scene(c);
    const lib = new MaterialLibrary(c, createWorldUniforms());
    const blob = createBlobMaterial(0.3, 0.5);
    const rig = species === 'curlet'
      ? new CurletRig(c.creature, lib.creature(c.creature.species, c.creature.defaultVariant), blob)
      : createCreatureRig(species, c, lib.creature(species, c.creature.defaultVariant), blob);
    const world: AgentWorld = {
      nav: setup.nav, physical: setup.physical, pois: [], time: 0, night: 0, cameraPosition: new THREE.Vector3(0, 6, 10),
      isNight: () => false, nearestEntity: () => null, playerTarget: null, emote: () => {}, event: () => {}, ...options,
    };
    const spawn = world.nav.nearestWalkable(0, 0, 6)!;
    const agent = new CreatureAgent({ id: 'a', name: 'A', species, variant: c.creature.defaultVariant, rig, content: c, world, spawn, seed: 3 });
    actors.push(() => { agent.physical.dispose(); rig.dispose(); lib.dispose(); blob.dispose(); });
    agent.paused = true;
    agent.idle('look');
    return { agent, world, ...setup };
  }

  return { scene, actor };
}

export function tickAgent(agent: CreatureAgent, world: AgentWorld) {
  world.time += PHYSICS_DT;
  agent.update(PHYSICS_DT);
  world.physical.step();
}
