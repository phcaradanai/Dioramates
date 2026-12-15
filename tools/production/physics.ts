/**
 * Physics evaluation fixture — real Rapier (@dimforge/rapier3d-compat 0.21.0, Apache-2.0) against the
 * modular grid nav (src/core/nav.ts), headless on native Node (type stripping; no bundler, no DOM).
 *
 * Deterministic and isolated: a six-tile scene cloned from the shipped working standards — the same fixture
 * path as tests/nav.test.ts (parseContent -> resolveTiles -> resolveSlots -> NavGrid) — with one fresh Rapier
 * world per scenario, fixed 1/60 s ticks and no randomness. The character uses the same controller as the game.
 *
 * Scenarios and gates:
 *   groundContact        patrol on flat tiles: grounded every tick, capsule centre locked to ground + 0.45 m.
 *   wall                 NavGrid denies a route onto a level-2 tile (Δlevel 2 > maxStep 1); a capsule driven
 *                       straight at the 0.5 m cap face for 4 s cannot cross it.
 *   wallPositiveControl  the same drive with the wall collider excluded from the movement filter (a broken
 *                       collision setup): the crossing detector must fire, proving the wall gate can fail.
 *   unsupportedFall      driven past the diorama edge: ground contact ends within ticks of the geometric
 *                       edge and the capsule drops under gravity within 0.2 m of the closed-form integrator.
 *   waterDenial          a goto whose destination is a pond 'w' cell is denied by NavGrid before any physics
 *                       tick executes (the goto pipeline of agent.ts: no path, no movement).
 *   waterBankToBank      west pond rim to the meadow east of the pond: the straight segment wades through
 *                       4 water cells, the grid route stays on land and the controller follows it bank to
 *                       bank without ever entering water.
 *   seamObstacle         a blocking rock footprint sits exactly on the (0,0)|(1,0) tile seam; the current
 *                       grid A* path routes around it and the character controller follows it across the
 *                       seam without penetrating the rock collider.
 *
 * Evidence: reports/tmp/toolchain/physics.json (gitignored). Exit code 1 if any gate fails.
 * Run from the repo root: node tools/production/physics.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import { parseContent } from '../../src/core/content.ts';
import { NavGrid, type NavCell } from '../../src/core/nav.ts';
import { type Content } from '../../src/core/schema.ts';
import { type ResolvedSlot, type ResolvedTile, resolveSlots, resolveTiles } from '../../src/core/tiles.ts';
import { CHARACTER_SKIN as CC_OFFSET, PHYSICS_DT as DT, PhysicsCharacter, initPhysics } from '../../src/world/characterPhysics.ts';
import { readAllRaw } from '../content-io.ts';

const OUT = 'reports/tmp/toolchain/physics.json';
const RAPIER_VERSION = '0.21.0';
const GRAVITY = 9.81;
const CAPSULE_HALF = 0.35; // capsule half-height (m)
const CAPSULE_R = 0.1; // capsule radius (m)
const SNAP = 0.3;

interface Std {
  size: number;
  levelHeight: number;
  maxStep: number;
  clearance: number;
}

interface Fixture {
  c: Content;
  tiles: ResolvedTile[];
  slots: ResolvedSlot[];
  nav: NavGrid;
  walk: number;
  std: Std;
}

interface Char {
  actor: PhysicsCharacter;
  readonly body: RAPIER.RigidBody;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly grounded: boolean;
  ticks: number;
}

interface PhysicsWorld {
  world: RAPIER.World;
  tileColliders: Map<string, RAPIER.Collider>;
  rock: { collider: RAPIER.Collider; x: number; z: number; radius: number } | null;
}

interface Check {
  id: string;
  pass: boolean;
  gate: string;
  measured: Record<string, unknown>;
}

const checks: Check[] = [];
const round = (n: number) => Math.round(n * 1e6) / 1e6;
const cellRef = (cell: NavCell) => ({ key: cell.key, x: round(cell.x), z: round(cell.z), level: cell.level, code: cell.code, walkable: cell.walkable });

function gate(id: string, pass: boolean, description: string, measured: Record<string, unknown>): void {
  checks.push({ id, pass, gate: description, measured });
}

/** The shipped content standards with the scene replaced by a six-tile evaluation diorama (in memory only). */
function buildFixture(): Fixture {
  const parsed = parseContent(readAllRaw('working'));
  if (!parsed.content) {
    throw new Error('working content does not parse: ' + parsed.issues.map((i) => `[${i.section}] ${i.message.split('\n')[0]}`).join('; '));
  }
  const c = structuredClone(parsed.content);
  // Keep the fixture's original cylindrical seam obstacle and capsule dimensions.
  delete c.objects.objects.rock_cluster.collider;
  c.creature.motion.radius = CAPSULE_R / (c.creature.scale * c.standards.scale.metersPerUnit);
  // 3x2 diorama: a blocking rock on the (0,0)|(1,0) seam, a level-2 "wall" tile at (2,0), a pond at (0,1).
  c.scene.tiles = [
    { id: 't0', type: 'meadow', x: 0, z: 0, rot: 0, level: 0, slots: { e: { object: 'rock_cluster', offset: [0.4, 0] } } },
    { id: 't1', type: 'meadow', x: 1, z: 0, rot: 0, level: 0, slots: {} },
    { id: 't2', type: 'meadow', x: 2, z: 0, rot: 0, level: 2, slots: {} },
    { id: 't3', type: 'pond', x: 0, z: 1, rot: 0, level: 0, slots: {} },
    { id: 't4', type: 'meadow', x: 1, z: 1, rot: 0, level: 0, slots: {} },
    { id: 't5', type: 'meadow', x: 2, z: 1, rot: 0, level: 0, slots: {} },
  ];
  const { tiles, issues } = resolveTiles(c);
  const { slots, issues: slotIssues } = resolveSlots(c, tiles);
  const problems = [...issues, ...slotIssues];
  if (problems.length) throw new Error('fixture scene does not resolve: ' + problems.join('; '));
  const nav = new NavGrid(c, tiles, slots);
  const std = c.standards.tile;
  return {
    c,
    tiles,
    slots,
    nav,
    walk: c.creature.motion.walkSpeed,
    std: { size: std.size, levelHeight: std.levelHeight, maxStep: std.maxStepLevels, clearance: nav.clearance },
  };
}

/**
 * One Rapier world per scenario. Each tile becomes a cap slab (top at level x levelHeight, 0.6 m thick, boxes
 * touching at the seams — the 0.05 m visual gap and the cap bevel are cosmetic and ignored, see limitations).
 * Blocking object footprints become cylinders standing on the ground.
 */
function buildPhysics(f: Fixture): PhysicsWorld {
  const world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
  world.timestep = DT;
  const tileColliders = new Map<string, RAPIER.Collider>();
  for (const t of f.tiles) {
    const top = t.level * f.std.levelHeight;
    tileColliders.set(
      t.id,
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(f.std.size / 2, 0.3, f.std.size / 2).setTranslation(t.origin[0], top - 0.3, t.origin[2]),
      ),
    );
  }
  let rock: PhysicsWorld['rock'] = null;
  for (const s of f.slots) {
    const obj = f.c.objects.objects[s.fill.object];
    if (!obj?.footprint.blocks) continue;
    const radius = obj.footprint.radius * s.scale;
    rock = {
      x: s.pos[0],
      z: s.pos[2],
      radius,
      collider: world.createCollider(RAPIER.ColliderDesc.cylinder(0.4, radius).setTranslation(s.pos[0], s.pos[1] + 0.4, s.pos[2])),
    };
  }
  return { world, tileColliders, rock };
}

function spawn(f: Fixture, world: RAPIER.World, x: number, z: number, groundY = 0): Char {
  const actor = new PhysicsCharacter(world, {
    radius: CAPSULE_R, height: 2 * (CAPSULE_HALF + CAPSULE_R), gravity: GRAVITY,
    maxStep: f.std.levelHeight * f.std.maxStep,
  }, x, groundY, z);
  world.step(); // populate static colliders before the first character cast
  return {
    actor, body: actor.body, ticks: 0,
    get x() { return actor.feet.x; },
    get y() { return actor.feet.y + CAPSULE_HALF + CAPSULE_R + CC_OFFSET; },
    get z() { return actor.feet.z; },
    get grounded() { return actor.grounded; },
  };
}

function step(ch: Char, vx: number, vz: number, exclude?: RAPIER.Collider): { grounded: boolean } {
  ch.actor.advance(vx * DT, vz * DT, exclude ? (col) => col.handle !== exclude.handle : undefined);
  ch.actor.world.step();
  ch.ticks++;
  return { grounded: ch.grounded };
}

function freeWorld(phys: PhysicsWorld, ch: Char): void {
  ch.actor.dispose();
  phys.world.free();
}

function runGroundContact(f: Fixture): Record<string, unknown> {
  const phys = buildPhysics(f);
  const ch = spawn(f, phys.world, -0.6, 0.2);
  const wps: [number, number][] = [
    [-0.6, -0.5],
    [-0.6, 0.5],
  ];
  let wp = 0;
  let groundedTicks = 0;
  let yMin = Infinity;
  let yMax = -Infinity;
  for (let i = 0; i < 360; i++) {
    if (Math.hypot(wps[wp][0] - ch.x, wps[wp][1] - ch.z) < 0.06) wp = (wp + 1) % wps.length;
    const [tx, tz] = wps[wp];
    const d = Math.hypot(tx - ch.x, tz - ch.z) || 1;
    if (step(ch, ((tx - ch.x) / d) * f.walk, ((tz - ch.z) / d) * f.walk).grounded) groundedTicks++;
    yMin = Math.min(yMin, ch.y);
    yMax = Math.max(yMax, ch.y);
  }
  const record = { patrolTicks: 360, groundedTicks, yMin: round(yMin), yMax: round(yMax), ySpread: round(yMax - yMin) };
  gate(
    'ground-contact/grounded-every-tick',
    groundedTicks === 360,
    'a walking capsule keeps ground contact on every one of 360 ticks (ongoing contact, not a one-off)',
    record,
  );
  gate(
    'ground-contact/height-locked',
    yMax - yMin < 0.005 && yMin >= CAPSULE_HALF + CAPSULE_R && yMax <= CAPSULE_HALF + CAPSULE_R + CC_OFFSET + 0.005,
    `capsule centre holds the skin height (ground + ${round(CAPSULE_HALF + CAPSULE_R)} + ${CC_OFFSET} m) within 5 mm while walking — no floating, no sinking`,
    record,
  );
  freeWorld(phys, ch);
  return record;
}

function runWall(f: Fixture): Record<string, unknown> {
  const start = f.nav.cellAt(2.4, 0)!;
  const goal = f.nav.cellAt(4.0, 0)!;
  const path = f.nav.findPath(start, goal);
  const navRecord = {
    start: cellRef(start),
    goal: cellRef(goal),
    goalWalkable: goal.walkable,
    goalLevel: goal.level,
    levelDelta: 2,
    maxStep: f.std.maxStep,
    findPath: path === null ? 'denied (unreachable)' : 'UNEXPECTED: path found',
  };
  gate(
    'wall/nav-denies-crossing',
    path === null && goal.walkable,
    'findPath from level 0 to the walkable-but-unreachable level-2 tile top is null: every crossing is Δlevel 2 > maxStep 1, denied before any movement',
    navRecord,
  );
  const phys = buildPhysics(f);
  const ch = spawn(f, phys.world, 2.5, 0);
  let groundedTicks = 0;
  for (let i = 0; i < 240; i++) if (step(ch, f.walk, 0).grounded) groundedTicks++;
  const wallFace = 3.0; // west face of tile (2,0), a 0.5 m rise over the level-0 ground
  const crossed = ch.x + CAPSULE_R > wallFace + 0.01;
  const drive = {
    ticks: ch.ticks,
    finalX: round(ch.x),
    attemptedX: round(2.5 + f.walk * 4),
    wallFace,
    crossed,
    groundedTicks,
    expectedStopX: round(wallFace - CAPSULE_R - CC_OFFSET),
  };
  gate(
    'wall/cannot-cross',
    !crossed && ch.x < wallFace - CAPSULE_R + 0.01 && groundedTicks === 240,
    'a capsule driven straight at the 0.5 m wall face for 4 s stops at the face (autostep is capped at one level step), never crosses, and stays grounded',
    drive,
  );
  freeWorld(phys, ch);
  return { nav: navRecord, drive };
}

function runWallPositiveControl(f: Fixture): Record<string, unknown> {
  const phys = buildPhysics(f);
  const ch = spawn(f, phys.world, 2.5, 0);
  const wall = phys.tileColliders.get('t2')!;
  // Deliberately broken setup: the movement filter excludes the wall collider (a misconfigured filterPredicate).
  for (let i = 0; i < 240; i++) step(ch, f.walk, 0, wall);
  const crossed = ch.x + CAPSULE_R > 3.0 + 0.01;
  const record = { finalX: round(ch.x), crossed, brokenFilter: 'computeColliderMovement excludes the t2 wall collider' };
  gate(
    'wall/positive-control-fires',
    crossed,
    'the same drive with the wall filtered out of the movement query crosses and the detector fires — the wall/cannot-cross gate is not vacuous',
    record,
  );
  freeWorld(phys, ch);
  return record;
}

function runUnsupportedFall(f: Fixture): Record<string, unknown> {
  const phys = buildPhysics(f);
  const ch = spawn(f, phys.world, 0.2, 0);
  const N = 260;
  let lostTick = -1; // first unsupported tick after at least one grounded tick
  let lastGroundedTick = -1;
  let contactFlickers = 0; // grounded ticks after the loss (corner brushes while sliding off the edge)
  for (let i = 0; i < N; i++) {
    step(ch, -f.walk, 0);
    if (ch.grounded) {
      lastGroundedTick = i;
      if (lostTick >= 0) contactFlickers++;
    } else if (lostTick < 0 && lastGroundedTick >= 0) {
      lostTick = i;
    }
  }
  const edgeTick = ((0.2 + f.std.size / 2) / f.walk) / DT; // geometric edge: capsule centre passes x = -1
  // Closed form of the same vy loop from the last grounded tick (vy was reset to 0 there):
  // over M further ticks the drop is -g dt^2 M(M+1)/2.
  const M = Math.max(N - 1 - lastGroundedTick, 0);
  const analyticDrop = -GRAVITY * DT * DT * ((M * (M + 1)) / 2);
  const drop = ch.y - (CAPSULE_HALF + CAPSULE_R + CC_OFFSET);
  const bodyY = ch.body.translation().y;
  const record = {
    ticks: N,
    westEdgeX: -f.std.size / 2,
    geometricEdgeTick: round(edgeTick),
    groundedLostTick: lostTick,
    lastGroundedTick,
    contactFlickersAfterLoss: contactFlickers,
    unsupportedTicksAtEnd: N - lastGroundedTick - 1,
    drop: round(drop),
    analyticDrop: round(analyticDrop),
    finalY: round(ch.y),
    bodyY: round(bodyY),
    bodyMatchesTracker: Math.abs(bodyY - ch.y) < 1e-6,
    bodyTrackerDelta: Math.abs(bodyY - ch.y),
  };
  gate(
    'fall/contact-lost-at-edge',
    lostTick >= edgeTick - 2 && lostTick <= edgeTick + 25 && N - lastGroundedTick - 1 >= 100,
    'grounded flips false within ~0.4 s of the geometric diorama edge and the run ends with 100+ consecutive unsupported ticks',
    record,
  );
  gate(
    'fall/gravity-drop',
    drop < -5 && Math.abs(drop - analyticDrop) < 0.2,
    'the unsupported capsule falls under gravity; the measured drop is within 0.2 m of the closed-form integrator over the same tick loop',
    record,
  );
  gate('fall/deterministic-body-sync', Math.abs(bodyY - ch.y) < 1e-6, 'the tracker position equals the rigid body translation to sub-micron precision (deterministic commit)', record);
  freeWorld(phys, ch);
  return record;
}

function runWaterDenial(f: Fixture): Record<string, unknown> {
  const start = f.nav.cellAt(-0.6, 1.4)!;
  const water = [...f.nav.cells.values()].find((cell) => cell.code === 'w');
  if (!water) throw new Error('fixture scene has no water cell — pond tile missing?');
  const path = f.nav.findPath(start, water);
  const reverse = f.nav.findPath(water, start);
  // The goto pipeline (agent.ts goto): `const cells = nav.findPath(start, dest); if (!cells) return false;`
  // — no path means no movement command, so no physics tick is ever issued for it.
  const physicsTicksIssued = path === null && reverse === null ? 0 : 1;
  const record = {
    start: cellRef(start),
    waterCell: cellRef(water),
    findPathToWater: path === null ? 'denied' : 'UNEXPECTED: path found',
    findPathFromWater: reverse === null ? 'denied' : 'UNEXPECTED: path found',
    physicsTicksIssued,
    contrast: 'a valid nearby command issues ticks (see seamObstacle), a water command issues none',
  };
  gate(
    'water/denied-before-movement',
    !water.walkable && !water.terrainWalkable && path === null && reverse === null && physicsTicksIssued === 0,
    "a goto whose destination is a pond 'w' cell is denied by NavGrid (walkable false) before any physics tick executes",
    record,
  );
  return record;
}
function runWaterBankToBank(f: Fixture): Record<string, unknown> {
  // West rim of the pond (sand cell, tile (0,1)) to the meadow east of it (tile (1,1)): the straight
  // segment between the banks runs due east straight through the pond's water square; the grid route
  // must stay on land the whole way. Water semantics are the NavGrid's — Rapier only executes the route.
  const start = f.nav.cellAt(-0.9, 2)!;
  const goal = f.nav.cellAt(1.6, 2)!;
  const straightWaterCells = new Set<string>();
  for (let t = 0; t <= 1; t += 0.01) {
    const cell = f.nav.cellAt(start.x + (goal.x - start.x) * t, start.z + (goal.z - start.z) * t);
    if (cell?.code === 'w') straightWaterCells.add(cell.key);
  }
  const cells = f.nav.findPath(start, goal);
  const pathWaterCells = cells?.filter((cell) => cell.code === 'w');
  const navRecord = {
    start: cellRef(start),
    goal: cellRef(goal),
    straightSegmentWaterCells: straightWaterCells.size,
    findPath: cells === null ? 'denied' : 'routed around the pond',
    pathCells: cells?.length ?? 0,
    pathWaterCells: pathWaterCells?.length ?? -1,
  };
  gate(
    'water/straight-segment-crosses-water',
    straightWaterCells.size > 0,
    'the straight segment between the two banks passes through pond water cells — the naive direct route would enter water, so the control is not vacuous',
    navRecord,
  );
  gate(
    'water/route-avoids-water',
    cells !== null && pathWaterCells!.length === 0,
    'the grid A* route between the same banks exists and never enters a water cell',
    navRecord,
  );
  if (!cells) return { nav: navRecord, drive: 'no path — gate failed' };
  const pts = f.nav.smoothPath(cells, [start.x, start.z]);
  const phys = buildPhysics(f);
  const ch = spawn(f, phys.world, start.x, start.z);
  let wp = 0;
  let groundedTicks = 0;
  let unsupported = false;
  let driveWaterSamples = 0;
  for (let i = 0; i < 900 && wp < pts.length; i++) {
    const [tx, , tz] = pts[wp];
    const d = Math.hypot(tx - ch.x, tz - ch.z);
    if (d < 0.06) {
      wp++;
      continue;
    }
    if (step(ch, ((tx - ch.x) / d) * f.walk, ((tz - ch.z) / d) * f.walk).grounded) groundedTicks++;
    else unsupported = true;
    if (f.nav.cellAt(ch.x, ch.z)?.code === 'w') driveWaterSamples++;
  }
  const reachedDist = Math.hypot(ch.x - goal.x, ch.z - goal.z);
  const record = {
    ...navRecord,
    waypoints: pts.length,
    driveTicks: ch.ticks,
    groundedTicks,
    unsupportedTicksSeen: unsupported,
    driveSamplesInWater: driveWaterSamples,
    reachedDistToGoal: round(reachedDist),
  };
  gate(
    'water/crosses-banks-on-land',
    reachedDist < 0.2 && !unsupported && driveWaterSamples === 0,
    'the KCC follows the grid route bank to bank, grounded throughout, and the capsule centre never enters a water cell',
    record,
  );
  freeWorld(phys, ch);
  return record;
}

function runSeamObstacle(f: Fixture): Record<string, unknown> {
  const start = f.nav.cellAt(-0.6, 0)!;
  const goal = f.nav.cellAt(2.4, 0)!;
  const slot = f.slots.find((s) => s.fill.object === 'rock_cluster')!;
  const obj = f.c.objects.objects[slot.fill.object];
  const rockX = slot.pos[0];
  const rockZ = slot.pos[2];
  const rockR = obj.footprint.radius * slot.scale; // physical collider radius
  const navBlocked = rockR + f.std.clearance; // radius NavGrid blocks cells within
  const cells = f.nav.findPath(start, goal);
  const minCellDist = cells ? Math.min(...cells.map((cell) => Math.hypot(cell.x - rockX, cell.z - rockZ))) : -1;
  const navRecord = {
    start: cellRef(start),
    goal: cellRef(goal),
    rockAt: [rockX, rockZ],
    seamX: rockX,
    rockRadius: round(rockR),
    navBlockedRadius: round(navBlocked),
    pathCells: cells ? cells.length : 0,
    minPathCellDistToRock: round(minCellDist),
  };
  gate(
    'seam/astar-routes-around',
    cells !== null && minCellDist >= navBlocked - 0.001,
    `the current grid A* path from ${start.key} to ${goal.key} exists and keeps every cell at or beyond the footprint+clearance radius (${round(navBlocked)} m) of the seam rock`,
    navRecord,
  );
  if (!cells) return { nav: navRecord, drive: 'no path — gate failed' };
  const pts = f.nav.smoothPath(cells, [start.x, start.z]);
  const phys = buildPhysics(f);
  const ch = spawn(f, phys.world, start.x, start.z);
  let wp = 0;
  let minRockDist = Infinity;
  let seamZ: number | null = null;
  let groundedTicks = 0;
  let unsupported = false;
  const prev = { x: ch.x, z: ch.z };
  for (let i = 0; i < 600 && wp < pts.length; i++) {
    const [tx, , tz] = pts[wp];
    const d = Math.hypot(tx - ch.x, tz - ch.z);
    if (d < 0.06) {
      wp++;
      continue;
    }
    if (step(ch, ((tx - ch.x) / d) * f.walk, ((tz - ch.z) / d) * f.walk).grounded) groundedTicks++;
    else unsupported = true;
    minRockDist = Math.min(minRockDist, Math.hypot(ch.x - rockX, ch.z - rockZ));
    if (seamZ === null && prev.x < rockX && ch.x >= rockX) {
      const t = (rockX - prev.x) / (ch.x - prev.x || 1);
      seamZ = prev.z + t * (ch.z - prev.z);
    }
    prev.x = ch.x;
    prev.z = ch.z;
  }
  const reachedDist = Math.hypot(ch.x - goal.x, ch.z - goal.z);
  const record = {
    ...navRecord,
    waypoints: pts.length,
    driveTicks: ch.ticks,
    groundedTicks,
    unsupportedTicksSeen: unsupported,
    minRockDistDuringDrive: round(minRockDist),
    seamCrossingZ: seamZ === null ? null : round(seamZ),
    reachedDistToGoal: round(reachedDist),
  };
  gate(
    'seam/follows-path-across-seam',
    seamZ !== null && reachedDist < 0.2 && !unsupported,
    'the capsule follows the A* waypoints across the tile seam and reaches the goal cell, grounded the whole way',
    record,
  );
  gate(
    'seam/no-penetration',
    minRockDist > rockR + CAPSULE_R - 0.001,
    `the capsule centre stays beyond rock+capsule radius (${round(rockR + CAPSULE_R)} m) from the rock collider — no penetration at any tick`,
    record,
  );
  gate(
    'seam/crossed-outside-footprint',
    seamZ !== null && Math.abs(seamZ) >= rockR + CAPSULE_R - 0.001,
    'the seam itself is crossed laterally clear of the rock footprint, not through it',
    record,
  );
  freeWorld(phys, ch);
  return record;
}

const EVALUATION = {
  rapierKinematicCharacterController: {
    verdict: 'complementary execution layer, not a replacement for the grid nav',
    strengths: [
      'continuous shape-cast movement: the wall/cannot-cross gate shows no tunnelling at walk speed against a 0.5 m face',
      'computedGrounded() provides contact state; unsupported actors integrate gravity rather than damping to the grid',
      'autostep maps to the tile standard: levelHeight x maxStepLevels = 0.25 m climbable, taller level deltas are walls',
      'snap-to-ground keeps contact over the whole patrol (ground-contact gate) and ends the moment support ends (fall gates)',
    ],
    gaps: [
      'no walkability, cost or level semantics: NavGrid plans routes, while the production physical layout also enforces blocked water',
      'no routing: computeColliderMovement executes a desired translation; waypoints still come from nav.findPath + nav.smoothPath',
    ],
  },
  recast: {
    status: 'not installed — docs-only assessment (README and license reviewed; no code executed)',
    assessment:
      'Recast generates a navmesh from geometry: an offline bake per layout, then pathfinding over the mesh; the JS wrapper is WebAssembly-based and also offers dynamic-obstacle support (per its README). The diorama is 6 tiles x 8x8 nav cells (~380 cells); grid A* answers this scale in microseconds and encodes the tile standard (water, levels, seam footprints, pockets) as data. A Recast navmesh would add a bake per tile+rotation combination, replace cell-level water/cost semantics with mesh geometry, and buy nothing measurable at this size. Revisit only if terrain stops being tile-based or the diorama grows by an order of magnitude.',
    license: 'Recast is zlib-licensed; the JS wrapper studied in docs is MIT — nothing installed or run for this task',
  },
  existingNav:
    'NavGrid plans, the shared Rapier character controller executes; see production forest tests for object and pond geometry.',
} as const;

async function main(): Promise<void> {
  await initPhysics();
  const f = buildFixture();
  const scenarios: Record<string, unknown> = {
    groundContact: runGroundContact(f),
    wall: runWall(f),
    wallPositiveControl: runWallPositiveControl(f),
    unsupportedFall: runUnsupportedFall(f),
    waterDenial: runWaterDenial(f),
    waterBankToBank: runWaterBankToBank(f),
    seamObstacle: runSeamObstacle(f),
  };
  const failed = checks.filter((c) => !c.pass);
  const evidence = {
    meta: {
      command: 'node tools/production/physics.ts',
      generated: new Date().toISOString(),
      node: process.version,
      rapier: `${RAPIER_VERSION} (Apache-2.0 per its package.json; compat build, WASM inlined as base64 so it runs headless on native Node)`,
      fixture: 'six-tile scene cloned from the working content standards in memory (parseContent -> resolveTiles -> resolveSlots -> NavGrid); no content file is written',
      timestep: DT,
      determinism: 'fixed 1/60 s ticks, no randomness; Rapier is deterministic for identical inputs on a fixed version and platform',
    },
    scene: {
      tiles: f.c.scene.tiles,
      standardsUsed: {
        size: f.std.size,
        levelHeight: f.std.levelHeight,
        maxStepLevels: f.std.maxStep,
        navClearance: f.std.clearance,
        walkSpeed: f.walk,
        capsule: { halfHeight: CAPSULE_HALF, radius: CAPSULE_R, controllerOffset: CC_OFFSET, snapToGround: SNAP },
      },
      navCells: f.nav.cells.size,
      navWalkable: f.nav.walkableCount(),
    },
    scenarios,
    evaluation: EVALUATION,
    limitations: [
      'tile caps are flat boxes touching at the seams: the 0.05 m visual gap, cap bevel and pond basin depth are cosmetic and not modelled',
      'a one-level step (autostep) crossing is configured per the standard but not exercised in this scene (no level-1 neighbour)',
      'Recast was not installed or run; its evaluation entry is docs-only (README/license) for that reason',
      'the fall measurement includes Rapier snap-to-ground pulls while the capsule clears the ledge corner; the gravity gate therefore compares the measured drop to the closed-form integrator within 0.2 m',
      'Rapier determinism holds for identical inputs on the same version and platform; cross-platform bit-exactness is not claimed',
    ],
    verdict: { pass: failed.length === 0, total: checks.length, failed: failed.length, checks },
  };
  mkdirSync(OUT.slice(0, OUT.lastIndexOf('/')), { recursive: true });
  writeFileSync(OUT, JSON.stringify(evidence, null, 2) + '\n');
  for (const c of checks) {
    console.log(`[physics] ${c.pass ? 'PASS' : 'FAIL'} ${c.id}${c.pass ? '' : ' — ' + JSON.stringify(c.measured)}`);
  }
  console.log(`[physics] verdict: ${checks.length - failed.length}/${checks.length} gates pass — evidence: ${OUT}`);
  process.exitCode = failed.length ? 1 : 0;
}

main().catch((err: unknown) => {
  console.error('[physics] fixture error:', err);
  process.exitCode = 1;
});
