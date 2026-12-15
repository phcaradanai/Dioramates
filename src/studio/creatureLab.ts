/**
 * Creature Motion Lab (Studio fixture, Bible 05/06/15): an isolated neutral stage where the *same*
 * runtime systems — CreatureAgent, CurletRig, NavGrid, PhysicalWorld and the fixed PHYSICS_DT tick —
 * run deterministic trials (idle · walk · into a blocker · hop up · hop down).
 *
 * One simulation, no fork: each tick calls `agent.update(PHYSICS_DT)` then `physical.step()` exactly
 * once, like PocketWorld.update. Trials are programs of timed actions on that simulation; scrubbing
 * and tunable edits reset and replay the real steps from tick 0, so every shown frame is an actual
 * simulated tick. The stage floor is one 2 m tile (1 u = 1 m) with a small fixed blocker and an
 * elevated landing platform whose visible boxes match their colliders. Nothing here edits the working
 * diorama, content files or approvals: the lab clones the store content at mount and never saves.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { StudioCtx } from './ctx.ts';
import { h, button, card, clear, fmt, numberField, selectField } from './ui.ts';
import type { Content } from '../core/schema.ts';
import type { ResolvedTile } from '../core/tiles.ts';
import { NavGrid, type Poi } from '../core/nav.ts';
import type { PhysicalCollider, PhysicalLayout, PhysicalSurface } from '../core/physical.ts';
import { canonicalJumpMotion, type JumpMotion } from '../core/jump.ts';
import { CreatureLabRepresentations, type CreatureRepresentation } from './creatureLabRepresentations.ts';
import { CurletRig } from '../render/creature.ts';
import { LightRig, sampleTime } from '../render/lighting.ts';
import { MaterialLibrary, createWorldUniforms } from '../render/materials.ts';
import { PropFactory } from '../render/props.ts';
import { buildStudioEnvMap } from '../render/studioEnv.ts';
import { PHYSICS_DT } from '../world/characterPhysics.ts';
import { PhysicalWorld, type Support } from '../world/physicalWorld.ts';
import { CreatureAgent, type AgentWorld, type WorldContact } from '../world/agent.ts';

// ───────────────────────────────────────────────────────────── stage (metric: 1 u = 1 m)

/** One 2 m floor tile (standards.tile.size) with a blocker and an elevated platform. */
const STAGE = {
  floor: { size: [2, 0.15, 2] as [number, number, number], center: [0, -0.075, 0] as [number, number, number] },
  /** small fixed blocker: taller than the autostep allowance (levelHeight × maxStepLevels + skin), so it can only be bumped into */
  blocker: { size: [0.36, 0.32, 0.36] as [number, number, number], center: [0.45, 0.16, -0.6] as [number, number, number] },
  /** elevated fixed landing platform: exactly one level step (0.25 m) high — hop target up, drop target down */
  platform: { size: [0.6, 0.25, 0.6] as [number, number, number], center: [-0.6, 0.125, 0] as [number, number, number] },
};

const colliders: PhysicalCollider[] = [
  { id: 'lab:floor', kind: 'terrain', shape: 'box', yaw: 0, center: STAGE.floor.center, size: STAGE.floor.size },
  { id: 'lab:blocker', kind: 'object', shape: 'box', yaw: 0, center: STAGE.blocker.center, size: STAGE.blocker.size },
  { id: 'lab:platform', kind: 'object', shape: 'box', yaw: 0, center: STAGE.platform.center, size: STAGE.platform.size },
];

/** Ground under any point of the stage; undefined off the tile (natural fall, like a diorama edge). */
const layout: PhysicalLayout = {
  colliders,
  sample(x, z): PhysicalSurface | undefined {
    if (Math.abs(x) > 1 || Math.abs(z) > 1) return undefined;
    const p = STAGE.platform;
    const onPlatform = Math.abs(x - p.center[0]) <= p.size[0] / 2 && Math.abs(z - p.center[2]) <= p.size[2] / 2;
    return { id: onPlatform ? 'lab:platform' : 'lab:floor', code: 'g', y: onPlatform ? p.size[1] : 0, walkable: true, water: false };
  },
};

/** A synthetic one-tile diorama so NavGrid uses its real public contract unchanged. */
const labTile: ResolvedTile = {
  placement: { id: 'lab-tile', type: 'lab', x: 0, z: 0, rot: 0, level: 0, slots: {} },
  id: 'lab-tile',
  typeId: 'lab',
  cells: ['gggg', 'gggg', 'gggg', 'gggg'],
  edges: { n: 'edge', e: 'edge', s: 'edge', w: 'edge' },
  origin: [0, 0, 0],
  level: 0,
};

interface StageContact {
  tick: number;
  kind: WorldContact['kind'];
  surface: string;
  colliderId: string;
  x: number;
  y: number;
  z: number;
  intensity: number;
}

/** The lab's AgentWorld: same interface the diorama hands the agent, minus the brain's world. */
class LabStage implements AgentWorld {
  readonly nav: NavGrid;
  readonly physical: PhysicalWorld;
  readonly pois: Poi[] = [];
  readonly cameraPosition = new THREE.Vector3(2, 1, 2);
  playerTarget: THREE.Vector3 | null = null;
  time = 0;
  night = 0;
  emotes = 0;
  events: string[] = [];
  contacts: StageContact[] = [];
  /** the trial's current target marker (walk target or hop landing) */
  note: { x: number; y: number; z: number; label: string } | null = null;
  refusal: { why: string; tick: number } | null = null;
  currentTick = 0;

  constructor(content: Content) {
    this.physical = new PhysicalWorld(layout, content);
    this.nav = new NavGrid(content, [labTile], [], layout);
  }

  reset(): void {
    this.time = 0;
    this.emotes = 0;
    this.events.length = 0;
    this.contacts.length = 0;
    this.note = null;
    this.refusal = null;
    this.currentTick = 0;
  }

  isNight(): boolean {
    return false;
  }

  nearestEntity(): THREE.Vector3 | null {
    return null;
  }

  emote(kind: string): void {
    this.emotes++;
    this.events.push(`emote:${kind}`);
    if (this.events.length > 16) this.events.shift();
  }

  event(name: string): void {
    this.events.push(name);
    if (this.events.length > 16) this.events.shift();
  }

  /** the same physical contact hook the diorama uses: only real support writes a mark */
  surfaceContact = (agent: CreatureAgent, c: WorldContact): void => {
    this.contacts.push({ tick: this.currentTick, kind: c.kind, surface: c.surface, colliderId: c.colliderId, x: c.position.x, y: c.position.y, z: c.position.z, intensity: c.intensity });
    if (this.contacts.length > 32) this.contacts.shift();
  };

  stepOnce(): void {
    this.currentTick++;
    this.time += PHYSICS_DT;
  }

  dispose(): void {
    this.physical.dispose();
  }
}

// ───────────────────────────────────────────────────────────── trials

const LAB_SEED = 20261212;

interface TrialAction {
  tick: number;
  label: string;
  run(agent: CreatureAgent, stage: LabStage): void;
}

interface Trial {
  id: string;
  label: string;
  blurb: string;
  spawn: { x: number; z: number };
  /** three.js yaw the agent starts facing */
  yaw: number;
  ticks: number;
  /** the region the matched cameras frame: footprint centre + horizontal span + vertical extent (floor…vTop) */
  frame: { x: number; z: number; span: number; vTop: number; depthMargin?: number };
  actions: TrialAction[];
}

const walkAction = (tick: number, x: number, z: number): TrialAction => ({
  tick,
  label: `trialWalk → (${x.toFixed(2)}, ${z.toFixed(2)})`,
  run: (agent, stage) => {
    agent.trialWalk(x, z);
    stage.note = { x, y: agent.pos.y, z, label: 'walk target' };
  },
});

const jumpAction = (tick: number, x: number, z: number, label: string): TrialAction => ({
  tick,
  label: `requestJump → (${x.toFixed(2)}, ${z.toFixed(2)})`,
  run: (agent, stage) => {
    const ok = agent.requestJump(x, z);
    const plan = agent.jumpPlanned;
    if (ok && plan) stage.note = { x, y: agent.pos.y + plan.rise, z, label: 'hop landing' };
    else stage.refusal = { why: String(agent.lastJumpRefusal), tick: stage.currentTick };
  },
});

const TRIALS: Trial[] = [
  {
    id: 'idle', label: 'Idle', blurb: 'Stand and settle: breath, blinks and idle gaze only.',
    spawn: { x: 0.35, z: 0.6 }, yaw: 0.3, ticks: 300, frame: { x: 0.375, z: 0.625, span: 0.9, vTop: 1.05 }, actions: [],
  },
  {
    id: 'walk', label: 'Walk', blurb: 'Straight walk across the clear lane at authored walkSpeed.',
    spawn: { x: -0.6, z: 0.6 }, yaw: Math.PI / 2, ticks: 480, frame: { x: 0, z: 0.625, span: 1.95, vTop: 1.05 },
    actions: [walkAction(30, 0.64, 0.625)],
  },
  {
    id: 'turn', label: 'Walk and turn', blurb: 'Retarget during a walk: slow, turn across the lane, and regain a planted stride.',
    spawn: { x: -0.6, z: 0.6 }, yaw: Math.PI / 2, ticks: 390, frame: { x: -0.1, z: 0.36, span: 1.65, vTop: 1.05, depthMargin: 0.35 },
    actions: [walkAction(30, 0.65, 0.625), walkAction(115, 0.06, 0.05)],
  },
  {
    id: 'blocked', label: 'Into blocker', blurb: 'Walk straight into the small blocker: real collision, the blocked timer ends the walk.',
    spawn: { x: 0.85, z: -0.6 }, yaw: Math.PI, ticks: 360, frame: { x: 0.84, z: -0.6, span: 1, vTop: 0.9 },
    actions: [walkAction(30, -0.2, -0.6)],
  },
  {
    id: 'jump-up', label: 'Hop up', blurb: 'requestJump onto the elevated platform (one level step up, 0.25 m).',
    spawn: { x: 0, z: 0 }, yaw: -Math.PI / 2, ticks: 300, frame: { x: -0.3, z: 0, span: 1.3, vTop: 1.55 },
    actions: [jumpAction(45, -0.6, 0, 'hop onto platform')],
  },
  {
    id: 'jump-down', label: 'Hop down', blurb: 'Start on the platform, requestJump down to the floor (one level step down).',
    // The diagonal descent comes toward the three-quarter camera; leave depth room to see both landing feet.
    spawn: { x: -0.6, z: 0 }, yaw: Math.atan2(0.8, 0.375), ticks: 300, frame: { x: -0.2, z: 0.25, span: 1.6, vTop: 1.55, depthMargin: 0.65 },
    actions: [jumpAction(45, 0.2, 0.5, 'hop down to floor')],
  },
];

// ───────────────────────────────────────────────────────────── views

/** Matched angles: one shared fitted distance per trial, only azimuth/elevation differ. x=sin(az), z=cos(az). */
const VIEW_ANGLES: Record<string, { label: string; az: number; el: number; stage: boolean }> = {
  side: { label: 'Side · straight profile (−X)', az: 270, el: 9, stage: false },
  front: { label: 'Front · face-on (+Z, matched)', az: 0, el: 9, stage: false },
  threeQuarter: { label: 'Three-quarter · hero (matched)', az: 45, el: 24, stage: false },
  top: { label: 'Top · plan', az: 0, el: 89.7, stage: true },
  overview: { label: 'Overview · full stage', az: 45, el: 55, stage: true },
};

const LAB_CSS = `
.clab { display: grid; grid-template-columns: minmax(0, 1fr) 318px; gap: 12px; align-items: start; }
.clab-stage { position: relative; min-width: 0; }
.clab-canvas { width: 100%; height: 540px; min-height: 360px; display: block; background: #2f2c38; border-radius: 10px; }
.clab-viewtag { position: absolute; top: 10px; left: 12px; font: 12px/1.4 ui-monospace, monospace; color: #f4efe6; background: rgba(43,36,56,.75); padding: 3px 8px; border-radius: 6px; pointer-events: none; }
.clab-status { margin-top: 8px; font: 12px/1.5 ui-monospace, monospace; background: var(--card); border: 1px solid var(--line); border-radius: 8px; padding: 6px 10px; min-height: 20px; }
.clab-col { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.clab-trials { display: flex; flex-wrap: wrap; gap: 6px; }
@media (max-width: 940px) { .clab { grid-template-columns: 1fr; } .clab-canvas { height: 420px; } }
`;

// ───────────────────────────────────────────────────────────── mount

/**
 * Mount the lab into the given host. Returns the dispose function (RAF, renderer, controls, stage,
 * rig, representations). The clone of the store content is the trial content: tunables edit only it.
 */
export function mountCreatureLab(host: HTMLElement, ctx: StudioCtx): () => void {
  const content = ctx.store.content;
  const trialContent = structuredClone(content) as Content;
  const variant = content.scene.creatures[0]?.variant ?? content.creature.defaultVariant;
  const jumpTunables: JumpMotion = canonicalJumpMotion();

  // renderer: the same output pipeline as PocketWorld, shadow maps off so the measured draw calls
  // and triangles are the forward pass only (no shadow-pass updates inside the comparison).
  const canvas = h('canvas', { id: 'creature-lab-canvas', class: 'clab-canvas', 'aria-label': 'Creature motion lab stage: the real Curlet on a neutral 2 m platform' }) as HTMLCanvasElement;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = false;
  renderer.setClearColor(0x2f2c38, 1);
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x2f2c38);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 60);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.minDistance = 0.5;
  controls.maxDistance = 12;

  // environment + lights: the same env-map source and the same LightRig semantics as the world,
  // sampled at a fixed hour on the lab's own MaterialLibrary so the live diorama is never touched.
  const uniforms = createWorldUniforms();
  const lib = new MaterialLibrary(trialContent, uniforms);
  const envMap = content.environment.studio.enabled
    ? buildStudioEnvMap(renderer, content.environment.studio)
    : new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envMap;
  const lights = new LightRig();
  lights.configure(trialContent, new THREE.Vector3(0, 0, 0), 1.6, { enabled: false, mapSize: 2048 });
  lights.apply(sampleTime(trialContent.environment.timeKeys, 13, lib), trialContent, lib, scene, renderer);
  scene.add(lights.group);

  // the stage: visible bodies that match the colliders, metric, on a 0.25 m grid
  const stageBodies = new THREE.Group();
  stageBodies.name = 'lab-stage-bodies';
  const body = (size: [number, number, number], center: [number, number, number], color: number): THREE.Mesh => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));
    mesh.position.set(...center);
    return mesh;
  };
  const blockerMesh = body(STAGE.blocker.size, STAGE.blocker.center, 0xd7b98c);
  const platformMesh = body(STAGE.platform.size, STAGE.platform.center, 0xaebfc9);
  stageBodies.add(
    body(STAGE.floor.size, STAGE.floor.center, 0xe6dfcf),
    blockerMesh,
    platformMesh,
  );
  const grid = new THREE.GridHelper(2, 8, 0x8a8195, 0x6b6478);
  grid.position.y = 0.002;
  (grid.material as THREE.Material).transparent = true;
  (grid.material as THREE.Material).opacity = 0.55;
  stageBodies.add(grid);
  scene.add(stageBodies);

  // the real creature: shared CurletRig + shared materials, on the lab's own stage world
  const factory = new PropFactory(trialContent, lib);
  const rig = new CurletRig(trialContent.creature, lib.creature(trialContent.creature.species, variant), factory.blobMaterial);
  scene.add(rig.root);
  const stage = new LabStage(trialContent);

  // contact / support markers: drawn only when their own physical probe confirms ground
  const overlay = new THREE.Group();
  overlay.name = 'lab-markers';
  overlay.visible = false;
  const ringGeo = new THREE.RingGeometry(0.09, 0.12, 32).rotateX(-Math.PI / 2);
  const supportRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x4fc77a, depthTest: false, transparent: true }));
  const targetRing = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.075, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff8a3d, depthTest: false, transparent: true }));
  const footDots = [0, 1].map((i) => new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), new THREE.MeshBasicMaterial({ color: i ? 0xe0457b : 0x6a4fc2, depthTest: false, transparent: true })));
  supportRing.renderOrder = targetRing.renderOrder = 30;
  footDots.forEach((d) => (d.renderOrder = 31));
  overlay.add(supportRing, targetRing, ...footDots);
  scene.add(overlay);

  const reps = new CreatureLabRepresentations(renderer, scene, rig);

  // ── state
  let trial = TRIALS[0];
  let agent: CreatureAgent | null = null;
  let tick = 0;
  let playing = true;
  let carry = 0;
  let mode: CreatureRepresentation = 'runtime';
  let contactsOn = false;
  let disposed = false;
  let raf = 0;
  let last = performance.now();
  let measureSkip = 30;
  const samples: number[] = [];
  let submitEma = 0;
  const probes: { ground?: Support; footL?: Support; footR?: Support } = {};
  const footA = new THREE.Vector3();
  const footB = new THREE.Vector3();

  const resetMeasure = (): void => {
    measureSkip = 30;
    samples.length = 0;
    submitEma = 0;
  };

  // ── the one tick: exactly one agent.update and one physical.step, like PocketWorld.update
  const runTick = (t: number): void => {
    const a = agent!;
    stage.currentTick = t;
    for (const act of trial.actions) if (act.tick === t) act.run(a, stage);
    a.update(PHYSICS_DT);
    stage.physical.step();
    stage.stepOnce();
  };

  /** deterministic reset + replay of the real steps from tick 0 up to (excluding) `to` */
  const replay = (to: number): void => {
    agent?.physical.dispose();
    const spawnCell = stage.nav.cellAt(trial.spawn.x, trial.spawn.z) ?? stage.nav.nearestWalkable(trial.spawn.x, trial.spawn.z, 3);
    if (!spawnCell) return;
    const a = new CreatureAgent({ id: 'lab-curlet', name: 'Curlet', species: 'curlet', variant, rig, content: trialContent, world: stage, spawn: spawnCell, seed: LAB_SEED });
    a.paused = true; // deterministic trials: the brain never drives, the body still breathes
    a.yaw = trial.yaw;
    a.jumpMotion = structuredClone(jumpTunables);
    agent = a;
    stage.reset();
    tick = 0;
    carry = 0;
    for (let t = 0; t < to; t++) runTick(t);
    tick = to;
    // exact simulated tick: no interpolation while paused/scrubbed (the last update already posed the rig)
    rig.root.position.copy(a.pos);
    rig.root.rotation.y = a.yaw;
  };

  // ── UI
  const styleEl = h('style');
  styleEl.textContent = LAB_CSS;
  document.head.append(styleEl);

  const viewTag = h('div', { id: 'creature-lab-viewtag', class: 'clab-viewtag', 'aria-hidden': 'true' }, '…');
  const statusEl = h('div', { id: 'creature-lab-status', class: 'clab-status', role: 'status', 'aria-label': 'Creature lab live status' }, '…');
  const diagEl = h('pre', { id: 'creature-lab-diagnostics', style: { margin: '0', font: '11px/1.5 ui-monospace, monospace', whiteSpace: 'pre-wrap', userSelect: 'text' } }, '…');
  const repNote = h('p', { id: 'creature-lab-rep-note', class: 'muted small' }, '');

  const playBtn = h('button', { id: 'creature-lab-play', class: 'btn', 'aria-pressed': 'true', onclick: () => {
    if (!playing && tick >= trial.ticks) replay(0);
    playing = !playing;
    if (!playing) rig.root.position.copy(agent!.pos); // snap to the exact simulated tick
    drawPlay();
  } }) as HTMLButtonElement;
  const drawPlay = (): void => {
    playBtn.setAttribute('aria-pressed', String(playing));
    playBtn.textContent = playing ? '❚❚ Pause' : '▶ Play';
  };

  const scrub = h('input', { type: 'range', id: 'creature-lab-scrub', min: '0', max: String(trial.ticks), step: '1', value: '0' }) as HTMLInputElement;
  scrub.addEventListener('input', () => {
    playing = false;
    drawPlay();
    replay(Math.max(0, Math.min(trial.ticks, parseInt(scrub.value, 10) || 0)));
  });

  const trialButtons: HTMLButtonElement[] = TRIALS.map((t) => h('button', {
    class: 'btn chip', 'data-trial': t.id, id: `creature-lab-trial-${t.id}`, title: t.blurb,
    'aria-pressed': String(t.id === trial.id), onclick: () => selectTrial(t),
  }) as HTMLButtonElement);
  const drawTrials = (): void => {
    for (const b of trialButtons) {
      const on = b.dataset.trial === trial.id;
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('active', on);
    }
  };
  function selectTrial(t: Trial): void {
    trial = t;
    scrub.max = String(t.ticks);
    replay(0);
    playing = true;
    drawTrials();
    drawPlay();
    reframe();
    trialBlurb.textContent = t.blurb;
    resetMeasure();
  }

  const trialBlurb = h('p', { class: 'muted small' }, trial.blurb);

  const viewSelect = selectField(
    Object.entries(VIEW_ANGLES).map(([id, v]) => [id, v.label] as [string, string]),
    'threeQuarter',
    (v) => applyView(v),
  );
  viewSelect.id = 'creature-lab-view';
  let viewId = 'threeQuarter';
  let lastW = 940, lastH = 541;
  /** frame the current trial's footprint (or the whole stage) so the subject is centred at every angle */
  function reframe(): void {
    const v = VIEW_ANGLES[viewId] ?? VIEW_ANGLES.threeQuarter;
    // the raw source GLB is staged centred at x/z = 0: frame it there instead of the trial footprint
    const sourceView = mode === 'source';
    const f = sourceView ? { x: 0, z: 0, span: 2, vTop: 0.85 } : v.stage ? { x: 0, z: 0, span: 2.9, vTop: 1.6 } : trial.frame;
    const aspect = Math.max(0.4, lastW / Math.max(1, lastH));
    const vHalf = (camera.fov * Math.PI) / 360;
    const hHalf = Math.atan(Math.tan(vHalf) * aspect);
    // fit the footprint horizontally and the floor…vTop extent vertically; share one distance across the matched angles
    const aimY = f.vTop / 2;
    const pad = sourceView ? 1.4 : 0.25 + (v.stage ? 0 : trial.frame.depthMargin ?? 0);
    const dist = Math.max(f.span / 2 / Math.tan(hHalf), (f.vTop - aimY + 0.12) / Math.tan(vHalf)) * 1.08 + pad;
    const az = (v.az * Math.PI) / 180;
    const el = (v.el * Math.PI) / 180;
    camera.position.set(f.x + Math.sin(az) * Math.cos(el) * dist, aimY + Math.sin(el) * dist, f.z + Math.cos(az) * Math.cos(el) * dist);
    controls.target.set(f.x, aimY, f.z);
    controls.update();
    viewTag.textContent = `${v.label} · ${trial.label}`;
  }
  function applyView(id: string): void {
    viewId = id;
    reframe();
    resetMeasure();
  }

  const repSelect = selectField(
    [['runtime', 'Runtime rig (live)'], ['source', 'Source GLB (static author parts)'], ['layered', 'Layered cutout (trial)']] as [string, string][],
    'runtime',
    (v) => {
      mode = v as CreatureRepresentation;
      // the raw parts stand alone: no stage bodies or markers in the way, same azimuth as the selected view
      blockerMesh.visible = platformMesh.visible = mode !== 'source';
      reframe();
      resetMeasure();
    },
  );
  repSelect.id = 'creature-lab-rep';

  // tunables: trial-only edits of the cloned content + the per-agent jump tuning
  const tunable = (id: string, value: number, min: number, max: number, step: number, apply: (v: number) => void): HTMLElement => {
    const field = numberField({ value, min, max, step, onInput: (v, final) => {
      apply(v);
      if (final) replay(tick); // keep the shown frame an actual replayed tick
    } });
    field.id = id;
    return field;
  };

  const walkField = tunable('creature-lab-walkspeed', trialContent.creature.motion.walkSpeed, 0.05, 1.5, 0.01, (v) => (trialContent.creature.motion.walkSpeed = v));
  const breathField = tunable('creature-lab-breath', trialContent.animation.procedural.breath.amount, 0, 0.06, 0.001, (v) => (trialContent.animation.procedural.breath.amount = v));
  const launchField = tunable('creature-lab-jump-launch', jumpTunables.maxLaunchSpeed, 0.5, 8, 0.05, (v) => (jumpTunables.maxLaunchSpeed = v));
  const riseField = tunable('creature-lab-jump-rise', jumpTunables.maxRise, 0, 1, 0.01, (v) => (jumpTunables.maxRise = v));
  const reachField = tunable('creature-lab-jump-reach', jumpTunables.maxReach, 0.1, 5, 0.05, (v) => (jumpTunables.maxReach = v));
  const windupField = tunable('creature-lab-jump-windup', jumpTunables.anticipation.time, 0, 2, 0.01, (v) => (jumpTunables.anticipation.time = v));
  const { bank, flight } = trialContent.animation.procedural;
  const bankField = tunable('creature-lab-turn-bank', bank.response, 0, 10, 0.1, (v) => (bank.response = v));
  const curlField = tunable('creature-lab-flight-curl', flight.curlPerVy, 0, 20, 0.5, (v) => (flight.curlPerVy = v));
  const leafField = tunable('creature-lab-flight-leaf', flight.leafPerVy, 0, 20, 0.5, (v) => (flight.leafPerVy = v));

  const contactsInput = h('input', { type: 'checkbox', id: 'creature-lab-contacts', checked: false, onchange: () => {
    contactsOn = (contactsInput as HTMLInputElement).checked;
    resetMeasure();
  } }) as HTMLInputElement;

  // layout
  const stageCol = h('div', { class: 'clab-stage' }, canvas, viewTag, statusEl);
  const controlsCol = h('div', { class: 'clab-col' },
    card('Trial',
      h('div', { class: 'clab-trials' }, trialButtons),
      trialBlurb,
      h('div', { class: 'chips', style: { marginTop: '6px' } }, playBtn, scrub,
        h('code', { class: 'val', id: 'creature-lab-tick' }, '0.00 s')),
    ),
    card('View', viewSelect),
    card('Tunables (trial only)',
      h('div', { class: 'row' }, h('label', null, 'Walk speed m/s'), h('div', { class: 'ctl' }, walkField)),
      h('div', { class: 'row' }, h('label', null, 'Breath amplitude'), h('div', { class: 'ctl' }, breathField)),
      h('div', { class: 'row' }, h('label', null, 'Jump launch m/s'), h('div', { class: 'ctl' }, launchField)),
      h('div', { class: 'row' }, h('label', null, 'Jump rise m'), h('div', { class: 'ctl' }, riseField)),
      h('div', { class: 'row' }, h('label', null, 'Jump reach m'), h('div', { class: 'ctl' }, reachField)),
      h('div', { class: 'row' }, h('label', null, 'Wind-up s'), h('div', { class: 'ctl' }, windupField)),
      h('div', { class: 'row' }, h('label', null, 'Turn bank °/(rad/s)'), h('div', { class: 'ctl' }, bankField)),
      h('div', { class: 'row' }, h('label', null, 'In-flight curl °/(m/s)'), h('div', { class: 'ctl' }, curlField)),
      h('div', { class: 'row' }, h('label', null, 'In-flight leaf °/(m/s)'), h('div', { class: 'ctl' }, leafField)),
      h('p', { class: 'muted small' }, 'Numbers apply to this trial only, never to content files.'),
    ),
    card('Representation', repSelect, repNote),
    card('Diagnostics',
      h('label', { class: 'check', style: { display: 'flex', marginBottom: '6px' } }, contactsInput, 'Contacts & supports'),
      h('details', { id: 'creature-lab-status-details', open: false }, h('summary', null, 'Per-frame diagnostics'), diagEl),
    ),
  );
  clear(host, h('div', { class: 'clab' }, stageCol, controlsCol));

  // ── per-frame diagnostics

  const probeSupports = (): void => {
    const a = agent;
    probes.ground = probes.footL = probes.footR = undefined;
    if (!a) return;
    probes.ground = stage.physical.supportAt(a.pos.x, a.pos.y + 0.05, a.pos.z, 0.3);
    const d = trialContent.creature;
    const sole = (d.feet.size[1] / 2) * d.scale;
    const fl = rig.footWorld(0, footA);
    const fr = rig.footWorld(1, footB);
    probes.footL = stage.physical.supportAt(fl.x, fl.y - sole + 0.045, fl.z, 0.09);
    probes.footR = stage.physical.supportAt(fr.x, fr.y - sole + 0.045, fr.z, 0.09);
  };

  const updateMarkers = (): void => {
    overlay.visible = contactsOn && !!agent && mode !== 'source';
    if (!overlay.visible) return;
    const a = agent!;
    supportRing.visible = !!probes.ground && a.physical.grounded;
    if (supportRing.visible) supportRing.position.set(a.pos.x, probes.ground!.y + 0.004, a.pos.z);
    const dots = [probes.footL, probes.footR];
    for (let i = 0; i < 2; i++) {
      footDots[i].visible = !!dots[i];
      if (dots[i]) footDots[i].position.copy(i ? footB : footA).setY(dots[i]!.y + 0.02);
    }
    targetRing.visible = !!stage.note;
    if (stage.note) targetRing.position.set(stage.note.x, stage.note.y + 0.006, stage.note.z);
  };

  const updateStatus = (submitMs: number): void => {
    const a = agent;
    if (!a) return;
    const info = renderer.info.render;
    const phase = a.jumpPhase !== 'grounded' ? `hop·${a.jumpPhase}` : a.speed > 0.06 ? 'walk' : a.physical.grounded ? 'idle' : 'falling';
    const refusal = stage.refusal && tick - stage.refusal.tick < 150 ? ` · jump refused: ${stage.refusal.why}` : '';
    statusEl.textContent = `${trial.label} · tick ${tick}/${trial.ticks} (${(tick * PHYSICS_DT).toFixed(2)} s) · ${phase} · ground ${probes.ground ? `${fmt(probes.ground.y, 3)} m ${probes.ground.colliderId}` : '—'} · vy ${a.physical.vy >= 0 ? '+' : ''}${fmt(a.physical.vy, 2)} m/s · ${info.calls} calls · ${info.triangles.toLocaleString()} tris${refusal}`;

    const c = stage.contacts.at(-1);
    const bake = reps.bakeStats;
    const sup = (s?: Support) => (s ? `y ${s.y >= 0 ? '+' : ''}${s.y.toFixed(3)} m · ${s.colliderId}${s.terrain ? ' (terrain)' : ''}` : 'none');
    const sampleLine = samples.length
      ? `${fmt(submitEma, 2)} ms ema · min ${fmt(Math.min(...samples), 2)} · max ${fmt(Math.max(...samples), 2)} · n=${samples.length}`
      : `warming up (${measureSkip} frames dropped after the last change)`;
    const m = reps.sourceMetrics;
    const note =
      mode === 'source'
        ? m
          ? `Raw author GLB, staged apart at authored scale: ${m.parts} loose static parts · ${m.triangles.toLocaleString()} tris · raw span ${(m.rawHeightM * 100).toFixed(1)} cm · tallest displayed part ${(m.displayHeightM * 100).toFixed(1)} cm. It has no rig, no animation and no creature scale, while the runtime rig uses content scale ${fmt(trialContent.creature.scale, 2)} and a live procedural pose — the size and pose differences are by design.`
          : reps.status
        : reps.status;
    repNote.textContent = note;
    diagEl.textContent = [
      `simulation: fixed ${Math.round(1 / PHYSICS_DT)} Hz (PHYSICS_DT), one agent.update + one physical.step per tick; scrub = reset + replay of the real steps`,
      `tick ${tick}/${trial.ticks} · stage time ${stage.time.toFixed(2)} s · trial ${trial.label} (${trial.blurb})`,
      `phase ${phase} · grounded ${a.physical.grounded} · speed ${(a.speed * 100).toFixed(1)} cm/s · yaw ${((a.yaw * 180) / Math.PI).toFixed(0)}° · vy ${a.physical.vy >= 0 ? '+' : ''}${a.physical.vy.toFixed(2)} m/s`,
      `ground support: ${sup(probes.ground)}`,
      `left foot support: ${sup(probes.footL)} · right foot support: ${sup(probes.footR)}`,
      `jump: phase ${a.jumpPhase} · plan ${a.jumpPlanned ? `${fmt(a.jumpPlanned.launchSpeed, 2)} m/s launch · ${fmt(a.jumpPlanned.airSpeed, 2)} m/s air · peak ${fmt(a.jumpPlanned.peak, 2)} m` : 'none'} · landingSpeed ${fmt(a.physical.landingSpeed, 2)} m/s · last refusal ${stage.refusal ? `${stage.refusal.why} @ tick ${stage.refusal.tick}` : '—'}`,
      `draw calls ${info.calls} · triangles ${info.triangles.toLocaleString()} (forward pass; shadow maps disabled — no shadow-pass updates counted; ${contactsOn ? 'markers on' : 'markers off'})`,
      `layered bake (offscreen, excluded from the counts above): ${bake ? `${bake.calls} calls · ${bake.triangles.toLocaleString()} tris` : '—'}`,
      `CPU submission (representation.update + renderer.render): ${sampleLine}`,
      `representation: ${reps.status}`,
      `contacts ${stage.contacts.length} · recent ${stage.contacts.slice(-6).map((k) => `${k.kind}·${k.colliderId}#t${k.tick}`).join(', ') || '—'}`,
      `last contact: ${c ? `${c.kind} · ${c.colliderId} @ (${c.x.toFixed(2)}, ${c.y.toFixed(2)}, ${c.z.toFixed(2)}) · intensity ${c.intensity.toFixed(2)} @ tick ${c.tick}` : '—'}`,
      `events ${stage.events.length}${stage.events.length ? ` (${stage.events.slice(-4).join(', ')})` : ''} · emotes ${stage.emotes}`,
      `markers: green ring capsule support · purple left foot · pink right foot · orange trial target — drawn only when their own physical probe confirms ground`,
      `1 u = 1 m · floor tile 2 m · grid 0.25 m · blocker 0.36×0.32×0.36 m · platform 0.6×0.25×0.6 m (one level step)`,
    ].join('\n');
  };

  // ── loop

  applyView('threeQuarter');
  drawTrials();
  drawPlay();
  replay(0);
  const tickLabel = document.getElementById('creature-lab-tick');

  const ro = new ResizeObserver(() => {
    const w = Math.max(1, canvas.clientWidth), hgt = Math.max(1, canvas.clientHeight);
    lastW = w;
    lastH = hgt;
    renderer.setSize(w, hgt, false);
    camera.aspect = w / hgt;
    camera.updateProjectionMatrix();
    reframe();
  });
  ro.observe(stageCol);

  const frame = (): void => {
    if (disposed) return;
    raf = requestAnimationFrame(frame);
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (playing) {
      carry += dt;
      let stepped = false;
      while (carry + 1e-9 >= PHYSICS_DT && tick < trial.ticks) {
        carry -= PHYSICS_DT;
        runTick(tick);
        tick++;
        stepped = true;
      }
      if (tick >= trial.ticks) {
        playing = false;
        drawPlay();
        rig.root.position.copy(agent!.pos); // end of trial: exact final tick
      }
      if (stepped) {
        // PocketWorld's between-tick smoothing while playing; paused/scrubbed frames stay exact
        agent!.interpolate(Math.max(0, carry / PHYSICS_DT));
        scrub.value = String(tick);
        if (tickLabel) tickLabel.textContent = `${(tick * PHYSICS_DT).toFixed(2)} s`;
      }
    }
    stage.cameraPosition.copy(camera.position);
    uniforms.uTime.value = stage.time;
    controls.update();
    const t0 = performance.now();
    reps.update(mode, camera);
    renderer.render(scene, camera);
    const submitMs = performance.now() - t0;
    if (measureSkip > 0) measureSkip--;
    else {
      samples.push(submitMs);
      if (samples.length > 90) samples.shift();
      submitEma = submitEma ? submitEma + (submitMs - submitEma) * 0.12 : submitMs;
    }
    probeSupports();
    updateMarkers();
    updateStatus(submitMs);
  };
  raf = requestAnimationFrame(frame);

  // ── dispose

  return () => {
    disposed = true;
    cancelAnimationFrame(raf);
    ro.disconnect();
    controls.dispose();
    reps.dispose();
    agent?.physical.dispose();
    rig.dispose();
    stage.dispose();
    factory.dispose();
    for (const mat of Object.values(lib.creature(trialContent.creature.species, variant))) mat.dispose();
    envMap.dispose();
    renderer.dispose();
    styleEl.remove();
    clear(host);
  };
}

// ───────────────────────────────────────────────────────────── workspace card + dialog

/**
 * The Creature workspace's lab entry: a card with the open button plus the dialog that hosts the
 * fixture. The dialog is disposed on close and on workspace switch (ctx.own).
 */
export function creatureLabCard(ctx: StudioCtx): HTMLElement {
  const title = h('h2', { id: 'creature-lab-title' }, 'Creature motion lab');
  const body = h('section');
  const dialog = h('dialog', {
    id: 'creature-lab-dialog',
    'aria-labelledby': 'creature-lab-title',
    style: { width: 'min(1080px, 96vw)', maxHeight: '94vh', overflow: 'auto', borderRadius: '12px', color: 'inherit', background: 'var(--panel, #fffaf3)', padding: '14px', border: '1px solid var(--line, #e6dccd)' },
  });
  const closeBtn = h('button', { id: 'creature-lab-close', class: 'btn chip', onclick: () => dialog.close() }, 'Close lab');
  dialog.append(h('header', { class: 'actions' }, title, closeBtn), body);
  let release: (() => void) | undefined;
  const cleanup = (): void => {
    release?.();
    release = undefined;
    body.replaceChildren();
  };
  dialog.addEventListener('close', cleanup);
  ctx.own(() => {
    cleanup();
    dialog.remove();
  });
  const open = (): void => {
    if (!dialog.open) dialog.showModal();
    try {
      release ??= mountCreatureLab(body, ctx);
    } catch (error) {
      body.textContent = `Creature motion lab failed: ${String(error)}`;
    }
  };
  return card(
    'Motion lab',
    h('p', { class: 'muted small' }, 'Isolated neutral stage: the same CreatureAgent, CurletRig, NavGrid and PhysicalWorld on a 2 m box floor with a small blocker and an elevated platform. Deterministic Idle / Walk / Into-blocker / Hop-up / Hop-down trials with play, scrub replay, camera presets, run/source/layered comparison and trial-only tunables. The working diorama is never touched.'),
    h('div', { class: 'actions' }, h('button', { id: 'creature-lab-open', class: 'btn primary', onclick: open }, 'Open the creature motion lab')),
    dialog,
  );
}
